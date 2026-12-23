import { describe, expect, it } from 'vitest';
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
    expect(aviso(['ana'], { ana: fora('', 'afastado', '') })?.completo).toBe('*Ana* não está no escritório no momento. Quem te atende enquanto isso é *Bia*.');
    expect(aviso(['ana'], {})).toBeNull();
    expect(aviso(['ana', 'bia'], { ana: fora() })).toBeNull();
    expect(aviso(['ana', 'bia', 'caio'], { ana: fora() })).toBeNull();
  });
  it('em reunião a conversa continua com a pessoa, e o cliente sabe a hora', () => {
    const status = { ana: { agora: { tipo: 'reuniao', ate: '2026-12-29T18:00:00Z' } } };
    expect(trocar(['ana'], status)).toEqual(['ana']);
    expect(aviso(['ana'], status)?.completo).toBe('*Ana* está em reunião agora e deve voltar às 15h. Sua mensagem já ficou aqui, e a resposta vem assim que der.');
  });
  it('para a IA, só o status de quem o cliente citou', () => {
    const status = { ana: fora('caio'), bia: fora() };
    expect(W.statusDosCitados('a Ana volta quando?', equipe, status, AGORA)).toEqual(['Ana está de férias e volta dia 05/01.']);
    expect(W.statusDosCitados('semana que vem eu mando', equipe, status, AGORA)).toEqual([]);
  });
  it('das 11h às 13h avisa do almoço sem ninguém marcar, e o robô de teste pode desligar', () => {
    const d = { equipe, pedidos: ['ana'], finais: ['ana'], status: {}, agora: Date.parse('2026-12-23T15:00:00Z') };
    expect(W.avisoDoStatus(d)?.curto).toContain('está no almoço agora e deve voltar às 13h.');
    expect(W.avisoDoStatus({ ...d, almocoSozinho: false })).toBeNull();
    expect(W.avisoDoStatus({ ...d, status: { ana: { agora: { tipo: 'disponivel', ate: '2026-12-23T16:00:00.000Z' } } } })).toBeNull();
  });
});
