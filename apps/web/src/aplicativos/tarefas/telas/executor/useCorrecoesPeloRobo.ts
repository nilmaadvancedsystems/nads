// Corrigir no Alterdata pelo robô do PC, da etapa do INSS (09/12/2026, Vitor, na 66: "corrige a 66, pode corrigir"; "quero tudo
// atualizado no tarefas, do nads, sempre"): o "Lançar" (um lançamento novo, no lote MOVIMENTO [ano] que já existe) e o "Trocar a
// devedora do pagamento" (o pagamento do banco com a devedora errada; o banco, a credora, nunca muda). Cada um mostra o lançamento
// e pede a confirmação antes de mandar; um pedido de cada vez. Depois, puxar o razão de novo.
// A multa e os juros de guia paga (09/12/2026, Vitor: "D: Multa e Juros, C: Banco (alterando a diferença no lançamento pro saldo
// bater)"): o "Alterar o valor" do pagamento do banco e o "Excluir" do lançamento antigo; e o razão de uma conta num mês só, para
// conferir o banco sem puxar o período inteiro.
import { formatos, releitura, tarefas as t } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { useGuardado } from '../../../../comum/guardado';
import { cancelarPedidoDoPc } from '../../dados/filaDoPc.firestore';
import { ouvirRazoesDaConta, pedirContrapartidaEmLote, pedirDivisao, pedirExclusao, pedirF7, pedirLancamentoNovo, pedirRazaoDaConta, pedirTrocaDaDevedora, pedirValorNovo, planilhaDoFiscal, roboDePcDoUsuario, type PedidoDoRazaoDaConta } from '../../dados/notasDoFiscal.firestore';

const ANDANDO = ['pendente', 'pendentePc', 'trabalhando'];
// o que o robô aceita (robo/alterdata-fila.js): fora disso ele recusa, então o botão nem manda
export const CONTA_OK = /^[0-9]{1,10}$/;
export const VALOR_OK = /^[0-9.]{1,15},[0-9]{2}$/;
export const DATA_OK = /^[0-3][0-9]\/[01][0-9]\/20[0-9]{2}$/;
export const HISTORICO_OK = /^[A-Za-zÀ-ú0-9 .,<>/()º°-]{3,200}$/;

export interface LancamentoNovo { data: string; debito: string; credito: string; valor: string; historico: string }
/** historico (14/12/2026, opcional): o texto novo do histórico; com ele, a devedora pode ficar a mesma (só o histórico muda) */
/** simular: o robô faz e confere tudo, tira a foto e fecha sem gravar (o primeiro histórico numa partida de múltiplo) */
export interface TrocaDaDevedora { banco: string; data: string; valor: string; debitoAntes: string; debito: string; historico?: string; simular?: boolean; total?: string }
export interface ValorNovo { banco: string; data: string; debito: string; valor: string; valorNovo: string }
export interface Exclusao { data: string; debito: string; credito: string; valor: string }
export interface Divisao { banco: string; data: string; valor: string; debitoAntes: string; partes: { debito: string; valor: string }[] }

/** o que falta para o robô aceitar o lançamento ('' = pode mandar) */
export function problemaDoLancamento(l: LancamentoNovo): string {
  if (!DATA_OK.test(l.data)) return 'a data em dd/mm/aaaa';
  if (!CONTA_OK.test(l.debito) || !CONTA_OK.test(l.credito)) return 'o débito e o crédito (só o código)';
  if (l.debito === l.credito) return 'o débito e o crédito diferentes';
  if (!VALOR_OK.test(l.valor) || !/[1-9]/.test(l.valor)) return 'o valor (ex.: 141,20)';
  if (!HISTORICO_OK.test(l.historico)) return 'o histórico (sem símbolos)';
  return '';
}

const centavosDe = (v: string) => Number(v.replace(/\./g, '').replace(',', ''));

