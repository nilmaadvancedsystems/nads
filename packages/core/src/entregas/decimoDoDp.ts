// O 13º do DP na rota do Entregas (11/11/2026: "quero que as empresas do dp que estão como office boy e estão com o 13
// salario pronto suba para a rota", "no modulo do entregas como um botão"): o botão "13º do DP" da Rota lista as empresas
// do DP que recebem pelo office boy e têm folha, com a parcela toda marcada na tabela do 13º (DP › Obrigações), e põe na
// rota, de uma vez, as que ainda não estão lá: uma parada com "13º Salário 1ª parcela" (competência novembro) ou "13º
// Salário 2ª parcela" (dezembro), sem valor, na região do cliente, com o vencimento da lei.
import { rotuloDoCliente, jaNaRota, tipoPelaChave, type ClienteDaRota, type Entrega } from './documentos';
import { vencimentoAutomatico } from './guiasDoPdf';
import type { EntregaNova } from './confirmacaoDaEntrega';

/** A empresa do DP candidata: o código, o nome e se a parcela está toda marcada no 13º. */
export interface EmpresaDoDecimo { codigo: number; nome: string; pronta: boolean }
/**
 * vai: entra na rota agora; na-rota: já tem o 13º desta parcela numa parada não entregue; entregue: já foi entregue;
 * sem-cadastro: o código não está no cadastro do Entregas (ou está inativo); falta-marcar: a parcela não está toda marcada.
 */
export type SituacaoDoDecimo = 'vai' | 'na-rota' | 'entregue' | 'sem-cadastro' | 'falta-marcar';
export interface LinhaDoDecimo {
  codigo: number; nome: string; cliente: ClienteDaRota | null; situacao: SituacaoDoDecimo;
  /** a entrega: quando foi confirmada (ISO), para a pessoa conferir o "Já entregue" (30/11/2026) */
  entregueEm?: string;
  /** entregue, mas lançada na competência seguinte (03/12/2026: a Nova entrega vinha no mês de hoje) */
  lancadaEm?: string;
}

/** O documento e a competência da parcela no Entregas ('13º Salário 1ª parcela', '2026-11'). */
export function documentoDoDecimo(parcela: '1' | '2', ano: number): { tipo: string; competencia: string } {
  return { tipo: tipoPelaChave(parcela === '1' ? 'decimo_terceiro_1' : 'decimo_terceiro_2')?.rotulo || '', competencia: ano + '-' + (parcela === '1' ? '11' : '12') };
}

/** O documento do DP que vai para a rota: o tipo no Entregas e a competência ('Folha de Pagamento', '2026-10'). */
export interface DocumentoDoDp { tipo: string; competencia: string }

/**
 * A folha do mês na rota (26/11/2026: "quero poder puxar folha de pagamento também"): o documento "Folha de Pagamento" do
 * Entregas, na competência da folha.
 */
export function documentoDaFolha(competencia: string): DocumentoDoDp {
  return { tipo: tipoPelaChave('folha_pagamento')?.rotulo || '', competencia };
}

/**
 * A folha que vai para a rota agora (30/11/2026: "eu não entreguei essas folhas, nem foram geradas, hoje é dia 30"): a folha
 * é do mês e se entrega até o 5º dia útil do seguinte. Até o dia 10, ainda é a do mês que passou (a que está saindo); do 11
 * em diante, a do mês corrente (a que está sendo feita). AAAA-MM.
 */
export function competenciaDaFolhaAEntregar(hoje: Date): string {
  const ano = hoje.getFullYear(), mes = hoje.getMonth() + 1;
  if (hoje.getDate() > 10) return ano + '-' + String(mes).padStart(2, '0');
  return mes === 1 ? (ano - 1) + '-12' : ano + '-' + String(mes - 1).padStart(2, '0');
}

/** A competência seguinte ('2026-11' → '2026-12'). */
export function competenciaSeguinte(comp: string): string {
  const [a, m] = comp.split('-').map(Number);
  return m === 12 ? (a + 1) + '-01' : a + '-' + String(m + 1).padStart(2, '0');
}

/**
 * Até que dia do mês seguinte o documento do DP lançado na competência seguinte conta como o deste mês (03/12/2026: "tem
 * algumas que já entreguei e tá marcando como vai pra rota"; a folha de novembro entregue em dezembro pela Nova entrega, que
 * vinha com a competência do mês de hoje). A folha de dezembro não se entrega antes do dia 20 de dezembro.
 */
export const DIA_DA_COMPETENCIA_SEGUINTE = 20;

/** O período em que se procura o documento lançado na competência seguinte: do dia 1 ao 20 dela ([início, fim), ISO). */
export function periodoDaCompetenciaSeguinte(comp: string): { inicio: string; fim: string } {
  const s = competenciaSeguinte(comp);
  return { inicio: s + '-01', fim: s + '-' + String(DIA_DA_COMPETENCIA_SEGUINTE + 1).padStart(2, '0') };
}

type EntregaDoMes = Pick<Entrega, 'clienteId' | 'competencia' | 'status' | 'itens'> & { confirmadoEm?: string | null };

