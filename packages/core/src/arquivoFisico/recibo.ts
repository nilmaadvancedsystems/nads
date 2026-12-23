// O recibo de entrega ao cliente: o papel que o escritório imprime quando devolve as caixas cujo prazo de guarda venceu
// (paraDevolver e devolverAoCliente, em caixas.ts). Um recibo por empresa, em duas vias. A4 em pé, @page com margem 0 (o
// navegador não imprime data nem endereço no canto) e o conteúdo com o espaço próprio de MARGEM_MM. O recibo curto leva
// as duas vias na mesma folha, cortada no meio; o comprido começa cada via numa folha nova. A logo vem pronta (o SVG) e o
// nome do escritório vem de quem chama.
import { codigoDaCaixa, mesesDaCaixa, type Caixa } from './caixas';

// O TEXTO DO RECIBO: rascunho, ainda vai ser aprovado pelo dono do escritório. Todas as frases ficam aqui.
const TITULO = 'Recibo de devolução de documentos';
/** {escritorio}: o nome do escritório */
const TEXTO_DO_RECEBIMENTO = 'Recebi de {escritorio} os documentos relacionados abaixo, que estavam sob a guarda do escritório.';
const TEXTO_DA_GUARDA = 'A partir desta data a guarda destes documentos fica com a empresa.';
const COLUNAS = ['Caixa', 'Tipo', 'Ano', 'Meses', 'Observações'] as const;
const TOTAL_DE_UMA = 'Total: 1 caixa';
/** {n}: quantas caixas */
const TOTAL_DE_VARIAS = 'Total: {n} caixas';
const RECEBIDO_POR = 'Recebido por';
const ENTREGUE_POR = 'Entregue por';
const DOCUMENTO = 'Documento:';
const VIAS = ['Via do cliente', 'Via do escritório'] as const;

export interface PedidoDoRecibo {
  /** as caixas entregues (de uma empresa ou de várias: sai um recibo por empresa) */
  caixas: readonly Caixa[];
  /** quem recebeu, no cliente */
  recebidoPor: string;
  /** quem entregou, no escritório */
  entreguePor: string;
  /** o dia da entrega, AAAA-MM-DD */
  data: string;
  /** o nome do escritório como deve sair no papel */
  escritorio: string;
  /** a logo: o desenho, uma vez no documento, e o uso em cada via (igual às placas e às etiquetas) */
  logo: { definicao: string; uso: string };
}

/** O espaço em volta do conteúdo, já que a página vai sem margem. */
const MARGEM_MM = 12;
/** Até quantas linhas de tabela (uma caixa de texto curto é uma linha) a via cabe em meia folha. */
const LINHAS_NA_MEIA_FOLHA = 8;
/** O comprido: quantas linhas de tabela cabem numa folha inteira, fora o cabeçalho (cerca de 266 mm úteis, 4,85 mm por linha). */
const LINHAS_POR_FOLHA = 53;
/** O comprido: o que o topo da via (logo, título, texto) e o fecho (total, data, assinaturas) ocupam, em linhas. */
const LINHAS_DO_TOPO_E_DO_FECHO = 15;
/** Quantas letras cabem numa linha das colunas que quebram: por baixo, em maiúsculas e em Arial (mais larga que a Calibri),
 *  que é o que sai no aparelho sem Calibri. */
const LETRAS_NAS_OBSERVACOES = 38;
const LETRAS_NOS_MESES = 24;

/** O dia existe no calendário (31 de fevereiro não). A mesma conta do caixas.ts, que não a exporta. */
function dataExiste(iso: string): boolean {
  const t = Date.parse(iso + 'T00:00:00Z');
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === iso;
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** '2026-12-23' → '23 de dezembro de 2026'. O primeiro dia do mês sai '1º' (como se escreve em documento); os outros, sem
 *  o zero. Sem data que valha, fica o espaço para escrever à mão. */
function dataPorExtenso(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m || !dataExiste(iso)) return '____ de ______________ de ______';
  const dia = Number(m[3]);
  return (dia === 1 ? '1º' : String(dia)) + ' de ' + MESES[Number(m[2]) - 1] + ' de ' + m[1];
}

