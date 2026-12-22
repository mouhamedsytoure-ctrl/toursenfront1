import { Component, OnInit, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Api, fcfa } from '../../core/api.service';
import { environment } from '../../../environments/environment';
import { exporterExcel } from './rapport-excel';

type Filtre = 'tous' | 'paye' | 'partiel' | 'impaye' | 'autres';

export const STATUTS: Record<string, string> = {
  paye: 'Payé', partiel: 'Partiel', impaye: 'Impayé', entree: "Mois d'entrée",
  sans_contrat: 'Non enregistré', vacant: 'Vacant',
};

@Component({
  selector: 'app-rapports',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="head">
      <div>
        <h1>Rapports des loyers</h1>
        <p class="muted">Qui a payé, qui doit encore, et le taux de recouvrement.</p>
      </div>
      <div class="ctrl">
        <input class="input" type="month" [(ngModel)]="periode" (change)="charger()" />
        <select class="input" [(ngModel)]="immeubleId" (change)="charger()">
          <option [ngValue]="null">Toutes les maisons</option>
          @for (i of immeubles(); track i.id) { <option [ngValue]="i.id">{{ i.nom }}</option> }
        </select>
        <button class="btn ghost" [class.on]="demo()" (click)="basculerDemo()">{{ demo() ? 'Revenir aux vrais chiffres' : 'Voir un exemple' }}</button>
        <button class="btn btn-ink" [disabled]="!r() || busy()" (click)="pdf()">PDF</button>
        <button class="btn btn-gold" [disabled]="!r() || busy()" (click)="excel()">Excel</button>
      </div>
    </div>
    @if (erreur()) { <p class="err">{{ erreur() }}</p> }
    @if (demo()) { <div class="demo">EXEMPLE : vos vrais immeubles et logements, avec des locataires et des paiements inventés. Rien n'est enregistré. Le PDF et l'Excel portent la mention « EXEMPLE ».</div> }

    @if (loading()) { <p class="muted">Chargement...</p> }
    @else { @if (r(); as r) {
      <div class="kpis">
        <div class="card k"><span>Attendu</span><b>{{ f(r.total.attendu) }} F</b></div>
        <div class="card k"><span>Encaissé</span><b class="ok">{{ f(r.total.encaisse) }} F</b></div>
        <div class="card k"><span>Reste à percevoir</span><b class="bad">{{ f(r.total.reste) }} F</b></div>
        <div class="card k donut-c">
          <div class="donut" [style.background]="'conic-gradient(var(--ok) ' + r.total.taux * 3.6 + 'deg, #F1D8D8 0)'"><i>{{ virgule(r.total.taux) }}%</i></div>
          <span>recouvré</span>
        </div>
      </div>

      <div class="card seg-c">
        <div class="seg">
          @for (s of segments(); track s.k) { @if (s.n) { <div [class]="'s-' + s.k" [style.flex]="s.n" [title]="s.label + ' : ' + s.n"></div> } }
        </div>
        <div class="leg">
          @for (s of segments(); track s.k) { @if (s.n || s.k !== 'entree') { <span><i [class]="'s-' + s.k"></i>{{ s.n }} {{ s.label }}</span> } }
        </div>
        @if (r.total.nb_sans_contrat) {
          <p class="note">{{ r.total.nb_sans_contrat }} logement(s) loué(s) dont le locataire n'est pas encore enregistré ({{ f(r.total.loyer_sans_contrat) }} F/mois) : ajoutez-les avec « Locataire déjà en place » pour les suivre.</p>
        }
      </div>

      <div class="grid2">
        <div class="card">
          <h3>Encaissé en {{ periode.slice(0, 4) }}</h3>
          <div class="bars">
            @for (m of r.annee; track m.periode) {
              <div class="bar" [class.cur]="m.periode === r.periode" (click)="allerA(m.periode)" [title]="m.mois + ' : ' + f(m.encaisse) + ' F'">
                <div class="fill" [style.height.%]="hauteur(m.encaisse)"></div><small>{{ m.mois }}</small>
              </div>
            }
          </div>
        </div>
        <div class="card">
          <h3>Par maison</h3>
          @for (b of r.immeubles; track b.id) {
            <div class="mais" (click)="immeubleId = b.id; charger()">
              <div class="mt"><span>{{ b.nom }}</span><b>{{ virgule(b.stats.taux) }}%</b></div>
              <div class="pb"><div [style.width.%]="b.stats.taux"></div></div>
              <small class="muted">{{ f(b.stats.encaisse) }} / {{ f(b.stats.attendu) }} F · {{ b.stats.nb_impaye + b.stats.nb_partiel }} en retard</small>
            </div>
          }
        </div>
      </div>

      <div class="card">
        <div class="lh">
          <div class="chips">
            @for (c of chips; track c.k) { <button [class.on]="filtre() === c.k" (click)="filtre.set(c.k)">{{ c.label }} ({{ compte(c.k) }})</button> }
          </div>
          <input class="input q" placeholder="Rechercher..." [ngModel]="q()" (ngModelChange)="q.set($event)" />
        </div>
        <div class="tw">
          <table>
            <tr><th>Maison</th><th>Log.</th><th>Locataire</th><th class="n">Loyer</th><th class="n">Payé</th><th class="n">Reste</th><th>Statut</th></tr>
            @for (l of lignes(); track $index) {
              <tr>
                <td>{{ l.immeuble }}</td><td>{{ l.etage }} · {{ l.reference }}</td>
                <td>@if (l.locataire) { {{ l.locataire }} @if (l.telephone) { <small class="muted">{{ l.telephone }}</small> } } @else { <i class="muted">{{ l.statut === 'vacant' ? 'Libre' : 'À enregistrer' }}</i> }</td>
                <td class="n">{{ f(l.loyer) }}</td><td class="n">{{ l.contrat_id ? f(l.paye) : '' }}</td><td class="n">{{ l.contrat_id ? f(l.reste) : '' }}</td>
                <td><span [class]="'pill s-' + l.statut">{{ label(l.statut) }}</span></td>
              </tr>
            }
          </table>
          @if (!lignes().length) { <p class="muted">Aucune ligne.</p> }
        </div>
      </div>
    } }
  `,
  styles: [`
    .head{display:flex;justify-content:space-between;align-items:flex-end;gap:14px;flex-wrap:wrap;margin-bottom:14px}
    h1{color:var(--ink);margin:0}h3{margin:0 0 12px;color:var(--ink);font-size:15px}
    .muted{color:var(--muted)}.demo{background:#FBEFD9;color:#8a5a12;border:1px solid #E9C98F;border-radius:10px;padding:10px 14px;margin-bottom:12px;font-weight:600}.ghost{background:#fff;border:1px solid var(--line);color:var(--ink)}.ghost.on{background:#FBEFD9;border-color:#E9C98F}.err{color:var(--bad)}.ok{color:var(--ok)}.bad{color:var(--bad)}
    .ctrl{display:flex;gap:8px;flex-wrap:wrap}.ctrl .input{width:auto}
    .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:12px}
    .k{display:flex;flex-direction:column;gap:6px}.k span{color:var(--muted);font-size:12px;text-transform:uppercase}.k b{font-size:22px;color:var(--ink)}
    .donut-c{flex-direction:row;align-items:center;gap:12px}
    .donut{width:64px;height:64px;border-radius:50%;display:grid;place-items:center}
    .donut i{background:#fff;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-weight:700;font-size:13px;color:var(--ink)}
    .seg-c{margin-bottom:12px}.seg{display:flex;height:12px;border-radius:6px;overflow:hidden;gap:2px;background:#eee}
    .leg{display:flex;gap:16px;flex-wrap:wrap;margin-top:10px;font-size:13px}.leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px}
    .s-paye{background:#E3F1EA;color:var(--ok)}.s-partiel{background:#FBEFD9;color:#A86A16}.s-impaye{background:#FBE3E0;color:var(--bad)}.s-entree,.s-sans_contrat,.s-vacant{background:#EEF0EC;color:var(--muted)}
    .seg .s-paye,.leg .s-paye{background:var(--ok)}.seg .s-partiel,.leg .s-partiel{background:var(--warn)}.seg .s-impaye,.leg .s-impaye{background:var(--bad)}.seg .s-entree,.leg .s-entree{background:#B8C0BA}
    .note{font-size:12px;color:var(--muted);margin:10px 0 0}
    .grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}
    .bars{display:flex;align-items:flex-end;gap:6px;height:150px}
    .bar{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;cursor:pointer}
    .fill{width:100%;background:#CFE3D8;border-radius:4px 4px 0 0;min-height:2px}.cur .fill{background:var(--ok)}
    .bar small{font-size:10px;color:var(--muted);margin-top:4px}
    .mais{padding:8px 0;border-bottom:1px solid var(--line);cursor:pointer}.mt{display:flex;justify-content:space-between;font-size:14px;color:var(--ink)}
    .pb{height:6px;background:#F1D8D8;border-radius:3px;margin:5px 0}.pb div{height:6px;background:var(--ok);border-radius:3px}
    .lh{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px}.q{max-width:240px}
    .chips{display:flex;gap:6px;flex-wrap:wrap}
    .chips button{border:1px solid var(--line);background:#fff;border-radius:99px;padding:6px 12px;cursor:pointer;color:var(--ink);font-size:13px}
    .chips button.on{background:var(--ink);color:#fff}
    .tw{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:13px}
    th{text-align:left;color:var(--muted);font-weight:600;padding:8px;border-bottom:1px solid var(--line)}td{padding:8px;border-bottom:1px solid var(--line)}
    td small{display:block}.n{text-align:right;white-space:nowrap}
    .pill{padding:3px 9px;border-radius:99px;font-size:12px;font-weight:600;white-space:nowrap}
    @media(max-width:800px){.kpis{grid-template-columns:1fr 1fr}.grid2{grid-template-columns:1fr}.ctrl{width:100%;display:grid;grid-template-columns:1fr 1fr}.ctrl .input{grid-column:span 2;width:100%}}
  `],
})
export class Rapports implements OnInit {
  r = signal<any>(null);
  immeubles = signal<any[]>([]);
  loading = signal(true);
  busy = signal(false);
  erreur = signal('');
  demo = signal(false);
  filtre = signal<Filtre>('tous');
  q = signal('');
  periode = new Date().toISOString().slice(0, 7);
  immeubleId: number | null = null;
  f = fcfa;
  chips: { k: Filtre; label: string }[] = [
    { k: 'tous', label: 'Tous' }, { k: 'impaye', label: 'Impayés' }, { k: 'partiel', label: 'Partiels' },
    { k: 'paye', label: 'Payés' }, { k: 'autres', label: 'Autres' },
  ];

  constructor(private api: Api, private http: HttpClient) {}

  async ngOnInit() {
    this.immeubles.set(await this.api.get('/immeubles').catch(() => []));
    await this.charger();
  }

  private params() {
    return `?periode=${this.periode}` + (this.immeubleId ? `&immeuble_id=${this.immeubleId}` : '') + (this.demo() ? '&demo=1' : '');
  }

  async charger() {
    if (!/^\d{4}-\d{2}$/.test(this.periode)) return;
    this.loading.set(true); this.erreur.set('');
    try { this.r.set(await this.api.get('/rapports/loyers' + this.params())); }
    catch (e: any) { this.erreur.set(e?.error?.message || 'Impossible de charger le rapport.'); }
    finally { this.loading.set(false); }
  }

  basculerDemo() { this.demo.set(!this.demo()); this.charger(); }

  allerA(p: string) { this.periode = p; this.charger(); }

  toutes = computed(() => (this.r()?.immeubles || []).flatMap((b: any) => b.lignes.map((l: any) => ({ ...l, immeuble: b.nom }))));

  lignes = computed(() => {
    const f = this.filtre(), q = this.q().toLowerCase().trim();
    return this.toutes()
      .filter((l: any) => this.dans(l, f))
      .filter((l: any) => !q || `${l.locataire || ''} ${l.immeuble} ${l.reference}`.toLowerCase().includes(q));
  });

  segments = computed(() => {
    const t = this.r()?.total || {};
    return [
      { k: 'paye', label: 'payé(s)', n: t.nb_paye }, { k: 'partiel', label: 'partiel(s)', n: t.nb_partiel },
      { k: 'impaye', label: 'impayé(s)', n: t.nb_impaye }, { k: 'entree', label: "mois d'entrée", n: t.nb_entree },
    ];
  });

  private dans(l: any, f: Filtre) {
    return f === 'tous' || l.statut === f || (f === 'autres' && !['paye', 'partiel', 'impaye'].includes(l.statut));
  }
  compte(f: Filtre) { return this.toutes().filter((l: any) => this.dans(l, f)).length; }
  label(s: string) { return STATUTS[s] || s; }
  virgule(n: number) { return String(n).replace('.', ','); }
  hauteur(v: number) {
    const max = Math.max(...(this.r()?.annee || []).map((m: any) => m.encaisse), 1);
    return (v / max) * 100;
  }

  async pdf() {
    this.busy.set(true); this.erreur.set('');
    try {
      const blob = await firstValueFrom(this.http.get(`${environment.apiUrl}/rapports/loyers/pdf${this.params()}`, { responseType: 'blob' }));
      this.telecharger(blob, `${this.demo() ? 'EXEMPLE-' : ''}rapport-loyers-${this.periode}.pdf`);
    } catch { this.erreur.set('Impossible de générer le PDF.'); }
    finally { this.busy.set(false); }
  }

  async excel() {
    this.busy.set(true); this.erreur.set('');
    try { this.telecharger(await exporterExcel(this.r()), `${this.demo() ? 'EXEMPLE-' : ''}rapport-loyers-${this.periode}.xlsx`); }
    catch { this.erreur.set("Impossible de générer le fichier Excel."); }
    finally { this.busy.set(false); }
  }

  private telecharger(blob: Blob, nom: string) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nom; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
}
