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
  const noEscritorio = () => caixas.filter(c => !c.devolvidaEm && !c.descartadaEm);
  const celulas = () => contar(noEscritorio().filter(c => lugarDe(c)), c => af.codigoDoLugar(lugarDe(c)!));
  const envelopes = () => caixas.flatMap(c => c.envelopes.map(e => ({ c, e })));

  it('os ids não se repetem e toda caixa volta igual do banco', () => {
    expect(new Set(caixas.map(c => c.id)).size).toBe(caixas.length);
    for (const c of caixas) expect(af.lerCaixa(c.id, af.paraOBanco(c))).toEqual(c);
    expect(caixas).toHaveLength(169);
    expect(noEscritorio()).toHaveLength(167);
  });

  it('as empresas são 70, com nomes diferentes e de mentira, e códigos de até 3 dígitos (fora a de teste)', () => {
    const porCodigo = new Map(caixas.map(c => [c.codigo, c.nome]));
    expect(porCodigo.size).toBe(70);
    expect(new Set(porCodigo.values()).size).toBe(70);
    for (const [codigo, nome] of porCodigo) {
      expect(nome).toMatch(/EXEMPLO|^(ALFA|BETA|GAMA|DELTA) |^PERSONALY COMPANY$/);
      if (codigo !== 9999) expect(codigo).toBeLessThanOrEqual(999);
    }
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

  it('cada prateleira e fileira tem a quantidade da sala', () => {
    const esperado = [
      [8, 7, 7, 8, 7, 7],
      [3, 2, 3, 0, 0, 0],
      [0, 3, 0, 0, 0, 0],
      [9, 19, 9, 9, 10, 9],
      [8, 9, 8, 8, 6, 0],
      [4, 0, 0, 0, 0, 0],
    ];
    const tem = celulas();
    expect(esperado.map((fileiras, p) => fileiras.map((_, f) => tem.get(af.codigoDoLugar({ prateleira: p + 1, fileira: f + 1 })) || 0))).toEqual(esperado);
    expect([...tem.values()].reduce((a, b) => a + b, 0)).toBe(163);
  });

  it('cada prateleira é de um ano, com a mistura onde a sala tem', () => {
    const anos = (prateleira: number, fileira?: number) => [...new Set(noEscritorio().filter(c => {
      const l = lugarDe(c);
      return l && l.prateleira === prateleira && (!fileira || l.fileira === fileira);
    }).map(c => anoEmCurso - c.ano))].sort();
    expect([1, 2, 3, 4, 6].map(p => anos(p))).toEqual([[0], [1], [4, 5], [3], [4]]);
    expect([1, 2, 3, 4].map(f => anos(5, f))).toEqual([[2], [2], [2], [2]]);
    expect(anos(5, 5)).toEqual([2, 4]);
  });

  it('há 4 caixas sem prateleira: duas com o lugar escrito à mão e duas sem lugar', () => {
    expect(noEscritorio().filter(c => !lugarDe(c))).toHaveLength(4);
    expect(caixas.filter(c => TEXTOS_LIVRES.includes(c.local))).toHaveLength(2);
    expect(caixas.filter(c => !c.local)).toHaveLength(2);
  });

  it('há 3 coisas retiradas: dois envelopes com a mesma pessoa em fileiras diferentes e uma caixa inteira atrasada', () => {
    const fora = af.emprestados(caixas, agora);
    expect(fora.map(x => [!!x.envelope, x.dias])).toEqual([[false, 9], [true, 4], [true, 2]]);
    for (const x of fora) expect(x.retirada.quem).toContain('(exemplo)');
    const avulsos = fora.filter(x => x.envelope);
    expect(new Set(avulsos.map(x => x.retirada.quem)).size).toBe(1);
    expect(new Set(avulsos.map(x => x.caixa.local)).size).toBe(2);
  });

  it('há histórico de quem já levou, de caixa e de envelope', () => {
    const voltou = (rs: readonly af.Retirada[]) => rs.some(r => r.devolvidaEm && r.em < r.devolvidaEm && r.devolvidaEm < agora.toISOString());
    expect(caixas.filter(c => voltou(c.retiradas)).length).toBeGreaterThanOrEqual(2);
    expect(envelopes().filter(x => voltou(x.e.retiradas)).length).toBeGreaterThanOrEqual(1);
  });

  it('há uma caixa entregue ao cliente e uma descartada', () => {
    const entregues = caixas.filter(c => c.devolvidaEm);
    expect(entregues).toHaveLength(1);
    expect(entregues[0].devolvidaPara).toContain('(exemplo)');
    expect(entregues[0].devolvidaEm >= af.devolucaoLiberadaEm(entregues[0])).toBe(true);
    expect(caixas.filter(c => c.descartadaEm)).toHaveLength(1);
  });

  it('há caixas que já podem ser entregues (6 sem impedimento) e caixas que vencem no 1º de janeiro que vem', () => {
    const podem = af.paraDevolver(caixas, dia);
    // as antigas são 8; em janeiro o ano seguinte delas (a Prateleira 4 inteira) também vence
    const antigas = podem.filter(c => c.ano <= anoEmCurso - 4);
    expect(antigas).toHaveLength(8);
    expect(antigas.filter(c => !af.impedimentoDaEntrega(c, agora))).toHaveLength(6);
    expect(podem).toHaveLength(dia.startsWith('2027') ? 73 : 8);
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
    expect(fila).toHaveLength(6);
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
