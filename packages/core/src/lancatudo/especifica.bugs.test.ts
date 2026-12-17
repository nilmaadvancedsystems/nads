// 17/12/2026: a conferência das regras importadas do Mister. A regra curta casa só a palavra inteira; entre as que casam a
// mesma linha vence a mais específica (a que casa menos linhas do mês); rótulo do banco como favorecido conta como texto; o
// nome da própria empresa também na regra de texto; a regra comum de aplicação não pega o IOF; a expressão do Mister lida
// limpa. Dados inventados.
import { describe, expect, it } from 'vitest';
import { configVazia } from './regras/mudancas';
import { contarLinhasDasRegras, ehDaPropriaEmpresa, expressaoCasa, expressaoLimpa, regraDaLinha } from './regras/motor';
import { montarRegistro } from './regras/registro';
import type { RegraDoLancatudo } from './tipos';

let n = 0;
const regra = (r: Partial<RegraDoLancatudo>): RegraDoLancatudo => ({
  id: 'r' + ++n, descricao: '', tipo: 'historico', expressao: '', sentido: 'ambos', conta: '1', comHistoricoDoExtrato: false, criadaEm: '2026-01-01', por: 'Ana', ...r,
});
const qual = (regras: RegraDoLancatudo[], historico: string, valor: number, vezes?: Map<string, number>) => regraDaLinha(regras, { historico, valor }, 'b1', undefined, vezes)?.id ?? null;

describe('a regra curta casa só a palavra inteira', () => {
  it('"CR", "TAR", "DES:", "DÉB." não pegam pedaço de palavra', () => {
    expect(expressaoCasa({ tipo: 'historico', expressao: 'CR' }, 'ADIANTAMENTO PROVISAO DE CREDITO')).toBe(false);
    expect(expressaoCasa({ tipo: 'historico', expressao: 'CR' }, 'PIX 123 CR')).toBe(true);
    expect(expressaoCasa({ tipo: 'historico', expressao: 'TAR' }, 'PIX ESTAR LTDA')).toBe(false);
    expect(expressaoCasa({ tipo: 'historico', expressao: 'TAR' }, 'TAR.AGRUPADAS PIX')).toBe(true);
    expect(expressaoCasa({ tipo: 'historico', expressao: 'DES:' }, 'PAGTO DESCRICAO ALFA')).toBe(false);
    expect(expressaoCasa({ tipo: 'historico', expressao: 'DES:' }, 'PIX ENVIADO DES: LOJA ALFA')).toBe(true);
    expect(expressaoCasa({ tipo: 'historico', expressao: 'DÉB.' }, 'DEBITO AUTOMATICO')).toBe(false);
    expect(expressaoCasa({ tipo: 'historico', expressao: 'DÉB.' }, 'IOF DÉB.IOF')).toBe(true);
  });
  it('com *, conta a expressão inteira: até 4, cada parte inteira; 5 ou mais, como antes', () => {
    expect(expressaoCasa({ tipo: 'historico', expressao: 'DE*CR' }, 'DE FULANO CR')).toBe(true);
    expect(expressaoCasa({ tipo: 'historico', expressao: 'DE*CR' }, 'DEP CREDITO')).toBe(false);
    expect(expressaoCasa({ tipo: 'historico', expressao: 'PIX*CR' }, 'PIX RECEBIDO CREDITO')).toBe(true);
    expect(expressaoCasa({ tipo: 'historico', expressao: 'TARIF' }, 'TARIFA PACOTE')).toBe(true);
  });
});

