import { Component, signal, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Api, fcfa } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { SignaturePad } from '../../shared/signature-pad';
import { SignaturePreneur } from '../../shared/signature-preneur';
import { DepartLocataire } from './depart-locataire';
import { HistoriqueContrat } from './historique-contrat';
import { TYPES_ACCEPTES, fichierVersDataUrl } from '../../shared/fichiers';
import { premiereErreur } from './nouveau-contrat';

const METHODES: Record<string, string> = {
  a_distance: 'à distance, depuis son espace',
  sur_place: "sur place, sur l'appareil de l'agence",
  agence: "par un membre de l'agence",
  signature_par_defaut: "signature enregistrée de l'agence",
};
const PIECES: Record<string, string> = {
  cni: 'CNI', passeport: 'Passeport', carte_sejour: 'Carte de séjour', permis: 'Permis', autre: 'Pièce',
};

@Component({
  selector: 'app-contrat-detail',
  standalone: true,
  imports: [RouterLink, FormsModule, SignaturePad, SignaturePreneur, DepartLocataire, HistoriqueContrat],
  template: `
    <a routerLink="/app/contrats" class="back">← Contrats</a>
    @if (loading()) { <p class="muted">Chargement...</p> }
    @else if (c(); as ct) {
      <h1 class="ptitle">{{ nom(ct) }}</h1>
      <div class="badges">
        <span class="badge" [style.background]="bg(ct)" [style.color]="fg(ct)">{{ statutLabel(ct.statut) }}</span>
        @if (ct.est_entierement_signe) { <span class="badge okb">✓ Signé</span> } @else if (!ct.archived_at) { <span class="badge warn">À signer</span> }
        @if (ct.mode_signature === 'papier') { <span class="badge muted2">Bail papier</span> }
        @if (ct.deja_en_place) { <span class="badge muted2">Déjà en place</span> }
        @if (ct.est_bloque) { <span class="badge warn">Bloqué</span> }
        @if (ct.archived_at) { <span class="badge muted2">Archivé</span> }
      </div>

      <div class="card grid2">
        <div><span>Logement</span><b>{{ logement(ct) }}</b></div>
        <div><span>Téléphone</span><b>{{ ct.preneur_telephone || '—' }}</b></div>
        <div><span>Email de contact</span><b>{{ ct.preneur_email || '—' }}</b></div>
        <div><span>Identifiant de connexion</span><b>{{ ct.locataire?.email || '—' }}</b></div>
        <div><span>Né(e) le</span><b>{{ d(ct.preneur_date_naissance) || '—' }} {{ ct.preneur_lieu_naissance ? 'à ' + ct.preneur_lieu_naissance : '' }}</b></div>
        <div><span>Adresse</span><b>{{ ct.preneur_adresse || '—' }}</b></div>
        <div><span>Profession</span><b>{{ ct.preneur_profession || '—' }}</b></div>
        <div><span>Nationalité</span><b>{{ ct.preneur_nationalite || '—' }}</b></div>
        <div><span>Pièce</span><b>{{ pieceLabel(ct) }} {{ ct.preneur_piece_numero || '—' }}</b></div>
        <div><span>Expiration de la pièce</span>
          <b [class.rouge]="pieceExpiree(ct)">{{ d(ct.preneur_piece_expiration) || '—' }} {{ pieceExpiree(ct) ? '(expirée)' : '' }}</b></div>
        <div><span>Loyer</span><b>{{ fcfa(ct.montant_loyer) }} FCFA</b></div>
        <div><span>Période</span><b>{{ d(ct.date_debut) }} → {{ d(ct.date_fin) }}</b></div>
      </div>

      <div class="actions">
        <button class="btn btn-ink" (click)="voirTexte()">Voir le texte</button>
        <button class="btn btn-gold" (click)="ouvrir('/contrats/' + ct.id + '/pdf')">
          {{ ct.mode_signature === 'papier' ? 'Ouvrir le bail papier signé' : (ct.est_entierement_signe ? 'PDF signé (avec certificat)' : 'PDF (projet non signé)') }}
        </button>
      </div>

      <!-- DOSSIER D'IDENTITE -->
      <h3>Pièce d'identité</h3>
      <div class="card">
        <div class="docs">
          @for (t of ['piece_recto', 'piece_verso']; track t) {
            <div class="docbox">
              <span class="muted">{{ t === 'piece_recto' ? 'Recto' : 'Verso' }}</span>
              @if (aDocument(ct, t)) {
                @if (apercus()[t]; as url) {
                  @if (estImage(ct, t)) { <img class="doc" [src]="url" alt=""/> }
                  <button class="lien" (click)="ouvrir('/contrats/' + ct.id + '/documents/' + t)">Ouvrir</button>
                } @else {
                  <button class="btn ghost" (click)="chargerApercu(t)">Afficher</button>
                }
              } @else {
                <span class="rouge">Manquant</span>
              }
              <label class="lien">{{ aDocument(ct, t) ? 'Remplacer' : 'Ajouter' }}
                <input type="file" hidden [accept]="types" (change)="ajouterDocument($event, t)"/></label>
            </div>
          }
        </div>
        @if (piece(); as p) { <p class="muted">Ancienne photo : </p><img class="doc" [src]="p" alt=""/> }
        @if (docErreur()) { <div class="err">{{ docErreur() }}</div> }
      </div>

      <!-- SIGNATURE (masquee pour un contrat archive jamais signe : plus rien a signer) -->
      @if (!ct.archived_at || ct.est_entierement_signe || ct.mode_signature === 'papier') {
      <h3>Signature du contrat</h3>
      <div class="card">
        @if (ct.mode_signature === 'papier') {
          <p class="muted">✓ Bail papier signé à la main par les deux parties, scanné et joint au dossier. Il fait foi.</p>
          <button class="btn ghost" (click)="ouvrir('/contrats/' + ct.id + '/pdf')">Ouvrir le scan</button>
        } @else if (!ct.signature_bailleur) {
          <p class="muted">L'agence n'a pas encore signé ce contrat.</p>
          @if (estSuperAdmin()) { <label class="chk"><input type="checkbox" [(ngModel)]="enregistrerParDefaut"/> Enregistrer comme signature par défaut de l'agence</label> }
          <app-signature-pad (signed)="signerBailleur($event)"/>
          @if (ct.deja_en_place) {
            <p class="muted" style="margin-top:12px">Ce locataire a déjà un bail papier signé ? Joignez-en le scan à la place :</p>
            <label class="btn ghost">Joindre le bail papier signé
              <input type="file" hidden [accept]="types" (change)="ajouterDocument($event, 'bail_papier')"/></label>
          }
          @if (signatureErreur()) { <div class="err">{{ signatureErreur() }}</div> }
        } @else if (!ct.signature_preneur) {
          <p class="muted">✓ Signé par l'agence le {{ dh(ct.signe_bailleur_le) }} ({{ methode(ct.preuve_bailleur) }}).
            En attente du locataire.</p>
          <img class="sig" [src]="ct.signature_bailleur" alt="Signature de l'agence"/>
          @if (ct.relances_signature > 0) {
            <p class="muted">{{ ct.relances_signature }} rappel(s) automatique(s) envoyé(s), dernier le {{ d(ct.derniere_relance_le) }}.</p>
          }
          @if (!surPlaceOuvert()) {
            <div class="actions">
              <button class="btn btn-ink" (click)="surPlaceOuvert.set(true)">Le locataire est présent : le faire signer</button>
              <button class="btn ghost" [disabled]="invitationBusy()" (click)="envoyerInvitation()">
                {{ invitationBusy() ? 'Envoi...' : (ct.email_invitation_envoye_le ? 'Renvoyer ses accès par email' : 'Envoyer ses accès par email') }}
              </button>
            </div>
            @if (ct.email_invitation_envoye_le) { <p class="muted">Accès envoyés le {{ dh(ct.email_invitation_envoye_le) }}.</p> }
            @if (ct.deja_en_place) {
              <p class="muted">Ce locataire a déjà un bail papier signé ? Joignez-en le scan : il remplacera la signature électronique.</p>
              <label class="btn ghost">Joindre le bail papier signé
                <input type="file" hidden [accept]="types" (change)="ajouterDocument($event, 'bail_papier')"/></label>
            }
          } @else {
            <app-signature-preneur base="/contrats" [id]="ct.id" [surPlace]="true" (signe)="load()"/>
            <button class="lien" (click)="surPlaceOuvert.set(false)">Annuler</button>
          }
          @if (signatureErreur()) { <div class="err">{{ signatureErreur() }}</div> }
        } @else {
          <p class="muted">✓ Contrat signé par les deux parties. Le PDF a été figé au moment de la dernière signature, avec son certificat.</p>
          <div class="grid2">
            <div><span>Agence — {{ dh(ct.signe_bailleur_le) }}</span><img class="sig" [src]="ct.signature_bailleur" alt=""/>
              <small class="muted">{{ methode(ct.preuve_bailleur) }}</small></div>
            <div><span>Locataire — {{ dh(ct.signe_preneur_le) }}</span><img class="sig" [src]="ct.signature_preneur" alt=""/>
              <small class="muted">{{ methode(ct.preuve_preneur) }}{{ ct.preuve_preneur?.code_envoye_a ? ' · code vérifié (' + ct.preuve_preneur.code_envoye_a + ')' : '' }}{{ ct.preuve_preneur?.ip ? ' · IP ' + ct.preuve_preneur.ip : '' }}</small></div>
          </div>
          @if (empreinte(ct); as h) { <p class="hash">Empreinte SHA-256 du PDF signé : {{ h }}</p> }
        }
      </div>

      }

      <!-- AVENANTS / RENOUVELLEMENT -->
      @if (!ct.archived_at && ct.statut === 'actif') {
        <h3>Renouvellement (avenant)</h3>
        <div class="card">
          @for (a of ct.avenants || []; track a.id) {
            <div class="avenant">
              <div class="av-tete">
                <b>Avenant n°{{ a.id }}</b>
                <span class="badge" [class.okb]="a.statut==='signe'" [class.warn]="a.statut==='en_attente'" [class.muted2]="a.statut==='annule'">
                  {{ a.statut === 'signe' ? 'Signé' : (a.statut === 'annule' ? 'Annulé' : 'En attente') }}</span>
              </div>
              <p class="muted">Fin : {{ d(a.ancienne_date_fin) }} → <b>{{ d(a.nouvelle_date_fin) }}</b>
                @if (different(a.nouveau_loyer, a.ancien_loyer)) { · Loyer : {{ fcfa(a.ancien_loyer) }} → <b>{{ fcfa(a.nouveau_loyer) }}</b> FCFA }
                @if (different(a.nouvelle_caution, a.ancienne_caution)) { · Caution : {{ fcfa(a.ancienne_caution) }} → <b>{{ fcfa(a.nouvelle_caution) }}</b> FCFA }</p>
              <div class="actions petit">
                <button class="lien" (click)="ouvrir('/avenants/' + a.id + '/pdf')">{{ a.statut === 'signe' ? 'PDF signé' : 'PDF (projet)' }}</button>
              </div>
              @if (a.statut === 'en_attente') {
                @if (!a.signature_bailleur) {
                  <p class="muted">Signature de l'agence :</p>
                  <app-signature-pad (signed)="signerAvenantBailleur(a, $event)"/>
                } @else if (avenantSurPlace() === a.id) {
                  <app-signature-preneur base="/avenants" [id]="a.id" [surPlace]="true" (signe)="avenantSurPlace.set(null); load()"/>
                  <button class="lien" (click)="avenantSurPlace.set(null)">Annuler</button>
                } @else {
                  <p class="muted">✓ Signé par l'agence. En attente du locataire (prévenu par email, rappels automatiques).</p>
                  <div class="actions petit">
                    <button class="btn btn-ink" (click)="avenantSurPlace.set(a.id)">Le locataire est présent : le faire signer</button>
                    <button class="btn ghost" (click)="relancerAvenant(a)">Renvoyer l'email</button>
                  </div>
                }
                <button class="lien danger" (click)="annulerAvenant(a)">Annuler cet avenant</button>
              }
            </div>
          }

          @if (!ct.est_entierement_signe) {
            <p class="muted">Le contrat doit d'abord être signé par les deux parties avant de pouvoir être renouvelé.</p>
          } @else if (avenantEnAttente(ct)) {
            <p class="muted">Un avenant est en attente de signature : il doit être signé ou annulé avant d'en créer un autre.</p>
          } @else if (!renouvOuvert()) {
            <p class="muted">Le renouvellement crée un avenant (nouvelle date de fin, loyer, caution) signé par les deux parties.
              Il n'est appliqué au contrat qu'une fois signé. Le locataire garde son compte et son historique.</p>
            <button class="btn ghost" (click)="ouvrirRenouvellement()">Préparer un avenant de renouvellement</button>
          } @else {
            <label class="flabel">Nouvelle date de fin <span class="req">*</span></label>
            <input class="input" type="date" [(ngModel)]="renouvDateFin" />
            <label class="flabel">Nouveau loyer (FCFA, optionnel — laisser vide pour ne pas changer)</label>
            <input class="input" type="number" [(ngModel)]="renouvLoyer" />
            <label class="flabel">Nouvelle caution (FCFA, optionnel)</label>
            <input class="input" type="number" [(ngModel)]="renouvCaution" />
            @if (renouvErreur()) { <div class="err">{{ renouvErreur() }}</div> }
            <div class="actions">
              <button class="btn btn-gold" [disabled]="renouvBusy()" (click)="renouveler(ct)">Créer l'avenant</button>
              <button class="btn ghost" (click)="renouvOuvert.set(false)">Annuler</button>
            </div>
          }
        </div>
      }

      <app-historique-contrat [c]="ct" />

      @if (!ct.archived_at) {
        <h3>Départ du locataire</h3>
        <app-depart-locataire [contrat]="ct" [nom]="nom(ct)" (termine)="load()" />
        @if (!ct.est_bloque || ct.statut === 'resilie') {
          <div class="actions">
            @if (!ct.est_bloque) { <button class="btn ghost" (click)="action('bloquer','Bloquer la connexion de ce locataire (sans le faire partir) ?')">Bloquer l'accès</button> }
            @if (ct.statut === 'resilie') { <button class="btn ghost" (click)="action('archiver','Archiver ce contrat ?')">Archiver</button> }
          </div>
        }
      }

      @if (estSuperAdmin()) {
        @if (!ct.archived_at) {
        <h3>Accès du locataire</h3>
        <div class="card">
          <p class="muted">
            En cas de problème de connexion (identifiant oublié, email de contact erroné), vous seul
            pouvez réinitialiser l'accès. Un nouveau mot de passe sera envoyé au vrai email de contact.
          </p>
          @if (!reinitOuvert()) {
            <button class="btn ghost" (click)="reinitOuvert.set(true)">Réinitialiser l'accès</button>
          } @else {
            <label class="flabel">Corriger l'email de contact (optionnel, laisser vide pour ne pas changer)</label>
            <input class="input" placeholder="nouveau@email.com" [(ngModel)]="nouvelEmailContact" />
            <div class="actions">
              <button class="btn btn-gold" [disabled]="reinitBusy()" (click)="reinitialiser()">Confirmer la réinitialisation</button>
              <button class="btn ghost" (click)="reinitOuvert.set(false)">Annuler</button>
            </div>
          }
          @if (reinitResultat(); as r) {
            <div class="ok">
              Nouveaux identifiants envoyés à {{ r.email_contact }}.<br/>
              Identifiant : <b>{{ r.email_connexion }}</b> — Mot de passe : <b>{{ r.mot_de_passe }}</b>
            </div>
          }
        </div>

        }

        <h3>Zone dangereuse</h3>
        <div class="card">
          <p class="muted">Supprime définitivement ce contrat, le compte locataire associé et son dossier (pièces
            d'identité, documents signés). Impossible si des loyers ont déjà été payés — dans ce cas, archivez plutôt.
            Réservé aux erreurs de saisie ou contrats de test.</p>
          @if (supprimerErreur()) { <div class="err">{{ supprimerErreur() }}</div> }
          <button class="btn ghost danger" [disabled]="supprimerBusy()" (click)="supprimer()">Supprimer définitivement</button>
          @if (supprimerBloqueParPaiements()) {
            <p class="muted" style="margin-top:12px">Ce contrat a des paiements enregistrés. Si c'est bien un
              contrat de test (pas un vrai locataire), tu peux forcer la suppression — ça efface aussi ces
              paiements, définitivement.</p>
            <button class="btn ghost danger" [disabled]="supprimerBusy()" (click)="supprimer(true)">
              Forcer (supprime aussi les paiements)
            </button>
          }
        </div>
      }

      @if (texte()) {
        <div class="modal" (click)="texte.set(null)">
          <div class="sheet" (click)="$event.stopPropagation()">
            <pre>{{ texte() }}</pre>
          </div>
        </div>
      }
    }
  `,
  styles: [`
    .back{color:var(--ink);text-decoration:none;font-weight:600;display:inline-block;margin-bottom:10px}
    .ptitle{color:var(--ink);margin:6px 0} .muted{color:var(--muted)}
    .badges{display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap}
    .warn{background:#FBEEDD;color:var(--warn)} .muted2{background:#eee;color:var(--muted)} .okb{background:#E7F1EC;color:var(--ok)}
    .grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}
    .grid2 div{display:flex;flex-direction:column} .grid2 span{color:var(--muted);font-size:12px} .grid2 b{color:var(--ink)}
    .rouge{color:var(--bad)!important;font-weight:600}
    .actions{display:flex;gap:10px;flex-wrap:wrap;margin:16px 0}
    .actions.petit{margin:6px 0}
    .ghost{background:#fff;border:1px solid var(--ink);color:var(--ink)}
    .ghost.danger{border-color:var(--bad);color:var(--bad)}
    h3{color:var(--ink);margin:18px 0 8px}
    .docs{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}
    .docbox{display:flex;flex-direction:column;gap:6px;align-items:flex-start}
    .doc{max-width:100%;max-height:220px;border-radius:10px;border:1px solid var(--line)}
    .sig{max-width:240px;background:#fff;border:1px solid var(--line);border-radius:8px}
    .hash{font-size:11px;color:var(--muted);word-break:break-all;margin-top:10px}
    .lien{background:none;border:none;color:var(--ink);text-decoration:underline;cursor:pointer;padding:0;font-size:13px}
    .lien.danger{color:var(--bad)}
    .avenant{border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-bottom:12px}
    .av-tete{display:flex;justify-content:space-between;align-items:center;color:var(--ink)}
    .modal{position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;z-index:50;padding:20px}
    .sheet{background:#fff;border-radius:14px;max-width:760px;width:100%;max-height:85vh;overflow:auto;padding:20px}
    pre{white-space:pre-wrap;font-family:inherit;font-size:13.5px;line-height:1.55;color:var(--ink);margin:0}
    .flabel{display:block;font-size:12px;color:var(--muted);font-weight:600;margin:8px 0 4px}
    .ok{color:var(--ok);margin:10px 0;background:#E7F1EC;padding:10px;border-radius:10px;font-size:13.5px}
    .req{color:var(--bad)}
    .err{color:var(--bad);margin:8px 0;font-size:13px}
    .chk{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--muted);margin-bottom:10px}
    .chk input{width:auto}
  `],
})
export class ContratDetail implements OnInit, OnDestroy {
  c = signal<any>(null);
  texte = signal<string | null>(null);
  loading = signal(true);
  fcfa = fcfa;
  types = TYPES_ACCEPTES;

