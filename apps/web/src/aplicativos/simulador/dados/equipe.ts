// A Escala da equipe no Simulador de jornada (08/12/2026: "quero que integre essa planilha no simulador"): a planilha
// Gerador de Escala de Trabalho, de Sávio Marques (DP da Nilma), com as mesmas regras. A pessoa cadastra os horários e a
// equipe, e o mês sai montado:
// - quem não trabalha aos domingos folga todo domingo e na 1ª folga;
// - quem trabalha aos domingos: na semana do domingo de folga, o domingo e a 1ª folga; nas outras, a 1ª e a 2ª folga. O
//   domingo de folga gira pelo grupo (comércio, 1 a cada 3 semanas; demais atividades, 4; mulheres, 2: CLT, art. 386);
// - no feriado, FER, a não ser que a pessoa trabalhe em feriados ou já esteja de folga;
// - o ajuste à mão (troca de folga, férias, licença, afastamento, outro horário) vale sobre a escala automática.
// A conferência é por semana, de segunda a domingo, com a regra que vale no domingo dela. Só contas, sem tela e sem banco.
import {
  conferirDia, DIA_EM_BRANCO, faseDaData, descansosExigidos, horas, minutos, somarDias, dataBr,
  type DiaConferido, type Fase, type Horarios,
} from './jornadaDeTrabalho';
import { feriadosNacionais, semanasDoMes } from './mes';

export type Ramo = 'comercio' | 'demais';
export type CodigoDoDia = 'T' | 'F' | 'FER' | 'FE' | 'L' | 'A';

export const CODIGOS: readonly { valor: CodigoDoDia; rotulo: string }[] = [
  { valor: 'T', rotulo: 'Trabalho' },
  { valor: 'F', rotulo: 'Folga' },
  { valor: 'FER', rotulo: 'Feriado' },
  { valor: 'FE', rotulo: 'Férias' },
  { valor: 'L', rotulo: 'Licença' },
  { valor: 'A', rotulo: 'Afastamento' },
];
export const nomeDoCodigo = (c: CodigoDoDia): string => CODIGOS.find(x => x.valor === c)?.rotulo || '';

export interface HorarioDaEquipe { id: string; nome: string; h: Horarios }
/** o dia mudado à mão; horario só no T (sem ele, o horário de costume da pessoa) */
export interface AjusteDoDia { c: CodigoDoDia; horario?: string }

export interface Pessoa {
  id: string;
  nome: string;
  funcao: string;
  sexo: 'F' | 'M' | '';
  /** aaaa-mm-dd ou '' */
  admissao: string;
  desligamento: string;
  /** o id do horário ('' = não trabalha) */
  semana: string;
  sabado: string;
  domingo: string;
  trabalhaDomingo: boolean;
  trabalhaFeriado: boolean;
  /** 0 = segunda … 5 = sábado */
  folga1: number;
  folga2: number;
  /** 1 a 4: gira o domingo de folga */
  grupo: number;
  ajustes: Record<string, AjusteDoDia>;
}

export interface Equipe {
  empresa: string;
  atividade: string;
  ramo: Ramo;
  horarios: HorarioDaEquipe[];
  /** os feriados da cidade e do estado: data → nome */
  feriados: Record<string, string>;
  pessoas: Pessoa[];
}

export const MAXIMO_DE_PESSOAS = 60;
export const novoId = (): string => Math.random().toString(36).slice(2, 9);

export function equipeVazia(): Equipe {
  return {
    empresa: '', atividade: '', ramo: 'comercio', feriados: {}, pessoas: [],
    horarios: [
      { id: 'h1', nome: 'Segunda a sexta', h: ['08:00', '12:00', '13:00', '17:00'] },
      { id: 'sab', nome: 'Sábado', h: ['08:00', '12:00', '', ''] },
    ],
  };
}

/** a pessoa nova já vem com a folga e o grupo menos usados, para a equipe não folgar toda junto */
export function novaPessoa(e: Equipe, base: Partial<Pessoa> = {}): Pessoa {
  const menosUsado = (opcoes: number[], usados: number[]) => opcoes.reduce((m, o) => (usados.filter(u => u === o).length < usados.filter(u => u === m).length ? o : m));
  const folga1 = base.folga1 ?? menosUsado([0, 1, 2, 3, 4, 5], e.pessoas.map(p => p.folga1));
  return {
    id: novoId(), nome: '', funcao: '', sexo: '', admissao: '', desligamento: '',
    semana: e.horarios[0]?.id || '', sabado: e.horarios[1]?.id || '', domingo: '',
    trabalhaDomingo: false, trabalhaFeriado: false, folga1, folga2: (folga1 + 3) % 6,
    grupo: menosUsado([1, 2, 3, 4], e.pessoas.map(p => p.grupo)), ajustes: {}, ...base,
  };
}

