import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { crcSemEstado, naOrdemDosRelatorios, relatorioDoTexto, temAssinaturaDigital, trocarCrc, type PedacoDaPagina } from './relatoriosContabeis';

const p = (texto: string, x: number, y: number, extra: Partial<PedacoDaPagina> = {}): PedacoDaPagina => ({ texto, matriz: [10, 0, 0, 10, x, y], largura: texto.length * 5, fonte: 'Arial', ...extra });

describe('os relatórios contábeis no Juntar (chamado HXFCRM, 09/12/2026)', () => {
  it('conhece o balanço, a DRE e os termos pelo texto do Alterdata', () => {
    expect(relatorioDoTexto('EMPRESA TESTE LTDA Balanço Patrimonial Encerrado em 31/12/2025 Descrição Classificação')).toBe('balanco');
    expect(relatorioDoTexto('Balanço Patrimonial em 31/12/2025 IMPORTA O PRESENTE BALANÇO PATRIMONIAL SOMANDO NO ATIVO')).toBe('termo-balanco');
    expect(relatorioDoTexto('Demonstração do Resultado do Exercício de 01/01/2025 até 31/12/2025')).toBe('dre');
    expect(relatorioDoTexto('IMPORTA  A PRESENTE\nDEMONSTRAÇÃO DE RESULTADO COM LUCRO DE 1,00')).toBe('termo-dre');
    expect(relatorioDoTexto('TERMO DE AUTENTICAÇÃO - LIVRO DIGITAL Balanço Patrimonial')).toBeNull();
    expect(relatorioDoTexto('Extrato de conta corrente')).toBeNull();
  });
  it('põe na ordem Balanço, termo, DRE e termo; o resto vai para o fim', () => {
    const itens = [{ n: 1, relatorio: 'termo-dre' as const }, { n: 2 }, { n: 3, relatorio: 'dre' as const }, { n: 4, relatorio: 'termo-balanco' as const }, { n: 5, relatorio: 'balanco' as const }];
    expect(naOrdemDosRelatorios(itens).map(i => i.n)).toEqual([5, 4, 3, 1, 2]);
  });
  it('com dois do mesmo tipo, não mexe na ordem', () => {
    const itens = [{ n: 1, relatorio: 'dre' as const }, { n: 2, relatorio: 'balanco' as const }, { n: 3, relatorio: 'balanco' as const }];
    expect(naOrdemDosRelatorios(itens).map(i => i.n)).toEqual([1, 2, 3]);
  });
});

describe('o CRC/MG da assinatura', () => {
  it('acha o CRC sem o estado, na linha dele, inteiro ou em pedaços', () => {
    expect(crcSemEstado([p('CRC: 012345/O-6', 300, 100)], 2)).toMatchObject([{ pagina: 2, texto: 'CRC/MG: 012345/O-6', x: 300, y: 100, giro: 0, tamanho: 10 }]);
    expect(crcSemEstado([p('CRC', 300, 100), p(':', 315, 100), p('012345/O-6', 325, 100)], 0).map(t => t.texto)).toEqual(['CRC/MG: 012345/O-6']);
    const [t] = crcSemEstado([p('CPF: 111.222.333-44 CRC: 012345/O-6', 200, 100)], 0);
    expect(t.texto).toBe('CRC/MG: 012345/O-6');
    expect(t.x).toBeGreaterThan(290);
  });
  it('o que já tem o estado, o título da coluna e o número de outra linha ficam', () => {
    expect(crcSemEstado([p('CRC/MG: 012345/O-6', 300, 100)], 0)).toEqual([]);
    expect(crcSemEstado([p('CRC - MG012345-O', 300, 100)], 0)).toEqual([]);
    expect(crcSemEstado([p('CPF Nome Função CRC', 100, 100), p('012345/O-6', 300, 80)], 0)).toEqual([]);
  });
  it('na página deitada, acha no lugar certo', () => {
    const [t] = crcSemEstado([p('CRC: 012345/O-6', 0, 0, { matriz: [0, 10, -10, 0, 50, 400] })], 0);
    expect(t.x).toBeCloseTo(50); expect(t.y).toBeCloseTo(400); expect(t.giro).toBeCloseTo(Math.PI / 2);
  });
  it('o texto seguinte na linha limita o espaço', () => {
    const [t] = crcSemEstado([p('CRC: 012345/O-6', 100, 100), p('RG: 1', 190, 100)], 0);
    expect(t.espaco).toBeCloseTo(88);
  });
  it('escreve no PDF sem perder página; sem troca, devolve o mesmo arquivo', async () => {
    const doc = await PDFDocument.create();
    doc.addPage().drawText('CRC: 012345/O-6', { x: 300, y: 100, size: 10, font: await doc.embedFont(StandardFonts.Helvetica) });
    const bytes = await doc.save();
    const novo = await trocarCrc(bytes, crcSemEstado([p('CRC: 012345/O-6', 300, 100)], 0));
    expect((await PDFDocument.load(novo)).getPageCount()).toBe(1);
    expect(novo.length).toBeGreaterThan(bytes.length);
    expect(await trocarCrc(bytes, [])).toBe(bytes);
  });
  it('reconhece o PDF com assinatura digital', () => {
    const b = (t: string) => new TextEncoder().encode(t);
    expect(temAssinaturaDigital(b('%PDF << /Type /Sig /ByteRange [0 1 2 3] >>'))).toBe(true);
    expect(temAssinaturaDigital(b('%PDF << /Type /Page >>'))).toBe(false);
  });
});
