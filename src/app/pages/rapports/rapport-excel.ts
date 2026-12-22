// Export Excel du rapport des loyers. exceljs est charge a la demande (lourd) :
// il n'alourdit pas le chargement de l'application.
const STATUTS: Record<string, string> = {
  paye: 'Payé', partiel: 'Partiel', impaye: 'Impayé', entree: "Mois d'entrée",
  sans_contrat: 'Locataire non enregistré', vacant: 'Vacant',
};
const COULEURS: Record<string, [string, string]> = {
  paye: ['FFE3F1EA', 'FF2E7D5B'], partiel: ['FFFBEFD9', 'FFA86A16'], impaye: ['FFFBE3E0', 'FFB23A3A'],
};
const ENCRE = 'FF17312C', OR = 'FFC68A30';
const FCFA = '#,##0" F";-#,##0" F";"-"';
const F = { name: 'Arial', size: 10 };

export async function exporterExcel(r: any): Promise<Blob> {
  const ExcelJS: any = (await import('exceljs')).default ?? (await import('exceljs'));
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SITS SUARL';
  wb.calcProperties.fullCalcOnLoad = true;
  const bord = { bottom: { style: 'thin', color: { argb: 'FFE2E4DC' } } };
  const plein = (c: string) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } });

  const entete = (ws: any, ligne: number, titres: string[]) => {
    titres.forEach((t, i) => {
      const c = ws.getCell(ligne, i + 1);
      c.value = t; c.font = { ...F, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = plein(ENCRE);
      c.alignment = { vertical: 'middle', horizontal: i >= 3 ? 'center' : 'left', wrapText: true };
    });
    ws.getRow(ligne).height = 24;
  };
  const titre = (ws: any, texte: string, sous: string) => {
    ws.getCell('A1').value = (r.demo ? 'EXEMPLE (données fictives) — ' : '') + texte; ws.getCell('A1').font = { name: 'Arial', size: 15, bold: true, color: { argb: ENCRE } };
    ws.getCell('A2').value = sous; ws.getCell('A2').font = { ...F, italic: true, color: { argb: 'FF6E7B74' } };
  };
  const statutCellule = (c: any, s: string) => {
    c.value = STATUTS[s] || s; c.alignment = { horizontal: 'center' };
    const col = COULEURS[s];
    c.font = { ...F, bold: !!col, color: { argb: col ? col[1] : 'FF8A948F' } };
    if (col) c.fill = plein(col[0]);
  };
  const sous = r.demo ? 'EXEMPLE : locataires et paiements inventés, aucune donnée réelle' : `SITS SUARL · généré le ${r.genere_le}`;

  // ---- Synthese ----
  const syn = wb.addWorksheet('Synthèse', { properties: { tabColor: { argb: OR } } });
  syn.columns = [{ width: 34 }, { width: 12 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 14 }, { width: 10 }, { width: 10 }, { width: 10 }];
  titre(syn, `Rapport des loyers — ${r.libelle}`, sous);
  const kpi = [['Loyers attendus', r.total.attendu], ['Encaissé', r.total.encaisse], ['Reste à percevoir', r.total.reste], ['Taux de recouvrement', r.total.taux / 100]];
  kpi.forEach(([l, v], i) => {
    const a = syn.getCell(4 + i, 1), b = syn.getCell(4 + i, 3);
    a.value = l; a.font = { ...F, bold: true };
    b.value = v; b.font = { name: 'Arial', size: 12, bold: true, color: { argb: i === 1 ? 'FF2E7D5B' : i === 2 ? 'FFB23A3A' : ENCRE } };
    b.numFmt = i === 3 ? '0.0%' : FCFA; b.alignment = { horizontal: 'right' };
  });
  syn.getCell('A9').value = `${r.total.nb_paye} payé(s) · ${r.total.nb_partiel} partiel(s) · ${r.total.nb_impaye} impayé(s) · ${r.total.nb_entree} mois d'entrée`;
  syn.getCell('A9').font = F;
  if (r.total.nb_sans_contrat) {
    syn.getCell('A10').value = `${r.total.nb_sans_contrat} logement(s) loué(s) sans locataire enregistré dans l'application (non comptés).`;
    syn.getCell('A10').font = { ...F, italic: true, color: { argb: 'FF6E7B74' } };
  }
  const h = 12;
  entete(syn, h, ['Maison', 'Locataires', 'Attendu', 'Encaissé', 'Reste', 'Recouvrement', 'Payés', 'Partiels', 'Impayés']);
  r.immeubles.forEach((b: any, i: number) => {
    const l = h + 1 + i, s = b.stats;
    syn.getRow(l).values = [b.nom, s.locataires, s.attendu, s.encaisse, s.reste, null, s.nb_paye, s.nb_partiel, s.nb_impaye];
    syn.getCell(l, 6).value = { formula: `IF(C${l}=0,0,MIN(1,D${l}/C${l}))` };
  });
  const fin = h + r.immeubles.length, tot = fin + 1;
  syn.getCell(tot, 1).value = 'TOTAL';
  ['B', 'C', 'D', 'E', 'G', 'H', 'I'].forEach(c => syn.getCell(`${c}${tot}`).value = { formula: `SUM(${c}${h + 1}:${c}${fin})` });
  syn.getCell(tot, 6).value = { formula: `IF(C${tot}=0,0,MIN(1,D${tot}/C${tot}))` };
  for (let l = h + 1; l <= tot; l++) {
    for (let c = 1; c <= 9; c++) {
      const cell = syn.getCell(l, c);
      cell.font = { ...F, bold: l === tot }; cell.border = bord;
      if (c >= 3 && c <= 5) cell.numFmt = FCFA;
      if (c === 6) cell.numFmt = '0.0%';
      if (c === 2 || c >= 6) cell.alignment = { horizontal: 'center' };
      if (l === tot) cell.fill = plein('FFF1F3EC');
    }
  }
  syn.addConditionalFormatting({ ref: `F${h + 1}:F${tot}`, rules: [{ type: 'dataBar', priority: 1, cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 1 }], color: { argb: 'FF63BE7B' } }] });

  // ---- A relancer ----
  const toutes = r.immeubles.flatMap((b: any) => b.lignes.map((l: any) => ({ ...l, immeuble: b.nom })));
  const rel = wb.addWorksheet('À relancer', { properties: { tabColor: { argb: 'FFB23A3A' } }, views: [{ state: 'frozen', ySplit: 4 }] });
  rel.columns = [{ width: 28 }, { width: 32 }, { width: 10 }, { width: 16 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 12 }];
  titre(rel, `Locataires qui doivent encore — ${r.libelle}`, sous);
  entete(rel, 4, ['Locataire', 'Maison', 'Logement', 'Téléphone', 'Loyer', 'Payé', 'Reste dû', 'Statut']);
  const retards = toutes.filter((l: any) => ['impaye', 'partiel'].includes(l.statut)).sort((a: any, b: any) => b.reste - a.reste);
  retards.forEach((l: any, i: number) => {
    const n = 5 + i;
    rel.getRow(n).values = [l.locataire, l.immeuble, l.reference, l.telephone || '', l.loyer, l.paye, l.reste];
    for (let c = 1; c <= 7; c++) { const cell = rel.getCell(n, c); cell.font = { ...F, bold: c === 7 }; cell.border = bord; if (c >= 5) cell.numFmt = FCFA; }
    statutCellule(rel.getCell(n, 8), l.statut);
  });
  if (retards.length) {
    const t = 5 + retards.length;
    rel.getCell(t, 1).value = 'TOTAL'; rel.getCell(t, 1).font = { ...F, bold: true };
    rel.getCell(t, 7).value = { formula: `SUM(G5:G${t - 1})` }; rel.getCell(t, 7).numFmt = FCFA; rel.getCell(t, 7).font = { ...F, bold: true };
  } else {
    rel.getCell('A5').value = 'Aucun retard ce mois-ci.'; rel.getCell('A5').font = { ...F, italic: true };
  }

  // ---- Detail ----
  const det = wb.addWorksheet('Détail', { views: [{ state: 'frozen', ySplit: 4 }] });
  det.columns = [{ width: 32 }, { width: 8 }, { width: 10 }, { width: 16 }, { width: 28 }, { width: 16 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 22 }, { width: 12 }, { width: 13 }];
  titre(det, `Détail par logement — ${r.libelle}`, sous);
  entete(det, 4, ['Maison', 'Étage', 'Logement', 'Type', 'Locataire', 'Téléphone', 'Loyer', 'Payé', 'Reste', 'Statut', 'Payé le', 'Mode']);
  const modes: Record<string, string> = { wave: 'Wave', orange_money: 'Orange Money', especes: 'Espèces' };
  toutes.forEach((l: any, i: number) => {
    const n = 5 + i, suivi = !!l.contrat_id;
    det.getRow(n).values = [l.immeuble, l.etage, l.reference, l.type, l.locataire || (l.statut === 'vacant' ? '(libre)' : '(à enregistrer)'),
      l.telephone || '', l.loyer, suivi ? l.paye : null, suivi ? l.reste : null, null,
      l.date_paiement ? l.date_paiement.split('-').reverse().join('/') : '', modes[l.mode] || ''];
    for (let c = 1; c <= 12; c++) { const cell = det.getCell(n, c); cell.font = F; cell.border = bord; if (c >= 7 && c <= 9) cell.numFmt = FCFA; }
    if (!l.locataire) det.getCell(n, 5).font = { ...F, italic: true, color: { argb: 'FF8A948F' } };
    statutCellule(det.getCell(n, 10), l.statut);
  });
  det.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + toutes.length, column: 12 } };

  [syn, rel, det].forEach(ws => ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 });
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
