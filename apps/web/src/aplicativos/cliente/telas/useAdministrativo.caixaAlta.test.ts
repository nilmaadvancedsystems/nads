import { expect, it } from 'vitest';
import { semCaixaAlta } from './useAdministrativo';

it('o que vem todo em maiúsculas da Receita fica fácil de ler', () => {
  expect(semCaixaAlta('RUA DAS FLORES, 10, BOM JARDIM, TAIOBEIRAS/MG')).toBe('Rua das Flores, 10, Bom Jardim, Taiobeiras/MG');
  expect(semCaixaAlta('AVENIDA JOÃO DE SÁ, 5, SÃO PAULO/SP, 01000-000')).toBe('Avenida João de Sá, 5, São Paulo/SP, 01000-000');
  expect(semCaixaAlta('MARIA DE SOUZA E SILVA')).toBe('Maria de Souza e Silva');
});
it('o que já vem com maiúsculas e minúsculas não muda', () => {
  expect(semCaixaAlta('Rua de Exemplo, 100, Belo Horizonte/MG')).toBe('Rua de Exemplo, 100, Belo Horizonte/MG');
  expect(semCaixaAlta('')).toBe('');
});
