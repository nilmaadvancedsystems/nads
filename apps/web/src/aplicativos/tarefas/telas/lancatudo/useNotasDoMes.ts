// As notas fiscais do Infinitus (17/12/2026: "vamos fazer tudo" — as notas de verdade, como o Mister puxa do SIEG). As do resumo que
// o robô do SIEG grava (siegNotas) do mês e dos dois anteriores (o pagamento cai depois da emissão), mais as que a pessoa subiu em
// XML. Sem as duplicatas no resumo, cada nota é uma parcela no valor inteiro. As fictícias só no modo de exemplo.
import type { tarefas } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useSyncExternalStore } from 'react';
import { useSieg } from '../../dados/repo';
import { notasImportadas } from './notasDoXml';
import { notasDeTeste, type NotaDeTeste, type ParcelaDeTeste } from './SecoesDoExtratudo';
import type { useRegistroDoLancatudo } from './useRegistroDoLancatudo';
import { formatos } from '@nads/core';

type Vm = ReturnType<typeof useRegistroDoLancatudo>;
type NotaDoSieg = tarefas.sieg.NotaDoSieg;

const centavos = (reais: number) => Math.round((reais || 0) * 100);
/** 'dd/mm/aaaa' → 'aaaa-mm-dd' */
const iso = (br: string) => { const [d, m, a] = br.split('/'); return a && m && d ? a + '-' + m + '-' + d : ''; };
/** o mês 'aaaa-mm' n meses antes */
const mesAntes = (competencia: string, n: number) => { const [a, m] = competencia.split('-').map(Number); const d = new Date(a, m - 1 - n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
const MODELO: Record<NotaDoSieg['tipo'], NotaDeTeste['modelo']> = { 'NF-e': 'NF-e 55', 'NFC-e': 'NFC-e 65', 'NFS-e': 'NFS-e', 'CT-e': 'CT-e' };

/**
 * A nota do SIEG do ponto de vista da empresa: a emitida é venda (ou serviço prestado), a recebida é compra (ou serviço tomado).
 * A nota de entrada (tpNF 0, o "entrada" do resumo; 17/12/2026, NB-04) troca o lado: a que a empresa emite para comprar do produtor
 * ou receber a devolução é compra; a que o comprador emite contra ela, venda. A outra parte continua pelo grupo.
 */
export function daNotaDoSieg(n: NotaDoSieg, emitida: boolean): NotaDeTeste {
  const outro = emitida ? n.destinatario : n.emitente;
  const total = centavos(n.valor);
  const emissao = iso(n.data);
  const servico = n.tipo === 'NFS-e';
  const venda = emitida !== !!n.entrada;
  return {
    numero: n.numero, chave: n.chave, modelo: MODELO[n.tipo], empresa: outro.nome || '—', cnpj: formatos.limparDocumento(outro.doc),
    tipo: servico ? (emitida ? 'Serviço prestado' : 'Serviço tomado') : venda ? 'Venda' : 'Compra',
    emissao, total, parcelas: [{ n: 1, vencimento: emissao, valor: total, casa: null }],
    ...(n.retencoes?.length ? { retencoes: n.retencoes.map(r => ({ imposto: r.imposto, valor: centavos(r.valor) })) } : {}),
  };
}

/** a nota entra no banco (venda, serviço prestado) ou sai (compra, serviço tomado) */
export const entra = (n: { tipo: string }) => n.tipo === 'Venda' || n.tipo === 'Serviço prestado';
const somaDasRetencoes = (n: NotaDeTeste) => (n.retencoes || []).reduce((s, r) => s + r.valor, 0);
/** o que o banco paga pela parcela: na nota de uma parcela só, sem as retenções */
export const liquido = (n: NotaDeTeste, p: ParcelaDeTeste) => p.valor - (n.parcelas.length === 1 ? somaDasRetencoes(n) : 0);
/** a chave gravada na nota associada: a de acesso ou, sem ela, o número com o CNPJ */
export const chaveDaNota = (n: NotaDeTeste) => n.chave || n.numero + '|' + n.cnpj;
/**
 * A mesma nota (17/12/2026, NB-03), como o mesmaNota do core: pela chave de acesso quando as duas têm a de 44 dígitos; senão pelo
 * número sem os zeros à esquerda e o CNPJ (a do XML sem a chave, a associação gravada como número|CNPJ).
 */
export function mesmaNota(a: { chave?: string; numero: string; cnpj: string }, b: { chave?: string; numero: string; cnpj: string }): boolean {
  const de44 = (c?: string) => !!c && formatos.ehChave(c);
  if (de44(a.chave) && de44(b.chave)) return a.chave === b.chave;
  const num = (n: string) => n.trim().replace(/^0+(?=.)/, '');
  return num(a.numero) === num(b.numero) && formatos.limparDocumento(a.cnpj) === formatos.limparDocumento(b.cnpj);
}

/**
 * As notas do XML com as do SIEG, sem repetir (17/12/2026, NB-03): a do XML fica (tem as duplicatas, as parcelas) e ganha a chave
 * de acesso da do SIEG quando não tinha; a mesma nota é a mesma chave, ou o mesmo número, CNPJ e lado (a venda 500 para X e a
 * compra 500 de X são duas).
 */
export function juntarNotas(doXml: readonly NotaDeTeste[], doSieg: readonly NotaDeTeste[]): NotaDeTeste[] {
  const igual = (a: NotaDeTeste, b: NotaDeTeste) => entra(a) === entra(b) && mesmaNota(a, b);
  const r: NotaDeTeste[] = [];
  for (const n of doXml) if (!r.some(y => igual(y, n))) r.push(n);
  for (const n of doSieg) {
    const i = r.findIndex(y => igual(y, n));
    if (i < 0) r.push(n);
    else if (!r[i].chave && n.chave) r[i] = { ...r[i], chave: n.chave };
  }
  return r;
}

/** Uma parcela de uma nota, para associar à linha. */
export interface Escolha { nota: NotaDeTeste; parcela: ParcelaDeTeste }
/** Onde a parcela já foi associada: o mês, a conta bancária e a linha. */
export interface PagamentoDaParcela { competencia: string; banco: string; linha: string }
/** As parcelas já associadas (o parcelasPagas do core): onde cada uma está. */
export interface ParcelasPagasDaTela { achar(n: { chave?: string; numero: string; cnpj: string }, parcela: number): PagamentoDaParcela[] }
/** O pedaço da linha do extrato que a escolha usa. */
export interface LinhaDaNota { chave: string; valor: number; data: string }

/**
 * As parcelas pagas só do mês e da conta abertos, pelo linhasDasNotas e o notaDaLinha do vm: até o vm trazer o parcelasPagas com
 * os meses da janela e todas as contas (17/12/2026, NB-02; a ligação é do vm).
 */
export function pagasDoMesAberto(competencia: string, banco: string, linhasDasNotas: ReadonlyMap<string, string>,
  notaDaLinha: (chave: string) => { chave: string; numero: string; cnpj: string; parcela: number } | null): ParcelasPagasDaTela {
  const lista = [...new Set(linhasDasNotas.values())].flatMap(linha => { const nota = notaDaLinha(linha); return nota ? [{ linha, nota }] : []; });
  return { achar: (n, parcela) => lista.filter(x => x.nota.parcela === parcela && mesmaNota(x.nota, n)).map(x => ({ competencia, banco, linha: x.linha })) };
}

/** a nota casa com a linha: mesmo sentido e o líquido da parcela igual ao valor, ou até a folga menor (os juros; 5% sem ajuste) */
export function casa(l: { valor: number }, n: NotaDeTeste, p: ParcelaDeTeste, folga = 5): boolean {
  if (entra(n) !== l.valor > 0) return false;
  const banco = Math.abs(l.valor);
  const v = liquido(n, p);
  return v <= banco && banco - v <= Math.max(folga ? 100 : 0, banco * (folga / 100));
}

/**
 * As notas da janela do lançamento: a lista pequena (sem busca, as que casam pelo valor e ainda sem pagamento, uma por nota) e a
 * janela grande. Desde 17/12/2026 (NB-07): na busca e na janela grande, todas as parcelas de cada nota (antes uma só, que podia ser
 * a já paga, e a seguinte não aparecia), as já pagas por último.
 */
export function escolhasDaLinha(notas: readonly NotaDeTeste[], l: LinhaDaNota, o: { busca: string; folga: number; outras: (x: Escolha) => readonly PagamentoDaParcela[] }) {
  const q = o.busca.trim().toLowerCase();
  const todas = notas.flatMap(nota => nota.parcelas.map(parcela => {
    const x = { nota, parcela };
    return { x, paga: o.outras(x).length > 0, casa: casa(l, nota, parcela, o.folga) };
  }));
  // o número em minúsculas também (17/12/2026): a busca "T701" não achava a nota de série T701
  const acha = (e: { x: Escolha }) => e.x.nota.numero.toLowerCase().includes(q) || e.x.nota.empresa.toLowerCase().includes(q);
  const distancia = (x: Escolha) => Math.abs(new Date(x.parcela.vencimento).getTime() - new Date(l.data).getTime());
  const diferenca = (x: Escolha) => Math.abs(Math.abs(l.valor) - x.parcela.valor);
  // a ainda sem pagamento, a que casa, o valor mais perto e, no empate, o vencimento mais perto do dia do banco
  const ordenar = (xs: typeof todas) => [...xs].sort((a, b) => Number(a.paga) - Number(b.paga) || Number(!a.casa) - Number(!b.casa)
    || diferenca(a.x) - diferenca(b.x) || distancia(a.x) - distancia(b.x)).map(e => e.x);
  const umaPorNota = (xs: Escolha[]) => xs.filter((x, i) => xs.findIndex(y => chaveDaNota(y.nota) === chaveDaNota(x.nota)) === i);
  const lista = (q ? ordenar(todas.filter(acha)) : umaPorNota(ordenar(todas.filter(e => e.casa && !e.paga)))).slice(0, 4);
  const listaGrande = ordenar(q ? todas.filter(acha) : todas);
  return { lista, listaGrande };
}

/**
 * O que pede confirmação antes de associar (17/12/2026, revisão; decisão conservadora: avisa e pergunta, não esconde): a parcela já
 * associada em outra linha do mês (NB-01: sai de lá) ou paga em outro mês ou conta (NB-02: duas baixas), a nota no sentido contrário
 * do banco e o valor fora da folga, a parcela paga em parte (NB-06). Vazio = associa direto.
 */
export function problemasDaEscolha(x: Escolha, l: { valor: number }, folga: number, outras: readonly PagamentoDaParcela[], aqui: { competencia: string },
  fmt: { onde: (p: PagamentoDaParcela) => string; valor: (centavos: number) => string }): string[] {
  const r: string[] = [];
  for (const p of outras) {
    r.push(p.competencia === aqui.competencia ? 'Já está associada ' + fmt.onde(p) + '; associar aqui tira de lá.'
      : 'Já foi paga ' + fmt.onde(p) + '; associar aqui também faz a parcela sair em duas baixas.');
  }
  const recebeu = l.valor > 0;
  if (entra(x.nota) !== recebeu) {
    r.push('A nota é de ' + (entra(x.nota) ? 'recebimento (venda ou serviço prestado)' : 'pagamento (compra ou serviço tomado)') + ', mas esta linha é uma ' + (recebeu ? 'entrada no banco.' : 'saída do banco.'));
  } else if (!casa(l, x.nota, x.parcela, folga)) {
    const banco = Math.abs(l.valor), v = liquido(x.nota, x.parcela);
    const verbo = recebeu ? 'recebeu' : 'pagou';
    r.push(banco < v ? 'O banco ' + verbo + ' R$ ' + fmt.valor(banco) + ' de uma parcela de R$ ' + fmt.valor(v) + ': ela fica paga em parte (faltam R$ ' + fmt.valor(v - banco) + ').'
      : 'O banco ' + verbo + ' R$ ' + fmt.valor(banco) + ', R$ ' + fmt.valor(banco - v) + ' a mais que a parcela de R$ ' + fmt.valor(v) + ' (acima da folga dos juros).');
  }
  return r;
}

/** O selo da parcela já associada fora desta linha. */
export function seloDaParcela(outras: readonly PagamentoDaParcela[], aqui: { competencia: string; banco: string }): string {
  const p = outras[0];
  if (!p) return '';
  return p.competencia !== aqui.competencia ? 'paga em ' + p.competencia.slice(5) + '/' + p.competencia.slice(0, 4) : p.banco !== aqui.banco ? 'paga em outra conta' : 'já em outra linha';
}

export function useNotasDoMes(vm: Vm) {
  const { aviso } = useRetorno();
  const sieg = useSieg();
  useSyncExternalStore(notasImportadas.assinar, notasImportadas.versao);
  const codigo = String(vm.empresa.codigo);
  const meses = [vm.competencia, mesAntes(vm.competencia, 1), mesAntes(vm.competencia, 2)];
  const resumos = meses.map(mes => ({ mes, ...sieg.notas(codigo, mes), pedido: sieg.pedido(codigo, mes, 'xmls') }));
  const doSieg = resumos.flatMap(r => r.dados ? [
    ...r.dados.emitidas.filter(n => !n.cancelada).map(n => daNotaDoSieg(n, true)),
    ...r.dados.recebidas.filter(n => !n.cancelada).map(n => daNotaDoSieg(n, false)),
  ] : []);
  const doXml = meses.flatMap(mes => notasImportadas.de(vm.empresa.codigo, mes));
  const exemplo = sieg.exemplos && !doSieg.length && !doXml.length;
  // a mesma nota não entra duas vezes (a do XML que também veio do SIEG fica com a chave dele, 17/12/2026)
  const todas = juntarNotas(doXml, doSieg);
  const semResumo = resumos.filter(r => r.carregadas && !r.dados).map(r => r.mes);
  const pedindo = resumos.some(r => !!r.pedido && (r.pedido.status === 'pendente' || r.pedido.status === 'processando'));
  return {
    notas: exemplo ? notasDeTeste(vm) : todas,
    origem: exemplo ? 'exemplo' as const : 'sieg' as const,
    carregando: resumos.some(r => !r.carregadas),
    /** os meses sem o resumo do SIEG: o robô ainda não baixou os XMLs */
    semResumo,
    pedindo,
    /** pede ao robô do SIEG os XMLs dos meses que faltam */
    pedirAoSieg: () => {
      void Promise.all(semResumo.map(mes => sieg.pedirXmls(codigo, mes)))
        .catch((e: unknown) => aviso({ tom: 'erro', titulo: 'Não deu para pedir ao SIEG', texto: e instanceof Error ? e.message : String(e) }));
    },
  };
}
