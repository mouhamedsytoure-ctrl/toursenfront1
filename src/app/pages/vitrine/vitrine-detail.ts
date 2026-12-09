import { Component, signal, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { Api, fcfa } from '../../core/api.service';

@Component({
  selector: 'app-vitrine-detail',
  standalone: true,
  imports: [RouterLink],
  template: `
    <header class="top">
      <a routerLink="/vitrine" class="back">←</a>
      <a class="brandbox" routerLink="/apropos"><img [src]="logo" alt="SITS"/></a>
      <a class="lien" routerLink="/login">Connexion</a>
    </header>

    <!-- Fond vidéo floutée pleine page -->
    @if (video(); as v) {
      <video class="bg-video" [src]="v" autoplay muted [muted]="true" loop playsinline></video>
    }
    <div class="bg-overlay"></div>

    @if (loading()) { <p class="muted pad">Chargement...</p> }
    @else if (im(); as m) {
      <div class="hero-title">
        <h1>{{ m.nom }}</h1>
        <div class="vl">{{ m.adresse ? m.adresse + ', ' : '' }}{{ m.ville || 'Dakar' }}</div>
        <a class="carte" [href]="lienCarte(m)" target="_blank" rel="noopener">Voir sur la carte</a>
      </div>

      <div class="wrap">
        @if (photos().length) {
          <div class="ph">@for (p of photos(); track p.id) { <img [src]="p.url" (click)="zoom(p.url)" alt=""/> }</div>
        }
        @if (m.description) {
          <div class="desc">{{ m.description }}</div>
        }
        <div class="contact">
          <span>Une visite, une question ?</span>
          <div class="cbtns">
            <a class="cbtn appel" [href]="'tel:' + TEL">Appeler l'agence</a>
            <a class="cbtn wa" [href]="lienWhatsapp(m)" target="_blank" rel="noopener">WhatsApp</a>
          </div>
        </div>
        <h2>Logements disponibles</h2>
        @if (etages().length === 0) { <p class="muted">Aucun logement disponible.</p> }
        @for (e of etages(); track e) {
          <div class="etage">
            <div class="et-t">{{ etageLabel(e) }}</div>
            @for (l of logementsOf(e); track l.id) {
              <div class="lg" (click)="ouvrir(l)">
                <div>
                  <div class="l1">{{ typeLabel(l.type) }} {{ l.reference }}</div>
                  <div class="l2">{{ fcfa(l.loyer) }} FCFA / mois</div>
                </div>
                <div class="r">
                  <span class="badge">Disponible</span>
                  <span class="photos-n">{{ lgPhotos(l).length }} photo(s)</span>
                </div>
              </div>
            }
          </div>
        }
      </div>

      <!-- Galerie d'un appartement -->
      @if (gallery(); as g) {
        <div class="modal" (click)="gallery.set(null)">
          <div class="sheet" (click)="$event.stopPropagation()">
            <div class="sheet-h"><b>{{ galTitre() }}</b><button (click)="gallery.set(null)">✕</button></div>
            @if (g.length === 0) { <p class="muted">Aucune photo pour ce logement.</p> }
            <div class="gal">@for (u of g; track u) { <img [src]="u" (click)="zoom(u)" alt=""/> }</div>
          </div>
        </div>
      }

      <!-- Zoom plein ecran -->
      @if (big(); as b) {
        <div class="zoom" (click)="big.set(null)"><img [src]="b" alt=""/></div>
      }
    }
  `,
  styles: [`
    :host{display:block;min-height:100vh;position:relative}
    /* --- fond vidéo floutée --- */
    .bg-video{position:fixed;inset:0;width:100%;height:100%;object-fit:cover;filter:blur(3px);transform:scale(1.04);z-index:0}
    .bg-overlay{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:1}
    /* --- header --- */
    .top{position:relative;z-index:10;display:flex;justify-content:space-between;align-items:center;background:rgba(0,0,0,.35);backdrop-filter:blur(6px);color:#fff;padding:12px 18px}
    .back{color:#fff;text-decoration:none;font-size:22px} .lien{color:var(--gold);text-decoration:none;font-weight:600}
    .brandbox{background:#fff;border-radius:8px;padding:5px 10px}.brandbox img{height:24px;display:block}
    /* --- titre immeuble --- */
    .hero-title{position:relative;z-index:10;padding:32px 18px 20px;text-align:center}
    .hero-title h1{color:#fff;font-size:28px;margin:0 0 4px;text-shadow:0 2px 8px rgba(0,0,0,.6)}
    .vl{color:#cfe0d9;font-size:15px;text-shadow:0 1px 4px rgba(0,0,0,.5)}
    .carte{display:inline-block;margin-top:8px;color:var(--gold);font-size:13px;font-weight:600;text-decoration:none}
    .desc{white-space:pre-line;color:#eef4f1;line-height:1.65;font-size:15px;background:rgba(255,255,255,.12);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.2);border-radius:14px;padding:16px 18px;margin-bottom:14px}
    .contact{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;background:rgba(255,255,255,.12);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.2);border-radius:14px;padding:12px 16px;margin-bottom:6px;color:#fff;font-weight:600}
    .cbtns{display:flex;gap:8px;flex-wrap:wrap}
    .cbtn{text-decoration:none;font-weight:700;font-size:14px;padding:9px 14px;border-radius:10px}
    .cbtn.appel{background:var(--gold);color:var(--ink)}
    .cbtn.wa{background:#25D366;color:#fff}
    /* --- contenu --- */
    .pad{position:relative;z-index:10;padding:24px;color:#fff}
    .muted{color:#cfe0d9}
    .wrap{position:relative;z-index:10;max-width:900px;margin:0 auto;padding:0 16px 32px}
    h2{color:#fff;text-shadow:0 1px 4px rgba(0,0,0,.5)}
    .ph{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px}
    .ph img{width:150px;height:100px;object-fit:cover;border-radius:12px;cursor:pointer}
    .etage{background:rgba(255,255,255,.12);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.2);border-radius:14px;padding:14px;margin-bottom:12px}
    .et-t{font-weight:bold;color:#fff;margin-bottom:8px}
    .lg{display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-top:1px solid rgba(255,255,255,.15);cursor:pointer}
    .lg:first-of-type{border-top:none}
    .lg:hover{opacity:.85}
    .l1{font-weight:600;color:#fff} .l2{color:#cfe0d9}
    .r{display:flex;align-items:center;gap:10px}
    .badge{background:#E7F1EC;color:var(--ok);font-size:12px;font-weight:700;padding:3px 10px;border-radius:99px}
    .photos-n{color:#cfe0d9;font-size:13px}
    .modal{position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:50;padding:20px}
    .sheet{background:#fff;border-radius:14px;max-width:760px;width:100%;max-height:85vh;overflow:auto;padding:18px}
    .sheet-h{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
    .sheet-h button{border:none;background:none;font-size:18px;cursor:pointer}
    .gal{display:flex;gap:10px;flex-wrap:wrap}
    .gal img{width:200px;height:140px;object-fit:cover;border-radius:10px;cursor:pointer}
    .zoom{position:fixed;inset:0;background:rgba(0,0,0,.9);display:flex;align-items:center;justify-content:center;z-index:60;padding:16px}
    .zoom img{max-width:100%;max-height:100%;border-radius:8px}
  `],
})
export class VitrineDetail implements OnInit {
  logo = new URL(environment.apiUrl).origin + '/logo-toursen.jpeg';
  im = signal<any>(null);
  loading = signal(true);
  gallery = signal<string[] | null>(null);
  big = signal<string | null>(null);
  private _galTitre = '';
  fcfa = fcfa;
  constructor(private api: Api, private route: ActivatedRoute) {}
  async ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    try { this.im.set(await this.api.get('/public/immeubles/' + id)); }
    finally { this.loading.set(false); }
  }
  video(): string | null { const m = (this.im()?.medias || []).find((x: any) => x.type === 'video' && x.url); return m?.url || null; }
  photos(): any[] { return (this.im()?.medias || []).filter((x: any) => x.type === 'photo' && x.url); }
  lgPhotos(l: any): any[] { return (l.medias || []).filter((x: any) => x.type === 'photo' && x.url); }
  etages(): number[] { const s = new Set<number>(); (this.im()?.logements || []).forEach((l: any) => s.add(l.etage ?? 0)); return [...s].sort((a, b) => a - b); }
  logementsOf(e: number): any[] { return (this.im()?.logements || []).filter((l: any) => (l.etage ?? 0) === e); }
  etageLabel(e: number) { return e === 0 ? 'Rez-de-chaussée' : (e === 1 ? '1er étage' : e + 'e étage'); }
  ouvrir(l: any) { this._galTitre = `${l.type} ${l.reference}`; this.gallery.set(this.lgPhotos(l).map((p: any) => p.url)); }
  galTitre() { return this._galTitre; }
  // numero de l'agence SITS SUARL (le meme que sur les contrats)
  readonly TEL = '+221775660377';
  typeLabel(t: string) {
    return ({ mini_studio: 'Mini studio', studio: 'Studio', appartement: 'Appartement', local_commercial: 'Local commercial' } as any)[t] || t;
  }
  lienCarte(m: any) {
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${m.adresse || ''} ${m.ville || 'Dakar'} Sénégal`);
  }
  lienWhatsapp(m: any) {
    return 'https://wa.me/221775660377?text=' + encodeURIComponent(`Bonjour, je suis intéressé(e) par un logement à la résidence ${m.nom} (${m.adresse || m.ville}). Est-il possible de visiter ?`);
  }
  zoom(u: string) { this.big.set(u); }
}