  reinitOuvert = signal(false);
  reinitBusy = signal(false);
  reinitResultat = signal<any>(null);
  nouvelEmailContact = '';

  renouvOuvert = signal(false);
  renouvBusy = signal(false);
  renouvErreur = signal<string | null>(null);
  renouvDateFin = '';
  renouvLoyer: number | null = null;
  renouvCaution: number | null = null;

  signatureErreur = signal<string | null>(null);
  enregistrerParDefaut = true;
  invitationBusy = signal(false);
  surPlaceOuvert = signal(false);
  avenantSurPlace = signal<number | null>(null);

  apercus = signal<Record<string, string>>({});
  docErreur = signal<string | null>(null);

  supprimerBusy = signal(false);
  supprimerErreur = signal<string | null>(null);
  supprimerBloqueParPaiements = signal(false);

  constructor(private api: Api, private route: ActivatedRoute, private http: HttpClient, private auth: AuthService, private router: Router) {}
  async ngOnInit() { await this.load(); }
  statutLabel(s: string) { return ({ actif: 'Actif', resilie: 'Résilié', expire: 'Expiré', a_renouveler: 'À renouveler' } as any)[s] || s; }
  ngOnDestroy() { Object.values(this.apercus()).forEach(u => URL.revokeObjectURL(u)); }
  estSuperAdmin() { return this.auth.role() === 'super_admin'; }

