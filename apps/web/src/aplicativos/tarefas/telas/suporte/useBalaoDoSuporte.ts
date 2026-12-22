// ViewModel do balão do suporte (Vitor, 20/10/2026): no canto de baixo, à direita, em toda tela da Tarefas. A conversa é
// guiada por cápsulas (o problema, o banco, o mês), já sabendo a empresa, o período e a tela (contextoDoSuporte), e termina
// nas instruções, diretas. "Não resolveu" (ou "Outro"): o arquivo e uma frase vão para os Feedbacks, aba Bugs, e o robô do
// PC do escritório investiga e escreve o report para o admin. As regras da conversa ficam no core (suporte). Enviado, vira um
// ticket: fica no chat, com a barra de andamento, até ser resolvido (09/11/2026), vindo do banco, em qualquer navegador.
// A conversa (16/11/2026): o admin perguntou num pedido (ou num feedback comum, que então entra aqui), a janela grande abre
// sozinha uma vez por pergunta nova (este navegador lembra quantas mensagens já mostrou); fechada, fica no ticket do balão.
import { usePopupSozinho } from '../../../../comum/modoDesenvolvedor';
import { suporte as s } from '@nads/core';
import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { VERSAO_SISTEMA } from '../../../../versao';
import { useFeedback } from '../../dados/repo';
import { useOndeEsta } from './contextoDoSuporte';
import { useOperador } from '../../casca/operador';
import { botoesDaPagina } from './botoesDaPagina';

/** Uma fala da conversa: a pergunta ou as instruções do suporte, e a cápsula que a pessoa escolheu. */
export interface FalaDoSuporte { passo: s.PassoDoSuporte; escolhida: string }


// o chat é temporário (Vitor, 21/10/2026: "sistema de chat temporário, que depois de 1 dia é excluído"): a conversa fica
// só neste navegador e some 1 dia depois de começar (o bug enviado continua nos Feedbacks)
const CHAVE = 'nads-suporte-chat';
const DURA_MS = 24 * 3600 * 1000;
/** A conversa guardada: as respostas, a empresa dela (trocou de empresa, recomeça) e os botões da página, fixos na conversa. */
interface ChatGuardado { comecou: number; escolhas: string[]; resolvido: boolean; enviado?: boolean; empresa?: string; botoes?: string[] }
function lerChat(): ChatGuardado | null {
  try {
    const g = JSON.parse(localStorage.getItem(CHAVE) || 'null') as ChatGuardado | null;
    // (enviado: a conversa de antes dos tickets; agora o pedido enviado vem do banco)
    if (!g || !Array.isArray(g.escolhas) || g.enviado || Date.now() - g.comecou > DURA_MS) { localStorage.removeItem(CHAVE); return null; }
    return g;
  } catch { return null; }
}

// as conversas já mostradas na janela grande, neste navegador: id → quantas mensagens tinha quando abriu
const CHAVE_VISTAS = 'nads-conversas-vistas';
function lerVistas(): Record<string, number> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CHAVE_VISTAS) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, n]) => [k, Number(n) || 0])) : {};
  } catch { return {}; }
}

/** A conversa aberta na janela grande: o pedido, o que a pessoa mandou e o resumo da conversa. */
export interface ConversaAberta {
  id: string; pedido: string; texto: string; quando: string; status: s.SituacaoDoTicket;
  conversa: s.ResumoDaConversa | null;
  /** a última é do suporte (falta responder) */
  esperando: boolean;
}

/** junta os anexos novos aos que já estão (o mesmo nome e tamanho não entra duas vezes) */
const juntarAnexos = (a: File[], novos: File[]) => [...a, ...novos.filter(f => !a.some(x => x.name === f.name && x.size === f.size))];

/** as imagens da área de transferência como anexos: o nome leva a hora (Vitor, 10/11/2026: "colar o print") */
function comoPrints(imagens: Blob[]): File[] {
  const hora = new Date().toTimeString().slice(0, 8).replace(/:/g, '-');
  return imagens.map((b, i) => new File([b], 'print ' + hora + (i ? ' (' + (i + 1) + ')' : '') + (b.type === 'image/jpeg' ? '.jpg' : '.png'), { type: b.type }));
}

