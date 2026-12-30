// As notas associadas às linhas do extrato (17/12/2026): associar, trocar, tirar e voltar do banco igual.
import { describe, expect, it } from 'vitest';
import { associarNota, chaveDaNota, documentoDoMes, linhasDasNotas, mesDoDocumento, mesmaNota, mesVazio, notaDaLinha, parcelasPagas, type NotaAssociada } from './index';

const nota: NotaAssociada = {
  chave: '31261212345678000199550010000077801000077806', numero: '7780', modelo: 'NF-e 55', empresa: 'ALFA LTDA', cnpj: '12345678000199',
  tipo: 'Venda', parcela: 1, parcelas: 1, valor: 850000, vencimento: '2026-11-02', em: '2026-12-17T10:00:00Z', por: 'Vitor',
};

describe('notas associadas', () => {
  it('associa, troca e tira a nota da linha', () => {
    let m = associarNota(mesVazio('2026-11'), 'b1', 'linha1', nota);
    expect(notaDaLinha(m, 'b1', 'linha1')?.numero).toBe('7780');
    m = associarNota(m, 'b1', 'linha1', { ...nota, numero: '7781' });
    expect(notaDaLinha(m, 'b1', 'linha1')?.numero).toBe('7781');
    expect(linhasDasNotas(m, 'b1').get(nota.chave + '|1')).toBe('linha1');
    m = associarNota(m, 'b1', 'linha1', null);
    expect(notaDaLinha(m, 'b1', 'linha1')).toBeNull();
    expect(notaDaLinha(m, 'b2', 'linha1')).toBeNull();
  });

  it('volta do banco igual, com as retenções; a nota sem chave não entra', () => {
    const comRet = { ...nota, tipo: 'Serviço tomado', retencoes: [{ imposto: 'ISS', valor: 4250 }] };
    const m = associarNota(mesVazio('2026-11'), 'b1', 'l1', comRet);
    const doc = documentoDoMes(m) as unknown as Record<string, unknown>;
    (doc.notas as Record<string, Record<string, unknown>>).b1.l2 = { numero: '1' };
    const lido = mesDoDocumento(doc, '2026-11');
    expect(notaDaLinha(lido, 'b1', 'l1')).toEqual(comRet);
    expect(notaDaLinha(lido, 'b1', 'l2')).toBeNull();
  });

  it('o comprovante volta do banco com a página e os juros', () => {
    const doc = { competencia: '2026-11', decisoes: {}, exportacoes: [], comprovantes: { b1: [{ id: 'c1', nome: 'a.pdf', data: '2026-11-02', valor: 100, favorecido: '', documento: '', tipo: 'pix', em: '', por: '', pagina: 2, juros: 150 }] } };
    const c = mesDoDocumento(doc, '2026-11').comprovantes!.b1[0];
    expect(c.pagina).toBe(2);
    expect(c.juros).toBe(150);
  });
});

describe('baixas das notas', () => {
  it('uma aba por tipo, só as linhas com nota', async () => {
    const XLSX = await import('xlsx');
    const { planilhaDasBaixas, quantasBaixas } = await import('./index');
    const linha = (chave: string, valor: number) => ({ chave, data: '2026-11-02', valor, historicoDoBanco: 'PIX ' + chave } as never);
    const linhas = [linha('l1', 850000), linha('l2', -120000), linha('l3', -5000)];
    const notas = { l1: nota, l2: { ...nota, tipo: 'Serviço tomado', numero: '55', valor: 125000, retencoes: [{ imposto: 'ISS', valor: 5000 }] } };
    expect(quantasBaixas(linhas, notas)).toBe(2);
    const wb = XLSX.read(planilhaDasBaixas(linhas, notas), { type: 'array' });
    expect(wb.SheetNames).toEqual(['NF-e saida', 'NFS-e tomado']);
    const tomado = XLSX.utils.sheet_to_json<(string | number)[]>(wb.Sheets['NFS-e tomado'], { header: 1 });
    expect(tomado[1][1]).toBe('55');
    expect(tomado[1][8]).toBe(1200);
    expect(String(tomado[1][13])).toContain('ISS 50,00');
  });
});

