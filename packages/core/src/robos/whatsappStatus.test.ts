import { describe, expect, it } from 'vitest';
import { errosDaFrase } from './whatsappJeitoDaSona';
import * as W from './whatsappStatus';

const AGORA = Date.parse('2026-12-29T17:00:00Z');
const equipe = [
  { uid: 'ana', nome: 'Ana', departamento: 'fiscal', roles: ['staff', 'fiscal'] },
  { uid: 'bia', nome: 'Bia', departamento: 'fiscal', roles: ['staff', 'fiscal'] },
  { uid: 'leo', nome: 'Leo', departamento: 'fiscal', roles: ['staff'], ativo: false },
  { uid: 'caio', nome: 'Caio', departamento: 'contabil', roles: ['staff'] },
  { uid: 'dora', nome: 'Dora', nivel: 'diretor', roles: ['admin'] },
];
const fora = (cobre = '', tipo = 'ferias', volta = '2027-01-05') => ({ ausencia: { tipo, de: '2026-12-28', volta, cobre } });
const trocar = (uids: string[], status: W.StatusDaEquipe) => W.trocarAusentes(equipe, uids, 'fiscal', status, AGORA);
const aviso = (pedidos: string[], status: W.StatusDaEquipe) => W.avisoDoStatus({ equipe, pedidos, finais: trocar(pedidos, status), setor: 'fiscal', status, agora: AGORA });

describe('o status da equipe no WhatsApp', () => {
  it('quem está fora dá lugar a quem cobre; sem ele, aos colegas; sem eles, ao Diretor; e a conversa nunca fica sem ninguém', () => {
    expect(trocar(['ana'], {})).toEqual(['ana']);
    expect(trocar(['ana'], { ana: fora('caio') })).toEqual(['caio']);
    expect(trocar(['ana'], { ana: fora() })).toEqual(['bia']);
    expect(trocar(['ana'], { ana: fora('leo') })).toEqual(['bia']);
    expect(trocar(['ana'], { ana: fora(), bia: fora() })).toEqual(['dora']);
    expect(trocar(['ana'], { ana: fora(), bia: fora(), caio: fora(), dora: fora() })).toEqual(['ana']);
    expect(trocar(['ana', 'bia'], { ana: fora() })).toEqual(['bia']);
  });
  it('quem cobre também está fora: segue para quem cobre dele, sem dar volta', () => {
    expect(trocar(['ana'], { ana: fora('bia'), bia: fora('caio') })).toEqual(['caio']);
    expect(trocar(['ana'], { ana: fora('bia'), bia: fora('ana') })).toEqual(['dora']);
  });
  it('o que o cliente lê', () => {
    expect(aviso(['ana'], { ana: fora('caio') })?.completo).toBe('*Ana* está de férias e volta dia 05/01. Quem te atende enquanto isso é *Caio*.');
    expect(aviso(['ana'], { ana: fora('', 'folga') })?.completo).toBe('*Ana* está de folga e volta dia 05/01. Quem te atende enquanto isso é *Bia*.');
    expect(aviso(['ana'], {})).toBeNull();
    expect(aviso(['ana', 'bia'], { ana: fora() })).toBeNull();
    expect(aviso(['ana', 'bia', 'caio'], { ana: fora() })).toBeNull();
  });
  it('ausente, a conversa continua com a pessoa, e o cliente sabe', () => {
    const status = { ana: { agora: { tipo: 'ausente', ate: '2026-12-30T03:00:00.000Z' } } };
    expect(trocar(['ana'], status)).toEqual(['ana']);
    expect(aviso(['ana'], status)?.completo).toBe('*Ana* está ausente agora, seu pedido já está guardado aqui');
  });
  it('para a IA, só o status de quem o cliente citou', () => {
    const status = { ana: fora('caio'), bia: fora() };
    expect(W.statusDosCitados('a Ana volta quando?', equipe, status, AGORA)).toEqual(['Ana está de férias e volta dia 05/01.']);
    expect(W.statusDosCitados('semana que vem eu mando', equipe, status, AGORA)).toEqual([]);
  });
  it('no almoço avisa sem ninguém marcar, e o robô de teste pode desligar', () => {
    const agora = Date.parse('2026-12-23T15:00:00Z'), voltou = { agora: { tipo: 'disponivel', ate: '2026-12-23T16:10:00.000Z' } };
    const d = { equipe, pedidos: ['ana'], finais: ['ana'], status: {}, agora };
    expect(W.avisoDoStatus(d)?.completo).toBe('*Ana* está ausente agora e volta às 13h10, seu pedido já está guardado aqui');
    expect(W.avisoDoStatus({ ...d, almocoSozinho: false })).toBeNull();
    expect(W.avisoDoStatus({ ...d, status: { ana: voltou } })).toBeNull();
    // a equipe toda; com um de volta, ela já responde; e as férias de quem ele chamou vêm antes
    const todos = { ...d, pedidos: ['ana', 'bia', 'caio'], finais: ['ana', 'bia', 'caio'] };
    expect(W.avisoDoStatus(todos)?.completo).toBe('A equipe está ausente agora e volta às 13h10, seu pedido já está guardado aqui');
    expect(W.avisoDoStatus({ ...todos, status: { bia: voltou } })).toBeNull();
    expect(W.avisoDoStatus({ ...d, finais: ['bia', 'caio'], status: { ana: { ausencia: { ...fora().ausencia, de: '2026-12-22' } } } })?.curto).toContain('está de férias');
    expect([W.todosNoAlmoco(['ana', 'bia'], {}, agora), W.todosNoAlmoco(['ana', 'bia'], { bia: voltou }, agora), W.todosNoAlmoco([], {}, agora), W.todosNoAlmoco(['ana'], {}, agora, false)]).toEqual([true, false, false, false]);
  });
  it('ao encerrar, avisa das férias que começam em até 3 dias, com quem atende no lugar', () => {
    const t = Date.parse('2026-12-26T15:00:00Z');
    const frase = W.avisoDasFerias('Ana', fora(), t, 'Bia');
    for (const x of ['*Ana*', '28/12', '05/01', '*Bia*']) expect(frase).toContain(x);
    expect(W.avisoDasFerias('Ana', fora(), t)).toContain('a equipe');
    expect([W.avisoDasFerias('Ana', fora(), Date.parse('2026-12-23T15:00:00Z')), W.avisoDasFerias('Ana', null, t)]).toEqual(['', '']);
    for (const f of W.FRASES_DAS_FERIAS_CHEGANDO) { expect(f.match(/\{(nome|de|volta|quem)\}/g)).toHaveLength(4); expect([f, errosDaFrase(f.replace(/\{\w+\}/g, 'x'))]).toEqual([f, '']); }
  });
});
