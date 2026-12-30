import { describe, expect, it } from 'vitest';
import type { ItemDoXml, NotaDoSieg, NotasSieg } from './index';
import { creditosDoMes, icmsDoMes, irpjCsll, mesesDoTrimestre, pisCofins, receitaParaIrpj, receitasDoMes, temImpostosNoXml } from './lucro';

const eu = { doc: '11222333000181', nome: 'EU' };
const outro = { doc: '44555666000172', nome: 'OUTRO' };
const x: NotasSieg = {
  codigo: '1', competencia: '2026-09', em: '', pasta: '', arquivos: 0, novos: 0, resumo: 2,
  emitidas: [
    { tipo: 'NF-e', chave: 'A', numero: '1', serie: '1', data: '', emitente: eu, destinatario: outro, valor: 1500, itens: [
      { ncm: '21069090', cfop: '5102', cst: '000', cest: '', valor: 1000, icms: 180, cstPis: '01' },
      { ncm: '22021000', cfop: '5405', cst: '060', cest: '', valor: 500, cstPis: '04' },
    ] },
    { tipo: 'NF-e', chave: 'B', numero: '2', serie: '1', data: '', emitente: eu, destinatario: outro, valor: 100, itens: [
      { ncm: '21069090', cfop: '1202', cst: '000', cest: '', valor: 100, icms: 18 },
    ] },
    { tipo: 'NF-e', chave: 'C', numero: '3', serie: '1', data: '', emitente: eu, destinatario: outro, valor: 900, cancelada: true, itens: [
      { ncm: '21069090', cfop: '5102', cst: '000', cest: '', valor: 900, icms: 162 },
    ] },
    { tipo: 'NFS-e', chave: '', numero: '7', serie: '', data: '', emitente: eu, destinatario: outro, valor: 2000, retencoes: [{ imposto: 'IRRF', valor: 30 }, { imposto: 'CSLL', valor: 20 }, { imposto: 'PIS', valor: 13 }, { imposto: 'COFINS', valor: 60 }] },
  ],
  recebidas: [
    { tipo: 'NF-e', chave: 'D', numero: '9', serie: '1', data: '', emitente: outro, destinatario: eu, valor: 800, itens: [
      { ncm: '21069090', cfop: '6102', cst: '000', cest: '', valor: 600, icms: 72 },
      { ncm: '30049099', cfop: '6102', cst: '000', cest: '', valor: 200 },
    ] },
    { tipo: 'CT-e', chave: 'E', numero: '5', serie: '1', data: '', emitente: outro, destinatario: eu, valor: 50 },
  ],
};