/**
 * Cada empresa e o que acontece com ela; doMes: as entregas da competência do documento (as da rota e as já feitas);
 * doMesSeguinte: as confirmadas no começo do mês seguinte (o documento deste mês lançado na competência seguinte também conta).
 */
export function dpParaARota(p: {
  documento: DocumentoDoDp; empresas: readonly EmpresaDoDecimo[]; clientes: readonly ClienteDaRota[];
  doMes: readonly EntregaDoMes[]; doMesSeguinte?: readonly EntregaDoMes[];
}): LinhaDoDecimo[] {
  const { tipo, competencia } = p.documento;
  const porCodigo = new Map(p.clientes.filter(c => c.ativo && c.codigoOrigem).map(c => [c.codigoOrigem.trim(), c]));
  const ORDEM: Record<SituacaoDoDecimo, number> = { vai: 0, 'na-rota': 1, entregue: 2, 'sem-cadastro': 3, 'falta-marcar': 4 };
  return p.empresas.map((e): LinhaDoDecimo => {
    const cliente = porCodigo.get(String(e.codigo)) || null;
    const base = { codigo: e.codigo, nome: cliente ? rotuloDoCliente(cliente) : e.codigo + ' - ' + e.nome, cliente };
    if (!e.pronta) return { ...base, situacao: 'falta-marcar' };
    if (!cliente) return { ...base, situacao: 'sem-cadastro' };
    const doCliente = p.doMes.filter(x => x.clienteId === cliente.id && x.competencia === competencia);
    const entregue = doCliente.find(x => x.status === 'confirmada' && x.itens.some(i => i.tipo === tipo));
    if (entregue) return { ...base, situacao: 'entregue', entregueEm: entregue.confirmadoEm || '' };
    const { inicio, fim } = periodoDaCompetenciaSeguinte(competencia);
    const depois = (p.doMesSeguinte || []).find(x => x.clienteId === cliente.id && x.competencia === competenciaSeguinte(competencia) && x.status === 'confirmada'
      && !!x.confirmadoEm && x.confirmadoEm >= inicio && x.confirmadoEm < fim && x.itens.some(i => i.tipo === tipo));
    if (depois) return { ...base, situacao: 'entregue', entregueEm: depois.confirmadoEm || '', lancadaEm: depois.competencia };
    if (jaNaRota({ clienteId: cliente.id, competencia, itens: [{ tipo }] }, doCliente).length) return { ...base, situacao: 'na-rota' };
    return { ...base, situacao: 'vai' };
  }).sort((a, b) => ORDEM[a.situacao] - ORDEM[b.situacao] || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/**
 * A competência que a Nova entrega sugere pelos documentos marcados (03/12/2026: a folha de novembro entregue em dezembro
 * entrava em dezembro, a competência do mês de hoje): só a Folha de Pagamento (com ou sem o Prólabore) → a folha a entregar;
 * só uma parcela do 13º → a da parcela (1ª em novembro, 2ª em dezembro, do 13º da época). Outros documentos, ou a mistura:
 * null (fica a competência do mês).
 */
export function competenciaSugeridaDosDocumentos(chaves: readonly string[], hoje: Date): string | null {
  if (!chaves.length) return null;
  if (chaves.every(c => c === 'folha_pagamento' || c === 'prolabore') && chaves.includes('folha_pagamento')) return competenciaDaFolhaAEntregar(hoje);
  // o 13º da época: em janeiro ainda é o do ano que passou
  const ano = hoje.getMonth() === 0 ? hoje.getFullYear() - 1 : hoje.getFullYear();
  if (chaves.every(c => c === 'decimo_terceiro_1')) return ano + '-11';
  if (chaves.every(c => c === 'decimo_terceiro_2')) return ano + '-12';
  return null;
}

/** O 13º: a mesma conta, com o documento da parcela. */
export function decimoParaARota(p: {
  parcela: '1' | '2'; ano: number; empresas: readonly EmpresaDoDecimo[]; clientes: readonly ClienteDaRota[];
  doMes: readonly (Pick<Entrega, 'clienteId' | 'competencia' | 'status' | 'itens'> & { confirmadoEm?: string | null })[];
}): LinhaDoDecimo[] {
  return dpParaARota({ documento: documentoDoDecimo(p.parcela, p.ano), empresas: p.empresas, clientes: p.clientes, doMes: p.doMes });
}

/** A parada de um documento do DP: o documento, sem valor, na região do cliente e com o vencimento da lei. */
export function entregaDoDp(cliente: ClienteDaRota, documento: DocumentoDoDp): EntregaNova {
  const { tipo, competencia } = documento;
  return {
    modo: 'rota', para: { tipo: 'cliente', cliente }, competencia, vencimento: vencimentoAutomatico(competencia, [{ tipo }]) || '',
    itens: [{ tipo, valor: null }], zona: cliente.zona, codigoPagamento: null, foto: null, fotoEhGuia: false,
  };
}

/** A parada do 13º de um cliente: o documento da parcela. */
export function entregaDoDecimo(cliente: ClienteDaRota, parcela: '1' | '2', ano: number): EntregaNova {
  return entregaDoDp(cliente, documentoDoDecimo(parcela, ano));
}
