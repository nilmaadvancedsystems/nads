import { describe, expect, it } from 'vitest';
import { encerrar, fraseParaOJunior, juniorsDe, lerChamada, marcaDoAviso, novaChamada, ordenarChamadas, podeChamarNaMesa, podeSupervisionar, precisaAvisar, responder, rotuloDoEstado, supervisorDe, tempoEsgotado, type ChamadaNaMesa } from '.';

const AGORA = new Date('2026-12-10T13:00:00.000Z');
const depois = (s: number) => new Date(AGORA.getTime() + s * 1000);
const chamada = (p: Partial<ChamadaNaMesa> = {}): ChamadaNaMesa => ({
  id: 'c1', ...novaChamada({ junior: { uid: 'j1', nome: 'Matheus Oliveira' }, supervisor: { uid: 's1', nome: 'Fabiana' }, texto: '  qual conta?  ', temImagem: false, agora: AGORA }), ...p,
});

describe('chamar na mesa', () => {
  it('só o júnior chama; Pleno, Sênior, Diretor e Dono supervisionam', () => {
    expect(podeChamarNaMesa('junior')).toBe(true);
    expect(podeChamarNaMesa('pleno')).toBe(false);
    expect(podeChamarNaMesa(null)).toBe(false);
    expect(['pleno', 'senior', 'diretor', 'dono'].every(n => podeSupervisionar(n as 'pleno'))).toBe(true);
    expect(podeSupervisionar('junior')).toBe(false);
  });

  it('o par é pelo uid', () => {
    const pares = { j1: 's1', j2: 's2', j3: 's1' };
    expect(supervisorDe('j1', pares)).toBe('s1');
    expect(supervisorDe('x', pares)).toBeNull();
    expect(juniorsDe('s1', pares)).toEqual(['j1', 'j3']);
  });

  it('a chamada nova pede aviso, com a dúvida limpa', () => {
    const c = chamada();
    expect(c.texto).toBe('qual conta?');
    expect(c.estado).toBe('chamado');
    expect(precisaAvisar(c, AGORA)).toBe(true);
    expect(marcaDoAviso(c, AGORA)).toBe('c1:nova');
  });

  it('o supervisor pede 5 min: para de avisar e volta a avisar quando o tempo acaba', () => {
    const c = { ...chamada(), ...responder(chamada(), 5, AGORA) };
    expect(c.estado).toBe('vindo');
    expect(c.vemAte).toBe(depois(300).toISOString());
    expect(precisaAvisar(c, depois(299))).toBe(false);
    expect(tempoEsgotado(c, depois(300))).toBe(true);
    expect(precisaAvisar(c, depois(300))).toBe(true);
    expect(marcaDoAviso(c, depois(301))).toBe('c1:estourou:' + c.vemAte);
    expect(rotuloDoEstado(c, depois(60)).texto).toBe('Vem em 4:00');
    expect(fraseParaOJunior(c, depois(60))).toBe('Fabiana vem em 4 min.');
    expect(fraseParaOJunior(c, depois(400))).toContain('avisamos de novo');
    // pedir mais tempo depois de estourar conta como adiamento e muda a marca do próximo aviso
    const d = { ...c, ...responder(c, 1, depois(400)) };
    expect(d.adiamentos).toBe(1);
    expect(precisaAvisar(d, depois(401))).toBe(false);
    expect(marcaDoAviso(d, depois(460))).not.toBe(marcaDoAviso(c, depois(301)));
  });

  it('"Já vou" e o Entendido do júnior encerram os avisos', () => {
    const c = { ...chamada(), ...responder(chamada(), 'agora', AGORA) };
    expect(c.estado).toBe('atendendo');
    expect(precisaAvisar(c, depois(3600))).toBe(false);
    const e = { ...c, ...encerrar(c, 'entendido', depois(10)) };
    expect(e.aberta).toBe(false);
    expect(() => responder(e, 5, depois(20))).toThrow();
    expect(() => encerrar(e, 'cancelada', depois(20))).toThrow();
  });

  it('as que pedem aviso vêm primeiro', () => {
    const a = chamada({ id: 'a', estado: 'atendendo' });
    const b = chamada({ id: 'b', criadaEm: depois(-60).toISOString() });
    const f = chamada({ id: 'f', aberta: false, estado: 'entendido' });
    expect(ordenarChamadas([f, a, b], AGORA).map(c => c.id)).toEqual(['b', 'a', 'f']);
  });

  it('lê o documento do banco e recusa o que não é chamada', () => {
    expect(lerChamada('x', { estado: 'outro', juniorUid: 'j', supervisorUid: 's' })).toBeNull();
    expect(lerChamada('x', { estado: 'vindo', juniorUid: 'j', supervisorUid: 's', minutos: 7, aberta: true })?.minutos).toBeUndefined();
    expect(lerChamada('x', { estado: 'vindo', juniorUid: 'j', supervisorUid: 's', minutos: 10, aberta: true })?.minutos).toBe(10);
  });
});
