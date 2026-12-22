// O andamento da REINF do Fiscal (22/12/2026, o dono: "Passar para o banco"): até onde cada empresa foi transmitida, a última
// transmissão, as retificadas e as séries, iguais para toda a equipe. Interface + a versão de exemplo; a do banco é
// reinf.firestore.ts.
import { tarefas as t } from '@nads/core';

export interface AndamentoDaReinf {
  carregada: boolean;
  /** a leitura falhou (sem permissão, sem internet) */
  falhou: boolean;
  /** por código; quem não está aqui nunca foi transmitida */
  estados: Readonly<Record<number, t.EstadoReinf>>;
}

/** O que mudou numa empresa: como ela estava no banco e como ficou. */
export interface MudancaDaReinf { antes: t.EstadoReinf; depois: t.EstadoReinf }

export interface RepoReinf {
  exemplos: boolean;
  /** todas as empresas (pedir já começa a ouvir) */
  andamento(): AndamentoDaReinf;
  /** muda uma empresa a partir do que está gravado agora, e não do que a tela mostrava (um colega pode ter mexido antes) */
  mudar(codigo: number, f: (e: t.EstadoReinf) => t.EstadoReinf): Promise<MudancaDaReinf>;
  /**
   * leva o que estava só no navegador, sem sobrescrever a empresa que já está no banco. Devolve os códigos que entraram e os que
   * ficaram diferentes; null = não gravou (modo desenvolvedor)
   */
  levarDoNavegador(lista: readonly t.EstadoReinf[]): Promise<{ levadas: number[]; diferentes: number[] } | null>;
  assinar(aoMudar: () => void): () => void;
  versao(): number;
}

export function criarReinfMemoria(): RepoReinf {
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const guardadas = new Map<number, t.EstadoReinf>();
  let agora: AndamentoDaReinf = { carregada: true, falhou: false, estados: t.andamentoDaReinf(guardadas) };
  const mudou = () => { agora = { ...agora, estados: t.andamentoDaReinf(guardadas) }; ver++; for (const f of ouvintes) f(); };
  return {
    exemplos: true,
    andamento: () => agora,
    async mudar(codigo, f) {
      const antes = agora.estados[codigo] || { codigo, retificadas: [] };
      const depois = f(antes);
      if (depois !== antes) { guardadas.set(codigo, depois); mudou(); }
      return { antes, depois };
    },
    async levarDoNavegador(lista) {
      const { levar, diferentes } = t.reinfParaLevar(lista, guardadas);
      for (const e of levar) guardadas.set(e.codigo, e);
      if (levar.length) mudou();
      return { levadas: levar.map(e => e.codigo), diferentes };
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
