// O que a revisão de 28/12/2026 corrigiu e não tinha teste.
import type { areaCliente as ac } from '@nads/core';
import { describe, expect, it } from 'vitest';
import { precisaDiminuir } from '../partes/fotoDoEnvio';
import { AREA_VAZIA } from './areaCliente';
import { documentoDaCertidao } from './regras';
import { juntarGuiasDoSci } from './repo';

describe('a guia paga e o SCI Report', () => {
  const sci = [{ id: 'x1', nome: 'DAS', competencia: '2026-10', vencimento: '20/11/2026', valor: 917.42, situacao: 'a vencer' }] as unknown as ac.GuiaDoSciReport[];
  const paga = { id: 'das', tipo: 'DAS' as const, nome: 'DAS', competencia: '2026-10', valor: 917.42, pagoEm: '18/11/2026', temComprovante: false };
  const area = { ...AREA_VAZIA, carregado: true, valido: true };
  it('a que já está em Pagas não volta para "A pagar"', () => {
    expect(juntarGuiasDoSci({ ...area, pagas: [{ ...paga, vencimento: '20/11/2026' }] }, sci).guias).toEqual([]);
  });
  it('a de outro valor continua aparecendo', () => {
    expect(juntarGuiasDoSci({ ...area, pagas: [{ ...paga, vencimento: '20/11/2026', valor: 10 }] }, sci).guias).toHaveLength(1);
  });
});

it('a certidão do aviso vira o item certo do pedido', () => {
  expect(['Certidão Federal', 'CRF FGTS', 'CNDT Trabalhista', 'Certidão Estadual MG', 'Certidão Municipal', 'Alvará'].map(documentoDaCertidao)).toEqual([
    'Certidão negativa federal', 'Certidão do FGTS', 'Certidão trabalhista', 'Certidão negativa estadual', 'Certidão negativa municipal', 'Outro documento']);
});

it('só a foto acima do limite é diminuída', () => {
  const mb = 1024 * 1024;
  expect(precisaDiminuir({ name: 'nota.JPG', size: 4 * mb })).toBe(true);
  expect(precisaDiminuir({ name: 'nota.jpg', size: 1000 })).toBe(false);
  expect(precisaDiminuir({ name: 'extrato.pdf', size: 4 * mb })).toBe(false);
});
