import { describe, expect, it } from 'vitest';
import { empresaDita, linhasDosPedidos, linkDaArea, mensagemDoPedidoDaArea, pedidoDaArea, respostaDaArea } from './whatsappArea';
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
  it('o do link com duas empresas, o de outra e o concluído há mais de 30 dias ficam de fora', () => {
    expect(linhasDosPedidos([pedido({ codigos: [123, 456] }), pedido({ codigos: [456] }), pedido({ situacao: 'concluido', atualizadoEm: '2026-11-01T12:00:00Z' })], '123', AGORA)).toEqual(['Pedidos na Área do Cliente: nenhum em aberto.']);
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

describe('o link e a senha da Área', () => {
  it.each(['qual o link da área do cliente?', 'Como entro na area do cliente', 'me passa o site da Área do Cliente'])('link: %s', t => expect(pedidoDaArea(t)).toBe('link'));
  it.each(['esqueci a senha', 'Quero trocar a senha da área do cliente', 'não consigo entrar no site', 'como crio minha senha? nao tenho', 'Olá! Sou cliente e não consigo entrar na Área do Cliente. A minha empresa é: Padaria'])('senha: %s', t => expect(pedidoDaArea(t)).toBe('senha'));
  it.each(['esqueci a senha do gov.br', 'qual a senha do certificado?', 'me manda o link do boleto', 'perdi a senha do banco', 'esqueci a senha do sistema', 'o link da senha não chegou', 'manda as guias da área do cliente', 'minha senha é 1234', 'oi', ''])('nada: %s', t => expect(pedidoDaArea(t)).toBeNull());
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
});
