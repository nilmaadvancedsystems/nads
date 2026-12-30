import { describe, expect, it } from 'vitest';
import { duvidaDaEmpresa, empresaDita, empresasNoTexto, linhasDosPedidos, linkDaArea, mensagemDoEnvioRecebido, mensagemDoPedidoDaArea, pedidoDaArea, respostaDaArea, soONomeDaEmpresa } from './whatsappArea';
import { informacoesDaEmpresa, REGRAS_DA_CONVERSA } from './whatsappAtendimento';
import { errosDaFrase } from './whatsappJeitoDaSona';

const AGORA = Date.parse('2026-12-28T15:00:00Z');
const pedido = (x: object) => ({ codigos: [123], tipo: 'ferias', titulo: 'Férias da Joana', situacao: 'aberto', criadoEm: '2026-12-22T12:00:00Z', atualizadoEm: '2026-12-22T12:00:00Z', mensagens: [{ de: 'cliente', texto: 'segredo' }], ...x });

describe('os pedidos da Área para a Sona', () => {
  it('diz o assunto e a situação, sem o que foi escrito', () => {
    const l = linhasDosPedidos([pedido({}), pedido({ titulo: 'Contrato', tipo: 'documento', situacao: 'respondido', atualizadoEm: '2026-12-27T12:00:00Z' })], '123', AGORA);
    expect(l).toEqual(['Pedido na Área do Cliente "Contrato", aberto em 22/12/2026: respondido em 27/12/2026 (a resposta está na Área do Cliente)', 'Pedido na Área do Cliente "Férias da Joana", aberto em 22/12/2026: aberto']);
    expect(l.join()).not.toContain('segredo');
  });
  it('o do link com várias empresas: diz que existe, sem o assunto, e nunca "nenhum em aberto"', () => {
    const l = linhasDosPedidos([pedido({ codigos: [123, 456] })], '123', AGORA);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatch(/várias empresas.*Não diga que não há/);
    expect(l[0]).not.toContain('Joana');
    expect(linhasDosPedidos([pedido({ codigos: [123, 456] }), pedido({ titulo: 'Contrato' })], '123', AGORA)).toHaveLength(2);
  });
  it('o de outra empresa e o concluído há mais de 30 dias ficam de fora', () => {
    expect(linhasDosPedidos([pedido({ codigos: [456] }), pedido({ situacao: 'concluido', atualizadoEm: '2026-11-01T12:00:00Z' })], '123', AGORA)).toEqual(['Pedidos na Área do Cliente: nenhum em aberto.']);
  });
  it('vêm antes do resto nas informações, e há regra para usá-los', () => {
    expect(informacoesDaEmpresa({ agora: AGORA, pedidos: ['P'], faltando: [], competenciaDasPendencias: '2026-11' })[0]).toBe('P');
    expect(REGRAS_DA_CONVERSA).toContain('Pedido na Área do Cliente');
  });
  it('o aviso leva o assunto e o link', () => {
    const m = mensagemDoPedidoDaArea({ cliente: 'Padaria Boa', titulo: 'Férias da Joana', tipo: 'resposta', link: 'https://x/y' }, false);
    expect(m).toContain('"Férias da Joana"');
    expect(m).toContain(' https://x/y\n');
  });
});

describe('a confirmação dos documentos enviados', () => {
  it('diz o mês e quantos, no jeito da Sona, com frases variadas', () => {
    const todas = Array.from({ length: 60 }, (_, i) => mensagemDoEnvioRecebido({ cliente: 'Padaria Boa', mes: '11/2026', total: i % 2 ? 1 : 1200, sal: String(i) }));
    for (const [i, f] of todas.entries()) {
      expect(errosDaFrase(f)).toBe('');
      expect(f).toContain('11/2026');
      expect(f).toContain(i % 2 ? '1 arquivo' : '1.200 arquivos');
      expect(f).not.toMatch(/\.$|MENU|1 arquivos/);
    }
    expect(new Set(todas).size).toBeGreaterThan(15);
  });
});

