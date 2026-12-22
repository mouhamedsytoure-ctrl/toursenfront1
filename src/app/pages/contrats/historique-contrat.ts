import { Component, Input } from '@angular/core';
import { fcfa } from '../../core/api.service';

// Historique complet du dossier : depart (si archive), loyers payes depuis l'entree,
// reclamations. Reste visible apres l'archivage du contrat.
@Component({
  selector: 'app-historique-contrat',
  standalone: true,
  template: `
    @if (c.date_depart) {
      <div class="card dep">
        <b>Locataire parti le {{ d(c.date_depart) }}</b>
        <div>{{ c.motif_fin }}</div>
        @if (c.caution_restituee !== null && c.caution_restituee !== undefined) { <div>Caution rendue : {{ f(c.caution_restituee) }} F sur {{ f(c.caution) }} F</div> }
        @if (c.commentaire_depart) { <div class="muted">« {{ c.commentaire_depart }} »</div> }
        <small class="muted">Enregistré {{ c.depart_par ? 'par ' + c.depart_par : '' }} le {{ d(c.archived_at) }}</small>
      </div>
    }

    <h3>Loyers payés ({{ payes().length }}) · {{ f(total()) }} F</h3>
    <div class="card">
      @if (paiements().length) {
        <table>
          <tr><th>Mois</th><th class="n">Montant</th><th>Mode</th><th>Payé le</th><th>Statut</th></tr>
          @for (p of paiements(); track p.id) {
            <tr [class.barre]="p.statut === 'annule'">
              <td>{{ mois(p.periode) }}</td><td class="n">{{ f(p.montant) }} F</td><td>{{ mode(p.mode_paiement) }}</td>
              <td>{{ d(p.date_paiement) }}</td><td>{{ statut(p.statut) }}</td>
            </tr>
          }
        </table>
      } @else { <p class="muted">Aucun paiement enregistré.</p> }
    </div>

    <h3>Réclamations ({{ (c.reclamations || []).length }})</h3>
    <div class="card">
      @for (r of c.reclamations || []; track r.id) {
        <div class="rec"><b>{{ r.objet }}</b> <span class="muted">· {{ d(r.created_at) }} · {{ r.statut === 'resolu' ? 'résolue' : r.statut }}</span>
          @if (r.description) { <div class="muted">{{ r.description }}</div> }
        </div>
      } @empty { <p class="muted">Aucune réclamation.</p> }
    </div>
  `,
  styles: [`
    h3{color:var(--ink)}.muted{color:var(--muted)}
    .dep{background:#F3F4EF;border-left:4px solid var(--muted);display:flex;flex-direction:column;gap:4px;margin-top:14px}
    table{width:100%;border-collapse:collapse;font-size:13px}th{text-align:left;color:var(--muted);padding:6px;border-bottom:1px solid var(--line)}
    td{padding:6px;border-bottom:1px solid var(--line)}.n{text-align:right}.barre td{text-decoration:line-through;color:var(--muted)}
    .rec{padding:8px 0;border-bottom:1px solid var(--line)}.rec:last-child{border:0}
  `],
})
export class HistoriqueContrat {
  @Input({ required: true }) c: any;
  f = fcfa;
  private static MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

  paiements() { return [...(this.c.paiements || [])].sort((a, b) => String(b.periode).localeCompare(String(a.periode))); }
  payes() { return (this.c.paiements || []).filter((p: any) => p.statut === 'paye'); }
  total() { return this.payes().reduce((s: number, p: any) => s + Number(p.montant), 0); }
  d(v: any) { return v ? String(v).slice(0, 10).split('-').reverse().join('/') : '—'; }
  mois(p: string) { const [a, m] = String(p).split('-'); return `${HistoriqueContrat.MOIS[+m - 1] || m} ${a}`; }
  mode(m: string) { return ({ wave: 'Wave', orange_money: 'Orange Money', especes: 'Espèces' } as any)[m] || '—'; }
  statut(s: string) { return ({ paye: 'Payé', annule: 'Annulé', en_attente: 'En attente', retard: 'En retard', impaye: 'Impayé' } as any)[s] || s; }
}
