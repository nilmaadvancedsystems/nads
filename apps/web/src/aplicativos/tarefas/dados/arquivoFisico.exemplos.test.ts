// Os exemplos do arquivo físico são o ambiente de teste da tela: aqui cada estado que ela precisa mostrar está contado,
// para ninguém tirar um sem perceber. O "hoje" é fixo, em dois dias: um no fim do ano e um em janeiro (o mês passado é
// do outro ano).
import { arquivoFisico as af, tarefas } from '@nads/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { criarArquivoFisicoMemoria, EMPRESAS_DE_EXEMPLO } from './arquivoFisico';

const { tipoNaEtiqueta } = tarefas;
const TEXTOS_LIVRES = ['Sala da diretoria', 'Armário do DP'];
const contar = <T,>(xs: readonly T[], chave: (x: T) => string) => xs.reduce((m, x) => m.set(chave(x), (m.get(chave(x)) || 0) + 1), new Map<string, number>());
const meses = (c: af.Caixa) => af.gradeDaCaixa(c).meses.filter(m => m.envelope).map(m => m.mes);
const ate = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe.each([
  { dia: '2026-12-23', anoEmCurso: 2026, ultimoMes: 11 },
  { dia: '2027-01-05', anoEmCurso: 2026, ultimoMes: 12 },
])('exemplos do arquivo físico em $dia', ({ dia, anoEmCurso, ultimoMes }) => {
  let caixas: readonly af.Caixa[] = [];
  let impressos: readonly af.EnvelopeImpresso[] = [];
  const agora = new Date(dia + 'T15:00:00.000Z');

  beforeAll(() => {
    vi.useFakeTimers();
    vi.setSystemTime(agora);
    const repo = criarArquivoFisicoMemoria(() => 'teste');
    caixas = repo.caixas().lista;
    impressos = repo.impressos().lista;
  });
  afterAll(() => { vi.useRealTimers(); });

  const lugarDe = (c: af.Caixa) => af.lerLugar(c.local);
  const celulas = () => contar(caixas.filter(c => lugarDe(c)), c => af.codigoDoLugar(lugarDe(c)!));
  const envelopes = () => caixas.flatMap(c => c.envelopes.map(e => ({ c, e })));

  it('os ids não se repetem e toda caixa volta igual do banco', () => {
    expect(new Set(caixas.map(c => c.id)).size).toBe(caixas.length);
    for (const c of caixas) expect(af.lerCaixa(c.id, af.paraOBanco(c))).toEqual(c);
    expect(caixas.length).toBeGreaterThanOrEqual(70);
    expect(caixas.length).toBeLessThanOrEqual(90);
  });

  it('as empresas são de 12 a 14, todas com nome', () => {
    const n = new Set(caixas.map(c => c.codigo)).size;
    expect(n).toBeGreaterThanOrEqual(12);
    expect(n).toBeLessThanOrEqual(14);
    for (const c of caixas) expect(c.nome).not.toMatch(/^$|empresa \d/i);
  });

  it('a lista de empresas dos exemplos: o mesmo nome e o regime das caixas, mais duas sem caixa', () => {
    expect(new Set(EMPRESAS_DE_EXEMPLO.map(x => x.codigo)).size).toBe(EMPRESAS_DE_EXEMPLO.length);
    for (const c of caixas) {
      const x = EMPRESAS_DE_EXEMPLO.find(y => y.codigo === c.codigo)!;
      expect(x.nome).toBe(c.nome);
      expect(c.tipo).toBe(tipoNaEtiqueta(x.regime, c.departamento));
    }
    const semCaixa = EMPRESAS_DE_EXEMPLO.filter(x => !caixas.some(c => c.codigo === x.codigo));
    expect(semCaixa.map(x => x.codigo)).toEqual([9001, 9002]);
  });

  it('a grade é variada: dentro de 6 x 6, com células vazias, uma cheia e uma com uma caixa só', () => {
    for (const c of caixas) {
      const l = lugarDe(c);
      if (!l) expect(['', ...TEXTOS_LIVRES]).toContain(c.local);
      else expect(l.prateleira <= 6 && l.fileira <= 6).toBe(true);
    }
    const n = [...celulas().values()];
    expect(36 - n.length).toBeGreaterThanOrEqual(6);
    expect(Math.max(...n)).toBeGreaterThanOrEqual(14);
    expect(n).toContain(1);
    expect(new Set(n).size).toBeGreaterThanOrEqual(4);
    const porPrateleira = contar([...celulas().keys()], k => k.split('-')[0]);
    expect(porPrateleira.size).toBe(6);
    for (const fileiras of porPrateleira.values()) expect(fileiras).toBeGreaterThanOrEqual(3);
  });

  it('há caixas com lugar escrito à mão e sem lugar', () => {
    expect(caixas.filter(c => TEXTOS_LIVRES.includes(c.local))).toHaveLength(2);
    expect(caixas.filter(c => !c.local)).toHaveLength(2);
  });

  it('há coisas fora do lugar, duas com a mesma pessoa em fileiras diferentes', () => {
    const fora = af.emprestados(caixas, agora);
    expect(fora.filter(x => !x.envelope).map(x => x.dias)).toContain(12);
    const avulsos = fora.filter(x => x.envelope);
    expect(avulsos.map(x => x.dias)).toEqual(expect.arrayContaining([0, 1, 4, 9]));
    for (const x of fora) expect(x.retirada.quem).toContain('(exemplo)');
    const fileirasPorPessoa = avulsos.reduce((m, x) => m.set(x.retirada.quem, (m.get(x.retirada.quem) || new Set()).add(x.caixa.local)), new Map<string, Set<string>>());
    expect([...fileirasPorPessoa.values()].some(s => s.size >= 2)).toBe(true);
  });

  it('há histórico de quem já levou, de caixa e de envelope', () => {
    const voltou = (rs: readonly af.Retirada[]) => rs.some(r => r.devolvidaEm && r.em < r.devolvidaEm && r.devolvidaEm < agora.toISOString());
    expect(caixas.filter(c => voltou(c.retiradas)).length).toBeGreaterThanOrEqual(2);
    expect(envelopes().filter(x => voltou(x.e.retiradas)).length).toBeGreaterThanOrEqual(1);
  });

  it('há caixas com o cliente, caixas que já podem voltar e caixas que vencem no 1º de janeiro que vem', () => {
    const comCliente = caixas.filter(c => c.devolvidaEm);
    expect(comCliente).toHaveLength(2);
    for (const c of comCliente) {
      expect(c.devolvidaPara).toContain('(exemplo)');
      expect(c.devolvidaEm >= af.devolucaoLiberadaEm(c)).toBe(true);
    }
    const podem = af.paraDevolver(caixas, dia);
    const porEmpresa = contar(podem, c => String(c.codigo));
    expect(porEmpresa.size).toBeGreaterThanOrEqual(3);
    expect(Math.max(...porEmpresa.values())).toBeGreaterThanOrEqual(4);
    const proximoAno = Number(dia.slice(0, 4)) + 1;
    expect(caixas.filter(c => af.devolucaoLiberadaEm(c) === proximoAno + '-01-01').length).toBeGreaterThanOrEqual(2);
  });

  it('há uma empresa com as caixas 001 e 002, sem repetir mês', () => {
    const segundas = caixas.filter(c => c.numero === 2);
    expect(segundas).toHaveLength(1);
    const s = segundas[0];
    const primeira = caixas.find(c => c.codigo === s.codigo && c.ano === s.ano && c.departamento === s.departamento && c.numero === 1)!;
    expect(meses(primeira).filter(m => meses(s).includes(m))).toEqual([]);
    expect(meses(s).length).toBeGreaterThan(0);
  });

  it('há mês faltando: ano encerrado só até setembro, e o ano em curso até o mês passado', () => {
    expect(caixas.some(c => c.ano < anoEmCurso && meses(c).join() === ate(9).join())).toBe(true);
    const emCurso = caixas.filter(c => c.ano === anoEmCurso);
    expect(emCurso.length).toBeGreaterThan(0);
    for (const c of emCurso) {
      expect(meses(c)).toEqual(ate(ultimoMes));
      expect(c.arquivadaEm <= dia).toBe(true);
    }
    expect(Math.max(...caixas.map(c => c.ano))).toBe(anoEmCurso);
  });

  it('há os três departamentos, e uma empresa com os três no mesmo ano', () => {
    const porEmpresaEAno = caixas.reduce((m, c) => m.set(c.codigo + '/' + c.ano, (m.get(c.codigo + '/' + c.ano) || new Set()).add(c.departamento)), new Map<string, Set<string>>());
    expect([...porEmpresaEAno.values()].some(s => s.size === 3)).toBe(true);
  });

  it('há observação em 3 caixas e em 3 envelopes', () => {
    expect(caixas.filter(c => c.observacoes)).toHaveLength(3);
    const comObs = envelopes().filter(x => x.e.observacao);
    expect(comObs).toHaveLength(3);
    expect(comObs.map(x => x.e.observacao)).toContain('Notas de entrada');
  });

  it('a fila A arquivar tem impressos de três dias, com e sem caixa do ano', () => {
    const fila = af.aguardandoArquivamento(impressos, caixas);
    expect(fila).toHaveLength(impressos.length);
    expect(fila.length).toBeGreaterThanOrEqual(6);
    expect(fila.length).toBeLessThanOrEqual(8);
    expect([...new Set(fila.map(x => af.diasDesde(x.impressoEm, agora)))].sort()).toEqual([1, 3, 8]);
    const destinos = fila.map(x => {
      const lido = af.procurarEnvelope(caixas, x);
      return lido.situacao === 'solto' ? lido.caixas : [];
    });
    expect(destinos.filter(d => d.length === 0)).toHaveLength(1);
    expect(destinos.filter(d => d.length === 2)).toHaveLength(1);
    expect(new Set(destinos.flatMap(d => d.map(c => c.local))).size).toBeGreaterThanOrEqual(3);
  });
});