export function problemaDaTroca(x: TrocaDaDevedora): string {
  if (!CONTA_OK.test(x.banco)) return 'o banco (a credora; só o código)';
  if (!DATA_OK.test(x.data)) return 'a data em dd/mm/aaaa';
  if (!VALOR_OK.test(x.valor) || !/[1-9]/.test(x.valor)) return 'o valor (ex.: 5.062,64)';
  if (!CONTA_OK.test(x.debitoAntes) || !CONTA_OK.test(x.debito)) return 'a devedora de agora e a nova (só o código)';
  const h = (x.historico || '').trim();
  if (h && h.includes('?')) return 'o histórico sem o "?" (ponha a NF e a duplicata)';
  if (h && !HISTORICO_OK.test(h)) return 'o histórico (sem símbolos)';
  if (x.debitoAntes === x.debito && !h) return 'a devedora nova diferente da de agora (ou um histórico novo)';
  // o total do lançamento múltiplo (14/12/2026): a linha do banco mostra o total, e é por ele que o robô acha o lançamento
  const tot = (x.total || '').trim();
  if (tot && (!VALOR_OK.test(tot) || centavosDe(tot) <= centavosDe(x.valor))) return 'o total do múltiplo (maior que o valor da parte)';
  if (x.debito === x.banco || x.debitoAntes === x.banco) return 'o banco não pode ser a devedora';
  return '';
}

const temValor = (v: string) => VALOR_OK.test(v) && /[1-9]/.test(v);

export function problemaDoValorNovo(x: ValorNovo): string {
  if (!CONTA_OK.test(x.banco)) return 'o banco (a credora; só o código)';
  if (!DATA_OK.test(x.data)) return 'a data em dd/mm/aaaa';
  if (!CONTA_OK.test(x.debito) || x.debito === x.banco) return 'a devedora (só o código; não o banco)';
  if (!temValor(x.valor) || !temValor(x.valorNovo)) return 'o valor de agora e o novo (ex.: 4.916,67)';
  if (x.valor.replace(/\./g, '') === x.valorNovo.replace(/\./g, '')) return 'o valor novo diferente do de agora';
  return '';
}

const centavos = (v: string) => Number(v.replace(/\./g, '').replace(',', ''));

/** as partes preenchidas da divisão (as linhas vazias não contam) */
export const partesDaDivisao = (x: Divisao) => x.partes.map(p => ({ debito: p.debito.trim(), valor: p.valor.trim() })).filter(p => p.debito || p.valor);

