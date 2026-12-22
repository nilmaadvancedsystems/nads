// ViewModel de Financeiro › Painel (22/10/2026: "no financeiro, faça um dashboard de entradas, saídas dentre outros"):
// o período (este mês, mês passado, este ano), os números do período (entradas, saídas, resultado e o saldo de hoje),
// para onde vai e de onde vem o dinheiro (por conta do plano), os honorários do mês passado (recebidos e em aberto) e as
// notas fiscais do período. O extrato do banco importado (23/10/2026: "um importador de extrato que vai trazer os dados e
// informações para o dashboard inicial") entra somado nas entradas e saídas (cada banco como uma linha em "de onde veio"
// e "para onde foi") e dá o saldo do banco; o mês a mês saiu (23/10/2026: "remova essa parte de mês a mês"). O aviso das
// contas a pagar (28/10/2026: "as que vencem hoje e nos próximos 7 dias, e as vencidas em vermelho"), com o link para lá.
import { financeiro, formatos, type nfse } from '@nads/core';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { caminhoDaPagina } from '../../casca/navegacao';
import { useCaixa, useContasPagar, useHonorarios, useNfse } from '../../dados/repo';
import { imprimirHtml } from '../dp/imprimirHtml';
import { hoje } from './formatosDaNota';

export type PeriodoDoPainel = 'este-mes' | 'mes-passado' | 'este-ano';
export const PERIODOS_DO_PAINEL: { valor: PeriodoDoPainel; rotulo: string }[] = [
  { valor: 'este-mes', rotulo: 'Este mês' }, { valor: 'mes-passado', rotulo: 'Mês passado' }, { valor: 'este-ano', rotulo: 'Este ano' },
];
/** as notas que contam como emitidas (autorizadas e não canceladas) */
const emitida = (n: nfse.NotaFiscal) => n.status === 'autorizada' || n.status === 'cancelamento-pedido' || n.status === 'erro-cancelamento';

