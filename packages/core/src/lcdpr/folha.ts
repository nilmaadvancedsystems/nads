// A folha e as guias no LCDPR (07/12/2026: "tem que lancar folha de pagamento, inss, e darf e ferias"; o Vitor: "o lcdpr
// precisa ter recisoes tambem"). O robô (robo/lcdpr-folha.js, rodado à mão) tira do backup do Alterdata os TOTAIS do DP, por
// fazenda e data de pagamento, e grava em lcdprEmpresas/{empresa}/folha/{AAAA}. Aqui eles são só o que falta marcar: o
// lançamento nasce quando a pessoa diz o dia e o banco ("varia bastante": nenhum vem marcado), no mês em que foi pago. As
// quatro fazendas do produtor vão no mesmo livro, cada uma no seu imóvel, como em 2025. Nada de funcionário vem para cá.
import { soDigitos } from './classificar';
import { proximoIdDoMes, type MesDoLcdpr } from './mes';
import type { ConfigLcdpr, Lancamento } from './tipos';

export type TipoDaFolha = 'folha' | 'ferias' | 'rescisao' | 'decimo' | 'fgts' | 'multa' | 'inss';

/**
 * Como cada um é lançado: a conta e o histórico do Alterdata (os de 2023 a 2025; o 13º ia na 708). sugere: a data do DP
 * vem preenchida; na rescisão não (em 2025 ela saiu de 4 a 9 dias antes) e na guia o DP não sabe. guia: o valor se confere
 * no papel.
 */
export const TIPOS_DA_FOLHA: Readonly<Record<TipoDaFolha, { nome: string; conta: string; codHist: string; tipoDoc: string; sugere?: boolean; guia?: boolean }>> = {
  folha: { nome: 'Folha', conta: '708', codHist: '00033', tipoDoc: '5', sugere: true },
  ferias: { nome: 'Férias', conta: '712', codHist: '00035', tipoDoc: '5', sugere: true },
  rescisao: { nome: 'Rescisão', conta: '710', codHist: '00086', tipoDoc: '5' },
  decimo: { nome: '13º salário', conta: '708', codHist: '00151', tipoDoc: '5', sugere: true },
  fgts: { nome: 'FGTS', conta: '709', codHist: '00132', tipoDoc: '6', guia: true },
  multa: { nome: 'Multa do FGTS', conta: '709', codHist: '00132', tipoDoc: '6', guia: true },
  inss: { nome: 'INSS (DARF)', conta: '719', codHist: '00133', tipoDoc: '6', guia: true },
};

/** Um pagamento do DP para marcar. */
export interface ItemDaFolha {
  /** o mesmo a cada leitura do robô ("folha-62-2026-08") */
  id: string;
  tipo: TipoDaFolha;
  /** o imóvel do LCDPR (a fazenda); a guia é uma só para as quatro e vai no 001 */
  imovel: string;
  /** aaaa-mm */
  competencia: string;
  /** a data de pagamento do DP; na guia, o vencimento (dia 20 do mês seguinte) */
  data: string;
  /** 0 = o DP não tem (a DARF): a pessoa digita */
  valor: number;
  /** a guia de um mês com rescisão: o DP não diz se o FGTS dela foi na guia do mês */
  conferir?: boolean;
}

const mesSeguinte = (c: string) => { const [a, m] = c.split('-').map(Number); return m === 12 ? a + 1 + '-01' : a + '-' + String(m + 1).padStart(2, '0'); };
export const vencimentoDaGuia = (competencia: string): string => mesSeguinte(competencia) + '-20';

