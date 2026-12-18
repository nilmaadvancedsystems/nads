// 17/12/2026: a conferência das regras na tela das Regras (só avisa, não muda nada). Dados inventados.
import { describe, expect, it } from 'vitest';
import { conferirRegras, contagemDosAvisos, type AvisoDaRegra, type TipoDoAvisoDaRegra } from './regras/conferenciaDasRegras';
import type { ContaDoPlano } from '../empresas/cadastro/tipos';
import type { ContaLembrada, RegraDoLancatudo } from './tipos';

let n = 0;
const regra = (r: Partial<RegraDoLancatudo>): RegraDoLancatudo => ({
  id: 'r' + ++n, tipo: 'historico', expressao: '', sentido: 'saida', conta: '31303', comHistoricoDoExtrato: false, criadaEm: '2026-01-01', por: 'Ana', ...r,
});
const conferir = (regras: RegraDoLancatudo[], d: Parameters<typeof conferirRegras>[1] = {}, lembradas: Record<string, ContaLembrada> = {}) =>
  conferirRegras({ regras, lembradas }, d);
const doTipo = (avisos: AvisoDaRegra[], tipo: TipoDoAvisoDaRegra) => avisos.filter(a => a.tipo === tipo);

describe('a mesma expressão em contas diferentes', () => {
  it('"Tarifa" e "TARIFA" em duas contas, no mesmo sentido: um aviso com as duas', () => {
    const a = regra({ expressao: 'Tarifa', conta: '31303' });
    const b = regra({ expressao: 'TARIFA', conta: '35003', tipo: 'favorecido' });
    const av = doTipo(conferir([a, b]), 'mesma-expressao');
    expect(av).toHaveLength(1);
    expect(av[0].regras.sort()).toEqual([a.id, b.id].sort());
    expect(av[0].texto).toContain('31303');
  });
  it('em sentidos opostos ou em contas bancárias diferentes, não', () => {
    expect(doTipo(conferir([regra({ expressao: 'ESTORNO', sentido: 'entrada', conta: '1' }), regra({ expressao: 'ESTORNO', sentido: 'saida', conta: '2' })]), 'mesma-expressao')).toHaveLength(0);
    expect(doTipo(conferir([regra({ expressao: 'PIX', banco: 'b1', conta: '1' }), regra({ expressao: 'PIX', banco: 'b2', conta: '2' })]), 'mesma-expressao')).toHaveLength(0);
  });
  it('a expressão do Mister é lida limpa ("12.345-6 / LOJA ALFA" = "LOJA ALFA")', () => {
    const av = doTipo(conferir([regra({ tipo: 'favorecido', expressao: '12.345-6 / LOJA ALFA LTDA', conta: '10101' }), regra({ tipo: 'favorecido', expressao: 'Loja Alfa Ltda', conta: '21001' })]), 'mesma-expressao');
    expect(av).toHaveLength(1);
  });
});

