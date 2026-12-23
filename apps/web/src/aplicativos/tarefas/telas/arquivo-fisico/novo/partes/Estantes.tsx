// As estantes desenhadas, com as caixas nas fileiras. Por enquanto só o contrato: a sala ainda é a de Prateleiras.tsx.
import type { ArquivoNovo } from '../useArquivoNovo';
import '../estantes.css';

/** `quais`: só estas prateleiras (a da fileira aberta, ao lado da lista); sem ele, todas. */
export function Estantes(_: { vm: ArquivoNovo; quais?: readonly number[] }) {
  return null;
}
