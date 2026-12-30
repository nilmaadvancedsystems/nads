// As contas da saída do Infinitus (17/12/2026), fora do hook para dar para testar: o motivo de nada sair, o recorte das linhas
// que ainda não foram para o sistema e o participante (CPF/CNPJ) de cada lançamento da planilha do SCI.
import { extrator, lancatudo as lt, formatos } from '@nads/core';

const diaMes = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
/**
 * o dia de uma exportação (17/12/2026): o "em" é o ISO em UTC; o slice dava o dia seguinte para a exportação depois das 21h
 * em Brasília
 */
const diaMesDeBrasilia = (em: string) => {
  const d = new Date(em);
  return isNaN(d.getTime()) ? diaMes(em) : d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
};

export interface EntradaDoMotivo {
  pronto: boolean;
  contaDoBanco: string;
  /** o que está errado no código contábil do banco pelo plano (fora do plano, sintético); null = nada */
  problemaDoBanco: string | null;
  rotuloDoBanco: string;
  /** o mês só tem a ponta do PDF de outro mês, até este dia (AAAA-MM-DD) */
  ponta?: string;
  rotuloDoMes: string;
  /** o Extratudo dentro do minimum (o código do banco é o do plano do SCI, fora do Cadastro) */
  noSci?: boolean;
  pendentes: number;
  sugeridas: number;
  /** quantas linhas estão prontas para sair (antes de tirar as que já foram) */
  paraExportar: number;
}

/** O aviso da ponta do mês (o mesmo da faixa e da trava). */
export const textoDaPonta = (rotuloDoMes: string, ponta: string) =>
  'O extrato de ' + rotuloDoMes.toLowerCase() + ' é só o fim do PDF de outro mês (até ' + diaMes(ponta) + '): importe o extrato do mês no Extrator.';

const NOMES_DOS_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** 'aaaa-mm' → 'novembro' */
export const nomeDoMes = (c: string) => NOMES_DOS_MESES[Number(c.slice(5, 7)) - 1] || c;
/** o mês 'aaaa-mm' logo antes */
const mesDeAntes = (c: string) => { const a = Number(c.slice(0, 4)), m = Number(c.slice(5, 7)); return m > 1 ? a + '-' + String(m - 1).padStart(2, '0') : a - 1 + '-12'; };
const reaisComSinal = (c: number) => 'R$ ' + extrator.valorBR(c);

/**
 * A dica do saldo entre os meses (18/12/2026): o extrato que começa no mês não continua o saldo do de antes, na mesma conta. Só
 * avisa (não trava). '' = nada a dizer.
 */
export function textoDoSaldoEntreMeses(competencia: string, s: lt.SaldoEntreMeses | null): string {
  if (!s) return '';
  const dif = 'diferença de R$ ' + extrator.valorBR(Math.abs(s.diferenca));
  if (s.mesAnterior === competencia) {
    return 'O extrato que começa em ' + diaMes(s.comeco) + ' não continua o saldo do anterior (até ' + diaMes(s.diaAnterior) + '): ' + dif + '. Pode faltar linha, ou um dos extratos ser de outra conta.';
  }
  const mes = nomeDoMes(competencia);
  const antes = nomeDoMes(s.mesAnterior) + (s.mesAnterior.slice(0, 4) !== competencia.slice(0, 4) ? ' de ' + s.mesAnterior.slice(0, 4) : '');
  const deQuem = s.mesAnterior === mesDeAntes(competencia) ? 'o saldo final de ' + antes : 'o saldo final do último extrato antes (' + antes + ')';
  return 'O saldo inicial de ' + mes + ' (' + reaisComSinal(s.inicial) + ') não bate com ' + deQuem + ' (' + reaisComSinal(s.finalAnterior) + '): ' + dif
    + '. Pode faltar extrato ou linha de ' + antes + ', ou um dos extratos ser de outra conta.';
}

/** A linha que fica no lugar da dica depois do "Está certo" (18/12/2026), com o Desfazer ao lado. */
export function textoDoSaldoCerto(c: lt.SaldoCertoDoMes): string {
  return 'Diferença de R$ ' + extrator.valorBR(Math.abs(c.diferenca)) + ' no saldo entre os extratos marcada como certa' + (c.por ? ' por ' + c.por : '') + (c.em ? ' em ' + diaMesDeBrasilia(c.em) : '') + '.';
}

/**
 * O que falta no Cadastro da empresa, dito no topo antes de a pessoa descobrir na exportação (17/12/2026: a 506 só via na hora de
 * exportar). A conta bancária aberta já tem o aviso dela (ContaDoBanco): aqui vêm as outras. Só o código do banco trava a
 * exportação; o CNPJ e o plano não travam, mas sem eles o motor e a conferência das contas ficam cegos. '' = nada falta.
 */
