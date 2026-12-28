// O cliente do WhatsApp que espera uma pessoa responder (08/12/2026: "coloca a opcao de reponder pelo proprio nads, o
// responsavel pela empresa vai responder" e "esse chatzinho"): a conversa guarda em esperaDe quem deve responder; o balão do
// canto mostra só a essas pessoas, e a resposta sai pelo chip do robô. Quem responde é quem cuida do assunto: o documento do
// DP, o DP; a guia, o Fiscal da empresa; o resto, o Contábil da empresa. Depois que a pessoa respondeu, a conversa fica com
// ela por FICA_COM_A_PESSOA_MS (o robô não se mete; o cliente sai mandando "menu"). Só a lógica: robo/whatsapp.js grava.
import { nivelDeDiretor } from '../usuarios/regras/papeis';

export type SetorQueResponde = 'dp' | 'fiscal' | 'contabil';

/** O setor pela última coisa que o robô mandou ao cliente (a origem do pedido da fila). */
export function setorQueResponde(origem: unknown): SetorQueResponde {
  if (origem === 'envio-dp' || origem === 'lote-dp') return 'dp';
  return origem === 'lote-fiscal' || origem === 'avisoGuias' ? 'fiscal' : 'contabil';
}

export interface PessoaDaEquipe { uid: string; nome?: unknown; departamento?: unknown; roles?: unknown; nivel?: unknown; ativo?: unknown; sexo?: unknown }

const chave = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
const SETORES: readonly SetorQueResponde[] = ['dp', 'fiscal', 'contabil'];
const doSetor = (p: PessoaDaEquipe, s: SetorQueResponde) => p.departamento === s || (Array.isArray(p.roles) && p.roles.includes(s));

/** Quem responde: o responsável da empresa no setor; sem ele, no DP o departamento inteiro, e nos outros um Diretor. */
export function quemResponde(equipe: readonly PessoaDaEquipe[], setor: SetorQueResponde, responsavel: unknown): string[] {
  const ativos = equipe.filter(p => p.ativo !== false && p.nome);
  const r = chave(responsavel) ? ativos.find(p => chave(p.nome) === chave(responsavel) && doSetor(p, setor)) : undefined;
  if (r) return [r.uid];
  const dp = setor === 'dp' ? ativos.filter(p => p.departamento === 'dp') : [];
  if (dp.length) return dp.map(p => p.uid);
  const diretor = ativos.find(p => p.nivel === 'diretor' || p.nivel === 'dono');
  return diretor ? [diretor.uid] : [];
}

/**
 * Quem cuida de número sem empresa no cadastro. Era o Contábil inteiro (08/12/2026); desde 22/12/2026 é a equipe toda (o dono:
 * "quando chegar um cliente novo aparecer pra todo mundo, aí depois alguém encaminha"): os três setores e os Diretores. Quem
 * pegar responde ou usa o Redirecionar (sem protocolo), e a conversa sai da tela dos outros.
 */
export const quemCuidaDosSemCadastro = (equipe: readonly PessoaDaEquipe[]): string[] => equipe
  .filter(p => p.ativo !== false && !!p.nome && (SETORES.some(s => doSetor(p, s)) || p.nivel === 'diretor' || p.nivel === 'dono')).map(p => p.uid);

/** quanto tempo a conversa fica com a pessoa depois da última resposta dela */
export const FICA_COM_A_PESSOA_MS = 4 * 3600000;

