// A fila dos dois sistemas no robô do PC (02/12/2026): o "Na fila · N na frente" conta os pedidos da Tarefa (Alterdata) e do
// minimum (SCI) juntos, na ordem do robô (robo/alterdata-fila.js): o "passar na frente" primeiro, depois o criadoEm.
import { describe, expect, it } from 'vitest';
import { aFrenteNaFila } from './filaDoPc';

const em = (s: number) => '2026-12-02T10:00:0' + s + '.000Z';
const DONO = 'uid-do-vitor';
const lista = [
  { id: 'tarefa-razao', status: 'trabalhando', criadoEm: em(1), naFrente: false, onde: 'pc-vitor', uid: DONO },
  { id: 'minimum-lancamentos', status: 'pendentePc', criadoEm: em(2), naFrente: false, onde: 'pc-vitor', uid: DONO },
  { id: 'tarefa-mensal', status: 'pendente', criadoEm: em(3), naFrente: false, onde: '', uid: DONO },
  { id: 'minimum-excluir', status: 'pendentePc', criadoEm: em(4), naFrente: false, onde: 'pc-vitor', uid: DONO },
  { id: 'tarefa-notas', status: 'pendentePc', criadoEm: em(5), naFrente: true, onde: 'pc-vitor', uid: DONO },
  // de outra pessoa (vai para o servidor) e o que o servidor está fazendo: não contam na fila do PC
  { id: 'outro-mensal', status: 'pendente', criadoEm: em(0), naFrente: false, onde: '', uid: 'outra-pessoa' },
  { id: 'servidor', status: 'trabalhando', criadoEm: em(0), naFrente: false, onde: 'servidor', uid: 'outra-pessoa' },
];
const frente = (id: string) => aFrenteNaFila({ id, criadoEm: '' }, lista, 'pc-vitor', DONO);

describe('a fila do robô do PC com os dois sistemas', () => {
  it('o pedido do minimum espera o da Tarefa que está rodando e o passado na frente', () => {
    expect(frente('minimum-lancamentos')).toBe(2);
  });
  it('o da Tarefa conta os do minimum que chegaram antes, e o mensal pendente do dono entra na conta', () => {
    expect(frente('tarefa-mensal')).toBe(3);
    expect(frente('minimum-excluir')).toBe(4);
  });
  it('o passado na frente só espera o que já está rodando; o que está rodando não espera ninguém', () => {
    expect(frente('tarefa-notas')).toBe(1);
    expect(frente('tarefa-razao')).toBe(0);
  });
  it('sem saber o dono, o pendente de ninguém conta (só os pendentePc)', () => {
    expect(aFrenteNaFila({ id: 'minimum-excluir', criadoEm: '' }, lista, 'pc-vitor')).toBe(3);
  });
});
