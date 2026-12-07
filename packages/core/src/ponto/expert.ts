// Traz o banco do Expert Ponto (SQLite) para o formato do nads. Recebe as tabelas já lidas, linha a linha.
import { DIA, minutosDe } from './horas';
import { mesVazio, type AjusteDoDia, type CadastroDoPonto, type DiaDaEscala, type EscalaDoPonto, type FaixaDeExtra, type FuncionarioDoPonto, type LancamentoDoBanco, type MesDoPonto } from './tipos';

export type LinhaDoExpert = Record<string, unknown>;
export type TabelasDoExpert = Record<string, LinhaDoExpert[]>;
export interface DadosDoPonto { cadastro: CadastroDoPonto; meses: Record<string, MesDoPonto>; banco: LancamentoDoBanco[] }

const txt = (v: unknown): string => {
  const t = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
  return t === 'null' || t === 'None' ? '' : t;
};
const min = (v: unknown): number => minutosDe(txt(v)) ?? 0;
const num = (v: unknown): number => Number(txt(v).replace(',', '.')) || 0;
const sim = (v: unknown): boolean => num(v) === 1;
/** dd/mm/aaaa (ou já AAAA-MM-DD) para AAAA-MM-DD. */
const iso = (v: unknown): string => {
  const t = txt(v), m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : t.slice(0, 10);
};
const SEMANA = ['segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado', 'domingo'];

function diaDa(texto: unknown, id: unknown): DiaDaEscala {
  if (num(id) > 0) return { tipo: 'horario', horario: txt(id) };
  const carga = minutosDe(txt(texto).replace(/^FLEX\S*\s*-?\s*/i, ''));
  return carga ? { tipo: 'carga', minutos: carga } : { tipo: 'folga' };
}

function escalaDo(l: LinhaDoExpert): EscalaDoPonto {
  const t = txt(l.tipoescala).toUpperCase();
  return {
    id: txt(l.idescala), nome: txt(l.nomeescala), tipo: t.startsWith('FLEX') ? 'flexivel' : t.startsWith('C') ? 'ciclica' : t === 'LIVRE' ? 'livre' : 'fixa',
    semana: SEMANA.map((d) => diaDa(l[d], l[`id${d}`])),
    ciclo: [1, 2, 3, 4, 5, 6, 7].filter((i) => num(l[`diaslancamento${i}`]) > 0).map((i) => ({ dias: num(l[`diaslancamento${i}`]), dia: diaDa(l[`lancamento${i}`], l[`idlancamento${i}`]) })),
    inicio: iso(l.datainicio), pagaDsr: sim(l.paga_dsr), virada: min(l.livreviradadodia),
    livre: { sabado: sim(l.livresabadoautomatico), domingo: sim(l.livredomingoautomatico), feriado: sim(l.livreferiadoautomatico), noturno: sim(l.livre_adc_not) },
  };
}

function faixa(l: LinhaDoExpert, p: string, horas = `${p}horas1`): FaixaDeExtra {
  return { ate: txt(l[horas]).toUpperCase() === 'TODAS' ? null : minutosDe(txt(l[horas])), per1: num(l[`${p}per1`]), per2: num(l[`${p}per2`]) };
}

