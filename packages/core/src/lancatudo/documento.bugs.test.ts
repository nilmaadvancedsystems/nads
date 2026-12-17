// B6 (17/12/2026): as partidas (juros, multa, desconto, tarifa) têm de sobreviver à ida e volta pelo banco
// (documentoDoMes → mesDoDocumento, o caminho real do Firestore); antes, a decisão perdia as partidas e a exportação
// saía com um lançamento só, do valor cheio.
import { describe, expect, it } from 'vitest';
import type { ContaDoPlano } from '../empresas/cadastro/tipos';
import type { Lancamento } from '../extratudo/extrator/tipos';
import { configVazia, documentoDoMes, gravarLinha, lancamentosParaImportar, mesDoDocumento, mesVazio, montarRegistro, type DadosDoBanco } from './index';

const AGORA = new Date('2026-12-17T12:00:00Z');
const PLANO: ContaDoPlano[] = [
  { codigo: '100', nome: 'Banco', classificacao: '1.1.1.02.001', ordem: 1 },
  { codigo: '200', nome: 'Fornecedor', classificacao: '2.1.1.01.001', ordem: 2 },
  { codigo: '300', nome: 'Juros pagos', classificacao: '4.1.2.01.001', ordem: 3 },
];
const EXTRATO: Lancamento[] = [{ data: '2026-12-03', valor: -10500, historico: 'PAGTO BOLETO FORNECEDOR' }];
const dados = (): DadosDoBanco => ({ extrato: EXTRATO, razaoDoMes: [], modelos: [], razaoInvertido: false });
const base = { banco: 'sicoob', contaDoBanco: '100', plano: PLANO };

describe('B6: as partidas na ida e volta do banco', () => {
  const l0 = montarRegistro({ ...base, dados: dados(), config: configVazia(), decisoes: {} });
  const gravado = gravarLinha(mesVazio('2026-12'), configVazia(), 'sicoob', l0[0],
    { conta: '200', historico: l0[0].historico, codHistorico: '', documento: '', partidas: [{ tipo: 'juros', conta: '300', valor: 500 }] }, AGORA, 'Ana');

  it('antes de gravar: 2 lançamentos (100 + 5)', () => {
    const l1 = montarRegistro({ ...base, dados: dados(), config: gravado.config, decisoes: gravado.mes.decisoes.sicoob });
    const ls = lancamentosParaImportar([l1[0]]);
    expect(ls.map(x => x.valor)).toEqual([100, 5]);
  });

  it('depois de documentoDoMes → mesDoDocumento: continua com as partidas e 2 lançamentos', () => {
    const lido = mesDoDocumento(documentoDoMes(gravado.mes), '2026-12');
    const chave = Object.keys(gravado.mes.decisoes.sicoob)[0];
    expect(lido.decisoes.sicoob[chave].partidas).toEqual([{ tipo: 'juros', conta: '300', valor: 500 }]);
    const l1 = montarRegistro({ ...base, dados: dados(), config: gravado.config, decisoes: lido.decisoes.sicoob });
    const ls = lancamentosParaImportar([l1[0]]);
    expect(ls).toHaveLength(2);
    expect(ls[0]).toMatchObject({ debito: '200', credito: '100', valor: 100 });
    expect(ls[1]).toMatchObject({ debito: '300', credito: '100', valor: 5 });
  });

  it('a decisão só com partidas não é descartada', () => {
    const doc = { decisoes: { sicoob: { k1: { em: 'x', por: 'Ana', partidas: [{ tipo: 'multa', conta: '300', valor: 200 }] } } }, exportacoes: [] };
    expect(mesDoDocumento(doc, '2026-12').decisoes.sicoob.k1).toEqual({ em: 'x', por: 'Ana', partidas: [{ tipo: 'multa', conta: '300', valor: 200 }] });
  });

  it('partida com forma errada fica de fora (tipo desconhecido, sem conta, valor não numérico)', () => {
    const doc = { decisoes: { sicoob: { k1: { em: 'x', por: 'Ana', conta: '200', partidas: [
      { tipo: 'juros', conta: '300', valor: 500 }, { tipo: 'bonus', conta: '300', valor: 1 }, { tipo: 'multa', conta: 3, valor: 1 },
      { tipo: 'tarifa', conta: '300', valor: '7' }, null, 'x',
    ] } } }, exportacoes: [] };
    expect(mesDoDocumento(doc, '2026-12').decisoes.sicoob.k1.partidas).toEqual([{ tipo: 'juros', conta: '300', valor: 500 }]);
    const semNenhuma = { decisoes: { sicoob: { k1: { em: 'x', por: 'Ana', partidas: [{ tipo: 'bonus', conta: '300', valor: 1 }] } } }, exportacoes: [] };
    expect(mesDoDocumento(semNenhuma, '2026-12').decisoes.sicoob.k1).toBeUndefined();
  });
});
