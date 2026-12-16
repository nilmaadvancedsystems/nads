// A gaveta ☰ (16/12/2026: "procura um jeito de ajustar essa side bar"): os grupos (Rotinas, Comunicação, Escritório) recolhem e os
// aplicativos podem ser fixados no alto (Favoritos), na ordem que a pessoa escolher. Só a lógica, sem tela: o que está
// recolhido e o que está fixado vai para as preferências (guardadas neste navegador); casca.tsx desenha.

export interface AppDaGaveta { id: string; grupo?: string; ativo?: boolean }
export interface PrefsDaGaveta {
  /** os nomes dos grupos recolhidos (inclui 'Favoritos') */
  recolhidos: string[];
  /** os ids dos aplicativos fixados, na ordem do alto para baixo */
  favoritos: string[];
}
export const FAVORITOS = 'Favoritos';
export const CHAVE_DA_GAVETA = 'nads-gaveta-menu';
export const PREFS_VAZIAS: PrefsDaGaveta = { recolhidos: [], favoritos: [] };

// A opção (Minha página › Preferências, 16/12/2026: "deixa como opção nas config"): desligada por padrão, a gaveta é a de
// sempre; ligada, os grupos recolhem e os aplicativos fixam em Favoritos. Por navegador, como as outras preferências. O que a
// pessoa já fixou e recolheu fica guardado mesmo com a opção desligada.
const CHAVE_DA_OPCAO = 'nads-gaveta-recursos';
const EVENTO_DA_OPCAO = 'nads-gaveta-opcao';
export function gavetaComRecursos(): boolean {
  try { return localStorage.getItem(CHAVE_DA_OPCAO) === '1'; } catch { return false; }
}
/** Liga ou desliga, já na tela aberta (a casca e a janela de preferências ouvem o evento). */
export function definirGavetaComRecursos(ligada: boolean): void {
  try { localStorage.setItem(CHAVE_DA_OPCAO, ligada ? '1' : '0'); } catch { /* sem armazenamento: vale só agora */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_DA_OPCAO));
}
export function assinarGavetaComRecursos(f: () => void): () => void {
  window.addEventListener(EVENTO_DA_OPCAO, f);
  window.addEventListener('storage', f);
  return () => { window.removeEventListener(EVENTO_DA_OPCAO, f); window.removeEventListener('storage', f); };
}

const textos = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 80))].slice(0, 80) : []);

/** O que está guardado, conferido (o que não for lista de textos vira vazio): nunca derruba a gaveta. */
export function prefsDaGaveta(bruto: string | null | undefined): PrefsDaGaveta {
  try {
    const j = JSON.parse(bruto || '{}') as Record<string, unknown>;
    return { recolhidos: textos(j.recolhidos), favoritos: textos(j.favoritos) };
  } catch { return { recolhidos: [], favoritos: [] }; }
}

export interface GrupoDaGaveta<T extends AppDaGaveta> { nome: string; apps: T[]; recolhido: boolean }

/**
 * A gaveta como a pessoa vê: os Favoritos em cima (na ordem dela; o que ela não pode mais ver, ou não existe, some) e, em
 * seguida, os grupos na ordem de sempre, sem os fixados. Um grupo recolhido mostra só o aplicativo aberto (a pessoa não
 * perde onde está). Os grupos são os trechos seguidos com o mesmo nome em `grupo`; sem nome, o trecho não recolhe.
 */
export function montarGaveta<T extends AppDaGaveta>(apps: readonly T[], prefs: PrefsDaGaveta): { favoritos: GrupoDaGaveta<T> | null; grupos: GrupoDaGaveta<T>[] } {
  const porId = new Map(apps.map(a => [a.id, a]));
  const fixados = prefs.favoritos.map(id => porId.get(id)).filter((a): a is T => !!a);
  const ids = new Set(fixados.map(a => a.id));
  const recolhe = (nome: string) => !!nome && prefs.recolhidos.includes(nome);
  const grupos: GrupoDaGaveta<T>[] = [];
  for (const a of apps) {
    if (ids.has(a.id)) continue;
    const nome = a.grupo || '';
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.nome === nome) ultimo.apps.push(a);
    else grupos.push({ nome, apps: [a], recolhido: recolhe(nome) });
  }
  const aparece = (g: GrupoDaGaveta<T>): GrupoDaGaveta<T> => ({ ...g, apps: g.recolhido ? g.apps.filter(a => a.ativo) : g.apps });
  return {
    favoritos: fixados.length ? aparece({ nome: FAVORITOS, apps: fixados, recolhido: recolhe(FAVORITOS) }) : null,
    grupos: grupos.map(aparece),
  };
}

/** Fixa o aplicativo no fim dos favoritos, ou tira dele. */
export function alternarFavorito(prefs: PrefsDaGaveta, id: string): PrefsDaGaveta {
  const ja = prefs.favoritos.includes(id);
  return { ...prefs, favoritos: ja ? prefs.favoritos.filter(x => x !== id) : [...prefs.favoritos, id] };
}

/** Sobe (-1) ou desce (+1) um favorito; no limite, não muda. */
export function moverFavorito(prefs: PrefsDaGaveta, id: string, passo: -1 | 1): PrefsDaGaveta {
  const i = prefs.favoritos.indexOf(id);
  const j = i + passo;
  if (i < 0 || j < 0 || j >= prefs.favoritos.length) return prefs;
  const lista = [...prefs.favoritos];
  [lista[i], lista[j]] = [lista[j], lista[i]];
  return { ...prefs, favoritos: lista };
}

/** Recolhe o grupo, ou abre de novo. */
export function alternarGrupo(prefs: PrefsDaGaveta, nome: string): PrefsDaGaveta {
  if (!nome) return prefs;
  return { ...prefs, recolhidos: prefs.recolhidos.includes(nome) ? prefs.recolhidos.filter(x => x !== nome) : [...prefs.recolhidos, nome] };
}