describe('a regra mais específica vence', () => {
  const boleto = regra({ id: 'boleto', expressao: 'Pagamento de Boleto', conta: '10101', criadaEm: '2026-05-01' });
  const fornecedor = regra({ id: 'forn', expressao: 'LOJA ALFA', conta: '80024', criadaEm: '2025-01-01' });
  const linhas = ['Pagamento de Boleto 1 LOJA ALFA SA', 'Pagamento de Boleto 2 OUTRA BETA', 'Pagamento de Boleto 3 GAMA LTDA', 'Pagamento de Boleto 4 LOJA ALFA SA'];

  it('conta as linhas do mês que cada regra casa', () => {
    const vezes = contarLinhasDasRegras([boleto, fornecedor], linhas.map(h => ({ textos: [h], valor: -10 })), 'b1');
    expect([vezes.get('boleto'), vezes.get('forn')]).toEqual([4, 2]);
    expect(qual([boleto, fornecedor], linhas[0], -10, vezes)).toBe('forn');
    // sem a contagem (a janela da linha): a genérica perde da que tem nome mesmo assim
    expect(qual([boleto, fornecedor], linhas[0], -10)).toBe('forn');
  });
  it('no Registro do mês, a linha vai para a regra do fornecedor', () => {
    const dados = { extrato: linhas.map((historico, i) => ({ data: '2026-04-0' + (i + 1), valor: -100 - i, historico })), razaoDoMes: [], modelos: [], razaoInvertido: false };
    const ls = montarRegistro({ dados, banco: 'b1', contaDoBanco: '10501', decisoes: {}, plano: null, config: { ...configVazia(), regras: [boleto, fornecedor] } });
    expect(ls.map(l => l.conta)).toEqual(['80024', '10101', '10101', '80024']);
  });
  it('empate nas linhas: a mais longa; empate: a mais nova', () => {
    const a = regra({ id: 'a', expressao: 'LOJA ALFA', criadaEm: '2026-01-01' });
    const b = regra({ id: 'b', expressao: 'LOJA ALFA SA', criadaEm: '2025-01-01' });
    const c = regra({ id: 'c', expressao: 'LOJA ALFA', criadaEm: '2026-02-01' });
    const vezes = new Map([['a', 2], ['b', 2], ['c', 2]]);
    expect(qual([a, b], 'PAGTO LOJA ALFA SA', -1, vezes)).toBe('b');
    expect(qual([a, c], 'PAGTO LOJA ALFA SA', -1, vezes)).toBe('c');
  });
  it('o favorecido continua antes do texto, e o documento antes do nome; a do banco antes de todas', () => {
    const texto = regra({ id: 't', expressao: 'ACME' });
    const nome = regra({ id: 'f', tipo: 'favorecido', expressao: 'ACME COMERCIO' });
    const doc = regra({ id: 'd', tipo: 'favorecido', expressao: '11222333000181' });
    const doBanco = regra({ id: 'bb', banco: 'b1', expressao: 'PIX' });
    const h = 'PIX ACME COMERCIO 11.222.333/0001-81';
    const vezes = new Map([['t', 1], ['f', 9], ['d', 9], ['bb', 50]]);
    expect(qual([texto, nome], h, -1, vezes)).toBe('f');
    expect(qual([nome, doc], h, -1, vezes)).toBe('d');
    expect(qual([texto, nome, doc, doBanco], h, -1, vezes)).toBe('bb');
  });
  it('favorecido × favorecido: também a mais específica', () => {
    const curto = regra({ id: 'x', tipo: 'favorecido', expressao: 'SILVA' });
    const longo = regra({ id: 'y', tipo: 'favorecido', expressao: 'JOAO SILVA' });
    expect(qual([curto, longo], 'PIX JOAO SILVA', -1, new Map([['x', 8], ['y', 1]]))).toBe('y');
  });
});

describe('rótulo do banco como favorecido conta como texto', () => {
  it('"COBRANCA" de favorecido não ganha mais da regra de texto do fornecedor nem da tarifa', () => {
    const cobranca = regra({ id: 'cob', tipo: 'favorecido', expressao: 'COBRANCA', conta: '10101' });
    const forn = regra({ id: 'pneus', expressao: 'PNEUS BETA', conta: '90579' });
    const tarifa = regra({ id: 'tar', expressao: 'Débito Serviço Cobrança', conta: '35003' });
    const vezes = new Map([['cob', 40], ['pneus', 3], ['tar', 10]]);
    expect(qual([cobranca, forn], 'PAGTO ELETRON COBRANCA PNEUS BETA LTDA', -500, vezes)).toBe('pneus');
    expect(qual([cobranca, tarifa], 'Débito Serviço Cobrança 1', -1, vezes)).toBe('tar');
  });
  it('"PIX ENVIADO" e "TARIFA" de favorecido: vale a que casa menos', () => {
    const pix = regra({ id: 'pix', tipo: 'favorecido', expressao: 'PIX ENVIADO', conta: '10101' });
    const tarifa = regra({ id: 'tarifa', tipo: 'favorecido', expressao: 'TARIFA', conta: '35003' });
    expect(qual([pix, tarifa], 'Tarifa Pix Enviado', -2, new Map([['pix', 30], ['tarifa', 4]]))).toBe('tarifa');
  });
  it('um nome de verdade continua com a força de favorecido', () => {
    const seguros = regra({ id: 'seg', tipo: 'favorecido', expressao: 'BB SEGUROS', conta: '3' });
    const texto = regra({ id: 'txt', expressao: 'DEB AUT', conta: '4' });
    expect(qual([seguros, texto], 'DEB AUT BB SEGUROS', -2, new Map([['seg', 9], ['txt', 1]]))).toBe('seg');
  });
});

