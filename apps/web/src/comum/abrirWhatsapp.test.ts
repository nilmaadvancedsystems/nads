import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrirWhatsapp, numerosDaTarefaDoZap, pegarPedidoDoWhatsapp } from './abrirWhatsapp';

// 19/12/2026: o pedido de abrir o WhatsApp que ninguém atendeu não abre a janela sozinho mais tarde
describe('o pedido guardado do WhatsApp', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  it('a janela que monta logo depois pega o pedido, uma vez só', () => {
    vi.stubGlobal('window', { dispatchEvent: () => true });
    abrirWhatsapp('conversa-1');
    expect(pegarPedidoDoWhatsapp()).toEqual({ pedido: 'conversa-1' });
    expect(pegarPedidoDoWhatsapp()).toBeNull();
  });
  it('a empresa vai junto com o número (a conversa não carregada não abre em branco)', () => {
    const vistos: unknown[] = [];
    vi.stubGlobal('window', { dispatchEvent: (e: CustomEvent) => vistos.push(e.detail) });
    abrirWhatsapp('38999990001', { empresa: 'Padaria Boa', codigo: '12' });
    expect(vistos).toEqual([{ pedido: '38999990001', empresa: 'Padaria Boa', codigo: '12' }]);
    expect(pegarPedidoDoWhatsapp()).toEqual(vistos[0]);
  });
  it('o pedido antigo (a janela desligada) é descartado', () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { dispatchEvent: () => true });
    abrirWhatsapp('');
    vi.advanceTimersByTime(60000);
    expect(pegarPedidoDoWhatsapp()).toBeNull();
  });
});

// 19/12/2026: o botão da tarefa do robô ia sempre ao primeiro número, mesmo com o novo pedido de outra pessoa da empresa
describe('os números da tarefa do WhatsApp', () => {
  const inicio = 'O cliente pediu ajuda da equipe pelo WhatsApp do robô ((38) 99999-0001).\nPedido: boleto';
  it('só o de quem pediu, sem o telefone que o cliente escreveu nas mensagens', () => {
    expect(numerosDaTarefaDoZap(inicio + '\n\nÚltimas mensagens:\nCliente: liga no (38) 98888-0002')).toEqual(['5538999990001']);
  });
  it('o novo pedido com o número de outra pessoa vem primeiro; o mesmo número (com e sem o 9) não repete', () => {
    const d = inicio + '\n\n— Novo pedido às 15h30 — (38) 98888-0002\nPedido: nota\n\n— Novo pedido às 16h00 — (38) 9999-0001\nPedido: guia';
    expect(numerosDaTarefaDoZap(d)).toEqual(['553899990001', '5538988880002']);
  });
  it('o novo pedido sem número não muda nada; a descrição cortada no começo fica com o que sobrou', () => {
    expect(numerosDaTarefaDoZap(inicio + '\n\n— Novo pedido às 15h30 —\nPedido: nota')).toEqual(['5538999990001']);
    expect(numerosDaTarefaDoZap('…ido: boleto\n\n— Novo pedido às 15h30 —\nPedido: nota')).toEqual([]);
    expect(numerosDaTarefaDoZap('')).toEqual([]);
  });
});
