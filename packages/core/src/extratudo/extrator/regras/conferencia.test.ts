import { describe, expect, it } from 'vitest';
import type { Lado, LancamentoDoArquivo } from '../tipos';
import { conferir, csvConferencia, totais } from './conferencia';

let seq = 0;
function l(lado: Lado, dia: number, valor: number, historico: string): LancamentoDoArquivo {
  seq++;
  return { id: lado + seq, idArquivo: lado, lado, data: '2026-08-' + String(dia).padStart(2, '0'), valor, historico };
}
const B = (d: number, v: number, h: string) => l('banco', d, v, h);
const S = (d: number, v: number, h: string) => l('sistema', d, v, h);
const resumo = (r: ReturnType<typeof conferir>) => r.linhas.map(x => [x.situacao, x.extrato?.historico || '', x.sistema?.historico || '', x.motivo]);

describe('conferência extrato × sistema', () => {
  it('o razão da conciliação do Alterdata (com a Contrapartida) inverte sempre, mesmo com poucos lançamentos no mês', () => {
    // 2 saídas no banco; no razão, o crédito positivo (21/10/2026): antes, abaixo de 3, saíam como "lançado ao contrário"
    const A = (d: number, v: number, h: string) => ({ ...S(d, v, h), conta: '10101' });
    const r = conferir([B(8, -1947, 'PIX ENVIADO'), B(11, -300, 'COMPRA NO DEBITO')], [A(8, 1947, 'Caixa Geral'), A(11, 300, 'Caixa Geral')], 3);
    expect([r.sistemaInvertido, r.contagem.ok, r.contagem.diferente]).toEqual([true, 2, 0]);
    // o lançado ao contrário de verdade (o débito no lugar do crédito) continua aparecendo
    const e = conferir([B(8, -1947, 'PIX ENVIADO'), B(11, -300, 'COMPRA NO DEBITO')], [A(8, 1947, 'Caixa Geral'), A(11, -300, 'Caixa Geral')], 3);
    expect([e.sistemaInvertido, e.contagem.ok, e.linhas.find(x => x.situacao === 'diferente')?.tipoDiferenca]).toEqual([true, 1, 'sinal']);
    // sem a Contrapartida (outra planilha), a contagem de antes: 2 não bastam
    expect(conferir([B(8, -1947, 'PIX ENVIADO'), B(11, -300, 'COMPRA')], [S(8, 1947, 'x'), S(11, 300, 'y')], 3).sistemaInvertido).toBe(false);
  });
  it('o par igual e contrário no razão do Alterdata (estorno e pagamento, ajuste do cheque especial) não decide o sentido', () => {
    // o BB da 429 em 19/01/2026: o razão traz o crédito positivo; o Pix de 40,00 (débito, -40) e os pares BB Giro / cheque especial
    // casam com os dois sinais; o Pix saía como "lançado ao contrário"
    const A = (d: number, v: number, h: string) => ({ ...S(d, v, h), conta: '10101' });
    const extrato = [B(19, 40, 'PIX RECEBIDO'), B(19, -73086.65, 'BB GIRO'), B(19, 73086.65, 'BB GIRO'), B(19, -19306.87, 'ESTORNO'), B(19, 19306.87, 'PAGTO CARTAO'), B(19, -18845.25, 'CHEQUE ESPECIAL'), B(19, 18845.25, 'CHEQUE ESPECIAL')];
    const razao = [A(19, 73086.65, 'BB Giro'), A(19, -73086.65, 'BB Giro'), A(19, 19306.87, 'Estorno'), A(19, -19306.87, 'Pagto'), A(19, 18845.25, 'Cheque'), A(19, -18845.25, 'Cheque'), A(19, -40, 'Caixa')];
    const r = conferir(extrato, razao, 3);
    expect([r.sistemaInvertido, r.contagem.diferente, r.contagem.ok]).toEqual([true, 0, 7]);
  });
  it('classifica cada caso', () => {
    const r = conferir([
      B(3, 450000, 'PIX RECEBIDO CLIENTE ALFA'), B(10, -73500, 'DARF SIMPLES'), B(10, -73500, 'DARF SIMPLES'),
      B(12, 89000, 'TED RECEBIDA BETA'), B(20, -55000, 'PIX ENVIADO FORNECEDOR DELTA'), B(21, -9900, 'TARIFA'),
      B(22, 125000, 'DEPOSITO DINHEIRO'),
    ], [
      S(3, 450000, 'Recebimento cliente Alfa'), S(3, 450000, 'Recebimento cliente Alfa'), S(10, -73500, 'Simples Nacional'),
      S(14, 89000, 'Recebimento Beta'), S(20, -50500, 'Pagamento fornecedor Delta'), S(22, -125000, 'Depósito dinheiro'),
      S(28, -60000, 'Honorários'),
    ], 3);
    expect(resumo(r)).toEqual([
      ['ok', 'PIX RECEBIDO CLIENTE ALFA', 'Recebimento cliente Alfa', ''],
      ['duplicado', '', 'Recebimento cliente Alfa', 'Lançado mais de uma vez no sistema'],
      ['ok', 'DARF SIMPLES', 'Simples Nacional', ''],
      ['duplicado', 'DARF SIMPLES', '', 'Aparece repetido no extrato e só uma vez no sistema'],
      ['diferente', 'TED RECEBIDA BETA', 'Recebimento Beta', 'Data diferente: 2 dias'],
      ['diferente', 'PIX ENVIADO FORNECEDOR DELTA', 'Pagamento fornecedor Delta', 'Valor diferente: diferença de 45,00'],
      ['faltando', 'TARIFA', '', 'Está no extrato e não no sistema'],
      ['diferente', 'DEPOSITO DINHEIRO', 'Depósito dinheiro', 'No extrato é entrada; no sistema está como saída'],
      ['amais', '', 'Honorários', 'Está no sistema e não no extrato'],
    ]);
    expect(r.contagem).toEqual({ ok: 2, faltando: 1, diferente: 3, amais: 1, duplicado: 2 });
    expect(r.sistemaInvertido).toBe(false);
  });

  it('sem tolerância, data diferente vira faltando + a mais', () => {
    const r = conferir([B(12, 100, 'X')], [S(14, 100, 'X')], 0);
    expect(r.linhas.map(x => x.situacao)).toEqual(['faltando', 'amais']);
  });

  it('entre dois candidatos iguais, fica o de histórico mais parecido', () => {
    const r = conferir([B(5, -1000, 'TARIFA PIX')], [S(5, -1000, 'Energia'), S(5, -1000, 'Tarifa pix')], 0);
    expect(r.linhas[0].sistema?.historico).toBe('Tarifa pix');
    // o outro, do mesmo dia e valor, existe no extrato: é a cópia, não "só no sistema"
    expect(r.linhas[1].situacao).toBe('duplicado');
  });

  it('sistema com os sinais todos trocados é invertido para comparar', () => {
    const r = conferir(
      [B(1, 100, 'a'), B(2, -200, 'b'), B(3, 300, 'c'), B(4, -400, 'd')],
      [S(1, -100, 'a'), S(2, 200, 'b'), S(3, -300, 'c'), S(4, 400, 'd')], 3);
    expect(r.sistemaInvertido).toBe(true);
    expect(r.contagem.ok).toBe(4);
  });

  it('não mexe nos lançamentos de quem chamou', () => {
    const s = [S(1, -100, 'a'), S(2, 200, 'b'), S(3, -300, 'c')];
    conferir([B(1, 100, 'a'), B(2, -200, 'b'), B(3, 300, 'c')], s, 3);
    expect(s.map(x => x.valor)).toEqual([-100, 200, -300]);
  });

  it('totais', () => {
    expect(totais([{ valor: 100 }, { valor: -30 }, { valor: 5 }])).toEqual({ entradas: 105, saidas: -30, liquido: 75 });
  });

  it('CSV com ; e BOM', () => {
    const csv = csvConferencia(conferir([B(3, -1050, 'TARIFA; PIX')], [], 0));
    expect(csv.split('\n')).toEqual(['\ufeffSituação;Data extrato;Histórico extrato;Valor extrato;Data sistema;Histórico sistema;Valor sistema;O que houve', 'Faltando;03/08/2026;"TARIFA; PIX";-10,50;;;;Está no extrato e não no sistema']);
  });
});

