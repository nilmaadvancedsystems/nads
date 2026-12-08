// O cliente do WhatsApp que espera uma pessoa responder (08/12/2026: "coloca a opcao de reponder pelo proprio nads, o
// responsavel pela empresa vai responder" e "esse chatzinho"): a conversa guarda em esperaDe quem deve responder; o balão do
// canto mostra só a essas pessoas, e a resposta sai pelo chip do robô. Quem responde é quem cuida do assunto: o documento do
// DP, o DP; a guia, o Fiscal da empresa; o resto, o Contábil da empresa. Depois que a pessoa respondeu, a conversa fica com
// ela por FICA_COM_A_PESSOA_MS (o robô não se mete; o cliente sai mandando "menu"). Só a lógica: robo/whatsapp.js grava.

export type SetorQueResponde = 'dp' | 'fiscal' | 'contabil';

/** O setor pela última coisa que o robô mandou ao cliente (a origem do pedido da fila). */
export function setorQueResponde(origem: unknown): SetorQueResponde {
  if (origem === 'envio-dp' || origem === 'lote-dp') return 'dp';
  return origem === 'lote-fiscal' || origem === 'avisoGuias' ? 'fiscal' : 'contabil';
}

export interface PessoaDaEquipe { uid: string; nome?: unknown; departamento?: unknown; roles?: unknown; nivel?: unknown; ativo?: unknown }

const chave = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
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

/** quanto tempo a conversa fica com a pessoa depois da última resposta dela */
export const FICA_COM_A_PESSOA_MS = 4 * 3600000;

/** O uid de quem está conversando com o cliente agora ('' = ninguém, ou o cliente pediu o menu). */
export function falandoComAPessoa(guardada: { pessoa?: { uid: string; em: number } } | null | undefined, recebido: string, agora: number): string {
  const p = guardada?.pessoa;
  return p && p.uid && agora - p.em < FICA_COM_A_PESSOA_MS && chave(recebido) !== 'menu' ? p.uid : '';
}

/** Quem a conversa espera depois de mais uma mensagem: a resposta da equipe tira a espera. */
export const esperaDepoisDe = (de: string, atual: unknown): string[] => (de === 'equipe' || !Array.isArray(atual) ? [] : atual.map(String));

/**
 * Quem vê e responde os clientes de todos (08/12/2026: "quero que libere para gustavo.s como admin ver e poder responde
 * tudo"): recebe o aviso no balão de qualquer conversa que espera alguém. Mais alguém: é só pôr o nome do login aqui.
 */
export const QUEM_RESPONDE_TODOS: readonly string[] = ['Gustavo.S'];
export const respondeTodos = (nome: string | null | undefined): boolean => !!chave(nome) && QUEM_RESPONDE_TODOS.some(n => chave(n) === chave(nome));

/** Quem já esteve na conversa (vê ela na aba WhatsApp do balão), com os de agora. */
export const pessoasDaConversa = (atual: unknown, agora: readonly string[] = []): string[] => [...new Set([...(Array.isArray(atual) ? atual.map(String) : []), ...agora])];

const TIPO_DO_ARQUIVO: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', doc: 'application/msword', xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
/** as extensões que a conversa manda, para o campo de escolher o arquivo */
export const ARQUIVOS_DA_CONVERSA = Object.keys(TIPO_DO_ARQUIVO).map(x => '.' + x).join(',');
/** O tipo do arquivo pela extensão ('' = a conversa não manda esse). */
export const tipoDoArquivoDaConversa = (nome: string): string => TIPO_DO_ARQUIVO[/\.([a-z]+)$/i.exec(nome)?.[1].toLowerCase() || ''] || '';
