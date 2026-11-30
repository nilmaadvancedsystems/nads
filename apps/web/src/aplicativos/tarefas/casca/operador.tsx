// Quem está trabalhando: o nome vai em cada evento das tarefas; o departamento escolhe a rotina.
// No banco, vem do login com a conta do Entregas (AppTarefas passa em `daConta`); nos exemplos, a
// pessoa escolhe o nome na lista da equipe (fica no navegador).
import { usuarios } from '@nads/core';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { useImitacao } from '../../../comum/imitacao';

const CHAVE = 'nads-tarefas-operador';

export interface Operador { nome: string; email?: string; departamento: usuarios.Departamento; nivel: usuarios.Nivel | null; admin: boolean;
  /** pode ligar o modo desenvolvedor (o papel Desenvolvedor do Cadastro › Usuários; 06/11/2026) */
  desenvolvedor: boolean;
  /** tem o papel Financeiro, dado pelo Diretor (09/11/2026) */
  financeiro?: boolean }

/** A pessoa da conta do Entregas como operador (null = a conta não diz o departamento; a regra é a do core). */
export function operadorDaConta(u: usuarios.Usuario): Operador | null {
  return usuarios.perfilDeOperador(u);
}

function daEquipe(nome: string | null): Operador | null {
  const u = usuarios.EQUIPE_EXEMPLO.find(x => x.nome === nome);
  if (!u || !u.departamento || !u.nivel) return null;
  return { nome: u.nome, email: u.email, departamento: u.departamento, nivel: u.nivel, admin: u.papeis.includes('admin'),
    // nos exemplos (no computador de quem desenvolve, sem o banco), o modo fica livre
    desenvolvedor: true };
}

function ler(): Operador | null {
  try { return daEquipe(localStorage.getItem(CHAVE)); } catch { return null; }
}

/**
 * comLogin: quem está é a conta do Entregas, e "escolher(null)" é sair da conta. `eu` é sempre quem entrou; `operador` é quem a
 * tela está sendo: o mesmo, ou a pessoa imitada no "Imitar…" do modo teste (30/11/2026; só o admin ou o dono imitam, e enquanto
 * imita nada grava: comum/imitacao.ts).
 */
const Ctx = createContext<{ operador: Operador | null; eu: Operador | null; imitando: boolean; escolher: (nome: string | null) => void; comLogin: boolean } | null>(null);

export function OperadorProvider({ children, daConta }: { children: ReactNode; daConta?: { operador: Operador; sair: () => void } }) {
  const [escolhido, setEscolhido] = useState<Operador | null>(ler);
  function escolher(nome: string | null) {
    if (daConta) { if (!nome) daConta.sair(); return; }
    try { if (nome) localStorage.setItem(CHAVE, nome); else localStorage.removeItem(CHAVE); } catch { /* vale só agora */ }
    setEscolhido(daEquipe(nome));
  }
  const eu = daConta ? daConta.operador : escolhido;
  const imitacao = useImitacao();
  const imitando = !!imitacao && usuarios.podeImitar(eu);
  const operador = imitando ? imitacao!.perfil : eu;
  return <Ctx.Provider value={{ operador, eu, imitando, escolher, comLogin: !!daConta }}>{children}</Ctx.Provider>;
}

export function useOperador() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useOperador fora do OperadorProvider');
  return c;
}

/** A equipe para escolher (os nomes do documento da rotina, 22/09/2026). */
export const EQUIPE = usuarios.EQUIPE_EXEMPLO;
