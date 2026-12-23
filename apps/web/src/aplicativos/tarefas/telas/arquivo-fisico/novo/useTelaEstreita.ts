// A largura da janela, em três perguntas: é de celular (a tabela ou os cartões, que nunca ficam os dois no DOM), cabem as seis
// estantes lado a lado, e cabe a estante ao lado da fileira aberta.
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
const MEDIA = midia('(max-width: 1179px)');
const COM_ESTANTE_AO_LADO = midia('(min-width: 1024px)');
const nao = () => false;

/** até 640 px */
export const useTelaEstreita = (): boolean => useSyncExternalStore(ESTREITA.assinar, ESTREITA.ler, nao);
/** até 1179 px: não cabem seis estantes lado a lado (a estreita também é) */
export const useTelaMedia = (): boolean => useSyncExternalStore(MEDIA.assinar, MEDIA.ler, nao);
/** 1024 px ou mais */
export const useCabeEstanteAoLado = (): boolean => useSyncExternalStore(COM_ESTANTE_AO_LADO.assinar, COM_ESTANTE_AO_LADO.ler, nao);
