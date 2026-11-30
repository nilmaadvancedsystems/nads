// Imitar o perfil de alguém da equipe (30/11/2026: "colocar uma função para imitar o perfil de um usuário de verdade da
// equipe… o nads passa a mostrar exatamente o que ela vê"; "Serve para testar permissões"). A imitação é só na tela: o
// login continua o de quem imita, o banco aplica as regras dele, e enquanto imita nada grava (a trava de consulta).
// Só o admin ou o dono imitam.
import type { Departamento, Nivel, Usuario } from '../tipos';
import { departamentoDaConta, rotuloDoCargo } from './papeis';

/** O que a tela sabe de quem está trabalhando (o Operador do nads), tirado da conta da pessoa. */
export interface PerfilDeOperador {
  nome: string;
  email: string;
  departamento: Departamento;
  nivel: Nivel | null;
  admin: boolean;
  /** pode ligar o modo desenvolvedor (o papel Desenvolvedor; o dono não precisa) */
  desenvolvedor: boolean;
  /** tem o papel Financeiro */
  financeiro: boolean;
}

/** A conta como operador da tela (null = a conta não diz o departamento: a pessoa não entra no nads). */
export function perfilDeOperador(u: Pick<Usuario, 'nome' | 'email' | 'departamento' | 'nivel' | 'papeis'>): PerfilDeOperador | null {
  const departamento = departamentoDaConta(u);
  if (!departamento) return null;
  return {
    nome: u.nome, email: u.email, departamento, nivel: u.nivel,
    admin: u.papeis.includes('admin'),
    desenvolvedor: u.papeis.includes('desenvolvedor') && u.nivel !== 'dono',
    financeiro: u.papeis.includes('financeiro'),
  };
}

/** Quem pode imitar: o admin ou o dono (o de verdade, nunca o imitado). */
export function podeImitar(q: { admin: boolean; nivel: Nivel | null } | null | undefined): boolean {
  return !!q && (q.admin || q.nivel === 'dono');
}

/** Uma pessoa na lista do "Imitar…". */
export interface PessoaParaImitar { uid: string; nome: string; resumo: string }

/**
 * As pessoas que dá para imitar: as ativas da equipe que entram no nads (têm departamento), sem quem está imitando e sem as
 * de `fora` (os convidados fictícios do modo desenvolvedor), em ordem de nome. O resumo é o cargo e os papéis que mudam o
 * que a pessoa vê (admin, Financeiro).
 */
export function pessoasParaImitar(
  equipe: readonly Usuario[],
  eu: { uid?: string | null; email?: string | null } | null,
  fora: readonly string[] = [],
): PessoaParaImitar[] {
  const meuEmail = (eu?.email || '').trim().toLowerCase();
  return equipe
    .filter(p => p.ativo && p.uid && !fora.includes(p.uid) && perfilDeOperador(p)
      && p.uid !== eu?.uid && !(meuEmail && p.email.trim().toLowerCase() === meuEmail))
    .map(p => ({
      uid: p.uid, nome: p.nome,
      resumo: [rotuloDoCargo({ ...p, departamento: departamentoDaConta(p) }), p.papeis.includes('admin') ? 'Admin' : '', p.papeis.includes('financeiro') ? 'Financeiro' : '']
        .filter(Boolean).join(' · '),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
