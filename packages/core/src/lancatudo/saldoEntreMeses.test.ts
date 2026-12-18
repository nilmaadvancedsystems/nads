// O saldo ligado entre os meses (18/12/2026): o extrato que começa no mês continua o saldo do extrato de antes, na mesma conta.
// Tudo inventado (empresa, históricos e valores).
import { describe, expect, it } from 'vitest';
import { pedacosPorMes } from '../extratudo/extrator/regras/importacao';
import type { ArquivoImportado, EmpresaExtrator, Lancamento } from '../extratudo/extrator/tipos';
import { documentoDoMes, mesDoDocumento } from './regras/documento';
import { mesVazio } from './regras/mudancas';
import { marcarSaldoCerto, saldoEntreMeses, saldoEntreMesesAberto } from './regras/saldoEntreMeses';

const L = (data: string, valor: number, historico = 'MOVIMENTO'): Lancamento => ({ data, valor, historico });
const arq = (id: string, lancamentos: Lancamento[], saldoAnterior?: number, extra: Partial<ArquivoImportado> = {}): ArquivoImportado =>
  ({ id, lado: 'banco', nome: id + '.pdf', importadoEm: '', modo: 'primeira', banco: 'b1', lancamentos, ...(saldoAnterior !== undefined ? { saldoAnterior } : {}), ...extra });
const emp = (...arquivos: ArquivoImportado[]): EmpresaExtrator => ({ nome: 'Empresa Inventada', auditoria: [], arquivos });
const s = (e: EmpresaExtrator, mes = '2026-11') => saldoEntreMeses(e, 'b1', 'b1', mes);

// outubro: 1000 + 500 − 200 = 1300 no fim
const OUT = arq('out', [L('2026-10-05', 500), L('2026-10-20', -200)], 1000);
const nov = (saldo: number | undefined, extra: Partial<ArquivoImportado> = {}) => arq('nov', [L('2026-11-03', 100), L('2026-11-25', -40)], saldo, extra);

