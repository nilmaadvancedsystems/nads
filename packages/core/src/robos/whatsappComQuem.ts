// "Queria falar com o Gustavo" (10/12/2026, o dono: "ele tinha que ler o nome da pessoa no nads e repassar"): o cliente
// escreve o nome de alguém da equipe, ou o setor, e o robô abre o protocolo direto com quem ele pediu, sem passar pelo Claude.
// Só vale com jeito de pedido ("falar com", "chama", "cadê") ou o nome sozinho ("Gustavo?", "oi Gustavo"): "o recibo de
// férias do Felipe" não é pedido para falar com o Felipe da equipe.
import type { PessoaDaEquipe, SetorQueResponde } from './whatsappParaAPessoa';
import { ehSetor } from './whatsappProtocolo';

export interface ComQuemQuerFalar {
  /** vazio = o setor (quem cuida da empresa nele) */
  uids: string[];
  /** null = a pessoa não é de nenhum dos três setores */
  setor: SetorQueResponde | null;
  /** o primeiro nome ('' = pediu o setor) */
  nome: string;
}

const chave = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const palavrasDe = (v: unknown) => chave(v).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
const conjunto = (t: string) => new Set(t.split(' '));

/** o que abre um pedido para falar com alguém */
const PEDE = conjunto('falar fala falo conversar tratar atendido atendida atendimento contato chama chamar chame passa passar passe transfere transferir transfira encaminha encaminhar encaminhe cade kd');
/** o que pode vir entre o pedido e o nome */
const NO_MEIO = conjunto('o a os as com c do da de no na pro pra para ao seu sr sra senhor senhora dona dr dra alguem pessoal equipe setor time departamento menina moca moco rapaz por favor pf direto diretamente mim me ai la novamente mesmo urgente');
/** o que não muda o sentido de quem só chama pelo nome ("oi Gustavo, bom dia", "o Gustavo está aí?") */
const DE_SOBRA = conjunto('oi ola opa ei e a o bom boa dia tarde noite por favor pf quero queria gostaria preciso de com esta ta ai tudo bem seu sr sra dona tem');
const SETOR_DA_PALAVRA: Record<string, SetorQueResponde> = { fiscal: 'fiscal', contabil: 'contabil', contabilidade: 'contabil', contador: 'contabil', contadora: 'contabil', dp: 'dp', rh: 'dp' };
/** a frase comprida é conversa, não um pedido para chamar alguém */
const MAX_PALAVRAS = 30;

// o assunto de cada setor, pelas palavras que não deixam dúvida (já sem acento; "das" é também "de + as", então só o DAS em
// maiúsculas conta, e o resto o Claude decide)
const ASSUNTOS: readonly [SetorQueResponde, RegExp][] = [
  ['dp', /\b(folhas?( de pagamento)?|holerites?|contra ?cheques?|salarios?|ferias|admiss(ao|oes)|admitir|rescis(ao|oes)|demiss(ao|oes)|demitir|demitid[oa]s?|funcionari[oa]s?|empregad[oa]s?|decimo terceiro|13 ?o? salario|fgts|inss|e ?social|pro ?labore|vale transporte|seguro desemprego|aviso previo|atestados?)\b/],
  ['fiscal', /\b(notas? fisca(l|is)|nfs? ?e|simples nacional|darfs?|dae|icms|iss|pis|cofins|certid(ao|oes)|cnds?|parcelamentos?)\b/],
  ['contabil', /\b(balancos?|balancetes?|dre|extratos?|imposto de renda|irpf|contrato social|alteracao contratual|lancamentos? contabe?i?s?|livro caixa|decore)\b/],
];
/** O setor do assunto que o cliente escreveu (null = não dá para saber, ou fala de mais de um). */
export function setorDoAssunto(t: string): SetorQueResponde | null {
  const limpo = chave(t).replace(/[^a-z0-9]+/g, ' ');
  // a carta de balanço é do Fiscal, não do Contábil (21/12/2026, o dono: "carta de balanço é com o Fiscal")
  if (/\bcartas? (de )?balancos?\b/.test(limpo)) return 'fiscal';
  const achou = ASSUNTOS.filter(([s, r]) => r.test(limpo) || (s === 'fiscal' && /\bDAS\b/.test(t))).map(([s]) => s);
  return achou.length === 1 ? achou[0] : null;
}