/** a soma das partes, em reais ('' se alguma parte não tiver um valor) */
export function somaDaDivisao(x: Divisao): string {
  const ps = partesDaDivisao(x);
  if (!ps.length || ps.some(p => !VALOR_OK.test(p.valor))) return '';
  return (ps.reduce((t, p) => t + centavos(p.valor), 0) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function problemaDaDivisao(x: Divisao): string {
  if (!CONTA_OK.test(x.banco)) return 'o banco (a credora; só o código)';
  if (!DATA_OK.test(x.data)) return 'a data em dd/mm/aaaa';
  if (!temValor(x.valor)) return 'o total do pagamento (ex.: 374,25)';
  if (!CONTA_OK.test(x.debitoAntes) || x.debitoAntes === x.banco) return 'a devedora de agora (só o código; não o banco)';
  const ps = partesDaDivisao(x);
  if (ps.length < 2 || ps.length > 8) return 'de 2 a 8 partes (a devedora e o valor de cada uma)';
  if (ps.some(p => !CONTA_OK.test(p.debito) || p.debito === x.banco || !temValor(p.valor))) return 'a devedora (só o código; não o banco) e o valor de cada parte';
  if (new Set(ps.map(p => p.debito)).size !== ps.length) return 'uma devedora em cada parte (sem repetir)';
  if (ps.filter(p => p.debito === x.debitoAntes).length !== 1) return 'uma das partes com a devedora de agora (' + x.debitoAntes + ')';
  if (ps.reduce((t, p) => t + centavos(p.valor), 0) !== centavos(x.valor)) return 'as partes somando o total (' + x.valor + '; hoje somam ' + somaDaDivisao(x) + ')';
  return '';
}

export function problemaDaExclusao(x: Exclusao): string {
  if (!DATA_OK.test(x.data)) return 'a data em dd/mm/aaaa';
  if (!CONTA_OK.test(x.debito) || !CONTA_OK.test(x.credito) || x.debito === x.credito) return 'o débito e o crédito (só o código)';
  if (!temValor(x.valor)) return 'o valor (ex.: 145,97)';
  return '';
}

/** 'MM/AAAA' → 'AAAA-MM' ('' se não for um mês) */
export function mesDoRazao(v: string): string {
  const m = /^(0[1-9]|1[0-2])\/(20[0-9]{2})$/.exec(v.trim());
  return m ? m[2] + '-' + m[1] : '';
}

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const linhas = (l: string[]) => l.join('<br>');

interface Enviado { id: string; tipo: 'lancar' | 'trocar' | 'alterar' | 'excluir' | 'dividir' | 'f7' | 'lote'; resumo: string; em: string }

/** o texto guardado do pedido de lançar: é por ele que a sugestão reconhece o que o robô já lançou */
export const resumoDoLancamento = (l: LancamentoNovo) => l.data + ' · D ' + l.debito + ' / C ' + l.credito + ' · R$ ' + l.valor + ' · ' + l.historico;

export function useCorrecoesPeloRobo(o: { chave: string; codigo: number | null; empresa: string; nomeDaConta: (codigo: string) => string }) {
  const { modal } = useRetorno();
  const doPc = roboDePcDoUsuario();
  const disponivel = !!doPc && !!o.codigo && !!o.empresa;
  const [enviados, setEnviados] = useGuardado<Enviado[]>('inss-correcoes|' + o.chave, []);
  const [doBanco, setDoBanco] = useState<PedidoDoRazaoDaConta[]>([]);
  const [falha, setFalha] = useState('');
  const [pedindo, setPedindo] = useState(false);
  // o razão de uma conta num mês (o banco de 03, a multa e juros): o pedido e, quando volta, o razão lido
  const [consulta, setConsulta] = useState<{ id: string; conta: string; mes: string; ate: string } | null>(null);
  const [razaoDoMes, setRazaoDoMes] = useState<{ conta: string; mes: string; ate: string; razao: t.RazaoDaConta } | null>(null);
  useEffect(() => {
    if (!disponivel || !o.codigo) return;
    return ouvirRazoesDaConta(o.codigo, setDoBanco, e => setFalha(e.message));
  }, [disponivel, o.codigo]);
  const conta = (c: string) => c + (o.nomeDaConta(c) ? ' · ' + o.nomeDaConta(c) : '');
  const itens = enviados.map(e => {
    const p = doBanco.find(x => x.id === e.id) || null;
    return {
      ...e,
      situacao: !p ? 'andando' as const : ANDANDO.includes(p.status) ? 'andando' as const : p.status === 'pronto' ? 'feito' as const : p.status === 'erro' ? 'erro' as const : 'cancelado' as const,
      erro: p?.status === 'erro' ? p.erro.replace(/\s*\(tela \d+x\d+;[\s\S]*$/, '') : '',
    };
  });
  const pedidoDaConsulta = consulta ? doBanco.find(x => x.id === consulta.id) || null : null;
  const consultando = !!consulta && (!pedidoDaConsulta || ANDANDO.includes(pedidoDaConsulta.status));
  useEffect(() => {
    if (!consulta || !pedidoDaConsulta || pedidoDaConsulta.status !== 'pronto' || !pedidoDaConsulta.arquivo) return;
    const c = consulta;
    setConsulta(null);
    planilhaDoFiscal(pedidoDaConsulta)
      .then(async f => setRazaoDoMes({ conta: c.conta, mes: c.mes, ate: c.ate, razao: releitura.lerRazao(await f.arrayBuffer(), f.name) }))
      .catch((e: unknown) => setFalha('Não consegui ler o razão do robô: ' + (e instanceof Error ? e.message : String(e))));
  }, [consulta, pedidoDaConsulta]);
  const erroDaConsulta = pedidoDaConsulta?.status === 'erro' ? 'O robô não puxou o razão: ' + pedidoDaConsulta.erro.replace(/\s*\(tela \d+x\d+;[\s\S]*$/, '') : '';
  const ocupado = consultando || pedindo || itens.some(i => i.situacao === 'andando');

  async function mandar(tipo: Enviado['tipo'], resumo: string, pedir: () => Promise<string>) {
    setFalha(''); setPedindo(true);
    try {
      const id = await pedir();
      setEnviados(a => [{ id, tipo, resumo, em: new Date().toISOString() }, ...a].slice(0, 30));
    } catch (e) { setFalha(e instanceof Error ? e.message : String(e)); } finally { setPedindo(false); }
  }

  return {
    disponivel, rotulo: doPc?.rotulo || '', itens, erro: falha || erroDaConsulta, ocupado, consultando, razaoDoMes,
    /** o Cancelar de um pedido que ainda anda (10/12/2026): o robô para e volta o Alterdata ao ponto de antes */
    cancelar: async (id: string) => {
      setFalha('');
      try { await cancelarPedidoDoPc(id); } catch (e) { setFalha('Não consegui cancelar: ' + (e instanceof Error ? e.message : String(e))); }
    },
    /** o "Lançar": mostra o lançamento, pede o ok e manda o "inserir" (no lote MOVIMENTO do ano da data) */
    lancar: async (l: LancamentoNovo): Promise<boolean> => {
      const falta = problemaDoLancamento(l);
      if (falta) { setFalha('Confira ' + falta + '.'); return false; }
      if (!disponivel || !o.codigo || ocupado) return false;
      const resumo = resumoDoLancamento(l);
      const ok = await modal<boolean>({
        icone: 'robo', titulo: 'Lançar no Alterdata?',
        html: linhas(['<b>Data</b> ' + esc(l.data), '<b>Débito</b> ' + esc(conta(l.debito)), '<b>Crédito</b> ' + esc(conta(l.credito)), '<b>Valor</b> R$ ' + esc(l.valor),
          '<b>Histórico</b> ' + esc(l.historico), '', esc('O robô do PC' + (doPc?.rotulo ? ' (' + doPc.rotulo + ')' : '') + ' lança no lote MOVIMENTO ' + l.data.slice(6) + ' que já existe.')]),
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Lançar', valor: true, variante: 'btn-primary' }],
      });
      if (!ok) return false;
      await mandar('lancar', resumo, () => pedirLancamentoNovo({ codigo: o.codigo as number, empresa: o.empresa, conta: l.credito, ...l }));
      return true;
    },
    /** o "Trocar a devedora do pagamento": mostra a troca, pede o ok e manda o "editarDebito" (o banco não muda) */
    trocar: async (x: TrocaDaDevedora): Promise<boolean> => {
      const falta = problemaDaTroca(x);
      if (falta) { setFalha('Confira ' + falta + '.'); return false; }
      if (!disponivel || !o.codigo || ocupado) return false;
      const hist = (x.historico || '').trim();
      const soHistorico = x.debitoAntes === x.debito;
      const resumo = (x.simular ? 'simular · ' : '') + x.data + ' · R$ ' + x.valor + ' · C ' + x.banco + ' · D ' + (soHistorico ? x.debito : x.debitoAntes + ' → ' + x.debito) + (hist ? ' · ' + hist : '');
      const ok = await modal<boolean>({
        icone: 'trocar', titulo: (x.simular ? 'Simular: ' : '') + (soHistorico ? 'trocar o histórico do pagamento?' : 'trocar a devedora do pagamento?'),
        html: linhas(['<b>Pagamento</b> ' + esc(x.data) + ', R$ ' + esc(x.valor) + ((x.total || '').trim() ? ' (a parte do múltiplo de R$ ' + esc((x.total || '').trim()) + ')' : ''), '<b>Banco</b> (o crédito, não muda) ' + esc(conta(x.banco)),
          soHistorico ? '<b>Débito</b> (não muda) ' + esc(conta(x.debito)) : '<b>Débito</b> ' + esc(conta(x.debitoAntes)) + ' → ' + esc(conta(x.debito)),
          ...(hist ? ['<b>Histórico</b> ' + esc(hist)] : []), '',
          esc('O robô do PC' + (doPc?.rotulo ? ' (' + doPc.rotulo + ')' : '') + ' abre o lançamento no razão do banco e troca só ' + (hist ? (soHistorico ? 'o histórico' : 'a devedora e o histórico') : 'a devedora') + '.'
            + (hist ? ' Num lançamento múltiplo, o histórico vai só na partida pedida.' : '')
            + (x.simular ? ' Simular: ele faz e confere tudo, tira a foto e fecha sem gravar.' : ''))]),
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Trocar', valor: true, variante: 'btn-primary' }],
      });
      if (!ok) return false;
      // a trava do nome: um pedaço do nome da devedora nova (o robô confere no Alterdata antes de gravar)
      const nomeDaDevedora = /[A-Za-zÀ-ú]{4,}/.exec(o.nomeDaConta(x.debito))?.[0] || '';
      await mandar('trocar', resumo, () => pedirTrocaDaDevedora({ codigo: o.codigo as number, empresa: o.empresa, nomeDaDevedora, ...x, historico: hist }));
      return true;
    },
    /** o "Alterar o valor" do pagamento do banco: mostra, pede o ok e manda o "editarValor" (a devedora e o banco não mudam) */
    alterarValor: async (x: ValorNovo): Promise<boolean> => {
      const falta = problemaDoValorNovo(x);
      if (falta) { setFalha('Confira ' + falta + '.'); return false; }
      if (!disponivel || !o.codigo || ocupado) return false;
      // a trava do nome: a palavra mais longa do nome do banco (o robô só grava se a credora tiver esse pedaço)
      const nomeDoBanco = (o.nomeDaConta(x.banco).match(/[A-Za-zÀ-ú]{4,}/g) || []).sort((a, b) => b.length - a.length)[0] || '';
      if (!nomeDoBanco) { setFalha('Não achei o nome da conta ' + x.banco + ' no balancete: o robô precisa dele para conferir a credora.'); return false; }
      const resumo = x.data + ' · D ' + x.debito + ' / C ' + x.banco + ' · R$ ' + x.valor + ' → ' + x.valorNovo;
      const ok = await modal<boolean>({
        icone: 'lapis', titulo: 'Alterar o valor do pagamento?',
        html: linhas(['<b>Pagamento</b> ' + esc(x.data), '<b>Débito</b> ' + esc(conta(x.debito)) + ' (não muda)', '<b>Banco</b> (o crédito, não muda) ' + esc(conta(x.banco)),
          '<b>Valor</b> R$ ' + esc(x.valor) + ' → R$ ' + esc(x.valorNovo), '',
          esc('Lance antes a diferença (a multa e os juros contra o banco): a soma dos dois tem de dar o extrato, e o saldo do banco não muda.')]),
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Alterar', valor: true, variante: 'btn-primary' }],
      });
      if (!ok) return false;
      await mandar('alterar', resumo, () => pedirValorNovo({ codigo: o.codigo as number, empresa: o.empresa, nomeDoBanco, ...x }));
      return true;
    },
    /** o "Dividir o pagamento": mostra o lançamento de hoje e o múltiplo, pede o ok e manda (o banco não muda) */
    dividir: async (x: Divisao): Promise<boolean> => {
      const falta = problemaDaDivisao(x);
      if (falta) { setFalha('Confira ' + falta + '.'); return false; }
      if (!disponivel || !o.codigo || ocupado) return false;
      const ps = partesDaDivisao(x);
      const resumo = x.data + ' · C ' + x.banco + ' R$ ' + x.valor + ' · ' + ps.map(p => 'D ' + p.debito + ' ' + p.valor).join(' + ');
      const ok = await modal<boolean>({
        icone: 'lapis', titulo: 'Dividir o pagamento em ' + ps.length + ' devedoras?',
        html: linhas(['<b>Hoje</b> ' + esc(x.data) + ': D ' + esc(conta(x.debitoAntes)) + ' / C ' + esc(conta(x.banco)) + ' R$ ' + esc(x.valor), '',
          '<b>Fica</b> (um lançamento múltiplo):', 'C ' + esc(conta(x.banco)) + ' R$ ' + esc(x.valor) + ' (o banco não muda)',
          ...ps.map(p => 'D ' + esc(conta(p.debito)) + ' R$ ' + esc(p.valor)), '',
          esc('O robô abre o lançamento, faz o múltiplo e só grava se a soma fechar.')]),
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Dividir', valor: true, variante: 'btn-primary' }],
      });
      if (!ok) return false;
      await mandar('dividir', resumo, () => pedirDivisao({ codigo: o.codigo as number, empresa: o.empresa, banco: x.banco, data: x.data, valor: x.valor, debitoAntes: x.debitoAntes, partes: ps }));
      return true;
    },
    /** o "Dar F7" (09/12/2026, Vitor: "dá F7 no que dá aí"): no razão puxado pelo Ver o razão, as linhas que a consulta mostra no
     * período com a pesquisa; só manda o "conciliar" se a soma for exatamente zero, depois de mostrar as linhas e pedir o ok */
    darF7: async (pesquisa: string): Promise<boolean> => {
      const r = razaoDoMes;
      if (!r || !disponivel || !o.codigo || ocupado) return false;
      const p = pesquisa.trim();
      if (p && !t.PESQUISA_DO_F7.test(p)) { setFalha('A pesquisa aceita letras, números, espaço e . , \' / < > -'); return false; }
      const ls = t.linhasDaConsulta(r.razao, r.mes, r.ate, p);
      const soma = t.somaEmCentavos(ls);
      if (!ls.length || soma !== 0) { setFalha(!ls.length ? 'Nenhuma linha no período com essa pesquisa.' : 'A soma das linhas não zera: nada a conciliar.'); return false; }
      // linha a linha (09/12/2026, o Vitor: "a linha selecionada e F7", "um clique só"): cada linha pela pesquisa do valor e a posição
      // dela, contada no razão; sem isso (mais de 40 linhas, ou uma linha depois da 12ª da pesquisa), o filtro do período inteiro
      // nenhum F7 numa linha já conciliada (09/12/2026): todas têm de estar abertas no razão
      if (!ls.every(t.abertaParaF7)) { setFalha(ls.some(t.jaConciliada) ? 'Há linha já conciliada nessa pesquisa: o F7 não vai em linha conciliada. Refine a pesquisa.' : 'O razão não traz o status da conciliação: puxe o razão de novo.'); return false; }
      const itens = ls.length >= 2 && ls.length <= 40 ? t.itensDoF7(ls, r.razao, r.mes, r.ate) : null;
      const todas = t.resumoDoF7(ls);
      const mesBR = (am: string) => am.slice(5, 7) + '/' + am.slice(0, 4);
      const periodo = mesBR(r.mes) + (r.ate !== r.mes ? ' a ' + mesBR(r.ate) : '');
      const valorBR = (n: number) => Math.abs(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const ok = await modal<boolean>({
        icone: 'robo', titulo: 'Dar F7 em ' + ls.length + ' lançamento' + (ls.length === 1 ? '' : 's') + '?',
        html: linhas(['<b>Conta</b> ' + esc(conta(r.conta)) + ' · ' + esc(periodo) + (p ? ' · pesquisa "' + esc(p) + '"' : ' · sem pesquisa (todas as linhas do período)'), '',
          ...ls.map(l => esc(l.data.slice(8, 10) + '/' + l.data.slice(5, 7) + '/' + l.data.slice(0, 4) + ' ' + (l.valor < 0 ? 'D' : 'C') + ' ' + valorBR(l.valor) + ' · ' + l.historico.slice(0, 70))), '',
          '<b>Soma: 0,00</b>', esc(itens ? 'O robô consulta o período, pesquisa o valor de cada linha, dá um clique nela e F7 (sem abrir o lançamento).' : 'O robô consulta o período com a pesquisa, marca todas as linhas e dá F7 (conciliação manual).')]),
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Dar F7', valor: true, variante: 'btn-primary' }],
      });
      if (!ok) return false;
      await mandar('f7', r.conta + ' · ' + periodo + (p ? ' · "' + p + '"' : '') + ' · ' + ls.length + ' lançamentos somando 0,00',
        () => pedirF7({ codigo: o.codigo as number, empresa: o.empresa, conta: r.conta, de: r.mes, ate: r.ate, pesquisa: p, ...(itens ? { itens } : { todas: todas || [] }) }));
      return true;
    },
    /** a contrapartida em lote (11/12/2026, a 66): no razão puxado pelo Ver o razão, as linhas do período com a pesquisa, todas com a
     * mesma contrapartida; mostra quantas e a soma, pede o ok, e o robô troca só a contrapartida (a conta consultada não muda) */
    trocarEmLote: async (pesquisa: string, nova: string): Promise<boolean> => {
      const r = razaoDoMes;
      if (!r || !disponivel || !o.codigo || ocupado) return false;
      const p = pesquisa.trim(); const para = nova.trim();
      if (p.length < 4 || !t.PESQUISA_DO_F7.test(p)) { setFalha('Escreva a pesquisa (4 letras ou mais): ela escolhe as linhas que trocam.'); return false; }
      if (!CONTA_OK.test(para) || para === r.conta) { setFalha('Confira a conta contábil nova (só o código).'); return false; }
      const ls = t.linhasDaConsulta(r.razao, r.mes, r.ate, p);
      const antes = [...new Set(ls.map(l => l.contrapartida))];
      if (!ls.length) { setFalha('Nenhuma linha no período com essa pesquisa.'); return false; }
      if (antes.length !== 1 || antes[0] === para) { setFalha('As linhas não estão todas na mesma contrapartida (' + antes.join(', ') + '): refine a pesquisa.'); return false; }
      const nome = (o.nomeDaConta(para).match(/[A-Za-zÀ-ú]{4,}/g) || []).sort((a, b) => b.length - a.length)[0] || '';
      if (!nome) { setFalha('Não achei o nome da conta contábil ' + para + ' no balancete: o robô precisa dele para conferir.'); return false; }
      const mesBR = (am: string) => am.slice(5, 7) + '/' + am.slice(0, 4);
      const periodo = mesBR(r.mes) + (r.ate !== r.mes ? ' a ' + mesBR(r.ate) : '');
      const total = formatos.reais(ls.reduce((n, l) => n + Math.abs(l.valor), 0));
      const resumo = r.conta + ' · ' + periodo + ' · "' + p + '" · ' + ls.length + ' lançamentos, ' + total + ' · ' + antes[0] + ' → ' + para;
      const ok = await modal<boolean>({
        icone: 'trocar', titulo: 'Trocar a contrapartida de ' + ls.length + ' lançamentos?',
        html: linhas(['<b>Conta</b> (não muda) ' + esc(conta(r.conta)), '<b>Período</b> ' + esc(periodo) + ' · pesquisa "' + esc(p) + '"', '<b>Total</b> ' + esc(total),
          '<b>Contrapartida</b> ' + esc(conta(antes[0])) + ' → ' + esc(conta(para))]),
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Trocar', valor: true, variante: 'btn-primary' }],
      });
      if (!ok) return false;
      await mandar('lote', resumo, () => pedirContrapartidaEmLote({ codigo: o.codigo as number, empresa: o.empresa, conta: r.conta, de: r.mes, ate: r.ate, pesquisa: p, contrapartida: para, nome }));
      return true;
    },
    /** o "Excluir" de um lançamento: mostra, pede o ok (não se desfaz) e manda o "excluir" */
    excluir: async (x: Exclusao): Promise<boolean> => {
      const falta = problemaDaExclusao(x);
      if (falta) { setFalha('Confira ' + falta + '.'); return false; }
      if (!disponivel || !o.codigo || ocupado) return false;
      const resumo = x.data + ' · D ' + x.debito + ' / C ' + x.credito + ' · R$ ' + x.valor;
      const ok = await modal<boolean>({
        icone: 'lixeira', titulo: 'Excluir o lançamento no Alterdata?',
        html: linhas(['<b>Data</b> ' + esc(x.data), '<b>Débito</b> ' + esc(conta(x.debito)), '<b>Crédito</b> ' + esc(conta(x.credito)), '<b>Valor</b> R$ ' + esc(x.valor), '',
          esc('Não se desfaz. O robô só exclui o lançamento que bate na data, no valor, no débito e no crédito.')]),
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }],
      });
      if (!ok) return false;
      await mandar('excluir', resumo, () => pedirExclusao({ codigo: o.codigo as number, empresa: o.empresa, ...x }));
      return true;
    },
    /** o razão de uma conta de um mês a outro ('MM/AAAA'; sem o "até", só o mês), só para conferir aqui (não entra na grade) */
    verRazaoDoMes: async (contaPedida: string, mesBR: string, ateBR = ''): Promise<void> => {
      const mes = mesDoRazao(mesBR);
      const ate = ateBR.trim() ? mesDoRazao(ateBR) : mes;
      if (!CONTA_OK.test(contaPedida) || !mes || !ate || ate < mes) { setFalha('Confira a conta (só o código) e os meses (MM/AAAA).'); return; }
      if (!disponivel || !o.codigo || ocupado) return;
      setFalha(''); setRazaoDoMes(null); setPedindo(true);
      try {
        const id = await pedirRazaoDaConta({ codigo: o.codigo, empresa: o.empresa, conta: contaPedida, competencia: mes, ate });
        setConsulta({ id, conta: contaPedida, mes, ate });
      } catch (e) { setFalha(e instanceof Error ? e.message : String(e)); } finally { setPedindo(false); }
    },
    nomeDaConta: o.nomeDaConta, codigo: o.codigo, empresa: o.empresa,
    limparErro: () => setFalha(''),
  };
}

export type CorrecoesPeloRobo = ReturnType<typeof useCorrecoesPeloRobo>;
