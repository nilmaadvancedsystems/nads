// A janela, em três perguntas: é de celular (a tabela ou os cartões, que nunca ficam os dois no DOM), falta lugar na linha dos
// filtros, e a fileira aberta mostra a estante em cima da lista.
import { useSyncExternalStore } from 'react';

function midia(pergunta: string) {
  const lista = () => (typeof window !== 'undefined' ? window.matchMedia?.(pergunta) : undefined);
  return {
    ler: () => !!lista()?.matches,
    assinar(f: () => void) {
      const m = lista();
      m?.addEventListener('change', f);
      return () => m?.removeEventListener('change', f);
    },
  };
}

const ESTREITA = midia('(max-width: 640px)');
const MEDIA = midia('(max-width: 1279px)');
const COM_ESTANTE_AO_LADO = midia('(min-width: 1180px)');
const nao = () => false;

/** até 640 px */
export const useTelaEstreita = (): boolean => useSyncExternalStore(ESTREITA.assinar, ESTREITA.ler, nao);
/** até 1279 px: a dica inteira da busca não cabe com os filtros (a estreita também é) */
export const useTelaMedia = (): boolean => useSyncExternalStore(MEDIA.assinar, MEDIA.ler, nao);
/** 1180 px ou mais: com menos, a fileira aberta tem as setas no lugar da estante */
export const useCabeEstanteAoLado = (): boolean => useSyncExternalStore(COM_ESTANTE_AO_LADO.assinar, COM_ESTANTE_AO_LADO.ler, nao);