export function textoDoQueFaltaNoCadastro(p: { bancosSemCodigo: readonly string[]; semCnpj: boolean; semPlano: boolean }): string {
  const lista = (xs: readonly string[]) => (xs.length > 1 ? xs.slice(0, -1).join(', ') + ' e ' + xs[xs.length - 1] : xs[0] || '');
  const partes = [
    p.bancosSemCodigo.length ? 'o código contábil de ' + lista(p.bancosSemCodigo) + ' (sem ele a exportação ' + (p.bancosSemCodigo.length === 1 ? 'dessa conta' : 'dessas contas') + ' trava)' : '',
    p.semCnpj ? 'o CNPJ (o CNPJ da própria empresa no extrato pode ser lido como o favorecido)' : '',
    p.semPlano ? 'o plano de contas (as contas das regras e das linhas não são conferidas e o erro só aparece no Alterdata)' : '',
  ].filter(Boolean);
  return partes.length ? 'Falta no Cadastro da empresa: ' + lista(partes) + '.' : '';
}

/**
 * Por que nada sai (.xls, Importar no Alterdata, SCI, Enviar aos Lançamentos); '' = pode sair. 17/12/2026: o código do banco
 * fora do plano ou sintético saía e o Alterdata recusava o mês inteiro (F1); o mês que é só a ponta do PDF de outro mês
 * também não sai, porque falta o extrato dele.
 */
export function motivoParaNaoExportar(p: EntradaDoMotivo): string {
  if (!p.pronto) return 'Ainda carregando o mês…';
  if (!p.contaDoBanco) return 'Falta o código contábil da conta ' + p.rotuloDoBanco + ': escolha no aviso em cima.';
  // no minimum o código é o do plano do SCI, que não fica no Cadastro (17/12/2026, PC-2)
  if (p.problemaDoBanco) return 'O código contábil do banco não serve (' + p.problemaDoBanco.replace(/\.$/, '') + '): troque o código no aviso em cima' + (p.noSci ? '.' : ' ou no Cadastro › Contas bancárias.');
  if (p.ponta) return textoDaPonta(p.rotuloDoMes, p.ponta);
  const faltam = [
    p.pendentes ? p.pendentes + ' sem conta' : '',
    p.sugeridas ? p.sugeridas + (p.sugeridas === 1 ? ' sugerida pelo razão não confirmada' : ' sugeridas pelo razão não confirmadas') : '',
  ].filter(Boolean).join(' e ');
  if (faltam) return 'Só exporta com o mês inteiro conciliado: ' + (p.pendentes + p.sugeridas === 1 ? 'falta ' : 'faltam ') + faltam + '.';
  if (!p.paraExportar) return 'Nenhuma linha conciliada para exportar.';
  return '';
}

const NOME_DO_SISTEMA: Record<lt.SistemaDaExportacao, string> = { alterdata: 'o Alterdata', sci: 'o SCI' };
/** "no Alterdata", "no SCI" (17/12/2026, N6b: o 'n' + o nome sem o artigo saía "nAlterdata") */
const NO_SISTEMA: Record<lt.SistemaDaExportacao, string> = { alterdata: 'no Alterdata', sci: 'no SCI' };
const DESTINOS: Record<lt.SistemaDaExportacao, readonly string[]> = { alterdata: ['arquivo', 'alterdata'], sci: ['sci', 'lancamentos'] };

export interface SaidaParaOSistema {
  /** as linhas que ainda não foram (as que saem agora) */
  novas: lt.LinhaDoRegistro[];
  jaForam: number;
  /** "N já foram para o Alterdata em dd/mm; vão só as M novas", e as exportadas que mudaram no extrato ('' = nada a dizer) */
  aviso: string;
  /** "Tudo deste mês já foi…" quando não sobra nenhuma nova ('' = tem o que mandar) */
  motivo: string;
  /**
   * as que já foram e depois foram mexidas (a decisão da linha é mais nova que a exportação, 17/12/2026): não saem de novo (o
   * Alterdata ficaria com as duas), mas o aviso diz para acertar direto no sistema
   */
  mexidas: string[];
}

/**
 * F2 (17/12/2026): exportar de novo o mês depois de conciliar mais uma linha mandava o mês inteiro e o Alterdata ficava em
 * dobro; agora sai só o que ainda não foi para aquele sistema (o .xls e o robô contam juntos; o SCI e os Lançamentos, juntos).
 * todas: as linhas do mês inteiro (com as tiradas e as que estão no razão). A exportada que não está mais nelas mudou na releitura do
 * extrato e pode ter voltado como nova: não dá para casar pela chave, então só avisa (30/12/2026).
 */