describe('conferido pelo total do dia (cobrança em lote)', () => {
  it('o lote do extrato e os clientes do razão no mesmo dia, somando igual: tudo conferido', () => {
    const r = conferir([
      B(2, 585254, 'CRÉD.LIQ.COBRANÇA DOC.: 1820477'), B(2, 208347, 'CRÉD.LIQ.COBRANÇA DOC.: 1821307'),
    ], [
      S(2, 389879, 'CAMILA SIMOES CORDEIRO'), S(2, 200000, 'MEDEIROS E MOURA LTDA'), S(2, 203288, 'SUPERMERCADO SKINAO LTDA'),
      S(2, 5059, 'Juros Recebidos'), S(2, -4625, 'Descontos Concedidos'),
    ], 3);
    expect(r.contagem).toEqual({ ok: 7, faltando: 0, diferente: 0, amais: 0, duplicado: 0 });
    expect(r.linhas[0].motivo).toBe('Conferido pelo total do dia: 2 lançamentos no extrato, 5 no sistema, somando 7.936,01');
  });
  it('o dia não fecha: lote a lote, só o lote errado fica pendente (a 292 em 06/03)', () => {
    const r = conferir([
      B(6, 219801, 'CRÉD.LIQ.COBRANÇA DOC.: 1948278'), B(6, 95814, 'CRÉD.LIQ.COBRANÇA DOC.: 1948608'), B(6, 781276, 'CRÉD.LIQ.COBRANÇA DOC.: 1949517'),
    ], [
      S(6, 398190, 'SUPERMERCADO UNIAO'), S(6, 383086, 'CAMPOS COMERCIO'), S(6, 123825, 'MEDEIROS E MOURA'),
      S(6, 108910, 'SUPERMERCADO GONCALVES E AQUINO'), S(6, 95976, 'MEDEIROS E MOURA'),
    ], 3);
    expect(r.contagem).toEqual({ ok: 6, faltando: 1, diferente: 0, amais: 1, duplicado: 0 });
    expect(resumo(r).filter(x => x[0] !== 'ok')).toEqual([
      ['faltando', 'CRÉD.LIQ.COBRANÇA DOC.: 1948608', '', 'Está no extrato e não no sistema'],
      ['amais', '', 'SUPERMERCADO GONCALVES E AQUINO', 'Está no sistema e não no extrato'],
    ]);
  });
  it('um lançamento com a data trocada não trava o resto do dia', () => {
    const r = conferir([
      B(16, 94730, 'CRÉD.LIQ.COBRANÇA DOC.: 2034985'), B(17, 500000, 'CRÉD.LIQ.COBRANÇA DOC.: 2037491'),
    ], [S(17, 94730, 'DONA BEIJA'), S(17, 300000, 'A'), S(17, 200000, 'B')], 3);
    expect(r.contagem).toEqual({ ok: 3, faltando: 0, diferente: 1, amais: 0, duplicado: 0 });
  });
  it('somando diferente, ou em dias diferentes: continua pendente', () => {
    const r = conferir([B(6, 1096891, 'CRÉD.LIQ.COBRANÇA DOC.: 1948278')], [S(6, 398190, 'SUPERMERCADO UNIAO'), S(6, 711797, 'CAMPOS COMERCIO')], 0);
    expect(r.contagem).toMatchObject({ ok: 0, faltando: 1, amais: 2 });
    const r2 = conferir([B(6, 300000, 'CRÉD.LIQ.COBRANÇA DOC.: 1')], [S(6, 100000, 'A'), S(7, 200000, 'B')], 0);
    expect(r2.contagem).toMatchObject({ ok: 0, faltando: 1, amais: 2 });
  });
});

