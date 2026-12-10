import { describe, expect, it } from 'vitest';
import { chamadosPelaEscolha, encerrar, escolhaQueVale, paraEstaPessoa, quemAtende, fraseParaOJunior, juniorsDe, lerChamada, marcaDoAviso, novaChamada, ordenarChamadas, podeChamar, podeSupervisionar, precisaAvisar, responder, rotuloDoEstado, supervisorDe, tempoEsgotado, type ChamadaNaMesa } from '.';

const FABIANA = { uid: 's1', nome: 'Fabiana' };

const AGORA = new Date('2026-12-10T13:00:00.000Z');
const depois = (s: number) => new Date(AGORA.getTime() + s * 1000);
const chamada = (p: Partial<ChamadaNaMesa> = {}): ChamadaNaMesa => ({
  id: 'c1', ...novaChamada({ junior: { uid: 'j1', nome: 'Matheus Oliveira' }, supervisores: [{ uid: 's1', nome: 'Fabiana' }], texto: '  qual conta?  ', temImagem: false, agora: AGORA }), ...p,
});

describe('chamar na mesa', () => {
  it('todo colaborador com nível chama; Pleno, Sênior, Diretor e Dono atendem', () => {
    expect((['junior', 'pleno', 'senior', 'diretor', 'dono'] as const).every(podeChamar)).toBe(true);
    expect(podeChamar(null)).toBe(false);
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
    const c = { ...chamada(), ...responder(chamada(), 5, AGORA, FABIANA) };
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
    const d = { ...c, ...responder(c, 1, depois(400), FABIANA) };
    expect(d.adiamentos).toBe(1);
    expect(precisaAvisar(d, depois(401))).toBe(false);
    expect(marcaDoAviso(d, depois(460))).not.toBe(marcaDoAviso(c, depois(301)));
  });

  it('"Já vou" e o Entendido do júnior encerram os avisos', () => {
    const c = { ...chamada(), ...responder(chamada(), 'agora', AGORA, FABIANA) };
    expect(c.estado).toBe('atendendo');
    expect(precisaAvisar(c, depois(3600))).toBe(false);
    const e = { ...c, ...encerrar(c, 'entendido', depois(10)) };
    expect(e.aberta).toBe(false);
    expect(() => responder(e, 5, depois(20), FABIANA)).toThrow();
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

describe('sem par, chama o departamento', () => {
  const equipe = [
    { uid: 'j1', nome: 'Matheus', departamento: 'contabil', nivel: 'junior' as const, ativo: true },
    { uid: 's1', nome: 'Fabiana', departamento: 'contabil', nivel: 'pleno' as const, ativo: true },
    { uid: 's2', nome: 'Ana', departamento: 'contabil', nivel: 'diretor' as const, ativo: true },
    { uid: 's3', nome: 'Heverton', departamento: 'fiscal', nivel: 'senior' as const, ativo: true },
    { uid: 's4', nome: 'Inativo', departamento: 'contabil', nivel: 'senior' as const, ativo: false },
    { uid: 'd0', nome: 'Dono', departamento: 'contabil', nivel: 'dono' as const, ativo: true },
    { uid: 'iFObNen6QpVS2Yqo3ARkPxo4gkx1', nome: 'Contábil Curioso', email: 'curioso@exemplo.test', departamento: 'contabil', nivel: 'senior' as const, ativo: true },
  ];
  it('o par vence; sem par, Pleno, Sênior e Diretor ativos do mesmo departamento', () => {
    expect(quemAtende({ uid: 'j1', departamento: 'contabil' }, { j1: 's3' }, equipe).map(p => p.uid)).toEqual(['s3', 's2', 's1']);
    expect(quemAtende({ uid: 'j1', departamento: 'contabil' }, {}, equipe).map(p => p.uid)).toEqual(['s2', 's1']);
    expect(quemAtende({ uid: 'j1', departamento: null }, {}, equipe).map(p => p.uid)).toEqual(['s2']);
  });
  it('quem não é júnior chama os outros do departamento, nunca a si; sozinho no setor, os Diretores', () => {
    expect(quemAtende({ uid: 's1', departamento: 'contabil' }, {}, equipe).map(p => p.uid)).toEqual(['s2']);
    expect(quemAtende({ uid: 's3', departamento: 'fiscal' }, {}, equipe).map(p => p.uid)).toEqual(['s2']);
  });
  it('o primeiro que responde fica com a chamada; os outros não veem mais', () => {
    const c: ChamadaNaMesa = { id: 'c2', ...novaChamada({ junior: { uid: 'j1', nome: 'Matheus' }, supervisores: [{ uid: 's1', nome: 'Fabiana' }, { uid: 's2', nome: 'Ana' }], texto: '', temImagem: false, agora: AGORA }) };
    expect(c.supervisorUid).toBe('');
    expect(fraseParaOJunior(c, AGORA)).toBe('Chamamos os supervisores. Aguarde a resposta.');
    expect(paraEstaPessoa(c, 's1') && paraEstaPessoa(c, 's2')).toBe(true);
    const d = { ...c, ...responder(c, 'agora', AGORA, { uid: 's2', nome: 'Ana' }) };
    expect(d.supervisorUid).toBe('s2');
    expect(paraEstaPessoa(d, 's1')).toBe(false);
    expect(() => responder(d, 5, AGORA, FABIANA)).toThrow('Ana já atendeu');
    expect(lerChamada('c2', { ...d } as unknown as Record<string, unknown>)?.supervisorUids).toEqual(['s1', 's2']);
  });
});

describe('a escolha de quem chamar', () => {
  const lista = [{ uid: 's3' }, { uid: 's2' }, { uid: 's1' }];
  it('vale a última, se ainda está na lista; senão o par; senão todos', () => {
    expect(escolhaQueVale('s2', lista, { j1: 's3' }, 'j1')).toBe('s2');
    expect(escolhaQueVale('todos', lista, { j1: 's3' }, 'j1')).toBe('todos');
    expect(escolhaQueVale('saiu', lista, { j1: 's3' }, 'j1')).toBe('s3');
    expect(escolhaQueVale(null, lista, {}, 'j1')).toBe('todos');
    expect(chamadosPelaEscolha('s2', lista)).toEqual([{ uid: 's2' }]);
    expect(chamadosPelaEscolha('todos', lista)).toHaveLength(3);
  });
});
