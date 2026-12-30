// O atendimento com protocolo (10/12/2026, o dono: "vamos usar um numero so para o contabil e fiscal, entao precisamos montar
// um sistema de encaminhamento e protocolo"; "dp tambem"). Um número de WhatsApp só para o escritório inteiro: no menu o
// cliente escolhe o setor (Fiscal, Contábil ou DP), o robô abre um protocolo (2026-000123, um contador por ano), avisa o
// responsável da empresa no setor (sem ele, o setor inteiro) e manda o número ao cliente. No nads a equipe transfere para
// outro setor ou pessoa (o protocolo continua o mesmo, o cliente é avisado) e encerra (o cliente recebe o encerramento e a
// pesquisa de satisfação). Se o cliente fica 3 dias úteis sem responder à equipe, o atendimento se encerra sozinho.
// Só a lógica: robo/whatsapp.js grava (o contador numa transação, o atendimento no documento da conversa).
import { FRASES_DO_ENCERRADO_PELO_CLIENTE } from './whatsappEncerrar';
import type { PessoaDaEquipe, SetorQueResponde } from './whatsappParaAPessoa';
import { expedienteDoDia } from './whatsappExpediente';
import { dizer, vozDaSona, type Voz } from './whatsappJeitoDaSona';
import { lerPeriodo } from './whatsappPeriodo';

export const SETORES_DO_ATENDIMENTO: readonly SetorQueResponde[] = ['fiscal', 'contabil', 'dp'];
export const NOME_DO_SETOR: Record<SetorQueResponde, string> = { fiscal: 'Fiscal', contabil: 'Contábil', dp: 'DP' };
export const ehSetor = (v: unknown): v is SetorQueResponde => v === 'fiscal' || v === 'contabil' || v === 'dp';

/**
 * Sem resposta do cliente por 3 dias úteis (seg–sex sem os feriados, desde 22/12/2026, no horário de Brasília) depois
 * da última mensagem da equipe, o atendimento se encerra sozinho (21/12/2026; antes eram 3 dias corridos).
 */
export const DIAS_UTEIS_PARA_ENCERRAR = 3;
/** o máximo corrido dos 3 dias úteis (sexta → quarta, mais os feriados no caminho): para quem precisa de uma folga que valha em qualquer dia da semana */
export const ENCERRA_SEM_RESPOSTA_MS = 7 * 86400000;
const DIA_MS = 86400000;
const BRASILIA_MS = 3 * 3600000;

/**
 * Quando o atendimento pode se encerrar sozinho: a hora da mensagem + 3 dias úteis, no relógio de Brasília. Mensagem no sábado,
 * no domingo ou no feriado conta a partir do próximo dia útil 0h (sábado → fim da quarta); na sexta 15h → quarta 15h.
 */
export function encerraSozinhoEm(desde: number): number {
  let t = desde - BRASILIA_MS;
  const parado = (x: number) => !expedienteDoDia(x);
  if (parado(t)) { t = Math.floor(t / DIA_MS) * DIA_MS; while (parado(t)) t += DIA_MS; }
  for (let n = 0; n < DIAS_UTEIS_PARA_ENCERRAR;) { t += DIA_MS; if (!parado(t)) n++; }
  return t + BRASILIA_MS;
}
/** os passos (aberto, encaminhado, encerrado) guardados por atendimento, e os atendimentos antigos guardados por conversa */
const MAX_PASSOS = 30;
export const MAX_ATENDIMENTOS_ANTIGOS = 20;

/** o documento do contador (config/whatsappProtocolo): um por ano */
export const CONTADOR_DO_PROTOCOLO = 'whatsappProtocolo';

/** 'troca' (23/12/2026) = o cliente preferiu outra pessoa: este se encerra e abre outro; 'cliente' (29/12/2026) = ele pediu */
export type MotivoDoEncerramento = 'equipe' | 'sem-resposta' | 'troca' | 'cliente';
/**
 * Como terminou (21/12/2026, o dono: "preciso de um encerramento sem concluir, em caso de não conseguirmos completar"): sem o
 * campo, concluído (os de antes também); 'nao-concluido' leva o motivo só para a equipe e não pergunta a nota.
 */
export type ResultadoDoEncerramento = 'concluido' | 'nao-concluido';

/**
 * Por que não deu para concluir (21/12/2026, o dono: "quero opções de recusar do porquê o atendimento não foi concluído e que
 * seja enviado para o cliente"): a escolha é obrigatória e o cliente recebe a frase do motivo (`cliente`, em negrito) e a
 * explicação, se houver; em 'outro' a explicação é obrigatória e é ela o motivo. `rotulo`: o que a equipe lê.
 */
export type PorQueSemConcluir = 'documento' | 'orgao-publico' | 'fora-do-escritorio' | 'cliente-sumiu' | 'cliente-desistiu' | 'outro';
export const MOTIVOS_SEM_CONCLUIR: readonly { valor: PorQueSemConcluir; rotulo: string; cliente: string; fim: string }[] = [
  { valor: 'documento', rotulo: 'Faltou documento do cliente', cliente: 'faltou documento ou informação sua', fim: 'Quando tiver, é só mandar *menu* para abrir um novo.' },
  { valor: 'orgao-publico', rotulo: 'Depende de órgão público', cliente: 'o pedido depende de um órgão público (Receita, Prefeitura, Junta ou SEFAZ)', fim: 'Se precisar retomar depois, é só mandar *menu* para abrir um novo.' },
  { valor: 'fora-do-escritorio', rotulo: 'Não é serviço do escritório', cliente: 'esse não é um serviço que o escritório faz', fim: 'Para outro assunto, é só mandar *menu*.' },
  { valor: 'cliente-sumiu', rotulo: 'Cliente não respondeu', cliente: 'não tivemos a sua resposta', fim: 'Se ainda precisar, é só mandar *menu* para abrir um novo.' },
  { valor: 'cliente-desistiu', rotulo: 'Cliente desistiu', cliente: 'você pediu para cancelar', fim: 'Se mudar de ideia, é só mandar *menu* para abrir um novo.' },
  { valor: 'outro', rotulo: 'Outro motivo', cliente: '', fim: 'Se precisar, é só mandar *menu* para abrir um novo.' },
];
/** a explicação para o cliente (o que vai junto do motivo) */
export const MAX_EXPLICACAO_AO_CLIENTE = 300;
const ehPorQue = (v: unknown): v is PorQueSemConcluir => MOTIVOS_SEM_CONCLUIR.some(m => m.valor === v);
/** O "Encerrar sem concluir" pode ir? Um motivo escolhido e, em "Outro", a explicação. */
export const semConcluirPronto = (porQue: PorQueSemConcluir | '', explicacao: string): boolean => !!porQue && (porQue !== 'outro' || !!explicacao.trim());

