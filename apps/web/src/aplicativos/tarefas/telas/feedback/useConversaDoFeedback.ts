// ViewModel da conversa de um feedback (Vitor, 16/11/2026: "preciso de um chat onde eu possa responder os feedbacks, para
// entender mais, fazendo perguntas"): as mensagens (ouvidas só enquanto a conversa está aberta), o campo e o enviar. O mesmo
// para os dois lados: o admin, na janela do feedback; quem mandou, na janela grande da conversa. As regras são do core
// (suporte: quem pode escrever, o tamanho, o resumo).
import { suporte } from '@nads/core';
import { useEffect, useRef, useState } from 'react';
import { imagemDoArquivo } from './capturaDeTela';
import { useFeedback } from '../../dados/repo';
import type { LeituraDaConversa } from '../../dados/feedback';

const hora = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
};

export function useConversaDoFeedback(id: string, lado: suporte.LadoDaConversa, status: string, conversa: suporte.ResumoDaConversa | null) {
  const repo = useFeedback();
  const [lidas, setLidas] = useState<LeituraDaConversa>({ carregadas: false, lista: [] });
  // só a conversa aberta é ouvida; fechou (ou trocou de feedback), para de ouvir
  useEffect(() => (id ? repo.ouvirMensagens(id, setLidas) : undefined), [repo, id]);
  const [texto, setTexto] = useState('');
  // o print da mensagem (30/12/2026: "coloca uma opcao de mandar print"): um por mensagem, já comprimido
  const [print, setPrint] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  // trocou de feedback: o rascunho e o erro eram do outro
  const idAtual = useRef(id);
  useEffect(() => { idAtual.current = id; setTexto(''); setPrint(''); setErro(''); }, [id]);
  const pode = suporte.podeEscrever(lado, status, conversa);

  async function anexarPrint(arquivos: readonly Blob[]) {
    const f = arquivos.find(a => a.type.startsWith('image/'));
    if (!f) { setErro('Só dá para mandar imagem aqui.'); return; }
    setErro('');
    const de = id;
    try {
      const url = await imagemDoArquivo(f);
      if (idAtual.current === de) setPrint(url);
    } catch { setErro('Não consegui abrir esta imagem.'); }
  }

  /** o botão Colar print: pede ao navegador o que está copiado */
  async function colarPrint() {
    setErro('');
    try {
      const itens = await navigator.clipboard.read();
      const imagens = await Promise.all(itens.flatMap(i => i.types.filter(t => t.startsWith('image/')).slice(0, 1).map(t => i.getType(t))));
      if (!imagens.length) { setErro('Não tem imagem copiada: tire o print (Windows + Shift + S) e tente de novo.'); return; }
      await anexarPrint(imagens);
    } catch {
      setErro('O navegador não deixou ler o que está copiado: clique no campo e aperte Ctrl+V.');
    }
  }

  async function enviar() {
    if (enviando) return;
    const problema = suporte.problemaDaMensagem(texto, print);
    if (problema) { setErro(problema); return; }
    setEnviando(true); setErro('');
    try {
      await repo.escrever(id, lado, texto, print);
      setTexto(''); setPrint('');
    } catch (e) {
      setErro('Não consegui enviar: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setEnviando(false);
    }
  }

  return {
    carregando: !lidas.carregadas,
    /** o banco não deixou ler (a conversa não está vazia: não deu para ver) */
    erroAoLer: lidas.erro || '',
    /** da mais velha para a mais nova; minha = do lado de quem está vendo (fica à direita) */
    mensagens: lidas.lista.map(m => ({ id: m.id, minha: m.de === lado, nome: m.nome || (m.de === 'admin' ? 'Suporte' : 'Quem enviou'), texto: m.texto, imagem: m.imagem, quando: hora(m.em) })),
    texto, setTexto: (t: string) => { setTexto(t); if (erro) setErro(''); },
    print, tirarPrint: () => setPrint(''), anexarPrint: (a: readonly Blob[]) => { void anexarPrint(a); }, colarPrint: () => { void colarPrint(); },
    enviando, erro,
    /** dá para escrever agora (resolvido, a conversa fica só para ler; quem mandou espera o admin começar) */
    podeEscrever: pode,
    fechada: status === 'feito',
    limite: suporte.TEXTO_MAXIMO,
    enviar: () => { void enviar(); },
  };
}

export type ConversaDoFeedbackVM = ReturnType<typeof useConversaDoFeedback>;