const setorDe = (p: PessoaDaEquipe): SetorQueResponde | null =>
  ehSetor(p.departamento) ? p.departamento : (Array.isArray(p.roles) ? p.roles.find(ehSetor) : undefined) ?? null;
/** quem atende cliente: os três setores, a equipe do nads e os diretores (o office boy não) */
const atende = (p: PessoaDaEquipe) => p.ativo !== false && !!p.nome
  && (!!setorDe(p) || (Array.isArray(p.roles) && (p.roles.includes('staff') || p.roles.includes('admin'))) || p.nivel === 'diretor' || p.nivel === 'dono');

/** Quem da equipe tem este primeiro nome; a palavra seguinte (o sobrenome) escolhe entre dois iguais. */
function deNome(equipe: readonly PessoaDaEquipe[], nome: string, seguinte = ''): PessoaDaEquipe[] {
  const iguais = equipe.filter(p => atende(p) && palavrasDe(p.nome)[0] === nome);
  const peloSobrenome = seguinte ? iguais.filter(p => palavrasDe(p.nome).slice(1).some(s => seguinte.startsWith(s) || s.startsWith(seguinte))) : [];
  return peloSobrenome.length ? peloSobrenome : iguais;
}

// O nome que aparece na frase e não é de quem o cliente procura (22/12/2026, a prova com 186 frases: "não é com o Felipe" ia para
// o Felipe, e "aqui é o Vitor da padaria", para o Vitor daqui). Vale o que vem antes do nome, na mesma parte da frase (entre
// vírgulas e pontos): "não, é com o Vitor" é pedido; "não é com o Vitor", não. Na dúvida não passa a ninguém: a equipe toda vê.
const NEGA = conjunto('nao nem menos exceto vou');
const ATE_A_NEGACAO = conjunto('o a os as com do da de e eh no na pro pra para ao falar tratar quero sr sra seu dona');
/** quem se apresenta ("aqui é o Vitor", "sou de Aparecida"), o parente, o funcionário, o lugar e a empresa */
const DE_FORA = conjunto('sou aqui nome chamo moro santa santo em cidade mercado farmacia loja padaria oficina bar restaurante empresa esposa esposo marido mulher filho filha socio socia funcionario funcionaria empregado empregada rescisao ferias admissao');
const ATE_O_DE_FORA = conjunto('o a de da do e eh me');
/** o que vem logo depois do nome: a cidade, ou quem não está ("o Felipe saiu de férias, quero a Ana") */
const DEPOIS_NAO_E = [['da', 'conquista'], ['do', 'norte'], ['saiu']];

/** A parte da frase (entre pontuações) de cada palavra. */
const partesDe = (t: string): number[] => t.split(/[,;:.!?\n]+/).flatMap((pedaco, i) => palavrasDe(pedaco).map(() => i));

function naoEEle(ps: readonly string[], partes: readonly number[], i: number): boolean {
  if (DEPOIS_NAO_E.some(d => d.every((x, k) => ps[i + 1 + k] === x))) return true;
  if (ps[i - 1] === 'senhora' && ps[i - 2] === 'nossa') return true;
  // "a Nilma não, quero a Fabiana" (29/12/2026, as personas: chamava a Nilma): o "não" que fecha a parte nega o nome de antes
  if (ps[i + 1] === 'nao' && partes[i + 1] === partes[i] && partes[i + 2] !== partes[i] && i + 2 < ps.length) return true;
  const antes = (pula: Set<string>, para: Set<string>): boolean => {
    let j = i - 1;
    while (j >= 0 && partes[j] === partes[i] && pula.has(ps[j])) j--;
    return j >= 0 && partes[j] === partes[i] && para.has(ps[j]);
  };
  return antes(ATE_A_NEGACAO, NEGA) || antes(ATE_O_DE_FORA, DE_FORA);
}