describe('o Presumido e o Real pelos XMLs (13/10/2026)', () => {
  it('a receita do mês: vendas, devoluções, sem PIS/COFINS, ICMS destacado, serviços e retidos', () => {
    const r = receitasDoMes(x);
    expect(r).toEqual({ mercadorias: 1500, devolucoes: 100, semPisCofins: 500, icmsDestacado: 180, servicos: 2000, retidos: { irrf: 30, csll: 20, pis: 13, cofins: 60 } });
    expect(temImpostosNoXml(x)).toBe(true);
    expect(temImpostosNoXml({ ...x, resumo: undefined })).toBe(false);
  });
  it('PIS/COFINS: cumulativo no Presumido; no Real, com os créditos das compras (sem monofásico e sem ICMS) e dos fretes', () => {
    const r = receitasDoMes(x);
    // base = 1500 − 100 − 500 − 180 + 2000 = 2720
    const p = pisCofins('Presumido', r);
    expect(p.base).toBe(2720);
    expect(p.debito).toEqual({ pis: 17.68, cofins: 81.6 });
    expect(p.aPagar).toEqual({ pis: 4.68, cofins: 21.6 });
    const c = creditosDoMes(x);
    expect(c).toEqual({ compras: 528, monofasicos: 200, fretes: 50, base: 578 });
    const real = pisCofins('Real', r, c);
    expect(real.debito).toEqual({ pis: 44.88, cofins: 206.72 });
    expect(real.credito).toEqual({ pis: 9.54, cofins: 43.93 });
    expect(real.aPagar).toEqual({ pis: 22.34, cofins: 102.79 });
  });
  it('ICMS: débitos das saídas, créditos das compras e das devoluções, menos o saldo anterior', () => {
    const i = icmsDoMes(x, 10);
    expect(i).toMatchObject({ debitos: 180, creditos: 90, saldoAnterior: 10, aPagar: 80, saldoCredor: 0, notasDeCompra: 1 });
    expect(icmsDoMes(x, 200).saldoCredor).toBe(110);
  });
  it('IRPJ/CSLL do trimestre: presunção, adicional acima de R$ 60 mil, retidos e cotas', () => {
    const m = (c: string, merc: number, serv: number) => ({ competencia: c, mercadorias: merc, servicos: serv, irrf: 100, csll: 50 });
    const t = irpjCsll([m('2026-07', 300000, 50000), m('2026-08', 300000, 50000), m('2026-09', 300000, 50000)], { mercadorias: 'comercio', servicos: 'servicos' });
    // base IRPJ = 900000 × 8% + 150000 × 32% = 120000; CSLL = 900000 × 12% + 150000 × 32% = 156000
    expect(t.base).toEqual({ irpj: 120000, csll: 156000 });
    expect([t.irpj, t.adicional, t.csll]).toEqual([18000, 6000, 14040]);
    expect(t.aPagar).toEqual({ irpj: 23700, csll: 13890 });
    expect(t.cotas).toEqual({ irpj: 3, csll: 3 });
    expect(t.acimaDaLc224).toBe(false);
    expect(receitaParaIrpj('2026-09', receitasDoMes(x))).toEqual({ competencia: '2026-09', mercadorias: 1400, servicos: 2000, irrf: 30, csll: 20 });
    expect(mesesDoTrimestre('2026-09')).toEqual(['2026-07', '2026-08', '2026-09']);
    expect(mesesDoTrimestre('2026-10')).toEqual([]);
  });
});

