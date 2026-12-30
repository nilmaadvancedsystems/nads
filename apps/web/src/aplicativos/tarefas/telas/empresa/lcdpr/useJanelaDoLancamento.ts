// ViewModel da janela de um lançamento do LCDPR. Desde 11/11/2026 ("preciso que no importador tenha a opção de lancar na
// mão algum tipo de lançamento, e para abrir uma tela flutuante com o lançamento a ser feito com as opçoes de conta e tudo
// que tem, puxado via balancete igualmente o alterdata é") é a "Lançamentos (Cadastramento)" do LCDPR do Alterdata: data,
// valor, lançamento automático (a categoria), conta devedora e credora com a lupa (a pesquisa no plano de contas da
// empresa, o que veio do Alterdata/balancete no Cadastro; sem ele, o plano do LCDPR), histórico padrão com a lupa,
// documento, imóvel com a lupa, os tipos e o CPF/CNPJ. Serve para o lançamento novo (id 'novo') e para corrigir o que veio
// do SIEG ou de um relatório. A conta credora escolhida fica lembrada para o fornecedor. O selo da origem ("Nota fiscal",
// "CT-e") abre a nota por cima da janela, sem perder o que foi digitado (22/11/2026: "abrir a nota fiscal ali mesmo");
// sem o XML, diz o porquê.
import { formatos, lcdpr, type tarefas } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState, useEffect, useRef } from 'react';
import { useCadastro, useLcdpr, useSieg } from '../../../dados/repo';
import { useRegrasDoLcdpr } from './useRegrasDoLcdpr';
import { lembrarContasDe, lerSessao, mesDoLancamento, mudarMes, tirarLancamentos, trocarLancamentos, useSessaoDoLcdpr } from './useSessaoDoLcdpr';

/** A nota aberta por cima da janela: a nota, a empresa e o mês (para o robô buscar o XML). */
export interface NotaAberta { nota: tarefas.sieg.NotaDoSieg; codigo: number | null; competencia: string }

/** Os campos com a lupa. */
export type CampoDaPesquisa = 'contaDeved' | 'contaCred' | 'codHist' | 'imovel';

const TITULO_DA_PESQUISA: Record<CampoDaPesquisa, string> = {
  contaDeved: 'Conta devedora', contaCred: 'Conta credora', codHist: 'Histórico padrão', imovel: 'Imóvel',
};
const ORIGEM: Record<lcdpr.OrigemDoDocumento, string> = { NF: 'Nota fiscal', CTe: 'CT-e', Manual: 'Lançamento à mão' };
/** quantas linhas a pesquisa mostra de uma vez (o resto aparece digitando) */
const NA_PESQUISA = 300;

const opcoes = (lista: readonly lcdpr.CodigoDescricao[]) => lista.map(t => ({ valor: t.codigo, rotulo: t.codigo + ' - ' + t.descricao }));

/** inicial: o que já vem preenchido no novo (o papel lido no "Conferir papéis": o valor, o número, o CNPJ e o dia) */
/** o id de um rascunho novo (o que a janela grava até virar lançamento) */
const novoIdDoRascunho = () => Date.now() + '-' + Math.random().toString(36).slice(2);