describe('a regra repetida (outra já faz o mesmo)', () => {
  it('"PAGTO NFE 1234" na mesma conta de "PAGTO NFE": a mais longa é a repetida', () => {
    const curta = regra({ expressao: 'PAGTO NFE', conta: '21001' });
    const longa = regra({ expressao: 'PAGTO NFE 1234 LOJA ALFA', conta: '21001' });
    const av = doTipo(conferir([curta, longa]), 'repetida');
    expect(av).toHaveLength(1);
    expect(av[0].regras).toEqual([longa.id, curta.id]);
  });
  it('com outra conta ou outro histórico, não', () => {
    expect(doTipo(conferir([regra({ expressao: 'TARIFA', conta: '1' }), regra({ expressao: 'TARIFA PIX', conta: '2' })]), 'repetida')).toHaveLength(0);
    expect(doTipo(conferir([regra({ expressao: 'TARIFA', conta: '1' }), regra({ expressao: 'TARIFA PIX', conta: '1', historico: 'Tarifa do Pix' })]), 'repetida')).toHaveLength(0);
  });
  it('a de "ambos" cobre a de um sentido; a de um sentido não cobre a de "ambos"', () => {
    const ambos = regra({ expressao: 'ESTORNO', sentido: 'ambos', conta: '1' });
    const saida = regra({ expressao: 'ESTORNO DEBITO', sentido: 'saida', conta: '1' });
    expect(doTipo(conferir([ambos, saida]), 'repetida').map(a => a.regras[0])).toEqual([saida.id]);
    const so = regra({ expressao: 'ESTORNO', sentido: 'saida', conta: '1' });
    const larga = regra({ expressao: 'ESTORNO DEBITO', sentido: 'ambos', conta: '1' });
    expect(doTipo(conferir([so, larga]), 'repetida')).toHaveLength(0);
  });
  it('as duas iguais: avisa uma vez só (a mais nova)', () => {
    const velha = regra({ expressao: 'DEP DIN', conta: '1', criadaEm: '2025-01-01' });
    const nova = regra({ expressao: 'DEP DIN', conta: '1', criadaEm: '2026-01-01' });
    const av = doTipo(conferir([velha, nova]), 'repetida');
    expect(av).toHaveLength(1);
    expect(av[0].regras[0]).toBe(nova.id);
  });
  it('o nome de favorecido cobre o nome com mais palavras; o nome cortado pelo banco não é coberto pelo inteiro', () => {
    const nome = regra({ tipo: 'favorecido', expressao: 'LOJA ALFA', conta: '1' });
    const maior = regra({ tipo: 'favorecido', expressao: 'LOJA ALFA COMERCIO LTDA', conta: '1' });
    expect(doTipo(conferir([nome, maior]), 'repetida').map(a => a.regras[0])).toEqual([maior.id]);
    const inteiro = regra({ tipo: 'favorecido', expressao: 'BETA INDUSTRIA E COMERCIO DE PAPEL LTDA', conta: '1' });
    const cortado = regra({ tipo: 'favorecido', expressao: 'BETA INDUSTRIA E COMERCI', conta: '1' });
    expect(doTipo(conferir([inteiro, cortado]), 'repetida')).toHaveLength(0);
  });
  it('não avisa quando, sem ela, outra regra de outra conta passaria a vencer', () => {
    // "LOJA GAMA PAGAMENTO" é a com nome; sem ela, "PIX PAGAMENTO" (outra conta, também genérica e mais longa) vence "PAGAMENTO"
    const generica = regra({ expressao: 'PAGAMENTO', conta: '10101' });
    const outra = regra({ expressao: 'PIX PAGAMENTO', conta: '21999' });
    const nomeada = regra({ expressao: 'PIX PAGAMENTO LOJA GAMA', conta: '10101' });
    expect(doTipo(conferir([generica, outra, nomeada]), 'repetida').map(a => a.regras[0])).not.toContain(nomeada.id);
  });
});

describe('a regra que nunca vence no mês', () => {
  it('casa as linhas, mas a de favorecido de outra conta vence sempre', () => {
    // 18/12/2026: a perdedora com nome (a genérica do banco perde de propósito e não avisa mais)
    const boleto = regra({ expressao: 'PAGAMENTO DE BOLETO LOJA', conta: '10101' });
    const loja = regra({ tipo: 'favorecido', expressao: 'LOJA ALFA', conta: '21001' });
    const linhas = [
      { historico: 'PAGAMENTO DE BOLETO LOJA ALFA', valor: -100 },
      { historico: 'PAGAMENTO DE BOLETO LOJA ALFA', valor: -200 },
    ];
    const av = doTipo(conferir([boleto, loja], { banco: 'b1', linhas }), 'nunca-ganha');
    expect(av).toHaveLength(1);
    expect(av[0].regras).toEqual([boleto.id, loja.id]);
    expect(av[0].texto).toContain('2 linhas');
  });
  it('sem as linhas (ou sem o banco), não diz nada; vencendo uma vez, também não', () => {
    const boleto = regra({ expressao: 'PAGAMENTO DE BOLETO', conta: '10101' });
    const loja = regra({ tipo: 'favorecido', expressao: 'LOJA ALFA', conta: '21001' });
    expect(doTipo(conferir([boleto, loja]), 'nunca-ganha')).toHaveLength(0);
    const linhas = [{ historico: 'PAGAMENTO DE BOLETO LOJA ALFA', valor: -100 }, { historico: 'PAGAMENTO DE BOLETO LOJA BETA', valor: -50 }];
    expect(doTipo(conferir([boleto, loja], { banco: 'b1', linhas }), 'nunca-ganha')).toHaveLength(0);
  });
  it('perdendo para outra da mesma conta, não avisa (é a repetida)', () => {
    const tarifa = regra({ expressao: 'TARIFA', conta: '31303' });
    const pix = regra({ expressao: 'TARIFA PIX ENVIADO', conta: '31303' });
    expect(doTipo(conferir([tarifa, pix], { banco: 'b1', linhas: [{ historico: 'TARIFA PIX ENVIADO', valor: -5 }] }), 'nunca-ganha')).toHaveLength(0);
  });
});

