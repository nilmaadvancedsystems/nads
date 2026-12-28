// Os Feedbacks nas Notificações (o dono, 28/12/2026, no envelope do pé da gaveta: "isso aqui tem q ficar piscando quando tiver
// algo novo ou cair nas notify"): o pedido novo e a resposta de quem mandou viram uma linha no sino do admin, com o aviso na tela, e
// o envelope pisca. Lido é um só: abrir os Feedbacks marca a linha, e ler a linha para o envelope.
import { useEffect } from 'react';
import type { NovidadeDoFeedback } from '../dados/feedback';
import { useFeedback, useTarefasDelegadas } from '../dados/repo';
import { useOperador } from './operador';
import { lerNaCaixa, useLidasDaCaixa } from './mesa/lidasDaCaixa';
import { useAvisarUmaVez, type EventoDoAviso } from './useAvisosDaEquipe';

export const chaveDoFeedback = (n: NovidadeDoFeedback) => 'f' + n.id;
export const acaoDoFeedback = (n: NovidadeDoFeedback) => (n.de === 'resposta' ? 'respondeu no pedido' : n.bug ? 'mandou um problema' : 'mandou um pedido');

const NADA = { carregadas: false, lista: [] as NovidadeDoFeedback[] };

/** O que chegou nos Feedbacks (só o admin) e quanto disso ele ainda não viu. */
export function useNovidadesDosFeedbacks() {
  const repo = useFeedback();
  const admin = !!useOperador().operador?.admin;
  const uid = useTarefasDelegadas().eu()?.uid || '';
  const lidas = useLidasDaCaixa(uid);
  const { carregadas, lista } = admin ? repo.novidades() : NADA;
  return { uid, carregadas, lista, naoVistas: lista.filter(n => !lidas.has(chaveDoFeedback(n))).length };
}

/** Com os Feedbacks abertos, o que chegou fica visto. */
export function useFeedbacksVistos() {
  const { uid, lista } = useNovidadesDosFeedbacks();
  const marca = lista.map(chaveDoFeedback).join(',');
  useEffect(() => { if (uid && marca) lerNaCaixa(uid, marca.split(',')); }, [uid, marca]);
}

/** O aviso na tela e a notificação do computador, uma vez por pedido ou resposta. */
export function useAvisoDosFeedbacks() {
  const { uid, carregadas, lista } = useNovidadesDosFeedbacks();
  const eventos = lista.map((n): EventoDoAviso => {
    const t = n.texto.replace(/\s+/g, ' ').trim();
    return { id: n.id, icone: 'envelope', titulo: n.nome + ' ' + acaoDoFeedback(n), texto: t.length > 100 ? t.slice(0, 100) + '…' : t, feedback: true };
  });
  useAvisarUmaVez('feedbacks', uid, carregadas, eventos, 'novidades nos Feedbacks');
}
