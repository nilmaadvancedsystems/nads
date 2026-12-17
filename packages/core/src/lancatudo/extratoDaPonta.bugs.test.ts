// O extrato que cruza o mês (17/12/2026): o PDF de outubro traz os primeiros dias de novembro. O Registro de novembro usa só as
// linhas de novembro, mas o mês não está completo: o Infinitus e o Extrator precisam saber que falta o extrato do mês.
import { describe, expect, it } from 'vitest';
import { dadosDoBanco } from './regras/registro';
import { pontaSemOExtratoDoMes } from '../extratudo/extrator/regras/situacaoDoBanco';
import type { ArquivoImportado, EmpresaExtrator, Lancamento } from '../extratudo/extrator/tipos';

const L = (data: string, valor: number, historico: string): Lancamento => ({ data, valor, historico });
const arq = (id: string, lado: 'banco' | 'sistema', nome: string, lancamentos: Lancamento[]): ArquivoImportado =>
  ({ id, lado, nome, importadoEm: '', modo: 'primeira', banco: 'caixa', lancamentos });
const emp = (arquivos: ArquivoImportado[]): EmpresaExtrator => ({ nome: 'Empresa Inventada', auditoria: [], arquivos });

// o "10-2026.pdf": outubro inteiro e a ponta de novembro (até 06/11)
const OUTUBRO = arq('out', 'banco', '10-2026.pdf', [
  L('2026-10-01', 1000, 'PIX RECEBIDO FULANO'), L('2026-10-15', -200, 'TARIFA'), L('2026-10-31', -50, 'BOLETO'),
  L('2026-11-03', 300, 'PIX RECEBIDO BELTRANO'), L('2026-11-06', -40, 'TARIFA'),
]);
const NOVEMBRO = arq('nov', 'banco', '11-2026.pdf', [
  L('2026-11-03', 300, 'PIX RECEBIDO BELTRANO'), L('2026-11-06', -40, 'TARIFA'), L('2026-11-20', -700, 'BOLETO'), L('2026-11-30', 90, 'RENDIMENTO'),
]);

describe('o extrato de outro mês que traz a ponta do mês (17/12/2026)', () => {
  it('o Registro de novembro usa só as linhas de novembro do PDF de outubro', () => {
    const d = dadosDoBanco(emp([OUTUBRO]), 'caixa', 'caixa', '2026-11');
    expect(d.extrato.map(l => l.data)).toEqual(['2026-11-03', '2026-11-06']);
  });

  it('só com a ponta, o mês fica marcado como sem o extrato dele (até o último dia do PDF)', () => {
    const e = emp([OUTUBRO]);
    expect(pontaSemOExtratoDoMes(e, 'caixa', 'caixa', '2026-11')).toBe('2026-11-06');
    expect(dadosDoBanco(e, 'caixa', 'caixa', '2026-11').ponta).toBe('2026-11-06');
    // outubro é o mês do arquivo: completo
    expect(pontaSemOExtratoDoMes(e, 'caixa', 'caixa', '2026-10')).toBeNull();
    expect(dadosDoBanco(e, 'caixa', 'caixa', '2026-10').ponta).toBeUndefined();
  });

  it('com o extrato de novembro, o mês fecha', () => {
    const e = emp([OUTUBRO, NOVEMBRO]);
    expect(pontaSemOExtratoDoMes(e, 'caixa', 'caixa', '2026-11')).toBeNull();
    expect(dadosDoBanco(e, 'caixa', 'caixa', '2026-11').ponta).toBeUndefined();
  });

  it('o razão do mês que termina junto com o PDF: o mês não teve mais nada (é o extrato)', () => {
    const e = emp([OUTUBRO, arq('r', 'sistema', 'razao.xls', [L('2026-11-03', -300, 'Cliente'), L('2026-11-06', 40, 'Tarifa')])]);
    expect(pontaSemOExtratoDoMes(e, 'caixa', 'caixa', '2026-11')).toBeNull();
  });
});
