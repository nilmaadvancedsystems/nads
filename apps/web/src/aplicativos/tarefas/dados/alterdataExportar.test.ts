// O arquivo baixado tem de entrar nos mesmos leitores dos arquivos do programa (o da Conferência e o do robô).
import { createRequire } from 'node:module';
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { lerBalanceteDoArquivo, lerPlanilha } from '../../../../../../packages/core/src/conferencia/arquivos';
import { balanceteDeExemplo } from './alterdataBalancete';
import { codigoNoArquivo, emLatin1, linhasDoBalancete, nomeDoRazao, planilhaDoBalancete, textoDoRazao } from './alterdataExportar';

const doRobo = createRequire(import.meta.url)('../../../../../../robo/alterdata-numeros.js') as {
  lerBalancete(b: unknown): { codigo: string; nome: string; anterior: number; anteriorDc: string; debito: number; credito: number; saldo: number; dc: string; sintetica: boolean }[];
  lerRazao(b: unknown): { contas: { conta: string; nome: string; completo: string; anterior: number; debito: number; credito: number; saldo: number }[]; lancamentos: { contra: string; documento: string; historico: string; data: string }[] };
};
const dados = balanceteDeExemplo(292);

describe('o Baixar do balancete e do razão guardados', () => {
  it('o código sai como o programa mostra; sem código, vazio', () => {
    expect([codigoNoArquivo(1), codigoNoArquivo(101), codigoNoArquivo(10101), codigoNoArquivo(-7)]).toEqual(['1', '00101', '10101', '']);
  });

  it('o balancete .xlsx entra no leitor do robô com os valores e o lado D/C', () => {
    const lido = doRobo.lerBalancete(Buffer.from(planilhaDoBalancete(dados.contas)));
    expect(lido.map(c => c.codigo)).not.toContain('40002'); // sem saldo nem movimento fica de fora
    expect(lido.find(c => c.codigo === '10101')).toMatchObject({ nome: 'Caixa Geral', anterior: 1000, anteriorDc: 'D', debito: 500, credito: 300, saldo: 1200, dc: 'D', sintetica: false });
    expect(lido.find(c => c.codigo === '40001')).toMatchObject({ saldo: 1650, dc: 'C' });
    expect(lido.find(c => c.codigo === '1')).toMatchObject({ nome: 'ATIVO', sintetica: true });
  });

  it('e no leitor da Conferência, com o grupo', () => {
    const bytes = planilhaDoBalancete(dados.contas);
    const lido = lerBalanceteDoArquivo(lerPlanilha(bytes.buffer as ArrayBuffer));
    expect(lido.contas['10101']).toMatchObject({ nome: 'Caixa Geral', valor: 1200, dc: 'D', grupo: 'Ativo', sintetica: false });
    expect(lido.contas['40001']).toMatchObject({ valor: 1650, dc: 'C', grupo: 'Passivo' });
    expect(XLSX.read(bytes, { type: 'array' }).SheetNames).toEqual(['Balancete']);
    expect(linhasDoBalancete(dados.contas)[1][1]).toBe('1');
  });

  it('o razão .csv de todas as contas entra no leitor do robô e o saldo fecha com o balancete', () => {
    const lido = doRobo.lerRazao(Buffer.from(emLatin1(textoDoRazao(dados))));
    expect(lido.contas.map(c => c.conta).sort()).toEqual(['10101', '10503', '40001']);
    for (const c of lido.contas) expect(c.anterior + c.debito - c.credito).toBeCloseTo(c.saldo, 2);
    expect(lido.contas.find(c => c.conta === '10101')).toMatchObject({ nome: 'Caixa Geral', completo: '11101001', anterior: 1000, debito: 500, credito: 300, saldo: 1200 });
    expect(lido.lancamentos[0]).toMatchObject({ historico: '' });
  });

  it('o razão de uma conta só leva os lançamentos dela, com a contrapartida', () => {
    const caixa = dados.contas.find(c => c.reduzida === 10101)!;
    const lido = doRobo.lerRazao(Buffer.from(emLatin1(textoDoRazao(dados, caixa))));
    expect(lido.lancamentos.map(l => [l.data, l.contra, l.documento])).toEqual([['2026-09-03', '40001', 'NF 101'], ['2026-09-10', '10503', 'DEP 7']]);
    expect(nomeDoRazao(dados, caixa)).toBe('Razao 292 2026-09 conta 10101.csv');
  });

  it('os acentos saem em ISO-8859-1 e o que não cabe não quebra a linha', () => {
    expect([...emLatin1('ã–€')]).toEqual([0xe3, 45, 63]);
  });
});
