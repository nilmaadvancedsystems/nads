// Garante que os dados fixos dos testes das telas valem pelas regras do core e têm cada situação prometida.
import { arquivoFisico as af, tarefas } from '@nads/core';
import { describe, expect, it } from 'vitest';
import { criarArquivoFisicoMemoria, EMPRESAS_DE_EXEMPLO } from './arquivoFisico';
import { guardarVarios } from './arquivoFisicoLote';
import { AGORA_DE_TESTE, caixasDeTeste, EMPRESAS_DE_TESTE, impressosDeTeste } from './arquivoFisicoDeTeste';

const caixas = caixasDeTeste();
const impressos = impressosDeTeste();
const ids = (cs: readonly af.Caixa[]) => cs.map(c => c.id);
const ehDia = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + 'T00:00:00Z').toISOString().startsWith(s);
const ehInstante = (s: string) => !!s && new Date(s).toISOString() === s;
const naFileira = (p: number, f: number) => af.caixasDoLugar(caixas, { prateleira: p, fileira: f });

describe('os dados de teste do arquivo físico', () => {
  it('não mudam de uma chamada para outra', () => {
    expect(caixasDeTeste()).toEqual(caixas);
    expect(impressosDeTeste()).toEqual(impressos);
    expect(AGORA_DE_TESTE.toISOString()).toBe('2026-11-18T15:00:00.000Z');
  });

  it('valem pelas regras do core: ids, lugares, datas, nomes e tipos', () => {
    expect(new Set(ids(caixas)).size).toBe(caixas.length);
    for (const c of caixas) {
      expect(c.id).toBe(af.idDaCaixa(c));
      expect(af.lerCaixa(c.id, af.paraOBanco(c))).toEqual(c);
      if (c.local && c.local !== 'Sala dos fundos') expect(af.lerLugar(c.local)).not.toBeNull();
      expect(ehDia(c.arquivadaEm)).toBe(true);
      expect(ehInstante(c.atualizadaEm)).toBe(true);
      for (const r of [...c.retiradas, ...c.envelopes.flatMap(e => e.retiradas)]) expect(ehInstante(r.em)).toBe(true);
      const empresa = EMPRESAS_DE_TESTE.find(e => e.codigo === c.codigo)!;
      expect(c.nome).toBe(empresa.nome);
      expect(c.tipo).toBe(tarefas.tipoNaEtiqueta(empresa.regime, c.departamento));
    }
    expect(EMPRESAS_DE_TESTE.filter(e => !caixas.some(c => c.codigo === e.codigo)).map(e => e.codigo)).toEqual([9102]);
  });

  it('as fileiras: a cheia, a de uma caixa e a de dois anos', () => {
    const cheia = naFileira(1, 1);
    expect(cheia).toHaveLength(8);
    expect(new Set(cheia.map(c => c.codigo)).size).toBe(8);
    expect(new Set(cheia.map(c => c.ano))).toEqual(new Set([2026]));
    expect(new Set(cheia.map(c => c.tipo))).toEqual(new Set(['PJ-F', 'PJ-C']));
    expect(naFileira(2, 1)).toHaveLength(1);
    expect(new Set(naFileira(3, 2).map(c => c.ano))).toEqual(new Set([2024, 2025]));
    expect(ids(naFileira(4, 3))).toEqual(['14-2025-F-001', '14-2025-F-002']);
  });

  it('o que está retirado: envelope há 2 dias, caixa inteira há 12 e o envelope de 2022', () => {
    expect(af.emprestados(caixas, AGORA_DE_TESTE).map(x => [x.caixa.id, x.envelope?.competencia || null, x.dias])).toEqual([
      ['902-2024-F-001', null, 12], ['41-2022-C-001', '2022-08', 5], ['14-2026-F-001', '2026-03', 2],
    ]);
  });

  it('sem prateleira, lugar escrito à mão, entregue, descartada e as que já podem voltar', () => {
    expect(ids(caixas.filter(c => !c.local))).toEqual(['901-2025-P-001']);
    expect(ids(caixas.filter(c => c.local === 'Sala dos fundos'))).toEqual(['9103-2025-F-001']);
    const entregues = caixas.filter(c => c.devolvidaEm);
    expect(entregues.map(c => [c.id, c.devolvidaPara, c.devolvidaEm])).toEqual([['33-2021-F-001', 'Sr. Exemplo (teste)', '2026-10-20']]);
    expect(ids(caixas.filter(c => c.descartadaEm))).toEqual(['9101-2019-F-001']);
    const podem = af.paraDevolver(caixas, '2026-11-18');
    expect(ids(podem).sort()).toEqual(['41-2022-C-001', '41-2022-F-001']);
    expect(podem.map(c => af.situacaoDaCaixa(c)).sort()).toEqual(['envelope-fora', 'no-lugar']);
  });

  it('os impressos esperando: sem caixa, com duas para escolher e com uma só', () => {
    const fila = af.aguardandoArquivamento(impressos, caixas);
    expect(fila.map(x => {
      const lido = af.procurarEnvelope(caixas, x);
      return [x.id, lido.situacao === 'solto' ? lido.caixas.length : -1, af.diasDesde(x.impressoEm, AGORA_DE_TESTE)];
    })).toEqual([['903-P-2026-10', 0, 8], ['14-F-2025-10', 2, 3], ['27-F-2026-10', 1, 1]]);
  });

  it('o repositório na memória nasce com eles; o que não vier fica vazio', async () => {
    const repo = criarArquivoFisicoMemoria(() => 'teste', { caixas, impressos });
    expect(repo.caixas().lista).toEqual(caixas);
    expect(repo.impressos().lista).toEqual(impressos);
    expect(await repo.criar(caixas[0])).toBe('Essa caixa já existe.');
    const vazio = criarArquivoFisicoMemoria(() => 'teste', {});
    expect(vazio.caixas().lista).toEqual([]);
    expect(vazio.impressos().lista).toEqual([]);
    expect(vazio.empresasDeExemplo).toEqual([]);
  });

  it('a lista de empresas vem do repositório: a dos testes ou a dos exemplos', () => {
    expect(criarArquivoFisicoMemoria(() => 'teste', { empresas: EMPRESAS_DE_TESTE }).empresasDeExemplo).toEqual(EMPRESAS_DE_TESTE);
    expect(criarArquivoFisicoMemoria(() => 'teste').empresasDeExemplo).toBe(EMPRESAS_DE_EXEMPLO);
  });

  it('"Guardar os que faltam" com os meses da grade não grava mês que ainda não fechou', async () => {
    const repo = criarArquivoFisicoMemoria(() => 'teste', { caixas, impressos });
    const c = repo.caixas().lista.find(x => x.id === '27-2026-F-001')!;
    const { faltam } = af.gradeDaJanela(c, repo.impressos().lista, new Date('2026-12-23T15:00:00.000Z'));
    expect(faltam).toEqual(['2026-10', '2026-11']);
    const envelopes = faltam.map(competencia => ({ codigo: c.codigo, departamento: c.departamento, competencia }));
    const r = await guardarVarios(repo, [{ caixa: c.id, rotulo: '27 · Caixa 001', envelopes }], { quem: 'teste' });
    expect([r.problema, r.falhas]).toEqual(['', 0]);
    const depois = repo.caixas().lista.find(x => x.id === c.id)!;
    expect(af.mesesDosEnvelopes(depois)).toBe('jan–nov');
    // o que estava impresso sai da fila junto
    expect(repo.impressos().lista.map(x => x.id)).not.toContain('27-F-2026-10');
  });

  it('o que se grava antes da primeira leitura não se perde', async () => {
    const novo = () => criarArquivoFisicoMemoria(() => 'teste', { caixas, impressos });
    const confirmar = novo();
    expect(await confirmar.confirmarArquivamento('27-F-2026-10', '27-2026-F-001', 'teste', AGORA_DE_TESTE.toISOString())).toBe('');
    expect(confirmar.impressos().lista.map(x => x.id)).not.toContain('27-F-2026-10');

    const registrar = criarArquivoFisicoMemoria(() => 'teste', { caixas });
    expect(await registrar.registrarImpressos(impressos)).toBe('');
    expect(registrar.impressos().lista).toEqual(impressos);

    const excluir = criarArquivoFisicoMemoria(() => 'teste', { caixas: [{ ...caixas[0], envelopes: [] }] });
    expect(await excluir.excluir(caixas[0].id)).toBe('');
    expect(excluir.caixas().lista).toEqual([]);
  });
});
