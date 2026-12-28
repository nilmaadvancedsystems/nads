import { describe, expect, it } from 'vitest';
import { zipServe, type PedidoSieg } from './sieg';

const AGORA = Date.parse('2026-12-28T16:40:00Z');
const p = (mais: Partial<PedidoSieg> = {}): PedidoSieg => ({ id: 'a', status: 'concluido', andamento: '', erro: '', em: '2026-12-28T15:10:00Z', zip: { nome: 'x.zip', partes: ['1'], bytes: 1 }, ...mais });

describe('o .zip já baixado do SIEG serve de novo (28/12/2026)', () => {
  it('o do mês todo, das últimas 24 horas, serve para tudo e para os tomados', () => {
    expect([zipServe(p(), 'tudo', AGORA), zipServe(p(), 'tomados', AGORA)]).toEqual([true, true]);
  });
  it('o só dos tomados não serve para tudo', () => {
    expect([zipServe(p({ notas: 'tomados' }), 'tudo', AGORA), zipServe(p({ notas: 'tomados' }), 'tomados', AGORA)]).toEqual([false, true]);
  });
  it('velho, sem arquivo, com erro ou ainda baixando: vai ao SIEG', () => {
    expect([p({ em: '2026-12-27T16:39:00Z' }), p({ zip: undefined }), p({ status: 'erro' }), p({ status: 'processando' }), null].map(x => zipServe(x, 'tudo', AGORA))).toEqual([false, false, false, false, false]);
  });
});