describe('o número que não se repete', () => {
  it.each([
    ['PAGTO NFE 1234/001 DE LOJA ALFA', 'NFE 1234'],
    ['TRANSFERENCIA RECEBIDA 05/03 LOJA BETA', '05/03'],
    ['PIX 14:22 FULANO', '14:22'],
    ['TARIFA 1.234,56', '1.234,56'],
    ['PIX ENVIADO FULANO 987654321', '987654321'],
    ['DEB TIT DOC.: 76543210', 'DOC.: 76543210'],
  ])('"%s" exige "%s"', (expressao, numero) => {
    const av = doTipo(conferir([regra({ expressao })]), 'nao-se-repete');
    expect(av).toHaveLength(1);
    expect(av[0].texto).toContain('"' + numero + '"');
  });
  it.each(['AG01234 TARIFA', 'MORA 000000', 'ENCARGOS LIMITE 12,34%', 'PIX 11.222.333/0001-81', 'IPVA 2026'])('"%s" não', expressao => {
    expect(doTipo(conferir([regra({ expressao })]), 'nao-se-repete')).toHaveLength(0);
  });
  it('na de favorecido, o número solto o motor já tira: só a data, a hora e o valor', () => {
    expect(doTipo(conferir([regra({ tipo: 'favorecido', expressao: 'FULANO DE TAL 987654321' })]), 'nao-se-repete')).toHaveLength(0);
    expect(doTipo(conferir([regra({ tipo: 'favorecido', expressao: 'FULANO DE TAL 05/03' })]), 'nao-se-repete')).toHaveLength(1);
  });
});

describe('as curtas, o rótulo do banco e a própria empresa', () => {
  it('"CR", "DÉB.", "REM:" e "PGTO" avisam; "IOF", "PIX", "TAR", "DEP" não', () => {
    const avisadas = ['CR', 'DÉB.', 'REM:', 'PGTO'].map(expressao => regra({ expressao, conta: '1' }));
    const boas = ['IOF', 'PIX', 'TAR', 'DEP'].map(expressao => regra({ expressao, conta: '2' }));
    const av = doTipo(conferir([...avisadas, ...boas]), 'curta');
    expect(av.map(a => a.regras[0]).sort()).toEqual(avisadas.map(r => r.id).sort());
  });
  it('o rótulo do banco gravado como favorecido ("COBRANCA", "PIX ENVIADO")', () => {
    const rotulo = regra({ tipo: 'favorecido', expressao: 'PIX ENVIADO' });
    const nome = regra({ tipo: 'favorecido', expressao: 'LOJA ALFA' });
    expect(doTipo(conferir([rotulo, nome]), 'rotulo-do-banco').map(a => a.regras[0])).toEqual([rotulo.id]);
  });
  it('o nome ou o CNPJ da própria empresa (só com eles)', () => {
    const nome = regra({ tipo: 'favorecido', expressao: 'ALFA ALIMENTOS LTDA', conta: '10101' });
    const cnpj = regra({ tipo: 'favorecido', expressao: '11.222.333/0001-81', conta: '10101' });
    const outra = regra({ tipo: 'favorecido', expressao: 'LOJA BETA', conta: '10101' });
    expect(doTipo(conferir([nome, cnpj, outra]), 'propria-empresa')).toHaveLength(0);
    const av = doTipo(conferir([nome, cnpj, outra], { cnpjDaEmpresa: '11222333000181', razaoDaEmpresa: 'ALFA INDUSTRIA DE ALIMENTOS LTDA' }), 'propria-empresa');
    expect(av.map(a => a.regras[0]).sort()).toEqual([nome.id, cnpj.id].sort());
  });
});

