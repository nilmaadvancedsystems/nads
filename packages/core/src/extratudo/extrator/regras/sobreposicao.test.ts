import { describe, expect, it } from 'vitest';
import type { ArquivoImportado, EmpresaExtrator, Lancamento } from '../tipos';
import { tirarSobreposicaoDosExtratos } from './importacao';

const l = (data: string, valor: number, historico = 'H'): Lancamento => ({ data, valor, historico });
const arq = (id: string, banco: string, lancamentos: Lancamento[], lado: 'banco' | 'sistema' = 'banco'): ArquivoImportado =>
  ({ id, lado, nome: id + '.pdf', importadoEm: '2026-10-26', modo: 'primeira', banco, lancamentos });
const bancoDe = (a: ArquivoImportado) => a.banco || 'x';
const agora = new Date('2026-10-26T12:00:00Z');

describe('o mesmo lançamento em dois extratos do mesmo banco (Vitor, 26/10/2026: a página da virada do mês)', () => {
  // o PDF de janeiro e o de fevereiro do Stone levam os dois o 31/01; o histórico pode sair diferente em cada um
  const jan = arq('jan', 'stone', [l('2026-01-30', 500), l('2026-01-31', -122, 'Saída Tarifa'), l('2026-01-31', 24500), l('2026-02-01', 1), l('2026-02-01', 1)]);
  const fev = arq('fev', 'stone', [l('2026-01-31', -122, 'Saída Tarifa Fulano'), l('2026-01-31', 24500), l('2026-02-01', 1), l('2026-02-01', 1), l('2026-02-01', 1), l('2026-02-02', 900)]);
  it('o dia fica com o arquivo que tem mais dele; a repetição de verdade (o mesmo valor várias vezes no dia) fica', () => {
    const e: EmpresaExtrator = { nome: 'T', auditoria: [], arquivos: [jan, fev] };
    const r = tirarSobreposicaoDosExtratos(e, bancoDe, agora);
    expect(r.tirados).toBe(4);
    // o 31/01: empate, fica no de janeiro; o 01/02: o de fevereiro tem os três rendimentos, fica nele
    expect(r.empresa.arquivos.find(a => a.id === 'jan')!.lancamentos).toEqual(jan.lancamentos.slice(0, 3));
    expect(r.empresa.arquivos.find(a => a.id === 'fev')!.lancamentos).toEqual(fev.lancamentos.slice(2));
    expect(r.empresa.auditoria[0].acao).toBe('Tirou lançamentos repetidos entre extratos');
    // de novo: nada a fazer
    expect(tirarSobreposicaoDosExtratos(r.empresa, bancoDe, agora).tirados).toBe(0);
  });
  it('outro banco e o razão não entram; o arquivo que fica vazio sai', () => {
    const e: EmpresaExtrator = { nome: 'T', auditoria: [], arquivos: [
      arq('a', 'stone', [l('2026-01-31', 24500)]), arq('b', 'sicoob', [l('2026-01-31', 24500)]),
      arq('r1', 'stone', [l('2026-01-31', 24500)], 'sistema'), arq('r2', 'stone', [l('2026-01-31', 24500)], 'sistema'),
      arq('c', 'stone', [l('2026-01-31', 24500)]),
    ] };
    const r = tirarSobreposicaoDosExtratos(e, bancoDe, agora);
    expect(r.tirados).toBe(1);
    expect(r.empresa.arquivos.map(a => a.id)).toEqual(['a', 'b', 'r1', 'r2']);
  });
});

describe('o importado com "Importar apenas novas" não perde nada na sobreposição (09/12/2026, a 49)', () => {
  it('o que ele tem é a mais de verdade: o segundo R$ 30,00 do dia continua', () => {
    const abril = arq('abril', 'infinitepay', [l('2026-03-31', 3000), l('2026-03-31', 4800), l('2026-03-31', 3200)]);
    const novas: ArquivoImportado = { ...arq('novas', 'infinitepay', [l('2026-03-31', 3000)]), modo: 'novas' };
    const r = tirarSobreposicaoDosExtratos({ nome: 'T', auditoria: [], arquivos: [abril, novas] }, bancoDe, agora);
    expect(r.tirados).toBe(0);
    expect(r.empresa.arquivos.flatMap(a => a.lancamentos).filter(x => x.valor === 3000)).toHaveLength(2);
  });
});

describe('o "Importar apenas novas" que repete igualzinho um Pix de outro extrato sai (09/12/2026, a 49: dez Pix de 31/03 e 01/05)', () => {
  const pix = (data: string, valor: number, hora: string, nome: string) => l(data, valor, hora + ' Pix Pix ' + nome + ' Recebido');
  const marco = arq('marco', 'infinitepay', [pix('2026-03-31', 3000, '08:28', 'Julio'), pix('2026-03-31', 3000, '10:40', 'Luiz')]);
  const novas1: ArquivoImportado = { ...arq('novas1', 'infinitepay', [pix('2026-03-31', 3000, '15:11', 'Maria'), pix('2026-05-01', 5000, '17:19', 'Luiz Henrique')]), modo: 'novas', importadoEm: '2026-12-09T12:58:50Z' };
  const novas2: ArquivoImportado = { ...arq('novas2', 'infinitepay', [pix('2026-03-31', 3000, '15:11', 'Maria'), pix('2026-05-01', 5000, '17:19', 'Luiz Henrique')]), modo: 'novas', importadoEm: '2026-12-09T13:00:43Z' };
  it('o segundo "apenas novas" com os mesmos Pix (nome e hora) sai inteiro; o primeiro e o de março ficam', () => {
    const r = tirarSobreposicaoDosExtratos({ nome: 'T', auditoria: [], arquivos: [marco, novas1, novas2] }, bancoDe, agora);
    expect(r.tirados).toBe(2);
    expect(r.empresa.arquivos.map(a => a.id)).toEqual(['marco', 'novas1']);
    expect(tirarSobreposicaoDosExtratos(r.empresa, bancoDe, agora).tirados).toBe(0);
  });
  it('o Pix de outra hora ou outro nome, com o mesmo valor, fica (é outro Pix)', () => {
    const outro: ArquivoImportado = { ...arq('outro', 'infinitepay', [pix('2026-03-31', 3000, '16:06', 'Jonas')]), modo: 'novas' };
    expect(tirarSobreposicaoDosExtratos({ nome: 'T', auditoria: [], arquivos: [marco, novas1, outro] }, bancoDe, agora).tirados).toBe(0);
  });
  it('sem a hora no histórico, dois iguais no "apenas novas" ficam (podem ser dois de verdade)', () => {
    const a = arq('a', 'stone', [l('2026-03-31', 1, 'Rendimento')]);
    const b: ArquivoImportado = { ...arq('b', 'stone', [l('2026-03-31', 1, 'Rendimento')]), modo: 'novas' };
    expect(tirarSobreposicaoDosExtratos({ nome: 'T', auditoria: [], arquivos: [a, b] }, bancoDe, agora).tirados).toBe(0);
  });
});
