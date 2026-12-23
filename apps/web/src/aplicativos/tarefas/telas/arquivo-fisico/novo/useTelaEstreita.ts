// A largura da janela, em três perguntas: é de celular (a tabela ou os cartões, que nunca ficam os dois no DOM), cabem três
// estantes por linha, e cabe a estante ao lado da fileira aberta.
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
/** até 1279 px: três estantes por linha não mostram as 10 caixas de uma fileira comum (a estreita também é) */
export const useTelaMedia = (): boolean => useSyncExternalStore(MEDIA.assinar, MEDIA.ler, nao);
/** 1180 px ou mais: com menos, a lista ao lado fica apertada */
export const useCabeEstanteAoLado = (): boolean => useSyncExternalStore(COM_ESTANTE_AO_LADO.assinar, COM_ESTANTE_AO_LADO.ler, nao);
