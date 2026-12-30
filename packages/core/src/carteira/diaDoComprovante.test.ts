import { expect, it } from 'vitest';
import { baixaDoSalario, salariosParaOCaixa, type DocumentoDaCarteira } from './index';

const comprovante = (enviadoEm: string): DocumentoDaCarteira => ({
  id: 'd1', uid: 'u', nome: 'Fulano', tipo: 'comprovante', competencia: '2026-12', valor: 2000, arquivo: 'c.pdf', tamanho: 1, partes: 1, enviadoEm, enviadoPor: '',
});

it('o comprovante enviado às 21h30 de 31/12 conta em 31/12, não em 01/01 (o carimbo é UTC)', () => {
  const d = comprovante('2027-01-01T00:30:00.000Z');
  expect(baixaDoSalario([d], []).pagoEm).toBe('2026-12-31');
  expect(salariosParaOCaixa([], [d], []).map(x => x.data)).toEqual(['2026-12-31']);
});

it('sem o carimbo, a baixa fica sem o dia; o dia sem hora não anda para trás', () => {
  expect(baixaDoSalario([comprovante('')], []).pagoEm).toBeNull();
  expect(baixaDoSalario([comprovante('2026-12-31')], []).pagoEm).toBe('2026-12-31');
});
