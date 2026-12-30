// ViewModel das Solicitações da Área do Cliente (a caixa de entrada de 28/12/2026): a lista com os filtros e a prévia, a
// conversa escolhida (escrever, anexar, avaliar) e a nova (o assunto e, depois, o formulário). No celular, uma de cada vez.
// Sem chat (11/11/2026): para conversar, o WhatsApp do escritório já com o assunto; o cliente não responde por aqui, só
// manda os arquivos que o escritório pediu (vão pela caixa de envios e a solicitação ganha "Enviei os arquivos: …").
// Vindo da Visão geral: a solicitação pedida já abre, ou a nova já com o assunto e o título ("Pedir guia nova").
import { areaCliente as ac } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { documentoDoAnexo } from '../dados/anexoDaConversa';
import { guardarNota, notasDadas } from '../dados/avaliadas';
import { dobrarNoEnvelope } from '../partes/movimentosDaTela';
import { baixarArquivo } from '../dados/baixar';
import { repoAreaCliente } from '../dados/repo';
import { DOCUMENTOS_PARA_PEDIR, empresaDaMensagem, erroDoPedidoDeDocumento, linkDoWhatsapp, mensagemParaSona, partesDaSolicitacao, passoDaSolicitacao, textoDoChamado, textoDoPedidoDeDocumento, textoDosAnexos, whatsappDaSolicitacao, WHATSAPP_DO_ESCRITORIO } from '../dados/regras';
import type { DaCasca, PedidoDaTela } from './useAreaCliente';
import { comMime } from './useEnviar';
import { caberNoEnvio, precisaDiminuir } from '../partes/fotoDoEnvio';
import { useDp, type DadosDoPedido, type Pedido } from './useDp';

export const PRIORIDADES = ['Normal', 'Alta', 'Urgente'];
/** os pedidos do DP: a tela própria de cada um (a mesma do RH) */
const DO_DP = new Set<string>(['admissao', 'ferias', 'demissao']);
export const ehDoDp = (t: string): t is Pedido => DO_DP.has(t);
export type FiltroDasSolicitacoes = 'abertas' | 'respondidas' | 'concluidas' | 'todas';

const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const dia = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
/** na lista: a hora do que mudou hoje; o resto, o dia */
const naLista = (iso: string) => (new Date(iso).toDateString() === new Date().toDateString() ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : dia(iso));
/** o separador da conversa: "Hoje", "Ontem", "19 de dezembro" (com o ano, se for outro) */
const nomeDoDia = (iso: string) => {
  const d = new Date(iso), hoje = new Date(), ontem = new Date();
  ontem.setDate(hoje.getDate() - 1);
  if (d.toDateString() === hoje.toDateString()) return 'Hoje';
  if (d.toDateString() === ontem.toDateString()) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...(d.getFullYear() === hoje.getFullYear() ? {} : { year: 'numeric' }) });
};
/** as falas seguidas da mesma pessoa até este intervalo ficam juntas, com o nome e a hora uma vez só */
const INTERVALO_DO_GRUPO = 30 * 60 * 1000;
interface FalaDaConversa { chave: string; deVoce: boolean; autor: string; em: string; texto: string; anexo: { nome: string; baixar: () => void; baixando: boolean } | null }
function porDia(falas: readonly FalaDaConversa[]) {
  const dias: { chave: string; dia: string; grupos: { chave: string; deVoce: boolean; autor: string; hora: string; falas: FalaDaConversa[] }[] }[] = [];
  let antes: FalaDaConversa | null = null;
  for (const f of falas) {
    const mesmoDia = !!antes && new Date(antes.em).toDateString() === new Date(f.em).toDateString();
    if (!mesmoDia) dias.push({ chave: f.chave, dia: nomeDoDia(f.em), grupos: [] });
    const { grupos } = dias[dias.length - 1]!;
    if (mesmoDia && antes && antes.deVoce === f.deVoce && antes.autor === f.autor && Date.parse(f.em) - Date.parse(antes.em) <= INTERVALO_DO_GRUPO) grupos[grupos.length - 1]!.falas.push(f);
    else grupos.push({ chave: f.chave, deVoce: f.deVoce, autor: f.autor, hora: new Date(f.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), falas: [f] });
    antes = f;
  }
  return dias;
}
const DO_FILTRO: Record<FiltroDasSolicitacoes, (s: ac.SituacaoDoChamado) => boolean> = {
  abertas: s => s === 'aberto' || s === 'em andamento', respondidas: s => s === 'respondido', concluidas: s => s === 'concluido', todas: () => true,
};

