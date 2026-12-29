// Reabrir a empresa concluída (11/11/2026): a etapa escolhida volta a pendente, o resto fica, e a execução guarda quem
// reabriu e quando. Dados fictícios.
import { describe, expect, it } from 'vitest';
import type { Execucao, Rotina } from '../tipos';
import { desfeitaPelaPessoa, dispensar, execucaoNova, fazer, reaberturaEmAberto, reabrirRotina, ROTINA_REABERTA, situacaoDa, situacaoGeral, voltarPara } from './execucao';
import { aplicarDiferenca, diferencaDaExecucao } from './gravacaoDaExecucao';

const agora = new Date('2026-11-10T12:00:00.000Z');
const depois = new Date('2026-11-11T15:30:00.000Z');
const etapa = (id: string) => ({ id, nome: id.toUpperCase(), objecoes: [] }) as unknown as Rotina['etapas'][number];
const R = { departamento: 'contabil', etapas: [etapa('a'), etapa('b'), etapa('c')] } as unknown as Rotina;

/** a, feita; b, "não se aplica"; c, feita: a rotina concluída */
function concluida(): Execucao {
  let ex = execucaoNova('Empresa Teste', 1, '2026-10', 'contabil');
  ex = fazer(ex, 'a', 'Ana', agora).execucao;
  ex = dispensar(ex, 'b', 'sem-doc', 'nada no mês', 'Ana', agora).execucao;
  return fazer(ex, 'c', 'Ana', agora).execucao;
}

describe('reabrirRotina', () => {
  it('a etapa escolhida volta a pendente e a empresa sai de Concluída', () => {
    const ex = concluida();
    expect(situacaoGeral(ex, R)).toBe('concluida');
    const r = reabrirRotina(ex, R, 'b', 'Bia', depois)!;
    expect(situacaoDa(r.execucao, 'b')).toBe('pendente');
    expect(situacaoGeral(r.execucao, R)).toBe('em-andamento');
  });

  it('não perde o que já foi feito: as outras etapas continuam iguais, com quem fez e quando', () => {
    const ex = concluida();
    const r = reabrirRotina(ex, R, 'b', 'Bia', depois)!;
    expect(r.execucao.etapas.a).toEqual(ex.etapas.a);
    expect(r.execucao.etapas.c).toEqual(ex.etapas.c);
  });

  it('guarda quem reabriu, quando e por qual etapa; o evento é o reaberta, dizendo que foi a rotina', () => {
    const r = reabrirRotina(concluida(), R, 'b', 'Bia', depois)!;
    expect(r.execucao.rotinaReaberta).toEqual({ por: 'Bia', em: depois.toISOString(), etapa: 'b' });
    expect(r.execucao.reabertas?.b).toBe(depois.toISOString());
    expect(r.evento).toEqual({ tipo: 'reaberta', etapa: 'b', por: 'Bia', em: depois.toISOString(), observacao: ROTINA_REABERTA + ' (a etapa estava dispensada)' });
  });

  it('não muda a execução que recebeu', () => {
    const ex = concluida();
    const copia = JSON.parse(JSON.stringify(ex));
    reabrirRotina(ex, R, 'a', 'Bia', depois);
    expect(ex).toEqual(copia);
  });

  it('null quando a rotina não está concluída (é o voltarPara de sempre)', () => {
    const ex = fazer(execucaoNova('Empresa Teste', 1, '2026-10', 'contabil'), 'a', 'Ana', agora).execucao;
    expect(reabrirRotina(ex, R, 'a', 'Bia', depois)).toBeNull();
  });

  it('null para a etapa que não é da rotina ou que não tem estado (nada a reabrir)', () => {
    expect(reabrirRotina(concluida(), R, 'z', 'Bia', depois)).toBeNull();
    const semC = concluida();
    const R2 = { ...R, etapas: [...R.etapas, etapa('d')] } as Rotina;
    // d não entrou no mês (sem estado e não restrita): a rotina R2 nem está concluída
    expect(reabrirRotina(semC, R2, 'd', 'Bia', depois)).toBeNull();
  });

  it('a reabertura vale até a rotina ser concluída de novo; depois, fica só na história', () => {
    const r = reabrirRotina(concluida(), R, 'c', 'Bia', depois)!;
    expect(reaberturaEmAberto(r.execucao, R)).toEqual({ por: 'Bia', em: depois.toISOString(), etapa: 'c' });
    const deNovo = fazer(r.execucao, 'c', 'Bia', depois).execucao;
    expect(situacaoGeral(deNovo, R)).toBe('concluida');
    expect(reaberturaEmAberto(deNovo, R)).toBeNull();
    expect(deNovo.rotinaReaberta?.por).toBe('Bia');
    expect(reaberturaEmAberto(concluida(), R)).toBeNull();
    expect(reaberturaEmAberto(null, R)).toBeNull();
  });

  it('a gravação por diferença leva só a etapa reaberta, as reabertas e a reabertura (o resto do banco fica)', () => {
    const ex = concluida();
    const r = reabrirRotina(ex, R, 'b', 'Bia', depois)!;
    const mudancas = diferencaDaExecucao(ex, r.execucao);
    expect(mudancas.map(m => m.caminho.join('.')).sort()).toEqual(['etapas.b', 'reabertas.b', 'rotinaReaberta.em', 'rotinaReaberta.etapa', 'rotinaReaberta.por']);
    // alguém marcou outra coisa enquanto a janela estava aberta: continua lá
    const noBanco = { ...ex, valores: { folha: 10 } };
    expect(aplicarDiferenca(noBanco, mudancas)).toEqual({ ...r.execucao, valores: { folha: 10 } });
  });
});

