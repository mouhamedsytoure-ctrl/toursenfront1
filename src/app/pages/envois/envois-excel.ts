// Releve Excel des depenses / envois, a montrer au proprietaire. exceljs charge a la demande.
export const CATEGORIES: Record<string, string> = {
  remise: "Remise d'argent", achat: 'Achat', facture: 'Facture (eau, électricité, wifi…)',
  travaux: 'Travaux / réparation', salaire: 'Salaire (gardien…)', autre: 'Autre',
};

const ENCRE = 'FF17312C', OR = 'FFC68A30';
const FCFA = '#,##0" F";-#,##0" F";"-"';
const F = { name: 'Arial', size: 10 };

export async function exporterEnvois(envois: any[], titrePeriode: string, maison: string): Promise<Blob> {
  const mod: any = await import('exceljs');
  const ExcelJS = mod.default ?? mod;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SITS SUARL';
  wb.calcProperties.fullCalcOnLoad = true;
  const plein = (c: string) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } });
  const bord = { bottom: { style: 'thin', color: { argb: 'FFE2E4DC' } } };
  const genere = new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

  const entete = (ws: any, ligne: number, titres: string[]) => {
    titres.forEach((t, i) => {
      const c = ws.getCell(ligne, i + 1);
      c.value = t; c.font = { ...F, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = plein(ENCRE);
      c.alignment = { vertical: 'middle', wrapText: true };
    });
    ws.getRow(ligne).height = 22;
  };
  const titre = (ws: any, texte: string) => {
    ws.getCell('A1').value = texte;
    ws.getCell('A1').font = { name: 'Arial', size: 15, bold: true, color: { argb: ENCRE } };
    ws.getCell('A2').value = `${maison} · SITS SUARL, Médina rue 13 x 12, Dakar · généré le ${genere}`;
    ws.getCell('A2').font = { ...F, italic: true, color: { argb: 'FF6E7B74' } };
  };
  const tri = [...envois].sort((a, b) => String(a.date_envoi).localeCompare(String(b.date_envoi)));
  const dateFr = (d: string) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');

  // ---- Detail ----
  const det = wb.addWorksheet('Dépenses', { properties: { tabColor: { argb: OR } }, views: [{ state: 'frozen', ySplit: 4 }] });
  det.columns = [{ width: 12 }, { width: 26 }, { width: 22 }, { width: 26 }, { width: 15 }, { width: 34 }, { width: 15 }, { width: 18 }];
  titre(det, `Dépenses et envois — ${titrePeriode}`);
  entete(det, 4, ['Date', 'Maison', 'Catégorie', 'Bénéficiaire', 'Téléphone', 'Motif / détail', 'Montant', 'Saisi par']);
  tri.forEach((e, i) => {
    const r = 5 + i;
    det.getRow(r).values = [dateFr(e.date_envoi), e.immeuble?.nom || 'Dépense générale', CATEGORIES[e.categorie] || e.categorie,
      e.beneficiaire, e.telephone || '', e.motif || '', Number(e.montant), e.agent?.name || ''];
    for (let c = 1; c <= 8; c++) { const cell = det.getCell(r, c); cell.font = F; cell.border = bord; cell.alignment = { vertical: 'top', wrapText: c === 6 }; }
    det.getCell(r, 7).numFmt = FCFA;
  });
  const fin = 4 + tri.length, tot = fin + 1;
  det.getCell(tot, 6).value = 'TOTAL'; det.getCell(tot, 6).font = { ...F, bold: true }; det.getCell(tot, 6).alignment = { horizontal: 'right' };
  det.getCell(tot, 7).value = tri.length ? { formula: `SUM(G5:G${fin})` } : 0;
  det.getCell(tot, 7).numFmt = FCFA; det.getCell(tot, 7).font = { name: 'Arial', size: 11, bold: true };
  for (let c = 1; c <= 8; c++) det.getCell(tot, c).fill = plein('FFF1F3EC');
  if (tri.length) det.autoFilter = { from: { row: 4, column: 1 }, to: { row: fin, column: 8 } };

  // ---- Totaux (formules sur l'onglet Depenses : tout se recalcule si on corrige une ligne) ----
  const syn = wb.addWorksheet('Totaux', { properties: { tabColor: { argb: ENCRE } } });
  syn.columns = [{ width: 34 }, { width: 10 }, { width: 18 }];
  titre(syn, `Résumé des dépenses — ${titrePeriode}`);
  let r = 4;
  const bloc = (libelle: string, col: string, cles: string[]) => {
    entete(syn, r, [libelle, 'Nombre', 'Montant']); r++;
    const debut = r;
    cles.forEach(k => {
      syn.getCell(r, 1).value = k;
      syn.getCell(r, 2).value = { formula: `COUNTIF('Dépenses'!${col}$5:${col}$${Math.max(fin, 5)},A${r})` };
      syn.getCell(r, 3).value = { formula: `SUMIF('Dépenses'!${col}$5:${col}$${Math.max(fin, 5)},A${r},'Dépenses'!G$5:G$${Math.max(fin, 5)})` };
      for (let c = 1; c <= 3; c++) { syn.getCell(r, c).font = F; syn.getCell(r, c).border = bord; }
      syn.getCell(r, 2).alignment = { horizontal: 'center' }; syn.getCell(r, 3).numFmt = FCFA;
      r++;
    });
    syn.getCell(r, 1).value = 'Total';
    syn.getCell(r, 2).value = { formula: `SUM(B${debut}:B${r - 1})` };
    syn.getCell(r, 3).value = { formula: `SUM(C${debut}:C${r - 1})` };
    for (let c = 1; c <= 3; c++) { syn.getCell(r, c).font = { ...F, bold: true }; syn.getCell(r, c).fill = plein('FFF1F3EC'); }
    syn.getCell(r, 2).alignment = { horizontal: 'center' }; syn.getCell(r, 3).numFmt = FCFA;
    r += 2;
  };
  const uniques = (f: (e: any) => string) => [...new Set(tri.map(f))].sort((a, b) => a.localeCompare(b, 'fr'));
  bloc('Par catégorie', 'C', uniques(e => CATEGORIES[e.categorie] || e.categorie));
  bloc('Par maison', 'B', uniques(e => e.immeuble?.nom || 'Dépense générale'));
  bloc('Par bénéficiaire', 'D', uniques(e => e.beneficiaire));

  [det, syn].forEach(ws => ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 });
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
