// O pedido aberto na Área do Cliente por setor (30/12/2026): a resposta com anexo, os passos do DP, a situação, a admissão no
// RH NET e o "Vista pelo DP". As gravações vão pela fonte (a de verdade ou a de teste). O que volta para o cliente: a resposta
// e a situação aparecem em Solicitações; o passo marcado e o pedido aberto por alguém do DP viram "Vista pelo DP"; concluir
// vira "Atendida"; o anexo vai para Documentos › Do escritório.
import { areaCliente as ac } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { SITUACOES_DO_CHAMADO, type ChamadoNaEquipe } from '../../../dados/areaCliente';
import { areaDoAnexo, estrelas, passosDaSolicitacao, textoDaResposta } from '../../../dados/solicitacoesDaArea';
import { mensagemDoErro } from '../base/comum';
import type { FonteDoSetor } from './fonte';
import { canceladoPeloCliente, linhaDoPedido, tipoDoPedido, type Setor } from './regras';

export function usePedidoAberto(fonte: FonteDoSetor, setor: Setor, doDp: boolean, agora: Date) {
  const { toast, modal } = useRetorno();
  const [id, setId] = useState<string | null>(null);
  const [resposta, setResposta] = useState('');
  const [anexo, setAnexo] = useState<File | null>(null);
  const [areaEscolhida, setAreaEscolhida] = useState<ac.AreaDoEscritorio | null>(null);
  const [enviando, setEnviando] = useState(false);
  /** o anexo que já subiu: se gravar a resposta falhar, a nova tentativa não manda o arquivo de novo */
  const anexoEnviado = useRef<{ de: File; pedido: string; area: ac.AreaDoEscritorio; nomeFinal: string; comoGuia: string; avisoDaGuia: string } | null>(null);
  const aberto: ChamadoNaEquipe | null = id ? fonte.chamados.find(c => c.id === id) ?? null : null;
  const tipo = aberto ? tipoDoPedido(aberto) : 'outro';
  // o anexo do pedido do RH vai para o DP; a guia recalculada, para o setor de quem recalcula; o resto, pelo tipo do pedido
  const area: ac.AreaDoEscritorio = areaEscolhida ?? (!aberto ? 'fiscal' : tipo === 'admissao' || tipo === 'ferias' || tipo === 'demissao' ? 'dp' : tipo === 'recalculo' ? setor : tipo === 'envio' ? (setor === 'contabil' ? 'contabil' : 'fiscal') : areaDoAnexo(aberto.tipo));
  const cancelado = !!aberto && aberto.situacao !== 'concluido' && canceladoPeloCliente(aberto);

  // (29/12/2026: "se foi atendida ou vista pelo dp") alguém do DP abriu o pedido: marca o primeiro passo, e o cliente passa a
  // ler "Vista pelo DP". Quem é de outro setor e só olha não conta; o pedido que o cliente cancelou também não
  const [recebido] = ac.passosDoTipo(aberto?.tipo ?? '');
  const marcarVista = doDp && !!recebido && aberto?.situacao === 'aberto' && !Object.keys(aberto.passos ?? {}).length && !cancelado ? aberto.id : '';
  useEffect(() => { if (marcarVista) fonte.marcarPasso(marcarVista, recebido, true).catch(() => { /* fica para a próxima vez que abrir */ }); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [marcarVista]);

  function limpar() { setResposta(''); setAnexo(null); setAreaEscolhida(null); anexoEnviado.current = null; fonte.limparEnvio(); }

  /** Responder ou pôr "em andamento" faz o cliente ler "Vista pelo DP": quem não é do DP confirma antes (nunca dizer vista sem o DP ter visto). */
  async function podeDeixarVista(c: ChamadoNaEquipe): Promise<boolean> {
    if (!ac.deixariaVistaSemODp(c, doDp)) return true;
    return !!(await modal<boolean>({ titulo: 'O cliente vai ler "Vista pelo DP"', corpo: 'Este pedido é do DP e ninguém de lá abriu ainda. Se você seguir, o cliente passa a ver o pedido como visto pelo DP.',
      botoes: [{ rotulo: 'Seguir assim mesmo', valor: true, variante: 'btn-outline' }, { rotulo: 'Deixar para o DP', valor: false, variante: 'btn-primary' }] }));
  }

  return {
    aberto,
    /** a linha do pedido como a lista mostra (de quem é, quando, o próximo passo, o que o cliente vê) */
    linha: aberto ? linhaDoPedido(aberto, setor, agora) : null,
    cancelado,
    abrir(pedido: string) { if (enviando) return; setId(pedido); limpar(); },
    fechar() { if (enviando) return; setId(null); limpar(); },
    situacoes: SITUACOES_DO_CHAMADO,
    rotuloDaSituacao: (s: ac.SituacaoDoChamado) => ac.ROTULO_DA_SITUACAO_DO_CHAMADO[s],
    passos: aberto ? passosDaSolicitacao(aberto) : [],
    folha: aberto ? fonte.folhaDe(aberto) : null,
    estrelas, rotuloDaNota: (n: number) => ac.ROTULO_DA_NOTA[n] ?? '',

    resposta, setResposta,
    anexo, area, areas: ac.AREAS_DO_ESCRITORIO,
    setArea: (a: ac.AreaDoEscritorio) => setAreaEscolhida(a),
    escolherAnexo(f: File | null) {
      fonte.limparEnvio();
      if (!f) { setAnexo(null); return; }
      const erro = ac.erroDoEnvioAoCliente({ nome: f.name, tamanho: f.size });
      if (erro) { toast(erro); return; }
      setAnexo(f);
    },
    tirarAnexo() { setAnexo(null); fonte.limparEnvio(); },
    andamento: fonte.andamentoDoEnvio,
    enviando,
    podeResponder: !enviando && (!!resposta.trim() || !!anexo),

    /** Responde; concluir = já fecha o pedido. Com anexo, primeiro sobe o arquivo e espera o robô gravar; só então grava a resposta com a linha do arquivo. */
    async responder(concluir = false) {
      const c = aberto;
      if (!c || enviando || (!resposta.trim() && !anexo)) return;
      if (!(await podeDeixarVista(c))) return;
      if (textoDaResposta(resposta, anexo ? anexo.name : null).length > ac.MAIOR_TEXTO_DO_CHAMADO) { toast('A resposta passa de ' + ac.MAIOR_TEXTO_DO_CHAMADO + ' caracteres.'); return; }
      const codigo = c.codigos[0];
      if (anexo && codigo == null) { toast('Este pedido não tem o código da empresa; não dá para anexar o arquivo.'); return; }
      setEnviando(true);
      try {
        let enviado = anexoEnviado.current;
        if (!anexo || codigo == null) enviado = null;
        else if (!enviado || enviado.de !== anexo || enviado.pedido !== c.id || enviado.area !== area) {
          const r = await fonte.enviarArquivo(anexo, { codigo, nome: c.empresa }, area);
          enviado = anexoEnviado.current = { de: anexo, pedido: c.id, area, nomeFinal: r.nomeFinal, comoGuia: r.comoGuia || '', avisoDaGuia: r.avisoDaGuia || '' };
        }
        await fonte.responder(c.id, textoDaResposta(resposta, enviado?.nomeFinal ?? null));
        // já chegou ao cliente: o texto e o anexo saem da caixa mesmo que concluir falhe, para não irem em dobro
        setResposta(''); setAnexo(null); setAreaEscolhida(null); anexoEnviado.current = null;
        const doArquivo = !enviado ? '' : enviado.comoGuia ? ' O arquivo é uma guia: o cliente vê em Minhas guias.' + (enviado.avisoDaGuia ? ' Confira: ela ' + enviado.avisoDaGuia + '.' : '') : ' O arquivo aparece para o cliente em até 30 min.';
        if (concluir) {
          try { await fonte.mudarSituacao(c.id, 'concluido'); }
          catch (e) { toast('A resposta foi enviada, mas não deu para concluir: ' + mensagemDoErro(e)); return; }
        }
        toast((concluir ? 'Respondido e concluído.' : 'Resposta enviada ao cliente.') + doArquivo);
        if (concluir) setId(null);
      }
      catch (e) { toast('Não deu para responder: ' + mensagemDoErro(e)); }
      finally { setEnviando(false); }
    },
    /** fecha o pedido sem escrever (o que o cliente cancelou, ou o que já foi resolvido por fora) */
    async concluir() {
      if (!aberto) return;
      try { await fonte.mudarSituacao(aberto.id, 'concluido'); toast('Pedido concluído.'); setId(null); limpar(); }
      catch (e) { toast('Não deu para concluir: ' + mensagemDoErro(e)); }
    },
    async marcarPasso(passo: string, marcar: boolean) {
      if (!aberto) return;
      try { await fonte.marcarPasso(aberto.id, passo, marcar); toast(marcar ? 'Passo marcado: ' + passo + '. O cliente vê este passo.' : 'Passo desmarcado.'); }
      catch (e) { toast('Não deu para marcar o passo: ' + mensagemDoErro(e)); }
    },
    async mudarSituacao(situacao: ac.SituacaoDoChamado) {
      const c = aberto;
      if (!c) return;
      if ((situacao === 'em andamento' || situacao === 'respondido') && !(await podeDeixarVista(c))) return;
      try { await fonte.mudarSituacao(c.id, situacao); toast('Pedido: ' + ac.ROTULO_DA_SITUACAO_DO_CHAMADO[situacao].toLowerCase() + '.'); }
      catch (e) { toast('Não deu para mudar a situação: ' + mensagemDoErro(e)); }
    },
    async liberarNaFolha() {
      if (!aberto) return;
      try { await fonte.liberarNaFolha(aberto); toast(fonte.teste ? 'No teste, a admissão fica como liberada.' : 'Pedido de liberação na fila do robô. Em instantes vai para a folha.'); }
      catch (e) { toast('Não deu para liberar: ' + mensagemDoErro(e)); }
    },
    async apagarNaFolha() {
      if (!aberto) return;
      const sim = await modal<boolean>({ titulo: 'Excluir a admissão no RH NET?', corpo: 'A admissão sai do RH NET de vez (não dá para desfazer). O pedido continua aqui no nads.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir no RH NET', valor: true, variante: 'btn-danger' }] });
      if (!sim) return;
      try { await fonte.apagarNaFolha(aberto); toast(fonte.teste ? 'No teste, a admissão fica como apagada.' : 'Pedido para excluir na fila do robô.'); }
      catch (e) { toast('Não deu para excluir: ' + mensagemDoErro(e)); }
    },
  };
}
