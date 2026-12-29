// O telefone confiável da pessoa com senha na Área do Cliente (29/12/2026; o dono: "coloca a opcao de colocar o numero da
// pessoa", "pra ter o telefone confiavel"). Não é um cadastro novo: é o contato do WhatsApp (solicitacoesEmail, tipo
// whatsapp-contato), que a Sona já lê e que manda sobre o telefone do cadastro. Aqui só se junta o e-mail da pessoa
// (emailDaPessoa), para a tela saber de quem é o número. Só a lógica; o banco fica em whatsapp.firestore.ts.
import { robos as r } from '@nads/core';

/** o contato com o e-mail de quem é o número ('' = foi registrado pela conversa, sem pessoa) */
export interface TelefoneDaPessoa extends r.ContatoDoWhatsapp { email: string }

export interface PedidoDeTelefone {
  numero: string;
  nome: string;
  email: string;
  /** todas as empresas que a pessoa abre na Área */
  empresas: readonly r.EmpresaDoContato[];
  /** as empresas que já reconheciam este número pelo cadastro: o contato manda sobre ele, e sem elas a Sona as esqueceria */
  doCadastro: readonly r.EmpresaDoContato[];
}

export const MAIOR_NUMERO_DE_EMPRESAS = 9;

export function lerTelefone(bruto: unknown): TelefoneDaPessoa {
  const email = (bruto as { emailDaPessoa?: unknown } | null | undefined)?.emailDaPessoa;
  return { ...r.lerContato(bruto), email: typeof email === 'string' ? email : '' };
}

/** O que está errado no número digitado, ou ''. */
export function erroDoTelefone(numero: string): string {
  const n = r.numeroDoWhatsapp(numero);
  if (!n) return 'Escreva o número com o DDD.';
  return r.mesmoNumero(n, r.NUMERO_DO_ESCRITORIO) ? 'Este é o número do escritório.' : '';
}

/** O contato que fica quando o número passa a ser da pessoa; erro = por que não dá. */
export function comAPessoa(atual: TelefoneDaPessoa | null, p: PedidoDeTelefone): TelefoneDaPessoa {
  const erro = erroDoTelefone(p.numero);
  if (erro) throw new Error(erro);
  if (atual?.email && atual.email !== p.email) throw new Error('Este número já é de ' + (atual.nome || atual.email) + '.');
  const base = atual?.empresas.length ? atual.empresas : p.doCadastro;
  const empresas = [...base];
  for (const e of p.empresas) if (!empresas.some(x => x.codigo === e.codigo)) empresas.push(e);
  // o contato aceita 9: cortar calado deixaria a pessoa sem uma empresa
  if (empresas.length > MAIOR_NUMERO_DE_EMPRESAS) throw new Error('Este número já está em ' + MAIOR_NUMERO_DE_EMPRESAS + ' empresas, o máximo.');
  return { numero: r.numeroDoWhatsapp(p.numero), nome: atual?.nome.trim() || p.nome, email: p.email, empresas };
}

/** O contato sem estas empresas; sem nenhuma, o número deixa de ser da pessoa (o nome fica na conversa). */
export function semAsEmpresas(atual: TelefoneDaPessoa, codigos: readonly string[]): TelefoneDaPessoa {
  const empresas = atual.empresas.filter(e => !codigos.includes(e.codigo));
  return { ...atual, empresas, email: empresas.length ? atual.email : '' };
}
