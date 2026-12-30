// ViewModel de LCDPR › Lançamentos (o "Importar e conferir" do lcdpr.html): ler os relatórios do SIEG (vários de uma
// vez; cada arquivo lido fica na lista com o Desfazer), o quanto já está classificado, a busca e o "só REVISAR" (os
// grupos de mesmo NCM e fornecedor saíram em 11/11/2026: "pra que isso?"), a categoria de cada linha e da seleção (com o Desfazer), a
// regra de NCM sugerida depois de classificar à mão e baixar a planilha .xls.
// Desde 11/11/2026 ("precisa que tenha um controle mes a mes de cada um das coisas importadas pois preciso poder alterar a
// conta que vai lancar optando pelos bancos de carlos lucas e caixa"; "também quero que puxe do sieg"): tudo é do MÊS
// aberto e fica guardado; o mesmo documento importado de novo não duplica; cada linha (e a seleção) escolhe a conta de
// pagamento (a Conta Credora: o Caixa ou um banco), lembrada para o fornecedor; e o "Puxar do SIEG" traz as notas e os
// CT-e do mês do resumo que o robô baixa no "Baixar XMLs do SIEG" (pedindo o download quando ainda não há, ou é antigo).
// Vários meses ao mesmo tempo ("quero poder mexer em mais de um mes ao mesmo tempo"): a lista junta os meses abertos; o
// que entra vai para o mês da data; o "Puxar do SIEG" puxa cada mês; a planilha sai com todos.
import { formatos, lcdpr, type tarefas } from '@nads/core';
import { baixarBytes, useRetorno } from '@nads/ui';
import { useEffect, useMemo, useState } from 'react';
import type { PedidoSieg } from '../../../dados/sieg';
import { useLcdpr, useSieg } from '../../../dados/repo';
import type { RascunhoSalvo } from '../../../dados/lcdpr';
import { useRegrasDoLcdpr } from './useRegrasDoLcdpr';
import { contasLembradas, desfazerMudanca, lembrarContasDe, lerSessao, mesDoLancamento, mudarCadaMes, mudarMes, mudarTela, trocarLancamentos, useSessaoDoLcdpr } from './useSessaoDoLcdpr';

/** O que dá para desfazer agora (o aviso no topo com o Desfazer). */
export interface Desfazivel { titulo: string; voltar: () => void }

const ROTULO_DA_REGRA: Record<lcdpr.OrigemDaRegra, { rotulo: string; classe: string } | null> = {
  'NCM': { rotulo: 'NCM', classe: 'badge badge-ok' },
  'Padrão CT-e': { rotulo: 'padrão CT-e', classe: 'badge badge-neutral' },
  // a conta em que o fornecedor caiu no LCDPR do Alterdata (03/12/2026)
  'Fornecedor': { rotulo: 'Alterdata', classe: 'badge badge-ok' },
  'Manual': { rotulo: 'manual', classe: 'badge badge-neutral' },
  'Nenhuma': null,
};

const SITUACAO: Record<lcdpr.SituacaoDoMes, string> = { vazio: 'parada', revisar: 'parada', pronto: 'andamento', baixado: 'concluida' };

const dataHora = (iso: string) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '');
const espera = () => new Promise(r => setTimeout(r, 0));
const rodando = (p: PedidoSieg | null) => !!p && (p.status === 'pendente' || p.status === 'processando');
const novoId = () => Date.now() + '-' + Math.random().toString(36).slice(2);

