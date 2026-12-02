// O app Android da Área do Cliente (02/12/2026: "agr vamos trabalhar no app da area do cliente"). A Área abre pelo link secreto
// de cada empresa (cliente.nilmacontabilidade.com/cliente/<token>); no app, a pessoa cola o link (ou lê o QR) uma vez, ou toca
// no link do WhatsApp e o Android abre o app nele. Aqui: achar o token no que foi colado ou lido e o caminho do app para um
// link que chegou de fora. Tudo puro.
//
// O token é lido como a própria Área lê (tokenDoLink, cliente/dados/regras.ts): letras, números, "_" e "-", e as maiúsculas
// contam (02/12/2026: "não tá lendo o link" — a 1ª versão só aceitava os 40 hexadecimais dos links novos e passava tudo para
// minúsculas, e os links mais antigos ficavam de fora).

/** O que pode ser o token de uma empresa (o mesmo da Área: letras, números, "_" e "-", pelo menos 6). */
const TOKEN = /^[A-Za-z0-9_-]{6,}$/;
/** Os caminhos da Área que não são empresa. */
const NAO_E_EMPRESA = new Set(['senha']);

const daEmpresa = (t: string) => TOKEN.test(t) && !NAO_E_EMPRESA.has(t.toLowerCase());

/**
 * O token da empresa no que a pessoa colou ou o QR leu: o link inteiro (com ou sem https, com a aba no fim, no meio de uma
 * mensagem do WhatsApp), o link antigo do Entregas (cliente.html?portal=<token>) ou só o token (aí com pelo menos 16
 * caracteres, para um texto qualquer não virar token). Sem token reconhecível, null.
 */
export function tokenDoLinkColado(texto: string | null | undefined): string | null {
  const t = String(texto || '').trim();
  if (!t) return null;
  const doCaminho = /\/cliente\/([^/?#\s]+)/.exec(t)?.[1];
  if (doCaminho) {
    let tk = doCaminho;
    try { tk = decodeURIComponent(doCaminho); } catch { /* fica como veio */ }
    return daEmpresa(tk) ? tk : null;
  }
  const doPortal = /[?&]portal=([A-Za-z0-9_-]+)/.exec(t)?.[1];
  if (doPortal) return daEmpresa(doPortal) ? doPortal : null;
  return /^[A-Za-z0-9_-]{16,}$/.test(t) ? t : null;
}

/** Os endereços da Área do Cliente que o app abre (o de hoje e o antigo). */
export const ENDERECOS_DA_AREA = ['cliente.nilmacontabilidade.com', 'nilma-cliente.web.app', 'cliente-nilma.web.app'] as const;

/**
 * O caminho dentro do app para um link que chegou de fora (o Android abriu o app no link do WhatsApp ou do e-mail): a área da
 * empresa (com a aba, se veio) ou a página de criar a senha (com o código do e-mail). Outro endereço ou link sem token: null.
 */
export function caminhoDoLinkDoApp(url: string | null | undefined): string | null {
  let u: URL;
  try { u = new URL(String(url || '')); } catch { return null; }
  if (!(ENDERECOS_DA_AREA as readonly string[]).includes(u.hostname.toLowerCase())) return null;
  if (u.pathname.replace(/\/+$/, '') === '/cliente/senha') return '/cliente/senha' + u.search;
  const m = /^\/cliente\/([^/]+)(?:\/([a-z-]+))?\/?$/.exec(u.pathname);
  if (!m) return null;
  let tk = m[1];
  try { tk = decodeURIComponent(m[1]); } catch { /* fica como veio */ }
  if (!daEmpresa(tk)) return null;
  return '/cliente/' + encodeURIComponent(tk) + (m[2] ? '/' + m[2] : '');
}