export function useChamados(casca: DaCasca) {
  const { token, area, marcarLida, irPara } = casca;
  const { toast, modal } = useRetorno();
  // os pedidos do DP (23/11/2026: "cada solicitacao tenha uma tela diferente"): o mesmo formulário e o mesmo envio do RH
  const dp = useDp(casca);
  // o pedido que veio com a aba (só na abertura dela)
  const { state, key: navegacao } = useLocation();
  const [pedido] = useState(() => (state ?? {}) as PedidoDaTela);

  // o arquivo anexado numa resposta do escritório: o documento "Do escritório" com o mesmo nome (o robô põe na hora do envio)
  const [baixandoAnexo, setBaixandoAnexo] = useState('');
  // em Todas: "A pagar" não mostra a guia já paga nem a que venceu em mês passado (resposta antiga)
  const verGuias = () => irPara('inicio', { todas: true });
  async function baixarAnexo(c: ac.ChamadoDoCliente, nome: string, em: string) {
    const achado = documentoDoAnexo(area.documentos, c, nome, em);
    // a guia não entra em Documentos, só em Minhas guias (30/12/2026): o aviso leva até lá em vez de mandar esperar
    if (!achado) {
      if (await modal<boolean>({ titulo: 'O arquivo não está em Documentos', texto: 'Se for uma guia, ela está em Minhas guias. Se não for, ainda pode estar chegando: tente de novo em alguns minutos.',
        botoes: [{ rotulo: 'Fechar', valor: false, variante: 'btn-outline' }, { rotulo: 'Ver as guias', valor: true, variante: 'btn-primary' }] })) verGuias();
      return;
    }
    const { doc } = achado;
    if (achado.conferir) {
      const qual = await modal<'guias' | 'este' | ''>({ titulo: 'Este arquivo pode ser outro', texto: 'Em Documentos há um arquivo com este nome' + (Number.isNaN(Date.parse(doc.enviadoEm)) ? '' : ', de ' + new Date(doc.enviadoEm).toLocaleDateString('pt-BR')) + '. A guia que o escritório mandou nesta resposta deve estar em Minhas guias.',
        botoes: [{ rotulo: 'Cancelar', valor: '', variante: 'btn-outline' }, { rotulo: 'Baixar este', valor: 'este', variante: 'btn-outline' }, { rotulo: 'Ver as guias', valor: 'guias', variante: 'btn-primary' }] });
      if (qual === 'guias') verGuias();
      if (qual !== 'este') return;
    }
    setBaixandoAnexo(nome);
    try {
      const r = await repoAreaCliente.baixarDocumento(token, doc.id);
      if (!r) toast('Não achamos este arquivo agora. Fale com o escritório.');
      else baixarArquivo(r.nome, r.arquivo);
    } finally { setBaixandoAnexo(''); }
  }
  const [filtro, setFiltro] = useState<FiltroDasSolicitacoes>('todas');
  const [modo, setModo] = useState<'ver' | 'nova'>(pedido.novoChamado ? 'nova' : 'ver');
  const [escolhida, setEscolhida] = useState(pedido.chamado ?? '');
  // no celular: o painel por cima da lista (veio da Visão geral = já abre o painel)
  const [painelNoCelular, setPainelNoCelular] = useState(!!(pedido.chamado || pedido.novoChamado));
  const [tipo, setTipo] = useState<ac.TipoDeChamado | ''>(pedido.novoChamado?.tipo ?? '');
  const [prioridade, setPrioridade] = useState('Normal');
  const [titulo, setTitulo] = useState(pedido.novoChamado?.tipo === 'documento' ? '' : pedido.novoChamado?.titulo ?? '');
  const [texto, setTexto] = useState(pedido.novoChamado?.tipo === 'documento' ? pedido.novoChamado.titulo : '');
  // o pedido de documento: qual, para quando e os detalhes (a guia nova da Visão geral já vem escolhida)
  const [documento, setDocumento] = useState(pedido.novoChamado?.tipo === 'documento' && pedido.novoChamado.titulo ? pedido.novoChamado.documento ?? 'Guia nova (segunda via)' : '');
  const [prazo, setPrazo] = useState('');
  // os dados do pedido do DP (o formulário avisa a cada mudança)
  const [dadosDp, setDadosDp] = useState<DadosDoPedido | null>(() => {
    const t = pedido.novoChamado?.tipo;
    return t === 'admissao' ? dp.novaAdmissao() : t === 'ferias' ? dp.novasFerias() : t === 'demissao' ? dp.novaDemissao() : null;
  });
  const [anexo, setAnexo] = useState<File | null>(null);
  /** o anexo que já chegou ao escritório: se abrir o pedido falhar, a nova tentativa não manda o arquivo de novo */
  const anexoEnviado = useRef<{ de: File; nome: string } | null>(null);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [anexando, setAnexando] = useState('');
  // (26/11/2026: "libera o cliente para digitar o que quer") a resposta escrita do cliente dentro da solicitação
  // o rascunho é de cada solicitação: escrever numa não apaga o da outra (28/12/2026)
  const [escritos, setEscritos] = useState<Record<string, string>>({});
  const [escrevendo, setEscrevendo] = useState('');
  const [erroDoAnexo, setErroDoAnexo] = useState<{ id: string; texto: string }>({ id: '', texto: '' });
  // a avaliação da concluída (plano do Acessórias, 18/11/2026, ficha avaliacao-do-atendimento; frase do dono: "Seguir")
  const [notas, setNotas] = useState<Record<string, number>>(() => notasDadas(token));
  const [nota, setNota] = useState(0);
  const [comentario, setComentario] = useState('');
  const [avaliando, setAvaliando] = useState(false);
  const [reavaliar, setReavaliar] = useState(false);
  // já nesta tela (o sino, a busca geral): abre a solicitação pedida sem recriar a tela, o rascunho da nova continua
  useEffect(() => {
    // o aviso da certidão, com esta tela já aberta: o pedido entra preenchido
    const novo = (state as PedidoDaTela | null)?.novoChamado;
    if (novo?.tipo === 'documento' && novo.documento) { setTipo('documento'); setDadosDp(null); setDocumento(novo.documento); setTexto(novo.titulo); setErro(''); setModo('nova'); setPainelNoCelular(true); return; }
    const chamado = (state as PedidoDaTela | null)?.chamado;
    if (!chamado) return;
    setEscolhida(chamado); setModo('ver'); setPainelNoCelular(true);
    setNota(0); setComentario(''); setReavaliar(false);
  }, [navegacao]); // eslint-disable-line react-hooks/exhaustive-deps

  // as respondidas primeiro (esperam o cliente ler); depois as abertas; as concluídas por último
  const peso = (s: ac.SituacaoDoChamado) => (s === 'respondido' ? 0 : s === 'concluido' ? 2 : 1);
  const todas = [...area.chamados].sort((a, b) => peso(a.situacao) - peso(b.situacao));
  const contagem = { abertas: 0, respondidas: 0, concluidas: 0, todas: todas.length };
  for (const c of todas) for (const f of ['abertas', 'respondidas', 'concluidas'] as const) if (DO_FILTRO[f](c.situacao)) contagem[f]++;
  // os atendimentos do WhatsApp (28/12/2026) na mesma lista, depois dos pedidos da mesma situação: só para acompanhar
  const variasEmpresas = (area.resumo?.empresas?.length ?? 0) > 1;
  const doWhatsapp = area.atendimentosDoWhatsapp.map(a => {
    const aberto = ac.atendimentoAberto(a.situacao);
    return {
      id: 'wa-' + a.protocolo, situacao: (a.situacao === 'recebido' ? 'aberto' : aberto ? 'em andamento' : 'concluido') as ac.SituacaoDoChamado,
      titulo: ac.assuntoDoAtendimento(a.setor), rotulo: ac.ROTULO_DO_ATENDIMENTO[a.situacao], atualizada: naLista(a.atualizadoEm),
      previa: [a.quem ? 'com ' + a.quem : ac.setorDoAtendimento(a.setor), variasEmpresas ? a.empresa : ''].filter(Boolean).join(' · '),
      dados: [
        ['Protocolo', a.protocolo], ['Setor', ac.setorDoAtendimento(a.setor)], ['Quem atende', a.quem || (aberto ? 'Esperando alguém da equipe' : '')],
        ['Empresa', variasEmpresas ? a.empresa : ''], ['Aberto em', quando(a.abertoEm)], ['Encerrado em', a.encerradoEm ? quando(a.encerradoEm) : ''],
      ].filter(([, v]) => v),
      whatsapp: linkDoWhatsapp(WHATSAPP_DO_ESCRITORIO) + '?text=' + encodeURIComponent(mensagemParaSona('do atendimento ' + a.protocolo, a.empresa || empresaDaMensagem(area.resumo?.empresas))),
    };
  });
  for (const a of doWhatsapp) { contagem.todas++; contagem[a.situacao === 'concluido' ? 'concluidas' : 'abertas']++; }
  const visiveis = todas.filter(c => DO_FILTRO[filtro](c.situacao));
  const noWhatsapp = doWhatsapp.filter(a => DO_FILTRO[filtro](a.situacao));
  // a escolhida: a pedida, ou a primeira da lista
  const atualId = modo === 'ver' ? (todas.some(c => c.id === escolhida) || doWhatsapp.some(a => a.id === escolhida) ? escolhida : visiveis[0]?.id ?? noWhatsapp[0]?.id ?? '') : '';

  const vista = (c: ac.ChamadoDoCliente) => {
    const partes = partesDaSolicitacao(c);
    const { rotulo } = passoDaSolicitacao(c.situacao);
    const ultima = c.mensagens[c.mensagens.length - 1];
    const resposta = partes.respostas[partes.respostas.length - 1];
    return {
      id: c.id, titulo: c.titulo, situacao: c.situacao, rotulo,
      assunto: ac.TIPOS_DE_CHAMADO.find(x => x.valor === c.tipo)?.rotulo ?? 'Outro assunto',
      atualizada: ultima ? naLista(ultima.em) : '',
      previa: resposta ? resposta.texto : partes.pedido,
      previaDoEscritorio: !!resposta,
      // quem respondeu por último, na prévia da lista: o primeiro nome (ou "Escritório")
      quemRespondeu: resposta ? resposta.autor || 'Escritório' : '',
      // a conversa em ordem, como num chat (23/11/2026: "e para ficar tipo um chat"): depois do pedido, cada mensagem no seu
      // lugar (o arquivo que o cliente mandou depois da resposta fica depois dela); por dia e por quem falou (28/12/2026)
      // (26/11/2026: "o cliente nao tem acesso ao drive, e para aparecer no chat dele para baixar") a resposta do escritório
      // com arquivo: a linha do anexo some do texto e vira o arquivo com o Baixar (o documento do escritório com o mesmo nome)
      nMensagens: c.mensagens.length,
      conversa: porDia(c.mensagens.map((m, i) => {
        const a = m.de === 'cliente' ? { texto: m.texto, nome: null } : ac.anexoDaMensagem(m.texto);
        return {
          chave: i + '-' + m.em, deVoce: m.de === 'cliente', autor: m.de === 'cliente' ? 'Você' : m.autor || 'Escritório', em: m.em, texto: a.texto,
          anexo: a.nome ? { nome: a.nome, baixar: () => void baixarAnexo(c, a.nome!, m.em), baixando: baixandoAnexo === a.nome } : null,
        };
      })),
      escolhida: c.id === atualId,
      // o passo atual do pedido do DP (23/11/2026, ficha processos-visiveis)
      passo: c.passo ?? null,
      whatsapp: whatsappDaSolicitacao(WHATSAPP_DO_ESCRITORIO, c.titulo, empresaDaMensagem(area.resumo?.empresas)),
      aceitaArquivo: c.situacao !== 'concluido',
      // só a concluída pede a nota; a já avaliada neste aparelho mostra o obrigado
      avaliar: c.situacao === 'concluido',
      notaDada: notas[c.id] ?? 0,
      anexando: anexando === c.id,
      escrito: escritos[c.id] ?? '', escrevendo: escrevendo === c.id,
      erroDoAnexo: erroDoAnexo.id === c.id ? erroDoAnexo.texto : '',
    };
  };
  const atual = todas.find(c => c.id === atualId);

  const limpar = () => { setTipo(''); setTitulo(''); setTexto(''); setDocumento(''); setPrazo(''); setDadosDp(null); setPrioridade('Normal'); setAnexo(null); anexoEnviado.current = null; };
  /** o formulário novo do assunto: o pedido do DP começa com o padrão dele (o mesmo do RH) */
  const escolherTipo = (v: ac.TipoDeChamado | '') => {
    setTipo(v); setErro('');
    setDadosDp(v === 'admissao' ? dp.novaAdmissao() : v === 'ferias' ? dp.novasFerias() : v === 'demissao' ? dp.novaDemissao() : null);
  };

  /** a recém-enviada ainda está no envelope: só entra na lista quando ele pousa nela */
  const [aCaminho, setACaminho] = useState('');
  async function criar() {
    if (!tipo) return;
    // o pedido do DP: o mesmo envio do RH (confere, manda e avisa)
    if (ehDoDp(tipo)) {
      if (!dadosDp) return;
      setEnviando(true);
      try {
        let novo = '';
        const problema = await dp.pedir(tipo, dadosDp, false, id => { novo = id; });
        setErro(problema);
        if (!problema) { setACaminho(novo); const voar = await dobrarNoEnvelope(); setACaminho(''); limpar(); setFiltro('todas'); setEscolhida(novo); setModo('ver'); void voar(); }
      } finally { setEnviando(false); }
      return;
    }
    const doDocumento = tipo === 'documento';
    const problema = (doDocumento ? erroDoPedidoDeDocumento(documento, texto) : !titulo.trim() ? (tipo === 'duvida' ? 'Diga sobre o que é a dúvida.' : 'Dê um assunto à solicitação.') : ac.erroDoNovoChamado(tipo, texto))
      // a foto grande diminui na hora de enviar: o tamanho dela é conferido lá
      || (anexo && !precisaDiminuir(anexo) ? ac.erroDoEnvio({ nome: anexo.name, tamanho: anexo.size }) : '');
    setErro(problema);
    if (problema) return;
    setEnviando(true);
    try {
      const pronto = anexo && anexoEnviado.current?.de !== anexo ? await caberNoEnvio(anexo) : null;
      if (anexo && pronto) {
        const grande = ac.erroDoEnvio({ nome: pronto.name, tamanho: pronto.size });
        if (grande) { setErro(grande); return; }
        await repoAreaCliente.enviar(token, 'outro', [comMime(pronto)]);
        anexoEnviado.current = { de: anexo, nome: pronto.name };
      }
      // o nome que chegou ao escritório (a foto diminuída vira .jpg)
      const nomeDoAnexo = anexo ? anexoEnviado.current?.nome ?? anexo.name : '';
      const corpo = doDocumento ? textoDoPedidoDeDocumento(documento, prazo, texto, prioridade, nomeDoAnexo) : textoDoChamado(titulo, texto, prioridade, nomeDoAnexo);
      const id = await repoAreaCliente.abrirChamado(token, { tipo, texto: corpo });
      if (id) {
        // já chegou ao escritório; o formulário se dobra num envelope e vira a linha dela (29/12/2026)
        setACaminho(id);
        const voar = await dobrarNoEnvelope();
        setACaminho('');
        limpar();
        setFiltro('todas'); setEscolhida(id); setModo('ver');
        void voar();
        toast('Solicitação enviada. A resposta do escritório aparece aqui.');
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não deu para enviar a solicitação. Tente de novo.');
    } finally { setEnviando(false); }
  }

  /** a nota (e o comentário opcional) da concluída: vai para o escritório, não vira conversa */
  async function avaliar(id: string) {
    if (!nota || avaliando) return;
    setAvaliando(true);
    try {
      await repoAreaCliente.avaliarChamado(token, id, nota, comentario);
      guardarNota(token, id, nota);
      setNotas(n => ({ ...n, [id]: nota }));
      setNota(0); setComentario(''); setReavaliar(false);
      toast('Obrigado pela avaliação.');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não deu para enviar a avaliação. Tente de novo.');
    } finally { setAvaliando(false); }
  }

  /** o que o cliente escreveu na solicitação vai como uma resposta dele (a mesma fila dos anexos) */
  async function escrever(id: string) {
    const texto = (escritos[id] ?? '').trim();
    if (!texto) return;
    setEscrevendo(id);
    try {
      await repoAreaCliente.responderChamado(token, id, texto);
      setEscritos(e => ({ ...e, [id]: '' }));
      toast('Mensagem enviada ao escritório.');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não deu para enviar. Tente de novo.');
    } finally { setEscrevendo(''); }
  }

  /** os arquivos da solicitação: confere todos, manda pela caixa de envios e avisa na própria solicitação */
  async function anexar(id: string, escolhidos: File[]) {
    const c = area.chamados.find(x => x.id === id);
    if (!c || !escolhidos.length) return;
    const arquivos: File[] = [];
    for (const a of escolhidos) arquivos.push(await caberNoEnvio(a));
    const problema = arquivos.map(a => ac.erroDoEnvio({ nome: a.name, tamanho: a.size })).find(Boolean) || '';
    setErroDoAnexo({ id, texto: problema });
    if (problema) return;
    setAnexando(id);
    try {
      await repoAreaCliente.enviar(token, 'outro', arquivos.map(comMime));
      // o arquivo já chegou: se só o aviso na conversa falhar (a solicitação ainda não voltou do robô), não pede para mandar de novo
      await repoAreaCliente.responderChamado(token, id, textoDosAnexos(arquivos.map(a => a.name))).catch(() => undefined);
      toast(arquivos.length === 1 ? 'Arquivo enviado ao escritório.' : arquivos.length + ' arquivos enviados ao escritório.');
    } catch (e) {
      setErroDoAnexo({ id, texto: e instanceof Error ? e.message : 'Não deu para enviar. Tente de novo.' });
    } finally { setAnexando(''); }
  }

  return {
    mudarEscrito: (id: string, texto: string) => setEscritos(e => ({ ...e, [id]: texto })),
    escrever: (id: string) => void escrever(id),
    filtros: (['todas', 'abertas', 'respondidas', 'concluidas'] as const).map(f => ({
      id: f, rotulo: { todas: 'Todas', abertas: 'Abertas', respondidas: 'Respondidas', concluidas: 'Concluídas' }[f], n: contagem[f], ativo: filtro === f,
    })),
    escolherFiltro: setFiltro,
    lista: [...visiveis.filter(c => c.id !== aCaminho).map(c => ({ ...vista(c), noWhatsapp: false })), ...noWhatsapp.map(a => ({ ...a, noWhatsapp: true, previaDoEscritorio: false, quemRespondeu: '', escolhida: a.id === atualId }))]
      .sort((a, b) => peso(a.situacao) - peso(b.situacao)),
    total: contagem.todas,
    /** o atendimento do WhatsApp aberto no painel: só de leitura */
    atendimento: doWhatsapp.find(a => a.id === atualId) ?? null,
    modo, atual: atual ? vista(atual) : null, painelNoCelular,
    abrir: (id: string) => {
      setEscolhida(id); setModo('ver'); setPainelNoCelular(true);
      setNota(0); setComentario(''); setReavaliar(false);
      // abriu a resposta do escritório: o aviso sai do sino e não volta (ficha aviso-de-resposta, 17/11/2026)
      const c = area.chamados.find(x => x.id === id);
      if (c?.situacao === 'respondido') marcarLida?.('c-' + c.id + '-' + c.mensagens.length);
    },
    /** com o assunto, já no formulário dele; o mesmo assunto de novo não apaga o que foi preenchido */
    nova: (t?: ac.TipoDeChamado) => { if (t && t !== tipo) escolherTipo(t); setModo('nova'); setErro(''); setPainelNoCelular(true); },
    voltar: () => setPainelNoCelular(false),
    // a nova: primeiro o assunto (a lista), depois o formulário
    tipos: ac.TIPOS_DE_CHAMADO, tipo, rotuloDoTipo: ac.TIPOS_DE_CHAMADO.find(t => t.valor === tipo)?.rotulo ?? '',
    escolherTipo,
    // o formulário de cada assunto (23/11/2026: "cada solicitacao tenha uma tela diferente")
    doDp: tipo !== '' && ehDoDp(tipo), dadosDp, mudarDadosDp: setDadosDp, nomes: dp.nomes, cargos: dp.cargos, equipe: dp.equipeDasFerias, hoje: dp.hoje,
    documentos: DOCUMENTOS_PARA_PEDIR, documento, mudarDocumento: setDocumento, prazo, mudarPrazo: setPrazo,
    prioridades: PRIORIDADES, prioridade, mudarPrioridade: setPrioridade,
    titulo, mudarTitulo: setTitulo, texto, mudarTexto: setTexto, anexo, mudarAnexo: setAnexo,
    aceitar: ac.ACEITAR_NO_CAMPO, limite: ac.LIMITE_DO_ENVIO,
    criar: () => { void criar(); }, erro, enviando,
    cancelarNova: () => { setModo('ver'); limpar(); setErro(''); setPainelNoCelular(false); },
    anexar: (id: string, fs: File[]) => { void anexar(id, fs); },
    // a avaliação (plano do Acessórias, 18/11/2026, ficha avaliacao-do-atendimento; frase do dono: "Seguir")
    nota, escolherNota: setNota, comentario, mudarComentario: setComentario, avaliando, reavaliar,
    mudarNota: () => setReavaliar(true), maiorComentario: ac.MAIOR_COMENTARIO_DA_AVALIACAO, rotuloDaNota: (n: number) => ac.ROTULO_DA_NOTA[n] ?? '',
    avaliar: (id: string) => { void avaliar(id); },
  };
}
