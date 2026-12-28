import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { cruzar, historicoInteiro, idDaNota, jaExportadas, lancamentosDe, lerPlanilhaDoAegro, montarMes, numeroDaNota, numerosDaNota, paraImportar, type BaseDoAlterdata, type DecisaoDaNota, type NotaDoAlterdata } from '.';

// tudo fictício: o repositório é público
const A = '11111111000111', B = '22222222000122', C = '33333333000133';
const dia = (d: number) => Date.UTC(2026, 10, d) / 86400000 + 25569;
const AG = 'EM - Brazilian Forestry, CC - Produção, BU - Eucalipto - BF, LC - Sede';
type L = [string, string, string, number, string?, string?];
function planilha(contas: L[], extrato: (L | [string, string, string, number, string, string, string])[] = []): Uint8Array {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[], [null, 'Base'], [],
    [null, 'Data', 'Fornecedor', 'Produtor', 'Nota Fiscal', 'Item', 'Categoria Financeira', 'Descrição', 'Agrupadores', 'Valor Líquido (R$)'],
    ...contas.map(([f, n, cat, v, ag, desc]) => [null, dia(5), f, null, n, 'ITEM', cat, desc || '', ag || AG, -v])]), 'contas');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['Data Lançamento', 'Fornecedor', 'Nota Fiscal', 'Documento Fornecedor(CNPJ/CPF)', 'Categoria Financeira', 'Agrupadores', 'Descrição', 'Produtos', 'Saída'],
    ...extrato.map(([f, n, cat, v, ag, desc, doc]) => [dia(5), f, n, doc, cat, ag || AG, desc || '', 'ITEM', v])]), 'extrato');
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}
const nota = (x: Partial<NotaDoAlterdata>): NotaDoAlterdata => ({ e: 413, t: 'NF', f: A, n: '10', s: '1', em: '2026-11-04', en: '2026-11-05', v: 100, cf: '1556', d: '', c: '', k: 'sem lancamento', ...x });
const base: BaseDoAlterdata = {
  planos: { 413: '413', 417: '413', 418: '413' },
  contas: [['413', '4501', '4.1', 'Pecas e acessorios', 1], ['413', '4487', '4.2', 'Combustiveis e lubrificantes', 1], ['413', '10587', '1.2', 'Obra em andamento', 1]],
  historico: [[413, A, 'NF', '4501', 5, 500, '2026-10-01'], [413, B, 'NF', '4501', 1, 10, '2026-10-01'], [413, B, 'NF', '10587', 1, 10, '2026-10-01']],
  fornecedores: [['413', A, '900', 5], ['413', B, '901', 2]], nomes: [[C, 'FORNECEDOR C LTDA']],
};
const PECAS = '4.1.6.1 Manutenção de Máquinas';
const mes = (notas: NotaDoAlterdata[], bytes: Uint8Array, decisoes: Record<string, DecisaoDaNota> = {}, anteriores: NotaDoAlterdata[] = []) => montarMes({ notas, anteriores, base, planilha: lerPlanilhaDoAegro(bytes).linhas, decisoes });

describe('a planilha do Aegro', () => {
  it('lê o número da nota de vários jeitos', () => {
    expect(['NF13', '0065', '65-1', 'NF: 007'].map(numeroDaNota)).toEqual(['13', '65', '65', '7']);
    expect(['RECIBO', 'AGUARDANDO NF', 'MÊS 11/2026', null, '8977 174157'].map(numeroDaNota)).toEqual(['', '', '', '', '']);
  });
  it('só guarda compra: salário, benefício sem nota, funcionário e imposto ficam de fora', () => {
    const p = lerPlanilhaDoAegro(planilha([
      ['LOJA A - COD: 1', '10', PECAS, 100], ['FULANO', 'MÊS 11/2026', '4.1.8.1 Salários - Produção', 2000], ['FULANO', 'RECIBO', '4.1.8.27 Benefícios funcionários', 50],
      ['BELTRANO - func.', '3', PECAS, 10], ['RECEITA', 'DARF', '3.2.1.3 PIS', 10],
    ]));
    expect(p.competencia).toBe('2026-11');
    expect(p.linhas.map(l => [l.fornecedor, l.nota, l.valor, l.empresa, l.local])).toEqual([['LOJA A', '10', 100, 'Brazilian Forestry', 'Sede']]);
    expect(JSON.stringify(p)).not.toMatch(/FULANO|BELTRANO/);
  });
  it('divide o valor quando a linha tem mais de uma categoria', () => {
    const p = lerPlanilhaDoAegro(planilha([], [['LOJA A', '10', '4.1.1.7 Inseticida (25,0%), 4.1.1.6 Herbicida (75,0%)', 200, '', '', A]]));
    expect(p.linhas[0].categorias).toEqual([{ nome: '4.1.1.7 Inseticida', valor: 50 }, { nome: '4.1.1.6 Herbicida', valor: 150 }]);
  });
  it('recusa outra planilha', () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['a']]), 'x');
    expect(() => lerPlanilhaDoAegro(new Uint8Array(XLSX.write(wb, { type: 'array' }) as ArrayBuffer))).toThrow(/Aegro/);
  });
});

