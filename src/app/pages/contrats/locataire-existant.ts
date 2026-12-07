import { ChangeDetectorRef, Component, signal, OnInit, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Api } from '../../core/api.service';
import { IdentitePreneur } from '../../shared/identite-preneur';
import { TYPES_ACCEPTES, fichierVersDataUrl } from '../../shared/fichiers';
import { premiereErreur } from './nouveau-contrat';

@Component({
  selector: 'app-locataire-existant',
  standalone: true,
  imports: [FormsModule, IdentitePreneur],
  template: `
    <a (click)="back()" class="back">← Locataires</a>
    <h1 class="ptitle">Locataire déjà en place</h1>
    <p class="hint">Pour quelqu'un qui loue déjà chez SITS avant l'application. Même exigence d'identité qu'un nouveau
      locataire, et son bail doit être signé dans tous les cas : électroniquement à sa première connexion, ou par le
      scan de son bail papier déjà signé.</p>

    <div class="card">
      <h3>1. Logement</h3>
      <select class="input" [(ngModel)]="immeubleId" (ngModelChange)="onImmeuble($event)">
        <option [ngValue]="null">— Choisir un immeuble —</option>
        @for (im of immeubles(); track im.id) { <option [ngValue]="im.id">{{ im.nom }}</option> }
      </select>
      @if (immeubleId) {
        <select class="input" [(ngModel)]="etage" (ngModelChange)="chambre=null">
          <option [ngValue]="null">— Étage —</option>
          @for (e of etages(); track e) { <option [ngValue]="e">{{ etageLabel(e) }}</option> }
        </select>
      }
      @if (etage !== null) {
        <select class="input" [(ngModel)]="chambre" (ngModelChange)="onChambre($event)">
          <option [ngValue]="null">— Logement —</option>
          @for (l of logementsOf(); track l.id) { <option [ngValue]="l">{{ l.reference }} - {{ l.type }} ({{ l.statut }})</option> }
        </select>
        <p class="hint">Tous les logements de l'étage sont listés, même ceux déjà marqués « loué ».</p>
      }
    </div>

    <app-identite-preneur #identite [f]="f" [submitted]="submitted" [numero]="2"/>

    <div class="card">
      <h3>4. Location</h3>
      <label class="flabel">Date de début du bail <span class="req">*</span></label>
      <input class="input" [class.inp-err]="submitted&&!f.date_debut" type="date" [(ngModel)]="f.date_debut"/>
      <label class="flabel">Date de fin du bail <span class="req">*</span></label>
      <input class="input" [class.inp-err]="submitted&&!f.date_fin" type="date" [(ngModel)]="f.date_fin"/>
      <label class="flabel">Loyer (FCFA) <span class="req">*</span></label>
      <input class="input" [class.inp-err]="submitted&&!f.montant_loyer" type="number" placeholder="ex: 150000" [(ngModel)]="f.montant_loyer"/>
      <label class="flabel">Caution versée (FCFA)</label>
      <input class="input" type="number" min="0" placeholder="ex: 300000 (laisser vide si aucune)" [(ngModel)]="f.caution"/>
      <label class="flabel">Jour d'échéance</label>
      <input class="input" type="number" placeholder="5 par défaut" [(ngModel)]="f.jour_echeance"/>
    </div>

    <div class="card">
      <h3>5. Signature du bail <span class="req">*</span></h3>
      <label class="radio">
        <input type="radio" name="mode" value="electronique" [(ngModel)]="f.mode_signature"/>
        <span><b>Signature électronique à sa première connexion</b><br/>
          Son espace s'ouvre sur le bail : il le lit, reçoit un code par email et signe. Rappels automatiques s'il tarde.</span>
      </label>
      <label class="radio">
        <input type="radio" name="mode" value="papier" [(ngModel)]="f.mode_signature"/>
        <span><b>Il a déjà signé un bail papier</b><br/>
          Joignez le scan (PDF ou photos) du bail signé par les deux parties : il fera foi.</span>
      </label>
      @if (f.mode_signature === 'papier') {
        <label class="flabel">Scan du bail papier signé <span class="req">*</span></label>
        <input class="input" type="file" [accept]="types" (change)="joindreBail($event)"/>
        @if (f.bail_papier) { <p class="okmini">✓ Bail joint</p> }
        @if (erreurBail()) { <p class="warnmini">{{ erreurBail() }}</p> }
      }
    </div>

    @if (error()) { <div class="err">{{ error() }}</div> }
    @if (emailConnexion()) {
      <div class="ok">
        Compte créé.
        @if (emailEnvoye()) {
          Un email va être envoyé à {{ f.preneur_email }} (sous quelques minutes).
        } @else {
          <b>⚠ L'email n'a pas pu être mis en attente d'envoi</b> (à communiquer vous-même pour l'instant).
        }
        <br/>
        Identifiant de connexion : <b>{{ emailConnexion() }}</b><br/>
        Mot de passe : <b>{{ motDePasse() }}</b>
        @if (f.mode_signature === 'electronique') { <br/>Il devra signer son bail à sa première connexion. }
      </div>
      <button class="btn btn-ink full" (click)="continuer()">Voir le contrat</button>
    } @else {
      <button class="btn btn-ink full" [disabled]="saving()" (click)="save()">
        {{ saving() ? 'Création...' : 'Créer' }}
      </button>
    }
  `,
  styles: [`
    .back{color:var(--ink);text-decoration:none;font-weight:600;cursor:pointer;display:inline-block;margin-bottom:8px}
    .ptitle{color:var(--ink);margin:6px 0 6px}
    .hint{color:var(--muted);font-size:12px;margin:0 0 14px}
    .card{margin-bottom:14px}
    h3{color:var(--ink);margin:0 0 10px;font-size:15px}
    .input{margin-bottom:10px}
    .full{width:100%;margin-top:6px}
    .err{color:var(--bad);margin:10px 0}
    .ok{color:var(--ok);margin:10px 0;background:#E7F1EC;padding:10px;border-radius:10px}
    .flabel{display:block;font-size:12px;color:var(--muted);font-weight:600;margin:8px 0 4px}
    .req{color:var(--bad)}
    .inp-err{border-color:var(--bad)!important;background:#fff8f8}
    .radio{display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid var(--line);border-radius:10px;margin-bottom:8px;font-size:13px;color:var(--muted);cursor:pointer}
    .radio input{width:auto;margin-top:3px}
    .radio b{color:var(--ink)}
    .okmini{color:var(--ok);font-size:12px;margin:-6px 0 10px;font-weight:600}
    .warnmini{color:var(--bad);font-size:12px;margin:-6px 0 10px}
  `],
})
export class LocataireExistant implements OnInit {
  @ViewChild('identite') identite?: IdentitePreneur;