/** rascunhoDe: o id do rascunho que está sendo continuado (sem ele, um rascunho novo). */
export function useJanelaDoLancamento(id: number | 'novo', fechar: () => void, inicial?: Partial<lcdpr.RascunhoDoLancamento>, rascunhoDe?: string) {
  const r = useRegrasDoLcdpr();
  const s = useSessaoDoLcdpr();
  const { modal, toast, aviso } = useRetorno();
  const falhou = (msg: string) => aviso({ tom: 'erro', titulo: 'Não salvou o mês do LCDPR', texto: msg });
  const naoLembrou = (e: Error) => aviso({ tom: 'erro', titulo: 'A conta do fornecedor não ficou lembrada', texto: e.message });
  const existente = id === 'novo' ? null : s.lancamentos.find(x => x.id === id) || null;
  const [rascunho, setRascunho] = useState<lcdpr.RascunhoDoLancamento>(() => (existente ? lcdpr.rascunhoDoLancamento(existente) : { ...lcdpr.rascunhoNovo(r.config), ...inicial }));
  const [pesquisa, setPesquisa] = useState<{ campo: CampoDaPesquisa; termo: string } | null>(null);
  const [tentou, setTentou] = useState(false);
  /** a nota aberta por cima da janela (a DANFE) */
  const [vendoNota, setVendoNota] = useState(false);

  // a nota do lançamento: do resumo do SIEG do mês dele (a mesma escuta da lista; não lê o banco de novo)
  const sieg = useSieg();
  // (a paga em outro mês continua no resumo do mês em que foi emitida)
  const mesDaNota = existente ? lcdpr.mesDaNotaDoLancamento(existente, mesDoLancamento(existente.id)) : '';
  const notasDoMes = existente && s.empresa != null ? sieg.notas(String(s.empresa), mesDaNota) : null;
  const paraVer: lcdpr.NotaParaVer | null = existente
    ? (notasDoMes && !notasDoMes.carregadas ? { nota: null, motivo: 'Carregando as notas do mês…' } : lcdpr.notaParaVer(existente, notasDoMes?.dados, mesDaNota))
    : null;
  const notaAberta: NotaAberta | null = vendoNota && paraVer?.nota ? { nota: paraVer.nota, codigo: s.empresa ?? null, competencia: mesDaNota } : null;

  // o plano de contas da empresa (o Cadastro: o do Alterdata, ou o balancete que a Conferência guardou)
  const cad = useCadastro(s.nome, s.empresa);
  const planoDaEmpresa = cad.plano?.contas ?? [];
  // o que o produtor já usa no Alterdata (a planilha do movimento importada na Configuração)
  const repoLcdpr = useLcdpr();
  const aprendidos = s.empresa != null ? repoLcdpr.cadastros(s.empresa).cadastros : lcdpr.cadastrosVazios();
  const contas = lcdpr.contasDaPesquisa(r.config, planoDaEmpresa, aprendidos.contas);
  const historicos = lcdpr.historicosDaPesquisa(r.config, aprendidos.historicos);
  const imoveis = lcdpr.imoveisDaPesquisa(r.config);
  const listaDe = (c: CampoDaPesquisa) => (c === 'codHist' ? historicos : c === 'imovel' ? imoveis : contas);
  // o novo vai para o mês da data (um dos abertos); o que já existe fica no mês dele
  const problemas = lcdpr.problemasDoRascunho(rascunho, existente ? [mesDoLancamento(existente.id)] : s.meses);

  const mudar = (campo: keyof lcdpr.RascunhoDoLancamento, v: string) => setRascunho(x => lcdpr.mudarNoRascunho(x, campo, v, r.config, historicos));

  // o lançamento novo começado à mão fica salvo como rascunho a cada mudança (11/12/2026: "quero que fique salvo quando eu
  // começar um lançamento"): no banco da empresa, fora do mês (não entra em total nem na planilha) até gravar de verdade.
  // Vazio (tudo como começou), não grava; e, se a janela fecha antes do intervalo, o que faltou vai junto.
  const [idDoRascunho] = useState(() => (id === 'novo' ? rascunhoDe || novoIdDoRascunho() : ''));
  const emBranco = useRef(JSON.stringify(lcdpr.rascunhoNovo(r.config)));
  const pendente = useRef<lcdpr.RascunhoDoLancamento | null>(null);
  const relogioDoRascunho = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jaSalvou = useRef(false);
  const empresaDoRascunho = s.empresa;
  const gravarRascunho = (x: lcdpr.RascunhoDoLancamento) => {
    if (empresaDoRascunho == null) return;
    const branco = JSON.stringify(x) === emBranco.current;
    if (branco && !jaSalvou.current) return;
    jaSalvou.current = true;
    const p = branco ? repoLcdpr.excluirRascunho(empresaDoRascunho, idDoRascunho) : repoLcdpr.salvarRascunho(empresaDoRascunho, idDoRascunho, x);
    p.catch((e: Error) => falhou('Não salvou o rascunho: ' + e.message));
  };
  useEffect(() => {
    if (id !== 'novo') return;
    pendente.current = rascunho;
    if (relogioDoRascunho.current) clearTimeout(relogioDoRascunho.current);
    relogioDoRascunho.current = setTimeout(() => {
      relogioDoRascunho.current = null;
      const x = pendente.current;
      pendente.current = null;
      if (x) gravarRascunho(x);
    }, 1000);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a cada mudança do rascunho; o resto é lido na hora
  }, [rascunho]);
  useEffect(() => () => {
    // a janela fechou: o que ainda não foi para o banco vai agora
    if (relogioDoRascunho.current) clearTimeout(relogioDoRascunho.current);
    relogioDoRascunho.current = null;
    const x = pendente.current;
    pendente.current = null;
    if (id === 'novo' && x) gravarRascunho(x);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao fechar
  }, []);
  /** o rascunho virou lançamento: para de gravar e tira do banco */
  const cancelarRascunho = () => {
    if (relogioDoRascunho.current) clearTimeout(relogioDoRascunho.current);
    relogioDoRascunho.current = null;
    pendente.current = null;
    if (empresaDoRascunho != null) repoLcdpr.excluirRascunho(empresaDoRascunho, idDoRascunho).catch((e: Error) => falhou('Não tirou o rascunho: ' + e.message));
  };

  return {
    novo: id === 'novo',
    /** o lançamento sumiu do mês (desfeito por outra pessoa) */
    sumiu: id !== 'novo' && !existente,
    origem: existente ? ORIGEM[existente.origem] : ORIGEM.Manual,
    revisar: !!existente?.revisar,
    ncm: existente?.ncm || '',
    podeExcluir: existente?.origem === 'Manual',
    /** o selo da origem abre a nota (o lançamento que veio de nota ou CT-e; o feito à mão não tem) */
    temNota: !!existente && existente.origem !== 'Manual',
    /** por que a nota não abre (sem o XML), para dizer na janela; vazio quando abre */
    semNota: paraVer && !paraVer.nota ? paraVer.motivo : '',
    /** a nota aberta por cima (com a empresa e o mês, para o robô buscar o XML) */
    notaAberta,
    /** clicou no selo e a nota não abre: o porquê, na faixa da janela */
    avisoSemNota: vendoNota && paraVer && !paraVer.nota ? paraVer.motivo : '',
    /** abre a nota por cima (sem o XML, a faixa com o porquê) */
    verNota: () => setVendoNota(true),
    fecharNota: () => setVendoNota(false),
    rascunho,
    mudar,
    /** o plano das lupas de conta: o da empresa (do Alterdata) ou o do LCDPR */
    origemDasContas: planoDaEmpresa.length ? 'Plano de contas da empresa (Alterdata)' : 'Plano de contas do LCDPR (a empresa ainda não tem o plano do Alterdata no Cadastro)',
    nomes: {
      contaDeved: lcdpr.nomeNaPesquisa(contas, rascunho.contaDeved),
      contaCred: lcdpr.nomeNaPesquisa(contas, rascunho.contaCred),
      codHist: lcdpr.nomeNaPesquisa(historicos, rascunho.codHist),
      imovel: lcdpr.nomeNaPesquisa(imoveis, rascunho.imovel),
    },
    automaticos: r.config.categorias.map(c => c.nome),
    /** o "Pago com" (como o Payment account do QuickBooks e a Conta bancária do Aegro): o Caixa e os bancos, com o logo */
    pagamentos: lcdpr.contasDePagamento(r.config).map(c => ({ codigo: c.codigo, nome: c.nome, marca: lcdpr.marcaDaConta(c.nome), atual: c.codigo === rascunho.contaCred })),
    pagarCom: (codigo: string) => mudar('contaCred', codigo),
    /** a conta credora que não é das de pagamento (escolhida pela lupa) */
    pagamentoFora: !!rascunho.contaCred && !lcdpr.contasDePagamento(r.config).some(c => c.codigo === rascunho.contaCred),
    /** o resumo ao lado: como o lançamento vai para a planilha do LCDPR */
    resumo: {
      valor: formatos.reais(lcdpr.valorDigitado(rascunho.valor)),
      data: lcdpr.dataDaCelula(rascunho.data) ? rascunho.data : '',
      debito: rascunho.contaDeved ? rascunho.contaDeved + ' · ' + (lcdpr.nomeNaPesquisa(contas, rascunho.contaDeved) || 'conta fora da lista') : '',
      credito: rascunho.contaCred ? rascunho.contaCred + ' · ' + (lcdpr.nomeNaPesquisa(contas, rascunho.contaCred) || 'conta fora da lista') : '',
      historico: rascunho.historico.trim(),
      imovel: rascunho.imovel ? rascunho.imovel + ' · ' + (lcdpr.nomeNaPesquisa(imoveis, rascunho.imovel) || '?') : '',
      tipos: [r.config.tipoDoc.find(t => t.codigo === rascunho.tipoDoc)?.descricao, r.config.tipoLanc.find(t => t.codigo === rascunho.tipoLanc)?.descricao].filter(Boolean).join(' · '),
      fornecedor: [rascunho.fornecedor.trim(), lcdpr.cpfCnpjFormatado(rascunho.cnpj)].filter(Boolean).join(' · '),
    },
    /** o que ainda falta (sempre, para o resumo; o aviso vermelho só depois de tentar gravar) */
    faltam: problemas,
    escolherAutomatico: (nome: string) => setRascunho(x => lcdpr.aplicarAutomatico(x, nome, r.config)),
    tiposDoc: opcoes(r.config.tipoDoc),
    tiposLanc: opcoes(r.config.tipoLanc),

    // a lupa
    pesquisa: pesquisa && (() => {
      const achados = lcdpr.pesquisar(listaDe(pesquisa.campo), pesquisa.termo);
      return {
        titulo: 'Pesquisa de ' + TITULO_DA_PESQUISA[pesquisa.campo],
        /** os títulos das colunas (o histórico mostra a conta em que costuma cair) */
        cabeca: pesquisa.campo === 'codHist' ? ['Código', 'Conta usual', 'Histórico', ''] : pesquisa.campo === 'imovel' ? ['Código', '', 'Imóvel', ''] : ['Código', 'Classificação', 'Descrição', 'Tipo'],
        termo: pesquisa.termo,
        total: achados.length,
        itens: achados.slice(0, NA_PESQUISA).map(i => ({
          ...i, atual: i.codigo === rascunho[pesquisa.campo],
          tipo: pesquisa.campo === 'contaDeved' || pesquisa.campo === 'contaCred' ? (i.sintetica ? 'Sintética' : 'Analítica') : '',
        })),
      };
    })(),
    abrirPesquisa: (campo: CampoDaPesquisa) => setPesquisa({ campo, termo: '' }),
    setTermo: (termo: string) => setPesquisa(p => (p ? { ...p, termo } : p)),
    fecharPesquisa: () => setPesquisa(null),
    escolher(codigo: string) {
      if (!pesquisa) return;
      if (pesquisa.campo === 'codHist') setRascunho(x => lcdpr.aplicarHistoricoPadrao(x, codigo, historicos));
      else mudar(pesquisa.campo, codigo);
      setPesquisa(null);
    },

    /** o que falta (só depois de tentar gravar) */
    problemas: tentou ? problemas : [],
    salvar() {
      if (problemas.length) { setTentou(true); return; }
      const atual = existente && lerSessao().lancamentos.find(x => x.id === existente.id);
      if (existente && !atual) { fechar(); return; }
      if (atual) {
        const novo = lcdpr.lancamentoDoRascunho(rascunho, r.config, atual);
        trocarLancamentos([novo], falhou);
        if (novo.contaCred !== atual.contaCred) lembrarContasDe([novo], r.atual().config.contaCredoraPadrao).catch(naoLembrou);
      } else {
        const criado: { l?: lcdpr.Lancamento } = {};
        const mes = lcdpr.dataDaCelula(rascunho.data).slice(0, 7);
        mudarMes(mes, m => {
          const l = lcdpr.lancamentoDoRascunho(rascunho, r.config, { id: lcdpr.proximoIdDoMes(m.lancamentos, mes) });
          criado.l = l;
          return { ...m, lancamentos: [...m.lancamentos, l] };
        }, falhou);
        // o mês não chegou do banco (o aviso já saiu): a janela e o rascunho ficam, com o que foi digitado
        if (!criado.l) return;
        cancelarRascunho();
        lembrarContasDe([criado.l], r.atual().config.contaCredoraPadrao).catch(naoLembrou);
        toast('Lançamento incluído no mês.');
      }
      fechar();
    },
    /** tira do mês o lançamento feito à mão */
    async excluir() {
      if (!existente || existente.origem !== 'Manual') return;
      const ok = await modal({
        icone: 'alert', titulo: 'Excluir este lançamento?', texto: 'Ele sai do mês e da planilha.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }],
      });
      if (!ok) return;
      tirarLancamentos([existente.id], falhou);
      toast('Lançamento excluído.');
      fechar();
    },
  };
}
