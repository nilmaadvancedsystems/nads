// A ação pedida ao robô que ficou na fila não é dada como feita.
import { expect, it } from 'vitest';
import { avisoDaAcao } from './useClientesNoWhatsapp';

it('na fila diz que o robô não respondeu; feito, a frase de sempre (ou nada)', () => {
  expect(avisoDaAcao('na-fila', 'A transferência', 'Transferindo…')).toBe('A transferência está na fila: o robô não respondeu.');
  expect(avisoDaAcao('feito', 'A transferência', 'Transferindo…')).toBe('Transferindo…');
  expect(avisoDaAcao('feito', 'A reação')).toBe('');
});
