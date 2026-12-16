// O atendimento com protocolo (10/12/2026, o dono: "vamos usar um numero so para o contabil e fiscal, entao precisamos montar
// um sistema de encaminhamento e protocolo"; "dp tambem"). Um número de WhatsApp só para o escritório inteiro: no menu o
// cliente escolhe o setor (Fiscal, Contábil ou DP), o robô abre um protocolo (2026-000123, um contador por ano), avisa o
// responsável da empresa no setor (sem ele, o setor inteiro) e manda o número ao cliente. No nads a equipe transfere para
// outro setor ou pessoa (o protocolo continua o mesmo, o cliente é avisado) e encerra (o cliente recebe o encerramento e a
// pesquisa de satisfação). Se o cliente fica 3 dias sem responder à equipe, o atendimento se encerra sozinho.
// Só a lógica: robo/whatsapp.js grava (o contador numa transação, o atendimento no documento da conversa).
import type { PessoaDaEquipe, SetorQueResponde } from './whatsappParaAPessoa';

export const SETORES_DO_ATENDIMENTO: readonly SetorQueResponde[] = ['fiscal', 'contabil', 'dp'];
export const NOME_DO_SETOR: Record<SetorQueResponde, string> = { fiscal: 'Fiscal', contabil: 'Contábil', dp: 'DP' };
export const ehSetor = (v: unknown): v is SetorQueResponde => v === 'fiscal' || v === 'contabil' || v === 'dp';

/** sem resposta do cliente por tanto tempo depois da última mensagem da equipe, o atendimento se encerra sozinho */
export const ENCERRA_SEM_RESPOSTA_MS = 3 * 86400000;
/** os passos (aberto, encaminhado, encerrado) guardados por atendimento, e os atendimentos antigos guardados por conversa */
const MAX_PASSOS = 30;
export const MAX_ATENDIMENTOS_ANTIGOS = 20;

/** o documento do contador (config/whatsappProtocolo): um por ano */
export const CONTADOR_DO_PROTOCOLO = 'whatsappProtocolo';

export type MotivoDoEncerramento = 'equipe' | 'sem-resposta';

export interface PassoDoProtocolo {
  em: string;
  tipo: 'aberto' | 'encaminhado' | 'aceito' | 'encerrado';
  setor: SetorQueResponde;
  /** quem fez (o nome; 'robô' quando foi o autoatendimento) */
  por: string;
  /** os uids de quem passou a cuidar */
  para?: string[];
}

export interface AtendimentoComProtocolo {
  protocolo: string;
  setor: SetorQueResponde;
  status: 'aberto' | 'encerrado';
  abertoEm: string;
  /** os uids de quem cuida agora */
  responsaveis: string[];
  /**
   * quem aceitou o pedido na tela (10/12/2026, o dono: "quero que encaminhe para a pessoa com um pedido na tela dela"; "pra
   * realmente ter o feedback"). Sem ele, o pedido continua na tela de quem recebeu; a transferência tira (quem recebe aceita de novo)
   */
  aceitoPor?: { uid: string; nome: string; em: string };
  encerradoEm?: string;
  encerradoPor?: string;
  motivo?: MotivoDoEncerramento;
  passos: PassoDoProtocolo[];
  /** a pesquisa de satisfação do encerramento (1 a 5) e o comentário */
  nota?: number;
  comentario?: string;
}

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const uids = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map(texto).filter(Boolean))];

/** 2026 e 123 → "2026-000123" */
export const protocoloFormatado = (ano: number, n: number): string => ano + '-' + String(Math.max(0, Math.trunc(n))).padStart(6, '0');

/**
 * O próximo número pelo contador guardado ({ ano, proximo }): na virada do ano começa do 1. Devolve o protocolo e o contador
 * a gravar (quem chama lê e grava numa transação).
 */
export function proximoProtocolo(contador: unknown, agora: Date): { protocolo: string; contador: { ano: number; proximo: number } } {
  const c = (contador && typeof contador === 'object' ? contador : {}) as { ano?: unknown; proximo?: unknown };
  const ano = Number(new Date(agora.getTime() - 3 * 3600000).toISOString().slice(0, 4));
  const n = Number(c.ano) === ano && Number(c.proximo) >= 1 ? Math.trunc(Number(c.proximo)) : 1;
  return { protocolo: protocoloFormatado(ano, n), contador: { ano, proximo: n + 1 } };
}

