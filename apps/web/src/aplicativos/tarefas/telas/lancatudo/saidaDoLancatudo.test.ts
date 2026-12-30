// 17/12/2026: as travas e o recorte da saída do Infinitus (F1 o código do banco inválido, F2 só as linhas novas, F3 o
// participante de cada lançamento, a ponta do mês). Dados fictícios.
import { creditor, lancatudo as lt, sci } from '@nads/core';
import { describe, expect, it } from 'vitest';
import { chavesQueForamAoSci, datasDoLote, motivoParaNaoExportar, participantesDosLancamentos, saidaParaOSistema, textoDoQueFaltaNoCadastro } from './saidaDoLancatudo';

const linha = (chave: string, extra: Partial<lt.LinhaDoRegistro> = {}): lt.LinhaDoRegistro => ({
  chave, data: '2026-12-03', valor: -10000, historicoDoBanco: 'PIX ENVIADO FULANO', historico: 'Pagamento', codHistorico: '', documento: '',
  contaDoBanco: '100', conta: '200', nomeDaConta: 'Fornecedor', origem: 'pessoa', situacao: 'conciliada', ...extra,
});

const base = { pronto: true, contaDoBanco: '100', problemaDoBanco: null, rotuloDoBanco: 'Sicoob 123', pendentes: 0, sugeridas: 0, paraExportar: 3, rotuloDoMes: 'Dezembro de 2026' };

describe('motivoParaNaoExportar', () => {
  it('F1: o código do banco fora do plano ou sintético trava e diz para trocar', () => {
    const m = motivoParaNaoExportar({ ...base, problemaDoBanco: 'A conta 100 é de título (sintética): não recebe lançamento' });
    expect(m).toContain('sintética');
    expect(m).toMatch(/troque o código/i);
    expect(m).toContain('Cadastro');
  });
  it('PC-2 (17/12/2026): no minimum não manda trocar no Cadastro (o código do SCI não fica lá)', () => {
    const m = motivoParaNaoExportar({ ...base, noSci: true, problemaDoBanco: 'A conta 100 não está no plano.' });
    expect(m).toMatch(/troque o código no aviso em cima\.$/);
    expect(m).not.toContain('Cadastro');
  });
  it('sem o código continua com o aviso antigo', () => {
    expect(motivoParaNaoExportar({ ...base, contaDoBanco: '' })).toContain('Falta o código contábil da conta Sicoob 123');
  });
  it('a ponta do PDF de outro mês trava enquanto for só ela', () => {
    expect(motivoParaNaoExportar({ ...base, ponta: '2026-12-04' })).toBe('O extrato de dezembro de 2026 é só o fim do PDF de outro mês (até 04/12): importe o extrato do mês no Extrator.');
  });
  it('tudo certo: sem motivo', () => {
    expect(motivoParaNaoExportar(base)).toBe('');
  });
});

describe('saidaParaOSistema (F2)', () => {
  const linhas = [linha('a'), linha('b'), linha('c')];
  it('sem exportação: vão todas, sem aviso', () => {
    const s = saidaParaOSistema(lt.mesVazio('2026-12'), 'sicoob', 'alterdata', linhas);
    expect(s.novas.map(l => l.chave)).toEqual(['a', 'b', 'c']);
    expect(s.aviso).toBe('');
    expect(s.motivo).toBe('');
  });
  it('2 já foram ao Alterdata: vai só a nova, com o aviso; o SCI não conta', () => {
    let m = lt.registrarExportacao(lt.mesVazio('2026-12'), { em: '2026-12-10T13:00:00.000Z', por: 'Ana', banco: 'sicoob', quantidade: 2, destino: 'arquivo', chaves: ['a', 'b'] });
    m = lt.registrarExportacao(m, { em: '2026-12-11T13:00:00.000Z', por: 'Ana', banco: 'sicoob', quantidade: 1, destino: 'sci', chaves: ['c'] });
    const s = saidaParaOSistema(m, 'sicoob', 'alterdata', linhas);
    expect(s.novas.map(l => l.chave)).toEqual(['c']);
    expect(s.aviso).toBe('2 já foram para o Alterdata em 10/12; vai só a nova');
    const sci = saidaParaOSistema(m, 'sicoob', 'sci', linhas);
    expect(sci.novas.map(l => l.chave)).toEqual(['a', 'b']);
  });
  it('tudo já foi: trava com o motivo', () => {
    const m = lt.registrarExportacao(lt.mesVazio('2026-12'), { em: '2026-12-10T13:00:00.000Z', por: 'Ana', banco: 'sicoob', quantidade: 3, destino: 'alterdata', chaves: ['a', 'b', 'c'] });
    const s = saidaParaOSistema(m, 'sicoob', 'alterdata', linhas);
    expect(s.novas).toEqual([]);
    expect(s.motivo).toBe('Tudo deste mês já foi para o Alterdata em 10/12.');
  });
});

