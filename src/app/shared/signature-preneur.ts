import { Component, ElementRef, EventEmitter, Input, OnDestroy, OnInit, Output, ViewChild, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api.service';
import { SignaturePad } from './signature-pad';

// Parcours de signature du locataire, identique partout (espace locataire, sur place a
// l'agence, contrat ou avenant) :
//  1. il lit le document en entier (la case ne se debloque qu'en bas du texte)
//  2. il coche "j'ai lu et j'accepte"
//  3. il recoit un code a 6 chiffres sur SON email et le saisit
//  4. il signe a l'ecran
// Le serveur refuse toute signature sans consentement ni code valide.
@Component({
  selector: 'app-signature-preneur',
  standalone: true,
  imports: [FormsModule, SignaturePad],
  template: `
    <div class="sp">
      <p class="hint">
        @if (surPlace) {
          Faites lire le document au locataire en entier. Il reçoit ensuite un code sur <b>son</b> email,
          qu'il saisit lui-même avant de signer : c'est la preuve que c'est bien lui qui signe.
        } @else {
          Lisez le document en entier. Vous recevrez ensuite un code par email, à saisir avant de signer.
        }
      </p>

      <div class="doc" #doc (scroll)="surDefilement()">
        <pre>{{ texte() ?? 'Chargement du document…' }}</pre>
      </div>
      @if (!finLue()) { <p class="hint bas">↓ Faites défiler jusqu'en bas du document pour continuer.</p> }

      <label class="chk" [class.off]="!finLue()">
        <input type="checkbox" [disabled]="!finLue()" [(ngModel)]="accepte"/>
        J'ai lu l'intégralité du document et je l'accepte.
      </label>

      @if (accepte) {
        @if (!envoyeA()) {
          <button class="btn btn-ink full" [disabled]="busy()" (click)="demanderCode()">
            {{ busy() ? 'Envoi…' : (surPlace ? 'Envoyer le code au locataire' : 'Recevoir mon code par email') }}
          </button>
        } @else {
          <p class="ok">Code envoyé à <b>{{ envoyeA() }}</b>, valable {{ minutes() }} minutes.</p>
          <label class="flabel">Code de signature (6 chiffres)</label>
          <input class="input code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••"
            [ngModel]="code" (ngModelChange)="saisirCode($event)"/>
          <button class="lien" [disabled]="attente() > 0 || busy()" (click)="demanderCode()">{{ libelleRenvoi() }}</button>
        }
      }

      @if (accepte && envoyeA() && code.length === 6) {
        <h4>Signature</h4>
        <app-signature-pad (signed)="signer($event)"/>
      }
      @if (busySigne()) { <p class="hint">Enregistrement de la signature…</p> }
      @if (erreur()) { <div class="err">{{ erreur() }}</div> }
    </div>
  `,
  styles: [`
    .sp{display:flex;flex-direction:column;gap:8px}
    .hint{color:var(--muted);font-size:12.5px;margin:0}
    .hint.bas{text-align:center}
    .doc{max-height:320px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:12px;background:#fcfcfc}
    pre{white-space:pre-wrap;font-family:inherit;font-size:13px;line-height:1.55;color:var(--ink);margin:0}
    .chk{display:flex;align-items:flex-start;gap:8px;font-size:13.5px;color:var(--ink);font-weight:600;margin:4px 0}
    .chk input{width:auto;margin-top:3px}
    .chk.off{opacity:.5}
    .ok{color:var(--ok);background:#E7F1EC;padding:8px 10px;border-radius:10px;font-size:13px;margin:0}
    .flabel{display:block;font-size:12px;color:var(--muted);font-weight:600;margin:4px 0 2px}
    .code{font-size:22px;letter-spacing:8px;text-align:center;max-width:220px}
    .lien{background:none;border:none;color:var(--ink);text-decoration:underline;cursor:pointer;padding:0;font-size:12.5px;text-align:left}
    .lien:disabled{color:var(--muted);text-decoration:none;cursor:default}
    .full{width:100%}
    h4{color:var(--ink);margin:8px 0 0;font-size:14px}
    .err{color:var(--bad);font-size:13px}
  `],
})
export class SignaturePreneur implements OnInit, OnDestroy {
  // '/contrats' ou '/avenants'
  @Input({ required: true }) base!: string;
  @Input({ required: true }) id!: number;
  @Input() surPlace = false;
  @Output() signe = new EventEmitter<any>();
  @ViewChild('doc') docRef?: ElementRef<HTMLDivElement>;

  texte = signal<string | null>(null);
  finLue = signal(false);
  accepte = false;
  envoyeA = signal<string | null>(null);
  minutes = signal(15);
  attente = signal(0);
  code = '';
  busy = signal(false);
  busySigne = signal(false);
  erreur = signal<string | null>(null);
  private minuteur?: any;

  constructor(private api: Api) {}

  async ngOnInit() {
    try {
      const r: any = await this.api.get(`${this.base}/${this.id}/texte`);
      this.texte.set(r.texte);
      // document court (pas de barre de defilement) : considere comme lu
      setTimeout(() => this.surDefilement(), 50);
    } catch {
      this.erreur.set("Impossible d'afficher le document. Rechargez la page.");
    }
  }

  ngOnDestroy() { clearInterval(this.minuteur); }

  saisirCode(v: string) { this.code = (v || '').replace(/\D/g, '').slice(0, 6); }

  libelleRenvoi() {
    return this.attente() > 0 ? `Renvoyer le code (${this.attente()} s)` : "Je n'ai rien reçu : renvoyer le code";
  }

  surDefilement() {
    const el = this.docRef?.nativeElement;
    if (el && this.texte() && el.scrollTop + el.clientHeight >= el.scrollHeight - 12) {
      this.finLue.set(true);
    }
  }

  async demanderCode() {
    this.erreur.set(null);
    this.busy.set(true);
    try {
      const r: any = await this.api.post(`${this.base}/${this.id}/code-signature`, {});
      this.envoyeA.set(r.envoye_a);
      this.minutes.set(r.valable_minutes || 15);
      this.code = '';
      this.attente.set(60);
      clearInterval(this.minuteur);
      this.minuteur = setInterval(() => {
        this.attente.update(s => Math.max(0, s - 1));
        if (this.attente() === 0) clearInterval(this.minuteur);
      }, 1000);
    } catch (e: any) {
      this.erreur.set(e?.error?.message || "Le code n'a pas pu être envoyé.");
    } finally { this.busy.set(false); }
  }

  async signer(signature: string) {
    this.erreur.set(null);
    this.busySigne.set(true);
    try {
      const r = await this.api.post(`${this.base}/${this.id}/signer`, {
        role: 'preneur', signature, code: this.code, consentement: true,
      });
      this.signe.emit(r);
    } catch (e: any) {
      this.erreur.set(e?.error?.message || "Impossible d'enregistrer la signature.");
    } finally { this.busySigne.set(false); }
  }
}