const chave = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
const doSetor = (p: PessoaDaEquipe, s: SetorQueResponde) => p.departamento === s || (Array.isArray(p.roles) && p.roles.includes(s));

/** No DP não há responsável por empresa no cadastro: é o Savio por todas (o dono, 17/11/2026, e "folha e com savio", 10/12/2026). */
const QUEM_CUIDA_DO_DP = 'savio';

/**
 * Quem recebe o atendimento do setor: no DP, o Savio; nos outros, o responsável da empresa no setor (o do cadastro); sem ele, o setor inteiro; sem
 * ninguém no setor, um Diretor.
 */
export function quemRecebeOAtendimento(equipe: readonly PessoaDaEquipe[], setor: SetorQueResponde, responsavel: unknown): string[] {
  const ativos = equipe.filter(p => p.ativo !== false && p.nome);
  const doDp = setor === 'dp' ? ativos.find(p => doSetor(p, 'dp') && String(p.nome).split(/[\s.]+/).some(n => chave(n) === QUEM_CUIDA_DO_DP)) : undefined;
  if (doDp) return [doDp.uid];
  const r = chave(responsavel) ? ativos.find(p => chave(p.nome) === chave(responsavel) && doSetor(p, setor)) : undefined;
  if (r) return [r.uid];
  const todos = ativos.filter(p => doSetor(p, setor)).map(p => p.uid);
  if (todos.length) return todos;
  const diretor = ativos.find(p => p.nivel === 'diretor' || p.nivel === 'dono');
  return diretor ? [diretor.uid] : [];
}

/** O atendimento guardado na conversa (null = nenhum, ou estragado). */
export function lerAtendimento(v: unknown): AtendimentoComProtocolo | null {
  const a = (v && typeof v === 'object' ? v : null) as Record<string, unknown> | null;
  if (!a || !/^\d{4}-\d{6}$/.test(texto(a.protocolo)) || !ehSetor(a.setor)) return null;
  const passos = (Array.isArray(a.passos) ? a.passos : []).map(p => (p && typeof p === 'object' ? p as Record<string, unknown> : null))
    .filter((p): p is Record<string, unknown> => !!p && ehSetor(p.setor) && (p.tipo === 'aberto' || p.tipo === 'encaminhado' || p.tipo === 'aceito' || p.tipo === 'encerrado'))
    .map(p => ({ em: texto(p.em), tipo: p.tipo as PassoDoProtocolo['tipo'], setor: p.setor as SetorQueResponde, por: texto(p.por), ...(uids(p.para).length ? { para: uids(p.para) } : {}) }));
  const aceito = (a.aceitoPor && typeof a.aceitoPor === 'object' ? a.aceitoPor : {}) as Record<string, unknown>;
  return {
    protocolo: texto(a.protocolo), setor: a.setor, status: a.status === 'encerrado' ? 'encerrado' : 'aberto', abertoEm: texto(a.abertoEm),
    responsaveis: uids(a.responsaveis), passos,
    ...(texto(aceito.uid) ? { aceitoPor: { uid: texto(aceito.uid), nome: texto(aceito.nome), em: texto(aceito.em) } } : {}),
    ...(texto(a.encerradoEm) ? { encerradoEm: texto(a.encerradoEm) } : {}), ...(texto(a.encerradoPor) ? { encerradoPor: texto(a.encerradoPor) } : {}),
    ...(a.motivo === 'equipe' || a.motivo === 'sem-resposta' ? { motivo: a.motivo } : {}),
    ...(Number(a.nota) >= 1 && Number(a.nota) <= 5 ? { nota: Math.trunc(Number(a.nota)) } : {}), ...(texto(a.comentario) ? { comentario: texto(a.comentario).slice(0, 300) } : {}),
  };
}

const comPasso = (a: AtendimentoComProtocolo, p: PassoDoProtocolo): PassoDoProtocolo[] => [...a.passos, p].slice(-MAX_PASSOS);

