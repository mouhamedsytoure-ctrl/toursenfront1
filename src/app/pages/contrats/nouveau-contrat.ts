import { Component, signal, OnInit, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Api } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { SignaturePad } from '../../shared/signature-pad';
import { IdentitePreneur } from '../../shared/identite-preneur';
import { SignaturePreneur } from '../../shared/signature-preneur';

@Component({
  selector: 'app-nouveau-contrat',
  standalone: true,
  imports: [FormsModule, SignaturePad, IdentitePreneur, SignaturePreneur],
  template: `
    <a (click)="back()" class="back">← Contrats</a>
    <h1 class="ptitle">Nouveau contrat / locataire</h1>

    @if (!contratCreeId) {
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
            <option [ngValue]="null">— Chambre disponible —</option>
            @for (l of chambresOf(); track l.id) { <option [ngValue]="l">{{ l.reference }} - {{ l.type }} ({{ l.loyer }} FCFA)</option> }
          </select>
        }
      </div>

      <app-identite-preneur #identite [f]="f" [submitted]="submitted" [numero]="2"/>

      <div class="card">
        <h3>4. Contrat</h3>
        <label class="flabel">Composition</label>
        <input class="input" placeholder="ex: 01 Séjour, 01 Chambre..." [(ngModel)]="f.composition"/>
        <label class="flabel">Usage <span class="req">*</span></label>
        <select class="input" [(ngModel)]="f.usage">
          <option value="domestique">Usage domestique</option>
          <option value="commercial">Usage commercial</option>
        </select>
        <label class="flabel">Date de début <span class="req">*</span></label>
        <input class="input" [class.inp-err]="submitted&&!f.date_debut" type="date" [(ngModel)]="f.date_debut"/>
        <label class="flabel">Date de fin <span class="req">*</span></label>
        <input class="input" [class.inp-err]="submitted&&!f.date_fin" type="date" [(ngModel)]="f.date_fin"/>
        <label class="flabel">Loyer (FCFA) <span class="req">*</span></label>
        <input class="input" [class.inp-err]="submitted&&!f.montant_loyer" type="number" placeholder="ex: 150000" [(ngModel)]="f.montant_loyer" (ngModelChange)="onLoyerChange($event)"/>
        <label class="flabel">Caution — nombre de mois de loyer</label>
        <select class="input" [(ngModel)]="moisCaution" (ngModelChange)="onLoyerChange(f.montant_loyer)">
          <option [ngValue]="1">1 mois</option>
          <option [ngValue]="2">2 mois</option>
          <option [ngValue]="3">3 mois</option>
          <option [ngValue]="4">4 mois</option>
          <option [ngValue]="null">Personnalisé (saisie libre)</option>
        </select>
        <label class="flabel">Caution (FCFA)</label>
        <input class="input" type="number" placeholder="ex: 300000" [(ngModel)]="f.caution" [disabled]="moisCaution !== null"/>
        <p class="hint">@if (moisCaution !== null) { Calculée automatiquement ({{ moisCaution }} mois de loyer). } @else { Saisie libre — modifiez le montant directement. }</p>
        <label class="flabel">Jour d'échéance</label>
        <input class="input" type="number" placeholder="1 à 31 (par défaut : 5)" [(ngModel)]="f.jour_echeance"/>
        <label class="flabel">Mot de passe (laisser vide = généré automatiquement, 8 caractères minimum)</label>
        <input class="input" placeholder="Optionnel" [(ngModel)]="f.password"/>
      </div>

      @if (error()) { <div class="err">{{ error() }}</div> }
      <button class="btn btn-ink full" [disabled]="saving()" (click)="save()">
        {{ saving() ? 'Création...' : 'Créer le contrat' }}
      </button>
      <p class="note">Une fois signé par les deux parties, le contrat est figé : il ne peut plus être modifié (un renouvellement passe par un avenant signé).</p>
    } @else {
      <div class="ok">
        Compte créé.<br/>
        Identifiant de connexion : <b>{{ emailConnexion() }}</b><br/>
        @if (motDePasse()) { Mot de passe provisoire : <b>{{ motDePasse() }}</b> }
      </div>

      @if (!signatureAgence()) {
        <div class="card">
          <h3>Signature de l'agence</h3>
          <p class="hint">Signez ci-dessous en tant que bailleur (SITS SUARL). Le locataire signera ensuite, sur place ou depuis chez lui.</p>
          @if (estSuperAdmin()) { <label class="chk"><input type="checkbox" [(ngModel)]="enregistrerParDefaut"/> Enregistrer comme signature par défaut de l'agence (ne plus redemander pour les prochains contrats)</label> }
          <app-signature-pad (signed)="signerBailleur($event)"/>
          @if (signatureErreur()) { <div class="err">{{ signatureErreur() }}</div> }
        </div>
      } @else if (signeParLocataire()) {
        <div class="ok">✓ Contrat signé par les deux parties. {{ emailEnvoye() ? 'Le contrat signé part par email au locataire (sous quelques minutes).' : '' }}</div>
        <button class="btn btn-ink full" (click)="continuer()">Voir le contrat</button>
      } @else {
        <div class="ok">✓ Contrat signé par l'agence.</div>
        <div class="card">
          <h3>Signature du locataire</h3>
          <div class="choix">
            <button class="btn" [class.btn-ink]="mode()==='place'" [class.ghost]="mode()!=='place'" (click)="mode.set('place')">Il est présent</button>
            <button class="btn" [class.btn-ink]="mode()==='distance'" [class.ghost]="mode()!=='distance'" (click)="mode.set('distance')">Il signera de chez lui</button>
          </div>
          @if (mode()==='place') {
            <app-signature-preneur base="/contrats" [id]="contratCreeId" [surPlace]="true" (signe)="apresSignaturePreneur($event)"/>
          } @else if (mode()==='distance') {
            <p class="hint">Il recevra ses identifiants par email. À sa connexion, son contrat s'affiche : il le lit, reçoit un code et signe.
              Des rappels automatiques lui sont envoyés s'il tarde (3, 7 et 11 jours).</p>
            @if (invitationEnvoyee()) {
              <div class="ok">✓ Email envoyé.</div>
            } @else {
              <button class="btn btn-ink full" [disabled]="invitationBusy()" (click)="envoyerInvitation()">
                {{ invitationBusy() ? 'Envoi...' : 'Envoyer ses identifiants par email' }}
              </button>
            }
            @if (signatureErreur()) { <div class="err">{{ signatureErreur() }}</div> }
          }
        </div>
        <button class="btn ghost full" (click)="continuer()">Voir le contrat</button>
      }
    }
  `,
  styles: [`
    .back{color:var(--ink);text-decoration:none;font-weight:600;cursor:pointer;display:inline-block;margin-bottom:8px}
    .ptitle{color:var(--ink);margin:6px 0 16px}
    .card{margin-bottom:14px}
    h3{color:var(--ink);margin:0 0 10px;font-size:15px}
    .input{margin-bottom:10px}
    .full{width:100%;margin-top:6px}
    .err{color:var(--bad);margin:10px 0}
    .ok{color:var(--ok);margin:10px 0;background:#E7F1EC;padding:10px;border-radius:10px}
    .ghost{background:#fff;border:1px solid var(--ink);color:var(--ink)}
    .note{color:var(--muted);font-size:12px;text-align:center;margin-top:8px}
    .hint{color:var(--muted);font-size:12px;margin:-6px 0 10px}
    .flabel{display:block;font-size:12px;color:var(--muted);font-weight:600;margin:8px 0 4px}
    .req{color:var(--bad)}
    .inp-err{border-color:var(--bad)!important;background:#fff8f8}
    .chk{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--muted);margin-bottom:10px}
    .chk input{width:auto}
    .choix{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px}
  `],
})
export class NouveauContrat implements OnInit {
  @ViewChild('identite') identite?: IdentitePreneur;