  async load() {
    const id = this.route.snapshot.paramMap.get('id');
    this.loading.set(this.c() === null);
    this.surPlaceOuvert.set(false);
    try { this.c.set(await this.api.get('/contrats/' + id)); }
    finally { this.loading.set(false); }
  }

  // ---- documents ----
  private doc(ct: any, type: string) { return (ct?.documents || []).find((d: any) => d.type === type); }
  aDocument(ct: any, type: string) { return !!this.doc(ct, type); }
  estImage(ct: any, type: string) { return (this.doc(ct, type)?.mime || '').startsWith('image/'); }
  empreinte(ct: any): string | null { return this.doc(ct, 'pdf_signe')?.sha256 || null; }
  private async blob(chemin: string): Promise<Blob> {
    return await firstValueFrom(this.http.get(`${environment.apiUrl}${chemin}`, { responseType: 'blob' })) as Blob;
  }
  async chargerApercu(type: string) {
    try {
      const url = URL.createObjectURL(await this.blob(`/contrats/${this.c().id}/documents/${type}`));
      this.apercus.update(a => ({ ...a, [type]: url }));
    } catch { this.docErreur.set("Impossible d'afficher le document."); }
  }
  async ouvrir(chemin: string) {
    // onglet ouvert tout de suite (sinon bloque par le navigateur apres un await)
    const onglet = window.open('', '_blank');
    try {
      const url = URL.createObjectURL(await this.blob(chemin));
      if (onglet) onglet.location.href = url; else window.location.href = url;
    } catch {
      onglet?.close();
      alert("Impossible d'ouvrir le document.");
    }
  }
  async ajouterDocument(ev: Event, type: string) {
    this.docErreur.set(null);
    const fichier = (ev.target as HTMLInputElement).files?.[0];
    if (!fichier) return;
    if (type === 'bail_papier' && !confirm('Joindre ce scan comme bail papier signé ? Il remplacera la signature électronique de ce contrat.')) return;
    try {
      const contenu = await fichierVersDataUrl(fichier, type === 'bail_papier' ? 12 : 6);
      await this.api.post(`/contrats/${this.c().id}/documents`, { type, fichier: contenu });
      const ancien = this.apercus()[type];
      if (ancien) { URL.revokeObjectURL(ancien); this.apercus.update(a => { const n = { ...a }; delete n[type]; return n; }); }
      await this.load();
    } catch (e: any) {
      this.docErreur.set(premiereErreur(e) || e?.message || "Impossible d'ajouter le document.");
    }
  }