/** As caixas de cada empresa: as empresas pelo código; dentro dela, por tipo, ano e número da caixa. */
function porEmpresa(caixas: readonly Caixa[]): Caixa[][] {
  const grupos = new Map<number, Caixa[]>();
  for (const c of [...caixas].sort((a, b) => a.codigo - b.codigo || a.tipo.localeCompare(b.tipo) || a.ano - b.ano || a.numero - b.numero)) {
    grupos.set(c.codigo, [...(grupos.get(c.codigo) || []), c]);
  }
  return [...grupos.values()];
}

/** Quantas linhas de texto a tabela ocupa: a caixa com observação (ou meses) comprida vale por mais de uma. */
function linhasDaTabela(caixas: readonly Caixa[]): number {
  return caixas.reduce((total, c) => {
    const obs = c.observacoes.split('\n').reduce((n, t) => n + Math.max(1, Math.ceil(t.length / LETRAS_NAS_OBSERVACOES)), 0);
    return total + Math.max(obs, Math.ceil(mesesDaCaixa(c).length / LETRAS_NOS_MESES));
  }, 0);
}

/** Curto: até 8 caixas de texto curto. Observações compridas passam o recibo para o comprido, para não cortar a via. */
const ehCurto = (caixas: readonly Caixa[]) => linhasDaTabela(caixas) <= LINHAS_NA_MEIA_FOLHA;

/** Quantas folhas A4 o recibo vai gastar (para o botão dizer antes de imprimir). No comprido é uma estimativa. */
export function folhasDoRecibo(caixas: readonly Caixa[]): number {
  return porEmpresa(caixas).reduce((total, grupo) => total + (ehCurto(grupo)
    ? 1
    : VIAS.length * Math.ceil((linhasDaTabela(grupo) + LINHAS_DO_TOPO_E_DO_FECHO) / LINHAS_POR_FOLHA)), 0);
}

/** O que vai numa via, menos o rodapé (que muda de lugar no recibo comprido). */
function corpoDaVia(p: PedidoDoRecibo, caixas: readonly Caixa[]): string {
  const linhas = caixas.map(c => `<tr><td>${codigoDaCaixa(c.numero)}</td><td>${esc(c.tipo)}</td><td>${c.ano}</td><td>${esc(mesesDaCaixa(c))}</td><td class="obs">${esc(c.observacoes)}</td></tr>`).join('');
  const total = caixas.length === 1 ? TOTAL_DE_UMA : TOTAL_DE_VARIAS.replace('{n}', String(caixas.length));
  return `<div class="topo"><span class="logo">${p.logo.uso}</span><span class="escritorio">${esc(p.escritorio)}</span></div>
<h1>${TITULO}</h1>
<p class="empresa">${caixas[0].codigo} · ${esc(caixas[0].nome)}</p>
<p>${esc(TEXTO_DO_RECEBIMENTO.replace('{escritorio}', () => p.escritorio))}</p>
<table class="itens"><colgroup><col class="c-caixa"><col class="c-tipo"><col class="c-ano"><col class="c-meses"><col></colgroup>
<thead><tr>${COLUNAS.map(c => `<th>${c}</th>`).join('')}</tr></thead>
<tbody>${linhas}</tbody></table>
<div class="fecho"><p class="total">${total}</p>
<p>${TEXTO_DA_GUARDA}</p>
<p>${dataPorExtenso(p.data)}</p>
<div class="assinaturas">
<div><div class="risco">${RECEBIDO_POR}</div><div>${esc(p.recebidoPor)}</div><div class="documento">${DOCUMENTO}<span></span></div></div>
<div><div class="risco">${ENTREGUE_POR}</div><div>${esc(p.entreguePor)}</div></div>
</div></div>`;
}