export function usePainelFinanceiro() {
  const caixa = useCaixa();
  const lanc = caixa.lancamentos();
  const plano = caixa.plano();
  const hon = useHonorarios();
  const contratos = hon.contratos();
  const recebimentos = hon.recebimentos();
  const notas = useNfse().notas();
  const extrato = caixa.extrato();
  const importacoes = caixa.importacoes();
  const pagar = useContasPagar();
  const contasAPagar = pagar.contas();
  const fornecedores = pagar.fornecedores();
  const navegar = useNavigate();
  const [periodo, setPeriodo] = useState<PeriodoDoPainel>('este-mes');
  const dia = hoje();
  const { de, ate } = financeiro.periodoPronto(periodo, dia);
  // o extrato do banco como lançamentos de uma "conta" por banco (Banco Sicoob…), para entrar nas contas do painel
  const doBanco = useMemo(() => extrato.lista.map((l): financeiro.LancamentoDeCaixa => (
    { id: l.id, data: l.data, descricao: l.historico, valor: l.valor, tipo: l.tipo, conta: l.conta || 'banco:' + l.banco, origem: 'nads', criadoEm: '', criadoPor: '' })), [extrato.lista]);
  const contas = useMemo(() => {
    const m = new Map(plano.lista.map(c => [c.id, c]));
    for (const b of new Set(extrato.lista.map(l => l.banco))) {
      m.set('banco:' + b, { id: 'banco:' + b, codigo: 'Banco', descricao: b, tipo: 'ATIVO', nivel: 1, pai: null, ativo: true, movimentavel: true });
    }
    return m;
  }, [plano.lista, extrato.lista]);
  const todos = useMemo(() => [...lanc.lista, ...doBanco], [lanc.lista, doBanco]);
  const resumo = useMemo(() => financeiro.resumoDoPeriodo(lanc.lista, de, ate), [lanc.lista, de, ate]);
  const banco = useMemo(() => financeiro.resumoDoPeriodo(doBanco, de, ate), [doBanco, de, ate]);
  const saldos = financeiro.saldosNoBanco(importacoes.lista);
  const soma = (...v: number[]) => Math.round(v.reduce((s, x) => s + Math.round(x * 100), 0)) / 100;
  const temBanco = extrato.lista.length > 0;
  const competencia = financeiro.competenciaAnterior(dia);
  const honorarios = useMemo(() => financeiro.situacaoDaCompetencia(contratos.lista, recebimentos.lista, competencia), [contratos.lista, recebimentos.lista, competencia]);
  const aviso = useMemo(() => financeiro.avisoDeVencimento(contasAPagar.lista, dia), [contasAPagar.lista, dia]);
  const nomeDe = (id: string) => financeiro.nomeDoFornecedor(fornecedores.lista.find(f => f.id === id)) || 'Fornecedor';
  const notasDoPeriodo = notas.lista.filter(n => emitida(n) && n.servico.competencia >= de && n.servico.competencia <= ate);
  return {
    carregando: !lanc.carregada || !plano.carregada,
    exemplos: caixa.exemplos,
    periodo, setPeriodo, periodos: PERIODOS_DO_PAINEL,
    /** o Demonstrativo de Caixa do período do painel para imprimir direto (23/10/2026: "quero tirar no painel"), o mesmo do Caixa */
    imprimirCaixa() {
      const contas = new Map(plano.lista.map(c => [c.id, c]));
      imprimirHtml(financeiro.htmlDoDemonstrativo({ de, ate, saldoInicial: resumo.saldoInicial, filtrado: false,
        itens: resumo.lancamentos.map(l => ({ lancamento: l, conta: l.conta ? contas.get(l.conta) : undefined })) }));
    },
    /** o Caixa e o banco somados; a dica diz quanto é de cada um (só quando há extrato importado) */
    numeros: {
      entradas: soma(resumo.entradas, banco.entradas), saidas: soma(resumo.saidas, banco.saidas),
      resultado: soma(resumo.entradas, banco.entradas, -resumo.saidas, -banco.saidas),
      saldo: financeiro.saldoDeHoje(lanc.lista, dia),
      saldoBanco: saldos.length ? soma(...saldos.map(s => s.saldo)) : null,
      lancamentos: resumo.lancamentos.length + banco.lancamentos.length,
    },
    dicas: temBanco ? {
      entradas: 'Caixa ' + formatos.reais(resumo.entradas) + ' · Banco ' + formatos.reais(banco.entradas),
      saidas: 'Caixa ' + formatos.reais(resumo.saidas) + ' · Banco ' + formatos.reais(banco.saidas),
    } : null,
    saidasPorConta: financeiro.totaisPorConta(todos, 'S', de, ate, contas),
    entradasPorConta: financeiro.totaisPorConta(todos, 'E', de, ate, contas),
    /** o banco: o saldo de cada conta bancária (no fim do último extrato; a PJ e a PF no mesmo banco, cada uma) e a última importação */
    bancos: saldos.map(s => ({ ...s, marca: s.marca || importacoes.lista.find(i => i.banco === s.banco && i.marca)?.marca || (s.banco === 'Efí' ? 'efi' : s.banco === 'Sicoob' ? 'sicoob' : ''), saldoBr: formatos.reais(s.saldo), ateBr: s.ate.slice(8, 10) + '/' + s.ate.slice(5, 7) + '/' + s.ate.slice(0, 4) })),
    ultimaImportacao: importacoes.lista[0] ? { banco: importacoes.lista[0].banco, quando: new Date(importacoes.lista[0].importadoEm).toLocaleDateString('pt-BR') } : null,
    honorarios: { competencia: financeiro.competenciaBr(competencia), carregado: contratos.carregada && recebimentos.carregada, ...honorarios, pct: honorarios.previsto ? Math.round((honorarios.recebido / honorarios.previsto) * 100) : 0 },
    notas: { carregada: notas.carregada, quantas: notasDoPeriodo.length, valor: notasDoPeriodo.reduce((s, n) => s + Math.round(n.servico.valor * 100), 0) / 100 },
    /** as contas a pagar: as vencidas, as de hoje e as dos próximos 7 dias (as não pagas), cada uma com o fornecedor */
    pagar: {
      carregado: contasAPagar.carregada, ...aviso,
      linhas: [...aviso.vencidas, ...aviso.hoje, ...aviso.proximas].slice(0, 8).map(c => ({
        id: c.id, fornecedor: nomeDe(c.fornecedorId), valor: formatos.reais(c.valor), vencimento: c.vencimento.slice(8, 10) + '/' + c.vencimento.slice(5, 7),
        quando: c.vencimento < dia ? 'vencida' as const : c.vencimento === dia ? 'hoje' as const : 'proxima' as const,
      })),
    },
    /** a página das contas a pagar; com vencidas, já filtrada nelas */
    irParaAsContas: (vencidas: boolean) => navegar(caminhoDaPagina('financeiro', 'pagar') + (vencidas ? '?situacao=vencida' : '')),
    ir: (pagina: 'caixa' | 'notas' | 'extrato') => navegar(caminhoDaPagina('financeiro', pagina)),
  };
}
