// A foto do perfil do cliente (29/12/2026: "tem o perfil do cliente, a foto se quiser"): quem quiser põe uma no canto esquerdo do alto,
// no lugar da logo. Por enquanto fica só neste navegador (localStorage), uma por empresa; no Sair, sai junto com as empresas da conta.
const CHAVE = 'nads-area-cliente|fotos';

function lerTodas(): Record<string, string> {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(CHAVE) || '{}');
    return x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, string>) : {};
  } catch { return {}; }
}

function gravar(fotos: Record<string, string>): boolean {
  try { localStorage.setItem(CHAVE, JSON.stringify(fotos)); return true; } catch { return false; }
}

/** O JPEG em base64, ou null (sem foto). */
export function lerFotoDoPerfil(token: string): string | null {
  const f = lerTodas()[token];
  return typeof f === 'string' && f ? f : null;
}

/** null tira a foto. false = o navegador não deixou guardar. */
export function guardarFotoDoPerfil(token: string, base64: string | null): boolean {
  const fotos = lerTodas();
  if (base64) fotos[token] = base64; else delete fotos[token];
  return gravar(fotos);
}

export function esquecerFotosDoPerfil(tokens: readonly string[]): void {
  const dela = new Set(tokens), todas = lerTodas();
  if (Object.keys(todas).some(t => dela.has(t))) gravar(Object.fromEntries(Object.entries(todas).filter(([t]) => !dela.has(t))));
}
