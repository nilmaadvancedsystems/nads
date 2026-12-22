// ViewModel da aba Conversas dos Ajustes da Central (28/11/2026, o dono: "faz o 1 e o 3"): as conversas do WhatsApp dos
// últimos 30 dias (o que o cliente escreveu, o que o robô e a equipe responderam), ao vivo enquanto a aba está aberta, e a
// resposta da equipe, que sai pelo chip (a fila do robô, com a trava e o freio de resposta). A regra é do core
// (robos/whatsappAtendimento.ts: lerConversa, pedidoDaEquipe); as conversas só existem com a chave "Guardar as conversas".
import { robos as r } from '@nads/core';
import { useEffect, useState } from 'react';
import { useWhatsappDoRobo } from '../dados/repo';

const mensagemDe = (e: unknown) => (e instanceof Error ? e.message : String(e));
const hora = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
};
const QUEM: Record<r.QuemFala, string> = { cliente: 'Cliente', robo: 'Corujinha', equipe: 'Equipe' };

export function useConversas(por: string) {
  const { repo, situacao } = useWhatsappDoRobo();
  const [todas, setLista] = useState<r.ConversaNaTela[] | null>(null);
  const [erro, setErro] = useState('');
  const [abertaId, setAbertaId] = useState('');
  // o rascunho é de cada conversa (e o aviso também): o que foi digitado para um cliente não vai para o outro
  const [textos, setTextos] = useState<Record<string, string>>({});
  const texto = textos[abertaId] || '';
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ id: string; ok: boolean; texto: string } | null>(null);

  // cada um só vê as suas (10/12/2026); todas, só quem responde todos
  useEffect(() => repo.ouvirRecentes(r.respondeTodos(por) ? null : por, 40, l => { setLista(l); setErro(''); }, setErro), [repo, por]);

  // só as do chip conectado (21/12/2026, core whatsappChip.ts): as do outro número continuam no banco, sem aparecer
  const lista = todas && r.soDoChip(todas, situacao.chip || r.chipDasConversas(todas));
  const aberta = (lista || []).find(c => c.id === abertaId) || null;

  async function responder() {
    if (!aberta || enviando) return;
    const id = aberta.id;
    setEnviando(true);
    setAviso(null);
    try {
      const r2 = await repo.responder(aberta, texto, por);
      setTextos(t => ({ ...t, [id]: '' }));
      setAviso({ id, ok: true, texto: r2 === 'feito' ? 'Enviou pelo WhatsApp do robô.' : 'Na fila do robô: ele ainda não pegou (o robô da nuvem está ligado?).' });
    } catch (e) {
      setAviso({ id, ok: false, texto: mensagemDe(e) });
    } finally {
      setEnviando(false);
    }
  }

  return {
    exemplos: repo.exemplos,
    carregando: lista === null && !erro,
    erro,
    lista: (lista || []).map(c => ({
      id: c.id, empresa: c.empresa, numero: c.numeroFormatado, quando: hora(c.ultimaEm),
      ultima: (c.ultimaDe === 'cliente' ? '' : QUEM[c.ultimaDe] + ': ') + c.ultimaTexto,
      esperando: c.ultimaDe === 'cliente', aberta: c.id === abertaId,
    })),
    abrir: (id: string) => { setAbertaId(id); setAviso(null); },
    fechar: () => setAbertaId(''),
    aberta: aberta ? {
      empresa: aberta.empresa, numero: aberta.numeroFormatado,
      mensagens: aberta.mensagens.map((m, i) => ({ chave: i + '|' + m.em, de: m.de, quem: m.de === 'equipe' && m.por ? m.por : QUEM[m.de], texto: m.texto, quando: hora(m.em) })),
    } : null,
    texto, escrever: (v: string) => setTextos(t => ({ ...t, [abertaId]: v.slice(0, 3000) })),
    pode: !!aberta && !!texto.trim() && !enviando,
    enviando, aviso: aviso && aviso.id === abertaId ? aviso : null,
    responder: () => { void responder(); },
  };
}