export interface PassoDoProtocolo {
  em: string;
  /**
   * 21/12/2026: 'devolvido' (o Devolver, ou o prazo de aceite vencido) e 'cobrado' (30 min de expediente sem ninguém aceitar:
   * o responsável do setor foi avisado). 23/12/2026: 'chamado' (o cliente esperando, a Sona chamou de novo quem ainda não aceitou)
   */
  tipo: 'aberto' | 'encaminhado' | 'aceito' | 'encerrado' | 'devolvido' | 'cobrado' | 'chamado';
  setor: SetorQueResponde;
  /** quem fez (o nome; 'robô' quando foi o autoatendimento) */
  por: string;
  /** os uids de quem passou a cuidar */
  para?: string[];
  /** na transferência (21/12/2026): a nota de passagem (ou o motivo da devolução), o uid de quem passou e se foi para a fila do setor */
  nota?: string;
  porUid?: string;
  fila?: boolean;
}

const TIPOS_DO_PASSO: readonly PassoDoProtocolo['tipo'][] = ['aberto', 'encaminhado', 'aceito', 'encerrado', 'devolvido', 'cobrado', 'chamado'];
/** a nota de passagem: o que o cliente quer, o que já foi feito e o que foi prometido (só a equipe vê) */
export const MAX_NOTA_DE_PASSAGEM = 500;