describe('o combustível e o desconto na receita do Presumido e do Real (30/12/2026)', () => {
  const nota = (itens: ItemDoXml[], extra: Partial<NotaDoSieg> = {}): NotaDoSieg => ({ tipo: 'NF-e', chave: '', numero: '1', serie: '1', data: '', emitente: eu, destinatario: outro, valor: 0, itens, ...extra });
  const it2 = (cfop: string, valor: number, extra: Partial<ItemDoXml> = {}): ItemDoXml => ({ ncm: '73110000', cfop, cst: '000', cest: '', valor, ...extra });
  const gas = (cfop: string, valor: number, extra: Partial<ItemDoXml> = {}) => it2(cfop, valor, { ncm: '27111910', cst: '061', ...extra });
  const mes = (emitidas: NotaDoSieg[], recebidas: NotaDoSieg[] = [], resumo = 7): NotasSieg => ({ ...x, resumo, emitidas, recebidas });

  it('a venda de combustível entra na receita do IRPJ/CSLL e fica fora da base do PIS/COFINS', () => {
    const r = receitasDoMes(mes([nota([gas('5656', 10000, { cstPis: '04' }), it2('5102', 500, { cstPis: '01' })])]));
    expect(r).toMatchObject({ mercadorias: 10500, semPisCofins: 10000 });
    expect(pisCofins('Presumido', r).base).toBe(500);
    const i = irpjCsll([receitaParaIrpj('2026-12', r)], { mercadorias: 'combustivel', servicos: 'servicos' });
    expect(i.base).toEqual({ irpj: 168, csll: 1260 });
  });
  it('a devolução de combustível sai da receita, e a de item sem PIS/COFINS não derruba a base dos outros', () => {
    const r = receitasDoMes(mes([nota([gas('5656', 1000, { cstPis: '04' }), it2('5102', 500, { cstPis: '01' })]), nota([gas('1662', 100, { cstPis: '98' })])],
      [nota([gas('5661', 200, { cstPis: '49' })]), nota([gas('5659', 999)])]));
    expect(r).toMatchObject({ mercadorias: 1500, devolucoes: 300, semPisCofins: 700 });
    expect(pisCofins('Presumido', r).base).toBe(500);
    expect(receitaParaIrpj('2026-12', r).mercadorias).toBe(1200);
  });
  it('a devolução de item com PIS/COFINS continua saindo da base; o CST da nota manda, e o genérico deixa com o NCM', () => {
    const base = (extra: Partial<ItemDoXml>) => pisCofins('Presumido', receitasDoMes(mes([nota([it2('5102', 1000, { cstPis: '01' }), it2('1202', 100, extra)])]))).base;
    expect(base({ cstPis: '01' })).toBe(900);
    expect(base({ cstPis: '70' })).toBe(900);
    expect(base({ ncm: '40111000', cstPis: '50' })).toBe(900);
    expect(base({ ncm: '40111000', cstPis: '98' })).toBe(1000);
    expect(base({ cstPis: '73' })).toBe(1000);
  });
  it('com o CST genérico na devolução, vale como a empresa vendeu o mesmo NCM no mês, e não a lista dos NCMs', () => {
    const base = (venda: ItemDoXml[], volta: ItemDoXml) => pisCofins('Presumido', receitasDoMes(mes([nota([it2('5102', 1000, { cstPis: '01' }), ...venda])], [nota([volta])]))).base;
    // o fio elétrico (8544, na lista das autopeças) vendido com PIS/COFINS: a devolução sai da base
    expect(base([it2('5102', 500, { ncm: '85444900', cstPis: '01' })], it2('5202', 100, { ncm: '85444900', cstPis: '49' }))).toBe(1400);
    // o arroz (alíquota zero, fora da lista): a devolução não derruba a base dos outros
    expect(base([it2('5102', 500, { ncm: '10063021', cstPis: '06' })], it2('5202', 100, { ncm: '10063021', cstPis: '98' }))).toBe(1000);
    // vendido dos dois jeitos: a lista
    const dois = [it2('5102', 500, { ncm: '40111000', cstPis: '01' }), it2('5102', 500, { ncm: '40111000', cstPis: '04' })];
    expect(base(dois, it2('5202', 100, { ncm: '40111000', cstPis: '99' }))).toBe(1500);
  });
  it('a compra de combustível continua sem crédito de PIS/COFINS e de ICMS', () => {
    const m = mes([], [nota([gas('5655', 1000, { icms: 180 }), it2('5656', 300, { icms: 54 })]), nota([gas('5661', 200, { icms: 36 })])]);
    expect(creditosDoMes(m)).toEqual({ compras: 0, monofasicos: 0, fretes: 0, base: 0 });
    expect(icmsDoMes(m)).toMatchObject({ creditos: 0, notasDeCompra: 0 });
  });
  it('o desconto sai da venda, da devolução, da parte sem PIS/COFINS e da compra; o frete cobrado soma', () => {
    const m = mes([nota([it2('5102', 1000, { cstPis: '01', desp: -100 }), it2('5102', 200, { cstPis: '04', desp: -20 }), it2('5102', 50, { cstPis: '01', desp: 5 })]), nota([it2('1202', 100, { cstPis: '01', desp: -10 })])],
      [nota([it2('6102', 600, { icms: 72, desp: -50 }), it2('6102', 100, { ncm: '40111000', desp: -10 })])]);
    const r = receitasDoMes(m);
    expect(r).toMatchObject({ mercadorias: 1135, devolucoes: 90, semPisCofins: 180 });
    expect(pisCofins('Presumido', r).base).toBe(865);
    expect(creditosDoMes(m)).toMatchObject({ compras: 478, monofasicos: 90 });
  });
  it('o resumo antigo reparte o desconto da nota', () => {
    const m = mes([nota([it2('5102', 1000)], { desconto: 100 })], [nota([it2('6102', 600)], { desconto: 60 })], 3);
    expect(receitasDoMes(m).mercadorias).toBe(900);
    expect(creditosDoMes(m).compras).toBe(540);
  });
});