describe('o nome da própria empresa também na regra de texto', () => {
  const propria = { razaoSocial: 'PAPELARIA EXEMPLO TESTE LTDA' };
  it('reconhece o nome com só palavras de transação em volta', () => {
    expect(ehDaPropriaEmpresa({ tipo: 'historico', expressao: 'PIX RECEBIDO REM: PAPELARIA EXEMPLO' }, propria)).toBe(true);
    expect(ehDaPropriaEmpresa({ tipo: 'historico', expressao: 'PAPELARIA EXEMPLO TES' }, propria)).toBe(true);
    // outro nome junto, ou só a primeira palavra: não
    expect(ehDaPropriaEmpresa({ tipo: 'historico', expressao: 'DEB TITULO LOJA ALFA NF 1 PAPELARIA EXEMPLO' }, propria)).toBe(false);
    expect(ehDaPropriaEmpresa({ tipo: 'historico', expressao: 'PAPELARIA ZETA' }, propria)).toBe(false);
  });
  it('pelo CNPJ dela na expressão', () => {
    expect(ehDaPropriaEmpresa({ tipo: 'historico', expressao: '11222333000181 PAPELARIA EX' }, { cnpj: '11.222.333/0001-81' })).toBe(true);
  });
  it('perde da outra regra; sozinha ainda vale', () => {
    const doNome = regra({ id: 'nome', expressao: 'REM: PAPELARIA EXEMPLO', conta: '10101' });
    const pix = regra({ id: 'pix', expressao: 'PIX RECEBIDO', conta: '20000' });
    const h = 'PIX RECEBIDO REM: PAPELARIA EXEMPLO 7654321';
    expect(regraDaLinha([doNome, pix], { historico: h, valor: 1 }, 'b1', propria)?.id).toBe('pix');
    expect(regraDaLinha([doNome], { historico: h, valor: 1 }, 'b1', propria)?.id).toBe('nome');
  });
});

describe('a regra comum de aplicação não pega o IOF nem o IR', () => {
  const aplic = regra({ id: 'aplic', expressao: 'APLIC', conta: '11002', sentido: 'saida' });
  it('fica fora do imposto e da tarifa, e pega a aplicação', () => {
    expect(qual([aplic], 'IOF S/ APLIC FINANCEIRA', -5)).toBeNull();
    expect(qual([aplic], 'IRRF APLICACAO RDC', -5)).toBeNull();
    expect(qual([aplic], 'APLIC.INVEST FACIL', -500)).toBe('aplic');
  });
  it('a regra que é do imposto ou do rendimento continua valendo', () => {
    expect(qual([regra({ id: 'rend', expressao: 'Rend Pago Aplic Aut', conta: '4' })], 'Rend Pago Aplic Aut Mais', 5)).toBe('rend');
    expect(qual([regra({ id: 'cap', expressao: 'RESG.TIT.CAPITALIZACAO', conta: '5' })], 'RESG.TIT.CAPITALIZACAO 99', 5)).toBe('cap');
  });
});