/** de quantas em quantas semanas a pessoa folga no domingo, no mínimo */
export function semanasDoDomingo(p: Pick<Pessoa, 'sexo'>, ramo: Ramo): number {
  return p.sexo === 'F' ? 2 : ramo === 'comercio' ? 3 : 4;
}

/** o que falta no cadastro para a escala sair certa ('' = nada) */
export function faltaNaPessoa(p: Pessoa, e: Equipe): string {
  const existe = (id: string) => e.horarios.some(h => h.id === id);
  if (!p.nome.trim()) return 'Falta o nome';
  if (!existe(p.semana)) return 'Falta o horário de segunda a sexta';
  if (p.trabalhaDomingo && !p.sexo) return 'Falta o sexo (muda a regra do domingo)';
  if (p.trabalhaDomingo && !existe(p.domingo)) return 'Falta o horário de domingo';
  if (p.trabalhaDomingo && p.folga1 === p.folga2) return 'A 2ª folga deve ser outro dia';
  return '';
}

// ——— a escala ———

const diaDaSemana = (iso: string) => (new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))).getDay() + 6) % 7;
/** as semanas desde 01/01/2024, uma segunda-feira (a mesma conta da planilha, para o domingo cair igual) */
const numeroDaSemana = (iso: string) => Math.floor((Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) - Date.UTC(2024, 0, 1)) / 86400000 / 7);

export function nomeDoFeriado(iso: string, e: Equipe): string {
  return e.feriados[iso] || feriadosNacionais(Number(iso.slice(0, 4)))[iso] || '';
}

export interface DiaDaPessoa {
  data: string;
  /** null = fora da empresa (antes da admissão ou depois do desligamento) */
  c: CodigoDoDia | null;
  h: Horarios;
  horario: string;
  total: number;
  conferido: DiaConferido;
  mudado: boolean;
}

/** o código e o horário do dia pela escala automática, sem o ajuste à mão */
function automatico(p: Pessoa, data: string, dow: number, e: Equipe): CodigoDoDia {
  const domingoDeFolga = !p.trabalhaDomingo || (numeroDaSemana(data) + p.grupo) % semanasDoDomingo(p, e.ramo) === 0;
  if (dow === 6 ? domingoDeFolga : dow === p.folga1 || (!domingoDeFolga && dow === p.folga2)) return 'F';
  if (nomeDoFeriado(data, e) && !p.trabalhaFeriado) return 'FER';
  return (dow === 6 ? p.domingo : dow === 5 ? p.sabado : p.semana) ? 'T' : 'F';
}

export function diaDaPessoa(p: Pessoa, data: string, e: Equipe): DiaDaPessoa {
  const dow = diaDaSemana(data);
  const ajuste = p.ajustes[data];
  const fora = (p.admissao && data < p.admissao) || (p.desligamento && data > p.desligamento);
  const c = fora ? null : ajuste ? ajuste.c : automatico(p, data, dow, e);
  const costume = (dow === 6 ? p.domingo : dow === 5 ? p.sabado : p.semana) || p.semana;
  const horario = c === 'T' ? ajuste?.horario || costume : '';
  const h = e.horarios.find(x => x.id === horario)?.h || DIA_EM_BRANCO;
  const conferido = conferirDia(h, false);
  return { data, c, h, horario, total: conferido.total, conferido, mudado: !fora && !!ajuste };
}

export interface SemanaDaPessoa { segunda: string; total: number; folgas: number; fase: Fase; exigidas: number; acima: boolean; faltaFolga: boolean }
export interface LinhaDaEscala {
  pessoa: Pessoa;
  /** só os dias do mês */
  dias: DiaDaPessoa[];
  semanas: SemanaDaPessoa[];
  total: number;
  folgas: number;
  maiorSequencia: number;
  domingosSeguidos: number;
  domingoACada: number;
  alertas: string[];
}
export interface EscalaDoMes {
  mes: string;
  dias: { data: string; dow: number; feriado: string }[];
  linhas: LinhaDaEscala[];
  /** quantas pessoas trabalham em cada dia */
  trabalhando: number[];
  comAlerta: number;
}