  // ---- signature du contrat ----
  async signerBailleur(signature: string) {
    this.signatureErreur.set(null);
    try {
      await this.api.post('/contrats/' + this.c().id + '/signer', {
        role: 'bailleur', signature, enregistrer_defaut: this.enregistrerParDefaut,
      });
      await this.load();
    } catch (e: any) {
      this.signatureErreur.set(e?.error?.message || "Impossible d'enregistrer la signature.");
    }
  }
  async envoyerInvitation() {
    this.invitationBusy.set(true);
    this.signatureErreur.set(null);
    try {
      await this.api.post('/contrats/' + this.c().id + '/envoyer-invitation-signature', {});
      await this.load();
    } catch (e: any) {
      this.signatureErreur.set(e?.error?.message || "Impossible d'envoyer l'email.");
    } finally { this.invitationBusy.set(false); }
  }

  // ---- avenants ----
  different(a: any, b: any) { return Number(a) !== Number(b); }
  avenantEnAttente(ct: any) { return (ct.avenants || []).some((a: any) => a.statut === 'en_attente'); }
  ouvrirRenouvellement() {
    this.renouvDateFin = '';
    this.renouvLoyer = null;
    this.renouvCaution = null;
    this.renouvErreur.set(null);
    this.renouvOuvert.set(true);
  }
  async renouveler(ct: any) {
    if (!this.renouvDateFin) { this.renouvErreur.set('Merci de choisir une nouvelle date de fin.'); return; }
    this.renouvBusy.set(true);
    this.renouvErreur.set(null);
    try {
      const body: any = { date_fin: this.renouvDateFin };
      if (this.renouvLoyer) body.montant_loyer = this.renouvLoyer;
      if (this.renouvCaution) body.caution = this.renouvCaution;
      await this.api.put('/contrats/' + ct.id + '/renouveler', body);
      this.renouvOuvert.set(false);
      await this.load();
    } catch (e: any) {
      this.renouvErreur.set(premiereErreur(e) || "Impossible de créer l'avenant.");
    } finally { this.renouvBusy.set(false); }
  }
  async signerAvenantBailleur(a: any, signature: string) {
    try {
      await this.api.post(`/avenants/${a.id}/signer`, { role: 'bailleur', signature });
      await this.load();
    } catch (e: any) { alert(e?.error?.message || "Impossible d'enregistrer la signature."); }
  }
  async relancerAvenant(a: any) {
    try {
      const r: any = await this.api.post(`/avenants/${a.id}/envoyer-invitation`, {});
      alert(r?.email_envoye ? 'Email envoyé au locataire.' : "L'email n'a pas pu être envoyé.");
    } catch (e: any) { alert(e?.error?.message || "Impossible d'envoyer l'email."); }
  }
  async annulerAvenant(a: any) {
    if (!confirm(`Annuler l'avenant n°${a.id} ? Le contrat reste inchangé.`)) return;
    try { await this.api.post(`/avenants/${a.id}/annuler`, {}); await this.load(); }
    catch (e: any) { alert(e?.error?.message || "Impossible d'annuler l'avenant."); }
  }

