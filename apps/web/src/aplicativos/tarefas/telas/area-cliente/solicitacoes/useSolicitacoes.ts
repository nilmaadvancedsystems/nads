// ViewModel da seção Solicitações da Área do Cliente refeita (26/11/2026: "quero que esse modulo seja completamente refeito
// para suportar e gerenciar de maneira mais simples e coerente a area do cliente como está hoje, preciso que seja o mais
// bonito e de facil entendimento possivel"). O que a tela antiga (useChamadosDoCliente) fazia — filtro, busca, situação,
// passos do DP, nota do mês, responder e responder e concluir — e o anexo na resposta ("tem que ter a opcao de subir um
// arquivo por aqui" / "nao tem como eu enviar um arquivo via area do cliente por aqui"): o arquivo vai pelo Drive para
// Documentos › Do escritório e a resposta ganha a linha do arquivo. Sem chat: o cliente conversa pelo WhatsApp.
import { areaCliente as ac, sci } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { SITUACOES_DO_CHAMADO, type ChamadoNaEquipe } from '../../../dados/areaCliente';
import { useAreaCliente, useRhNet } from '../../../dados/repo';
import {
  FILTROS_DA_SITUACAO, FILTROS_DO_TIPO, areaDoAnexo, contagemPorSituacao, estrelas, filtrarSolicitacoes, filtroInicial,
  passosDaSolicitacao, rotuloDoTipo, textoDaResposta, type FiltroDaSituacao, type FiltroDoTipo,
} from '../../../dados/solicitacoesDaArea';
import { chegadaDaSolicitacao, filaDaSolicitacao } from '../../../dados/hojeDaArea';
import { mensagemDoErro } from '../base/comum';
import { useNovidade } from '../../../../../comum/novidades';
import { useOperador } from '../../../casca/operador';
import { useEnviarAoCliente } from '../base/useEnviarAoCliente';
import { useEmpresasDaPessoa } from '../base/useEmpresasDaPessoa';

