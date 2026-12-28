// 28/12/2026: no PDF com vários comprovantes, a página cujo valor não foi lido sumia sem aviso. Textos inventados.
import { describe, expect, it } from 'vitest';
import { paginasNaoLidas } from './useComprovantesDoLancatudo';

const bom = 'Comprovante de transferência Pix\nValor R$ 350,00\nNome ANA FICTICIA';
const ruim = 'Comprovante de transferência Pix\nValor R$ 2OO,0O\nNome BETO FICTICIO';

describe('paginasNaoLidas', () => {
  it('avisa a página que parece comprovante e não foi lida', () => {
    expect(paginasNaoLidas([bom, ruim, bom], new Set([0, 2]))).toEqual([{ pagina: 2, erro: expect.stringContaining('Página 2 não foi lida') }]);
  });
  it('verso, termos, página em branco e página lida não dão aviso', () => {
    const termos = 'Termos e condições do pagamento. O valor da transação não pode ser contestado após 90 dias.';
    expect(paginasNaoLidas([bom, termos, '', 'Ouvidoria 0800 000 0000'], new Set([0]))).toEqual([]);
  });
});
