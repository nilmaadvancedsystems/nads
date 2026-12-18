import type { tarefas } from '@nads/core';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { desenharRelatorioPgdas, quebrarTexto } from './relatorioPgdasPdf';

type Relatorio = tarefas.sieg.RelatorioPgdas;

// dados INVENTADOS (o repositório é público)
const meses = Array.from({ length: 12 }, (_, i) => ({ rotulo: String(((i + 8) % 12) + 1).padStart(2, '0') + '/' + (i < 4 ? 2025 : 2026), valor: 45000 }));
const base: Relatorio = {
  rascunho: false,
  empresa: { nome: 'EMPRESA FICTICIA DE SERVICOS LTDA', cnpj: '11.222.333/0001-81', municipio: 'CIDADE EXEMPLO', uf: 'MG', regime: 'Simples Nacional' },
  periodo: '09/2026',
  atividades: ['Serviços (Anexo III)', 'Serviços (Anexo III) · ISS retido'],
  faturamento: { rbt12: 540000, media: 45000, mesesNaMedia: 12, faixa: 3, faixaTexto: '3ª faixa: de R$ 360.000,01 a R$ 720.000,00', limite: 4800000, percentualDoLimite: 11.25, sublimite: 3600000 },
  meses,
  totalDosMeses: 540000,
  aliquotas: [
    { atividade: 'Serviços (Anexo III)', receita: 40000, aliquotaEfetiva: 10.2333, destaque: 'CBS 0,9% e IBS 0,1% (teste)' },
    { atividade: 'Serviços (Anexo III) · ISS retido', receita: 10000, aliquotaEfetiva: 6.9075, destaque: 'CBS 0,9% e IBS 0,1% (teste)' },
  ],
  tributosSeparados: [
    { tributo: 'ISS', valor: 1330.33, percentualDaReceita: 2.6607 },
    { tributo: 'ICMS', valor: 0, percentualDaReceita: 0 },
    { tributo: 'PIS', valor: 151.45, percentualDaReceita: 0.3029 },
    { tributo: 'COFINS', valor: 697.92, percentualDaReceita: 1.3958 },
  ],
  ibsCbs: { cbs: { valor: 849.37, aliquota: 1.6987 }, ibs: { valor: 1330.33, aliquota: 2.6607 } },
  das: { valor: 4784.08, vencimento: '20/10/2026', numero: '07202600000000001' },
  rodape: [
    'Fontes: Extrato do PGDAS-D, apuração nº 11222333202609001; DAS nº 07202600000000001.',
    'Lei Complementar nº 123/2006, art. 18 e Anexos do Simples Nacional aplicáveis às atividades acima.',
    'Emenda Constitucional nº 132/2023 (Reforma Tributária).',
    'Lei Complementar nº 214/2025, art. 348: transição e dispensa de recolhimento e destaque de IBS e CBS para optantes pelo Simples Nacional em 2026.',
  ],
};

describe('o PDF do relatório do PGDAS-D (15/12/2026)', () => {
  it('sai um PDF de uma página só', async () => {
    const bytes = await desenharRelatorioPgdas(base);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });

  it('rascunho (regra não validada) também cabe em uma página', async () => {
    const bytes = await desenharRelatorioPgdas({ ...base, rascunho: true });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });

  it('sem DAS e sem município, com 6 atividades de nome comprido, ainda cabe em uma página (sem o gráfico e compacto)', async () => {
    const atividades = Array.from({ length: 6 }, (_, i) => ({ ...base.aliquotas[0], atividade: 'Venda de produtos industrializados (Anexo II) · ST ou monofásico, exportação ' + i }));
    const bytes = await desenharRelatorioPgdas({ ...base, das: null, empresa: { ...base.empresa, municipio: '', uf: '' }, aliquotas: atividades, atividades: atividades.map(a => a.atividade) });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });

  it('com 10 atividades de nome curto também cabe', async () => {
    const atividades = Array.from({ length: 10 }, () => base.aliquotas[0]);
    const bytes = await desenharRelatorioPgdas({ ...base, aliquotas: atividades });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });

  it('não cabendo em uma página, falha em vez de cortar', async () => {
    const muitas = Array.from({ length: 40 }, () => base.aliquotas[0]);
    await expect(desenharRelatorioPgdas({ ...base, aliquotas: muitas })).rejects.toThrow('não coube em uma página');
  });

  it('o começo de atividade (menos de 12 meses) também desenha', async () => {
    const bytes = await desenharRelatorioPgdas({ ...base, meses: meses.slice(0, 5), faturamento: { ...base.faturamento, mesesNaMedia: 5, media: 108000 } });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});

describe('a quebra de texto', () => {
  const fonte = { widthOfTextAtSize: (t: string, tam: number) => t.length * tam * 0.5 };
  it('quebra por palavras na largura e não perde nada', () => {
    const l = quebrarTexto('um dois tres quatro cinco seis', fonte, 10, 60);
    expect(l.join(' ')).toBe('um dois tres quatro cinco seis');
    expect(l.every(x => fonte.widthOfTextAtSize(x, 10) <= 60)).toBe(true);
  });
  it('palavra maior que a largura fica inteira, e o vazio dá uma linha vazia', () => {
    expect(quebrarTexto('abcdefghijklmnopqrstuvwxyz', fonte, 10, 20)).toEqual(['abcdefghijklmnopqrstuvwxyz']);
    expect(quebrarTexto('', fonte, 10, 20)).toEqual(['']);
  });
});