export function useSolicitacoes() {
  const repo = useAreaCliente();
  const { toast, modal } = useRetorno();
  // (26/11/2026: "eu tenho que ter como aprovar pelo nads") a admissão no RH NET: a situação e o Liberar para a folha
  const rh = useRhNet();
  const [liberando, setLiberando] = useState('');
  const envio = useEnviarAoCliente();
  // só as empresas da pessoa (26/11/2026: "a pessoa vai ver apenas as empresas dela")
  const daPessoa = useEmpresasDaPessoa();
  const doBanco = repo.chamados();
  const todos = useMemo(() => ({ ...doBanco, carregada: doBanco.carregada && daPessoa.carregada, lista: doBanco.lista.filter(c => daPessoa.podeAlguma(c.codigos)) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doBanco, daPessoa.carregada, daPessoa.filtra, daPessoa.empresas]);

  // o filtro começa em "Abertas" se houver alguma (senão "Todas"); enquanto a pessoa não escolhe, segue a lista
  const [escolhido, setEscolhido] = useState<FiltroDaSituacao | null>(null);
  const [tipo, setTipo] = useState<FiltroDoTipo>('todos');
  const [busca, setBusca] = useState('');
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const [resposta, setResposta] = useState('');
  const [anexo, setAnexo] = useState<File | null>(null);
  const [areaEscolhida, setAreaEscolhida] = useState<ac.AreaDoEscritorio | null>(null);
  const [enviando, setEnviando] = useState(false);

  const filtro = escolhido ?? filtroInicial(todos.lista);
  const linhas = useMemo(() => filtrarSolicitacoes(todos.lista, { situacao: filtro, tipo, busca }), [todos.lista, filtro, tipo, busca]);
  const conta = useMemo(() => contagemPorSituacao(todos.lista, { tipo, busca }), [todos.lista, tipo, busca]);
  const aberto: ChamadoNaEquipe | null = abertoId ? todos.lista.find(c => c.id === abertoId) ?? null : null;
  // (29/12/2026: "apenas faca de como as informacoes chegam para o usuario da contabilidade") o pedido em campos, o recálculo
  // guia a guia e o ponto em que o cliente vê o pedido: só no dev
  const legivel = useNovidade('chegada-da-area-do-cliente');
  // a guia recalculada é do Fiscal (o pedido chega como "documento", que cairia no Societário)
  const area = areaEscolhida ?? (aberto ? (legivel && (ac.ehRecalculo(aberto) || ac.ehEnvioDeDocumentos(aberto)) ? 'fiscal' : areaDoAnexo(aberto.tipo)) : 'societario');

  // o Hoje leva para ?abrir=<id do chamado> (26/11/2026): abre o painel uma vez, tira o parâmetro do endereço e, se a
  // solicitação não cabe no filtro atual, passa para "Todas"
  const [params, setParams] = useSearchParams();
  const pedidoParaAbrir = params.get('abrir');
  useEffect(() => {
    if (!pedidoParaAbrir || !todos.carregada) return;
    const c = todos.lista.find(x => x.id === pedidoParaAbrir);
    if (c) {
      if (!filtrarSolicitacoes([c], { situacao: filtro, tipo, busca }).length) { setEscolhido('todas'); setTipo('todos'); setBusca(''); }
      setAbertoId(c.id); setResposta(''); setAnexo(null); setAreaEscolhida(null);
    }
    setParams(p => { const n = new URLSearchParams(p); n.delete('abrir'); return n; }, { replace: true });
  }, [pedidoParaAbrir, todos.carregada, todos.lista, filtro, tipo, busca, setParams]);

  // (29/12/2026: "se foi atendida ou vista pelo dp") alguém do DP abriu o pedido: marca o primeiro passo, e o cliente vê "Vista
  // pelo DP" em RH › Solicitações. Quem é de outro setor e só olha não conta
  const comVisto = useNovidade('visto-pelo-dp');
  const doDp = useOperador().operador?.departamento === 'dp';
  const [recebido] = ac.passosDoTipo(aberto?.tipo ?? '');
  const marcarVista = comVisto && doDp && !!recebido && aberto?.situacao === 'aberto' && !Object.keys(aberto.passos ?? {}).length ? aberto.id : '';
  useEffect(() => { if (marcarVista) repo.marcarPasso(marcarVista, recebido, true).catch(() => { /* fica para a próxima vez que abrir */ }); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [marcarVista]);

  function limparResposta() { setResposta(''); setAnexo(null); setAreaEscolhida(null); envio.limpar(); }

  /**
   * Responder ou pôr "em andamento" tira o pedido do RH de "Enviada" na tela do cliente, que passa a ler "Vista pelo DP". Quem
   * não é do DP confirma antes (29/12/2026: "se foi atendida ou vista pelo dp"; nunca dizer vista sem o DP ter visto).
   */
  async function podeDeixarVista(c: ChamadoNaEquipe): Promise<boolean> {
    if (!legivel || !ac.deixariaVistaSemODp(c, doDp)) return true;
    return !!(await modal<boolean>({ titulo: 'O cliente vai ler "Vista pelo DP"', corpo: 'Este pedido é do DP e ninguém de lá abriu ainda. Se você seguir, o cliente passa a ver o pedido como visto pelo DP.',
      botoes: [{ rotulo: 'Seguir assim mesmo', valor: true, variante: 'btn-outline' }, { rotulo: 'Deixar para o DP', valor: false, variante: 'btn-primary' }] }));
  }

  return {
    exemplos: repo.exemplos,
    carregando: !todos.carregada,
    erro: todos.erro,
    total: todos.lista.length,
    linhas,
    /** a linha da lista e o alto da janela como se lê: o recálculo diz quantas guias; o pedido do RH, de quem é e quando */
    chegada: (c: ChamadoNaEquipe) => (legivel ? chegadaDaSolicitacao(c, filaDaSolicitacao(c) ?? 'cliente') : null),
    legivel,
    /** o ponto em que o cliente vê o pedido do RH agora ('' nos outros tipos e fora do dev) */
    noCliente(c: ChamadoNaEquipe) { const e = legivel ? ac.etapaNoCliente(c) : null; return e == null ? '' : ac.ETAPAS_NO_CLIENTE[e]; },
    filtro, setFiltro: (f: FiltroDaSituacao) => setEscolhido(f),
    filtros: FILTROS_DA_SITUACAO.map(f => ({ valor: f.valor, rotulo: f.rotulo, conta: conta[f.valor] })),
    tipo, setTipo, tipos: FILTROS_DO_TIPO,
    busca, setBusca,
    /** filtros que escondem linhas (para o vazio dizer "nada neste filtro" e oferecer limpar) */
    temFiltro: filtro !== 'todas' || tipo !== 'todos' || !!busca.trim(),
    limparFiltros() { setEscolhido('todas'); setTipo('todos'); setBusca(''); },
    // a nota do mês pelas avaliações dos clientes (plano do Acessórias, 18/11/2026, ficha avaliacao-do-atendimento; frase do dono: "Seguir")
    notaDoMes: ac.mediaDasAvaliacoes(todos.lista.flatMap(c => (c.avaliacao ? [c.avaliacao] : [])), new Date().toISOString().slice(0, 7)),
    rotuloDaNota: (n: number) => ac.ROTULO_DA_NOTA[n] ?? '',
    estrelas,
    rotuloDoTipo,
    rotuloDaSituacao: (s: ac.SituacaoDoChamado) => ac.ROTULO_DA_SITUACAO_DO_CHAMADO[s],
    situacoes: SITUACOES_DO_CHAMADO,

    aberto,
    abrir(id: string) { if (enviando) return; setAbertoId(id); limparResposta(); },
    fechar() { if (enviando) return; setAbertoId(null); limparResposta(); },

    resposta, setResposta,
    anexo, area, areas: ac.AREAS_DO_ESCRITORIO,
    setArea: (a: ac.AreaDoEscritorio) => setAreaEscolhida(a),
    /** o arquivo escolhido no "Anexar arquivo" (confere o tamanho e a extensão já aqui) */
    escolherAnexo(f: File | null) {
      envio.limpar();
      if (!f) { setAnexo(null); return; }
      const erro = ac.erroDoEnvioAoCliente({ nome: f.name, tamanho: f.size });
      if (erro) { toast(erro); return; }
      setAnexo(f);
    },
    tirarAnexo() { setAnexo(null); envio.limpar(); },
    andamento: envio.andamento,
    enviando,
    podeResponder: !enviando && (!!resposta.trim() || !!anexo),

    /**
     * Responde; concluir = já fecha a solicitação (11/11/2026: sem chat, a resposta costuma encerrar o pedido). Com anexo,
     * primeiro sobe o arquivo e espera o robô gravar no Drive; só então grava a resposta com a linha do arquivo.
     */
    async responder(concluir = false) {
      const c = aberto;
      if (!c || enviando || (!resposta.trim() && !anexo)) return;
      if (!(await podeDeixarVista(c))) return;
      const previa = textoDaResposta(resposta, anexo ? anexo.name : null);
      if (previa.length > ac.MAIOR_TEXTO_DO_CHAMADO) { toast('A resposta passa de ' + ac.MAIOR_TEXTO_DO_CHAMADO + ' caracteres.'); return; }
      const codigo = c.codigos[0];
      if (anexo && codigo == null) { toast('Esta solicitação não tem o código da empresa; não dá para anexar o arquivo.'); return; }
      setEnviando(true);
      try {
        const enviado = anexo && codigo != null ? await envio.enviar(anexo, { codigo, nome: c.empresa }, area) : null;
        await repo.responder(c.id, textoDaResposta(resposta, enviado?.nomeFinal ?? null));
        // já chegou ao cliente: o texto e o anexo saem da caixa mesmo que concluir falhe, para não irem em dobro
        setResposta(''); setAnexo(null); setAreaEscolhida(null);
        const doArquivo = !enviado ? '' : enviado.comoGuia ? ' O arquivo é uma guia: o cliente vê em Minhas guias.' + (enviado.avisoDaGuia ? ' Confira: ela ' + enviado.avisoDaGuia + '.' : '') : ' O arquivo aparece para o cliente em até 30 min.';
        if (concluir) {
          try { await repo.mudarSituacao(c.id, 'concluido'); }
          catch (e) { toast('A resposta foi enviada, mas não deu para concluir: ' + mensagemDoErro(e)); return; }
        }
        toast((concluir ? 'Respondida e concluída.' : 'Resposta enviada ao cliente.') + doArquivo);
      }
      catch (e) { toast('Não deu para responder: ' + mensagemDoErro(e)); }
      finally { setEnviando(false); }
    },

    /** a admissão no sistema de folha (RH NET) desta solicitação, como a tela mostra; null quando não foi para lá */
    folhaDe(c: ChamadoNaEquipe) {
      const r = c.rhnet;
      if (!r || !r.situacao) return null;
      const pedido = r.id ? rh.pedidos().lista.find(p => p.acao === 'liberarAdmissao' && (p.status === 'pendente' || p.status === 'processando') && p.codigo === c.codigos[0]) : undefined;
      // as mesmas etapas do RH NET (26/11/2026: "pesquisa como faz no rh net e faz baseado nisso")
      const s = sci.integracao.situacaoDaAdmissaoNaEquipe(r.situacao);
      const texto = r.situacao === 'nao-enviado' || r.situacao === 'erro' ? 'Não foi para o RH NET: ' + (r.erro || 'faltou algum dado') + '. Cadastre direto lá.' : s.texto;
      const apagando = r.id ? rh.pedidos().lista.some(p => p.acao === 'excluirAdmissao' && (p.status === 'pendente' || p.status === 'processando') && p.codigo === c.codigos[0]) : false;
      return { rotulo: s.rotulo, texto, tom: s.tom, podeLiberar: !!r.id && s.podeLiberar, liberando: liberando === c.id || !!pedido,
        podeApagar: !!r.id && sci.integracao.podeApagarNoRhNet(r.situacao), apagando,
        // o RH NET só libera com o cadastro completo: o que faltou na última tentativa
        pendencias: s.podeLiberar && r.erroLiberacao ? r.erroLiberacao.replace(/^o RH NET não liberou: /, '') : '' };
    },
    /** (27/11/2026: "Pode pôr") apaga a admissão no RH NET, depois de confirmar */
    async apagarNoRhNet(c: ChamadoNaEquipe) {
      if (!c.rhnet?.id || !c.codigos[0]) return;
      const sim = await modal<boolean>({ titulo: 'Excluir a admissão no RH NET?', corpo: 'A admissão sai do RH NET de vez (não dá para desfazer). A solicitação continua aqui no nads.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir no RH NET', valor: true, variante: 'btn-danger' }] });
      if (!sim) return;
      try { await rh.pedirExclusao(c.codigos[0], c.rhnet.id, c.id); toast('Pedido para excluir na fila do robô.'); }
      catch (e) { toast('Não deu para excluir: ' + mensagemDoErro(e)); }
    },
    async liberarNaFolha(c: ChamadoNaEquipe) {
      if (!c.rhnet?.id || !c.codigos[0]) return;
      setLiberando(c.id);
      try { await rh.pedirLiberacao(c.codigos[0], [c.rhnet.id], 'liberado', c.id); toast('Pedido de liberação na fila do robô. Em instantes vai para a folha.'); }
      catch (e) { toast('Não deu para liberar: ' + mensagemDoErro(e)); }
      finally { setLiberando(''); }
    },

    /** os passos do pedido do DP (23/11/2026, ficha processos-visiveis): o cliente vê só o último marcado */
    passosDe: passosDaSolicitacao,
    async marcarPasso(id: string, passo: string, marcar: boolean) {
      try { await repo.marcarPasso(id, passo, marcar); toast(marcar ? 'Passo marcado: ' + passo + '. O cliente vê este passo.' : 'Passo desmarcado.'); }
      catch (e) { toast('Não deu para marcar o passo: ' + mensagemDoErro(e)); }
    },
    async mudarSituacao(id: string, situacao: ac.SituacaoDoChamado) {
      const c = todos.lista.find(x => x.id === id);
      if (c && (situacao === 'em andamento' || situacao === 'respondido') && !(await podeDeixarVista(c))) return;
      try { await repo.mudarSituacao(id, situacao); toast('Solicitação: ' + ac.ROTULO_DA_SITUACAO_DO_CHAMADO[situacao].toLowerCase() + '.'); }
      catch (e) { toast('Não deu para mudar a situação: ' + mensagemDoErro(e)); }
    },
  };
}
