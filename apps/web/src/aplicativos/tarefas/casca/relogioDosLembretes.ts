// O relógio dos lembretes do prazo (22/12/2026: o lembrete só aparecia quando outro dado redesenhava a tela). Um timer só, no
// AvisosDaEquipe, com as tarefas que já estão na memória (nenhuma leitura do banco): espera o próximo lembrete e, quando ele toca,
// redesenha quem mostra os lembretes (o sino e as Notificações). Sem lembrete pela frente, não há timer.
import { tarefas } from '@nads/core';
import { useEffect, useSyncExternalStore } from 'react';

const d = tarefas.delegadas;
let toques = 0;
const ouvintes = new Set<() => void>();
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
const tocou = () => { toques++; for (const f of ouvintes) f(); };

/** 'aaaa-mm-ddThh:mm', na hora local */
export const agoraLocal = (agora = new Date()) => d.hojeIso(agora) + 'T' + agora.toTimeString().slice(0, 5);

/** Redesenha quem chama quando um lembrete toca. */
export const useToqueDoLembrete = () => useSyncExternalStore(assinar, () => toques, () => toques);

// confere pelo menos de minuto em minuto: o timer longo atrasa quando o computador dorme
const MAIOR_ESPERA = 60_000;

export function useRelogioDosLembretes(lista: readonly tarefas.delegadas.TarefaDelegada[], uid: string) {
  const toque = useToqueDoLembrete();
  const proximo = d.proximoLembrete(lista, uid, agoraLocal());
  useEffect(() => {
    const hora = new Date(proximo).getTime();
    if (!proximo || Number.isNaN(hora)) return;
    let feito = false;
    let timer = 0;
    const conferir = () => {
      if (agoraLocal() >= proximo) { feito = true; tocou(); return; }
      timer = window.setTimeout(conferir, Math.min(MAIOR_ESPERA, Math.max(0, hora - Date.now()) + 500));
    };
    conferir();
    // a tela se redesenhou bem na hora e já passou para o próximo: este também tocou
    return () => { window.clearTimeout(timer); if (!feito && agoraLocal() >= proximo) tocou(); };
  }, [proximo, toque]);
}