export function useBalaoDoSuporte() {
  const repo = useFeedback();
  const { pathname } = useLocation();
  const onde = useOndeEsta();
  // o nome de quem está usando, para o suporte falar com a pessoa (Vitor, 21/10/2026: "coloca o nome do usuário")
  const nomeDaPessoa = (useOperador().operador?.nome || '').trim().split(/\s+/)[0] || '';
  // as cápsulas marcadas na pergunta de várias respostas (21/10/2026: "algumas respostas precisam ser múltiplas ou todas")
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [aberto, setAberto] = useState(false);
  const [guardado] = useState(lerChat);
  const [comecou, setComecou] = useState(() => guardado?.comecou ?? 0);
  const [escolhas, setEscolhas] = useState<string[]>(() => guardado?.escolhas ?? []);
  const [resolvido, setResolvido] = useState(() => guardado?.resolvido ?? false);
  // vários arquivos (Vitor, 26/10/2026: "só tá dando para anexar somente 1")
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [frase, setFrase] = useState('');
  const [enviando, setEnviando] = useState(false);
  // abrir outro ticket com os que já estão no chat (sem ticket nenhum, a conversa guiada já começa)
  const [abrindoOutro, setAbrindoOutro] = useState(false);
  // o relógio das 18:00 (o ticket resolvido sai do chat com ele aberto)
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => { const r = setInterval(() => setAgora(new Date()), 60 * 1000); return () => clearInterval(r); }, []);
  // a empresa da conversa: trocou de empresa, o chat recomeça (Vitor, 21/10/2026)
  const [empresaDoChat, setEmpresaDoChat] = useState(() => guardado?.empresa ?? '');
  // os botões de importação da página: lidos ao abrir o balão e fixos na conversa (21/10/2026: lidos a cada resposta, a
  // lista que chegava depois embaralhava o histórico); vazia, tenta de novo na próxima resposta
  const [botoes, setBotoes] = useState<string[]>(() => guardado?.botoes ?? []);
  const lerBotoes = (forcar = false) => { if (botoes.length && !forcar) return; try { setBotoes(botoesDaPagina()); } catch { /* sem a página: fica sem */ } };
  // guarda a conversa (com a hora em que começou); vazia, apaga
  useEffect(() => {
    try {
      if (!escolhas.length && !resolvido) localStorage.removeItem(CHAVE);
      else localStorage.setItem(CHAVE, JSON.stringify({ comecou: comecou || Date.now(), escolhas, resolvido, empresa: empresaDoChat, botoes } satisfies ChatGuardado));
    } catch { /* sem localStorage: fica só na tela */ }
  }, [comecou, escolhas, resolvido, empresaDoChat, botoes]);
  const [erro, setErro] = useState('');
  // o "Funcionou" / "Ainda com problema": qual ticket está indo e o erro dele (aparece nele mesmo)
  const [respondendo, setRespondendo] = useState('');
  const [erroDoTeste, setErroDoTeste] = useState<{ id: string; texto: string } | null>(null);

  const rotuloDaTela = onde ? onde.aba || onde.etapa : '';
  const empresaAgora = onde?.empresa || '';
  // trocou de empresa no meio da conversa: recomeça (a conversa era de outra empresa)
  useEffect(() => {
    if (!empresaAgora || empresaAgora === empresaDoChat) return;
    if (empresaDoChat) recomecar();
    setEmpresaDoChat(empresaAgora);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaAgora]);
  const ctx: s.ContextoDoSuporte = {
    tela: s.telaPeloRotulo(rotuloDaTela), rotuloDaTela: rotuloDaTela || 'Tarefas',
    empresa: onde?.empresa || '', codigo: onde?.codigo ?? null, meses: onde?.meses || [], bancos: onde?.bancos || [],
    pagina: [onde?.etapa, onde?.aba].filter(Boolean).join(' › ') || 'Tarefas', botoes,
  };
  const passo = s.passoDoSuporte(ctx, escolhas);
  // o que já foi conversado: cada passo de antes e a cápsula escolhida nele
  const conversa: FalaDoSuporte[] = escolhas.map((e, i) => {
    const antes = s.passoDoSuporte(ctx, escolhas.slice(0, i));
    return { passo: antes, escolhida: s.rotuloDaEscolha(ctx, e) };
  });

  function recomecar() {
    setComecou(0);
    setMarcadas([]);
    setBotoes([]);
    setEscolhas([]); setResolvido(false); setArquivos([]); setFrase(''); setErro('');
  }

  function escolher(id: string) {
    if (!comecou) setComecou(Date.now());
    lerBotoes();
    setMarcadas([]);
    setEscolhas(e => [...e, id]);
  }

  async function enviar() {
    if (!arquivos.length && !frase.trim()) { setErro('Anexe o arquivo (ou escreva um comentário).'); return; }
    setEnviando(true); setErro('');
    try {
      // a regra do banco aceita o caminho até 500 letras (o texto, até 4000): várias cápsulas marcadas passavam e o envio era recusado
      const caminho = s.caminhoDaConversa(ctx, escolhas).slice(0, 500);
      const lidos = await Promise.all(arquivos.map(async f => ({ nome: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
      await repo.enviarBug({
        // a mensagem no formato de sempre (Vitor, 21/10/2026: "chegue para mim em um padrão")
        texto: s.mensagemDoBug(ctx, escolhas, frase, arquivos.map(f => f.name).join(', ')).slice(0, 4000),
        tela: pathname + (rotuloDaTela ? ' · ' + [onde?.etapa, onde?.aba].filter(Boolean).join(' › ') : ''),
        versao: VERSAO_SISTEMA, caminho,
        contexto: { empresa: ctx.empresa, codigo: ctx.codigo, tela: ctx.rotuloDaTela, meses: ctx.meses },
        arquivos: lidos,
      });
      // virou ticket: a conversa guiada acaba e ele aparece no chat, com a barra
      recomecar();
      setAbrindoOutro(false);
    } catch (e) {
      setErro('Não consegui enviar: ' + (e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  const meus = repo.meus();
  // os pedidos de bug e, desde 16/11/2026, os feedbacks comuns em que o suporte perguntou alguma coisa
  const tickets = meus
    .filter(f => (f.tipo === 'bug' || f.conversa) && s.ticketNoChat(f.status, f.resolvidoEm, agora))
    .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))
    .map(f => {
      const n = s.progressoDoTicket(f.status);
      return {
        id: f.id, pedido: s.codigoDoPedido(f.id), status: f.status, fala: s.falaDoTicket(f.status), testando: f.status === 'testando',
        resumo: f.tipo === 'bug' ? s.lerMensagemDoBug(f.texto).comentario || f.caminho || 'Pedido ao suporte' : s.resumir(f.texto),
        // a conversa no ticket: a última mensagem e se falta responder (abrir leva à janela grande)
        conversa: f.conversa ? {
          qtd: f.conversa.qtd, esperando: f.status !== 'feito' && s.situacaoDaConversa(f.conversa) === 'esperando',
          quem: f.conversa.ultimaDe === 'admin' ? 'O suporte perguntou' : 'Você respondeu', texto: f.conversa.ultimoTexto,
        } : null,
        etapas: s.ETAPAS_DO_TICKET.map((rotulo, i) => ({ rotulo, estado: i + 1 < n || n === 4 ? 'feita' : i + 1 === n ? 'atual' : '' })),
      };
    });
  const emAberto = tickets.filter(t => t.status !== 'feito');

  // a janela grande da conversa: abre sozinha na pergunta nova que este navegador ainda não mostrou (uma de cada vez)
  const [vistas, setVistas] = useState(lerVistas);
  const [conversaAberta, setConversaAberta] = useState('');
  // no dev ela não abre sozinha (11/12/2026)
  const sozinho = usePopupSozinho();
  const marcarVista = (id: string) => {
    const qtd = meus.find(f => f.id === id)?.conversa?.qtd ?? 0;
    setVistas(v => {
      const novas = Object.fromEntries([...Object.entries(v).filter(([k]) => k !== id), [id, qtd]].slice(-200));
      try { localStorage.setItem(CHAVE_VISTAS, JSON.stringify(novas)); } catch { /* abre de novo na próxima */ }
      return novas;
    });
  };
  const paraAbrir = s.conversaParaAbrir(meus, vistas);
  useEffect(() => {
    if (!sozinho || !paraAbrir || conversaAberta) return;
    setConversaAberta(paraAbrir);
    marcarVista(paraAbrir);
  // a pergunta nova decide (marcarVista lê os meus do momento)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paraAbrir, conversaAberta, sozinho]);
  const daConversa = meus.find(f => f.id === conversaAberta);
  const naJanela: ConversaAberta | null = daConversa ? {
    id: daConversa.id, pedido: s.codigoDoPedido(daConversa.id), status: daConversa.status, conversa: daConversa.conversa,
    texto: daConversa.tipo === 'bug' ? s.lerMensagemDoBug(daConversa.texto).comentario || daConversa.caminho || daConversa.texto : daConversa.texto,
    quando: daConversa.criadoEm ? new Date(daConversa.criadoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '',
    esperando: daConversa.status !== 'feito' && s.situacaoDaConversa(daConversa.conversa) === 'esperando',
  } : null;
  // a conversa guiada aparece sem ticket, ao abrir outro, ou se já tem resposta dada
  const conversando = !tickets.length || abrindoOutro || escolhas.length > 0 || resolvido;

  // o Ctrl+V do print, com o campo de anexar à vista: a tela (BalaoDoSuporte) ouve a página e entrega as imagens aqui
  const podeColar = aberto && conversando && !resolvido && passo.tipo === 'encaminhar';
  const colarImagens = useCallback((imagens: Blob[]) => {
    if (!imagens.length) return;
    setErro('');
    setArquivos(a => juntarAnexos(a, comoPrints(imagens)));
  }, []);

  /** o botão Colar print: pede ao navegador o que está copiado */
  async function colarPrint() {
    setErro('');
    try {
      const itens = await navigator.clipboard.read();
      const imagens = await Promise.all(itens.flatMap(i => i.types.filter(t => t.startsWith('image/')).slice(0, 1).map(t => i.getType(t))));
      if (!imagens.length) { setErro('Não tem imagem copiada: tire o print (Windows + Shift + S) e tente de novo.'); return; }
      setArquivos(a => juntarAnexos(a, comoPrints(imagens)));
    } catch {
      setErro('O navegador não deixou ler o que está copiado: aperte Ctrl+V aqui no chat.');
    }
  }

  return {
    tickets, conversando, emAberto: emAberto.length, paraTestar: emAberto.some(t => t.testando),
    /** quantas conversas esperam a sua resposta (o botão do balão chama a atenção) */
    paraResponder: s.esperandoMinhaResposta(meus),
    /** a conversa na janela grande (null = fechada) */
    conversaAberta: naJanela,
    abrirConversa: (id: string) => { marcarVista(id); setConversaAberta(id); },
    /** fecha a janela grande; a conversa continua no ticket do balão */
    fecharConversa: () => { if (conversaAberta) marcarVista(conversaAberta); setConversaAberta(''); },
    abrirOutro: () => { recomecar(); lerBotoes(true); setAbrindoOutro(true); },
    voltarAosTickets: () => { recomecar(); setAbrindoOutro(false); },
    responderTeste: (id: string, funcionou: boolean) => {
      if (respondendo) return;
      setRespondendo(id); setErroDoTeste(null);
      repo.responderTeste(id, funcionou).catch((e: Error) => setErroDoTeste({ id, texto: 'Não consegui registrar: ' + e.message })).finally(() => setRespondendo(''));
    },
    respondendo, erroDoTeste,
    // sem o "Nova conversa" (Vitor, 21/10/2026): a conversa que terminou (resolveu ou foi enviada) recomeça ao abrir de novo
    aberto, abrir: () => { if (resolvido) { recomecar(); setAbrindoOutro(false); } lerBotoes(resolvido); setAberto(true); }, fechar: () => setAberto(false),
    /** o título: a empresa e a tela de onde a pessoa está */
    conversa, passo, resolvido, enviando, erro,
    escolher,
    nomeDaPessoa,
    /** a pergunta de várias: marca ou desmarca a cápsula */
    marcadas, marcar: (id: string) => setMarcadas(m => (m.includes(id) ? m.filter(x => x !== id) : [...m, id])),
    /** confirma as marcadas: o prefixo e os valores juntos ('m:2026-01|2026-02') */
    confirmar: () => { if (marcadas.length) escolher(marcadas[0].slice(0, 2) + marcadas.map(id => id.slice(2)).join(s.SEPARADOR)); },
    resolveu: () => setResolvido(true),
    naoResolveu: () => { lerBotoes(); setEscolhas(e => [...e, s.NAO_RESOLVEU]); },
    /** os arquivos anexados: escolher junta aos que já estão (o mesmo nome não entra duas vezes); o × tira um */
    arquivos,
    anexar: (fs: File[]) => setArquivos(a => juntarAnexos(a, fs)),
    colarPrint: () => { void colarPrint(); },
    /** o Ctrl+V vale agora (o campo de anexar está à vista); as imagens coladas entram como print */
    podeColar, colarImagens,
    tirarArquivo: (i: number) => setArquivos(a => a.filter((_, k) => k !== i)),
    frase, setFrase,
    enviar: () => { void enviar(); },
    /** começa de novo (Vitor, 21/10/2026: "deixa o botão de nova conversa") */
    novaConversa: () => { recomecar(); lerBotoes(true); },
    /** abandona a conversa e fecha o chat ("sair (abandonar)"); o × do canto só fecha */
    sair: () => { recomecar(); setAberto(false); },
    recomecar,
  };
}
