import { describe, expect, it } from 'vitest';
import { idDaCaixa, linkDaCaixa, type Caixa } from './caixas';
import { htmlDasEtiquetasDaCaixa } from './etiquetas';

const caixa: Caixa = {
  id: '565-2026-F-001', codigo: 565, nome: 'EMPRESA EXEMPLO LTDA', tipo: 'PJ-F', departamento: 'Fiscal', ano: 2026, numero: 1,
  arquivadaEm: '2026-11-19', local: 'P1-F3', observacoes: '', envelopes: [], retiradas: [], descartadaEm: '', descartadaPor: '',
  devolvidaEm: '', devolvidaPor: '', devolvidaPara: '', atualizadaEm: '', atualizadaPor: '',
};
const html = htmlDasEtiquetasDaCaixa({ caixas: [caixa], qr: { [caixa.id]: '<svg id="qr"></svg>' }, logo: { definicao: '', uso: '<svg id="logo"></svg>' } });
const css = (/<style>\n([\s\S]*?)\n<\/style>/.exec(html) || [])[1] || '';

/** A medida (em mm) que o grupo da expressão acha no estilo, escrito em pt ou em mm; se não achar, o teste cai. */
function mm(re: RegExp): number {
  const m = re.exec(css);
  if (!m) throw new Error('não achei no estilo: ' + re.source);
  return m[2] === 'mm' ? Number(m[1]) : Number(m[1]) * 25.4 / 72;
}

describe('o QR da etiqueta da caixa', () => {
  // o QR versão 5 na correção M leva até 84 letras e tem 37 módulos de lado
  const LETRAS_DA_VERSAO_5 = 84;
  const MODULOS = 37;
  // a caixa da logo colorida (o viewBox de logoNilmaParaImprimir, em packages/ui): 3330 × 1176
  const PROPORCAO_DA_LOGO = 3330 / 1176;

  it('o endereço da caixa cabe na versão 5 (origem de 30 letras, empresa de 4 algarismos)', () => {
    const origem = 'https://' + 'a'.repeat(22);
    const id = idDaCaixa({ codigo: 9999, ano: 2026, departamento: 'Fiscal', numero: 999 });
    expect(linkDaCaixa(origem, id).length).toBeLessThanOrEqual(LETRAS_DA_VERSAO_5);
  });

  it('tem 4 módulos de branco nos quatro lados, e o módulo não fica menor que 0,6 mm', () => {
    const largura = mm(/\.cx-qr svg\{width:([\d.]+)(pt)/);
    const altura = mm(/\.cx-qr svg\{width:[\d.]+pt;height:([\d.]+)(pt)/);
    expect(altura).toBe(largura);
    const modulo = largura / MODULOS;
    expect(modulo).toBeGreaterThanOrEqual(.6);

    const direita = mm(/\.cx-qr\{position:absolute;right:([\d.]+)(pt)/);
    const linha = mm(/\.cx-topo\{position:relative;height:([\d.]+)(pt)/);
    const emCimaEEmbaixo = (linha - altura) / 2;
    // por dentro da borda grossa inteira dos dois lados (o caso mais apertado); a logo fica no meio
    const dentro = mm(/\.cx\{width:([\d.]+)(mm)/) - 2 * mm(/\.cx\{[^}]*;border:([\d.]+)(pt)/);
    const logo = mm(/\.cx-logo svg\{height:([\d.]+)(pt)/) * PROPORCAO_DA_LOGO;
    const ateALogo = (dentro - logo) / 2 - direita - largura;
    for (const branco of [direita, emCimaEEmbaixo, ateALogo]) expect(branco).toBeGreaterThanOrEqual(4 * modulo);
  });
});

// O estilo como estava antes de mexer no QR (23/12/2026), sem as duas regras dele: a etiqueta é igual à planilha do
// escritório e já está colada nas caixas, então nenhuma outra medida muda sem querer.
const RESTO_DO_ESTILO = `  @page{size:A4 portrait;margin:0}
  *{box-sizing:border-box}
  :root{color-scheme:light}
  html,body{margin:0;padding:0;background:#fff}
  body{font-family:Calibri,Carlito,"Segoe UI",Arial,sans-serif;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .pagina{position:relative;width:210mm;height:297mm;overflow:hidden;break-after:page;page-break-after:always}
  .pagina:last-child{break-after:auto;page-break-after:auto}
  .folha{position:absolute;top:0;left:210mm;width:297mm;height:210mm;transform-origin:0 0;transform:rotate(90deg);
    padding:6mm;display:flex;gap:12mm;align-items:stretch}
  /* a linha de corte, tracejada, no meio da folha */
  .folha::after{content:"";position:absolute;top:3mm;bottom:3mm;left:50%;border-left:.3mm dashed #999}
  .cx{width:136.5mm;height:198mm;border-collapse:collapse;table-layout:fixed;border:1.80pt solid #000;break-inside:avoid}
  .cx col{width:50%}
  .cx td{border:0.90pt solid #000;padding:0 3.60pt;text-align:center;vertical-align:middle;overflow:hidden;line-height:1.1}
  .cx td.cinza{background:#d9d9d9}
  .r-logo td{height:100.51pt;padding:0}
  .cx-topo{position:relative;height:100.51pt;display:flex;align-items:center;justify-content:center}
  .cx-logo svg{height:73.36pt;width:auto;display:block}
  .r-nome td{height:28.57pt;font-size:13.20pt;font-weight:700;white-space:nowrap;text-overflow:ellipsis}
  .r-nome td.menor{font-size:10.80pt}
  .r-cod td{height:73.01pt;font-size:57.59pt;font-weight:700}
  .r-rot td{height:16.93pt;font-size:12.00pt;font-weight:700;padding:0}
  .r-rot2 td{height:20.10pt;font-size:12.00pt;font-weight:700;padding:0}
  .r-tipo td{height:59.25pt;font-size:43.19pt}
  .r-faixa td{height:16.93pt;padding:0}
  .r-branco td{height:49.52pt}
  .r-val td{height:49.52pt;font-size:16.80pt;font-weight:700}
  .r-val2 td{height:49.52pt;font-size:28.79pt;font-weight:700}
  .r-val2 td.local-longo{font-size:13.20pt;font-weight:700;white-space:normal}
  .r-obs td{height:63.48pt;font-size:13.20pt;text-align:left;vertical-align:top;padding:3.60pt 4.80pt;white-space:pre-wrap}`;

describe('o resto da etiqueta da caixa', () => {
  it('não muda nenhuma outra regra de estilo', () => {
    const linhas = css.split('\n');
    const doQr = linhas.filter(x => x.trim().startsWith('.cx-qr'));
    expect(doQr).toHaveLength(2);
    expect(doQr[0]).toMatch(/^ {2}\.cx-qr\{position:absolute;right:[\d.]+pt;top:50%;transform:translateY\(-50%\)\}$/);
    expect(doQr[1]).toMatch(/^ {2}\.cx-qr svg\{width:[\d.]+pt;height:[\d.]+pt;display:block\}$/);
    expect(linhas.filter(x => !doQr.includes(x)).join('\n')).toBe(RESTO_DO_ESTILO);
  });
});