// Os achados da revisão de 17/12/2026 (NB-01, 02, 03, 04, 06 e 08). Notas e CNPJs de mentira.
describe('notas: a mesma parcela, outros meses e outras contas (17/12/2026)', () => {
  it('NB-01: a mesma parcela numa segunda linha sai da primeira (também de outra conta do mês)', async () => {
    const { quantasBaixas } = await import('./index');
    let m = associarNota(mesVazio('2026-11'), 'b1', 'l1', nota);
    m = associarNota(m, 'b1', 'l2', nota);
    expect(notaDaLinha(m, 'b1', 'l1')).toBeNull();
    expect(notaDaLinha(m, 'b1', 'l2')?.numero).toBe('7780');
    const linha = (chave: string) => ({ chave, data: '2026-11-02', valor: 850000, historicoDoBanco: '', situacao: 'conciliada' } as never);
    expect(quantasBaixas([linha('l1'), linha('l2')], m.notas!.b1)).toBe(1);
    // outra parcela da mesma nota fica onde está
    m = associarNota(m, 'b1', 'l3', { ...nota, parcela: 2, parcelas: 2 });
    expect(notaDaLinha(m, 'b1', 'l2')).not.toBeNull();
    m = associarNota(m, 'b2', 'x1', nota);
    expect(notaDaLinha(m, 'b1', 'l2')).toBeNull();
    expect(notaDaLinha(m, 'b2', 'x1')?.numero).toBe('7780');
  });

  it('NB-02: parcelasPagas acha a parcela paga em outro mês e em outra conta', () => {
    const outubro = associarNota(mesVazio('2026-10'), 'b1', 'l1', nota);
    const novembro = associarNota(associarNota(mesVazio('2026-11'), 'b2', 'x1', { ...nota, parcela: 2, parcelas: 2 }), 'b1', 'y1', { ...nota, chave: '99', numero: '1' });
    const pagas = parcelasPagas([novembro, outubro]);
    expect(pagas.achar(nota, 1)).toEqual([{ competencia: '2026-10', banco: 'b1', linha: 'l1', nota }]);
    expect(pagas.achar(nota, 2).map(p => p.banco + '/' + p.linha)).toEqual(['b2/x1']);
    expect(pagas.achar(nota, 3)).toEqual([]);
  });

  it('NB-03: a nota sem a chave de acesso casa pelo número e CNPJ; duas chaves diferentes não', () => {
    const semChave = { ...nota, chave: '7780|12345678000199' };
    const m = associarNota(associarNota(mesVazio('2026-11'), 'b1', 'l1', semChave), 'b1', 'l2', { ...nota, numero: '900', chave: '31261212345678000199550010000009001000009001' });
    const pagas = parcelasPagas([m]);
    // gravada sem a chave, achada pela nota com a chave (o SIEG baixou depois)
    expect(pagas.achar({ chave: nota.chave, numero: '7780', cnpj: '12.345.678/0001-99' }, 1).map(p => p.linha)).toEqual(['l1']);
    // gravada com a chave, achada pela nota do XML sem a chave (e com zeros à esquerda no número)
    expect(pagas.achar({ numero: '0900', cnpj: '12345678000199' }, 1).map(p => p.linha)).toEqual(['l2']);
    // a outra série: mesmo número e CNPJ, chave diferente
    expect(pagas.achar({ chave: '31261212345678000199550020000009001000009009', numero: '900', cnpj: '12345678000199' }, 1)).toEqual([]);
    // linhasDasNotas também responde pelo número e CNPJ (a tela das Notas procura assim a nota sem chave)
    expect(linhasDasNotas(associarNota(mesVazio('2026-11'), 'b1', 'l9', nota), 'b1').get('7780|12345678000199|1')).toBe('l9');
  });
});