export function montarEscala(e: Equipe, mes: string): EscalaDoMes {
  const semanas = semanasDoMes(mes);
  const todas = semanas.flat();
  // 5 semanas para trás: os dias e os domingos seguidos que começaram no mês anterior
  const inicio = somarDias(todas[0], -35);
  const datas = Array.from({ length: 35 + todas.length }, (_, i) => somarDias(inicio, i));
  const dias = todas.filter(d => d.startsWith(mes)).map(data => ({ data, dow: diaDaSemana(data), feriado: nomeDoFeriado(data, e) }));

  const linhas = e.pessoas.map((p): LinhaDaEscala => {
    const tudo = datas.map(d => diaDaPessoa(p, d, e));
    const doMes = tudo.filter(d => d.data.startsWith(mes));
    const alertas: string[] = [];
    const falta = faltaNaPessoa(p, e);
    if (falta) alertas.push(falta + '.');

    let seq = 0, maiorSequencia = 0, dom = 0, domingosSeguidos = 0;
    tudo.forEach((d, i) => {
      const noMes = d.data.startsWith(mes);
      seq = d.c === 'T' ? seq + 1 : 0;
      if (noMes) maiorSequencia = Math.max(maiorSequencia, seq);
      if (i % 7 === 6) {
        dom = d.c === 'T' ? dom + 1 : 0;
        if (noMes) domingosSeguidos = Math.max(domingosSeguidos, dom);
      }
    });
    const domingoACada = semanasDoDomingo(p, e.ramo);
    if (maiorSequencia > 6) alertas.push(maiorSequencia + ' dias seguidos de trabalho: o máximo é 6.');
    if (domingosSeguidos >= domingoACada) alertas.push((domingosSeguidos === 1 ? '1 domingo' : domingosSeguidos + ' domingos seguidos') + ' de trabalho: precisa folgar em 1 a cada ' + domingoACada + '.');

    const porSemana = semanas.map((ds, k): SemanaDaPessoa => {
      const da = tudo.slice(35 + k * 7, 42 + k * 7);
      const fase = faseDaData(ds[6]);
      const total = da.reduce((t, d) => t + d.total, 0);
      const folgas = da.filter(d => d.c === 'F').length;
      const exigidas = descansosExigidos(fase);
      // a semana com férias, licença, afastamento, admissão ou desligamento não cobra as folgas
      const parcial = da.some(d => d.c === null || d.c === 'FE' || d.c === 'L' || d.c === 'A');
      return { segunda: ds[0], total, folgas, fase, exigidas, acima: total > fase * 60, faltaFolga: !parcial && folgas < exigidas };
    });
    for (const s of porSemana) {
      const quando = 'Semana de ' + dataBr(s.segunda).slice(0, 5) + ': ';
      if (s.acima) alertas.push(quando + horas(s.total) + ', acima de ' + s.fase + 'h.');
      if (s.faltaFolga) alertas.push(quando + (s.folgas === 1 ? '1 folga' : s.folgas + ' folgas') + ', e a regra pede ' + s.exigidas + '.');
    }
    // as 11h entre uma jornada e a outra (CLT, art. 66)
    const curto = tudo.findIndex((d, i) => {
      const antes = tudo[i - 1];
      return d.data.startsWith(mes) && !!antes && antes.conferido.fim != null && d.conferido.inicio != null && 1440 - antes.conferido.fim + d.conferido.inicio < 660;
    });
    if (curto > 0) alertas.push('Menos de 11h de descanso entre ' + dataBr(tudo[curto - 1].data).slice(0, 5) + ' e ' + dataBr(tudo[curto].data).slice(0, 5) + '.');
    // o horário com problema (intervalo, 8h por dia)
    const ruins = new Set(doMes.filter(d => d.conferido.avisos.some(a => a.tom === 'bad' || a.tom === 'warn')).map(d => d.horario));
    for (const id of ruins) {
      const x = e.horarios.find(q => q.id === id) as HorarioDaEquipe;
      const a = conferirDia(x.h, false).avisos.find(q => q.tom === 'bad' || q.tom === 'warn');
      alertas.push('Horário ' + (x.nome || 'sem nome') + ': ' + (a?.texto || ''));
    }
    // o horário vazio ou pela metade deixaria a semana "dentro" sem contar as horas
    if (doMes.some(d => d.c === 'T' && d.total === 0) && !falta) alertas.push('Há dia de trabalho com o horário em branco.');

    return { pessoa: p, dias: doMes, semanas: porSemana, total: doMes.reduce((t, d) => t + d.total, 0), folgas: doMes.filter(d => d.c === 'F').length, maiorSequencia, domingosSeguidos, domingoACada, alertas };
  });
  return { mes, dias, linhas, trabalhando: dias.map((_, i) => linhas.filter(l => l.dias[i].c === 'T').length), comAlerta: linhas.filter(l => l.alertas.length).length };
}

/** as folgas da mesma semana com que o dia de trabalho pode trocar */
export function folgasParaTrocar(p: Pessoa, data: string, e: Equipe): string[] {
  const segunda = somarDias(data, -diaDaSemana(data));
  return Array.from({ length: 7 }, (_, i) => somarDias(segunda, i)).filter(d => d !== data && diaDaPessoa(p, d, e).c === 'F');
}

/** a entrada e a saída do dia, para a célula e o papel */
export function entradaESaida(h: Horarios): [string, string] {
  const cheios = h.filter(x => minutos(x) != null);
  return [cheios[0] || '', cheios.at(-1) || ''];
}