/** O recibo de uma empresa: as duas vias numa folha (curto) ou cada uma começando numa folha (comprido). */
function recibo(p: PedidoDoRecibo, caixas: readonly Caixa[]): string {
  const corpo = corpoDaVia(p, caixas);
  if (ehCurto(caixas)) {
    return `<section class="pagina">${VIAS.map(via => `<div class="via">${corpo}<div class="rodape">${via}</div></div>`).join('')}</section>`;
  }
  // a moldura é uma tabela para a margem de cima e de baixo (e o nome da via) se repetirem em toda folha da via
  return VIAS.map(via => `<section class="longa"><table class="moldura">
<thead><tr><td></td></tr></thead>
<tfoot><tr><td><div class="rodape">${via}</div></td></tr></tfoot>
<tbody><tr><td>${corpo}</td></tr></tbody>
</table></section>`).join('');
}

export function htmlDoReciboDeEntrega(p: PedidoDoRecibo): string {
  const recibos = porEmpresa(p.caixas).map(grupo => recibo(p, grupo));
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${TITULO}</title>
<style>
  @page{size:A4 portrait;margin:0}
  *{box-sizing:border-box}
  :root{color-scheme:light}
  html,body{margin:0;padding:0;background:#fff}
  body{font-family:Calibri,Carlito,"Segoe UI",Arial,sans-serif;color:#000;font-size:10pt;line-height:1.2;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .pagina,.longa{width:210mm;break-after:page;page-break-after:always}
  .pagina:last-child,.longa:last-child{break-after:auto;page-break-after:auto}
  .pagina{height:297mm;overflow:hidden}
  .via{height:148.5mm;padding:${MARGEM_MM}mm;display:flex;flex-direction:column;overflow:hidden}
  /* a linha de corte, tracejada, no meio da folha */
  .via+.via{border-top:.3mm dashed #777}
  .via .rodape{margin-top:auto}
  .moldura{width:210mm;border-collapse:collapse;table-layout:fixed}
  .moldura>thead,.moldura>tfoot{break-inside:avoid}
  .moldura>thead>tr>td{height:${MARGEM_MM}mm;padding:0}
  .moldura>tbody>tr>td{padding:0 ${MARGEM_MM}mm}
  .moldura>tfoot>tr>td{padding:3mm ${MARGEM_MM}mm ${MARGEM_MM}mm}
  .topo{display:flex;align-items:center;gap:4mm;margin-bottom:2mm}
  .logo svg{height:9mm;width:auto;display:block}
  .escritorio{font-size:12pt;font-weight:700}
  h1{margin:0 0 1.5mm;font-size:13pt}
  p{margin:0 0 1.5mm}
  .empresa{font-size:11pt;font-weight:700}
  .itens{width:100%;border-collapse:collapse;table-layout:fixed;font-size:9.5pt;line-height:1.15;margin-bottom:1.5mm}
  .itens thead{display:table-header-group;break-inside:avoid}
  .itens tr{break-inside:avoid;page-break-inside:avoid}
  .itens th,.itens td{border:.2mm solid #000;padding:.4mm 1.5mm;text-align:left;vertical-align:top;overflow-wrap:anywhere}
  .c-caixa{width:16mm}
  .c-tipo{width:16mm}
  .c-ano{width:14mm}
  .c-meses{width:44mm}
  .itens td.obs{white-space:pre-wrap}
  .fecho{break-inside:avoid;page-break-inside:avoid}
  .total{font-weight:700}
  .assinaturas{display:flex;gap:14mm;margin-top:8mm}
  .assinaturas>div{flex:1;min-width:0;overflow-wrap:anywhere}
  .risco{border-top:.3mm solid #000;padding-top:.5mm;font-size:9pt}
  .documento{display:flex;align-items:flex-end;gap:2mm;margin-top:2mm}
  .documento span{flex:1;border-bottom:.2mm solid #000}
  .rodape{font-size:8pt;text-align:right}
</style></head><body>${recibos.length ? p.logo.definicao : ''}${recibos.join('')}</body></html>`;
}