export interface AtendimentoComProtocolo {
  protocolo: string;
  setor: SetorQueResponde;
  status: 'aberto' | 'encerrado';
  abertoEm: string;
  /** os uids de quem cuida agora */
  responsaveis: string[];
  /** a empresa, só quando é certa (28/12/2026): é por ela que o atendimento aparece na Área do Cliente */
  codigo?: string;
  empresa?: string;
  /**
   * quem aceitou o pedido na tela (10/12/2026, o dono: "quero que encaminhe para a pessoa com um pedido na tela dela"; "pra
   * realmente ter o feedback"). Sem ele, o pedido continua na tela de quem recebeu; a transferência tira (quem recebe aceita de novo)
   */
  aceitoPor?: { uid: string; nome: string; em: string };
  /**
   * a nota de passagem presa no alto da conversa para quem recebeu (21/12/2026), até ser aceita (a fila) ou lida (o Ciente de
   * quem já recebeu como dono); some depois, e fica nos passos
   */
  passagem?: { nota: string; por: string; em: string; devolvido?: boolean };
  /**
   * o que o cliente quer, um item por assunto (21/12/2026, o dono: "quero que quando a pessoa vai assumir ele dê um resumo do que
   * o cliente quer"): a lista que a IA passou para a equipe, ou o motivo do robô; quem vai aceitar vê antes de assumir
   */
  pedido?: string[];
  /** as palavras do cliente que abriram o atendimento (21/12/2026, o dono: "mais específico"), curtas; o número do menu não conta */
  disse?: string;
  encerradoEm?: string;
  encerradoPor?: string;
  motivo?: MotivoDoEncerramento;
  /**
   * encerrado sem concluir (21/12/2026): o motivo escolhido e a explicação, que o cliente também recebe. `motivoDaEquipe`: o
   * texto livre dos primeiros (só a equipe via); só se lê, não se grava mais
   */
  resultado?: 'nao-concluido';
  porQue?: PorQueSemConcluir;
  explicacao?: string;
  motivoDaEquipe?: string;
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

/**
 * O atendimento frequente (21/12/2026, o dono: "tem alguns clientes que conversamos muito frequentemente e vai ser ruim manter
 * isso com um monte de protocolos"): a marca no documento da conversa (frequente). Com ela o robô não abre protocolo, não
 * pergunta a nota e não encerra sozinho; a conversa fica com a equipe (o setor e, se tiver, a pessoa) e o menu só vem se o
 * cliente pedir "menu".
 */
export interface MarcaDeFrequente { setor: SetorQueResponde; pessoa?: string; por: string; em: string }

/** A marca guardada (null = desligada, ou estragada). */
export function lerFrequente(v: unknown): MarcaDeFrequente | null {
  const f = (v && typeof v === 'object' ? v : null) as Record<string, unknown> | null;
  if (!f || !ehSetor(f.setor)) return null;
  return { setor: f.setor, ...(texto(f.pessoa) ? { pessoa: texto(f.pessoa) } : {}), por: texto(f.por).slice(0, 80), em: texto(f.em) };
}

/**
 * A conversa redirecionada sem protocolo (22/12/2026, o dono: "coloca a opção de redirecionar sem protocolo"): quem está com ela
 * passa para uma pessoa (ou para um setor inteiro), com uma nota que só a equipe vê. Nada vai ao cliente, nada de número de
 * protocolo, aceite ou pesquisa: só muda quem deve responder. A marca fica na conversa para quem recebeu saber de quem veio.
 */
export interface MarcaDeRedirecionada { por: string; porUid: string; para: string[]; nota: string; em: string; setor?: SetorQueResponde }

/** A marca guardada (null = nenhuma, ou estragada). */
export function lerRedirecionada(v: unknown): MarcaDeRedirecionada | null {
  const r = (v && typeof v === 'object' ? v : null) as Record<string, unknown> | null;
  if (!r || !uids(r.para).length || !texto(r.em)) return null;
  return { por: texto(r.por).slice(0, 80), porUid: texto(r.porUid), para: uids(r.para), nota: texto(r.nota).slice(0, MAX_NOTA_DE_PASSAGEM), em: texto(r.em), ...(ehSetor(r.setor) ? { setor: r.setor } : {}) };
}

/**
 * A marca aparece no alto da conversa para quem recebeu (ou para quem vê todas), até alguém da equipe escrever depois dela:
 * respondida, já não é novidade. `mensagens`: as da conversa.
 */
export function redirecionadaNaTela(marca: MarcaDeRedirecionada | null | undefined, mensagens: readonly { de: string; em: string }[], uid: string, veTodas: boolean): MarcaDeRedirecionada | null {
  if (!marca || !(veTodas || marca.para.includes(uid)) || marca.porUid === uid) return null;
  return mensagens.some(m => m.de === 'equipe' && m.em > marca.em) ? null : marca;
}

/** O atendimento guardado na conversa (null = nenhum, ou estragado). */
export function lerAtendimento(v: unknown): AtendimentoComProtocolo | null {
  const a = (v && typeof v === 'object' ? v : null) as Record<string, unknown> | null;
  if (!a || !/^\d{4}-\d{6}$/.test(texto(a.protocolo)) || !ehSetor(a.setor)) return null;
  const passos = (Array.isArray(a.passos) ? a.passos : []).map(p => (p && typeof p === 'object' ? p as Record<string, unknown> : null))
    .filter((p): p is Record<string, unknown> => !!p && ehSetor(p.setor) && TIPOS_DO_PASSO.includes(p.tipo as PassoDoProtocolo['tipo']))
    .map(p => ({
      em: texto(p.em), tipo: p.tipo as PassoDoProtocolo['tipo'], setor: p.setor as SetorQueResponde, por: texto(p.por), ...(uids(p.para).length ? { para: uids(p.para) } : {}),
      ...(texto(p.nota) ? { nota: texto(p.nota).slice(0, MAX_NOTA_DE_PASSAGEM) } : {}), ...(texto(p.porUid) ? { porUid: texto(p.porUid) } : {}), ...(p.fila === true ? { fila: true } : {}),
    }));
  const aceito = (a.aceitoPor && typeof a.aceitoPor === 'object' ? a.aceitoPor : {}) as Record<string, unknown>;
  const passagem = (a.passagem && typeof a.passagem === 'object' ? a.passagem : {}) as Record<string, unknown>;
  return {
    protocolo: texto(a.protocolo), setor: a.setor, status: a.status === 'encerrado' ? 'encerrado' : 'aberto', abertoEm: texto(a.abertoEm),
    responsaveis: uids(a.responsaveis), passos,
    ...(/^\d{1,8}$/.test(texto(a.codigo)) ? { codigo: texto(a.codigo), empresa: texto(a.empresa).slice(0, 120) } : {}),
    ...(texto(aceito.uid) ? { aceitoPor: { uid: texto(aceito.uid), nome: texto(aceito.nome), em: texto(aceito.em) } } : {}),
    ...(texto(passagem.nota) ? { passagem: { nota: texto(passagem.nota).slice(0, MAX_NOTA_DE_PASSAGEM), por: texto(passagem.por), em: texto(passagem.em), ...(passagem.devolvido === true ? { devolvido: true } : {}) } } : {}),
    ...(itensDoPedido(a.pedido).length ? { pedido: itensDoPedido(a.pedido) } : {}),
    ...(palavrasDoCliente(a.disse) ? { disse: palavrasDoCliente(a.disse) } : {}),
    ...(texto(a.encerradoEm) ? { encerradoEm: texto(a.encerradoEm) } : {}), ...(texto(a.encerradoPor) ? { encerradoPor: texto(a.encerradoPor) } : {}),
    ...(a.motivo === 'equipe' || a.motivo === 'sem-resposta' || a.motivo === 'troca' || a.motivo === 'cliente' ? { motivo: a.motivo } : {}),
    ...(a.resultado === 'nao-concluido' ? {
      resultado: 'nao-concluido' as const, ...(ehPorQue(a.porQue) ? { porQue: a.porQue } : {}),
      ...(texto(a.explicacao) ? { explicacao: texto(a.explicacao).slice(0, MAX_EXPLICACAO_AO_CLIENTE) } : {}),
      ...(texto(a.motivoDaEquipe) ? { motivoDaEquipe: texto(a.motivoDaEquipe).slice(0, MAX_MOTIVO_DA_EQUIPE) } : {}),
    } : {}),
    ...(Number(a.nota) >= 1 && Number(a.nota) <= 5 ? { nota: Math.trunc(Number(a.nota)) } : {}), ...(texto(a.comentario) ? { comentario: texto(a.comentario).slice(0, 300) } : {}),
  };
}

const comPasso = (a: AtendimentoComProtocolo, p: PassoDoProtocolo): PassoDoProtocolo[] => [...a.passos, p].slice(-MAX_PASSOS);

/** o resumo do pedido: até 8 itens de até 200 letras, sem repetir */
export const MAX_ITENS_DO_PEDIDO = 8;
function itensDoPedido(v: unknown): string[] {
  const vistos = new Set<string>();
  return (Array.isArray(v) ? v : []).map(x => texto(x).replace(/\s+/g, ' ').slice(0, 200)).filter(x => {
    const k = x.toLowerCase();
    if (!x || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  }).slice(-MAX_ITENS_DO_PEDIDO);
}

/** O atendimento com mais itens no resumo do pedido (o cliente pediu mais coisas com o protocolo aberto: somam). */
export function comPedido(a: AtendimentoComProtocolo, itens: readonly string[], disse = ''): AtendimentoComProtocolo {
  const pedido = itensDoPedido([...(a.pedido || []), ...itens]);
  const palavras = a.disse || palavrasDoCliente(disse);
  return { ...a, ...(pedido.length ? { pedido } : {}), ...(palavras ? { disse: palavras } : {}) };
}

/**
 * O que o cliente escreveu para abrir o atendimento: o guardado no protocolo ou, nos de antes de 21/12/2026, as mensagens dele na
 * conversa na meia hora antes de abrir (as 3 últimas com palavras; o número do menu, o "oi" e o voto não contam).
 */
export function oQueOClienteDisse(a: AtendimentoComProtocolo, mensagens: readonly { de: string; em: string; texto: string; apagada?: boolean }[]): string {
  if (a.disse) return a.disse;
  const abriu = Date.parse(a.abertoEm);
  return mensagens.filter(m => m.de === 'cliente' && !m.apagada && Date.parse(m.em) <= abriu && Date.parse(m.em) > abriu - 30 * 60000 && !/^(📊|📎|🎤)/u.test(m.texto))
    .map(m => palavrasDoCliente(m.texto)).filter(Boolean).slice(-3).join('\n').slice(0, MAX_PALAVRAS_DO_CLIENTE);
}

// o que não acrescenta nada ao pedido: cumprimento, "sim", "quero", "por favor"
const SEM_NOVIDADE = /^(ola|bom|boa|dia|tarde|noite|tudo|bem|sim|nao|isso|certo|quero|queria|gostaria|preciso|precisava|pode|podem|poderia|manda|mandar|enviar|envia|favor|obrigad[oa]|por|para|pra|pro|com|que|uma?s?|uns|del[ea]s?|meus?|minhas?|dos|das|aos?|voces?|seria|sao|the)$/;
const DO_PERIODO = /^(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)|^(anos?|mes|meses|passad[oa]|ultim[oa]s?|retrasado|atual|inteiro|todo|ate|primeir[oa]|segund[oa]|(bi|tri|quadri|se)mestres?)$/;
const semAcento = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/**
 * As palavras do cliente que o pedido ainda não diz (23/12/2026, o Vitor: "deixa mais direto"): "Ano passado" some quando o pedido já
 * traz "de 01/2025 a 12/2025", e o "sim" também; "preciso até amanhã" fica. `em` = quando abriu (o "ano passado" conta dali).
 */
export function oQueOPedidoNaoDiz(disse: string, itens: readonly string[], em: number): string {
  const pedido = semAcento(itens.join(' '));
  if (!pedido) return disse;
  return disse.split('\n').map(l => l.trim()).filter(l => {
    const t = semAcento(l), periodo = lerPeriodo(l, em), noPedido = !!periodo && pedido.includes(periodo);
    if (!t || pedido.includes(t)) return false;
    const palavras = (t.match(/[a-z0-9]{2,}/g) || []).filter(p => (/\d/.test(p) ? !noPedido : p.length > 2 && !SEM_NOVIDADE.test(p) && !(noPedido && DO_PERIODO.test(p))));
    return palavras.some(p => !pedido.includes(p));
  }).join('\n');
}

/** as palavras do cliente guardadas no protocolo; o número do menu, o "menu", o "oi" e o "ok" ficam de fora */
export const MAX_PALAVRAS_DO_CLIENTE = 300;
function palavrasDoCliente(v: unknown): string {
  const t = texto(v).replace(/[ ]+/g, ' ');
  const letras = t.replace(/[^a-zA-Z]/g, '');
  return letras.length < 3 || /^(menu|inicio|opcoes|voltar)$/i.test(letras) ? '' : t.slice(0, MAX_PALAVRAS_DO_CLIENTE);
}

/** O atendimento novo. */
export function atendimentoAberto(protocolo: string, setor: SetorQueResponde, responsaveis: readonly string[], agora: Date, por = 'robô'): AtendimentoComProtocolo {
  const em = agora.toISOString();
  return { protocolo, setor, status: 'aberto', abertoEm: em, responsaveis: uids(responsaveis), passos: [{ em, tipo: 'aberto', setor, por, para: uids(responsaveis) }] };
}

/** Passado para outro setor (ou outra pessoa do mesmo): o protocolo continua o mesmo. */
export function atendimentoEncaminhado(
  a: AtendimentoComProtocolo, setor: SetorQueResponde, responsaveis: readonly string[], agora: Date, por: string,
  /**
   * a transferência pela equipe (21/12/2026): a nota de passagem, o uid de quem passou e o dono (a pessoa escolhida já é a dona;
   * sem ela, a fila do setor: o primeiro Aceitar vira o dono)
   */
  extra: { nota?: string; porUid?: string; dono?: { uid: string; nome: string }; tipo?: 'encaminhado' | 'devolvido' } = {},
): AtendimentoComProtocolo {
  const para = uids(responsaveis);
  const em = agora.toISOString();
  // quem recebe precisa aceitar de novo (menos o dono escolhido)
  const resto = { ...a };
  delete resto.aceitoPor;
  delete resto.passagem;
  const nota = texto(extra.nota).slice(0, MAX_NOTA_DE_PASSAGEM);
  const dono = extra.dono && para.includes(extra.dono.uid) ? { aceitoPor: { uid: extra.dono.uid, nome: extra.dono.nome, em } } : {};
  const passo: PassoDoProtocolo = {
    em, tipo: extra.tipo || 'encaminhado', setor, por, para,
    ...(nota ? { nota } : {}), ...(texto(extra.porUid) ? { porUid: texto(extra.porUid) } : {}), ...(nota && !extra.dono ? { fila: true } : {}),
  };
  return {
    ...resto, ...dono, setor, status: 'aberto', responsaveis: para, passos: comPasso(a, passo),
    ...(nota ? { passagem: { nota, por, em, ...(extra.tipo === 'devolvido' ? { devolvido: true } : {}) } } : {}),
  };
}

/** A última transferência feita pela equipe (com a nota), e o passo de antes dela: de onde veio. */
export function ultimaTransferencia(a: AtendimentoComProtocolo | null | undefined): { passo: PassoDoProtocolo; antes: PassoDoProtocolo } | null {
  if (!a) return null;
  for (let i = a.passos.length - 1; i > 0; i--) {
    const p = a.passos[i];
    if (p.tipo === 'devolvido') return null;   // já devolvido: nada a devolver de novo
    if (p.tipo === 'encaminhado' && p.nota) return { passo: p, antes: a.passos[i - 1] };
  }
  return null;
}

/**
 * Para onde o Devolver leva (21/12/2026): o setor de antes da transferência e quem transferiu (o dono de novo); sem o uid de
 * quem passou, quem cuidava antes. null = não há transferência para desfazer.
 */
export function paraOndeDevolve(a: AtendimentoComProtocolo | null | undefined): { setor: SetorQueResponde; uids: string[]; dono: { uid: string; nome: string } | null } | null {
  const t = a && a.status === 'aberto' ? ultimaTransferencia(a) : null;
  if (!t) return null;
  const uid = t.passo.porUid || '';
  return uid ? { setor: t.antes.setor, uids: [uid], dono: { uid, nome: t.passo.por } } : { setor: t.antes.setor, uids: t.antes.para || [], dono: null };
}

/** Devolvido a quem transferiu, com o motivo (só a equipe vê). null = não há o que devolver. */
export function atendimentoDevolvido(a: AtendimentoComProtocolo, motivo: string, por: string, porUid: string, agora: Date): AtendimentoComProtocolo | null {
  const volta = paraOndeDevolve(a);
  if (!volta || !volta.uids.length) return null;
  return atendimentoEncaminhado(a, volta.setor, volta.uids, agora, por, { nota: motivo || 'devolvido', porUid, ...(volta.dono ? { dono: volta.dono } : {}), tipo: 'devolvido' });
}

/** A nota lida por quem já é o dono (o Ciente): sai do alto da conversa e fica nos passos. */
export function passagemLida(a: AtendimentoComProtocolo): AtendimentoComProtocolo {
  const resto = { ...a };
  delete resto.passagem;
  return resto;
}

/** 30 min de expediente sem ninguém do setor aceitar: o responsável do setor foi avisado (o passo marca, para não repetir). */
export function atendimentoCobrado(a: AtendimentoComProtocolo, agora: Date, avisados: readonly string[]): AtendimentoComProtocolo {
  return { ...a, passos: comPasso(a, { em: agora.toISOString(), tipo: 'cobrado', setor: a.setor, por: 'robô', para: uids(avisados) }) };
}

/** A Sona chamou de novo quem ainda não aceitou (whatsappEsperaDoAceite.ts): o pedido volta a tocar na tela dela. */
export function atendimentoChamado(a: AtendimentoComProtocolo, agora: Date): AtendimentoComProtocolo {
  // chamou duas vezes seguidas: fica só a última
  const antes = a.passos[a.passos.length - 1]?.tipo === 'chamado' ? { ...a, passos: a.passos.slice(0, -1) } : a;
  return { ...a, passos: comPasso(antes, { em: agora.toISOString(), tipo: 'chamado', setor: a.setor, por: 'robô', para: a.responsaveis }) };
}

/** Aceito na tela (ou respondido direto pela conversa): a pessoa passa a ser a única que cuida. */
export function atendimentoAceito(a: AtendimentoComProtocolo, pessoa: { uid: string; nome: string }, agora: Date): AtendimentoComProtocolo {
  const em = agora.toISOString();
  // aceito, a nota de passagem sai do alto (21/12/2026)
  return { ...passagemLida(a), responsaveis: [pessoa.uid], aceitoPor: { uid: pessoa.uid, nome: pessoa.nome, em }, passos: comPasso(a, { em, tipo: 'aceito', setor: a.setor, por: pessoa.nome, para: [pessoa.uid] }) };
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

/** o motivo livre dos primeiros "não deu para concluir" (antes de 21/12/2026, os motivos prontos), curto */
export const MAX_MOTIVO_DA_EQUIPE = 200;

/** Como a equipe lê o porquê (21/12/2026): "Faltou documento… · a explicação"; "Outro", só a explicação; os antigos, o texto livre. */
export function porQueParaAEquipe(a: Pick<AtendimentoComProtocolo, 'resultado' | 'porQue' | 'explicacao' | 'motivoDaEquipe'>): string {
  if (a.resultado !== 'nao-concluido') return '';
  const m = MOTIVOS_SEM_CONCLUIR.find(x => x.valor === a.porQue);
  if (!m) return a.motivoDaEquipe || a.explicacao || '';
  if (m.valor === 'outro') return a.explicacao || m.rotulo;
  return m.rotulo + (a.explicacao ? ' · ' + a.explicacao : '');
}

/**
 * Encerrado pela equipe, ou sozinho depois de 3 dias úteis sem resposta do cliente; `fim`: sem concluir (21/12/2026), com o
 * motivo escolhido e a explicação ao cliente (`motivoDaEquipe`: o texto livre de antes, de quem ainda manda o pedido velho).
 */
export function atendimentoEncerrado(a: AtendimentoComProtocolo, agora: Date, por: string, motivo: MotivoDoEncerramento, fim?: { resultado: ResultadoDoEncerramento; porQue?: PorQueSemConcluir; explicacao?: string; motivoDaEquipe?: string }): AtendimentoComProtocolo {
  const em = agora.toISOString();
  const resto = { ...a };
  delete resto.resultado;
  delete resto.porQue;
  delete resto.explicacao;
  delete resto.motivoDaEquipe;
  const explicacao = texto(fim?.explicacao).slice(0, MAX_EXPLICACAO_AO_CLIENTE);
  const livre = texto(fim?.motivoDaEquipe).slice(0, MAX_MOTIVO_DA_EQUIPE);
  const semConcluir = fim?.resultado === 'nao-concluido'
    ? { resultado: 'nao-concluido' as const, ...(ehPorQue(fim.porQue) ? { porQue: fim.porQue } : {}), ...(explicacao ? { explicacao } : {}), ...(livre ? { motivoDaEquipe: livre } : {}) }
    : {};
  return { ...resto, ...semConcluir, status: 'encerrado', encerradoEm: em, encerradoPor: por, motivo, passos: comPasso(a, { em, tipo: 'encerrado', setor: a.setor, por }) };
}

/**
 * O atendimento aberto que já pode se encerrar sozinho: a equipe respondeu, o cliente não disse mais nada e passaram 3
 * dias úteis (encerraSozinhoEm). As mensagens do robô não contam (10/12/2026: o "Abrimos o atendimento" valia como resposta, e o pedido que a equipe
 * esqueceu fechava dizendo que o cliente não respondeu). Se a última é do cliente, ele espera a equipe: não fecha.
 */
export function deveEncerrarSozinho(a: AtendimentoComProtocolo | null, mensagens: readonly { de: string; em: string }[], agora: number): boolean {
  if (!a || a.status !== 'aberto') return false;
  const depois = mensagens.filter(m => m.em >= a.abertoEm && m.de !== 'robo');
  const ultima = depois[depois.length - 1];
  if (!ultima || ultima.de !== 'equipe') return false;
  const em = Date.parse(ultima.em);
  return Number.isFinite(em) && agora >= encerraSozinhoEm(em);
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

/**
 * O cliente avisado da transferência, só quando muda de setor (21/12/2026, o dono: "quando o atendimento for transferido quero
 * uma mensagem de aviso"; entre pessoas do mesmo setor, nada). O protocolo é o mesmo. `nomes`: quem o cliente pediu pelo nome
 * (o "queria falar com a Ana"); vazio = o setor.
 */
export function textoDoEncaminhado(protocolo: string, setor: SetorQueResponde, nomes: readonly string[] = []): string {
  const quem = juntarNomes(nomes);
  return 'Seu atendimento *nº ' + protocolo + '* passou para ' + (quem ? '*' + quem + '*, do ' : 'o ') + '*' + NOME_DO_SETOR[setor] + '*. Já está tudo registrado, você não precisa repetir nada.';
}

/** A transferência muda alguma coisa? Outro setor, ou outras pessoas cuidando (21/12/2026: sem mudança, nada é feito). */
export function transferenciaMuda(a: AtendimentoComProtocolo, setor: SetorQueResponde, responsaveis: readonly string[]): boolean {
  const para = uids(responsaveis);
  return a.setor !== setor || para.length !== a.responsaveis.length || para.some(u => !a.responsaveis.includes(u));
}

/** "14:05" no relógio de Brasília */
const horaDeBrasilia = (iso: string): string => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t - 3 * 3600000).toISOString().slice(11, 16) : '';
};

/**
 * As linhas de aviso do protocolo, para a equipe no meio da conversa (21/12/2026), pelos passos já guardados no atendimento
 * (nada a mais no banco): o caminho ("Fiscal · Nilma → Contábil · Felipe") com a hora, quem passou e a nota de passagem; a
 * devolução com o motivo; o prazo de aceite vencido; e o encerramento sem concluir com o motivo. Só a equipe vê. Do mais velho
 * ao mais novo.
 */
export function avisosDoProtocolo(atendimentos: readonly AtendimentoComProtocolo[], nomeDe: (uid: string) => string): { em: string; texto: string }[] {
  const nomes = (para: readonly string[] | undefined) => (para && para.length && para.length <= 2 ? juntarNomes(para.map(nomeDe)) : '');
  const lado = (setor: SetorQueResponde, para: readonly string[] | undefined) => NOME_DO_SETOR[setor] + (nomes(para) ? ' · ' + nomes(para) : '');
  const autor = (por: string) => (por === 'cliente' ? 'O cliente' : por === 'robô' || !por ? 'O robô' : nomeCurto(por) || por);
  const comHora = (p: PassoDoProtocolo, t: string) => ({ em: p.em, texto: (horaDeBrasilia(p.em) ? horaDeBrasilia(p.em) + ' · ' : '') + t });
  return atendimentos.flatMap(a => a.passos.flatMap((p, i) => {
    const antes = a.passos[i - 1];
    if (p.tipo === 'encerrado' && a.resultado === 'nao-concluido' && i === a.passos.length - 1) {
      const porQue = porQueParaAEquipe(a);
      return [comHora(p, '✕ ' + autor(p.por) + ' encerrou o atendimento nº ' + a.protocolo + ' sem concluir' + (porQue ? ': ' + porQue : ''))];
    }
    if (p.tipo === 'cobrado') {
      return [comHora(p, '⏰ Ninguém do ' + NOME_DO_SETOR[p.setor] + ' aceitou o nº ' + a.protocolo + ' em 30 min: ' + (nomes(p.para) ? 'avisamos ' + nomes(p.para) : 'avisamos os admins'))];
    }
    if (p.tipo === 'chamado') return [comHora(p, '🔔 O cliente está esperando: a Sona chamou ' + (nomes(p.para) || 'a equipe') + ' de novo')];
    if ((p.tipo !== 'encaminhado' && p.tipo !== 'devolvido') || !antes) return [];
    const para = p.fila && p.para?.length !== 1 ? NOME_DO_SETOR[p.setor] + ' (fila do setor)' : lado(p.setor, p.para);
    const caminho = autor(p.por) + (p.tipo === 'devolvido' ? ' devolveu' : ' passou') + ' o atendimento nº ' + a.protocolo + ': ' + lado(antes.setor, antes.para) + ' → ' + para;
    return [comHora(p, (p.tipo === 'devolvido' ? '↩ ' : '↪ ') + caminho + (p.nota ? (p.tipo === 'devolvido' ? ' · Motivo: ' : ' · Nota: ') + p.nota : ''))];
  })).sort((x, y) => (x.em < y.em ? -1 : x.em > y.em ? 1 : 0));
}

/** um protocolo da conversa no painel "Protocolos e notas" */
export interface ProtocoloNoHistorico {
  protocolo: string;
  setor: SetorQueResponde;
  /** "Contábil · Felipe" */
  nome: string;
  aberto: boolean;
  abertoEm: string;
  /** o primeiro Aceitar ('' = ninguém aceitou) */
  aceitoEm: string;
  encerradoEm: string;
  /** 'concluido', 'nao-concluido' ou 'sem-resposta'; '' = aberto */
  fim: '' | 'concluido' | 'nao-concluido' | 'sem-resposta' | 'troca' | 'cliente';
  /** o motivo do sem concluir, como a equipe lê ('' nos outros) */
  porQue: string;
  /** "Em aberto", "Concluído", "Sem concluir: Faltou documento…", "Encerrado sem resposta do cliente" */
  situacao: string;
  pedido: string[];
  /** as palavras do cliente que abriram o atendimento ('' = não guardadas) */
  disse: string;
  /** as notas de passagem e os motivos de devolução, do mais velho ao mais novo */
  notas: { em: string; por: string; texto: string; devolvido: boolean }[];
  /** a pesquisa de satisfação (0 = sem nota) */
  avaliacao: number;
  comentario: string;
}

/**
 * Os protocolos da conversa num lugar só (21/12/2026, o dono: "não tem onde ficar salvo as notas nem os protocolos de fácil
 * acesso"): o aberto primeiro, depois os encerrados do mais novo ao mais velho, cada um com o pedido, as notas de passagem (que
 * ficam nos passos depois do Aceitar ou do Ciente) e a nota do cliente. Só com o que já vem na conversa: nada a mais no banco.
 */
export function historicoDosProtocolos(atendimentos: readonly AtendimentoComProtocolo[], nomeDe: (uid: string) => string): ProtocoloNoHistorico[] {
  const vistos = new Set<string>();
  const autor = (por: string) => (por === 'robô' || !por ? 'Sona' : nomeCurto(por) || por);
  return [...atendimentos]
    .sort((x, y) => (x.status === 'aberto' ? -1 : 0) - (y.status === 'aberto' ? -1 : 0) || (x.abertoEm < y.abertoEm ? 1 : x.abertoEm > y.abertoEm ? -1 : 0))
    .filter(a => !!a.protocolo && !vistos.has(a.protocolo) && !!vistos.add(a.protocolo))
    .map(a => {
      const porQue = porQueParaAEquipe(a);
      const situacao = a.status === 'aberto' ? 'Em aberto' : a.resultado === 'nao-concluido' ? 'Sem concluir' + (porQue ? ': ' + porQue : '') : a.motivo === 'sem-resposta' ? 'Encerrado sem resposta do cliente' : a.motivo === 'troca' ? 'O cliente preferiu outra pessoa' : a.motivo === 'cliente' ? 'Encerrado pelo cliente' : 'Concluído';
      const notas = a.passos.filter(p => !!p.nota && (p.tipo === 'encaminhado' || p.tipo === 'devolvido')).map(p => ({ em: p.em, por: autor(p.por), texto: p.nota || '', devolvido: p.tipo === 'devolvido' }));
      // a nota ainda presa no alto que não chegou aos passos (os primeiros, antes do passo levar a nota)
      if (a.passagem && !notas.some(n => n.texto === a.passagem?.nota)) notas.push({ em: a.passagem.em, por: autor(a.passagem.por), texto: a.passagem.nota, devolvido: !!a.passagem.devolvido });
      return {
        protocolo: a.protocolo, setor: a.setor, nome: nomeDoAtendimento(a, nomeDe), aberto: a.status === 'aberto', abertoEm: a.abertoEm,
        aceitoEm: a.passos.find(p => p.tipo === 'aceito')?.em || a.aceitoPor?.em || '', encerradoEm: a.encerradoEm || '',
        fim: a.status === 'aberto' ? '' : a.resultado === 'nao-concluido' ? 'nao-concluido' : a.motivo === 'sem-resposta' ? 'sem-resposta' : a.motivo === 'troca' ? 'troca' : a.motivo === 'cliente' ? 'cliente' : 'concluido', porQue,
        situacao, pedido: a.pedido || [], disse: a.disse || '', notas: notas.sort((x, y) => (x.em < y.em ? -1 : x.em > y.em ? 1 : 0)), avaliacao: a.nota || 0, comentario: a.comentario || '',
      };
    });
}

/** o resumo de um grupo de protocolos (o todo ou um setor) */
export interface NumerosDosAtendimentos {
  total: number;
  abertos: number;
  /** abertos que ninguém aceitou ainda */
  semAceite: number;
  concluidos: number;
  semConcluir: number;
  semResposta: number;
  /** quantos o cliente avaliou e a média (0 = nenhuma) */
  avaliados: number;
  media: number;
  /** a mediana do tempo até o primeiro Aceitar e até encerrar, em minutos (0 = sem dado) */
  minutosAteAceitar: number;
  minutosAteEncerrar: number;
  /** quantos passaram por nota de passagem (transferidos ou devolvidos) */
  passados: number;
}

const mediana = (v: number[]) => { if (!v.length) return 0; const o = [...v].sort((a, b) => a - b), m = Math.floor(o.length / 2); return Math.round(o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2); };
const minutos = (de: string, ate: string) => { const t = (Date.parse(ate) - Date.parse(de)) / 60000; return Number.isFinite(t) && t >= 0 ? t : null; };

/** Os números de um grupo de protocolos: quantos, como terminaram, a nota dos clientes e os tempos (a mediana). */
export function numerosDosAtendimentos(lista: readonly ProtocoloNoHistorico[]): NumerosDosAtendimentos {
  const notas = lista.filter(p => p.avaliacao > 0).map(p => p.avaliacao);
  const so = (v: (number | null)[]) => v.filter((x): x is number => x !== null);
  return {
    total: lista.length,
    abertos: lista.filter(p => p.aberto).length,
    semAceite: lista.filter(p => p.aberto && !p.aceitoEm).length,
    concluidos: lista.filter(p => p.fim === 'concluido').length,
    semConcluir: lista.filter(p => p.fim === 'nao-concluido').length,
    semResposta: lista.filter(p => p.fim === 'sem-resposta').length,
    avaliados: notas.length,
    media: notas.length ? Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 10) / 10 : 0,
    minutosAteAceitar: mediana(so(lista.filter(p => p.aceitoEm).map(p => minutos(p.abertoEm, p.aceitoEm)))),
    minutosAteEncerrar: mediana(so(lista.filter(p => p.encerradoEm && p.fim !== 'sem-resposta' && p.fim !== 'troca' && p.fim !== 'cliente').map(p => minutos(p.abertoEm, p.encerradoEm)))),
    passados: lista.filter(p => p.notas.length > 0).length,
  };
}

/**
 * Como os atendimentos estão indo (21/12/2026, o dono: "queria ter um feedback geral de como tá indo"): os números do todo e de
 * cada setor, os motivos do sem concluir (o mais comum primeiro) e os comentários dos clientes (o mais novo primeiro). Só os
 * protocolos abertos desde `desde` (ISO).
 */
export function resumoDosAtendimentos(lista: readonly ProtocoloNoHistorico[], desde: string): {
  geral: NumerosDosAtendimentos;
  porSetor: (NumerosDosAtendimentos & { setor: SetorQueResponde })[];
  motivos: { motivo: string; vezes: number }[];
  comentarios: ProtocoloNoHistorico[];
} {
  const doPeriodo = lista.filter(p => p.abertoEm >= desde);
  const setores = [...new Set(doPeriodo.map(p => p.setor))];
  const motivos = new Map<string, number>();
  for (const p of doPeriodo) if (p.fim === 'nao-concluido') { const m = p.porQue.split(' · ')[0] || 'Sem motivo'; motivos.set(m, (motivos.get(m) || 0) + 1); }
  return {
    geral: numerosDosAtendimentos(doPeriodo),
    porSetor: setores.map(setor => ({ setor, ...numerosDosAtendimentos(doPeriodo.filter(p => p.setor === setor)) })).sort((a, b) => b.total - a.total || a.setor.localeCompare(b.setor)),
    motivos: [...motivos].map(([motivo, vezes]) => ({ motivo, vezes })).sort((a, b) => b.vezes - a.vezes),
    comentarios: doPeriodo.filter(p => p.avaliacao > 0 || p.comentario).sort((a, b) => (b.encerradoEm || b.abertoEm).localeCompare(a.encerradoEm || a.abertoEm)),
  };
}

/**
 * O aceite (23/12/2026, o Vitor: "Vitor entrou no chat, foi um prazer conversar com você, até a próxima, e uma carinha triste"): a Sona
 * apresenta quem chegou e se despede. `conversou` = falso: ela não tinha falado com o cliente (a equipe começou), então só apresenta.
 */
export const FRASES_DO_ACEITE: readonly string[] = [
  '{nome} entrou no chat, foi um prazer conversar com você, até a próxima. 😢',
  '{nome} chegou para te atender, adorei conversar com você, até mais. 😢',
  'Prontinho, {nome} está aqui com você, já vou indo, foi um prazer. 😢',
  '{nome} já está no chat, vou sentir saudade, até a próxima. 😢',
  'Agora você fica com {nome}, gostei muito de falar com você, até logo. 😢',
  '{nome} entrou na conversa, eu me despeço por aqui, foi muito bom falar com você. 😢',
  'Deixo você com {nome}, foi uma alegria te atender, até a próxima. 😢',
  '{nome} chegou, minha parte termina aqui, obrigada pela conversa e até breve. 😢',
];
export const FRASES_DE_QUEM_CHEGOU: readonly string[] = ['{nome} entrou no chat para falar com você.', '{nome} chegou para te atender.', '{nome} já está no chat com você.'];
export const textoDoAceito = (nome: string, voz: Voz = vozDaSona(), conversou = true): string =>
  dizer(voz, conversou ? FRASES_DO_ACEITE : FRASES_DE_QUEM_CHEGOU, { nome: '*' + (nomeCurto(nome) || 'A equipe') + '*' });

// O encerramento de quem conversou com a Sona (o número sem empresa no cadastro; 23/12/2026, as personas: saía "Obrigado", "Olá!" e
// "mande *menu*", fora do jeito dela). Só o concluído e o sem resposta; o sem concluir leva o porquê escolhido pela equipe.
export const FRASES_DO_ENCERRADO_DA_SONA: readonly string[] = [
  'O atendimento *{protocolo}* foi encerrado, obrigada por falar com a gente 😊',
  'Encerramos o atendimento *{protocolo}*, obrigada pelo contato 😊',
  'Atendimento *{protocolo}* encerrado, foi um prazer te atender 😊',
];
export const FRASES_SEM_RESPOSTA_DA_SONA: readonly string[] = [
  'Encerrei o atendimento *{protocolo}* porque ficou 3 dias úteis sem resposta, se ainda precisar é só me chamar aqui 😊',
  'O atendimento *{protocolo}* ficou 3 dias úteis sem resposta e foi encerrado, quando precisar é só me chamar 😊',
];
export const textoDoEncerradoDaSona = (protocolo: string, motivo: MotivoDoEncerramento, voz: Voz = vozDaSona()): string =>
  dizer(voz, motivo === 'sem-resposta' ? FRASES_SEM_RESPOSTA_DA_SONA : motivo === 'cliente' ? FRASES_DO_ENCERRADO_PELO_CLIENTE : FRASES_DO_ENCERRADO_DA_SONA, { protocolo });
/** a nota e o comentário, no jeito dela */
export const obrigadaPelaNota = (nota: number, comentou = false): string =>
  nota >= 4 ? 'Muito obrigada pela nota ' + nota + ' 😊' : comentou ? 'Obrigada pela nota ' + nota + ', já passei o seu comentário para a equipe' : 'Obrigada pela nota ' + nota + ', se quiser me conta o que aconteceu, que eu passo para a equipe';
export const OBRIGADA_PELO_COMENTARIO = 'Obrigada por me contar, já passei para a equipe';
/** por quanto tempo a mensagem depois da nota baixa tocada na enquete vale como o comentário dela */
export const COMENTARIO_VALE_MS = 10 * 60000;

/** "a explicação" → "a explicação." (com o ponto final, se faltar) */
const comPonto = (t: string) => (/[.!?…)]$/.test(t) ? t : t + '.');

