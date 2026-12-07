import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { SignaturePad } from '../../shared/signature-pad';
import { signatureDepuisImage } from '../../shared/fichiers';

@Component({
  selector: 'app-profil',
  standalone: true,
  imports: [FormsModule, SignaturePad],
  template: `
    <div class="wrap">
      <h3 class="ttl">Mon profil</h3>
      <p class="hint">Modifiez vos informations ou votre mot de passe. Laissez le mot de passe vide pour ne pas le changer.</p>

      <label class="flabel">Nom</label>
      <input class="input" [(ngModel)]="f.name"/>
      <label class="flabel">Email</label>
      <input class="input" [(ngModel)]="f.email"/>
      <label class="flabel">Téléphone</label>
      <input class="input" [(ngModel)]="f.telephone"/>
      <label class="flabel">Nouveau mot de passe</label>
      <input class="input" type="password" placeholder="8 caractères minimum (vide = inchangé)" [(ngModel)]="f.password"/>
      <label class="flabel">Confirmer le nouveau mot de passe</label>
      <input class="input" type="password" placeholder="Retapez le mot de passe" [(ngModel)]="f.password_confirm"/>

      @if (error()) { <div class="err">{{ error() }}</div> }
      @if (ok()) { <div class="ok">{{ ok() }}</div> }

      <button class="btn btn-ink" [disabled]="saving()" (click)="save()">
        {{ saving() ? 'Enregistrement...' : 'Enregistrer' }}
      </button>

      @if (auth.role() === 'super_admin') {
        <h3 class="ttl" style="margin-top:28px">Code de suppression</h3>
        <p class="hint">Requis pour toute suppression définitive (contrat, logement, immeuble). Toi seul peux
          le changer, en connaissant le code actuel.</p>
        <label class="flabel">Code actuel</label>
        <input class="input" type="password" [(ngModel)]="codeForm.ancien"/>
        <label class="flabel">Nouveau code</label>
        <input class="input" type="password" [(ngModel)]="codeForm.nouveau"/>
        @if (codeErr()) { <div class="err">{{ codeErr() }}</div> }
        @if (codeOk()) { <div class="ok">{{ codeOk() }}</div> }
        <button class="btn btn-ink" [disabled]="codeSaving()" (click)="changerCode()">
          {{ codeSaving() ? 'Enregistrement...' : 'Changer le code' }}
        </button>

        <h3 class="ttl" style="margin-top:28px">Signature de l'agence (bailleur)</h3>
        <p class="hint">Apposée automatiquement sur chaque nouveau contrat et avenant. La changer ne modifie pas
          les documents déjà signés : ils restent figés avec la signature d'origine.</p>
        @if (sigAgence(); as s) {
          <img class="sig" [src]="s.signature" alt="Signature actuelle de l'agence"/>
          <p class="hint">Enregistrée par {{ s.enregistre_par || '—' }} le {{ dateFr(s.updated_at) }}.</p>
        } @else {
          <p class="hint"><b>Aucune signature enregistrée</b> : l'agence devra signer chaque contrat à la main.</p>
        }
        @if (sigApercu(); as apercu) {
          <p class="hint">Aperçu de la signature importée (fond retiré, recadrée) :</p>
          <div class="apercu"><img [src]="apercu" alt="Aperçu"/></div>
          <div class="row">
            <button class="btn btn-ink" (click)="enregistrerSignature(apercu)">Utiliser cette signature</button>
            <button class="btn ghost" (click)="sigApercu.set(null)">Annuler</button>
          </div>
        } @else if (sigEdition() === 'dessin') {
          <p class="hint">Signez ci-dessous au nom de SITS SUARL, puis validez.</p>
          <app-signature-pad (signed)="enregistrerSignature($event)"/>
          <button class="lien" (click)="sigEdition.set(null)">Annuler</button>
        } @else {
          <div class="choix">
            <label class="btn btn-ink">📷 Importer une image de signature
              <input type="file" hidden accept="image/jpeg,image/png,image/webp" (change)="importerSignature($event)"/></label>
            <button class="btn ghost" (click)="sigEdition.set('dessin'); sigErr.set(null); sigOk.set(null)">✍️ Signer à l'écran</button>
            @if (sigAgence()) { <button class="btn ghost danger" (click)="supprimerSignature()">Supprimer</button> }
          </div>
          <p class="hint astuce">Le plus simple : signer au stylo noir ou bleu foncé sur une feuille blanche, prendre la photo
            bien à plat et bien éclairée (ou exporter l'image depuis une tablette / Samsung Note), puis l'importer ici.
            Le fond est retiré automatiquement.</p>
        }
        @if (sigErr()) { <div class="err">{{ sigErr() }}</div> }
        @if (sigOk()) { <div class="ok">{{ sigOk() }}</div> }
      }
    </div>
  `,
  styles: [`
    .wrap{max-width:420px}
    .ttl{color:var(--ink);margin:0 0 4px}
    .hint{color:var(--muted);font-size:12px;margin:0 0 14px}
    .input{margin-bottom:10px;width:100%}
    .flabel{display:block;font-size:12px;color:var(--muted);font-weight:600;margin:8px 0 4px}
    .err{color:var(--bad);margin:10px 0;font-size:13px}
    .ok{color:var(--ok);margin:10px 0;background:#E7F1EC;padding:10px;border-radius:10px;font-size:13px}
    .btn{margin-top:8px}
    .sig{max-width:260px;width:100%;background:#fff;border:1px solid var(--line);border-radius:8px;margin:4px 0}
    .row,.choix{display:flex;gap:10px;flex-wrap:wrap}
    .choix .btn{cursor:pointer}
    .apercu{background:repeating-conic-gradient(#eee 0 25%,#fff 0 50%) 0 0/16px 16px;border:1px solid var(--line);border-radius:8px;padding:10px;text-align:center}
    .apercu img{max-width:100%;max-height:160px}
    .astuce{margin-top:10px}
    .ghost{background:#fff;border:1px solid var(--ink);color:var(--ink)}
    .ghost.danger{border-color:var(--bad);color:var(--bad)}
    .lien{background:none;border:none;color:var(--ink);text-decoration:underline;cursor:pointer;padding:0;margin-top:8px;font-size:13px}
  `],
})
export class Profil implements OnInit {
  saving = signal(false);
  error = signal<string | null>(null);
  ok = signal<string | null>(null);