export function useLancamentosLcdpr() {
  const r = useRegrasDoLcdpr();
  const s = useSessaoDoLcdpr();
  const sieg = useSieg();
  const repoLcdpr = useLcdpr();
  // o LCDPR transmitido, que o robô tira do backup do Alterdata (03/12/2026: "puxa do backup os lancamentos de anos
  // anteriores"; "verifique o lcdpr que foi transmitido e resolva os problemas de leitura errada"): a conta de
  // cada fornecedor (o ano, mês a mês, está no painel AnoDoLcdpr). A planilha do movimento (Configuração) só completa os fornecedores que o backup não tem.
  const doAlterdata = s.empresa != null ? repoLcdpr.alterdata(s.empresa) : { carregado: true, anos: [], erro: '' };
  const planilha = s.empresa != null ? repoLcdpr.cadastros(s.empresa).cadastros : lcdpr.cadastrosVazios();
  const anos = doAlterdata.anos;
  const aprendidos = useMemo(() => {
    const doBackup = lcdpr.fornecedoresDoAlterdata(anos);
    const tem = new Set(doBackup.map(f => f.cnpj));
    return { fornecedores: [...doBackup, ...planilha.fornecedores.filter(f => !tem.has(f.cnpj))], historicos: planilha.historicos };
  }, [anos, planilha]);
  const { modal, toast, aviso } = useRetorno();
  const [lendo, setLendo] = useState('');
  const [bipando, setBipando] = useState(false);
  /** o "Conferir papéis" (09/12/2026): o PDF digitalizado confrontado com o SIEG */
  const [conferindoPapeis, setConferindoPapeis] = useState(false);
  const [aberto, setAberto] = useState<number | 'novo' | null>(null);
  const [desfazer, setDesfazer] = useState<Desfazivel | null>(null);
  /** o rascunho que está sendo continuado na janela (sem ele, um lançamento novo) */
  const [rascunhoAberto, setRascunhoAberto] = useState<string | null>(null);
  /** os meses à espera do robô no "Puxar do SIEG": o mês → o id do pedido de antes do clique (para não pegar o velho) */
  const [esperandoSieg, setEsperandoSieg] = useState<Readonly<Record<string, string>>>({});
  /** a nota aberta (a DANFE; 11/11/2026: "tem que ter como ver a nota (danfe) por aqui") e o mês dela */
  const [vendo, setVendo] = useState<{ nota: tarefas.sieg.NotaDoSieg; competencia: string } | null>(null);

  const falhou = (msg: string) => aviso({ tom: 'erro', titulo: 'Não salvou o mês do LCDPR', texto: msg });
  const naoLembrou = (e: Error) => aviso({ tom: 'erro', titulo: 'A conta do fornecedor não ficou lembrada', texto: e.message });
  // os rascunhos (começados à mão e ainda não gravados), fora dos meses
  const rascunhosNoBanco: { carregados: boolean; itens: RascunhoSalvo[] } = s.empresa != null ? repoLcdpr.rascunhos(s.empresa) : { carregados: true, itens: [] };
  const lancs = s.lancamentos;
  const total = lancs.length;
  const revisar = lancs.filter(l => l.revisar).length;
  const valor = lancs.reduce((t, l) => t + (Number(l.valor) || 0), 0);
  // (10/12/2026, "o lcdpr trava toda vez que abro ele") a lista, as contas e as linhas só se refazem quando o que entra nelas muda
  const visiveis = useMemo(() => lcdpr.lancamentosVisiveis(lancs, { busca: s.busca, soRevisar: s.soRevisar, contas: s.contas }), [lancs, s.busca, s.soRevisar, s.contas]);
  const contas = useMemo(() => lcdpr.contasDePagamento(r.config), [r.config]);
  const categorias = useMemo(() => r.config.categorias.map(c => c.nome), [r.config]);
  const opcoesDeConta = useMemo(() => contas.map(c => ({ valor: c.codigo, rotulo: c.codigo + ' — ' + c.nome })), [contas]);
  // o filtro por banco: as contas que aparecem nos lançamentos abertos, com quantos e quanto (as de pagamento primeiro, na ordem delas)
  const bancos = useMemo(() => {
    const por = new Map<string, { quantos: number; valor: number }>();
    for (const l of lancs) { const k = l.contaCred || ''; const x = por.get(k) || { quantos: 0, valor: 0 }; x.quantos++; x.valor += Number(l.valor) || 0; por.set(k, x); }
    const ordem = (k: string) => { const i = contas.findIndex(c => c.codigo === k); return i < 0 ? (k ? contas.length : contas.length + 1) : i; };
    return [...por.entries()].sort((a, b) => ordem(a[0]) - ordem(b[0]) || a[0].localeCompare(b[0])).map(([k, x]) => ({
      valor: k, rotulo: k ? (opcoesDeConta.find(c => c.valor === k)?.rotulo || k) : 'Sem conta', quantos: x.quantos, soma: formatos.reais(x.valor),
    }));
  }, [lancs, contas, opcoesDeConta]);
  const padrao = r.config.config.contaCredoraPadrao;
  const varios = s.meses.length > 1;
  // a situação: a de cada mês e a de todos juntos (baixada só quando todos os meses com lançamento foram baixados)
  const comLancamento = s.porMes.filter(m => m.lancamentos.length);
  const situacao = lcdpr.situacaoDoMes({ lancamentos: [...lancs], baixadaEm: comLancamento.length && comLancamento.every(m => m.baixadaEm) ? 'sim' : '' });
  const unico = s.porMes.length === 1 ? s.porMes[0] : null;
  const ultimo = [...s.porMes].sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))[0];

  // o SIEG de cada mês aberto: o resumo que o robô baixou e o pedido de baixar
  const codigo = s.empresa != null ? String(s.empresa) : '';
  const robo = sieg.robo();
  const doSieg = s.meses.map(mes => ({ mes, notas: codigo ? sieg.notas(codigo, mes).dados : null, pedido: codigo ? sieg.pedido(codigo, mes, 'xmls') : null }));
  const baixandoMeses = doSieg.filter(x => rodando(x.pedido) || x.mes in esperandoSieg);
  const baixando = baixandoMeses.length > 0;
  // o mês da nota paga em outro mês pode não estar aberto
  const notasDoMes = (mes: string) => (doSieg.find(x => x.mes === mes) || { notas: codigo ? sieg.notas(codigo, mes).dados : null }).notas;
  const mesDaNota = (l: lcdpr.Lancamento) => lcdpr.mesDaNotaDoLancamento(l, mesDoLancamento(l.id));
  const servem = doSieg.filter(x => lcdpr.resumoServeParaOLcdpr(x.notas));

  /** a categoria em vários de uma vez, com o Desfazer (aplicar em lote reescrevia 200 linhas sem volta) */
  const classificar = (ids: readonly number[], categoria: string) => {
    const antes = lerSessao().lancamentos.filter(l => ids.includes(l.id));
    if (!antes.length || !categoria) return [];
    const depois = antes.map(l => lcdpr.aplicarCategoria(l, categoria, r.config.categorias));
    trocarLancamentos(depois, falhou);
    setDesfazer({ titulo: antes.length + ' lançamento(s) classificado(s)', voltar: () => desfazerMudanca(antes, depois, falhou) });
    return depois;
  };

  /** a conta de pagamento em vários de uma vez (com o Desfazer); o fornecedor fica com ela */
  const pagarCom = (ids: readonly number[], conta: string) => {
    const antes = lerSessao().lancamentos.filter(l => ids.includes(l.id) && l.contaCred !== conta);
    if (!antes.length || !conta) return;
    const depois = antes.map(l => lcdpr.aplicarContaCredora(l, conta));
    trocarLancamentos(depois, falhou);
    lembrarContasDe(depois, padrao).catch(naoLembrou);
    if (antes.length > 1) setDesfazer({ titulo: antes.length + ' lançamento(s) com a conta ' + lcdpr.rotuloDaConta(contas, conta), voltar: () => desfazerMudanca(antes, depois, falhou) });
  };

  /** os lançamentos dos meses abertos que estão numa conta diferente da que o fornecedor teve nos anos anteriores (ou em REVISAR) */
  const paraCorrigir = useMemo(() => {
    const comAnosAnteriores = lcdpr.comContaDosAnosAnteriores(lancs, aprendidos, r.config.categorias);
    return comAnosAnteriores === lancs ? 0 : comAnosAnteriores.filter((l, i) => l !== lancs[i]).length;
  }, [lancs, aprendidos, r.config]);

  /** depois de classificar à mão: oferece a regra do NCM (que vale já para o que está em REVISAR e para as próximas) */
  const talvezVirarRegra = async (l: lcdpr.Lancamento) => {
    const sug = lcdpr.regraSugerida(l, lerSessao().lancamentos, r.atual());
    if (!sug) return;
    const ok = await modal({
      icone: 'hash', titulo: 'Classificar sempre o NCM ' + sug.regra.prefixo + '… na conta ' + sug.regra.conta + '?',
      texto: 'Vale para ' + sug.quantas + ' lançamento(s) deste mês e para as próximas importações, sem passar por REVISAR. Dá para mudar depois em LCDPR › Regras de NCM.',
      botoes: [{ rotulo: 'Agora não', valor: false, variante: 'btn-outline' }, { rotulo: 'Criar regra', valor: true, variante: 'btn-primary' }],
    });
    if (!ok) return;
    const atual = r.atual();
    const nova = { ...atual, ncmRules: [...atual.ncmRules, sug.regra] };
    if (!(await r.gravar(nova))) return;
    mudarCadaMes(m => ({ ...m, lancamentos: lcdpr.aplicarRegraNosPendentes(m.lancamentos, sug.regra, nova.categorias) }), falhou);
    toast('Regra criada para o NCM ' + sug.regra.prefixo + '.');
  };

  /**
   * Junta os lançamentos lidos, cada um no mês da data (sem data, ou fora dos meses abertos, no `padrao`): os repetidos não
   * entram, a conta lembrada do fornecedor já vem, e cada mês registra a leitura.
   */
  const juntar = (arquivo: string, bytes: number, lidos: lcdpr.Lancamento[], padrao: string): { entraram: number; repetidos: number } => {
    let entraram = 0, repetidos = 0;
    for (const [mes, doMes] of lcdpr.porMes(lidos, lerSessao().meses, padrao)) {
      mudarMes(mes, m => {
        // os ids são os do mês (o que veio do arquivo é renumerado depois dos guardados)
        let proximo = lcdpr.proximoIdDoMes(m.lancamentos, mes);
        const comAConta = lcdpr.comContaDosAnosAnteriores(doMes, aprendidos, r.atual().categorias);
        // o combustível, no Banco do Brasil (vale antes da conta lembrada do posto)
        const novos = lcdpr.comContaDeCostume(lcdpr.comContaDosFornecedores(comAConta, contasLembradas()), r.atual()).map(l => ({ ...l, id: proximo++ }));
        const noutrosMeses = lerSessao().porMes.filter(x => x.competencia !== mes).flatMap(x => x.lancamentos);
        const j = lcdpr.juntarNoMes(m.lancamentos, novos, m.movidos, noutrosMeses);
        entraram += j.entraram.length;
        repetidos += j.repetidos;
        const imp: lcdpr.ImportacaoDoMes = { id: novoId(), arquivo, bytes, em: new Date().toISOString(), quantos: j.entraram.length, repetidos: j.repetidos, erro: '', ids: j.entraram.map(l => l.id), desfeita: '', por: '' };
        return { ...m, lancamentos: j.lancamentos, importacoes: [imp, ...m.importacoes].slice(0, lcdpr.IMPORTACOES_GUARDADAS) };
      }, falhou);
    }
    return { entraram, repetidos };
  };

  const registrarErro = (arquivo: string, bytes: number, erro: string) => {
    const imp: lcdpr.ImportacaoDoMes = { id: novoId(), arquivo, bytes, em: new Date().toISOString(), quantos: 0, repetidos: 0, erro, ids: [], desfeita: '', por: '' };
    mudarMes(lerSessao().competencia, m => ({ ...m, importacoes: [imp, ...m.importacoes].slice(0, lcdpr.IMPORTACOES_GUARDADAS) }), falhou);
  };

  /** as notas do resumo do SIEG de um mês viram lançamentos dele */
  const doResumo = (n: tarefas.sieg.NotasSieg, mes: string) => {
    const lido = lcdpr.lerDoSieg(n, r.atual(), (() => { let i = 1; return () => i++; })());
    const { entraram, repetidos } = juntar('SIEG (' + lido.notas + ' nota(s) e ' + lido.fretes + ' CT-e)', 0, lido.lancamentos, mes);
    const fora = [lido.canceladas ? lido.canceladas + ' cancelada(s)' : '', lido.entradas ? lido.entradas + ' nota(s) de entrada (venda)' : ''].filter(Boolean).join(' e ');
    toast((varios ? formatos.mesCurto(mes) + ': ' : '') + entraram + ' lançamento(s) do SIEG' + (repetidos ? '; ' + repetidos + (varios ? ' já estavam nos meses abertos' : ' já estavam no mês') : '') + (fora ? '; ficaram de fora ' + fora : '') + '.');
    if (lido.semItens) aviso({ tom: 'info', titulo: 'O SIEG veio sem os itens das notas', texto: 'O mês tem notas demais para o resumo guardar os itens: as notas entraram em REVISAR (sem o NCM para classificar).' });
  };

  // o pedido de um mês terminou: as notas novas entram (uma vez)
  const situacaoDosPedidos = doSieg.map(x => x.mes + ':' + (x.pedido ? (x.pedido.id || x.pedido.em) + x.pedido.status : '') + ':' + (x.notas?.em || '')).join('|');
  const versaoDoLcdpr = repoLcdpr.versao();
  useEffect(() => {
    for (const [mes, antes] of Object.entries(esperandoSieg)) {
      const x = doSieg.find(d => d.mes === mes);
      const p = x?.pedido;
      if (!x || !p || (p.id || p.em) === antes) continue;
      const tirar = () => setEsperandoSieg(e => { const n = { ...e }; delete n[mes]; return n; });
      if (p.status === 'erro') { tirar(); aviso({ tom: 'erro', titulo: 'O robô não baixou ' + formatos.mesCurto(mes) + ' do SIEG', texto: p.erro || 'Tente de novo.' }); continue; }
      if (p.status !== 'concluido' || !x.notas) continue;
      // as notas entram no mês que já chegou do banco: carregando, espera; se ele não abriu, para e avisa
      const doBanco = s.empresa != null ? repoLcdpr.mes(s.empresa, mes) : null;
      if (doBanco && !doBanco.carregado) {
        if (doBanco.erro) { tirar(); aviso({ tom: 'erro', titulo: 'As notas de ' + formatos.mesCurto(mes) + ' não entraram', texto: 'O mês do LCDPR não abriu. Quando ele abrir, puxe do SIEG de novo.' }); }
        continue;
      }
      tirar();
      if (!lcdpr.resumoServeParaOLcdpr(x.notas)) { aviso({ tom: 'info', titulo: 'O robô ainda é o antigo', texto: 'As notas vieram sem o produto, a IE da fazenda e o tipo da nota. Atualize o robô e puxe de novo.' }); continue; }
      doResumo(x.notas, mes);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [esperandoSieg, situacaoDosPedidos, versaoDoLcdpr]);
  const versaoDoSieg = sieg.versao();
  const linhas = useMemo(() => visiveis.map(l => ({
    mes: formatos.mesCurto(mesDoLancamento(l.id)),
    id: l.id, origem: l.origem === 'NF' ? 'NF' : l.origem === 'CTe' ? 'CT-e' : 'À mão', revisar: l.revisar, regra: ROTULO_DA_REGRA[l.origemRegra],
    categoria: l.categoria, data: lcdpr.dataBr(l.data), fornecedor: l.fornecedor, documento: l.documento, valor: formatos.brl(Number(l.valor) || 0),
    /** os itens da nota (12/11/2026: "preciso saber quais os itens"): os produtos; sem eles, os NCMs */
    itens: l.produto ? l.produto.split(' | ').join(' · ') : l.ncm ? 'NCM ' + l.ncm : '',
    conta: l.contaCred,
    /** a conta que não está mais entre as de pagamento aparece como está */
    contaFora: !!l.contaCred && !contas.some(c => c.codigo === l.contaCred),
    /** a nota está no resumo do SIEG do mês (dá para abrir a DANFE) */
    temNota: !!lcdpr.notaDoLancamento(l, notasDoMes(mesDaNota(l))),
    /** o pagamento já foi marcado (a data é a de quando pagou) */
    pago: l.emissao ? 'Pago em ' + lcdpr.dataBr(l.data) + ' · nota de ' + lcdpr.dataBr(l.emissao) : '',
    selecionado: s.selecionados.has(l.id),
  })),
  // a versão do SIEG muda quando chegam notas (as de um mês fechado também)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [visiveis, contas, s.selecionados, s.meses, codigo, versaoDoSieg]);
  const emAndamento = baixandoMeses.find(x => rodando(x.pedido)) || baixandoMeses[0];

  return {
    carregada: r.carregada && s.carregado, erro: r.erro || s.erro, exemplos: r.exemplos,
    competencia: varios ? s.meses.map(formatos.mesCurto).join(', ') : s.competencia ? formatos.rot(s.competencia) : '',
    situacao: {
      rotulo: situacao.rotulo, classe: SITUACAO[situacao.situacao],
      baixada: unico?.baixadaEm ? 'Baixada em ' + dataHora(unico.baixadaEm) + (unico.baixadaPor ? ' por ' + unico.baixadaPor : '') : '',
    },
    /** com vários meses: a situação de cada um */
    meses: varios ? s.porMes.map(m => { const x = lcdpr.situacaoDoMes(m); return { mes: m.competencia, rotulo: formatos.mesCurto(m.competencia), situacao: x.rotulo, classe: SITUACAO[x.situacao] }; }) : [],
    salvo: s.salvando ? 'Salvando…' : ultimo?.atualizadoEm ? 'Salvo ' + dataHora(ultimo.atualizadoEm) + (ultimo.atualizadoPor ? ' por ' + ultimo.atualizadoPor : '') : '',
    total, revisar, classificados: total - revisar,
    valor: formatos.reais(valor),
    pronto: total > 0 && revisar === 0,
    pct: total ? Math.round(((total - revisar) / total) * 100) : 0,
    lendo,
    busca: s.busca, soRevisar: s.soRevisar,
    setBusca: (v: string) => mudarTela(x => ({ ...x, busca: v })),
    alternarRevisar: () => mudarTela(x => ({ ...x, soRevisar: !x.soRevisar })),
    /** o filtro por banco (multisseleção): as contas dos lançamentos abertos, as marcadas e o marcar/desmarcar */
    bancos: bancos.map(b => ({ ...b, marcado: s.contas.has(b.valor) })),
    bancosMarcados: s.contas.size,
    alternarBanco: (conta: string) => mudarTela(x => { const n = new Set(x.contas); if (n.has(conta)) n.delete(conta); else n.add(conta); return { ...x, contas: n }; }),
    todosOsBancos: () => mudarTela(x => ({ ...x, contas: new Set() })),
    categorias,
    /** as contas de pagamento (o Caixa e os bancos), para a coluna Conta e o "Pagar com" da seleção */
    contas: opcoesDeConta,

    /** a coluna do mês (só com vários meses abertos) */
    varios,
    linhas,
    importacoes: s.importacoes.map(i => ({
      id: i.id, arquivo: (varios ? formatos.mesCurto(i.mes) + ' · ' : '') + i.arquivo, em: dataHora(i.em), erro: i.erro,
      resultado: i.erro || i.quantos + ' lançamento(s)' + (i.repetidos ? ' · ' + i.repetidos + ' já estavam' : ''),
      podeDesfazer: i.ids.length > 0, desfeita: !!i.desfeita,
    })),

    // o SIEG
    sieg: {
      /** o robô está ligado (com as credenciais do SIEG) */
      ligado: robo.ligado,
      motivo: robo.ligado ? '' : robo.motivo || 'O robô do SIEG está desligado.',
      baixando,
      /** o passo do robô (uma linha; com vários meses, de qual) e a porcentagem (null = ainda sem número) */
      andamento: !emAndamento ? '' : (varios ? formatos.mesCurto(emAndamento.mes) + (baixandoMeses.length > 1 ? ' (+' + (baixandoMeses.length - 1) + ')' : '') + ' · ' : '')
        + (rodando(emAndamento.pedido) ? emAndamento.pedido?.andamento || 'O robô pegou o pedido' : 'Pedido enviado ao robô'),
      pct: emAndamento && rodando(emAndamento.pedido) && typeof emAndamento.pedido?.pct === 'number' ? Math.max(2, Math.min(99, Math.round(emAndamento.pedido.pct))) : null,
      /** as notas de todos os meses abertos já baixadas e prontas para o LCDPR (a mais recente) */
      baixadasEm: servem.length === doSieg.length && servem.length ? dataHora(servem.map(x => x.notas?.em || '').sort().slice(-1)[0]) : '',
    },
    /** traz as notas do SIEG de cada mês aberto: do resumo já baixado pelo robô novo, ou pedindo ao robô (de novo = baixar outra vez) */
    async puxarDoSieg(deNovo = false) {
      if (!codigo || !r.carregada || !s.carregado || r.erro || s.erro || baixando) return;
      const pedir: string[] = [];
      for (const x of doSieg) {
        if (!deNovo && x.notas && lcdpr.resumoServeParaOLcdpr(x.notas)) doResumo(x.notas, x.mes);
        else pedir.push(x.mes);
      }
      if (!pedir.length) return;
      if (!robo.ligado) { aviso({ tom: 'erro', titulo: 'O robô do SIEG está desligado', texto: robo.motivo || 'Sem o robô não dá para baixar as notas. Importe os relatórios do SIEG.' }); return; }
      setEsperandoSieg(Object.fromEntries(pedir.map(mes => { const p = doSieg.find(x => x.mes === mes)?.pedido; return [mes, p ? p.id || p.em : '']; })));
      for (const mes of pedir) {
        try { await sieg.pedirXmls(codigo, mes); } catch (e) {
          setEsperandoSieg(x => { const n = { ...x }; delete n[mes]; return n; });
          aviso({ tom: 'erro', titulo: 'Não pediu ao robô (' + formatos.mesCurto(mes) + ')', texto: e instanceof Error ? e.message : String(e) });
        }
      }
    },

    /** a conta de cada fornecedor no Alterdata: quantos fornecedores têm conta certa e quantos lançamentos abertos estão fora dela */
    anosAnteriores: { fornecedores: aprendidos.fornecedores.length, corrigir: paraCorrigir },

    /** o que veio do backup do Alterdata não carregou */
    erroDoAlterdata: doAlterdata.erro,
    /** passa os lançamentos abertos para a conta dos anos anteriores (o feito ou escolhido à mão fica), com o Desfazer */
    usarContaDosAnosAnteriores() {
      const atuais = lerSessao().lancamentos;
      const novos = lcdpr.comContaDosAnosAnteriores(atuais, aprendidos, r.atual().categorias);
      const antes = atuais.filter((l, i) => l !== novos[i]);
      if (!antes.length) { toast('Tudo já está na conta do Alterdata.'); return; }
      const depois = novos.filter((l, i) => l !== atuais[i]);
      trocarLancamentos(depois, falhou);
      setDesfazer({ titulo: depois.length + ' lançamento(s) na conta do Alterdata', voltar: () => desfazerMudanca(antes, depois, falhou) });
    },

    /** lê os relatórios escolhidos (um de cada vez, dizendo em qual está) */
    async importar(arquivos: File[]) {
      if (!r.carregada || !s.carregado || r.erro || s.erro || lendo) return;
      let somados = 0, repetidos = 0;
      for (let k = 0; k < arquivos.length; k++) {
        const f = arquivos[k];
        setLendo('Lendo ' + (k + 1) + ' de ' + arquivos.length + ': ' + f.name + '…');
        await espera();
        try {
          const lido = lcdpr.lerRelatorio(lcdpr.linhasDoArquivo(await f.arrayBuffer()), r.atual(), (() => { let i = 1; return () => i++; })());
          if (lido.erro) {
            registrarErro(f.name, f.size, lido.erro);
            if (lido.tipo === 'desconhecido') aviso({ tom: 'erro', titulo: 'Arquivo "' + f.name + '" não reconhecido', texto: lido.erro === 'planilha vazia' ? 'A planilha está vazia.' : 'Não é o Relatório de Detalhamento de Produtos nem o de CT-e do SIEG.' });
            continue;
          }
          const j = juntar(f.name, f.size, lido.lancamentos, lerSessao().competencia);
          somados += j.entraram;
          repetidos += j.repetidos;
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          registrarErro(f.name, f.size, msg);
          aviso({ tom: 'erro', titulo: 'Erro ao ler "' + f.name + '"', texto: msg });
        }
      }
      setLendo('');
      if (somados) toast(somados + ' lançamento(s) importado(s)' + (repetidos ? '; ' + repetidos + ' já estavam no mês' : '') + '.');
      else if (repetidos) toast('Nada novo: os ' + repetidos + ' lançamento(s) já estavam no mês.');
    },

    /** tira os lançamentos que vieram de um arquivo */
    async desfazerImportacao(id: string) {
      const imp = lerSessao().importacoes.find(i => i.id === id);
      if (!imp || !imp.ids.length) return;
      const ok = await modal({
        icone: 'alert', titulo: 'Desfazer esta importação?', texto: 'Saem de ' + formatos.rot(imp.mes) + ' os ' + imp.ids.length + ' lançamento(s) que vieram de "' + imp.arquivo + '", com o que foi mudado neles.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Desfazer', valor: true, variante: 'btn-danger' }],
      });
      if (!ok) return;
      const fora = new Set(imp.ids);
      mudarMes(imp.mes, m => ({
        ...m, lancamentos: m.lancamentos.filter(l => !fora.has(l.id)),
        importacoes: m.importacoes.map(i => (i.id === id ? { ...i, ids: [], desfeita: new Date().toISOString() } : i)),
      }), falhou);
      mudarTela(x => ({ ...x, selecionados: new Set([...x.selecionados].filter(i => !fora.has(i))) }));
      toast('Importação desfeita.');
    },

    /** a planilha .xls; com lançamento sem classificar, pergunta antes (ele iria sem conta e com o aviso no histórico) */
    async baixar() {
      // com um mês aberto que não chegou, a planilha sairia sem ele
      if (!lerSessao().carregado) return;
      let todos: readonly lcdpr.Lancamento[] = lerSessao().lancamentos;
      if (!todos.length) return;
      // o mês que já está no Alterdata entraria em dobro (07/12/2026: janeiro a julho já estavam lançados)
      const jaLancados = lerSessao().meses.filter(m => lcdpr.doMesNoAlterdata(anos, m).length && todos.some(l => mesDoLancamento(l.id) === m));
      if (jaLancados.length) {
        // a folha e o feito à mão desses meses ainda precisam ir: dá para baixar sem as notas deles
        const semAsNotas = todos.filter(l => !jaLancados.includes(mesDoLancamento(l.id)) || l.origem === 'Manual');
        const ok = await modal<false | 'tudo' | 'semNotas'>({
          icone: 'alert', titulo: 'Esses meses já estão no Alterdata',
          texto: jaLancados.map(formatos.mesCurto).join(', ') + (jaLancados.length === 1 ? ' já tem lançamento' : ' já têm lançamentos') + ' lá. Importando esta planilha, as notas podem entrar em dobro.' + (semAsNotas.length ? ' Sem as notas deles, vão só a folha, as guias e o que foi feito à mão.' : ' Abra só os meses que faltam.'),
          botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Baixar tudo', valor: 'tudo', variante: 'btn-outline' }, ...(semAsNotas.length ? [{ rotulo: 'Baixar sem as notas', valor: 'semNotas' as const, variante: 'btn-primary' as const }] : [])],
        });
        if (!ok) return;
        if (ok === 'semNotas') todos = semAsNotas;
      }
      const pendentes = todos.filter(l => l.revisar);
      if (pendentes.length) {
        const soma = pendentes.reduce((t, l) => t + (Number(l.valor) || 0), 0);
        const ok = await modal({
          icone: 'alert', titulo: 'Baixar com lançamentos sem classificar?',
          texto: pendentes.length + ' lançamento(s), somando ' + formatos.reais(soma) + ', ainda não foram classificados. Eles vão para a planilha sem conta e com o aviso de classificar manualmente no histórico.',
          botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Baixar assim mesmo', valor: true, variante: 'btn-primary' }],
        });
        if (!ok) return;
      }
      baixarBytes(lcdpr.planilhaDoLcdpr(todos), lcdpr.NOME_DA_PLANILHA, 'application/vnd.ms-excel');
      // cada mês com lançamento fica como "planilha baixada" (até mudar algum lançamento)
      if (!pendentes.length) mudarCadaMes(m => (m.lancamentos.length ? { ...m, baixadaEm: new Date().toISOString(), baixadaPor: '' } : m), falhou);
    },

    /** a categoria de uma linha (e a regra sugerida) */
    escolherCategoria(id: number, categoria: string) {
      const l = lerSessao().lancamentos.find(x => x.id === id);
      if (!l) return;
      const novo = lcdpr.aplicarCategoria(l, categoria, r.config.categorias);
      trocarLancamentos([novo], falhou);
      if (categoria) void talvezVirarRegra(novo);
    },
    /** a conta de pagamento de uma linha */
    escolherConta: (id: number, conta: string) => pagarCom([id], conta),

    // a seleção
    selecionados: s.selecionados.size,
    todosVisiveisMarcados: visiveis.length > 0 && visiveis.every(l => s.selecionados.has(l.id)),
    alternar: (id: number) => mudarTela(x => { const n = new Set(x.selecionados); if (n.has(id)) n.delete(id); else n.add(id); return { ...x, selecionados: n }; }),
    marcarVisiveis: (marcar: boolean) => {
      const ids = lcdpr.lancamentosVisiveis(lerSessao().lancamentos, { busca: s.busca, soRevisar: s.soRevisar, contas: s.contas }).map(l => l.id);
      mudarTela(x => { const n = new Set(x.selecionados); for (const i of ids) { if (marcar) n.add(i); else n.delete(i); } return { ...x, selecionados: n }; });
    },
    marcarRevisar: () => {
      const ids = lcdpr.lancamentosVisiveis(lerSessao().lancamentos, { busca: s.busca, soRevisar: s.soRevisar, contas: s.contas }).filter(l => l.revisar).map(l => l.id);
      mudarTela(x => ({ ...x, selecionados: new Set([...x.selecionados, ...ids]) }));
    },
    limparSelecao: () => mudarTela(x => ({ ...x, selecionados: new Set() })),
    classificarSelecao: (categoria: string) => { classificar([...lerSessao().selecionados], categoria); },
    pagarSelecaoCom: (conta: string) => pagarCom([...lerSessao().selecionados], conta),

    // o Desfazer
    desfazer,
    voltarDesfeito: () => { desfazer?.voltar(); setDesfazer(null); },
    esquecerDesfazer: () => setDesfazer(null),

    // a nota (a DANFE) de um lançamento
    vendo,
    empresa: codigo,
    verNota: (id: number) => {
      const l = lerSessao().lancamentos.find(x => x.id === id);
      const mes = l ? mesDaNota(l) : mesDoLancamento(id);
      const n = l ? lcdpr.notaDoLancamento(l, notasDoMes(mes)) : null;
      if (n) setVendo({ nota: n, competencia: mes });
    },
    fecharNota: () => setVendo(null),

    // a janela de um lançamento
    aberto,
    abrir: (id: number) => setAberto(id),
    /** a janela do lançamento à mão */
    novoLancamento: () => { setRascunhoAberto(null); setAberto('novo'); },
    /** os rascunhos: a lista da tela (fornecedor, documento, data, valor e quando foi salvo) */
    rascunhos: rascunhosNoBanco.itens.map(x => ({
      id: x.id, fornecedor: x.rascunho.fornecedor.trim() || 'Sem fornecedor', documento: x.rascunho.documento, data: x.rascunho.data, valor: x.rascunho.valor, salvoEm: dataHora(x.atualizadoEm),
    })),
    rascunhoAberto,
    rascunhoInicial: rascunhoAberto ? rascunhosNoBanco.itens.find(x => x.id === rascunhoAberto)?.rascunho : undefined,
    abrirRascunho(id: string) { setRascunhoAberto(id); setAberto('novo'); },
    async descartarRascunho(id: string) {
      if (s.empresa == null) return;
      const ok = await modal({
        icone: 'alert', titulo: 'Descartar este rascunho?', texto: 'Ele some da lista. O que foi escrito nele não volta.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Descartar', valor: true, variante: 'btn-danger' }],
      });
      if (!ok) return;
      repoLcdpr.excluirRascunho(s.empresa, id).catch((e: Error) => falhou(e.message));
    },
    /** a janela de marcar o pagamento, com a câmera no código de barras */
    bipando, abrirBipar: () => setBipando(true), fecharBipar: () => setBipando(false),
    conferindoPapeis, abrirPapeis: () => setConferindoPapeis(true), fecharPapeis: () => setConferindoPapeis(false),
    pagos: lancs.filter(l => l.emissao).length,
    fechar: () => { setAberto(null); setRascunhoAberto(null); },
  };
}