// 30/12/2026: a releitura do extrato muda o texto da linha, a chave muda junto e a linha já exportada volta como nova
describe('a exportada que mudou no extrato', () => {
  const foram = (...chaves: string[]) => lt.registrarExportacao(lt.mesVazio('2026-12'), { em: '2026-12-10T13:00:00.000Z', por: 'Ana', banco: 'sicoob', quantidade: chaves.length, destino: 'arquivo', chaves });
  it('avisa antes de exportar, junto das que já foram ou sozinho', () => {
    const agora = [linha('a'), linha('b2')];
    expect(saidaParaOSistema(foram('a', 'b'), 'sicoob', 'alterdata', agora, agora).aviso)
      .toBe('1 já foi para o Alterdata em 10/12; vai só a nova; 1 já exportada mudou no extrato: confira se não está entre as novas');
    const todasMudaram = [linha('a2'), linha('b2')];
    const s = saidaParaOSistema(foram('a', 'b'), 'sicoob', 'alterdata', todasMudaram, todasMudaram);
    expect(s.aviso).toBe('2 já exportadas mudaram no extrato: confira se não estão entre as novas');
    // só avisa: as novas continuam saindo
    expect(s.novas.map(l => l.chave)).toEqual(['a2', 'b2']);
    expect(s.motivo).toBe('');
  });
  it('a exportada que foi tirada ou já está no razão continua no extrato: sem aviso', () => {
    const todas = [linha('a'), linha('b', { situacao: 'no-razao' }), linha('c')];
    expect(saidaParaOSistema(foram('a', 'b'), 'sicoob', 'alterdata', [todas[0], todas[2]], todas).aviso).toBe('1 já foi para o Alterdata em 10/12; vai só a nova');
  });
  it('sem linha nova, ou exportada para o outro sistema: sem aviso', () => {
    expect(saidaParaOSistema(foram('a', 'b'), 'sicoob', 'alterdata', [linha('a')], [linha('a')]).aviso).toBe('');
    expect(saidaParaOSistema(foram('a', 'b'), 'sicoob', 'sci', [linha('a')], [linha('a')]).aviso).toBe('');
  });
});

describe('participantesDosLancamentos (F3)', () => {
  it('um por lançamento, na ordem do .xls: o do comprovante, senão o do histórico (nunca o da empresa)', () => {
    const ls = [
      linha('a', { comprovante: { id: 'c1', nome: 'x.pdf', favorecido: 'FULANO', documento: '11222333000181', tipo: 'pix' } }),
      linha('b', { historicoDoBanco: 'PIX ENVIADO 11.444.777/0001-61', partidas: [{ tipo: 'juros', conta: '300', valor: 100 }] }),
      linha('c', { historicoDoBanco: 'TED PROPRIA 11.222.333/0001-81' }),
    ];
    const ps = participantesDosLancamentos(ls, '11222333000181');
    expect(ps).toHaveLength(ls.flatMap(lt.lancamentosDaLinha).length);
    expect(ps).toEqual(['11222333000181', '11444777000161', '11444777000161', '']);
  });
});

