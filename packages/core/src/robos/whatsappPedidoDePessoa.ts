// O pedido claro de uma pessoa ou de um setor (21/12/2026, o caso real: a Nilma respondeu às 08:02 e o "Quero falar com vitor"
// das 08:45 ficou sem resposta, porque a conversa estava nas 4 h dela). Dentro da janela de uma pessoa, só o pedido claro tira o
// robô do silêncio: "quero falar com o Vitor", "passa pro Felipe", "chama o contábil", "quero o fiscal", "tem como o Vitor me
// ligar". O nome sozinho ("Vitor?", "obrigado Vitor") e a frase que só cita alguém ("o Vitor já me mandou") não contam.
// Mais estrito que o comQuemQuerFalar (whatsappComQuem.ts), que vale fora da janela. Só a lógica: robo/whatsapp.js faz.
import type { PessoaDaEquipe, SetorQueResponde } from './whatsappParaAPessoa';
import { ehSetor, NOME_DO_SETOR } from './whatsappProtocolo';
import type { ComQuemQuerFalar } from './whatsappComQuem';

export type PedidoDePessoaOuSetor = { uid: string; nome: string } | { setor: SetorQueResponde };

const chave = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const palavrasDe = (v: unknown) => chave(v).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
const conjunto = (t: string) => new Set(t.split(' '));

/** o verbo do pedido ("falar com", "passa pro", "chama o", "avisa o", "cadê o") */
const PEDE = conjunto('falar fala conversar tratar passa passe transfere transfira encaminha encaminhe chama chame avisa avise pede peca cade kd');
/** o infinitivo só vale com "pode", "consegue", "tem como" antes ("pode passar pro Vitor"; "vou passar pro Vitor" não) */
const PEDE_NO_INFINITIVO = conjunto('passar transferir encaminhar chamar avisar');
const PODE = conjunto('pode podia poderia consegue conseguiria como');
/** "quero o fiscal", "queria a Ana", "preciso do Vitor" */
const QUER = conjunto('quero queria gostaria preciso precisava');
/** o que vem antes do verbo e desfaz o pedido ("não quero falar", "vou falar com o Vitor", "já falei") */
const DESFAZ = conjunto('nao nem vou vamos irei vai ja depois');
/** o que pode vir entre o verbo e o nome */
const NO_MEIO = conjunto('o a os as com c do da de no na pro pra para ao seu sr sra senhor senhora dona dr dra alguem pessoal equipe setor time departamento por favor pf direto diretamente me mim ai la novamente mesmo urgente');
/** entre o "quero" e o nome, só o artigo */
const ARTIGO = conjunto('o a do da de');
/** depois do nome: "o Vitor (pode) me ligar", "o Fiscal pode falar comigo" */
const RETORNO = conjunto('ligar liga ligue ligasse retornar retorna retorne retornasse chamar responder atender falar conversar');
const COMIGO = conjunto('me mim comigo');
const SETOR_DA_PALAVRA: Record<string, SetorQueResponde> = { fiscal: 'fiscal', contabil: 'contabil', contabilidade: 'contabil', contador: 'contabil', contadora: 'contabil', dp: 'dp', rh: 'dp', folha: 'dp' };
/** depois do "quero", "contabilidade" e "folha" são o documento ("preciso da folha de dezembro"), não o setor */
const SETOR_DEPOIS_DO_QUERO = conjunto('fiscal contabil dp');
/** a frase comprida é conversa */
const MAX_PALAVRAS = 30;

/** O setor da pessoa (o departamento; sem ele, o papel); null = de nenhum dos três (a Diretora). */
export const setorDaPessoa = (p: PessoaDaEquipe | null | undefined): SetorQueResponde | null =>
  !p ? null : ehSetor(p.departamento) ? p.departamento : (Array.isArray(p.roles) ? p.roles.find(ehSetor) : undefined) ?? null;

const primeiroNome = (nome: unknown) => String(nome ?? '').trim().split(/[\s.]+/)[0];