/**
 * O encerramento (a pesquisa de satisfação vai logo depois, quando ligada; sem concluir, não vai). Sem concluir com o motivo
 * escolhido (21/12/2026): o porquê em negrito e a explicação; "Outro": a explicação é o porquê. Sem motivo (os de antes), a frase geral.
 */
export function textoDoEncerrado(protocolo: string, motivo: MotivoDoEncerramento, resultado: ResultadoDoEncerramento = 'concluido', semConcluir?: { porQue?: PorQueSemConcluir; explicacao?: string }): string {
  const m = MOTIVOS_SEM_CONCLUIR.find(x => x.valor === semConcluir?.porQue);
  const explicacao = texto(semConcluir?.explicacao).slice(0, MAX_EXPLICACAO_AO_CLIENTE);
  if (resultado === 'nao-concluido' && motivo === 'equipe' && m && (m.cliente || explicacao)) {
    const inicio = 'Encerramos o atendimento *nº ' + protocolo + '* sem concluir';
    const porQue = m.cliente ? inicio + ': *' + m.cliente + '*.' + (explicacao ? ' ' + comPonto(explicacao) : '') : inicio + '. ' + comPonto(explicacao);
    return porQue + ' ' + m.fim;
  }
  if (resultado === 'nao-concluido' && motivo === 'equipe') {
    return 'Encerramos o atendimento *nº ' + protocolo + '* sem conseguir concluir o que você pediu por aqui. Se precisar, é só mandar *menu* para abrir um novo, ou falar com o escritório.';
  }
  if (motivo === 'cliente') return 'Pronto, o atendimento *nº ' + protocolo + '* foi encerrado. Quando precisar, é só mandar *menu*. 🙂';
  return motivo === 'sem-resposta'
    ? 'Encerramos o atendimento *nº ' + protocolo + '* porque ficou 3 dias úteis sem resposta. Se ainda precisar, é só mandar *menu* que abrimos outro. 🙂'
    : 'O atendimento *nº ' + protocolo + '* foi encerrado. Obrigada pelo contato! Se precisar de mais alguma coisa, é só mandar *menu*. 🙂';
}
