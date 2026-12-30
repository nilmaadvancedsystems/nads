import { describe, expect, it } from 'vitest';
import { aoExcluirRecorrente, lerTarefa, proximasDasRecorrentes, rascunhoDaProxima, type TarefaDelegada } from './delegadas';
import { ehDiaUtil, novaRecorrencia, proximaOcorrencia, proximoDiaUtil } from './recorrencia';

// os dados são inventados
const tarefa = (mais: Partial<TarefaDelegada> = {}): TarefaDelegada => lerTarefa('t1', {
  numero: 1, titulo: 'Conferir caixa', status: 'concluida', prazo: '2026-12-28',
  responsavel: { uid: 'u1', nome: 'Bia' }, criadaPor: { uid: 'u2', nome: 'Ana' },
  recorrencia: novaRecorrencia('mensal', '2026-12-28'), ...mais,
});

describe('a próxima da recorrente', () => {
  it('nasce com o checklist desmarcado, no mesmo desenho', () => {
    const r = rascunhoDaProxima(tarefa({ descricao: 'Fazer:\n- [x] pagar\n- [X] conferir @{u1}\ndepois avisar' }))!;
    expect(r.descricao).toBe('Fazer:\n- [ ] pagar\n- [ ] conferir @{u1}\ndepois avisar');
  });
  it('mantém o lembrete', () => {
    expect(rascunhoDaProxima(tarefa({ lembreteMin: 60 }))!.lembreteMin).toBe(60);
    expect('lembreteMin' in rascunhoDaProxima(tarefa())!).toBe(false);
  });
  it('leva a série (a primeira tarefa), que continua nas seguintes e é lida do banco', () => {
    const r = rascunhoDaProxima(tarefa())!;
    expect(r.recorrencia!.serie).toBe('t1');
    const seguinte = { ...tarefa({ recorrencia: r.recorrencia }), id: 't2' };
    expect(rascunhoDaProxima(seguinte)!.recorrencia!.serie).toBe('t1');
  });
});

describe('o feriado nacional depois do decreto da cidade', () => {
  it('não é dia útil e a próxima passa para o seguinte', () => {
    expect(ehDiaUtil('2027-04-21')).toBe(false);
    expect(proximoDiaUtil('2027-09-07')).toBe('2027-09-08');
    expect(proximaOcorrencia(novaRecorrencia('mensal', '2027-03-21')!)!.prazo).toBe('2027-04-22');
  });
});

describe('excluir uma recorrente', () => {
  const com = (id: string, status: string, ancora: string, serie = 't1') =>
    ({ ...tarefa({ status: status as TarefaDelegada['status'], recorrencia: { repete: 'mensal', ancora, dia: 28, ...(serie ? { serie } : {}) } }), id });
  const dez = com('t1', 'concluida', '2026-12-28', ''), jan = com('t2', 'pendente', '2027-01-28'), fev = com('t3', 'pendente', '2027-02-28');

  it('a que uma anterior concluída criaria de novo renasce, e com ela a repetição acaba', () => {
    expect(aoExcluirRecorrente(jan, [dez, jan])).toEqual({ renasce: true, acaba: true });
    // e cancelada, a série para
    expect(proximasDasRecorrentes([dez, { ...jan, status: 'cancelada' }]).filter(p => !p.jaTem)).toEqual([]);
  });
  it('a primeira da série sai do banco, e as próximas não nascem', () => {
    const primeira = { ...dez, status: 'pendente' as const };
    expect(aoExcluirRecorrente(primeira, [primeira])).toEqual({ renasce: false, acaba: true });
  });
  it('a já concluída com a próxima na lista não encerra a série', () => {
    const feita = { ...jan, status: 'concluida' as const };
    expect(aoExcluirRecorrente(feita, [dez, feita, fev])).toEqual({ renasce: true, acaba: false });
    expect(aoExcluirRecorrente(dez, [dez, jan])).toEqual({ renasce: false, acaba: false });
  });
  it('a de antes, sem série, também é reconhecida; a comum não muda', () => {
    const antiga = com('t2', 'pendente', '2027-01-28', '');
    expect(aoExcluirRecorrente(antiga, [dez, antiga]).renasce).toBe(true);
    const comum = lerTarefa('x', { titulo: 'Conferir caixa', status: 'pendente', criadaPor: dez.criadaPor, responsavel: dez.responsavel });
    expect(aoExcluirRecorrente(comum, [dez, jan, comum])).toEqual({ renasce: false, acaba: false });
  });
  it('tirar a repetida (duas da mesma vez) não encerra: a outra segue', () => {
    const igual = { ...jan, id: 't9' };
    expect(aoExcluirRecorrente(igual, [dez, jan, igual])).toEqual({ renasce: false, acaba: false });
    expect(aoExcluirRecorrente(igual, [dez, { ...jan, status: 'cancelada' }, igual]).acaba).toBe(true);
    const [a, b] = ['a', 'b'].map(id => com(id, 'pendente', '2027-01-28', ''));
    expect(aoExcluirRecorrente(a, [a, b]).acaba).toBe(false);
  });
  it('a última das vezes não tem próxima para acabar', () => {
    const ultima = { ...dez, status: 'pendente' as const, recorrencia: { repete: 'mensal' as const, ancora: '2026-12-28', dia: 28, vezes: 3, n: 3 } };
    expect(aoExcluirRecorrente(ultima, [ultima])).toEqual({ renasce: false, acaba: false });
  });
});