describe('saldoEntreMeses (18/12/2026)', () => {
  it('1. novembro continua outubro: nada a avisar', () => {
    expect(s(emp(OUT, nov(1300)))).toBeNull();
  });

  it('2. novembro abre com outro saldo: a diferença e o mês de antes', () => {
    const r = s(emp(OUT, nov(1250)));
    expect(r).toMatchObject({ mesAnterior: '2026-10', diaAnterior: '2026-10-20', inicial: 1250, finalAnterior: 1300, diferenca: -50, arquivoDoMes: 'nov.pdf', arquivoAnterior: 'out.pdf' });
  });

  it('3. uma linha de outubro que não foi lida: acusa', () => {
    // outubro de verdade: 1000 + 500 − 200 − 50 (em 31/10) = 1250, e novembro abre com 1250
    const completo = arq('out', [L('2026-10-05', 500), L('2026-10-20', -200), L('2026-10-31', -50)], 1000);
    expect(s(emp(completo, nov(1250)))).toBeNull();
    // a leitura perdeu a linha de 31/10: outubro termina em 20/10 com 1300
    const faltando = arq('out', [L('2026-10-05', 500), L('2026-10-20', -200)], 1000);
    expect(s(emp(faltando, nov(1250)))).toMatchObject({ diaAnterior: '2026-10-20', finalAnterior: 1300, diferenca: -50 });
  });

  it('4. o PDF de outubro cortado com a ponta de novembro, e novembro de outra conta: acusa no elo de dentro do mês', () => {
    const pdf = arq('out', [L('2026-10-05', 500), L('2026-10-20', -200), L('2026-11-01', 30), L('2026-11-03', -10)], 1000);
    const pedacos = pedacosPorMes(pdf); // a ponta 01–03/11 já com o saldo corrigido (1300)
    const outra = arq('nov', [L('2026-11-04', 100)], 9000);
    const r = s(emp(...pedacos, outra));
    expect(r).toMatchObject({ mesAnterior: '2026-11', diaAnterior: '2026-11-03', comeco: '2026-11-04', inicial: 9000, finalAnterior: 1320 });
  });

  it('4b. a ponta de outubro e o novembro de outra conta começando no mesmo dia: a ponta não cala o outro', () => {
    const pdf = arq('out', [L('2026-10-05', 500), L('2026-10-20', -200), L('2026-11-01', 30), L('2026-11-03', -10)], 1000);
    const outra = arq('nov', [L('2026-11-01', 100), L('2026-11-20', 5)], 9000);
    expect(s(emp(...pedacosPorMes(pdf), outra))).toMatchObject({ comeco: '2026-11-01', inicial: 9000, finalAnterior: 1300, arquivoDoMes: 'nov.pdf' });
    // o novembro da mesma conta, que também abre com 1300: nada
    expect(s(emp(...pedacosPorMes(pdf), arq('nov', [L('2026-11-01', 100)], 1300)))).toBeNull();
  });

  it('4c. o dia partido em dois pedaços do mesmo arquivo: basta um fechar', () => {
    const a = arq('nov|1', [L('2026-11-01', 100)], 1300);
    const b = arq('nov|2', [L('2026-11-01', 7), L('2026-11-09', 1)], 1400);
    expect(s(emp(OUT, a, b))).toBeNull();
  });

  it('5. o mesmo caso com o novembro certo: nada', () => {
    const pdf = arq('out', [L('2026-10-05', 500), L('2026-10-20', -200), L('2026-11-01', 30), L('2026-11-03', -10)], 1000);
    expect(s(emp(...pedacosPorMes(pdf), arq('nov', [L('2026-11-04', 100)], 1320)))).toBeNull();
  });

  it('6. só a ponta, sem o extrato do mês: nada (a ponta já tem o aviso dela)', () => {
    const pdf = arq('out', [L('2026-10-05', 500), L('2026-11-03', -10)], 1000);
    expect(s(emp(pdf))).toBeNull();
  });

  it('7. novembro sem o saldo anterior lido: nada', () => {
    expect(s(emp(OUT, nov(undefined)))).toBeNull();
  });

  it('8. novembro é o primeiro extrato da conta: nada', () => {
    expect(s(emp(nov(77)))).toBeNull();
  });

  it('9. outubro em dois pedaços no mesmo 31/10: o saldo final é o do último pedaço', () => {
    const a = arq('out|1', [L('2026-10-02', 100), L('2026-10-31', 50)], 1000);
    const b = arq('out|2', [L('2026-10-31', 25), L('2026-10-31', -5)], 1150);
    expect(s(emp(a, b, nov(1170)))).toBeNull();
    expect(s(emp(a, b, nov(1111)))).toMatchObject({ finalAnterior: 1170, arquivoAnterior: 'out|2.pdf' });
  });

  it('10. o extrato de antes sem saldo anterior, mas com o saldo do dia impresso: usa o impresso', () => {
    const semSaldo = arq('out', [L('2026-10-05', 500), L('2026-10-20', -200)], undefined, { saldosDoDia: [{ data: '2026-10-05', saldo: 1500 }, { data: '2026-10-20', saldo: 1300 }] });
    expect(s(emp(semSaldo, nov(1300)))).toBeNull();
    expect(s(emp(semSaldo, nov(1200)))).toMatchObject({ finalAnterior: 1300, diferenca: -100 });
  });

  it('10b. sem saldo nenhum no extrato de antes: nada (falta dado)', () => {
    expect(s(emp(arq('out', [L('2026-10-05', 500)]), nov(1)))).toBeNull();
  });

  it('11. outubro sem movimento: o elo é com setembro', () => {
    const set = arq('set', [L('2026-09-10', 300)], 1000);
    expect(s(emp(set, nov(1300)))).toBeNull();
    expect(s(emp(set, nov(1290)))).toMatchObject({ mesAnterior: '2026-09', diferenca: -10 });
  });

  it('12. o extrato de outro banco fica de fora', () => {
    const outroBanco = arq('outro', [L('2026-10-28', 999)], 5, { banco: 'b2' });
    expect(s(emp(OUT, outroBanco, nov(1300)))).toBeNull();
    expect(saldoEntreMeses(emp(outroBanco, nov(1300)), 'b1', 'b1', '2026-11')).toBeNull();
  });

  it('13. Bradesco consolidado em outubro e simples em novembro: não compara', () => {
    const cons = arq('out', [L('2026-10-05', 500)], 100, { modeloDoBradesco: 'consolidado' });
    expect(s(emp(cons, nov(90000, { modeloDoBradesco: 'simples' })))).toBeNull();
    expect(s(emp(cons, nov(90000, { modeloDoBradesco: 'consolidado' })))).not.toBeNull();
  });

  it('14. BB: a linha da virada em outubro (Dt. balancete) e de novo em novembro (Dt. movimento, com o balancete)', () => {
    // outubro termina em 1310 (o rendimento de 31/10 faz o saldo antes de 31/10, 1500, não servir); novembro abre com 1510,
    // sem a tarifa da virada: só a regra do balancete fecha
    const outBB = arq('out', [L('2026-10-05', 500), L('2026-10-31', -200, 'TARIFA'), L('2026-10-31', 10, 'RENDIMENTO')], 1000);
    const novBB = (saldo: number) => arq('nov', [{ ...L('2026-11-04', -200, 'TARIFA'), balancete: '2026-10-31' }, L('2026-11-10', 80)], saldo);
    expect(s(emp(outBB, novBB(1510)))).toBeNull();
    expect(s(emp(outBB, novBB(1499)))).toMatchObject({ inicial: 1499, finalAnterior: 1310 });
    // sem o balancete na linha, o mesmo 1510 acusa
    expect(s(emp(outBB, arq('nov', [L('2026-11-04', -200, 'TARIFA'), L('2026-11-10', 80)], 1510)))).not.toBeNull();
    // e quando a de novembro já saiu como repetida, o saldo anterior conta com ela
    expect(s(emp(outBB, arq('nov', [L('2026-11-10', 80)], 1310)))).toBeNull();
  });

  it('15. a página da virada que a importação tirou de novembro (o saldo anterior ficou o de antes do dia): nada', () => {
    // outubro com 31/10; novembro também tinha 31/10, que saiu como repetida, e o saldo anterior dele é o de antes de 31/10
    const outV = arq('out', [L('2026-10-05', 500), L('2026-10-31', -200)], 1000);
    expect(s(emp(outV, arq('nov', [L('2026-11-03', 10)], 1500)))).toBeNull();
  });

  it('16. dois extratos no mesmo mês que se seguem: confere o elo de dentro do mês também', () => {
    const a = arq('n1', [L('2026-11-01', 100), L('2026-11-15', 50)], 1300);
    expect(s(emp(OUT, a, arq('n2', [L('2026-11-16', 5)], 1450)))).toBeNull();
    expect(s(emp(OUT, a, arq('n2', [L('2026-11-16', 5)], 1410)))).toMatchObject({ comeco: '2026-11-16', diferenca: -40, mesAnterior: '2026-11' });
  });

  it('o Está certo cala só a mesma diferença, volta com o Desfazer e vai e volta do banco', () => {
    const r = s(emp(OUT, nov(1250)));
    const m0 = mesVazio('2026-11');
    expect(saldoEntreMesesAberto(r, m0, 'b1')).toBe(true);
    const m1 = marcarSaldoCerto(m0, 'b1', r, new Date('2026-12-18T12:00:00Z'), 'Pessoa');
    expect(saldoEntreMesesAberto(r, m1, 'b1')).toBe(false);
    expect(saldoEntreMesesAberto(r, m1, 'b2')).toBe(true);
    expect(saldoEntreMesesAberto(s(emp(OUT, nov(1200))), m1, 'b1')).toBe(true);
    const lido = mesDoDocumento(documentoDoMes(m1), '2026-11');
    expect(lido.saldosCertos?.b1).toMatchObject({ diferenca: -50, comeco: '2026-11-03', por: 'Pessoa' });
    const m2 = marcarSaldoCerto(m1, 'b1', null, new Date(), 'Pessoa');
    expect(m2.saldosCertos).toBeUndefined();
    expect(saldoEntreMesesAberto(r, m2, 'b1')).toBe(true);
    expect(saldoEntreMesesAberto(null, m0, 'b1')).toBe(false);
  });
});
