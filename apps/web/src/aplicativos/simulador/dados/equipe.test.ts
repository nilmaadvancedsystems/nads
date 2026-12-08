import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { diaDaPessoa, doSimulador, equipeVazia, faltaNaPessoa, folgasParaTrocar, limparEquipe, montarEscala, novaPessoa, type Equipe, type Pessoa } from './equipe';
import { EXEMPLOS } from './jornadaDeTrabalho';
import { lerPlanilhaDaEquipe } from './planilhaDaEquipe';

const equipe = (p: Partial<Pessoa>, e: Partial<Equipe> = {}): Equipe => {
  const base = { ...equipeVazia(), ...e };
  return { ...base, pessoas: [novaPessoa(base, { nome: 'Ana', sexo: 'M', folga1: 0, ...p })] };
};
const codigos = (e: Equipe, mes: string) => montarEscala(e, mes).linhas[0].dias.map(d => d.c).join(' ');

describe('a escala da equipe', () => {
  it('quem não trabalha aos domingos folga no domingo e na 1ª folga; o Natal vira feriado', () => {
    const l = montarEscala(equipe({}), '2026-12').linhas[0];
    expect(l.dias.filter(d => d.c === 'F').map(d => d.data.slice(8))).toEqual(['06', '07', '13', '14', '20', '21', '27', '28']);
    expect(l.dias[24].c).toBe('FER');
    expect(l.alertas).toEqual([]);
  });
  it('quem trabalha aos domingos folga em 1 a cada 3 no comércio, 4 nas demais e 2 para as mulheres, sempre com 2 folgas na semana', () => {
    const p = { trabalhaDomingo: true, domingo: 'sab', folga2: 3 };
    for (const [e, n] of [[equipe(p), 3], [equipe(p, { ramo: 'demais' }), 4], [equipe({ ...p, sexo: 'F' }), 2]] as const) {
      for (const mes of ['2027-01', '2027-02', '2027-03', '2027-05']) {
        const l = montarEscala(e, mes).linhas[0];
        expect(l.domingoACada).toBe(n);
        expect(l.domingosSeguidos).toBeLessThan(n);
        expect(l.semanas.every(s => s.folgas >= 2)).toBe(true);
        expect(l.maiorSequencia).toBeLessThanOrEqual(6);
        expect(l.alertas).toEqual([]);
      }
    }
  });
  it('trabalha no feriado só quem está marcado; o feriado da cidade também conta', () => {
    const feriados = { '2026-12-11': 'Aniversário da cidade' };
    expect(diaDaPessoa(equipe({}, { feriados }).pessoas[0], '2026-12-11', equipe({}, { feriados })).c).toBe('FER');
    expect(codigos(equipe({ trabalhaFeriado: true }, { feriados }), '2026-12')).not.toContain('FER');
  });
  it('o ajuste vale sobre a automática, e quem está fora da empresa não aparece', () => {
    const e = equipe({ admissao: '2026-12-03', ajustes: { '2026-12-08': { c: 'FE' }, '2026-12-09': { c: 'T', horario: 'sab' } } });
    const d = montarEscala(e, '2026-12').linhas[0].dias;
    expect([d[0].c, d[2].c, d[7].c, d[8].total]).toEqual([null, 'T', 'FE', 240]);
  });
  it('avisa: mais de 6 dias seguidos (mesmo vindo do mês anterior), horas acima do limite e folga a menos', () => {
    const ajustes = Object.fromEntries(['2026-11-29', '2026-11-30', '2026-12-06', '2026-12-20', '2026-12-21'].map(d => [d, { c: 'T' as const }]));
    const l = montarEscala(equipe({ ajustes }), '2026-12').linhas[0];
    expect(l.maiorSequencia).toBeGreaterThan(6);
    expect(l.alertas.join(' ')).toContain('dias seguidos');
    expect(l.alertas.join(' ')).toContain('Semana de 14/12: 1 folga, e a regra pede 2.');
    expect(l.alertas.join(' ')).toContain('acima de 44h');
  });
  it('avisa as 11h entre jornadas e o horário fora da regra', () => {
    const e = equipe({ ajustes: { '2026-12-09': { c: 'T', horario: 'noite' } } }, { horarios: [...equipeVazia().horarios, { id: 'noite', nome: 'Noite', h: ['14:00', '18:00', '19:00', '23:30'] }] });
    const a = montarEscala(e, '2026-12').linhas[0].alertas.join(' ');
    expect(a).toContain('Menos de 11h de descanso entre 09/12 e 10/12');
    expect(a).toContain('Horário Noite');
  });
  it('o que falta no cadastro e as folgas para trocar', () => {
    const e = equipe({ trabalhaDomingo: true });
    expect(faltaNaPessoa(e.pessoas[0], e)).toBe('Falta o horário de domingo');
    expect(folgasParaTrocar(equipe({}).pessoas[0], '2026-12-09', equipe({}))).toEqual(['2026-12-07', '2026-12-13']);
  });
  it('traz os funcionários do simulador com os horários e a folga deles', () => {
    const e = doSimulador(equipeVazia(), [{ nome: 'Caixa', dias: EXEMPLOS[2].dias, tipos: [] }]);
    expect(e.pessoas[0]).toMatchObject({ nome: 'Caixa', sabado: '', folga1: 5, trabalhaDomingo: false });
    expect(faltaNaPessoa(e.pessoas[0], e)).toBe('');
  });
  it('guardar e ler de volta dá a mesma equipe; o que não presta é recusado', () => {
    const e = equipe({ ajustes: { '2026-12-08': { c: 'F' } } });
    expect(limparEquipe(JSON.parse(JSON.stringify(e)))).toEqual(e);
    expect(limparEquipe({ pessoas: 'x' })).toBeNull();
    expect(limparEquipe({ horarios: [null], pessoas: [null, { folga1: 99, semana: 'nada' }] })?.pessoas[1]).toMatchObject({ folga1: 5, semana: '' });
  });
});