/** O cliente pediu o menu: a conversa volta para o robô. */
export const pediuOMenu = (recebido: string): boolean => chave(recebido) === 'menu' || VOLTAR_AO_MENU.test(recebido.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
/** "eu marquei errado volta pro menu inicial", "menu inicial", "voltar ao início" (28/12/2026, a conversa do dono) */
const VOLTAR_AO_MENU = /^(?:[a-z0-9]+ ){0,6}?(?:volt\w*|ir) (?:tudo )?(?:pro|pra|para|ao|no|a)(?: o)? (?:menu|inicio|comeco)(?: (?:inicial|principal|por favor|sona+))*$|^menu(?: (?:inicial|principal|por favor|sona+))+$/;

/** quem respondeu pelo celular, fora do nads: o robô fica quieto do mesmo jeito, mas a conversa não é de ninguém do nads */
export const PELO_CELULAR = 'celular';

/** O uid de quem está conversando com o cliente agora ('' = ninguém, ou o cliente pediu o menu). */
export function falandoComAPessoa(guardada: { pessoa?: { uid: string; em: number } } | null | undefined, recebido: string, agora: number): string {
  const p = guardada?.pessoa;
  return p && p.uid && agora - p.em < FICA_COM_A_PESSOA_MS && !pediuOMenu(recebido) ? p.uid : '';
}

/** A mensagem escrita pela pessoa sai com o nome dela (08/12/2026: "coloca o nome da pessoa"), não com o do autoatendimento. */
// Com o atendimento aberto, o setor vem junto (10/12/2026: "fique sempre com o nome la 'contabil Felipe'"): "Felipe · Contábil".
// 21/12/2026 ("o nome não tá ficando tão legal, acho que é por conta do contraste no nome da contabilidade, deveria ter o setor
// aqui também"): o nome e o setor em negrito e, embaixo, o escritório em itálico, mais leve. O setor vem do atendimento aberto
// ou, sem ele, do setor de quem escreveu.
export const ESCRITORIO_NA_ASSINATURA = 'Nilma Contabilidade';
export function comNomeDaPessoa(t: string, por: string, setor = ''): string {
  const nome = por.trim().split(/[\s.]+/)[0].replace(/[*_~]/g, '') || 'Equipe';
  return '*' + nome + (setor ? ' · ' + setor : '') + '*\n_' + ESCRITORIO_NA_ASSINATURA + '_\n\n' + t.trim();
}

// ---------- passar para a IA (08/12/2026: "coisas que o robo poderia responder, ter a opcao de encaminhar pra IA") ----------

export const TIPO_DA_IA = 'whatsapp-ia';

interface FalaGuardada { de: string; texto: string }
/** O que a IA responde: as últimas mensagens seguidas do cliente (mesmo que a equipe já tenha falado depois), e o que veio antes. */
export function paraAIa(mensagens: readonly FalaGuardada[]): { pergunta: string; antes: { de: 'cliente' | 'robo'; texto: string }[] } {
  let fim = mensagens.length;
  while (fim > 0 && mensagens[fim - 1].de !== 'cliente') fim--;
  let inicio = fim;
  while (inicio > 0 && mensagens[inicio - 1].de === 'cliente') inicio--;
  return {
    pergunta: mensagens.slice(inicio, fim).map(m => m.texto.replace(/^\(áudio, transcrito\) /, '').trim()).filter(Boolean).join('\n'),
    antes: mensagens.slice(0, inicio).map(m => ({ de: m.de === 'cliente' ? 'cliente' as const : 'robo' as const, texto: m.texto })),
  };
}

/** A linha que libera a orientação geral, só quando alguém da equipe passou a pergunta (vai antes da mensagem do cliente). */
// 21/12/2026: sem a "orientação geral" (a IA inventou a carta de balanço): só com o SABER DO ESCRITÓRIO, como na REGRA DO ESCRITÓRIO
export const A_EQUIPE_PEDIU = 'A EQUIPE LEU ESTA PERGUNTA E PEDIU QUE VOCÊ RESPONDA: responda a dúvida com o SABER DO ESCRITÓRIO e as informações da empresa, em poucas frases curtas, sem listas (o JEITO DE ESCREVER vale aqui também); a REGRA DO ESCRITÓRIO continua valendo (sem o saber sobre o assunto, diga que vai confirmar e ponha o assunto em "equipe"). Não invente valores, alíquotas, datas nem prazos. Respondida a dúvida, deixe "equipe": [] e "chamado": null.';


/** Quem a conversa espera depois de mais uma mensagem: a resposta da equipe tira a espera. */
export const esperaDepoisDe = (de: string, atual: unknown): string[] => (de === 'equipe' || !Array.isArray(atual) ? [] : atual.map(String));

/**
 * Quem vê e responde os clientes de todos (08/12/2026: "quero que libere para gustavo.s como admin ver e poder responde
 * tudo"): recebe o aviso no balão de qualquer conversa que espera alguém. Mais alguém: é só pôr o nome do login aqui.
 */
export const QUEM_RESPONDE_TODOS: readonly string[] = ['Gustavo.S'];
export const respondeTodos = (nome: string | null | undefined): boolean => !!chave(nome) && QUEM_RESPONDE_TODOS.some(n => chave(n) === chave(nome));

/**
 * Quem usa o WhatsApp dos clientes (o módulo, a aba do balão e os avisos) fora do modo desenvolvedor, antes de ele ser aprovado
 * para todos (10/12/2026: "libera o whatsapp pro modo normal mais so pra Gustavo.S"). Mais alguém: é só pôr o nome do login aqui.
 */
export const QUEM_USA_O_WHATSAPP: readonly string[] = ['Gustavo.S'];
/** E quem é Diretor (o nível da conta: o Diretor e o Dono; o admin sem esse nível, não), desde 18/12/2026 ("libera o whatsapp pra quem e diretor"). */
export const usaOWhatsapp = (nome: string | null | undefined, nivel?: string | null): boolean =>
  nivelDeDiretor(nivel) || (!!chave(nome) && QUEM_USA_O_WHATSAPP.some(n => chave(n) === chave(nome)));

/**
 * Os setores que também atendem pela Sona, mesmo sem ser Diretor (28/12/2026, o dono: "deveria jogar pro fiscal inteiro por não ter
 * empresa registrada"): recebem os pedidos do setor e abrem só as conversas em que estão. As outras continuam com o Diretor e o Dono.
 */
export const SETORES_NA_SONA: readonly SetorQueResponde[] = ['fiscal'];
/** Quem abre o Nadszap: usaOWhatsapp, ou a pessoa de um desses setores (o departamento da conta). */
export const abreASona = (p: { nome?: unknown; nivel?: unknown; departamento?: unknown } | null | undefined): boolean =>
  !!p && !!p.nome && (usaOWhatsapp(String(p.nome), typeof p.nivel === 'string' ? p.nivel : null) || SETORES_NA_SONA.some(s => s === p.departamento));

/**
 * O Nadszap está aberto para a equipe toda? Fechado em 22/12/2026 às 17h ("desativa pra quem não é diretor"). Anda junto com a
 * chave `whatsapp` do site (apps/web/src/comum/novidades.ts; o novidades.test.ts confere): ao abrir de novo, mudar as duas e
 * atualizar o robô da nuvem.
 */
export const NADSZAP_PARA_A_EQUIPE: boolean = false;

/**
 * Com o Nadszap fechado, a conversa só vai para quem consegue abri-la (22/12/2026: a Sona dizia "Felipe vai te responder", e o
 * Felipe não via mais a conversa). Fica quem já vê; se ninguém da lista vê, quem vê e é do setor (o de quem estava, sem um
 * dito); sem ninguém do setor, todos os que veem. O uid que não é da equipe (PELO_CELULAR) fica como está.
 */
export function quemVeONadszap(equipe: readonly PessoaDaEquipe[], uids: readonly string[], setor?: SetorQueResponde | null): string[] {
  const abrem = equipe.filter(p => p.ativo !== false && abreASona(p)), chefia = quemMandaNaSona(equipe), veem = abrem.filter(p => chefia.includes(p.uid));
  if (!uids.length || !abrem.length) return [...uids];
  // numa lista do setor, quem não é Diretor só fica se for daquele setor; sozinho, foi escolhido pelo nome
  // sem o setor dito, vale o da lista inteira (o Fiscal que já espera a conversa); a equipe misturada, sem assunto, fica com a chefia
  const deles = new Set(uids.map(u => equipe.find(p => p.uid === u)?.departamento)), daLista = setor || (deles.size === 1 ? [...deles][0] : undefined);
  const fica = (p: PessoaDaEquipe): boolean => chefia.includes(p.uid) || uids.length === 1 || (!!daLista && p.departamento === daLista);
  const ficam = uids.filter(u => abrem.some(p => p.uid === u && fica(p)) || !equipe.some(p => p.uid === u));
  if (ficam.length) return ficam;
  const antes = equipe.find(p => p.uid === uids[0]);
  const s = setor || SETORES.find(x => antes?.departamento === x) || SETORES.find(x => !!antes && doSetor(antes, x));
  const doDepartamento = abrem.filter(p => !!s && p.departamento === s);
  const daRole = veem.filter(p => !!s && doSetor(p, s));
  return (doDepartamento.length ? doDepartamento : daRole.length ? daRole : veem.length ? veem : abrem).map(p => p.uid);
}

/** Quem abre o Nadszap com ele fechado: o Diretor, o Dono, quem está em QUEM_USA_O_WHATSAPP e os SETORES_NA_SONA. */
export const quemAbreONadszap = (equipe: readonly PessoaDaEquipe[]): string[] => equipe.filter(p => p.ativo !== false && abreASona(p)).map(p => p.uid);
/** Só o Diretor, o Dono e quem está em QUEM_USA_O_WHATSAPP: quem recebe o que é de outro setor, quando não há ninguém dele. */
export const quemMandaNaSona = (equipe: readonly PessoaDaEquipe[]): string[] =>
  equipe.filter(p => p.ativo !== false && !!p.nome && usaOWhatsapp(String(p.nome), typeof p.nivel === 'string' ? p.nivel : null)).map(p => p.uid);

/** Quem já esteve na conversa (vê ela na aba WhatsApp do balão), com os de agora. */
export const pessoasDaConversa = (atual: unknown, agora: readonly string[] = []): string[] => [...new Set([...(Array.isArray(atual) ? atual.map(String) : []), ...agora])];

const TIPO_DO_ARQUIVO: Record<string, string> = {
  m4a: 'audio/mp4', mp3: 'audio/mpeg', mp4: 'video/mp4', pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', doc: 'application/msword', xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
/** as extensões que a conversa manda, para o campo de escolher o arquivo */
export const ARQUIVOS_DA_CONVERSA = Object.keys(TIPO_DO_ARQUIVO).map(x => '.' + x).join(',');
/** O tipo do arquivo pela extensão ('' = a conversa não manda esse). */
export const tipoDoArquivoDaConversa = (nome: string): string => TIPO_DO_ARQUIVO[/\.([a-z0-9]+)$/i.exec(nome)?.[1].toLowerCase() || ''] || '';