describe('a data errada num dia que já tem outro do mesmo valor (Vitor, 08/12/2026, a 66)', () => {
  const R = (d: number, v: number, complemento: string) => ({ ...S(d, -v, 'Caixa'), conta: '10101', complemento });
  const pendentes = (r: ReturnType<typeof conferir>) => r.linhas.filter(x => x.situacao !== 'ok').map(x => [x.situacao, x.extrato?.historico || '', x.sistema?.complemento || '', x.motivo]);

  it('um Pix lançado um dia depois é uma pendência só, "data errada", e não "falta lançar" mais "lançado duas vezes"', () => {
    const r = conferir([
      B(1, 5000, 'PIX RECEBIDO 1222008 REM: ANA'), B(1, 5000, 'REM: BRUNO 1224180'), B(1, 5000, 'PIX RECEBIDO 1703245 REM: CARLA'), B(2, 5000, 'PIX RECEBIDO 2000001 REM: DAVI'),
    ], [
      R(1, 5000, 'PIX RECEBIDO REM: ANA 1222008'), R(1, 5000, 'PIX RECEBIDO REM: CARLA 1703245'), R(2, 5000, 'PIX RECEBIDO REM: DAVI 2000001'), R(2, 5000, '812310 - OUTRO NOME'),
    ]);
    // e o que aparece é o Pix certo (o do documento que não está no dia), não o último do dia
    expect(pendentes(r)).toEqual([['diferente', 'REM: BRUNO 1224180', '812310 - OUTRO NOME', 'Data diferente: 1 dia']]);
  });
  it('o repetido no extrato que está no razão do dia seguinte também é só a data', () => {
    const r = conferir([B(22, 3000, 'PIX RECEBIDO EVA'), B(22, 3000, 'PIX RECEBIDO EVA')], [R(22, 3000, 'a'), R(23, 3000, 'b')]);
    expect(pendentes(r).map(x => [x[0], x[3]])).toEqual([['diferente', 'Data diferente: 1 dia']]);
  });
  it('lançado duas vezes de verdade continua: sem sobra no banco, com sobra longe, ou com mais cópias que sobras', () => {
    const copia = { ok: 1, duplicado: 1 };
    expect(conferir([B(2, 5000, 'PIX X')], [R(2, 5000, 'a'), R(2, 5000, 'b')]).contagem).toMatchObject(copia);
    expect(conferir([B(2, 5000, 'PIX X'), B(12, 5000, 'PIX Y')], [R(2, 5000, 'a'), R(2, 5000, 'b')]).contagem).toMatchObject({ ...copia, faltando: 1 });
    expect(conferir([B(1, 5000, 'PIX Y'), B(2, 5000, 'PIX X')], [R(2, 5000, 'a'), R(2, 5000, 'b'), R(2, 5000, 'c')]).contagem).toMatchObject({ ...copia, diferente: 1, faltando: 0, amais: 0 });
  });
});