  immeubles = signal<any[]>([]);
  dispo = signal<any[]>([]);
  immeubleId: number | null = null;
  etage: number | null = null;
  chambre: any = null;
  saving = signal(false);
  error = signal<string | null>(null);
  motDePasse = signal<string | null>(null);
  emailConnexion = signal<string | null>(null);
  emailEnvoye = signal(false);
  signatureAgence = signal(false);
  signeParLocataire = signal(false);
  signatureErreur = signal<string | null>(null);
  enregistrerParDefaut = true;
  invitationBusy = signal(false);
  invitationEnvoyee = signal(false);
  mode = signal<'place' | 'distance' | null>(null);
  contratCreeId: number = 0;
  submitted = false;

  f: any = {
    preneur_civilite: '', preneur_nom: '', preneur_prenom: '', preneur_telephone: '',
    preneur_email: '', preneur_adresse: '', preneur_profession: '', preneur_nationalite: 'Sénégalaise',
    preneur_lieu_naissance: '', preneur_date_naissance: '',
    preneur_piece_type: 'cni', preneur_piece_numero: '', preneur_piece_expiration: '',
    piece_recto: null, piece_verso: null,
    composition: '', usage: 'domestique',
    date_debut: '', date_fin: '', montant_loyer: null, caution: null, jour_echeance: 5, password: '',
  };
  moisCaution: number | null = 3;

