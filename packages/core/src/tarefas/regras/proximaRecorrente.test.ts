import { describe, expect, it } from 'vitest';
import { lerTarefa, rascunhoDaProxima, type TarefaDelegada } from './delegadas';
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