describe('a expressão do Mister lida limpa (o dado não muda)', () => {
  it('entidade HTML, rótulo da página e código do fornecedor', () => {
    expect(expressaoLimpa('Xamp;Y CONSULTORIA')).toBe('X&Y CONSULTORIA');
    expect(expressaoLimpa('ALFA &amp; BETA')).toBe('ALFA & BETA');
    expect(expressaoLimpa('do Beneficiário Xamp;Y CONSULTORIA')).toBe('X&Y CONSULTORIA');
    expect(expressaoLimpa('12.345-6 / FULANA DE TESTE')).toBe('FULANA DE TESTE');
    expect(expressaoLimpa('45.678-9 /LOJA ALFA LTDA')).toBe('LOJA ALFA LTDA');
    expect(expressaoLimpa('321-0 /POSTO TESTE LTDA')).toBe('POSTO TESTE LTDA');
    expect(expressaoLimpa('56.789-0 /99.888.777 FULANO DE TESTE')).toBe('FULANO DE TESTE');
    expect(expressaoLimpa('99.888.776-1 / FULANO DE TESTE')).toBe('FULANO DE TESTE');
    expect(expressaoLimpa('LOJA 3 NOVA ALFA')).toBe('LOJA 3 NOVA ALFA');
  });
  it('a regra de favorecido assim casa a linha', () => {
    const fav = (expressao: string, h: string) => expressaoCasa({ tipo: 'favorecido', expressao }, h);
    expect(fav('12.345-6 / FULANA DE TESTE', 'PIX EMITIDO FULANA DE TESTE')).toBe(true);
    expect(fav('Xamp;Y CONSULTORIA', 'PAGTO X&Y CONSULTORIA')).toBe(true);
    expect(fav('99.888.777 Fulano de Teste', 'PIX ENVIADO FULANO DE TESTE')).toBe(true);
    expect(fav('Fulano de Teste 987654321', 'PIX ENVIADO FULANO DE TESTE')).toBe(true);
  });
  it('o CPF colado ao nome: casa pelo CPF ou pelo nome', () => {
    const exp = 'FULANO DE TESTE 52998224725';
    expect(expressaoCasa({ tipo: 'favorecido', expressao: exp }, 'PIX 529.982.247-25 OUTRO NOME')).toBe(true);
    expect(expressaoCasa({ tipo: 'favorecido', expressao: exp }, 'FAV.: FULANO DE TESTE Transferência Pix')).toBe(true);
    expect(expressaoCasa({ tipo: 'favorecido', expressao: exp }, 'PIX OUTRO NOME')).toBe(false);
  });
  it('o nome cortado pelo banco', () => {
    const exp = 'DISTRIBUIDORA FICTICIA DE GAS E AGUA LTDA';
    expect(expressaoCasa({ tipo: 'favorecido', expressao: exp }, 'TRANSF. PIX FAV.: DISTRIBUIDORA FICTICIA DE GAS E AG Transferência Pix')).toBe(true);
    // pelo corte, o favorecido conta como texto: a de texto com o trecho inteiro ganha; a de favorecido inteira também
    const cortada = regra({ id: 'cort', tipo: 'favorecido', expressao: 'LOJA FICTICIA INFORMATICA E SERVICOS LTDA', conta: '10101' });
    const texto = regra({ id: 'txt', expressao: 'LOJA FICTICIA INFORMATICA E SERVI', conta: '90960' });
    const outra = regra({ id: 'fav', tipo: 'favorecido', expressao: 'FORNECEDOR BETA', conta: '80021' });
    const h = 'Pagamento de Boleto 41.001 LOJA FICTICIA INFORMATICA E SERVI';
    const vezes = new Map([['cort', 1], ['txt', 1], ['fav', 5]]);
    expect(qual([cortada, texto], h, -1, vezes)).toBe('txt');
    expect(qual([cortada, outra], h + ' FORNECEDOR BETA', -1, vezes)).toBe('fav');
    expect(qual([cortada], h, -1, vezes)).toBe('cort');
    // começo curto demais não serve
    expect(expressaoCasa({ tipo: 'favorecido', expressao: 'JOAO SILVA SANTOS' }, 'PIX JOAO SI')).toBe(false);
  });
});

