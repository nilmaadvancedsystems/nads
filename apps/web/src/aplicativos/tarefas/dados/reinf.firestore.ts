// O andamento da REINF no banco do Entregas: reinfFiscal/andamento, um documento só com o mapa das empresas (empresas.{código}).
// Abrir a tela custa 1 leitura, e mais 1 a cada mudança de um colega enquanto ela está aberta. Lê a equipe do nads; grava o
// Fiscal e o admin (regras do banco). Cada gravação é uma transação que troca só o campo da empresa: dois colegas ao mesmo
// tempo, em empresas diferentes ou na mesma, não perdem a marca um do outro.
import { tarefas as t } from '@nads/core';
import { collection, doc, FieldPath, runTransaction as runTransactionBruto, type DocumentData } from 'firebase/firestore';
import { guardar } from '../../../comum/modoDesenvolvedor';
import { bancoDoEntregas } from './entregas.firestore';
import { ouvirInsistindo } from './ouvirInsistindo.firestore';
import type { AndamentoDaReinf, MudancaDaReinf, RepoReinf } from './reinf';

const runTransaction = guardar(runTransactionBruto) as typeof runTransactionBruto;
const COLECAO = 'reinfFiscal';
const DOCUMENTO = 'andamento';

function empresasDoDocumento(d: DocumentData | undefined): Map<number, t.EstadoReinf> {
  const mapa = d?.empresas && typeof d.empresas === 'object' ? d.empresas as Record<string, unknown> : {};
  return new Map(Object.entries(mapa).flatMap(([codigo, v]) => { const e = t.reinfDoBanco(Number(codigo), v); return e ? [[e.codigo, e] as const] : []; }));
}

export function criarReinfFirestore(quem: () => string): RepoReinf {
  const db = bancoDoEntregas();
  const ref = doc(db, COLECAO, DOCUMENTO);
  let ver = 0;
  const ouvintes = new Set<() => void>();
  let ouvindo = false;
  /** quantas fotos do banco já chegaram */
  let fotos = 0;
  let empresas = new Map<number, t.EstadoReinf>();
  let agora: AndamentoDaReinf = { carregada: false, falhou: false, estados: t.andamentoDaReinf(empresas) };
  const por = (m: Partial<AndamentoDaReinf>) => { agora = { ...agora, ...m, estados: t.andamentoDaReinf(empresas) }; ver++; for (const f of ouvintes) f(); };
  const estadoDe = (codigo: number, de: ReadonlyMap<number, t.EstadoReinf>) => t.andamentoDaReinf(de)[codigo] || { codigo, retificadas: [] };
  // mergeFields troca o campo inteiro de cada empresa (o merge comum somaria com o que havia) e cria o documento na primeira vez
  const gravacao = (lista: readonly t.EstadoReinf[]): [DocumentData, { mergeFields: (string | FieldPath)[] }] => [
    { empresas: Object.fromEntries(lista.map(e => [String(e.codigo), t.reinfParaOBanco(e)])), atualizadoEm: new Date().toISOString(), atualizadoPor: quem().slice(0, 100) },
    { mergeFields: [...lista.map(e => new FieldPath('empresas', String(e.codigo))), 'atualizadoEm', 'atualizadoPor'] },
  ];
  return {
    exemplos: false,
    andamento() {
      if (!ouvindo) {
        ouvindo = true;
        // a coleção só tem este documento; ouvida como lista para usar o ouvinte que tenta de novo quando o banco nega
        ouvirInsistindo(collection(db, COLECAO), s => {
          empresas = empresasDoDocumento(s.docs.find(d => d.id === DOCUMENTO)?.data());
          fotos++;
          por({ carregada: true, falhou: false });
        }, () => por({ carregada: true, falhou: true }));
      }
      return agora;
    },
    async mudar(codigo, f) {
      const antesDeGravar = fotos;
      const feita = await runTransaction(db, async (tx): Promise<MudancaDaReinf> => {
        const antes = estadoDe(codigo, empresasDoDocumento((await tx.get(ref)).data()));
        const depois = f(antes);
        if (depois !== antes) tx.set(ref, ...gravacao([depois]));
        return { antes, depois };
      }) as MudancaDaReinf | undefined;
      // no modo desenvolvedor a transação não roda: a mudança fica só na tela
      let r = feita;
      if (!r) { const antes = estadoDe(codigo, empresas); r = { antes, depois: f(antes) }; }
      // a tela muda já, sem esperar o ouvinte; se chegou foto durante a gravação, vale ela (pode ter algo mais novo de um colega)
      if (r.depois !== r.antes && fotos === antesDeGravar) { empresas = new Map(empresas).set(codigo, r.depois); por({}); }
      return r;
    },
    async levarDoNavegador(lista) {
      const r = await runTransaction(db, async tx => {
        const { levar, diferentes } = t.reinfParaLevar(lista, empresasDoDocumento((await tx.get(ref)).data()));
        if (levar.length) tx.set(ref, ...gravacao(levar));
        return { levadas: levar.map(e => e.codigo), diferentes };
      }) as { levadas: number[]; diferentes: number[] } | undefined;
      return r || null;
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