/** Entre duas pessoas com o mesmo nome, o setor dito na frase escolhe ("a Ana do fiscal"). */
function peloSetorDito(lista: PessoaDaEquipe[], ps: readonly string[]): PessoaDaEquipe[] {
  const setores = new Set(ps.map(p => (p === 'folha' ? 'dp' : SETOR_DA_PALAVRA[p])).filter(Boolean));
  const doSetor = lista.length > 1 && setores.size === 1 ? lista.filter(p => setores.has(setorDe(p) as SetorQueResponde)) : [];
  return doSetor.length ? doSetor : lista;
}

/**
 * Com quem o cliente pediu para falar (null = não pediu, ou o nome não é de ninguém da equipe). `responsaveis`: os nomes de
 * quem cuida da empresa no cadastro, que escolhem entre dois com o mesmo nome; sem isso, o pedido vai para os dois.
 */
export function comQuemQuerFalar(recebido: string, equipe: readonly PessoaDaEquipe[], responsaveis: readonly unknown[] = []): ComQuemQuerFalar | null {
  const frase = recebido.replace(/departamento\s+pessoal|recursos\s+humanos/gi, 'dp');
  const ps = palavrasDe(frase), partes = partesDe(frase);
  if (!ps.length || ps.length > MAX_PALAVRAS) return null;
  const pessoas = (todos: PessoaDaEquipe[]): ComQuemQuerFalar | null => {
    if (!todos.length) return null;
    const lista = peloSetorDito(todos, ps);
    const daEmpresa = lista.length > 1 ? lista.filter(p => responsaveis.some(r => palavrasDe(r).join(' ') === palavrasDe(p.nome).join(' '))) : [];
    const quem = daEmpresa.length ? daEmpresa : lista;
    return { uids: quem.map(p => p.uid), setor: setorDe(quem[0]), nome: String(quem[0].nome).trim().split(/[\s.]+/)[0] };
  };
  for (let i = 0; i < ps.length; i++) {
    if (!PEDE.has(ps[i])) continue;
    let j = i + 1;
    while (j < ps.length && NO_MEIO.has(ps[j])) j++;
    if (j >= ps.length || naoEEle(ps, partes, j)) continue;
    const pessoa = pessoas(deNome(equipe, ps[j], ps[j + 1]));
    if (pessoa) return pessoa;
    const setor = SETOR_DA_PALAVRA[ps[j]];
    if (setor) return { uids: [], setor, nome: '' };
  }
  // só o nome
  if (ps.some((p, i) => naoEEle(ps, partes, i) && deNome(equipe, p).length)) return null;
  const resto = ps.filter(p => !DE_SOBRA.has(p));
  return resto.length >= 1 && resto.length <= 2 ? pessoas(deNome(equipe, resto[0], resto[1]).filter(p => resto.length === 1 || palavrasDe(p.nome).slice(1).some(s => resto[1].startsWith(s)))) : null;
}

/**
 * Quem foi citado na resposta à pergunta "com quem você trata?" (22/12/2026, whatsappSemCadastro.ts): aqui o cliente já está
 * respondendo com quem fala, então basta o primeiro nome de alguém da equipe, ou o setor, aparecer na frase ("é com a Ana do
 * fiscal", "sempre falo com o Felipe"). A pessoa vale mais que o setor. null = ninguém que o robô conheça.
 */
export function quemFoiCitado(recebido: string, equipe: readonly PessoaDaEquipe[]): ComQuemQuerFalar | null {
  const frase = recebido.replace(/departamento\s+(de\s+)?pessoal|setor\s+(de\s+)?pessoal|recursos\s+humanos|\bfolha\b/gi, 'dp');
  const ps = palavrasDe(frase), partes = partesDe(frase);
  if (!ps.length || ps.length > 2 * MAX_PALAVRAS) return null;
  for (let i = 0; i < ps.length; i++) {
    if (naoEEle(ps, partes, i)) continue;
    const quem = peloSetorDito(deNome(equipe, ps[i], ps[i + 1]), ps);
    if (quem.length) return { uids: quem.map(p => p.uid), setor: setorDe(quem[0]), nome: String(quem[0].nome).trim().split(/[\s.]+/)[0] };
  }
  const setor = ps.map((p, i) => (naoEEle(ps, partes, i) ? undefined : SETOR_DA_PALAVRA[p])).find(Boolean);
  return setor ? { uids: [], setor, nome: '' } : null;
}
