import { describe, expect, it } from 'vitest';
import { balanceteDosErrosDeExemplo, caminhoDaConta, empresaConferida, empresasComErro, errosDeExemplo, historicoDeExemplo, linhaDoTempo, porDia, problemasDe, resumoDaEmpresa, textoParaMandar } from './errosDoBalancete';

const nf = { tipo: 'nao-fecha', titulo: 'Débito e crédito não batem', saldo: 3, explica: 'x' };
const caixa = { tipo: 'caixa', titulo: 'Caixa credor', conta: 101, nome: 'CAIXA  GERAL', saldo: 9, explica: 'y' };

describe('erros do balancete', () => {
  it('sem a lista no documento é "ainda não conferida"; lista vazia é conferida e sem erro', () => {
    expect(empresaConferida({ codigo: 1, resumo: {} }).erros).toBeNull();
    expect(empresaConferida({ codigo: 1, erros: [], resumo: { erros: 0 } })).toMatchObject({ erros: [], total: 0 });
  });
  it('o mês que não fecha vem primeiro, na empresa e na lista; o total passa dos guardados', () => {
    const a = empresaConferida({ codigo: 1, erros: [caixa], resumo: { erros: 350 } });
    const b = empresaConferida({ codigo: 2, erros: [caixa, nf], resumo: { erros: 2 } });
    expect(a.total).toBe(350);
    expect(b.erros?.map(e => e.tipo)).toEqual(['nao-fecha', 'caixa']);
    expect(b.erros?.[1].nome).toBe('CAIXA GERAL');
    expect(empresasComErro([a, b, empresaConferida({ codigo: 3 }), empresaConferida({ codigo: 4, erros: [] })]).map(e => e.codigo)).toEqual([2, 1]);
  });
  const exemplo = errosDeExemplo('2026-11').find(e => e.codigo === 9002)!;
  const problemas = problemasDe(exemplo.erros!);
  const doTipo = (t: string) => problemas.find(p => p.tipo === t)!;
  const balancete = balanceteDosErrosDeExemplo(9002, '2026-11')!;
  it('o mês que não fecha é um problema só, com os lançamentos dentro, por dia', () => {
    expect(problemas.map(p => p.tipo)).toEqual(['nao-fecha', 'caixa', 'fornecedores', 'passivo']);
    expect(porDia(problemas[0].lancamentos).map(d => [d.data, d.diferenca])).toEqual([['2026-11-12', -320.15], ['2026-11-26', -95]]);
    expect(resumoDaEmpresa(exemplo.erros!)).toBe('Não fecha por 415,15 · Caixa credor · Fornecedor devedor · Obrigação com saldo devedor');
    expect(textoParaMandar(exemplo)).toContain('2. Caixa credor: 101 CAIXA GERAL, saldo credor de 1.250,00');
  });
  it('diz o dia em que a conta virou; a que já veio errada do mês anterior não tem dia', () => {
    expect(caminhoDaConta(doTipo('caixa').erro, balancete)?.virouEm).toBe('2026-11-14');
    expect(caminhoDaConta(doTipo('fornecedores').erro, balancete)?.virouEm).toBe('');
    // faltando lançamento, o razão não chega ao saldo: não arrisca o dia
    expect(caminhoDaConta(doTipo('caixa').erro, { ...balancete, lancamentos: balancete.lancamentos.slice(1) })?.virouEm).toBeNull();
  });
  it('desde quando: a sequência que chega ao mês; sem dado antes dela, pode ser mais antigo', () => {
    const h = historicoDeExemplo(9002, '2026-11');
    expect(linhaDoTempo(doTipo('fornecedores'), h, '2026-11')).toMatchObject({ desde: '2026-08', quantos: 4, podeSerAntes: false });
    expect(linhaDoTempo(doTipo('fornecedores'), h.slice(0, 3), '2026-11')).toMatchObject({ desde: '2026-09', quantos: 3, podeSerAntes: true });
  });
  it('os exemplos têm os três casos: com erro, sem erro e ainda não conferida', () => {
    expect(errosDeExemplo('2026-11').map(e => e.erros?.length ?? null)).toEqual([2, 6, 0, null, 1, 1]);
  });
});