/** O atendimento novo. */
export function atendimentoAberto(protocolo: string, setor: SetorQueResponde, responsaveis: readonly string[], agora: Date, por = 'robô'): AtendimentoComProtocolo {
  const em = agora.toISOString();
  return { protocolo, setor, status: 'aberto', abertoEm: em, responsaveis: uids(responsaveis), passos: [{ em, tipo: 'aberto', setor, por, para: uids(responsaveis) }] };
}

/** Passado para outro setor (ou outra pessoa do mesmo): o protocolo continua o mesmo. */
export function atendimentoEncaminhado(a: AtendimentoComProtocolo, setor: SetorQueResponde, responsaveis: readonly string[], agora: Date, por: string): AtendimentoComProtocolo {
  const para = uids(responsaveis);
  // quem recebe precisa aceitar de novo
  const resto = { ...a };
  delete resto.aceitoPor;
  return { ...resto, setor, status: 'aberto', responsaveis: para, passos: comPasso(a, { em: agora.toISOString(), tipo: 'encaminhado', setor, por, para }) };
}

/** Aceito na tela (ou respondido direto pela conversa): a pessoa passa a ser a única que cuida. */
export function atendimentoAceito(a: AtendimentoComProtocolo, pessoa: { uid: string; nome: string }, agora: Date): AtendimentoComProtocolo {
  const em = agora.toISOString();
  return { ...a, responsaveis: [pessoa.uid], aceitoPor: { uid: pessoa.uid, nome: pessoa.nome, em }, passos: comPasso(a, { em, tipo: 'aceito', setor: a.setor, por: pessoa.nome, para: [pessoa.uid] }) };
}

/** O pedido ainda na tela desta pessoa: o atendimento aberto, com ela entre quem recebe, e ninguém aceitou. */
export const pedidoNaTela = (a: AtendimentoComProtocolo | null | undefined, uid: string): boolean =>
  !!a && !!uid && a.status === 'aberto' && !a.aceitoPor && a.responsaveis.includes(uid);

/** "Felipe Souza" → "Felipe" ("Gustavo.S" → "Gustavo") */
export const nomeCurto = (nome: string): string => String(nome || '').trim().split(/[\s.]+/)[0].replace(/[*_~]/g, '');

/**
 * O nome do atendimento na conversa (10/12/2026: "fique sempre com o nome la 'contabil Felipe'"): o setor e quem aceitou; antes
 * de aceitar, quem recebeu (uma pessoa) ou só o setor.
 */
export function nomeDoAtendimento(a: AtendimentoComProtocolo, nomeDe: (uid: string) => string): string {
  const quem = a.aceitoPor ? a.aceitoPor.nome || nomeDe(a.aceitoPor.uid) : a.responsaveis.length === 1 ? nomeDe(a.responsaveis[0]) : '';
  return NOME_DO_SETOR[a.setor] + (nomeCurto(quem) ? ' · ' + nomeCurto(quem) : '');
}

/** Encerrado pela equipe, ou sozinho depois de 3 dias sem resposta do cliente. */
export function atendimentoEncerrado(a: AtendimentoComProtocolo, agora: Date, por: string, motivo: MotivoDoEncerramento): AtendimentoComProtocolo {
  const em = agora.toISOString();
  return { ...a, status: 'encerrado', encerradoEm: em, encerradoPor: por, motivo, passos: comPasso(a, { em, tipo: 'encerrado', setor: a.setor, por }) };
}

/**
 * O atendimento aberto que já pode se encerrar sozinho: a equipe respondeu, o cliente não disse mais nada e faz mais de 3
 * dias. As mensagens do robô não contam (10/12/2026: o "Abrimos o atendimento" valia como resposta, e o pedido que a equipe
 * esqueceu fechava dizendo que o cliente não respondeu). Se a última é do cliente, ele espera a equipe: não fecha.
 */
export function deveEncerrarSozinho(a: AtendimentoComProtocolo | null, mensagens: readonly { de: string; em: string }[], agora: number): boolean {
  if (!a || a.status !== 'aberto') return false;
  const depois = mensagens.filter(m => m.em >= a.abertoEm && m.de !== 'robo');
  const ultima = depois[depois.length - 1];
  if (!ultima || ultima.de !== 'equipe') return false;
  const em = Date.parse(ultima.em);
  return Number.isFinite(em) && agora - em >= ENCERRA_SEM_RESPOSTA_MS;
}