describe('a revisão de 17/12/2026', () => {
  const boleto = regra({ id: 'gen', expressao: 'Pagamento de Boleto', conta: '10101', criadaEm: '2026-05-01' });
  const forn = regra({ id: 'alfa', expressao: 'LOJA ALFA', conta: '80024', criadaEm: '2025-01-01' });
  it('a genérica perde da que tem nome mesmo quando casam as mesmas linhas, ou quando a do nome casa mais', () => {
    const h = 'Pagamento de Boleto 1 LOJA ALFA SA';
    // todo boleto do mês é do mesmo fornecedor
    const mesmo = contarLinhasDasRegras([boleto, forn], [h, 'Pagamento de Boleto 2 LOJA ALFA SA'].map(x => ({ textos: [x], valor: -1 })), 'b1');
    expect(qual([boleto, forn], h, -1, mesmo)).toBe('alfa');
    // o fornecedor também recebe por Pix no mês
    expect(qual([boleto, forn], h, -1, new Map([['gen', 3], ['alfa', 4]]))).toBe('alfa');
    // entre duas genéricas, ainda a que casa menos
    const tarifa = regra({ id: 'tc', expressao: 'Débito Serviço Cobrança', conta: '35003' });
    const deb = regra({ id: 'db', expressao: 'Débito', conta: '10101' });
    expect(qual([deb, tarifa], 'Débito Serviço Cobrança 9', -1, new Map([['db', 9], ['tc', 2]]))).toBe('tc');
  });
  it('a curta de abreviação casa o começo só da palavra dela', () => {
    const t = (expressao: string, h: string) => expressaoCasa({ tipo: 'historico', expressao }, h);
    expect(t('TAR', 'TARIFA PACOTE')).toBe(true);
    expect(t('Tar', 'TARIF COBRANCA')).toBe(true);
    expect(t('TAR', 'PIX ESTAR LTDA')).toBe(false);
    expect(t('TAR', 'PIX TARGET LTDA')).toBe(false);
    expect(t('DEP', 'DEPOSITO DINHEIRO')).toBe(true);
    expect(t('DEP', 'PIX INDEPENDENCIA')).toBe(false);
    expect(t('SAQ', 'SAQUE ATM')).toBe(true);
    expect(t('STON', 'CRED STONE PAGAMENTOS')).toBe(true);
    expect(t('DÉB', 'DEBITO CONTA LUZ')).toBe(false);
    expect(t('CR', 'CREDITO PIX')).toBe(false);
  });
  it('o nome cortado não aceita a letra solta nem o fim de razão social', () => {
    const f = (h: string) => expressaoCasa({ tipo: 'favorecido', expressao: 'COMERCIAL AGRICOLA SANTOS LTDA' }, h);
    expect(f('PIX ENVIADO COMERCIAL AGRICOLA S A')).toBe(false);
    expect(f('PIX ENVIADO COMERCIAL AGRICOLA SA')).toBe(false);
    expect(f('PIX ENVIADO COMERCIAL AGRICOLA SAN')).toBe(true);
    // a letra solta vale no fim do histórico, onde o banco corta
    expect(expressaoCasa({ tipo: 'favorecido', expressao: 'ESCOLA FICTICIA ALFA ML LTDA' }, 'Pagamento de Boleto 1 ESCOLA FICTICIA ALFA ML L')).toBe(true);
    expect(expressaoCasa({ tipo: 'favorecido', expressao: 'ESCOLA FICTICIA ALFA ML LTDA' }, 'PIX ESCOLA FICTICIA ALFA ML L OUTRA')).toBe(false);
  });
  it('o nome sem o número só vale com 2 palavras ou mais', () => {
    const f = (expressao: string, h: string) => expressaoCasa({ tipo: 'favorecido', expressao }, h);
    expect(f('JOSE 123456789', 'PIX RECEBIDO JOSE MARIA')).toBe(false);
    expect(f('JOSE 123456789', 'PIX RECEBIDO JOSE 123456789')).toBe(true);
    expect(f('JOSE 52998224725', 'PIX RECEBIDO JOSE MARIA')).toBe(false);
    expect(f('JOSE 52998224725', 'PIX 529.982.247-25')).toBe(true);
    expect(f('JOSE DA SILVA 123456789', 'PIX RECEBIDO JOSE DA SILVA')).toBe(true);
  });
  it('o Registro refeito com outra decisão dá a mesma regra (a contagem guardada)', () => {
    const linhas = ['Pagamento de Boleto 1 LOJA ALFA SA', 'Pagamento de Boleto 2 OUTRA BETA'];
    const dados = { extrato: linhas.map((historico, i) => ({ data: '2026-04-0' + (i + 1), valor: -100 - i, historico })), razaoDoMes: [], modelos: [], razaoInvertido: false };
    const config = { ...configVazia(), regras: [boleto, forn] };
    const um = montarRegistro({ dados, banco: 'b1', contaDoBanco: '10501', decisoes: {}, plano: null, config });
    const dois = montarRegistro({ dados, banco: 'b1', contaDoBanco: '10501', decisoes: { [um[1].chave]: { conta: '20000', em: '2026-04-30', por: 'Ana' } }, plano: null, config });
    expect(um.map(l => l.regra)).toEqual(['alfa', 'gen']);
    expect(dois.map(l => l.conta)).toEqual(['80024', '20000']);
  });
});