function funcionarioDo(l: LinhaDoExpert, t: TabelasDoExpert): FuncionarioDoPonto {
  const id = txt(l.idfuncionario);
  const meus = (tabela: string, campo = 'idfuncionario') => (t[tabela] ?? []).filter((x) => txt(x[campo]) === id).map((x) => ({ x, p: { inicio: iso(x.inicio), fim: iso(x.fim) } }));
  return {
    id, nome: txt(l.nomefuncionario), cpf: txt(l.cpf), ctps: txt(l.ctps), admissao: iso(l.datadeadmissao), rescisao: sim(l.rescisao) ? iso(l.datarescisao) : '',
    setor: txt(l.idsetor), cargo: txt(l.idcargo), definicao: txt(l.iddefinicoes) || '1', escala: txt(l.idescala) || '1',
    intervalo: txt(l.intervalo).toUpperCase().startsWith('AUTO') ? 'automatico' : 'manual', intervaloFlexivel: txt(l.tipointervalo).toUpperCase().startsWith('FLEX'),
    folgaNoFeriado: sim(l.extraemferiado), feriadoComoDsr: num(l.feriado) === 0, observacao: txt(l.observacao), anotacao: txt(l.anotacao),
    ferias: meus('ferias', 'idfunc').map(({ p }) => p),
    afastamentos: meus('abono_periodo').map(({ x, p }) => ({ ...p, justificativa: txt(x.idjustificativa) })),
    trocasDeEscala: meus('escala_periodo', 'idfunc').map(({ x, p }) => ({ ...p, escala: txt(x.idescala) })),
    definicoesPorPeriodo: meus('definicao_periodo').map(({ x, p }) => ({ ...p, definicao: txt(x.iddef) })),
  };
}

function cadastroDo(t: TabelasDoExpert): CadastroDoPonto {
  const e = t.empresas?.[0] ?? {};
  const itens = (tabela: string, id: string, nome: string) => (t[tabela] ?? []).map((l) => ({ id: txt(l[id]), nome: txt(l[nome]) }));
  return {
    empresa: { nome: '', cnpj: '', endereco: [e.endereco, e.numero, e.bairro, e.cidade, e.uf, e.cep].map(txt).filter(Boolean).join(', ') },
    definicoes: (t.definicoes ?? []).map((l) => ({
      id: txt(l.iddef), nome: txt(l.nomedef), tolEntrada: [1, 2, 3, 4].map((i) => min(l[`entrada${i}`])), tolSaida: [1, 2, 3, 4].map((i) => min(l[`saida${i}`])),
      tolExtra: min(l.toleranciahe), tolClt: sim(l.tolerancia_clt), atrasoDiario: sim(l.atraso_diario), extraDiario: sim(l.valordiario),
      faixas: { util: faixa(l, 'uteis', 'uteishora1'), sabado: faixa(l, 'sab'), domingo: faixa(l, 'dom'), feriado: faixa(l, 'fer'), folga: faixa(l, 'fol') },
      mensal: null, noturno: { inicio: min(l.adcinicio), fim: min(l.adcfim), hora: num(l.adcper) || 60 },
      dsr: { sabado: min(l.dsrsab), domingo: min(l.dsrdom), feriado: min(l.dsrfer), folga: min(l.dsrfol) }, tolDsr: min(l.toleranciadsr), descontaDsr: sim(l.descontodsr), pausas: 'posicao',
    })),
    horarios: (t.horarios ?? []).map((l) => ({
      id: txt(l.idhorario), nome: txt(l.nomehorario), virada: min(l.viradadodia), intervaloPago: [1, 2, 3].map((i) => sim(l[`intervalo${i}`])),
      // depois da meia-noite, a hora continua contando
      pontos: ['ent1', 's1', 'ent2', 's2', 'ent3', 's3', 'ent4', 's4'].slice(0, num(l.numeromarcacoes)).map((k) => min(l[k])).reduce<number[]>((r, p) => [...r, p < (r.at(-1) ?? 0) ? p + DIA : p], []),
    })),
    escalas: (t.escalas ?? []).map(escalaDo),
    justificativas: (t.justificativas ?? []).map((l) => ({ id: txt(l.idjustificativa), nome: txt(l.justificativa), sigla: txt(l.abreviacao), conta: num(l.contabilizar) === 1 ? 'trabalhada' : 'abonada' })),
    feriados: (t.feriados ?? []).map((l) => ({ data: iso(l.data), nome: txt(l.nomeferiado) })).sort((a, b) => a.data.localeCompare(b.data)),
    setores: itens('setores', 'idsetor', 'nomesetor'), cargos: itens('cargos', 'idcargo', 'nomecargo'),
    funcionarios: [...(t.funcionarios ?? []), ...(t.demitidos ?? [])].map((l) => funcionarioDo(l, t)),
    importadoAte: iso(t.ultimaimportacao?.[0]?.fim),
  };
}