/** "a Ana" / "a Ana e o Bruno" → aqui só os primeiros nomes, juntos ("Ana", "Ana e Bruno", "Ana, Bruno e Carla"). */
function juntarNomes(nomes: readonly string[]): string {
  const ns = [...new Set(nomes.map(n => String(n || '').trim().split(/[\s.]+/)[0]).filter(Boolean))].slice(0, 3);
  return ns.length > 1 ? ns.slice(0, -1).join(', ') + ' e ' + ns[ns.length - 1] : ns[0] || '';
}

/**
 * O que o cliente recebe ao abrir o atendimento (ou ao pedir de novo o mesmo setor com um aberto). `fora`: a frase do fora do
 * horário ('' dentro dele); `nomes`: quem vai responder (vazio = "a equipe"); `naoEntendi`: veio do 2º "não entendi".
 */
export function textoDoProtocoloAberto(d: { protocolo: string; setor: SetorQueResponde; nomes: readonly string[]; fora: string; naoEntendi?: boolean; jaAberto?: boolean }): string {
  const quem = juntarNomes(d.nomes);
  const setor = '*' + NOME_DO_SETOR[d.setor] + '*';
  const abertura = d.jaAberto
    ? 'O seu atendimento *nº ' + d.protocolo + '* com o ' + setor + ' continua aberto: avisamos de novo' + (quem ? ' ' + quem : ' a equipe') + '.'
    : (d.naoEntendi ? 'Desculpe, não consegui entender. ' : 'Certo! ') + 'Abrimos o atendimento *nº ' + d.protocolo + '* com o ' + setor + '.' +
      (quem ? ' ' + quem + (quem.includes(' e ') ? ' vão' : ' vai') + ' te responder por aqui.' : ' A equipe vai te responder por aqui.');
  return [abertura + (d.fora ? ' ' + d.fora : ''), '', 'Guarde o número do protocolo. Para voltar às opções, digite *menu*.'].join('\n');
}

/** A linha do protocolo embaixo da resposta do Claude que chamou a equipe. */
export function linhaDoProtocolo(protocolo: string, setor: SetorQueResponde, nomes: readonly string[] = []): string {
  const quem = juntarNomes(nomes);
  return '📌 Atendimento *nº ' + protocolo + '* com o *' + NOME_DO_SETOR[setor] + '*.' + (quem ? ' ' + quem + (quem.includes(' e ') ? ' vão' : ' vai') + ' te responder por aqui.' : '');
}

/** O cliente avisado da transferência: o protocolo é o mesmo. */
export function textoDoEncaminhado(protocolo: string, setor: SetorQueResponde, nomes: readonly string[]): string {
  const quem = juntarNomes(nomes);
  return 'O seu atendimento *nº ' + protocolo + '* foi encaminhado para o *' + NOME_DO_SETOR[setor] + '*' + (quem ? ', com ' + quem : '') + '. A resposta continua vindo por aqui.';
}

/** O cliente avisado de que a pessoa aceitou o atendimento. */
export const textoDoAceito = (protocolo: string, setor: SetorQueResponde, nome: string): string =>
  '✅ *' + (nomeCurto(nome) || 'A equipe') + '*, do *' + NOME_DO_SETOR[setor] + '*, já está com o seu atendimento *nº ' + protocolo + '*. Pode falar por aqui.';

/** O encerramento (a pesquisa de satisfação vai logo depois, quando ligada). */
export function textoDoEncerrado(protocolo: string, motivo: MotivoDoEncerramento): string {
  return motivo === 'sem-resposta'
    ? 'Encerramos o atendimento *nº ' + protocolo + '* porque ficou 3 dias sem resposta. Se ainda precisar, é só mandar *menu* que abrimos outro. 🙂'
    : 'O atendimento *nº ' + protocolo + '* foi encerrado. Obrigado pelo contato! Se precisar de mais alguma coisa, é só mandar *menu*. 🙂';
}
