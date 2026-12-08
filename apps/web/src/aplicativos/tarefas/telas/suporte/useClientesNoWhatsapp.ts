// ViewModel dos clientes do WhatsApp no balão do canto (08/12/2026: "o responsavel pela empresa vai responder ... direto pelo
// robo" e "esse chatzinho"): as conversas que esperam a resposta desta pessoa, o aviso da mensagem nova e a conversa aberta
// na janela grande. A resposta sai pelo chip do robô; quem responde é do core (robos/whatsappParaAPessoa.ts).
import type { robos } from '@nads/core';
import { useEffect, useState } from 'react';
import { conversasDoWhatsapp } from '../../../robos/dados/repo';
import { useOperador } from '../../casca/operador';
import type { ConversaDoFeedbackVM } from '../feedback/useConversaDoFeedback';

const mensagemDe = (e: unknown) => (e instanceof Error ? e.message : String(e));
const hora = (iso: string) => (Number.isFinite(Date.parse(iso)) ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
/** o que o cliente escreveu por último (depois dele o robô pode ter falado) */
const ultimaDoCliente = (c: robos.ConversaNaTela) => [...c.mensagens].reverse().find(m => m.de === 'cliente');

export function useClientesNoWhatsapp() {
  const repo = conversasDoWhatsapp();
  const nome = useOperador().operador?.nome || '';
  const [lista, setLista] = useState<robos.ConversaNaTela[]>([]);
  const [avisados, setAvisados] = useState<readonly string[]>([]);
  const [aberta, setAberta] = useState('');
  const [erro, setErro] = useState('');
  useEffect(() => (nome ? repo.ouvirMinhas(setLista) : undefined), [repo, nome]);
  const itens = lista.map(c => {
    const m = ultimaDoCliente(c);
    return { id: c.id, empresa: c.empresa, texto: m?.texto || c.ultimaTexto, quando: hora(m?.em || c.ultimaEm), marca: c.id + '|' + (m?.em || '') };
  });
  const novo = itens.find(i => !avisados.includes(i.marca)) || null;
  const avisar = (marcas: string[]) => setAvisados(a => [...a, ...marcas].slice(-200));
  return {
    itens, erro, aberta,
    /** a mensagem nova, no aviso em cima do botão (null = nenhuma, ou já vista) */
    aviso: aberta ? null : novo,
    fecharAviso: () => avisar(itens.map(i => i.marca)),
    abrir: (id: string) => { avisar(itens.filter(i => i.id === id).map(i => i.marca)); setErro(''); setAberta(id); },
    fechar: () => { avisar(itens.filter(i => i.id === aberta).map(i => i.marca)); setAberta(''); },
    dispensar: (id: string) => { setErro(''); repo.dispensar(id).catch(e => setErro('Não consegui tirar: ' + mensagemDe(e))); },
  };
}

/** A conversa aberta, no formato da peça da conversa (ConversaDoFeedback): a equipe e o robô à direita. */
export function useConversaDoCliente(id: string) {
  const repo = conversasDoWhatsapp();
  const nome = useOperador().operador?.nome || '';
  const [c, setC] = useState<robos.ConversaNaTela | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erroAoLer, setErroAoLer] = useState('');
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  useEffect(() => repo.ouvirConversa(id, x => { setC(x); setCarregando(false); }, e => { setErroAoLer('Não consegui ler a conversa: ' + e); setCarregando(false); }), [repo, id]);
  async function enviar() {
    if (!c || enviando || !texto.trim()) return;
    setEnviando(true);
    setErro('');
    try {
      const r = await repo.responder(c, texto, nome);
      setTexto('');
      if (r === 'na-fila') setErro('Está na fila: o robô ainda não mandou.');
    } catch (e) { setErro('Não foi: ' + mensagemDe(e)); } finally { setEnviando(false); }
  }
  const vm: ConversaDoFeedbackVM = {
    carregando, erroAoLer,
    mensagens: (c?.mensagens || []).map((m, i) => ({ id: m.em + '-' + i, minha: m.de !== 'cliente', nome: m.de === 'cliente' ? 'Cliente' : m.de === 'equipe' ? m.por || 'Equipe' : 'Robô', texto: m.texto, quando: hora(m.em) })),
    texto, setTexto: t => { setTexto(t); if (erro) setErro(''); },
    enviando, erro, podeEscrever: !!c, fechada: false, limite: 3000,
    enviar: () => { void enviar(); },
  };
  return { vm, empresa: c?.empresa || '', numero: c?.numeroFormatado || '' };
}