export function saidaParaOSistema(mes: lt.MesDoLancatudo, banco: string, sistema: lt.SistemaDaExportacao, linhas: readonly lt.LinhaDoRegistro[], todas?: readonly lt.LinhaDoRegistro[]): SaidaParaOSistema {
  const foram = lt.linhasJaExportadas(mes, banco, sistema);
  const { novas, jaExportadas } = lt.separarJaExportadas(linhas, foram);
  const n = jaExportadas.length;
  const doMes = new Set((todas || []).map(l => l.chave));
  const sumidas = todas && novas.length ? [...foram].filter(k => !doMes.has(k)).length : 0;
  const dasSumidas = !sumidas ? '' : (sumidas === 1 ? '1 já exportada mudou' : sumidas + ' já exportadas mudaram') + ' no extrato: confira se não ' + (sumidas === 1 ? 'está' : 'estão') + ' entre as novas';
  if (!n) return { novas, jaForam: 0, aviso: dasSumidas, motivo: '', mexidas: [] };
  const daqui = mes.exportacoes.filter(e => e.banco === banco && DESTINOS[sistema].includes(e.destino) && e.chaves?.length);
  // o dia da última exportação com chaves deste banco para o sistema
  const em = daqui.map(e => e.em).sort().pop() || '';
  const quando = em ? ' em ' + diaMesDeBrasilia(em) : '';
  // quando cada linha foi pela última vez; a decisão mais nova que isso = mexida depois de ir
  const foiEm = new Map<string, string>();
  for (const e of daqui) for (const k of e.chaves || []) if ((foiEm.get(k) || '') < e.em) foiEm.set(k, e.em);
  const decisoes = mes.decisoes[banco] || {};
  const mexidas = jaExportadas.map(l => l.chave).filter(k => { const d = decisoes[k]; const f = foiEm.get(k); return !!d?.em && !!f && d.em > f; });
  const nome = NOME_DO_SISTEMA[sistema];
  const mx = mexidas.length;
  const dasMexidas = !mx ? '' : (mx === 1 ? '1 foi mexida' : mx + ' foram mexidas') + ' depois de ir e não ' + (mx === 1 ? 'vai' : 'vão') + ' de novo: acerte direto ' + NO_SISTEMA[sistema];
  if (!novas.length) return { novas, jaForam: n, aviso: '', motivo: 'Tudo deste mês já foi para ' + nome + quando + '.' + (dasMexidas ? ' ' + dasMexidas.charAt(0).toUpperCase() + dasMexidas.slice(1) + '.' : ''), mexidas };
  const ja = n === 1 ? '1 já foi' : n + ' já foram';
  const vao = novas.length === 1 ? 'vai só a nova' : 'vão só as ' + novas.length + ' novas';
  return { novas, jaForam: n, aviso: ja + ' para ' + nome + quando + '; ' + vao + (dasMexidas ? '; ' + dasMexidas : '') + (dasSumidas ? '; ' + dasSumidas : ''), motivo: '', mexidas };
}

/**
 * As linhas que foram inteiras para a aba Importar do SCI (17/12/2026, revisão): o hook devolve as posições dos lançamentos
 * prontos, na ordem do .xls (lancamentosDaLinha de cada linha, em ordem). A linha conta como exportada só se todos os
 * lançamentos dela foram; antes, com um só na Conferir, nada era registrado e a próxima planilha levava o mês inteiro em dobro.
 */
export function chavesQueForamAoSci(linhas: readonly lt.LinhaDoRegistro[], indicesProntos: readonly number[]): string[] {
  const prontos = new Set(indicesProntos);
  const chaves: string[] = [];
  let i = 0;
  for (const l of linhas) {
    const n = lt.lancamentosDaLinha(l).length;
    let todos = n > 0;
    for (let j = 0; j < n; j++) if (!prontos.has(i + j)) todos = false;
    if (todos) chaves.push(l.chave);
    i += n;
  }
  return chaves;
}

/**
 * As datas do lote do Importar no Alterdata (17/12/2026, revisão): de todas as linhas exportáveis, não só das novas. Pelas
 * novas, o lote perdia o período quando a exportação as esvaziava, a chave lembrada mudava e o acompanhamento do robô se perdia.
 */
export const datasDoLote = (linhasParaExportar: readonly lt.LinhaDoRegistro[]) => linhasParaExportar.flatMap(lt.lancamentosDaLinha).map(l => l.data);

/**
 * F3 (17/12/2026): o CPF/CNPJ do favorecido de cada lançamento, na ordem da planilha (lancamentosDaLinha de cada linha): o do
 * comprovante; sem ele, o do histórico (nunca o da própria empresa). '' = sem. O core do SCI confere e põe no lado certo.
 */
export function participantesDosLancamentos(linhas: readonly lt.LinhaDoRegistro[], cnpjDaEmpresa: string): string[] {
  return linhas.flatMap(l => {
    const doc = formatos.limparDocumento(l.comprovante?.documento) || lt.documentoNoHistorico(l.historicoDoBanco, cnpjDaEmpresa) || '';
    return lt.lancamentosDaLinha(l).map(() => doc);
  });
}
