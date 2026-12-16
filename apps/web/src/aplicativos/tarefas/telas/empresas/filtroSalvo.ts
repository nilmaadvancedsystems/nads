// O filtro que fica salvo e as empresas ocultas de Minhas empresas do Contábil (Vitor, 10/12/2026: "dá a opção de eu ocultar e
// deixar um filtro permanente nas partes de minhas empresas, seniores, diretores e dono podem fazer isso no contábil").
// Fica na conta da pessoa (usuarios/{uid}.nadsPreferencias.minhasEmpresasContabil, em JSON): vale ao sair e voltar e em outro
// aparelho. O vínculo é o uid da conta, nunca o nome.

/**
 * Os parâmetros da URL que o filtro fixo guarda: a situação, o "Mostrar apenas as minhas", a aba (Alterdata/SCI), a ordem e os
 * responsáveis do filtro de responsável (o uid de cada conta, 14/12/2026).
 */
export const PARAMETROS_DO_FILTRO = ['situacao', 'apenas', 'resp', 'sistema', 'ordem', 'dir'] as const;
export type ParametroDoFiltro = (typeof PARAMETROS_DO_FILTRO)[number];

export type FiltroSalvo = {
  /** as empresas ocultas (a chave da linha: código + nome) */
  ocultas: string[];
  /** o filtro fixo (vazio = nenhum) */
  fixo: Partial<Record<ParametroDoFiltro, string>>;
};

export const PREFERENCIA_DO_FILTRO = 'minhasEmpresasContabil';
export const FILTRO_VAZIO: FiltroSalvo = { ocultas: [], fixo: {} };

/** Quem pode ocultar e fixar: o sênior, o diretor e o dono, no Contábil. */
export const podeFiltrar = (dep: string | null | undefined, nivel: string | null | undefined): boolean =>
  dep === 'contabil' && (nivel === 'dono' || nivel === 'diretor' || nivel === 'senior');

/** Lê a preferência guardada (texto JSON); qualquer coisa estranha vira o vazio. */
export function lerFiltro(texto: string | null | undefined): FiltroSalvo {
  if (!texto) return FILTRO_VAZIO;
  try {
    const v = JSON.parse(texto) as Partial<FiltroSalvo> | null;
    const ocultas = Array.isArray(v?.ocultas) ? [...new Set(v.ocultas.filter((x): x is string => typeof x === 'string' && !!x))] : [];
    const fixo: FiltroSalvo['fixo'] = {};
    if (v?.fixo && typeof v.fixo === 'object') {
      for (const p of PARAMETROS_DO_FILTRO) {
        const x = (v.fixo as Record<string, unknown>)[p];
        if (typeof x === 'string' && x) fixo[p] = x;
      }
    }
    return { ocultas, fixo };
  } catch {
    return FILTRO_VAZIO;
  }
}

export const escreverFiltro = (f: FiltroSalvo): string => JSON.stringify(f);

/** O filtro da URL agora (só os parâmetros que o filtro fixo guarda). */
export function filtroDaUrl(params: URLSearchParams): FiltroSalvo['fixo'] {
  const fixo: FiltroSalvo['fixo'] = {};
  for (const p of PARAMETROS_DO_FILTRO) { const v = params.get(p); if (v) fixo[p] = v; }
  return fixo;
}

export const temFiltroFixo = (f: FiltroSalvo): boolean => Object.keys(f.fixo).length > 0;

/** O filtro da URL é o mesmo que está fixo? */
export function igualAoFixo(f: FiltroSalvo, params: URLSearchParams): boolean {
  const agora = filtroDaUrl(params);
  return PARAMETROS_DO_FILTRO.every(p => (agora[p] || '') === (f.fixo[p] || ''));
}

/**
 * Ao abrir a tela: a URL com o filtro fixo, quando ela não traz nenhum filtro (quem veio por um link com filtro fica com o
 * dele). Devolve null se não há nada a mudar.
 */
export function aplicarFixo(f: FiltroSalvo, params: URLSearchParams): URLSearchParams | null {
  if (!temFiltroFixo(f) || PARAMETROS_DO_FILTRO.some(p => params.has(p))) return null;
  const novo = new URLSearchParams(params);
  for (const p of PARAMETROS_DO_FILTRO) { const v = f.fixo[p]; if (v) novo.set(p, v); }
  return novo;
}

export const alternarOculta = (f: FiltroSalvo, chave: string): FiltroSalvo => ({
  ...f, ocultas: f.ocultas.includes(chave) ? f.ocultas.filter(c => c !== chave) : [...f.ocultas, chave],
});

/** Descreve o filtro para o menu ("Paradas · apenas as minhas · SCI"). */
export function descreverFiltro(fixo: FiltroSalvo['fixo'], rotuloSituacao: (s: string) => string, rotuloColuna: (c: string) => string,
  rotuloResponsavel: (uid: string) => string = () => 'responsável'): string {
  const partes: string[] = [];
  if (fixo.sistema === 'sci') partes.push('SCI');
  if (fixo.situacao) partes.push(rotuloSituacao(fixo.situacao));
  if (fixo.apenas === 'minhas') partes.push('apenas as minhas');
  if (fixo.resp) partes.push(fixo.resp.split(',').filter(Boolean).map(rotuloResponsavel).join(', '));
  if (fixo.ordem) partes.push('ordem: ' + rotuloColuna(fixo.ordem) + (fixo.dir === 'desc' ? ' ↓' : ''));
  return partes.join(' · ') || 'sem filtro';
}
