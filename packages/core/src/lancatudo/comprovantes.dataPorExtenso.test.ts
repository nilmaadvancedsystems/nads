// 28/12/2026: a data com o mês por extenso ou o ano com 2 dígitos saía vazia, e o comprovante sem data casa pelo valor com
// qualquer dia. Nomes e documentos inventados.
import { describe, expect, it } from 'vitest';
import { lerComprovante } from './regras/comprovantes';

const texto = (...datas: string[]) => ['Comprovante de transferência', ...datas, 'Valor R$ 350,00', 'Tipo de transferência Pix', 'Destino', 'Nome MARIA FICTICIA', 'CPF ***.456.789-**', 'Origem', 'Nome EMPRESA INVENTADA LTDA'].join('\n');

describe('a data do comprovante por extenso ou com o ano de 2 dígitos', () => {
  it.each([
    '03 NOV 2026 - 10:22:33',
    '03 de novembro de 2026',
    'terça-feira, 3 de novembro de 2026',
    '03/nov/2026',
    '03/11/26',
    'Data do pagamento: 03/11/26',
  ])('lê "%s"', d => {
    expect(lerComprovante(texto(d))?.data).toBe('2026-11-03');
  });

  it('a data numérica do pagamento continua valendo mais que a solta por extenso', () => {
    expect(lerComprovante(texto('10 de novembro de 2026', 'Data do pagamento: 03/11/2026'))?.data).toBe('2026-11-03');
  });

  it('emissão, vencimento, referência e competência por extenso não viram a data do pagamento', () => {
    for (const d of ['Emitido em 3 de novembro de 2026', 'Vencimento 03 NOV 2026', 'Referência: 3 de novembro de 2026', 'Competência 03/11/26', 'Referência novembro de 2026']) {
      expect([d, lerComprovante(texto(d))?.data]).toEqual([d, '']);
    }
  });
});