  immeubles = signal<any[]>([]);
  logements = signal<any[]>([]);
  immeubleId: number | null = null;
  etage: number | null = null;
  chambre: any = null;
  saving = signal(false);
  error = signal<string | null>(null);
  erreurBail = signal<string | null>(null);
  motDePasse = signal<string | null>(null);
  emailConnexion = signal<string | null>(null);
  emailEnvoye = signal(true);
  contratCreeId: number | null = null;
  submitted = false;
  types = TYPES_ACCEPTES;

  f: any = {
    preneur_civilite: '', preneur_nom: '', preneur_prenom: '', preneur_email: '', preneur_telephone: '',
    preneur_date_naissance: '', preneur_lieu_naissance: '', preneur_nationalite: 'Sénégalaise',
    preneur_profession: '', preneur_adresse: '',
    preneur_piece_type: 'cni', preneur_piece_numero: '', preneur_piece_expiration: '',
    piece_recto: null, piece_verso: null,
    date_debut: '', date_fin: '', montant_loyer: null, caution: null, jour_echeance: 5,
    mode_signature: '', bail_papier: null,
  };

  constructor(private api: Api, private router: Router, private cdr: ChangeDetectorRef) {}
  async ngOnInit() { this.immeubles.set(await this.api.get('/immeubles')); }
  back() { this.router.navigate(['/app/locataires']); }

  async onImmeuble(id: number | null) {
    this.etage = null; this.chambre = null; this.logements.set([]);
    if (id) this.logements.set(await this.api.get('/logements?immeuble_id=' + id));
  }
  etages(): number[] { const s = new Set<number>(); this.logements().forEach(l => s.add(l.etage ?? 0)); return [...s].sort((a, b) => a - b); }
  logementsOf(): any[] { return this.logements().filter(l => (l.etage ?? 0) === this.etage); }
  etageLabel(e: number) { return e === 0 ? 'Rez-de-chaussée' : (e === 1 ? '1er étage' : e + 'e étage'); }
  onChambre(l: any) {
    if (l && !this.f.montant_loyer) this.f.montant_loyer = Math.round(l.loyer);
  }

  async joindreBail(ev: Event) {
    this.erreurBail.set(null);
    const fichier = (ev.target as HTMLInputElement).files?.[0];
    if (!fichier) { this.f.bail_papier = null; return; }
    try { this.f.bail_papier = await fichierVersDataUrl(fichier, 12); }
    catch (e: any) { this.f.bail_papier = null; this.erreurBail.set(e?.message || 'Fichier illisible.'); }
    this.cdr.markForCheck(); // appli sans zone.js : rafraichit "✓ Bail joint"
  }

  async save() {
    this.submitted = true;
    this.error.set(null);
    if (!this.chambre) { this.error.set('Choisissez un logement.'); return; }
    const manquants = [...(this.identite?.erreurs() ?? [])];
    if (!this.f.date_debut) manquants.push('Date de début');
    if (!this.f.date_fin) manquants.push('Date de fin');
    else if (this.f.date_debut && this.f.date_fin <= this.f.date_debut) manquants.push('Date de fin (doit être après le début)');
    if (!this.f.montant_loyer) manquants.push('Loyer');
    if (!this.f.mode_signature) manquants.push('Mode de signature du bail');
    if (this.f.mode_signature === 'papier' && !this.f.bail_papier) manquants.push('Scan du bail papier');
    if (manquants.length > 0) { this.error.set('À compléter : ' + manquants.join(', ') + '.'); return; }

    this.saving.set(true);
    try {
      const body: any = { ...this.f, logement_id: this.chambre.id };
      Object.keys(body).forEach(k => { if (body[k] === '' || body[k] === null) delete body[k]; });
      const res: any = await this.api.post('/contrats/deja-present', body);
      this.contratCreeId = res.contrat.id;
      this.motDePasse.set(res.mot_de_passe);
      this.emailEnvoye.set(res?.email_envoye !== false);
      this.emailConnexion.set(res?.email_connexion || null);
    } catch (e: any) {
      this.error.set(premiereErreur(e) || 'Erreur lors de la création.');
    } finally { this.saving.set(false); }
  }

  continuer() {
    if (this.contratCreeId) { this.router.navigate(['/app/contrats', this.contratCreeId]); }
  }
}
