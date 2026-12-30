import { administrativo } from '@nads/core';
import { PDFPage } from 'pdf-lib';
import { afterEach, expect, it, vi } from 'vitest';
import { desenharOrcamento } from './orcamentoPdf';

// 30/12/2026: uma seta ou um emoji colado do WhatsApp impedia o PDF inteiro. Dados INVENTADOS (o repositório é público)
const ficha = (a: Partial<administrativo.entrada.Ficha> = {}) => ({ ...administrativo.entrada.fichaVazia(), razaoSocial: 'EMPRESA FICTICIA LTDA', contato: 'Ana Exemplo', cidade: 'Taiobeiras', ...a });
const orcamento = (descricao: string, observacoes: string): administrativo.entrada.Orcamento => ({ itens: [{ descricao, valor: 100 }], implantacao: 0, validadeDias: 15, observacoes });
async function textos(f: administrativo.entrada.Ficha, o: administrativo.entrada.Orcamento) {
  const desenho = vi.spyOn(PDFPage.prototype, 'drawText');
  await desenharOrcamento(f, o, 1, new Date(2026, 11, 30));
  return desenho.mock.calls.map(c => c[0]);
}
afterEach(() => { vi.restoreAllMocks(); });

it('o texto com seta, emoji, espaço invisível, letra estilizada e acento separado gera o PDF', async () => {
  const t = await textos(ficha({ razaoSocial: 'EMPRESA 🙂 FICTICIA\u200b LTDA', contato: '🙂', cidade: 'Sa\u0303o Exemplo' }), orcamento('Fiscal → mensal 👍🏽', '𝐇onorário ≥ R$ 100'));
  expect(t).toContain('EMPRESA FICTICIA LTDA');
  expect(t).toContain('Fiscal -> mensal');
  expect(t).toContain('Honorário >= R$ 100');
  expect(t.some(x => x.endsWith('São Exemplo'))).toBe(true);
});

it('a fração não vira outro número, e a letra com acento que a fonte não tem não some do nome', async () => {
  const t = await textos(ficha({ razaoSocial: 'EXEMPLOVIČ LTDA' }), orcamento('Guarda‐livros', 'Desconto de ⅓ por 1⅔ mês'));
  expect(t).toContain('EXEMPLOVIC LTDA');
  expect(t).toContain('Guarda-livros');
  expect(t).toContain('Desconto de 1/3 por 1 2/3 mês');
});

it('o que a fonte tem sai como foi escrito, e os parágrafos das observações continuam', async () => {
  const t = await textos(ficha(), orcamento('Contábil – “completo” — • ·', 'Primeira linha\n🙂\nSegunda  linha'));
  expect(t).toContain('Contábil – “completo” — • ·');
  expect(t.slice(t.indexOf('Observações') + 1).slice(0, 2)).toEqual(['Primeira linha', 'Segunda linha']);
});
