// O "Imitar…" do modo teste (30/11/2026: "imitar o perfil de um usuário de verdade da equipe… o nads passa a mostrar exatamente
// o que ela vê"; "Serve para testar permissões"). Quem está sendo imitado, só na memória desta aba (recarregar volta a ser quem
// entrou). A imitação é só na tela: o login continua o de quem imita e o banco aplica as regras dele, por isso, enquanto imita,
// a trava de consulta (travaDoModoDev.ts, emConsulta) impede toda gravação. O operador da tela troca no OperadorProvider.
import type { usuarios } from '@nads/core';
import { useSyncExternalStore } from 'react';
import { marcarImitacao } from './travaDoModoDev';

export interface Imitacao {
  uid: string;
  perfil: usuarios.PerfilDeOperador;
  /** o cargo, para o aviso ("Contábil · Pleno · Financeiro") */
  resumo: string;
  /**
   * as novidades do modo desenvolvedor: desligadas, a pessoa é vista como ela vê o nads hoje (só as aprovadas); ligadas, com as
   * novidades em teste (para ver como vai ficar para ela quando forem aprovadas)
   */
  novidades: boolean;
}

let atual: Imitacao | null = null;
let versao = 0;
const ouvintes = new Set<() => void>();
const avisar = () => { versao++; for (const f of ouvintes) f(); };

export const imitacaoAtual = (): Imitacao | null => atual;

/** Passa a ver o nads como esta pessoa (null = voltar a mim). */
export function imitar(i: Imitacao | null): void {
  atual = i;
  marcarImitacao(i ? i.perfil.nome : null);
  avisar();
}

/** Liga ou desliga as novidades do modo desenvolvedor enquanto imita. */
export function novidadesNaImitacao(ligar: boolean): void {
  if (!atual) return;
  atual = { ...atual, novidades: ligar };
  avisar();
}

function assinar(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f); }; }

/** Quem está sendo imitado, ao vivo (null = ninguém). */
export function useImitacao(): Imitacao | null {
  useSyncExternalStore(assinar, () => versao, () => versao);
  return atual;
}
