// Lecture des fichiers joints (scans de pieces d'identite, bail papier) en "data URL" pour
// l'API. Les photos prises au telephone pesent souvent 4 a 8 Mo : on les reduit (1600 px,
// JPEG 82 %) avant envoi, ce qui reste parfaitement lisible pour une piece d'identite.

export const TYPES_ACCEPTES = 'image/jpeg,image/png,image/webp,application/pdf';

function lireDataUrl(fichier: Blob): Promise<string> {
  return new Promise((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as string);
    r.onerror = () => ko(new Error('Lecture du fichier impossible.'));
    r.readAsDataURL(fichier);
  });
}

function chargerImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, ko) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => ko(new Error('Image illisible.'));
    img.src = src;
  });
}

export async function fichierVersDataUrl(fichier: File, maxMoPdf = 6): Promise<string> {
  if (fichier.type === 'application/pdf') {
    if (fichier.size > maxMoPdf * 1024 * 1024) {
      throw new Error(`Le PDF est trop lourd (${maxMoPdf} Mo maximum).`);
    }
    return lireDataUrl(fichier);
  }
  if (!/^image\/(jpeg|png|webp)$/.test(fichier.type)) {
    throw new Error('Format non accepté : photo (JPG, PNG, WEBP) ou PDF uniquement.');
  }

  const img = await chargerImage(await lireDataUrl(fichier));
  const max = 1600;
  const ratio = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * ratio);
  canvas.height = Math.round(img.height * ratio);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

// "+221 77 123 45 67" / "77 123 45 67" : meme regle que le serveur, pour prevenir tot
export function telephoneValide(t: string): boolean {
  let c = (t || '').replace(/\D+/g, '');
  if (c.startsWith('00')) c = c.slice(2);
  if (c.length === 9) return true;
  if (c.length === 12 && c.startsWith('221')) return true;
  return c.length >= 8 && c.length <= 15 && !c.startsWith('221');
}

export function majeur(dateIso: string): boolean {
  const d = new Date(dateIso);
  if (isNaN(+d)) return false;
  const limite = new Date();
  limite.setFullYear(limite.getFullYear() - 18);
  return d <= limite;
}

export function dateFutureOuAujourdhui(dateIso: string): boolean {
  if (!dateIso) return false;
  const aujourdhui = new Date().toISOString().slice(0, 10);
  return dateIso >= aujourdhui;
}

// Signature photographiee (sur papier) ou exportee d'une tablette / Samsung Note :
//  - le fond (papier blanc, ombre, reflets) devient transparent, seule l'encre reste
//  - l'image est recadree au plus pres de la signature puis reduite (600 x 220 max)
//  - resultat en PNG transparent, pret a etre pose sur le contrat
export async function signatureDepuisImage(fichier: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(fichier.type)) {
    throw new Error('Format non accepté : photo ou image (JPG, PNG, WEBP).');
  }
  const img = await chargerImage(await lireDataUrl(fichier));

  // travail sur une copie reduite (une photo de telephone fait souvent 4000 px)
  const echelle = Math.min(1, 1600 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * echelle));
  const h = Math.max(1, Math.round(img.height * echelle));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const donnees = ctx.getImageData(0, 0, w, h);
  const px = donnees.data;

  // luminosite du "papier" : moyenne des pixels clairs (une photo n'est jamais d'un blanc pur)
  let somme = 0, n = 0;
  for (let i = 0; i < px.length; i += 16) {
    const l = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    if (px[i + 3] > 0 && l > 120) { somme += l; n++; }
  }
  const papier = n ? somme / n : 255;
  const seuil = papier * 0.72; // plus fonce que ca = encre

  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      if (px[i + 3] === 0 || l >= seuil) {
        px[i + 3] = 0; // fond -> transparent
      } else {
        // encre : opacite progressive (bords adoucis), couleur foncee conservee
        px[i + 3] = Math.min(255, Math.round(255 * (seuil - l) / Math.max(1, seuil * 0.5)));
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0 || (maxX - minX) < 10 || (maxY - minY) < 5) {
    throw new Error("Aucune signature détectée. Prenez la photo sur fond blanc, bien éclairée, avec un stylo foncé.");
  }
  ctx.putImageData(donnees, 0, 0);

  const marge = 8;
  const sx = Math.max(0, minX - marge), sy = Math.max(0, minY - marge);
  const sw = Math.min(w - sx, maxX - minX + 1 + 2 * marge), sh = Math.min(h - sy, maxY - minY + 1 + 2 * marge);
  const r = Math.min(1, 600 / sw, 220 / sh);
  const sortie = document.createElement('canvas');
  sortie.width = Math.max(1, Math.round(sw * r));
  sortie.height = Math.max(1, Math.round(sh * r));
  sortie.getContext('2d')!.drawImage(c, sx, sy, sw, sh, 0, 0, sortie.width, sortie.height);
  return sortie.toDataURL('image/png');
}