describe('o cruzamento', () => {
  it('o número da NFS-e nacional vem com o ano na frente', () => {
    expect(numerosDaNota('002600000001196')).toEqual(['1196', '2600000001196']);
    expect(numerosDaNota('000010')).toEqual(['10']);
  });
  it('acha pelo número e CNPJ, pela linha sem número e não chuta entre duas iguais', () => {
    const ls = lerPlanilhaDoAegro(planilha([['LOJA A', '10', PECAS, 100], ['LOJA B', 'AGUARDANDO NF', PECAS, 70], ['POSTO C', '1', PECAS, 50], ['POSTO C', '2', PECAS, 50]],
      [['LOJA A', '10', PECAS, 100, '', '', A], ['LOJA B', 'AGUARDANDO NF', PECAS, 70, '', '', B], ['POSTO C', '3', PECAS, 9, '', '', C]])).linhas;
    const ns = [nota({}), nota({ f: B, n: '55', v: 70 }), nota({ f: C, n: '99', v: 50 })];
    const r = cruzar(ns, ls);
    expect(ns.map(n => r.get(idDaNota(n))?.como)).toEqual(['numero', 'parecida', 'fora']);
  });
});

describe('o mês', () => {
  const uma = planilha([['LOJA A', '10', PECAS, 100]], [['LOJA A', '10', PECAS, 100, '', '', A]]);
  it('a nota do fornecedor de sempre sai segura, com as duas contas', () => {
    const [c] = mes([nota({})], uma).compras;
    expect([c.situacao, c.debito, c.credito, c.sugestao.certeza, c.motivos]).toEqual(['segura', '4501', '900', 'alta', []]);
  });
  it('valor alto, valor diferente, empresa trocada e fornecedor sem conta pedem para revisar', () => {
    const m = (n: Partial<NotaDoAlterdata>) => mes([nota(n)], uma).compras[0];
    expect(m({ v: 20000 }).motivos).toEqual(['Na planilha, o valor é 100,00', 'Valor alto']);
    expect(m({ e: 417 }).motivos).toContain('Na planilha, a empresa é Brazilian Forestry');
    expect(m({ f: C, n: '7' }).motivos).toEqual(['Sem conta de débito', 'Fornecedor sem conta no Alterdata']);
    expect(m({ cf: '1407+1922' }).situacao).toBe('revisar');
  });
  it('só importa a conferida, com a conta trocada à mão, e ela não sai duas vezes', () => {
    const n = nota({}), id = idDaNota(n);
    expect(paraImportar(mes([n], uma).compras, 413)).toHaveLength(0);
    const ok = mes([n], uma, { [id]: { d: '4487', ok: true } }).compras;
    expect(ok[0].alterada).toBe(true);
    expect(lancamentosDe(paraImportar(ok, 413))).toEqual([{ automatico: '', data: '05/11/2026', debito: '4487', credito: '900', codHistorico: '', valor: 100, documento: '10', historico: 'Pela compra conf. nota fiscal nº 10-11.111.111/0001-11-LOJA A' }]);
    expect(paraImportar(mes([n], uma, { [id]: { ok: true, saiu: '2026-12-08T10:00:00Z' } }).compras, 413)).toHaveLength(0);
  });
  it('a nota já lançada e a empresa da integração nunca entram na importação', () => {
    const lancada = nota({ d: '4501+4487', c: '900' }), online = nota({ e: 417 });
    const cs = mes([lancada, online], uma, { [idDaNota(lancada)]: { ok: true }, [idDaNota(online)]: { d: '4501', c: '900', ok: true } }).compras;
    expect(cs.map(c => c.situacao)).toEqual(['lancada', 'conferida']);
    expect([...paraImportar(cs, 413), ...paraImportar(cs, 417)]).toHaveLength(0);
  });
  it('sem conta, o ok não basta; a conferida sem conta continua para revisar', () => {
    const n = nota({ f: C, n: '7' });
    expect(mes([n], uma, { [idDaNota(n)]: { ok: true } }).compras[0].situacao).toBe('revisar');
  });
  it('o histórico: o padrão da conta, só o complemento no texto, a placa e o que foi digitado', () => {
    const comHist: BaseDoAlterdata = { ...base,
      historicos: [['', '00066', 'Pelas peças conf nota fiscal nº'], ['', '00061', 'Pelo combustível conf nota fiscal'], ['', '00044', 'Conf. nota ? de'], ['', '00122', 'Pagamento de honorários'], ['', '000458', 'Outro']],
      usoHistorico: [[413, 'NF', '4501', '00044', 90], [413, 'NF', '4501', '00122', 80], [413, 'NF', '4501', '00066', 5], [413, 'NF', '4487', '00061', 9]], histFornecedor: [[413, A, 'NF', '00066', 5]] };
    const p = lerPlanilhaDoAegro(planilha([['LOJA A', '10', PECAS, 100, AG, 'REFERENTE ABASTECIMENTO ABC1D23']], [['LOJA A', '10', PECAS, 100, '', '', A]])).linhas;
    const n = nota({}), id = idDaNota(n);
    const com = (d: DecisaoDaNota) => montarMes({ notas: [n], anteriores: [], base: comHist, planilha: p, decisoes: { [id]: d } });
    const c = com({}).compras[0];
    expect([c.codHistorico, c.historico]).toEqual(['66', '10-11.111.111/0001-11-LOJA A ABC1D23']);
    expect(historicoInteiro(com({}).memoria.textoDoHistorico(c.codHistorico), c.historico)).toBe('Pelas peças conf nota fiscal nº 10-11.111.111/0001-11-LOJA A ABC1D23');
    expect(com({ d: '4487' }).compras[0].codHistorico).toBe('61');
    const [x] = lancamentosDe(com({ h: '', x: 'Texto meu', n: '99', dt: '2026-11-30', ok: true }).compras);
    expect([x.codHistorico, x.historico, x.documento, x.data]).toEqual(['', 'Texto meu', '99', '30/11/2026']);
    expect(com({}).memoria.historicos(413).map(h => h.codigo)).not.toContain('458');
  });
  it('a que já saiu se baixa de novo: a empresa inteira ou um arquivo só', () => {
    const a = nota({}), b = nota({ f: B, n: '20', v: 7 });
    const r = jaExportadas(mes([a, b], uma, { [idDaNota(a)]: { d: '4501', c: '900', ok: true, saiu: '2026-12-08T18:04:00Z' }, [idDaNota(b)]: { d: '4501', c: '901', ok: true, saiu: '2026-12-08T18:20:00Z' } }).compras);
    expect(r.map(e => [e.empresa, e.compras.length, e.lotes.map(l => l.compras[0].documento)])).toEqual([[413, 2, ['20', '10']]]);
  });
  it('mostra o que só está na planilha', () => {
    const p = planilha([['LOJA A', '10', PECAS, 100], ['LOJA B', '20', PECAS, 5], ['LOJA B', 'BOLETO', PECAS, 6], ['LOJA B', '21', PECAS, 7, 'EM - Zelo Agroindustrias Ltda']], [['LOJA A', '10', PECAS, 100, '', '', A]]);
    expect(mes([nota({})], p).soNaPlanilha.map(s => s.situacao)).toEqual(['Não está no Fiscal', 'Sem número de nota', 'A Zelo não está no Alterdata']);
  });
});

describe('fornecedor com CNPJ com letras (desde 31/07/2026)', () => {
  it('a nota acha a linha do extrato pelo CNPJ, e o histórico sai com a máscara', () => {
    const f = '12ABC34501DE35';
    const bytes = planilha([], [['POSTO D', 'NF 10', PECAS, 100, '', '', '12.ABC.345/01DE-35']]);
    const linhas = lerPlanilhaDoAegro(bytes).linhas;
    expect(linhas[0].cnpjs).toEqual([f]);
    const n = nota({ f });
    expect([...cruzar([n], linhas).values()][0].como).toBe('numero');
    expect(mes([n], bytes).compras[0].historico).toContain('12.ABC.345/01DE-35');
  });
});
