// A regra das abas do nads (Vitor, 08/12/2026: "estando em uma tela, quando clica em outro app ou outra coisa no menu lateral
// ele ter abas"), sem React: que aba mostra cada endereço.
//   - o menu ☰ abre o app numa aba nova, ou volta à aba que já está nele;
//   - o clique dentro da tela (uma empresa da lista, um link) continua na mesma aba, como numa guia do navegador;
//   - cada tela fica numa aba só: ir para uma que já está aberta leva à aba dela;
//   - sair da empresa para uma tela que já tem aba fecha a aba da empresa;
//   - voltar e avançar do navegador passam pelas abas.
// A aba escondida fica montada (TelasAbertas.tsx) até MAX_MONTADAS; a mais antiga continua na faixa e, no clique, abre de
// novo pelo endereço. Depois de recarregar a página também.
import { BASE } from './navegacao';

export interface Aba {
  id: number;
  /** a tela em que ela está (telaDoEndereco) */
  tela: string;
  url: string;
  /** o nome que a tela deu ("49 · Importação") e o da dica; sem eles, o do aplicativo */
  nome?: string;
  dica?: string;
  /** a ordem de uso: a maior é a última usada */
  usada: number;
  montada?: boolean;
}
export interface EstadoDasAbas {
  abas: Aba[];
  ativa: number;
  /** o próximo id */
  proxima: number;
  /** a entrada do histórico em que está */
  local: string;
  /** de que aba é cada entrada do histórico (o voltar do navegador) */
  donos: [entrada: string, aba: number][];
}
export interface Navegacao { local: string; url: string; acao: 'PUSH' | 'REPLACE' | 'POP'; /** pelo menu ☰ ou pela faixa das abas */ pelasAbas: boolean }

export const MAX_ABAS = 12;
export const MAX_MONTADAS = 6;
const MAX_DONOS = 200;
/** nunca ficam montadas escondidas: a senha mostrada não espera a pessoa voltar, e o Contatudo só não grava no endereço dele */
const NAO_GUARDA = new Set(['senhas', 'contatudo']);

export const SEM_ABAS: EstadoDasAbas = { abas: [], ativa: 0, proxima: 1, local: '', donos: [] };

/** A tela do endereço: o aplicativo, ou a empresa (a página dela e a Tarefa, por setor). '' = /tarefas, que só redireciona. */
export function telaDoEndereco(url: string): string {
  const [caminho, busca = ''] = url.split('#')[0].split('?');
  const [app = '', pagina = '', empresa = ''] = caminho.slice(BASE.length).split('/').filter(Boolean);
  const dep = new URLSearchParams(busca).get('dep') || '';
  if (app === 'executar') return 'executar/' + pagina + '/' + dep;
  if (app === 'minhas-empresas' && pagina === 'empresa') return 'empresa/' + empresa + '/' + dep;
  return app;
}
export const ehDeEmpresa = (tela: string) => tela.startsWith('executar/') || tela.startsWith('empresa/');

/** O endereço mudou: a aba que mostra ele e as que ficam. */
export function navegou(e: EstadoDasAbas, n: Navegacao): EstadoDasAbas {
  const tela = telaDoEndereco(n.url);
  const atual = e.abas.find(a => a.id === e.ativa);
  // 'default' é a entrada de quem digitou o endereço: não é de aba nenhuma
  const dono = n.acao === 'POP' && n.local !== 'default' ? e.donos.find(d => d[0] === n.local)?.[1] : undefined;
  const alvo = (atual?.tela === tela ? atual : e.abas.find(a => a.tela === tela))
    ?? (n.acao === 'POP' ? e.abas.find(a => a.id === dono) : n.pelasAbas ? undefined : atual);
  const id = alvo?.id ?? e.proxima;
  const usada = Math.max(0, ...e.abas.map(a => a.usada)) + 1;
  const nova: Aba = { ...(alvo?.tela === tela ? alvo : {}), id, tela, url: n.url, usada, montada: true };
  // a de onde a pessoa saiu de vez: o redirecionamento, ou a empresa que ela fechou
  const saiu = atual && atual.id !== id && (n.acao === 'REPLACE' || !atual.tela || (n.acao === 'PUSH' && !n.pelasAbas && ehDeEmpresa(atual.tela) && !ehDeEmpresa(tela)));
  const abas = (alvo ? e.abas.map(a => (a.id === id ? nova : a)) : [...e.abas, nova]).filter(a => !(saiu && a.id === atual.id));
  return {
    abas: comLimites(abas, id), ativa: id, proxima: Math.max(e.proxima, id + 1), local: n.local,
    donos: [...e.donos.filter(d => d[0] !== n.local), [n.local, id] as [string, number]].slice(-MAX_DONOS),
  };
}

function comLimites(abas: Aba[], ativa: number): Aba[] {
  const recentes = [...abas].sort((a, b) => b.usada - a.usada);
  const ficam = new Set(recentes.slice(0, MAX_ABAS).map(a => a.id));
  const montadas = new Set(recentes.filter(a => a.montada && (a.id === ativa || !NAO_GUARDA.has(a.tela))).slice(0, MAX_MONTADAS).map(a => a.id));
  return abas.filter(a => ficam.has(a.id)).map(a => (!!a.montada === montadas.has(a.id) ? a : { ...a, montada: montadas.has(a.id) }));
}

/** O × de uma aba escondida (a da tela fecha navegando para a vizinha, com replace). */
export const semAAba = (e: EstadoDasAbas, id: number): EstadoDasAbas => (id === e.ativa ? e : { ...e, abas: e.abas.filter(a => a.id !== id) });

/** Para onde vai quem fecha a aba da tela: a da direita; sem ela, a da esquerda. */
export function vizinha(abas: readonly Aba[], id: number): Aba | undefined {
  const i = abas.findIndex(a => a.id === id);
  return abas[i + 1] ?? abas[i - 1];
}

export const comNome = (e: EstadoDasAbas, id: number, nome: string, dica: string): EstadoDasAbas =>
  (e.abas.some(a => a.id === id && (a.nome !== nome || a.dica !== dica)) ? { ...e, abas: e.abas.map(a => (a.id === id ? { ...a, nome, dica } : a)) } : e);

const CHAVE = 'nads-abas-abertas';
/** As abas desta guia do navegador, para depois de recarregar (só as da mesma pessoa). */
export function lerAbas(quem: string): EstadoDasAbas {
  try {
    const g = JSON.parse(sessionStorage.getItem(CHAVE) || 'null') as { quem: string; estado: EstadoDasAbas } | null;
    if (!g || g.quem !== quem || !Array.isArray(g.estado?.abas) || !Array.isArray(g.estado.donos)) return SEM_ABAS;
    return { ...g.estado, abas: g.estado.abas.map(a => ({ ...a, montada: false })) };
  } catch { return SEM_ABAS; }
}
export function guardarAbas(quem: string, estado: EstadoDasAbas): void {
  try { sessionStorage.setItem(CHAVE, JSON.stringify({ quem, estado })); } catch { /* sem espaço: valem até recarregar */ }
}