describe('o link e a senha da Área', () => {
  it.each(['qual o link da área do cliente?', 'Como entro na area do cliente', 'me passa o site da Área do Cliente'])('link: %s', t => expect(pedidoDaArea(t)).toBe('link'));
  it.each(['esqueci a senha', 'Quero trocar a senha da área do cliente', 'não consigo entrar no site', 'como crio minha senha? nao tenho', 'Olá! Sou cliente e não consigo entrar na Área do Cliente. A minha empresa é: Padaria'])('senha: %s', t => expect(pedidoDaArea(t)).toBe('senha'));
  it.each(['esqueci a senha do gov.br', 'qual a senha do certificado?', 'me manda o link do boleto', 'perdi a senha do banco', 'esqueci a senha do sistema', 'o link da senha não chegou', 'manda as guias da área do cliente', 'minha senha é 1234', 'oi', ''])('nada: %s', t => expect(pedidoDaArea(t)).toBeNull());
  // os achados da revisão de 28/12/2026
  it.each(['não consigo acessar o site do Simples Nacional', 'não consigo entrar no portal do contribuinte', 'não consigo acessar o site da Sefaz', 'não consigo abrir o aplicativo do ponto', 'esqueci a senha do site da Caixa',
    'Onde vejo minha rescisão na área do cliente?', 'onde assino as férias na área do cliente', 'já olhei na área do cliente e não entendi como lançar o prolabore, onde fica?',
    'Bom dia\nqual o link da área do cliente?\nquero demitir a Joana hoje', 'me manda o link da área do cliente e o balanço de novembro'])('tem outro assunto, segue como sempre: %s', t => expect(pedidoDaArea(t)).toBeNull());
  it('o que vem depois do nome da empresa conta', () => {
    const tela = 'Olá! Sou cliente e não consigo entrar na Área do Cliente. A minha empresa é: ', nomes = ['MERCADO SUL LTDA', 'PADARIA BOA LTDA'];
    for (const t of ['Mercado Sul', 'Mercado Sul LTDA.', 'Mercado Sul\nobrigada', 'Mercadinho']) expect(pedidoDaArea(tela + t, nomes)).toBe('senha');
    for (const t of ['Mercado Sul. Preciso também da guia do DAS que vence hoje', 'Mercado Sul, já criei a senha e o e-mail não chegou', 'Mercado Sul preciso da guia', 'Mercadinho. Preciso da guia do DAS']) expect(pedidoDaArea(tela + t, nomes)).toBeNull();
  });
  it('o cumprimento em outra mensagem não atrapalha', () => expect(pedidoDaArea('Bom dia\ntudo bem?\nqual o link da área do cliente?')).toBe('link'));
  it('as respostas têm o jeito da Sona e nunca o link com código', () => {
    for (const f of [...respostaDaArea('link'), ...respostaDaArea('senha')]) {
      expect(errosDaFrase(f.replace(/https:\/\/\S+/g, ''))).toBe('');
      expect(f).not.toMatch(/[0-9a-f]{40}/);
    }
  });
  it('o link da empresa só com um código de verdade', () => {
    expect(linkDaArea('a'.repeat(40), 'documentos')).toBe('https://cliente.nilmacontabilidade.com/cliente/' + 'a'.repeat(40) + '/documentos');
    expect(linkDaArea('tk')).toBe('');
  });
});

describe('a empresa escrita na mensagem', () => {
  const E = (codigo: string, nome: string) => ({ codigo, nome, clienteId: 'c' + codigo });
  const lista = [E('1', 'FITO ALIMENTOS LTDA'), E('2', 'FITO INDUSTRIA E COMERCIO LTDA'), E('3', 'FITO')];
  it('acha pelo nome, sem acento, caixa ou LTDA', () => {
    expect(empresaDita('Quero falar da guia do DAS, da empresa Fito Indústria e Comércio Ltda.', lista)?.codigo).toBe('2');
    expect(empresaDita('é da fito alimentos', lista)?.codigo).toBe('1');
  });
  it('duas, nenhuma ou nomes iguais: não escolhe', () => {
    expect(empresaDita('fito alimentos e fito industria e comercio', lista)).toBeNull();
    expect(empresaDita('quero o DAS', lista)).toBeNull();
    expect(empresaDita('fito', [E('1', 'FITO LTDA'), E('2', 'FITO ME')])).toBeNull();
  });
  const DUAS = [E('1', 'MERCADO SUL LTDA'), E('2', 'PADARIA BOA LTDA')];
  it.each([['não é a Mercado Sul', null], ['não é da Mercado Sul, é da Padaria Boa', '2'], ['a Mercado Sul não', null], ['fiz uma venda para a Mercado Sul, preciso emitir a nota', null], ['comprei da Mercado Sul', null],
    ['chegou nota do fornecedor Mercado Sul', null], ['não recebi a guia do DAS da Mercado Sul', '1'], ['paguei o DAS da Mercado Sul', '1'], ['extrato da Padaria Boa', '2'], ['me manda o DAS mercado sul', '1'], ['para a Mercado Sul', '1'],
    ['quero o balanço para a Mercado Sul', '1'], ['Mercado Sul ou Padaria Boa', null],
    // o "não" vale só no trecho dele
    ['a guia da Padaria Boa não, da Mercado Sul', '1'], ['Padaria Boa não, Mercado Sul', '1'], ['Não, é a Mercado Sul', '1'], ['não, da Mercado Sul', '1'], ['Não\nMercado Sul', '1'], ['Padaria Boa não Mercado Sul', null],
    ['Padaria Boa LTDA não, é da Mercado Sul', '1'], ['me manda os boletos pra Mercado Sul', '1'], ['cadê o contrato social? é pra Mercado Sul', '1'], ['preciso da nota da compra. manda o DAS pra Mercado Sul', '1']] as const)('%s → %s', (t, quem) => expect(empresaDita(t, DUAS)?.codigo ?? null).toBe(quem));
  it.each([['não é da Padaria Boa', '2', true], ['essa guia não é da Padaria Boa, é da outra', '2', true], ['preciso emitir a nota para a Mercado Sul', '2', true], ['comprei da Mercado Sul', '2', false], ['não é da Mercado Sul', '2', false],
    ['me manda o DAS', '2', false], ['o DAS da Mercado Sul', '2', false], ['vendi da Padaria Boa para a Mercado Sul', '2', false]] as const)('%s, na conversa da %s: pergunta = %s', (t, atual, sim) => expect(duvidaDaEmpresa(t, DUAS, atual)).toBe(sim));
  it('só o nome é só o nome: com um pedido ou uma reclamação junto, não', () => {
    for (const t of ['a Mercado Sul', 'é da Mercado Sul mesmo', 'Bom dia, Mercado Sul LTDA por favor']) expect(soONomeDaEmpresa(t, DUAS[0].nome)).toBe(true);
    for (const t of ['guia do DAS da Mercado Sul', 'que absurdo, é a Mercado Sul', 'oi']) expect(soONomeDaEmpresa(t, DUAS[0].nome)).toBe(false);
  });
  it('as citadas no nome do arquivo', () => expect(empresasNoTexto(' | NF_Mercado-Sul 12.pdf', DUAS).map(x => x.e.codigo)).toEqual(['1']));
});
