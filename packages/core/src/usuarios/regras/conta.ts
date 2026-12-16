// Conta nova e mudanças de cargo: o que conferir antes de gravar e o documento que vai para
// usuarios/{uid}. Mesmas regras do formulário de novo acesso do Entregas (~L12128-12157: nome e
// senha ≥ 6; "Já existe um acesso com esse nome."), mais departamento e nível obrigatórios.
import type { Departamento, DocUsuario, Nivel, Papel } from '../tipos';
import { emailDoNome, mesmoNome, problemaDoEmailDaContaNova, SENHA_MINIMA } from './login';
import { ehDepartamento, ehNivel, papeisAoMudarCargo, papeisDaContaNova, papeisDoDoc } from './papeis';

export interface NovaConta {
  /** o nome de usuário (o login; único) */
  nome: string;
  /** obrigatório na conta nova (12/11/2026) */
  sobrenome: string;
  /** o e-mail pessoal, que vira o login (08/12/2026); vazio = entra pelo nome, e o nads pede o e-mail no primeiro acesso */
  email?: string;
  senha: string;
  departamento: Departamento | '';
  nivel: Nivel | '';
  /** papéis marcados à mão (Office boy, Equipe geral…) */
  extras?: Papel[];
}

/** O que está errado (vazio = pode criar). `emailsExistentes`: os e-mails de login já usados; `nomesExistentes`: os nomes da equipe (o nome é único). */
export function conferirNovaConta(c: NovaConta, emailsExistentes: readonly string[], nomesExistentes: readonly string[] = []): string[] {
  const erros: string[] = [];
  const nome = c.nome.trim().replace(/\s+/g, ' ');
  if (nome.length < 2) erros.push('Escreva o nome da pessoa.');
  if (c.sobrenome.trim().replace(/[^\p{L}]/gu, '').length < 2) erros.push('Escreva o sobrenome.');
  const email = (c.email || '').trim().toLowerCase();
  if (email && problemaDoEmailDaContaNova(email)) erros.push(problemaDoEmailDaContaNova(email));
  else if (email && emailsExistentes.some(e => e.trim().toLowerCase() === email)) erros.push('Já existe um acesso com esse e-mail.');
  if (c.senha.length < SENHA_MINIMA) erros.push('A senha precisa de pelo menos ' + SENHA_MINIMA + ' caracteres.');
  if (!ehDepartamento(c.departamento)) erros.push('Escolha o departamento.');
  if (!ehNivel(c.nivel)) erros.push('Escolha o nível.');
  if (nome.length >= 2 && (emailsExistentes.includes(emailDoNome(nome)) || nomesExistentes.some(n => mesmoNome(n, nome)))) erros.push('Já existe um acesso com esse nome.');
  return erros;
}

/** O documento da conta nova (o uid vem da criação no Firebase Auth). */
export function docDaContaNova(c: NovaConta, agora: Date): DocUsuario & { roles: Papel[] } {
  const nome = c.nome.trim().replace(/\s+/g, ' ');
  const departamento = ehDepartamento(c.departamento) ? c.departamento : null;
  const nivel = ehNivel(c.nivel) ? c.nivel : null;
  return {
    nome,
    sobrenome: c.sobrenome.trim().replace(/\s+/g, ' '),
    email: (c.email || '').trim().toLowerCase() || emailDoNome(nome),
    roles: papeisDaContaNova(departamento, nivel, c.extras),
    ...(departamento ? { departamento } : {}),
    ...(nivel ? { nivel } : {}),
    ativo: true,
    criadoEm: agora.toISOString(),
  };
}

/**
 * Os campos que mudam quando o admin troca o departamento e/ou o nível de alguém: os dois campos
 * e os `roles` recalculados (mantendo os papéis dados à mão).
 */
export function mudancaDeCargo(doc: DocUsuario, departamento: Departamento | null, nivel: Nivel | null): Pick<DocUsuario, 'departamento' | 'nivel' | 'roles'> {
  const antes = { departamento: ehDepartamento(doc.departamento) ? doc.departamento : null, nivel: ehNivel(doc.nivel) ? doc.nivel : null };
  return {
    departamento: departamento ?? undefined,
    nivel: nivel ?? undefined,
    roles: papeisAoMudarCargo(papeisDoDoc(doc), antes, { departamento, nivel }),
  };
}