  // ---- gestion ----
  async reinitialiser() {
    this.reinitBusy.set(true);
    try {
      const body = this.nouvelEmailContact.trim() ? { nouvel_email_contact: this.nouvelEmailContact.trim() } : {};
      const res = await this.api.post('/contrats/' + this.c().id + '/reinitialiser-acces', body);
      this.reinitResultat.set(res);
      this.reinitOuvert.set(false);
      this.nouvelEmailContact = '';
      await this.load();
    } catch (e: any) {
      alert(premiereErreur(e) || "Impossible de réinitialiser l'accès.");
    } finally { this.reinitBusy.set(false); }
  }
  async voirTexte() {
    const r: any = await this.api.get('/contrats/' + this.c().id + '/texte');
    this.texte.set(r.texte);
  }
  async action(chemin: string, msg: string) {
    if (!confirm(msg)) return;
    await this.api.put('/contrats/' + this.c().id + '/' + chemin, {});
    await this.load();
  }
  async supprimer(avecPaiements = false) {
    const nom = this.nom(this.c());
    const msg = avecPaiements
      ? `Supprimer définitivement le contrat de ${nom}, son compte locataire ET ses paiements ? Irréversible.`
      : `Supprimer définitivement le contrat de ${nom} et son compte locataire ? Cette action est irréversible.`;
    if (!confirm(msg)) return;
    const code = prompt('Code de suppression :');
    if (!code) return;
    this.supprimerBusy.set(true);
    this.supprimerErreur.set(null);
    this.supprimerBloqueParPaiements.set(false);
    try {
      await this.api.del('/contrats/' + this.c().id, { code_suppression: code, ...(avecPaiements ? { avec_paiements: true } : {}) });
      this.router.navigate(['/app/contrats']);
    } catch (e: any) {
      this.supprimerErreur.set(e?.error?.message || 'Suppression impossible.');
      if (e?.status === 422 && /paiements/i.test(e?.error?.message || '')) {
        this.supprimerBloqueParPaiements.set(true);
      }
    } finally { this.supprimerBusy.set(false); }
  }