// 17/12/2026 (revisão): os achados do revisor da tela
describe('revisão de 17/12/2026', () => {
  it('a data de "já foram em dd/mm" é a de Brasília (a exportação das 22h não vira o dia seguinte)', () => {
    // 11/12 01:30 UTC = 10/12 22:30 em Brasília
    const m = lt.registrarExportacao(lt.mesVazio('2026-12'), { em: '2026-12-11T01:30:00.000Z', por: 'Ana', banco: 'sicoob', quantidade: 3, destino: 'arquivo', chaves: ['a', 'b', 'c'] });
    expect(saidaParaOSistema(m, 'sicoob', 'alterdata', [linha('a'), linha('b'), linha('c')]).motivo).toBe('Tudo deste mês já foi para o Alterdata em 10/12.');
  });

  it('a linha mexida depois de ir não sai de novo, mas a tela avisa', () => {
    let m = lt.registrarExportacao(lt.mesVazio('2026-12'), { em: '2026-12-10T13:00:00.000Z', por: 'Ana', banco: 'sicoob', quantidade: 2, destino: 'arquivo', chaves: ['a', 'b'] });
    // a conta da 'b' trocada depois da exportação
    m = { ...m, decisoes: { sicoob: { b: { conta: '201', em: '2026-12-12T13:00:00.000Z', por: 'Ana' }, a: { conta: '200', em: '2026-12-09T13:00:00.000Z', por: 'Ana' } } } };
    const s = saidaParaOSistema(m, 'sicoob', 'alterdata', [linha('a'), linha('b'), linha('c')]);
    expect(s.novas.map(l => l.chave)).toEqual(['c']);
    expect(s.mexidas).toEqual(['b']);
    expect(s.aviso).toContain('1 foi mexida depois de ir');
    const tudo = saidaParaOSistema(m, 'sicoob', 'alterdata', [linha('a'), linha('b')]);
    expect(tudo.motivo).toContain('1 foi mexida depois de ir');
    // N6b (17/12/2026): saía "acerte direto nAlterdata" / "nSCI"
    expect(s.aviso).toContain('acerte direto no Alterdata');
    expect(tudo.motivo).toContain('acerte direto no Alterdata.');
    const mSci = { ...m, exportacoes: m.exportacoes.map(e => ({ ...e, destino: 'sci' as const })) };
    expect(saidaParaOSistema(mSci, 'sicoob', 'sci', [linha('a'), linha('b'), linha('c')]).aviso).toContain('acerte direto no SCI');
  });

  it('o lote usa todas as linhas exportáveis (não muda quando a exportação esvazia as novas)', () => {
    const linhas = [linha('a', { data: '2026-11-03' }), linha('b')];
    const m = lt.registrarExportacao(lt.mesVazio('2026-12'), { em: '2026-12-10T13:00:00.000Z', por: 'Ana', banco: 'sicoob', quantidade: 2, destino: 'alterdata', chaves: ['a', 'b'] });
    expect(saidaParaOSistema(m, 'sicoob', 'alterdata', linhas).novas).toEqual([]);
    expect(datasDoLote(linhas)).toEqual(linhas.flatMap(lt.lancamentosDaLinha).map(l => l.data));
    expect(datasDoLote(linhas).length).toBeGreaterThan(0);
  });

  it('SCI: com um lançamento na Conferir, as outras linhas contam como exportadas e só a da Conferir volta', () => {
    // plano 90113: 148 = Fornecedores (pede participante); a conta do banco 7 = Banco do Brasil
    const plano = sci.planoDoSci('90113');
    const ls = [
      linha('a', { codHistorico: '116', contaDoBanco: '7', conta: '148', historicoDoBanco: 'PIX ENVIADO 11.444.777/0001-61' }),
      linha('b', { codHistorico: '116', contaDoBanco: '7', conta: '148', historicoDoBanco: 'PIX ENVIADO SEM DOCUMENTO', partidas: [{ tipo: 'juros', conta: '148', valor: 100 }] }),
      linha('c', { codHistorico: '116', contaDoBanco: '7', conta: '457', historicoDoBanco: 'PRO LABORE' }),
    ];
    const lancs = ls.flatMap(lt.lancamentosDaLinha);
    const r = sci.planilhaDoSciDaTela(creditor.planilhaDeImportacao(lancs), 'extratudo', {
      cnpjEmpresa: '11.222.333/0001-81', planoSci: plano, participantes: participantesDosLancamentos(ls, '11222333000181'),
    });
    expect(r.resumo.comProblema).toBeGreaterThan(0);
    const chaves = chavesQueForamAoSci(ls, r.indicesProntos);
    expect(chaves).toEqual(['a', 'c']);
    // registradas, a próxima planilha leva só a 'b'
    const m = lt.registrarExportacao(lt.mesVazio('2026-12'), { em: '2026-12-10T13:00:00.000Z', por: 'Ana', banco: 'sicoob', quantidade: r.resumo.prontos, destino: 'sci', chaves });
    expect(saidaParaOSistema(m, 'sicoob', 'sci', ls).novas.map(l => l.chave)).toEqual(['b']);
  });
});

describe('o que falta no Cadastro (17/12/2026)', () => {
  it('nada falta: sem aviso', () => {
    expect(textoDoQueFaltaNoCadastro({ bancosSemCodigo: [], semCnpj: false, semPlano: false })).toBe('');
  });
  it('o código das outras contas trava a exportação; o CNPJ e o plano não', () => {
    expect(textoDoQueFaltaNoCadastro({ bancosSemCodigo: ['Banco Alfa 123-4'], semCnpj: false, semPlano: false }))
      .toBe('Falta no Cadastro da empresa: o código contábil de Banco Alfa 123-4 (sem ele a exportação dessa conta trava).');
    const tudo = textoDoQueFaltaNoCadastro({ bancosSemCodigo: ['Banco Alfa', 'Banco Beta'], semCnpj: true, semPlano: true });
    expect(tudo).toContain('Banco Alfa e Banco Beta (sem ele a exportação dessas contas trava), o CNPJ');
    expect(tudo).toContain(' e o plano de contas');
  });
});
