// O andamento da REINF no banco (22/12/2026, o dono: "Passar para o banco"; antes ficava no navegador de cada pessoa e cada
// colega via uma lista diferente). Um documento só guarda todas as empresas, porque o "Transmitido até" não é de um mês: é até
// onde a empresa chegou, e vale para todas as competências. Aqui, sem o banco: como cada empresa fica escrita no documento e o
// que o navegador de alguém ainda tem para levar.
import { SERIES_REINF, estadosIniciaisReinf, type EstadoReinf, type SerieReinf } from './reinf';

/**
 * A empresa no documento. As listas vão em texto ("2026-08 2026-09"; "2026-10:2000+mit 2026-11:4000") de propósito: o Firestore
 * indexa cada campo e cada item de lista, com teto de 40 mil por documento, e aqui são centenas de empresas que ganham um mês por mês.
 */
export interface ReinfNoBanco { ate: string; em: string; por: string; retificadas: string; series: string }

const COMPETENCIA = /^20\d{2}-(0[1-9]|1[0-2])$/;
const texto = (v: unknown) => (typeof v === 'string' ? v : '');

export function reinfParaOBanco(e: EstadoReinf): ReinfNoBanco {
  const series = Object.entries(e.series || {}).filter(([c, s]) => COMPETENCIA.test(c) && s.length).sort(([a], [b]) => a.localeCompare(b));
  return {
    ate: e.transmitidoAte || '', em: e.ultima?.em || '', por: (e.ultima?.por || '').slice(0, 100),
    retificadas: [...new Set(e.retificadas)].sort().join(' '),
    series: series.map(([c, s]) => c + ':' + SERIES_REINF.map(x => x.id).filter(id => s.includes(id)).join('+')).join(' '),
  };
}

/** O que veio do documento (ou null, se não é uma empresa). */
export function reinfDoBanco(codigo: number, v: unknown): EstadoReinf | null {
  if (!Number.isInteger(codigo) || codigo <= 0 || !v || typeof v !== 'object') return null;
  const d = v as Record<string, unknown>;
  const series: Record<string, SerieReinf[]> = {};
  for (const parte of texto(d.series).split(' ')) {
    const [c, lista = ''] = parte.split(':');
    const ids = SERIES_REINF.map(s => s.id).filter(id => lista.split('+').includes(id));
    if (COMPETENCIA.test(c) && ids.length) series[c] = ids;
  }
  const ate = texto(d.ate), em = texto(d.em);
  return {
    codigo, retificadas: texto(d.retificadas).split(' ').filter(c => COMPETENCIA.test(c)),
    ...(COMPETENCIA.test(ate) ? { transmitidoAte: ate } : {}),
    ...(em ? { ultima: { em, por: texto(d.por) } } : {}),
    ...(Object.keys(series).length ? { series } : {}),
  };
}

/** O mesmo andamento (sem olhar a ordem dos campos). */
export const mesmoAndamentoReinf = (a: EstadoReinf, b: EstadoReinf) => JSON.stringify(reinfParaOBanco(a)) === JSON.stringify(reinfParaOBanco(b));

/** O ponto de partida (o Notion do Heverton) com o que está no banco por cima. */
export function andamentoDaReinf(doBanco: ReadonlyMap<number, EstadoReinf>): Record<number, EstadoReinf> {
  return { ...Object.fromEntries(estadosIniciaisReinf().map(e => [e.codigo, e])), ...Object.fromEntries(doBanco) };
}

/**
 * O que a pessoa mudou no navegador antes de o andamento ir para o banco (o texto guardado no localStorage). O navegador
 * guardava a lista inteira a cada clique; as empresas iguais ao ponto de partida ficam de fora, senão a primeira pessoa a abrir
 * a tela ocuparia no banco o lugar das que um colega transmitiu.
 */
export function reinfDoNavegador(guardado: string | null): EstadoReinf[] {
  let lido: unknown;
  try { lido = JSON.parse(guardado || '{}'); } catch { return []; }
  if (!lido || typeof lido !== 'object') return [];
  const inicial = andamentoDaReinf(new Map());
  return Object.entries(lido).flatMap(([codigo, v]) => {
    const n = Number(codigo);
    if (!Number.isInteger(n) || n <= 0 || !v || typeof v !== 'object') return [];
    const d = v as Partial<EstadoReinf>;
    const e: EstadoReinf = {
      codigo: n, retificadas: (Array.isArray(d.retificadas) ? d.retificadas : []).filter(c => COMPETENCIA.test(String(c))),
      ...(COMPETENCIA.test(texto(d.transmitidoAte)) ? { transmitidoAte: d.transmitidoAte } : {}),
      ...(texto(d.ultima?.em) ? { ultima: { em: texto(d.ultima?.em), por: texto(d.ultima?.por) } } : {}),
      ...(d.series && typeof d.series === 'object' ? { series: Object.fromEntries(Object.entries(d.series).filter(([, s]) => Array.isArray(s))) } : {}),
    };
    return mesmoAndamentoReinf(e, inicial[n] || { codigo: n, retificadas: [] }) ? [] : [e];
  });
}

/** Do navegador, o que entra (a empresa ainda não está no banco) e o que ficou diferente do banco, que não é sobrescrito. */
export function reinfParaLevar(doNavegador: readonly EstadoReinf[], doBanco: ReadonlyMap<number, EstadoReinf>): { levar: EstadoReinf[]; diferentes: number[] } {
  return {
    levar: doNavegador.filter(e => !doBanco.has(e.codigo)),
    diferentes: doNavegador.filter(e => { const b = doBanco.get(e.codigo); return b && !mesmoAndamentoReinf(e, b); }).map(e => e.codigo),
  };
}