describe('o razão do Alterdata com a mesma saída lançada em contrapartidas diferentes (a 250, BB, 17/12/2026)', () => {
  // o histórico do razão é o nome da contrapartida; o texto do banco fica no complemento
  const R = (d: number, v: number, historico: string, conta: string, complemento = '') => ({ ...S(d, v, historico), conta, ...(complemento ? { complemento } : {}) });
  const duplicados = (r: ReturnType<typeof conferir>) => r.linhas.filter(x => x.situacao === 'duplicado').map(x => [x.ladoDuplicado, x.sistema?.historico]);

  it('DARF paga e estornada no banco: o INSS a Recolher a mais é lançamento em dobro, não "só no razão"', () => {
    const extrato = [B(31, -51308, 'Pagamento de DARF/RFB 13013 3941 RFB-PGTO DARF/SIST.DARA'), B(31, 51308, 'Estorno de Débito 13013 3941 RFB-PGTO DARF/SIST.DARA')];
    const razao = [
      R(31, 51308, 'Caixa', '10101', '13013 3941 Pagamento de DARF/RFB RFB-PGTO DARF/SISTDARA'),
      R(31, -51308, 'Caixa', '10101', '13013 3941 Estorno de Débito RFB-PGTO DARF/SISTDARA'),
      R(31, 51308, 'INSS a Recolher', '21607', '13013 3941 Pagamento de DARF/RFB RFB-PGTO DARF/SISTDARA'),
    ];
    const r = conferir(extrato, razao);
    expect(r.contagem).toMatchObject({ ok: 2, duplicado: 1, amais: 0, faltando: 0 });
    expect(duplicados(r)).toEqual([['sistema', 'INSS a Recolher']]);
  });

  it('a mesma saída na Caixa e em outra conta (mesmo texto do banco) é lançada duas vezes', () => {
    const r = conferir([B(28, -3832470, 'Pagto cartão crédito 13158 109995063')],
      [R(28, 3832470, 'Adiantamento de Clientes', '21701', '13158 109995063 Pagto cartão crédito'), R(28, 3832470, 'Caixa', '10101', '13158 109995063 Pagto cartão crédito')]);
    expect(r.contagem).toMatchObject({ ok: 1, duplicado: 1, amais: 0 });
  });

  it('a linha do razão sem histórico, do mesmo dia e valor de um Pix já conferido, é lançamento em dobro', () => {
    const r = conferir([B(10, -295067, 'Pix - Enviado 13105 71002 13:37 CEF MATRIZ')],
      [R(10, 295067, 'Caixa', '10101', '13105 71002 Pix - Enviado 10/07 13:37 CEF MATRIZ'), R(10, 295067, '(sem histórico)', '', 'Pagamento de FGTS referente 06/2026, conforme GFD quitada.')]);
    expect(r.contagem).toMatchObject({ ok: 1, duplicado: 1, amais: 0 });
    expect(duplicados(r)).toEqual([['sistema', '(sem histórico)']]);
  });

  it('qualquer linha a mais do mesmo dia e valor de um lançamento conferido é duplicado (o valor existe no extrato)', () => {
    const r = conferir([B(5, -1000, 'TARIFA PIX')], [R(5, 1000, 'Tarifa pix', '31303', 'TARIFA PIX'), R(5, 1000, 'Energia', '31101', 'Conta de luz')]);
    expect(r.contagem).toMatchObject({ ok: 1, duplicado: 1, amais: 0 });
  });
  it('sem o mesmo dia e valor no extrato, continua "só no razão"', () => {
    const r = conferir([B(5, -1000, 'TARIFA PIX')], [R(5, 1000, 'Tarifa pix', '31303', 'TARIFA PIX'), R(5, 2000, 'Energia', '31101', 'Conta de luz')]);
    expect(r.contagem).toMatchObject({ ok: 1, duplicado: 0, amais: 1 });
  });
});
