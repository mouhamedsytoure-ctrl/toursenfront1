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