/** Quem da equipe ativa tem este primeiro nome: só um (dois iguais, ou nenhum, é null). */
function daEquipe(equipe: readonly PessoaDaEquipe[], palavra: string): { uid: string; nome: string } | null {
  const iguais = equipe.filter(p => p.ativo !== false && p.nome && palavrasDe(primeiroNome(p.nome))[0] === palavra);
  return iguais.length === 1 ? { uid: iguais[0].uid, nome: primeiroNome(iguais[0].nome) } : null;
}

/**
 * O pedido claro de uma pessoa da equipe ({ uid, nome }) ou de um setor ({ setor }); null = não é pedido, ou o nome não é de
 * uma só pessoa ativa da equipe.
 */
export function pedidoDePessoaOuSetor(texto: string, equipe: readonly PessoaDaEquipe[]): PedidoDePessoaOuSetor | null {
  const ps = palavrasDe(String(texto ?? '').replace(/departamento\s+pessoal|recursos\s+humanos/gi, 'dp'));
  if (!ps.length || ps.length > MAX_PALAVRAS) return null;
  const desfeito = (i: number) => ps.slice(Math.max(0, i - 2), i).some(p => DESFAZ.has(p));
  const alvo = (j: number, setores?: Set<string>): PedidoDePessoaOuSetor | null => {
    if (j >= ps.length) return null;
    const setor = SETOR_DA_PALAVRA[ps[j]];
    if (setor) return !setores || setores.has(ps[j]) ? { setor } : null;
    return daEquipe(equipe, ps[j]);
  };
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    // "falar com o Vitor", "passa pro Felipe", "pode chamar o contábil"
    if ((PEDE.has(p) || (PEDE_NO_INFINITIVO.has(p) && i > 0 && PODE.has(ps[i - 1]))) && !desfeito(i)) {
      let j = i + 1;
      while (j < ps.length && NO_MEIO.has(ps[j])) j++;
      const achou = alvo(j);
      if (achou) return achou;
    }
    // "quero o fiscal", "queria a Ana"
    if (QUER.has(p) && !desfeito(i)) {
      let j = i + 1;
      while (j < ps.length && ARTIGO.has(ps[j])) j++;
      const achou = alvo(j, SETOR_DEPOIS_DO_QUERO);
      if (achou) return achou;
    }
  }
  // "tem como o Vitor me ligar", "o fiscal pode falar comigo?": o nome, e logo depois o "me" com o verbo
  for (let j = 0; j < ps.length; j++) {
    const achou = alvo(j);
    if (!achou) continue;
    const depois = ps.slice(j + 1, j + 5);
    if (depois.some(p => COMIGO.has(p)) && depois.some(p => RETORNO.has(p)) && !depois.some(p => DESFAZ.has(p))) return achou;
  }
  return null;
}

/** O que a pessoa da equipe lê no aviso e na nota de passagem: "O cliente pediu para falar com Vitor" / "... com o Fiscal". */
export const notaDoPedido = (p: PedidoDePessoaOuSetor): string =>
  'O cliente pediu para falar com ' + ('uid' in p ? p.nome : 'o ' + NOME_DO_SETOR[p.setor]);

/** A resposta ao cliente (com o cabeçalho normal do robô, que o envio põe). */
export const textoDoPedidoAvisado = (p: PedidoDePessoaOuSetor): string =>
  'uid' in p ? 'Certo! Já avisei *' + p.nome + '*, que te responde por aqui.' : 'Certo! Já avisei o *' + NOME_DO_SETOR[p.setor] + '*, alguém de lá te responde por aqui.';

/** O pedido no formato do comQuemQuerFalar (fora da janela, o mesmo caminho do "queria falar com o Gustavo"). */
export function comQuemDoPedido(p: PedidoDePessoaOuSetor | null, equipe: readonly PessoaDaEquipe[]): ComQuemQuerFalar | null {
  if (!p) return null;
  if ('setor' in p) return { uids: [], setor: p.setor, nome: '' };
  return { uids: [p.uid], setor: setorDaPessoa(equipe.find(x => x.uid === p.uid)), nome: p.nome };
}
