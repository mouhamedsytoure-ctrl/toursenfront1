import { ChangeDetectorRef, Component, Input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api.service';
import { TYPES_ACCEPTES, dateFutureOuAujourdhui, fichierVersDataUrl, majeur, telephoneValide } from './fichiers';

// Bloc "identite du locataire", commun au nouveau contrat et au locataire deja en place :
// memes champs obligatoires, memes controles que le serveur, et verification des doublons
// pendant la saisie (avant meme d'envoyer le formulaire).
@Component({
  selector: 'app-identite-preneur',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card">
      <h3>{{ numero }}. Identité du locataire</h3>
      <label class="flabel">Civilité</label>
      <select class="input" [(ngModel)]="f.preneur_civilite">
        <option value="">—</option>
        <option value="Monsieur">Monsieur</option>
        <option value="Madame">Madame</option>
      </select>
      <label class="flabel">Nom <span class="req">*</span></label>
      <input class="input" [class.inp-err]="submitted && !f.preneur_nom" placeholder="Nom" [(ngModel)]="f.preneur_nom" (blur)="verifier()"/>
      <label class="flabel">Prénom <span class="req">*</span></label>
      <input class="input" [class.inp-err]="submitted && !f.preneur_prenom" placeholder="Prénom" [(ngModel)]="f.preneur_prenom" (blur)="verifier()"/>
      <label class="flabel">Téléphone <span class="req">*</span></label>
      <input class="input" type="tel" [class.inp-err]="(submitted && !f.preneur_telephone) || (f.preneur_telephone && !telOk())"
        placeholder="77 123 45 67" [(ngModel)]="f.preneur_telephone" (blur)="verifier()"/>
      @if (f.preneur_telephone && !telOk()) { <p class="warn">Numéro invalide (ex : 77 123 45 67 ou +221 77 123 45 67).</p> }
      <label class="flabel">Email de contact <span class="req">*</span></label>
      <input class="input" type="email" [class.inp-err]="submitted && !f.preneur_email" placeholder="email@exemple.com" [(ngModel)]="f.preneur_email" (blur)="verifier()"/>
      <p class="hint">Il y recevra ses identifiants, son code de signature et ses documents.</p>

      <label class="flabel">Date de naissance <span class="req">*</span></label>
      <div class="row3">
        <select class="input" [class.inp-err]="submitted && !dnJour" [(ngModel)]="dnJour" (ngModelChange)="majNaissance()">
          <option value="">Jour</option>
          @for (j of jours; track j) { <option [value]="j">{{ j }}</option> }
        </select>
        <select class="input" [class.inp-err]="submitted && !dnMois" [(ngModel)]="dnMois" (ngModelChange)="majNaissance()">
          <option value="">Mois</option>
          @for (m of mois; track m.v) { <option [value]="m.v">{{ m.l }}</option> }
        </select>
        <select class="input" [class.inp-err]="submitted && !dnAnnee" [(ngModel)]="dnAnnee" (ngModelChange)="majNaissance()">
          <option value="">Année</option>
          @for (a of annees; track a) { <option [value]="a">{{ a }}</option> }
        </select>
      </div>
      <label class="flabel">Lieu de naissance</label>
      <input class="input" placeholder="Lieu de naissance" [(ngModel)]="f.preneur_lieu_naissance"/>
      <label class="flabel">Nationalité</label>
      <input class="input" placeholder="Nationalité" [(ngModel)]="f.preneur_nationalite"/>
      <label class="flabel">Profession</label>
      <input class="input" placeholder="Profession" [(ngModel)]="f.preneur_profession"/>
      <label class="flabel">Adresse actuelle</label>
      <input class="input" placeholder="Adresse" [(ngModel)]="f.preneur_adresse"/>
    </div>

    <div class="card">
      <h3>{{ numero + 1 }}. Pièce d'identité</h3>
      <label class="flabel">Type de pièce <span class="req">*</span></label>
      <select class="input" [(ngModel)]="f.preneur_piece_type">
        <option value="cni">Carte nationale d'identité</option>
        <option value="passeport">Passeport</option>
        <option value="carte_sejour">Carte de séjour</option>
        <option value="permis">Permis de conduire</option>
        <option value="autre">Autre</option>
      </select>
      <label class="flabel">Numéro de pièce <span class="req">*</span></label>
      <input class="input" [class.inp-err]="submitted && !f.preneur_piece_numero" placeholder="Numéro tel qu'inscrit sur la pièce" [(ngModel)]="f.preneur_piece_numero" (blur)="verifier()"/>
      <label class="flabel">Date d'expiration <span class="req">*</span></label>
      <input class="input" type="date" [class.inp-err]="(submitted && !f.preneur_piece_expiration) || (f.preneur_piece_expiration && !expOk())" [(ngModel)]="f.preneur_piece_expiration"/>
      @if (f.preneur_piece_expiration && !expOk()) { <p class="warn">Cette pièce est expirée : demandez une pièce en cours de validité.</p> }

      <label class="flabel">Photo ou scan du recto <span class="req">*</span></label>
      <input class="input" type="file" [accept]="types" (change)="joindre($event, 'piece_recto')"/>
      @if (f.piece_recto) { <p class="okmini">✓ Recto joint</p> }
      <label class="flabel">Photo ou scan du verso @if (f.preneur_piece_type === 'cni') { <span class="req">*</span> }</label>
      <input class="input" type="file" [accept]="types" (change)="joindre($event, 'piece_verso')"/>
      @if (f.piece_verso) { <p class="okmini">✓ Verso joint</p> }
      @if (erreurFichier()) { <p class="warn">{{ erreurFichier() }}</p> }
      <p class="hint">Photo nette, prise au téléphone ou scannée. Conservée de façon confidentielle, visible uniquement par l'agence.</p>
    </div>

    @if (doublons().length) {
      <div class="doublons">
        <b>⚠ Ce locataire semble déjà enregistré :</b>
        <ul>@for (d of doublons(); track d.message) { <li>{{ d.message }}</li> }</ul>
        <span>Vérifiez la saisie. La création sera refusée tant que ce conflit existe.</span>
      </div>
    }
  `,
  styles: [`
    .card{margin-bottom:14px}
    h3{color:var(--ink);margin:0 0 10px;font-size:15px}
    .input{margin-bottom:10px}
    .flabel{display:block;font-size:12px;color:var(--muted);font-weight:600;margin:8px 0 4px}
    .req{color:var(--bad)}
    .inp-err{border-color:var(--bad)!important;background:#fff8f8}
    .row3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}
    .hint{color:var(--muted);font-size:12px;margin:-6px 0 10px}
    .warn{color:var(--bad);font-size:12px;margin:-6px 0 10px}
    .okmini{color:var(--ok);font-size:12px;margin:-6px 0 10px;font-weight:600}
    .doublons{background:#FBEEDD;border:1px solid var(--warn);color:var(--ink);border-radius:10px;padding:10px 12px;margin-bottom:14px;font-size:13px}
    .doublons ul{margin:6px 0;padding-left:18px}
  `],
})
export class IdentitePreneur implements OnInit {
  @Input({ required: true }) f!: any;
  @Input() submitted = false;
  @Input() numero = 2;

  types = TYPES_ACCEPTES;
  doublons = signal<{ champ: string; message: string }[]>([]);
  erreurFichier = signal<string | null>(null);

  dnJour = ''; dnMois = ''; dnAnnee = '';
  jours = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'));
  mois = [
    { v: '01', l: 'Janvier' }, { v: '02', l: 'Février' }, { v: '03', l: 'Mars' }, { v: '04', l: 'Avril' },
    { v: '05', l: 'Mai' }, { v: '06', l: 'Juin' }, { v: '07', l: 'Juillet' }, { v: '08', l: 'Août' },
    { v: '09', l: 'Septembre' }, { v: '10', l: 'Octobre' }, { v: '11', l: 'Novembre' }, { v: '12', l: 'Décembre' },
  ];
  // 18 ans minimum
  annees = Array.from({ length: new Date().getFullYear() - 1919 - 18 }, (_, i) => new Date().getFullYear() - 18 - i);

  // appli sans zone.js : apres un await, une modification de "f" (objet simple) doit
  // signaler explicitement a Angular que l'affichage est a rafraichir
  private requete = 0;

  constructor(private api: Api, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.f.preneur_piece_type ||= 'cni';
    this.f.preneur_nationalite ??= 'Sénégalaise';
  }

  telOk() { return telephoneValide(this.f.preneur_telephone); }
  expOk() { return dateFutureOuAujourdhui(this.f.preneur_piece_expiration); }

  majNaissance() {
    this.f.preneur_date_naissance = this.dnJour && this.dnMois && this.dnAnnee ? `${this.dnAnnee}-${this.dnMois}-${this.dnJour}` : '';
  }

  async joindre(ev: Event, champ: 'piece_recto' | 'piece_verso') {
    this.erreurFichier.set(null);
    const fichier = (ev.target as HTMLInputElement).files?.[0];
    if (!fichier) { this.f[champ] = null; return; }
    try { this.f[champ] = await fichierVersDataUrl(fichier); }
    catch (e: any) { this.f[champ] = null; this.erreurFichier.set(e?.message || 'Fichier illisible.'); }
    this.cdr.markForCheck();
  }

  async verifier() {
    const corps: any = {};
    for (const k of ['preneur_nom', 'preneur_prenom', 'preneur_email', 'preneur_telephone', 'preneur_piece_numero', 'preneur_date_naissance']) {
      if (this.f[k]) corps[k] = this.f[k];
    }
    if (!corps.preneur_email && !corps.preneur_telephone && !corps.preneur_piece_numero) return;
    // seule la reponse a la derniere verification compte : une reponse plus ancienne qui
    // arriverait en retard ne doit pas effacer un doublon trouve entre-temps
    const numero = ++this.requete;
    try {
      const r: any = await this.api.post('/contrats/verifier-doublon', corps);
      if (numero === this.requete) this.doublons.set(r?.doublons || []);
    } catch { /* verification indicative : le serveur refera le controle a l'envoi */ }
  }

  // controles cote navigateur, identiques a ceux du serveur
  erreurs(): string[] {
    const e: string[] = [];
    const f = this.f;
    if (!f.preneur_nom) e.push('Nom');
    if (!f.preneur_prenom) e.push('Prénom');
    if (!f.preneur_telephone) e.push('Téléphone');
    else if (!this.telOk()) e.push('Téléphone (format invalide)');
    if (!f.preneur_email) e.push('Email');
    if (!f.preneur_date_naissance) e.push('Date de naissance');
    else if (!majeur(f.preneur_date_naissance)) e.push('Date de naissance (le locataire doit être majeur)');
    if (!f.preneur_piece_numero) e.push('Numéro de pièce');
    if (!f.preneur_piece_expiration) e.push("Date d'expiration de la pièce");
    else if (!this.expOk()) e.push('Pièce expirée');
    if (!f.piece_recto) e.push('Scan du recto de la pièce');
    if (f.preneur_piece_type === 'cni' && !f.piece_verso) e.push('Scan du verso de la CNI');
    if (this.doublons().length) e.push('Locataire déjà enregistré (voir l\'avertissement)');
    return e;
  }
}
