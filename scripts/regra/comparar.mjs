// A lógica de comparação do `npm run regra:<projeto>` (scripts/regra.mjs), sem rede e sem disco, para ser testada.
//
// A ideia (30/11/2026): a regra do banco só se publica pelo repositório. O arquivo de controle (firebase/<projeto>/publicado.json)
// diz qual regra no ar este repositório já contém (o nome do ruleset e o sha256 do texto). Se a regra no ar for outra, alguém
// publicou sem passar por aqui (ou a sua cópia do repositório está velha): publicar agora apagaria o trabalho dessa outra
// sessão, como em 16/11 (a conversa dos Feedbacks) e em 18/11 (o nadsPresenca). Nesse caso, recusar e dizer como juntar.
import { createHash } from 'node:crypto';

/** o máximo do Firebase para a regra compilada; passando, ele recusa só na hora de publicar (o --dry-run passa) */
export const LIMITE_COMPILADA = 256_000;

/** O tamanho da regra compilada e a folga, numa frase. */
export function fraseDoTamanho(bytes) {
  const n = v => v.toLocaleString('pt-BR');
  const folga = LIMITE_COMPILADA - bytes;
  return 'a compilada no ar tem ' + n(bytes) + ' de ' + n(LIMITE_COMPILADA) + ' bytes (folga de ' + n(folga) + ').'
    + (folga < 8_000 ? ' ATENÇÃO: perto do limite. Regra nova tem de ser curta, ou enxugue o arquivo antes (veja firebase/LEIAME.md).' : '');
}

/** O motivo de a publicação falhar, tirado da saída detalhada do firebase CLI. O 409 "already exists" é só a segunda
 *  tentativa dele, e esconde o primeiro erro. Só a mensagem da API sai daqui: o resto da saída pode ter token. */
export function motivoDaFalha(saida) {
  const motivos = [...saida.matchAll(/"error":\s*\{\s*"code":\s*\d+,\s*"message":\s*"([^"]+)"/g)].map(m => m[1]);
  return motivos.find(m => !m.includes('already exists')) ?? motivos[0] ?? '';
}

/** sha256 do texto da regra, exatamente como está (sem mexer em fim de linha nem espaços). */
export function sha256(texto) {
  return createHash('sha256').update(texto, 'utf8').digest('hex');
}

/**
 * O que fazer, comparando a regra no ar, a do repositório e o controle.
 * @param {{ noAr: { ruleset: string, conteudo: string }, local: string | null, controle: { ruleset: string, sha256: string } | null }} p
 * @returns {{ tipo: 'sem-local' | 'sem-controle' | 'ar-desconhecido' | 'igual' | 'pode-publicar', controleDesatualizado?: boolean }}
 *   sem-local:       o repositório não tem a regra (rode com --trazer)
 *   sem-controle:    o repositório tem a regra, mas não sabe qual regra no ar ela contém (rode com --trazer)
 *   ar-desconhecido: a regra no ar não é a que o repositório conhece: RECUSAR (falta juntar a publicação de outra sessão)
 *   igual:           a do repositório já é a do ar: nada a publicar
 *   pode-publicar:   a do ar é a que o repositório conhece, e a do repositório mudou
 */
export function situacao({ noAr, local, controle }) {
  if (local == null) return { tipo: 'sem-local' };
  const shaDoAr = sha256(noAr.conteudo);
  // o texto igual vale mesmo com o controle velho (outra sessão publicou exatamente isto): só falta atualizar o controle
  if (local === noAr.conteudo) return { tipo: 'igual', controleDesatualizado: !controle || controle.sha256 !== shaDoAr };
  if (!controle) return { tipo: 'sem-controle' };
  if (controle.sha256 !== shaDoAr) return { tipo: 'ar-desconhecido' };
  return { tipo: 'pode-publicar' };
}

/**
 * Lê a saída de um `git diff --no-index <a> <b>` (a = a do repositório, b = a do ar) e separa as linhas:
 * soNoAr = o que o ar tem e o repositório não; soNoRepositorio = o que o repositório tem e o ar não.
 * Cada linha vem com o número dela no arquivo de onde veio.
 */
export function separarDiferencas(diff) {
  const soNoAr = [];
  const soNoRepositorio = [];
  let linhaA = 0;
  let linhaB = 0;
  let dentro = false;
  for (const l of diff.split(/\r?\n/)) {
    const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(l);
    if (m) { linhaA = Number(m[1]); linhaB = Number(m[2]); dentro = true; continue; }
    if (!dentro) continue;
    if (l.startsWith('\\')) continue; // "\ No newline at end of file"
    if (l.startsWith('+')) { soNoAr.push({ linha: linhaB, texto: l.slice(1) }); linhaB++; }
    else if (l.startsWith('-')) { soNoRepositorio.push({ linha: linhaA, texto: l.slice(1) }); linhaA++; }
    else if (l.startsWith(' ')) { linhaA++; linhaB++; }
    else if (l.startsWith('diff --git')) dentro = false;
  }
  return { soNoAr, soNoRepositorio };
}

/** Entre versões do arquivo (do git ou da pasta), a que tem o sha256 dado: a base da junção em três vias. */
export function acharBase(candidatos, sha) {
  for (const c of candidatos) if (c != null && sha256(c) === sha) return c;
  return null;
}

/** O controle depois de trazer ou publicar: o ruleset no ar que o repositório passa a conter. */
export function novoControle({ projeto, ruleset, conteudo, criadoEm, como, agora }) {
  return { projeto, ruleset, sha256: sha256(conteudo), criadoEm, como, registradoEm: agora };
}

/** Linhas para mostrar, cortando listas compridas. */
export function listarLinhas(linhas, max = 60) {
  const saida = linhas.slice(0, max).map(l => `  ${String(l.linha).padStart(5)} | ${l.texto}`);
  if (linhas.length > max) saida.push(`  … e mais ${linhas.length - max} linha(s)`);
  return saida;
}