// ——— trazer do simulador ———

/** os funcionários do simulador viram pessoas da equipe; os horários iguais viram um só */
export function doSimulador(e: Equipe, funcionarios: readonly { nome: string; dias: readonly Horarios[]; tipos: readonly string[] }[]): Equipe {
  let nova: Equipe = { ...e, horarios: e.horarios.slice() };
  const idDo = (h: Horarios, nome: string): string => {
    if (h.every(x => !x)) return '';
    const igual = nova.horarios.find(x => x.h.join() === h.join());
    if (igual) return igual.id;
    const id = novoId();
    nova.horarios.push({ id, nome: nome + ' ' + entradaESaida(h).join(' às '), h });
    return id;
  };
  for (const f of funcionarios) {
    if (nova.pessoas.length >= MAXIMO_DE_PESSOAS) break;
    const d = f.dias.map((h, i) => (f.tipos[i] === 'folga' ? DIA_EM_BRANCO : h));
    const util = d.slice(0, 5).find(h => h.some(Boolean)) || DIA_EM_BRANCO;
    const livre = d.slice(0, 6).map((h, i) => (h.every(x => !x) ? i : -1)).filter(i => i >= 0);
    const domingo = idDo(d[6], 'Domingo');
    const semana = idDo(util, 'Segunda a sexta');
    const sabado = idDo(d[5], 'Sábado');
    const folga1 = livre.at(-1);
    const p = novaPessoa(nova, { nome: f.nome, semana, sabado, domingo, trabalhaDomingo: !!domingo, ...(folga1 == null ? {} : { folga1 }) });
    nova = { ...nova, pessoas: [...nova.pessoas, livre.length > 1 ? { ...p, folga2: livre[0] } : p] };
  }
  return nova;
}

// ——— guardar e mandar ———

const HORA = /^\d{2}:\d{2}$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const texto = (x: unknown, n: number) => (typeof x === 'string' ? x.slice(0, n) : '');
const objeto = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const inteiro = (x: unknown, de: number, ate: number, senao: number) => (Number.isInteger(x) && (x as number) >= de && (x as number) <= ate ? (x as number) : senao);

/** o que veio do navegador, do link ou da planilha, só com o que existe e no formato certo (null: não é uma equipe) */
export function limparEquipe(x: unknown): Equipe | null {
  const o = objeto(x);
  if (!Array.isArray(o.pessoas) || !Array.isArray(o.horarios)) return null;
  const horarios = o.horarios.slice(0, 40).map((v): HorarioDaEquipe => {
    const q = objeto(v);
    const h = Array.isArray(q.h) ? q.h : [];
    return { id: texto(q.id, 20) || novoId(), nome: texto(q.nome, 40), h: [0, 1, 2, 3].map(i => (typeof h[i] === 'string' && HORA.test(h[i]) ? h[i] : '')) as unknown as Horarios };
  });
  const id = (v: unknown) => (horarios.some(h => h.id === v) ? (v as string) : '');
  const data = (v: unknown) => (typeof v === 'string' && DATA.test(v) ? v : '');
  return {
    empresa: texto(o.empresa, 80), atividade: texto(o.atividade, 80), ramo: o.ramo === 'demais' ? 'demais' : 'comercio', horarios,
    feriados: Object.fromEntries(Object.entries(objeto(o.feriados)).filter(([d]) => DATA.test(d)).slice(0, 100).map(([d, n]) => [d, texto(n, 60) || 'Feriado'])),
    pessoas: o.pessoas.slice(0, MAXIMO_DE_PESSOAS).map((v): Pessoa => {
      const q = objeto(v);
      const ajustes: Record<string, AjusteDoDia> = {};
      for (const [d, a] of Object.entries(objeto(q.ajustes)).slice(0, 2000)) {
        const c = CODIGOS.find(k => k.valor === objeto(a).c)?.valor;
        const horario = id(objeto(a).horario);
        if (DATA.test(d) && c) ajustes[d] = { c, ...(c === 'T' && horario ? { horario } : {}) };
      }
      return {
        id: texto(q.id, 20) || novoId(), nome: texto(q.nome, 60), funcao: texto(q.funcao, 40), sexo: q.sexo === 'F' || q.sexo === 'M' ? q.sexo : '',
        admissao: data(q.admissao), desligamento: data(q.desligamento), semana: id(q.semana), sabado: id(q.sabado), domingo: id(q.domingo),
        trabalhaDomingo: q.trabalhaDomingo === true, trabalhaFeriado: q.trabalhaFeriado === true,
        folga1: inteiro(q.folga1, 0, 5, 5), folga2: inteiro(q.folga2, 0, 5, 2), grupo: inteiro(q.grupo, 1, 4, 1), ajustes,
      };
    }),
  };
}