describe('as contas', () => {
  const plano: ContaDoPlano[] = [
    { codigo: '1', nome: 'ATIVO', ordem: 0, grupo: 'Ativo', sintetica: true },
    { codigo: '10101', nome: 'Caixa', ordem: 1, grupo: 'Ativo' },
    { codigo: '10501', nome: 'Banco Alfa', ordem: 2, grupo: 'Ativo' },
    { codigo: '31303', nome: 'Tarifas', ordem: 3, grupo: 'Resultado' },
  ];
  it('a conta do próprio banco: a regra do banco e a de todos', () => {
    const doBanco = regra({ expressao: 'DEPOSITO', conta: '10501', banco: 'b1' });
    const deTodos = regra({ expressao: 'DEPOSITO', conta: '10501' });
    const deOutro = regra({ expressao: 'TRANSF', conta: '10501', banco: 'b2' });
    const av = doTipo(conferir([doBanco, deTodos, deOutro], { contasDosBancos: { b1: '10501', b2: '10502' } }), 'conta-do-banco');
    expect(av.map(a => a.regras[0]).sort()).toEqual([doBanco.id, deTodos.id].sort());
    // o banco aberto e o código dele também contam
    expect(doTipo(conferir([doBanco], { banco: 'b1', contaDoBanco: '10501' }), 'conta-do-banco')).toHaveLength(1);
  });
  it('fora do plano ou sintética, só com o plano; o 10101 nunca é aviso por si', () => {
    const fora = regra({ expressao: 'LUZ', conta: '99999' });
    const titulo = regra({ expressao: 'TARIFA', conta: '1' });
    const caixa = regra({ expressao: 'PIX RECEBIDO', conta: '10101', sentido: 'entrada' });
    const boa = regra({ expressao: 'TARIFA PIX', conta: '31303' });
    expect(doTipo(conferir([fora, titulo, caixa, boa]), 'fora-do-plano')).toHaveLength(0);
    const av = doTipo(conferir([fora, titulo, caixa, boa], { plano }), 'fora-do-plano');
    expect(av.map(a => a.regras[0]).sort()).toEqual([fora.id, titulo.id].sort());
    expect(conferir([caixa], { plano })).toEqual([]);
  });
});

describe('a conta aprendida diferente da regra', () => {
  const lembrada = (conta: string, exemplo: string): ContaLembrada => ({ conta, exemplo, em: '2026-11-01', por: 'Ana' });
  it('a regra que vale para o mesmo histórico manda para outra conta', () => {
    const r = regra({ tipo: 'favorecido', expressao: 'LOJA ALFA', conta: '21001' });
    const av = doTipo(conferir([r], {}, { 's:nome:pix loja alfa': lembrada('21999', 'PIX ENVIADO LOJA ALFA') }), 'lembrada-diferente');
    expect(av).toHaveLength(1);
    expect(av[0]).toMatchObject({ regras: [r.id], lembrada: 's:nome:pix loja alfa' });
    expect(av[0].texto).toContain('21999');
  });
  it('a mesma conta, ou a regra do outro sentido, não', () => {
    const r = regra({ tipo: 'favorecido', expressao: 'LOJA ALFA', conta: '21001' });
    expect(doTipo(conferir([r], {}, { 's:nome:loja alfa': lembrada('21001', 'PIX ENVIADO LOJA ALFA') }), 'lembrada-diferente')).toHaveLength(0);
    expect(doTipo(conferir([r], {}, { 'e:nome:loja alfa': lembrada('21999', 'PIX RECEBIDO LOJA ALFA') }), 'lembrada-diferente')).toHaveLength(0);
  });
  it('o mesmo favorecido sem o fim da razão social ("LOJA ALFA LTDA" e o banco traz "LOJA ALFA REF")', () => {
    const r = regra({ tipo: 'favorecido', expressao: 'LOJA ALFA LTDA', conta: '21001' });
    const av = doTipo(conferir([r], {}, { 's:nome:loja alfa ref': lembrada('10101', 'DEB TIT LOJA ALFA REF') }), 'lembrada-diferente');
    expect(av.map(a => a.regras[0])).toEqual([r.id]);
  });
});

describe('a contagem', () => {
  it('por tipo, na ordem da tela, só os que têm', () => {
    const av = conferir([regra({ expressao: 'CR', conta: '1' }), regra({ expressao: 'Tarifa', conta: '2' }), regra({ expressao: 'TARIFA', conta: '3' })]);
    expect(contagemDosAvisos(av)).toEqual([
      { tipo: 'mesma-expressao', rotulo: 'mesmo texto em contas diferentes', quantos: 1 },
      { tipo: 'curta', rotulo: 'curtas demais', quantos: 1 },
    ]);
  });
  it('a aplicação automática (da tela) fica fora', () => {
    const ap = regra({ descricao: 'Aplicação automática (aplicação)', expressao: 'APLIC', conta: '10501', banco: 'b1' });
    expect(conferir([ap], { banco: 'b1', contaDoBanco: '10501' })).toEqual([]);
  });
});
