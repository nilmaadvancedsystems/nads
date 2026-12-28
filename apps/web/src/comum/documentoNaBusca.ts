// A busca por um pedaço do CNPJ/CPF nas listas das telas.
import { formatos } from '@nads/core';

/**
 * O pedaço digitado (com ou sem pontuação, a partir de `minimo` posições) está no documento? No CNPJ com letras o pedaço
 * leva as letras (e pelo menos um número, para um nome não virar documento); no de números, só os números da busca, como antes.
 */
export function documentoCombina(documento: string | null | undefined, busca: string, minimo: number): boolean {
  const d = formatos.limparDocumento(documento);
  const pedaco = /[A-Z]/.test(d) ? busca.replace(/[\s./-]/g, '').toUpperCase() : busca.replace(/\D/g, '');
  return pedaco.length >= minimo && /\d/.test(pedaco) && d.includes(pedaco);
}
