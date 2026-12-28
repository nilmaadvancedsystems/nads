// Limpar o mês com nota paga em parcelas e a parcela com dia que ainda não chegou (28/12/2026). Tudo inventado.
import { describe, expect, it } from 'vitest';
import { baseDoMes, dividirEmParcelas, juntarNoMes, mesVazio, vieramDeOutroMes, type Lancamento, type MesDoLcdpr } from '.';

const nota: Lancamento = {
  id: baseDoMes('2026-10') + 1, origem: 'NF', data: '2026-10-05', documento: '77', cnpj: '11222333000181', fornecedor: 'PECAS FICTICIAS', categoria: '', contaDeved: '875', contaCred: '35',
  codHist: '', historico: 'x', valor: 1000, imovel: '001', tipoDoc: '1', tipoLanc: '2', produto: '', ncm: '', revisar: false, origemRegra: 'NCM',
};
const meses = (): MesDoLcdpr[] => [{ ...mesVazio(62, '2026-10'), lancamentos: [nota] }, mesVazio(62, '2026-11')];
const parcelas = (a: string, b: string) => [{ valor: 500, data: a, conta: '35' }, { valor: 500, data: b, conta: '35' }];

describe('limpar o mês com a parcela paga no mês da nota', () => {
  it('a parcela fica: o "Puxar do SIEG" não a traria de volta', () => {
    const r = dividirEmParcelas(meses(), nota.id, parcelas('2026-10-20', '2026-11-20'));
    if ('erro' in r) throw new Error(r.erro);
    const out = r.meses.find(m => m.competencia === '2026-10')!;
    const ficaram = vieramDeOutroMes(out);
    expect(ficaram.map(l => l.parcela)).toEqual(['1/2']);
    // e a nota inteira continua sem voltar enquanto há parcela em outro mês
    expect(juntarNoMes(ficaram, [nota], out.movidos)).toMatchObject({ entraram: [], repetidos: 1 });
  });
});

describe('a parcela com o dia no futuro', () => {
  it('é recusada, como no pagamento único', () => {
    expect(dividirEmParcelas(meses(), nota.id, parcelas('2026-10-20', '2026-11-20'), '2026-11-10')).toEqual({ erro: 'O dia 20/11/2026 ainda não chegou: o livro caixa vale pelo dia em que pagou.' });
  });
  it('a de hoje vale', () => {
    expect('erro' in dividirEmParcelas(meses(), nota.id, parcelas('2026-10-20', '2026-11-20'), '2026-11-20')).toBe(false);
  });
});