/** Os itens do documento do robô (o que não tem a forma certa fica de fora). */
export function itensDaFolha(d: unknown): ItemDaFolha[] {
  const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
  let lista: unknown;
  try { lista = JSON.parse(typeof o.json === 'string' ? o.json : '[]'); } catch { lista = []; }
  return (Array.isArray(lista) ? lista : []).flatMap((v): ItemDaFolha[] => {
    const i = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
    const tipo = String(i.tipo) as TipoDaFolha;
    const [id, competencia, data] = [String(i.id || '').slice(0, 60), String(i.competencia || ''), String(i.data || '')];
    const valor = Math.round((Number(i.valor) || 0) * 100) / 100;
    if (!id || !Object.hasOwn(TIPOS_DA_FOLHA, tipo) || !/^\d{4}-\d{2}$/.test(competencia) || !/^\d{4}-\d{2}-\d{2}$/.test(data) || valor <= 0) return [];
    return [{ id, tipo, imovel: soDigitos(i.imovel).padStart(3, '0'), competencia, data, valor, ...(i.conferir === true ? { conferir: true } : {}) }];
  });
}

/** Com a DARF do INSS de cada mês de folha (o cálculo pelo DP não fica exato: o valor é o da guia paga). */
export function comInss(itens: readonly ItemDaFolha[]): ItemDaFolha[] {
  const meses = [...new Set(itens.filter(i => i.tipo === 'folha').map(i => i.competencia))];
  return [...itens, ...meses.map((c): ItemDaFolha => ({ id: 'inss-' + c, tipo: 'inss', imovel: '001', competencia: c, data: vencimentoDaGuia(c), valor: 0 }))];
}

/** O que falta marcar até hoje, do mais antigo ao mais novo (o que já virou lançamento sai). */
export function folhaParaMarcar(itens: readonly ItemDaFolha[], lancs: readonly Pick<Lancamento, 'folha'>[], hoje: string): ItemDaFolha[] {
  const feitos = new Set(lancs.map(l => l.folha).filter(Boolean));
  // a guia pode ser paga antes do vencimento: aparece desde o começo do mês
  return itens.filter(i => !feitos.has(i.id) && (TIPOS_DA_FOLHA[i.tipo].guia ? i.data.slice(0, 7) <= hoje.slice(0, 7) : i.data <= hoje))
    .sort((a, b) => a.data.localeCompare(b.data) || a.tipo.localeCompare(b.tipo) || a.imovel.localeCompare(b.imovel));
}

/** O lançamento de um item, com o dia, o banco e o valor (ainda sem o id do mês). */
export function lancamentoDaFolha(i: ItemDaFolha, p: { data: string; conta: string; valor: number }, c: Pick<ConfigLcdpr, 'imoveis'>): Omit<Lancamento, 'id'> {
  const t = TIPOS_DA_FOLHA[i.tipo];
  const ref = i.competencia.slice(5) + '/' + i.competencia.slice(0, 4);
  const fazenda = t.guia && i.tipo !== 'multa' ? '' : c.imoveis.find(x => x.codigo === i.imovel)?.descricao || '';
  return {
    origem: 'Manual', data: p.data, emissao: i.data, documento: t.nome + ' ' + ref, cnpj: '', fornecedor: t.nome + (fazenda ? ' - ' + fazenda : ''), categoria: '',
    contaDeved: t.conta, contaCred: p.conta, codHist: t.codHist, historico: 'Pagamento de ' + t.nome + ' ref. ' + ref + (fazenda ? ' - ' + fazenda : ''),
    valor: p.valor, imovel: i.imovel, tipoDoc: t.tipoDoc, tipoLanc: '2', produto: '', ncm: '', revisar: false, origemRegra: 'Manual', folha: i.id,
  };
}

/** Põe o lançamento no mês em que foi pago; null quando o mesmo item já está nele. */
export function juntarFolha(m: MesDoLcdpr, l: Omit<Lancamento, 'id'>): { mes: MesDoLcdpr; lancamento: Lancamento } | null {
  if (m.lancamentos.some(x => x.folha && x.folha === l.folha)) return null;
  const lancamento = { ...l, id: proximoIdDoMes(m.lancamentos, m.competencia) };
  return { mes: { ...m, lancamentos: [...m.lancamentos, lancamento], baixadaEm: '', baixadaPor: '' }, lancamento };
}