/** "2026-11-24 07:00:00" no dia 2026-11-24 → 420. */
function marcaNoDia(v: unknown, data: string): number | null {
  const t = txt(v);
  return /^\d{4}-/.test(t) ? min(t.slice(11, 16)) + (t.slice(0, 10) > data ? DIA : 0) : null;
}

export function dadosDoExpert(t: TabelasDoExpert): DadosDoPonto {
  const cadastro = cadastroDo(t);
  const meses: Record<string, MesDoPonto> = {};
  const mes = (data: string) => (meses[data.slice(0, 7)] ??= mesVazio());
  const ajuste = (f: unknown, data: string): AjusteDoDia => ((mes(data).ajustes[txt(f)] ??= {})[data] ??= {});
  for (const l of t.marcacoes ?? []) {
    const d = txt(l.dataehora), dia = d.slice(0, 10);
    ((mes(dia).batidas[String(num(l.idusuario))] ??= {})[dia] ??= []).push(min(d.slice(11, 16)));
  }
  for (const m of Object.values(meses)) for (const f of Object.values(m.batidas)) for (const b of Object.values(f)) b.sort((x, y) => x - y);
  for (const l of t.marcacoes_alteradas ?? []) {
    const data = iso(l.data), a = ajuste(l.idfuncionario, data);
    const marcas = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => marcaNoDia(l[`marc${i}`], data));
    while (marcas.length && marcas.at(-1) === null) marcas.pop();
    a.marcas = marcas;
    a.siglas = marcas.map((_, i) => { const s = txt(l[`abn_marc${i + 1}`]); return s && s !== 'FALSE' ? s : null; });
  }
  const abonadas = cadastro.justificativas.filter((j) => j.conta === 'abonada');
  for (const l of t.horas_abonadas ?? []) {
    const a = ajuste(l.idfuncionario, iso(l.data)), posicao = num(l.marc) - 1, minutos = min(l.horas), doDia = txt(l.tipo) === 'DIA';
    if (!minutos || (doDia && a.abonos?.length)) continue; // o dia inteiro vem repetido, uma linha por batida
    const j = abonadas.find((x) => x.sigla === a.siglas?.[posicao]) ?? abonadas[0];
    (a.abonos ??= []).push({ posicao: doDia ? 0 : posicao, minutos, justificativa: j?.id ?? '' });
  }
  for (const l of t.desconsiderar_extra ?? []) (ajuste(l.idfuncionario, iso(l.data)).semExtra ??= []).push(num(l.marc) - 1);
  for (const l of t.horarios_ocasionais ?? []) ajuste(l.id_funcionario, iso(l.data)).horario = txt(l.id_horario);
  for (const l of t.extra_dif ?? []) ajuste(l.idfuncionario, iso(l.data)).perExtra = num(l.valor);
  for (const l of t.inclusoes ?? []) ajuste(l.idfuncionario, iso(l.data)).incluir = txt(l.tipo).toUpperCase().startsWith('FER') ? 'feriado' : 'folga';
  const banco = (t.banco_horas ?? []).map((l): LancamentoDoBanco => {
    const positivo = txt(l.tipo_valor).startsWith('POS');
    return {
      id: `expert-${txt(l.idbh)}`, funcionario: txt(l.idfuncionario), data: iso(l.data), minutos: positivo ? min(l.valor) : -min(l.valor), origem: positivo ? 'extra' : 'desconto',
      posicao: num(l.marc) - 1, justificativa: '', anotacao: txt(l.anotacao), liquidado: sim(l.liquidado), por: 'Expert Ponto',
    };
  });
  return { cadastro, meses, banco };
}