  f: any = { name: '', email: '', telephone: '', password: '', password_confirm: '' };

  codeForm = { ancien: '', nouveau: '' };
  codeSaving = signal(false);
  codeErr = signal<string | null>(null);
  codeOk = signal<string | null>(null);

  sigAgence = signal<any>(null);
  sigEdition = signal<'dessin' | null>(null);
  sigApercu = signal<string | null>(null);
  sigErr = signal<string | null>(null);
  sigOk = signal<string | null>(null);

  constructor(private api: Api, public auth: AuthService) {}

  ngOnInit() {
    const u = this.auth.user();
    this.f.name = u?.name || '';
    this.f.email = u?.email || '';
    this.f.telephone = u?.telephone || '';
    if (this.auth.role() === 'super_admin') this.chargerSignature();
  }

  async chargerSignature() {
    try { this.sigAgence.set(await this.api.get('/signature-agence')); } catch { this.sigAgence.set(null); }
  }

  async enregistrerSignature(signature: string) {
    this.sigErr.set(null); this.sigOk.set(null);
    try {
      this.sigAgence.set(await this.api.put('/signature-agence', { signature }));
      this.sigEdition.set(null);
      this.sigApercu.set(null);
      this.sigOk.set('Nouvelle signature enregistrée : elle sera utilisée pour les prochains contrats et avenants.');
    } catch (e: any) {
      this.sigErr.set(e?.error?.message || "Impossible d'enregistrer la signature.");
    }
  }

  async importerSignature(ev: Event) {
    this.sigErr.set(null); this.sigOk.set(null);
    const input = ev.target as HTMLInputElement;
    const fichier = input.files?.[0];
    input.value = ''; // permet de re-choisir le meme fichier apres un essai
    if (!fichier) return;
    try { this.sigApercu.set(await signatureDepuisImage(fichier)); }
    catch (e: any) { this.sigErr.set(e?.message || 'Image illisible.'); }
  }

  async supprimerSignature() {
    if (!confirm("Supprimer la signature de l'agence ? Il faudra signer chaque nouveau contrat à la main.")) return;
    this.sigErr.set(null); this.sigOk.set(null);
    try {
      await this.api.del('/signature-agence');
      this.sigAgence.set(null);
      this.sigOk.set('Signature supprimée.');
    } catch (e: any) {
      this.sigErr.set(e?.error?.message || 'Suppression impossible.');
    }
  }

  dateFr(v: any): string {
    const d = new Date(v);
    return !v || isNaN(+d) ? '—' : d.toLocaleDateString('fr-FR') + ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  async save() {
    this.error.set(null);
    this.ok.set(null);

    if (this.f.password && this.f.password.length < 8) {
      this.error.set('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (this.f.password && this.f.password !== this.f.password_confirm) {
      this.error.set('Les deux mots de passe ne correspondent pas.');
      return;
    }

    const body: any = { name: this.f.name, email: this.f.email, telephone: this.f.telephone };
    if (this.f.password) body.password = this.f.password;

    this.saving.set(true);
    try {
      const res: any = await this.api.put('/profil', body);
      this.auth.setUser(res.user);
      this.f.password = '';
      this.f.password_confirm = '';
      this.ok.set('Profil mis à jour.' + (body.password ? ' Nouveau mot de passe pris en compte.' : ''));
    } catch (e: any) {
      this.error.set(e?.error?.message || e?.error?.errors?.email?.[0] || 'Erreur lors de la mise à jour.');
    } finally { this.saving.set(false); }
  }

  async changerCode() {
    this.codeErr.set(null); this.codeOk.set(null);
    if (!this.codeForm.ancien || !this.codeForm.nouveau) {
      this.codeErr.set('Renseigne le code actuel et le nouveau.');
      return;
    }
    this.codeSaving.set(true);
    try {
      await this.api.put('/code-suppression', {
        ancien_code: this.codeForm.ancien, nouveau_code: this.codeForm.nouveau,
      });
      this.codeOk.set('Code de suppression mis à jour.');
      this.codeForm = { ancien: '', nouveau: '' };
    } catch (e: any) {
      this.codeErr.set(e?.error?.message || 'Mise à jour impossible.');
    } finally { this.codeSaving.set(false); }
  }
}