  nom(c: any) { return `${c.preneur_prenom || ''} ${c.preneur_nom || ''}`.trim() || 'Contrat'; }
  logement(c: any) { const lg = c.logement; const im = lg?.immeuble; return lg ? `${im?.nom || ''} - ${lg.reference || ''}` : '—'; }
  pieceLabel(c: any) { return PIECES[c.preneur_piece_type] || ''; }
  pieceExpiree(c: any) { return !!c.preneur_piece_expiration && c.preneur_piece_expiration.slice(0, 10) < new Date().toISOString().slice(0, 10); }
  methode(p: any) { return p?.methode ? (METHODES[p.methode] || p.methode) : 'avant la mise en place des preuves'; }
  // "2026-04-12" / "2026-04-12T00:00:00.000000Z" -> "12/04/2026" (date seule, sans decalage horaire)
  d(v: any): string {
    if (!v) return '';
    const [a, m, j] = String(v).slice(0, 10).split('-');
    return j && m && a ? `${j}/${m}/${a}` : '';
  }
  // horodatage -> "06/12/2026 à 21:11" (heure locale du navigateur)
  dh(v: any): string {
    const x = new Date(v);
    if (!v || isNaN(+x)) return '';
    return x.toLocaleDateString('fr-FR') + ' à ' + x.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  // photo de piece des anciens contrats (avant le dossier securise)
  piece(): string | null { const m = (this.c()?.medias || []).find((x: any) => x.libelle === 'piece_identite' && x.url); return m?.url || null; }
  bg(c: any) { return c.statut === 'resilie' ? '#FBE3E0' : (c.est_bloque ? '#FBEEDD' : '#E7F1EC'); }
  fg(c: any) { return c.statut === 'resilie' ? 'var(--bad)' : (c.est_bloque ? 'var(--warn)' : 'var(--ok)'); }
}