describe('a planilha Gerador de Escala de Trabalho', () => {
  const arquivo = (abas: Record<string, unknown[][]>) => {
    const wb = XLSX.utils.book_new();
    for (const [n, l] of Object.entries(abas)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(l), n);
    return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  };
  const topo = [['Título'], [null], [null], [null], ['Cabeçalho']];
  it('lê os horários, os empregados, os ajustes por período, os feriados da cidade e o mês', () => {
    const r = lerPlanilhaDaEquipe(arquivo({
      Escala: [['Mês', 'Dezembro', null, null, null, null, 'Ano', null, 2026]],
      Empregados: [...topo, [1, 'ANA', 'Caixa', 'F', null, null, 'H1', 'SAB', null, 'N', 'N', 'Ter', null, 2], [2, null]],
      'Horários': [...topo, ['H1', 'Seg a Sex', 8 / 24, 11 / 24, 13 / 24, 18 / 24], ['H2', null], ['SAB', null, 8 / 24, null, null, 12 / 24]],
      Ajustes: [...topo, ['ANA', 46372, 46374, 'FE']],
      Feriados: [...topo, [46381, 'Natal'], [46368, 'Aniversário da cidade']],
      'Configuração': [[null], [null], [null], [null], [null, 'Nome', 'LOJA'], [null, 'Atividade', 'Móveis'], [null, 'Ramo', 'Comércio']],
    }));
    if ('erro' in r) throw new Error(r.erro);
    expect(r.mes).toBe('2026-12');
    expect(r.equipe).toMatchObject({ empresa: 'LOJA', atividade: 'Móveis', ramo: 'comercio', feriados: { '2026-12-12': 'Aniversário da cidade' } });
    expect(r.equipe.horarios.map(h => h.h)).toEqual([['08:00', '11:00', '13:00', '18:00'], ['08:00', '12:00', '', '']]);
    expect(r.equipe.pessoas[0]).toMatchObject({ nome: 'ANA', sexo: 'F', folga1: 1, grupo: 2 });
    expect(Object.keys(r.equipe.pessoas[0].ajustes)).toEqual(['2026-12-16', '2026-12-17', '2026-12-18']);
  });
  it('recusa outra planilha', () => {
    expect(lerPlanilhaDaEquipe(arquivo({ Plan1: [['x']] }))).toHaveProperty('erro');
  });
});
