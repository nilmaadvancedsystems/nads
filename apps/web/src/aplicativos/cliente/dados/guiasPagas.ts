// As guias que o cliente marcou como pagas neste aparelho (26/11/2026; o dono: "isso ja passou, tem como eu fazer um jeito
// de remover isso da tela em algum botao? caso a pessoa ja tenha pago por exemplo"). O "Já paguei" tira a guia do "A pagar"
// (no Início e na aba Guias) sem esperar o extrato: fica guardado aqui (localStorage), por empresa (o token do link), como
// o lido do sino (sinoLido.ts). Sem acesso ao armazenamento (janela anônima, bloqueio), a tela funciona igual, só não lembra.
// (28/12/2026) a marca é "id|vencimento|valor": a guia refeita do mesmo mês (mesmo id, outro vencimento ou valor) volta ao
// "A pagar". A marca antiga (só o id) continua valendo e ganha o vencimento e o valor da guia na primeira vez que ela aparece.
const CHAVE = 'nads-area-cliente|guias-pagas';
/** quantas guias por empresa e quantas empresas guardar */
const MAXIMO_DE_GUIAS = 300;
const MAXIMO_DE_EMPRESAS = 30;

type Guardado = [token: string, ids: string[]][];

function ler(): Guardado {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(CHAVE) || '[]');
    if (!Array.isArray(x)) return [];
    return x.filter((p): p is [string, string[]] => Array.isArray(p) && typeof p[0] === 'string' && Array.isArray(p[1]))
      .map(([t, ids]) => [t, ids.filter((i): i is string => typeof i === 'string')]);
  } catch {
    return [];
  }
}

/** As guias que esta empresa marcou como pagas neste aparelho. */
export function guiasPagasAqui(token: string): Set<string> {
  return new Set(ler().find(([t]) => t === token)?.[1] ?? []);
}

type Guia = { id: string; vencimento: string; valor: number };
const marcaDa = (g: Guia) => g.id + '|' + g.vencimento + '|' + g.valor;

/** As guias que continuam no "A pagar": as que não têm marca (a antiga, só com o id, vale para qualquer uma daquele id). */
export function semAsPagasAqui<T extends Guia>(guias: readonly T[], marcas: ReadonlySet<string>): T[] {
  return guias.filter(g => !marcas.has(marcaDa(g)) && !marcas.has(g.id));
}

/** Dá às marcas antigas o vencimento e o valor da guia que está na tela. Devolve o conjunto novo; null = nada a converter. */
export function adotarMarcasAntigas(token: string, guias: readonly Guia[]): Set<string> | null {
  const antes = guiasPagasAqui(token);
  const porId = new Map(guias.map(g => [g.id, marcaDa(g)]));
  if (![...antes].some(m => porId.has(m))) return null;
  return guardar(token, [...antes].map(m => porId.get(m) ?? m));
}

/** Guarda a guia como está (vencimento e valor), no lugar da marca anterior do mesmo id. Devolve o conjunto novo. */
export function guardarGuiaPaga(token: string, guia: Guia): Set<string> {
  return guardar(token, [marcaDa(guia), ...[...guiasPagasAqui(token)].filter(m => m.split('|')[0] !== guia.id)]);
}

/** Grava (a empresa mais recente na frente; as mais antigas saem do fim). */
function guardar(token: string, marcas: string[]): Set<string> {
  const antes = ler().filter(([t]) => t !== token);
  const ids = [...new Set(marcas)].slice(0, MAXIMO_DE_GUIAS);
  try { localStorage.setItem(CHAVE, JSON.stringify([[token, ids], ...antes].slice(0, MAXIMO_DE_EMPRESAS))); } catch { /* sem armazenamento: vale só agora */ }
  return new Set(ids);
}
