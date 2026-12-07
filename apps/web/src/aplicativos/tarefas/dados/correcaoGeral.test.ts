// A Correção geral: a área de cada conta, o que entra para resolver e o aceite que só vale para aquele saldo. Dados inventados.
import { describe, expect, it } from 'vitest';
import { areaDaConta, montarCorrecao, proximoItem, SEM_CORRECAO, type CorrecaoGuardada } from './correcaoGeral';
import { balanceteDaCorrecaoDeExemplo, historicoDaCorrecaoDeExemplo } from './correcaoGeral.exemplo';

const MES = '2026-11';
const meses = ['2026-08', '2026-09', '2026-10', MES].map(c => balanceteDaCorrecaoDeExemplo(1, c, MES));
const conferida = historicoDaCorrecaoDeExemplo(1, MES)[0];
const montar = (guardada: CorrecaoGuardada = SEM_CORRECAO, m = meses) => montarCorrecao({ conferida, meses: m, guardada, mesAntes: 'outubro' });

describe('a área da conta', () => {
  it.each([
    ['CAIXA ESCOLAR DE EXEMPLO', ['ATIVO', 'CIRCULANTE', 'CLIENTES'], 'clientes'],
    ['BANCO DE EXEMPLO', ['PASSIVO', 'CIRCULANTE', 'FORNECEDORES'], 'fornecedores'],
    ['BANCO DE EXEMPLO', ['PASSIVO', 'CIRCULANTE', 'EMPRESTIMOS'], 'patrimonio'],
    ['FGTS A RECOLHER', ['PASSIVO', 'CIRCULANTE', 'OBRIGACOES TRABALHISTAS E TRIBUTARIAS'], 'folha'],
    ['ICMS A RECOLHER', ['PASSIVO', 'CIRCULANTE', 'OBRIGACOES TRABALHISTAS E TRIBUTARIAS'], 'impostos'],
    ['FORNECEDOR X', ['ATIVO', 'CIRCULANTE', 'ADIANTAMENTOS A FORNECEDORES'], 'adiantamentos'],
    ['SALARIOS', ['DESPESAS', 'DESPESAS COM PESSOAL'], 'resultado'],
  ])('%s em %j', (nome, acima, area) => { expect(areaDaConta(nome, acima)).toBe(area); });
});

describe('montar a correção', () => {
  it('traz os erros do robô e o que saiu diferente, cada um na sua área', () => {
    const c = montar();
    expect(c.itens.map(i => [i.area, i.grau, i.id.split(':')[0]])).toEqual([
      ['fecha', 'corrigir', 'nao-fecha'], ['dinheiro', 'corrigir', 'caixa'], ['fornecedores', 'corrigir', 'fornecedores'], ['adiantamentos', 'conferir', 'parado'], ['folha', 'corrigir', 'passivo'], ['resultado', 'conferir', 'faltou'],
    ]);
    expect([c.faltam, c.corrigir]).toEqual([6, 4]);
  });
  it('sem os três meses de antes, não compara', () => {
    expect(montar(SEM_CORRECAO, [null, ...meses.slice(1)]).itens.every(i => i.grau === 'corrigir')).toBe(true);
  });
  it('o imposto que se paga todo mês e ficou sem pagamento entra para conferir', () => {
    const semPagar = meses.map((m, i) => (i < 3 || !m ? m : { ...m, contas: m.contas.map(c => (c.reduzida === 2130 ? { ...c, debito: 0, saldoAtual: c.saldoAnterior + c.credito } : c)) }));
    expect(montar(SEM_CORRECAO, semPagar).itens.filter(i => i.area === 'impostos').map(i => i.id)).toEqual(['sem-pagar:2.1.3.01#2130']);
  });
  it('o erro continua na lista quando o balancete não chegou', () => {
    expect(montar(SEM_CORRECAO, [null, null, null, null]).corrigir).toBe(4);
  });
  it('o aceite vale só enquanto o saldo for o mesmo', () => {
    const { id, saldo } = montar().itens[0];
    const com = (s: number) => montar({ concluida: null, aceites: { [id]: { motivo: 'x', saldo: s, por: 'a', em: '' } } }).faltam;
    expect([com(saldo), com(saldo + 1)]).toEqual([5, 6]);
  });
  it('o próximo dá a volta e acaba quando só resta o aberto', () => {
    const { itens } = montar();
    expect(proximoItem(itens, itens[5].id)?.id).toBe(itens[0].id);
    expect(proximoItem([itens[0]], itens[0].id)).toBeNull();
  });
});