  constructor(private api: Api, private router: Router, private auth: AuthService) {}
  // seul le super admin peut fixer la signature par defaut de l'agence
  estSuperAdmin() { return this.auth.role() === 'super_admin'; }
  async ngOnInit() { this.immeubles.set(await this.api.get('/immeubles')); }
  back() { this.router.navigate(['/app/contrats']); }

  async onImmeuble(id: number | null) {
    this.etage = null; this.chambre = null; this.dispo.set([]);
    if (id) this.dispo.set(await this.api.get('/logements?immeuble_id=' + id + '&statut=disponible'));
  }
  etages(): number[] { const s = new Set<number>(); this.dispo().forEach(l => s.add(l.etage ?? 0)); return [...s].sort((a, b) => a - b); }
  chambresOf(): any[] { return this.dispo().filter(l => (l.etage ?? 0) === this.etage); }
  etageLabel(e: number) { return e === 0 ? 'Rez-de-chaussée' : (e === 1 ? '1er étage' : e + 'e étage'); }
  onChambre(l: any) {
    if (!l) return;
    if (!this.f.montant_loyer) this.f.montant_loyer = Math.round(l.loyer);
    this.onLoyerChange(this.f.montant_loyer);
  }
  onLoyerChange(loyer: number | null) {
    if (loyer && this.moisCaution !== null) this.f.caution = Math.round(loyer * this.moisCaution);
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
    if (this.f.password && this.f.password.length < 8) manquants.push('Mot de passe (8 caractères minimum)');
    if (manquants.length > 0) { this.error.set('À compléter : ' + manquants.join(', ') + '.'); return; }

    this.saving.set(true);
    try {
      const body = { ...this.f, logement_id: this.chambre.id };
      Object.keys(body).forEach(k => { if (body[k] === '' || body[k] === null) delete body[k]; });
      const res: any = await this.api.post('/contrats', body);
      this.contratCreeId = res.contrat.id;
      this.motDePasse.set(res?.mot_de_passe || null);
      this.emailConnexion.set(res?.email_connexion || null);
      // signature d'agence par defaut deja appliquee cote serveur
      this.signatureAgence.set(!!res?.contrat?.signature_bailleur);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e: any) {
      this.error.set(premiereErreur(e) || 'Erreur lors de la création.');
    } finally { this.saving.set(false); }
  }

  async signerBailleur(signature: string) {
    this.signatureErreur.set(null);
    try {
      await this.api.post(`/contrats/${this.contratCreeId}/signer`, {
        role: 'bailleur', signature, enregistrer_defaut: this.enregistrerParDefaut,
      });
      this.signatureAgence.set(true);
    } catch (e: any) {
      this.signatureErreur.set(e?.error?.message || "Impossible d'enregistrer la signature.");
    }
  }

  apresSignaturePreneur(res: any) {
    this.emailEnvoye.set(res?.email_envoye === true);
    this.signeParLocataire.set(true);
  }

  async envoyerInvitation() {
    this.invitationBusy.set(true);
    this.signatureErreur.set(null);
    try {
      await this.api.post(`/contrats/${this.contratCreeId}/envoyer-invitation-signature`, {});
      this.invitationEnvoyee.set(true);
    } catch (e: any) {
      this.signatureErreur.set(e?.error?.message || "Impossible d'envoyer l'email.");
    } finally { this.invitationBusy.set(false); }
  }

  continuer() {
    if (this.contratCreeId) { this.router.navigate(['/app/contrats', this.contratCreeId]); }
  }
}

// message d'erreur lisible : message serveur, sinon la premiere erreur de validation
export function premiereErreur(e: any): string | null {
  const err = e?.error;
  if (err?.errors) {
    const premiere = Object.values(err.errors)[0] as string[] | undefined;
    if (premiere?.[0]) return premiere[0];
  }
  return err?.message || null;
}