// O Editar › Desmarcar (Vitor, 29/12/2026: "eu clico em editar e desmarcar e ele fica bugado, nao deixa"): a etapa desmarcada
// continuava com o check na barra lateral, porque, com tudo ok, o check automático pintava a caixinha de novo na hora.
describe('desfeitaPelaPessoa', () => {
  /** a, feita; b e c, por fazer */
  const emAndamento = () => fazer(execucaoNova('Empresa Teste', 1, '2026-10', 'contabil'), 'a', 'Ana', agora).execucao;

  it('a etapa desmarcada fica desfeita enquanto está pendente', () => {
    const v = voltarPara(emAndamento(), 'a', 'Bia', depois).execucao;
    expect(situacaoDa(v, 'a')).toBe('pendente');
    expect(desfeitaPelaPessoa(v, 'a')).toBe(true);
  });

  it('a reaberta numa empresa concluída também (o Reabrir nesta etapa)', () => {
    expect(desfeitaPelaPessoa(reabrirRotina(concluida(), R, 'c', 'Bia', depois)!.execucao, 'c')).toBe(true);
  });

  it('concluída de novo, deixa de ser desfeita (o check volta a valer)', () => {
    const v = voltarPara(emAndamento(), 'a', 'Bia', depois).execucao;
    expect(desfeitaPelaPessoa(fazer(v, 'a', 'Bia', depois).execucao, 'a')).toBe(false);
    expect(desfeitaPelaPessoa(dispensar(v, 'a', 'sem-doc', '', 'Bia', depois).execucao, 'a')).toBe(false);
  });

  it('a que nunca foi desmarcada não é desfeita: feita, por fazer, ou sem execução', () => {
    const ex = emAndamento();
    expect(desfeitaPelaPessoa(ex, 'a')).toBe(false);
    expect(desfeitaPelaPessoa(ex, 'b')).toBe(false);
    expect(desfeitaPelaPessoa(null, 'a')).toBe(false);
  });

  it('só a etapa desmarcada: as outras do mês continuam como estavam', () => {
    const v = voltarPara(concluida(), 'a', 'Bia', depois).execucao;
    expect(desfeitaPelaPessoa(v, 'b')).toBe(false);
    expect(desfeitaPelaPessoa(v, 'c')).toBe(false);
  });

  it('vale também no que o banco fica depois da gravação por diferença', () => {
    const ex = emAndamento();
    const noBanco = aplicarDiferenca({ ...ex, valores: { folha: 10 } }, diferencaDaExecucao(ex, voltarPara(ex, 'a', 'Bia', depois).execucao));
    expect(desfeitaPelaPessoa(noBanco, 'a')).toBe(true);
  });
});