// 30/12/2026: o fornecedor com a NF-e 500 e a NFS-e 500, e a NFS-e que reinicia a numeração no ano (a NFS-e vem sem chave de acesso)
describe('notas de mesmo número e fornecedor que são outras', () => {
  const nfe: NotaAssociada = { ...nota, chave: '500|12345678000199', numero: '500', tipo: 'Compra', valor: 100000, vencimento: '2026-12-10' };
  // como a tela gravava até aqui: a chave é só número|CNPJ
  const nfse: NotaAssociada = { ...nfe, modelo: 'NFS-e', tipo: 'Serviço tomado', valor: 25000 };
  const deJaneiro: NotaAssociada = { ...nfse, vencimento: '2027-01-10' };
  const daTela = (n: NotaAssociada) => ({ numero: n.numero, cnpj: n.cnpj, modelo: n.modelo, emissao: n.vencimento, total: n.valor, parcelas: [{}] });

  it('associar uma não tira a outra, e uma não dá a outra como paga', () => {
    let m = associarNota(mesVazio('2027-01'), 'b1', 'A', nfe);
    m = associarNota(m, 'b1', 'B', nfse);
    m = associarNota(m, 'b1', 'C', deJaneiro);
    expect(Object.keys(m.notas!.b1)).toEqual(['A', 'B', 'C']);
    const pagas = parcelasPagas([m]);
    expect([nfe, nfse, deJaneiro].map(n => pagas.achar(daTela(n), 1).map(p => p.linha))).toEqual([['A'], ['B'], ['C']]);
    expect(pagas.achar({ ...daTela(nfse), total: 30000 }, 1)).toEqual([]);
    expect(new Set(linhasDasNotas(m, 'b1').values())).toEqual(new Set(['A', 'B', 'C']));
  });

  it('a mesma NFS-e continua uma só, gravada no formato antigo ou no de hoje', () => {
    const m = associarNota(associarNota(mesVazio('2026-12'), 'b1', 'A', nfse), 'b1', 'B', { ...nfse, chave: chaveDaNota(daTela(nfse)) });
    expect(Object.keys(m.notas!.b1)).toEqual(['B']);
    expect(chaveDaNota(nfse)).toBe(chaveDaNota(daTela(nfse)));
    expect(chaveDaNota(nfse)).not.toBe(chaveDaNota(deJaneiro));
    // sem o modelo gravado, vale a regra de antes: o número e o CNPJ
    expect(mesmaNota({ ...nfse, modelo: '' }, daTela(nfe))).toBe(true);
  });
});

describe('baixas das notas: o que não é baixa normal (17/12/2026)', () => {
  const linha = (chave: string, valor: number, situacao = 'conciliada') => ({ chave, data: '2026-11-02', valor, historicoDoBanco: 'PIX ' + chave, situacao } as never);

  it('NB-08: a linha Fora não entra; a No razão entra', async () => {
    const XLSX = await import('xlsx');
    const { planilhaDasBaixas, quantasBaixas } = await import('./index');
    const linhas = [linha('l1', 850000, 'ignorada'), linha('l2', 850000, 'no-razao')];
    const notas = { l1: nota, l2: { ...nota, numero: '7790' } };
    expect(quantasBaixas(linhas, notas)).toBe(1);
    const saida = XLSX.utils.sheet_to_json<(string | number)[]>(XLSX.read(planilhaDasBaixas(linhas, notas), { type: 'array' }).Sheets['NF-e saida'], { header: 1 });
    expect(saida.slice(1).map(r => r[1])).toEqual(['7790']);
  });

  it('NB-06: a parcela paga em parte e o sentido trocado saem marcados, com a diferença', async () => {
    const XLSX = await import('xlsx');
    const { planilhaDasBaixas } = await import('./index');
    const compra = { ...nota, tipo: 'Compra', numero: '10', valor: 100000 };
    const linhas = [linha('l1', -30000), linha('l2', 40000), linha('l3', -100000)];
    const notas = { l1: compra, l2: { ...compra, numero: '11' }, l3: { ...compra, numero: '12' } };
    const ent = XLSX.utils.sheet_to_json<(string | number)[]>(XLSX.read(planilhaDasBaixas(linhas, notas), { type: 'array' }).Sheets['NF-e entrada'], { header: 1 });
    expect(ent[0].slice(15)).toEqual(['Diferença', 'Observação']);
    const por = Object.fromEntries(ent.slice(1).map(r => [r[1], r]));
    expect(por['10'][15]).toBe(-700);
    expect(String(por['10'][16])).toContain('Paga em parte');
    expect(String(por['11'][16])).toContain('Sentido trocado');
    expect(por['12'][16] ?? '').toBe('');
  });

  it('NB-04: o CT-e sai em abas próprias, não nas de NF-e', async () => {
    const XLSX = await import('xlsx');
    const { planilhaDasBaixas } = await import('./index');
    const linhas = [linha('l1', -20000), linha('l2', 30000)];
    const notas = { l1: { ...nota, tipo: 'Compra', modelo: 'CT-e', valor: 20000 }, l2: { ...nota, tipo: 'Venda', modelo: 'CT-e', valor: 30000 } };
    expect(XLSX.read(planilhaDasBaixas(linhas, notas), { type: 'array' }).SheetNames).toEqual(['CT-e tomado', 'CT-e prestado']);
  });
});
