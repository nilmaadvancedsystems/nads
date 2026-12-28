// A janela, em quatro perguntas: é de celular (a tabela ou os cartões, que nunca ficam os dois no DOM), cabem três estantes
// por linha, cabe a estante ao lado da fileira aberta, e sobra lugar para a caixa maior.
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
/** a mesma pergunta de estantes.css e do .afn-lado */
const GRANDE = midia('(min-width: 1600px) and (min-height: 1000px)');
const nao = () => false;

/** até 640 px */
export const useTelaEstreita = (): boolean => useSyncExternalStore(ESTREITA.assinar, ESTREITA.ler, nao);
/** até 1279 px: três estantes por linha não mostram as 10 caixas de uma fileira comum (a estreita também é) */
export const useTelaMedia = (): boolean => useSyncExternalStore(MEDIA.assinar, MEDIA.ler, nao);
/** 1180 px ou mais: com menos, a lista ao lado fica apertada */
export const useCabeEstanteAoLado = (): boolean => useSyncExternalStore(COM_ESTANTE_AO_LADO.assinar, COM_ESTANTE_AO_LADO.ler, nao);
/** 1600 × 1000 ou mais: a sala com a caixa maior ainda cabe sem rolar */
export const useTelaGrande = (): boolean => useSyncExternalStore(GRANDE.assinar, GRANDE.ler, nao);
