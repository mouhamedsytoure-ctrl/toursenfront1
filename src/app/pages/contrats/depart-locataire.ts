import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, fcfa } from '../../core/api.service';

// Depart du locataire (meme avant la fin du bail) : resiliation a la date reelle,
// archivage de tout le dossier, logement libere, compte ferme. Rien n'est supprime.
@Component({
  selector: 'app-depart-locataire',
  standalone: true,
  imports: [FormsModule],
  template: `
    @if (!ouvert()) {
      <button class="btn btn-ink" (click)="ouvrir()">Enregistrer le départ du locataire</button>
    } @else {
      <div class="card dep">
        <h4>Départ de {{ nom }}</h4>
        <p class="muted">Le contrat sera clôturé à la date de départ et <b>archivé avec tout son dossier</b> :
          paiements, documents signés, pièce d'identité, réclamations. Rien n'est supprimé, tout reste
          consultable dans Contrats → Archivés. Le logement redevient libre et l'accès du locataire est fermé.</p>

        <div class="recap">
          <div><span>Entré le</span><b>{{ d(contrat.date_debut) }}</b></div>
          <div><span>Fin prévue du bail</span><b>{{ d(contrat.date_fin) }}</b></div>
          <div><span>Loyers payés</span><b>{{ nbPayes() }} mois · {{ fcfa(totalPaye()) }} F</b></div>
          <div><span>Caution versée</span><b>{{ fcfa(contrat.caution) }} F</b></div>
        </div>

        <label>Date de départ</label>
        <input class="input" type="date" [(ngModel)]="date" [max]="aujourdhui" [min]="(contrat.date_debut || '').slice(0, 10)" />
        <label>Motif</label>
        <select class="input" [(ngModel)]="motif">
          <option value="depart_anticipe">Départ anticipé (part avant la fin du bail)</option>
          <option value="fin_de_bail">Fin de bail</option>
          <option value="non_paiement">Résiliation pour loyers impayés</option>
          <option value="autre">Autre motif</option>
        </select>
        <label>Caution rendue au locataire (F) — facultatif</label>
        <input class="input" type="number" min="0" [max]="contrat.caution" [(ngModel)]="caution" placeholder="Ex : {{ contrat.caution }}" />
        <label>Commentaire (préavis, état des lieux, clés rendues…)</label>
        <textarea class="input" rows="3" [(ngModel)]="commentaire"></textarea>

        @if (erreur()) { <div class="err">{{ erreur() }}</div> }
        <div class="act">
          <button class="btn btn-gold" [disabled]="busy()" (click)="valider()">Confirmer le départ et archiver</button>
          <button class="btn ghost" (click)="ouvert.set(false)">Annuler</button>
        </div>
      </div>
    }
  `,
  styles: [`
    .dep{border:1px solid #E9C98F;background:#FFFBF3}h4{margin:0 0 6px;color:var(--ink)}
    .muted{color:var(--muted);font-size:13px}label{display:block;font-size:13px;color:var(--muted);margin:10px 0 4px}
    .recap{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:12px 0}
    .recap div{background:#fff;border:1px solid var(--line);border-radius:8px;padding:8px}
    .recap span{display:block;font-size:11px;color:var(--muted)}.recap b{font-size:13px;color:var(--ink)}
    textarea{resize:vertical}.err{color:var(--bad);margin-top:10px;font-size:13px}
    .act{display:flex;gap:10px;margin-top:12px;flex-wrap:wrap}
    .ghost{background:#fff;border:1px solid var(--line);color:var(--ink)}
    @media(max-width:700px){.recap{grid-template-columns:1fr 1fr}}
  `],
})
export class DepartLocataire {
  @Input({ required: true }) contrat: any;
  @Input() nom = '';
  @Output() termine = new EventEmitter<void>();
  ouvert = signal(false);
  busy = signal(false);
  erreur = signal('');
  aujourdhui = new Date().toISOString().slice(0, 10);
  date = this.aujourdhui;
  motif = 'depart_anticipe';
  caution: number | null = null;
  commentaire = '';
  fcfa = fcfa;

  constructor(private api: Api) {}

  ouvrir() { this.erreur.set(''); this.ouvert.set(true); }
  private payes() { return (this.contrat.paiements || []).filter((p: any) => p.statut === 'paye'); }
  nbPayes() { return this.payes().length; }
  totalPaye() { return this.payes().reduce((s: number, p: any) => s + Number(p.montant), 0); }
  d(v: any) { return v ? String(v).slice(0, 10).split('-').reverse().join('/') : '—'; }

  async valider() {
    if (!confirm(`Confirmer le départ de ${this.nom} au ${this.d(this.date)} ? Le contrat sera archivé et l'accès du locataire fermé.`)) return;
    this.busy.set(true); this.erreur.set('');
    try {
      await this.api.post(`/contrats/${this.contrat.id}/depart`, {
        date_depart: this.date, motif: this.motif, commentaire: this.commentaire.trim() || null,
        caution_restituee: this.caution === null || (this.caution as any) === '' ? null : this.caution,
      });
      this.ouvert.set(false);
      this.termine.emit();
    } catch (e: any) {
      const errs = e?.error?.errors;
      this.erreur.set(errs ? (Object.values(errs)[0] as string[])[0] : (e?.error?.message || "Impossible d'enregistrer le départ."));
    } finally { this.busy.set(false); }
  }
}
