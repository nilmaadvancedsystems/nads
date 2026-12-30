// O tema de Natal para todos (Vitor, 01/12/2026: "Pode colocar na versão final, pode publicar"): liga a classe natal no
// <html> (o visual em nads.css, "O tema de Natal", e as peças em @nads/ui natal.tsx) até o Dia de Reis; no dia seguinte, o
// nads volta sozinho ao de sempre. Para mudar o período, mude só as duas datas abaixo.

/** O primeiro dia do tema (aaaa-mm-dd, inclusive). */
export const NATAL_DE = '2026-12-01';
/** O último dia do tema (aaaa-mm-dd, inclusive). Ia até o Dia de Reis (06/01); o dono mandou tirar em 30/12/2026 ("remove o tema de natal"). */
export const NATAL_ATE = '2026-12-29';

/** O tema de Natal vale agora? (do começo de NATAL_DE ao fim de NATAL_ATE, no horário do computador) */
export function natalLigado(agora: Date = new Date()): boolean {
  const dia = (iso: string, fim: boolean) => {
    const [a, m, d] = iso.split('-').map(Number);
    return fim ? new Date(a, m - 1, d, 23, 59, 59, 999) : new Date(a, m - 1, d, 0, 0, 0, 0);
  };
  return agora >= dia(NATAL_DE, false) && agora <= dia(NATAL_ATE, true);
}

// a chave do tema de Natal no nads da equipe (02/12/2026: "coloca para poder desativar o tema de natal no nads assim como na
// área do cliente"): quem preferir desliga em Minha conta › Preferências; vale neste navegador e na hora
const CHAVE_SEM_NATAL = 'nads|sem-natal';
const EVENTO_NATAL = 'nads-natal';

/** A pessoa desligou o tema de Natal neste navegador? */
export function natalDesligadoAqui(): boolean {
  try { return localStorage.getItem(CHAVE_SEM_NATAL) === '1'; } catch { return false; }
}

/** O tema de Natal aparece na tela: está no período e ninguém o desligou neste navegador. */
export function natalNaTela(agora: Date = new Date()): boolean {
  return natalLigado(agora) && !natalDesligadoAqui();
}

/** Põe (ou tira) a classe natal no <html> e, com ela, baixa a fonte natalina do Feliz NADStal. */
export function aplicarNatal(): void {
  if (typeof document === 'undefined') return;
  const ligado = natalNaTela();
  document.documentElement.classList.toggle('natal', ligado);
  if (ligado && !document.getElementById('fonte-natalina')) {
    const fonte = Object.assign(document.createElement('link'), {
      id: 'fonte-natalina', rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Mountains+of+Christmas:wght@400;700&display=swap',
    });
    document.head.append(fonte);
  }
}

/** Liga ou desliga o tema de Natal neste navegador (vale na hora, em todas as guias). */
export function definirNatalNoNads(ligado: boolean): void {
  try { if (ligado) localStorage.removeItem(CHAVE_SEM_NATAL); else localStorage.setItem(CHAVE_SEM_NATAL, '1'); } catch { /* vale só agora */ }
  aplicarNatal();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_NATAL));
}

/** Ouve a troca da chave (nesta guia e nas outras): a outra guia também liga ou desliga na hora. */
export function assinarNatal(f: () => void): () => void {
  const mudou = (e: Event) => { if (e.type !== 'storage' || (e as StorageEvent).key === CHAVE_SEM_NATAL) { aplicarNatal(); f(); } };
  window.addEventListener(EVENTO_NATAL, mudou);
  window.addEventListener('storage', mudou);
  return () => { window.removeEventListener(EVENTO_NATAL, mudou); window.removeEventListener('storage', mudou); };
}

/**
 * A frase da faixa de Natal da Área do Cliente (02/12/2026, como a contagem do evento de fim de ano do Discord): até a véspera,
 * quantos dias faltam; no dia 24, a véspera; no 25, o Feliz Natal; até o fim do ano, as boas festas com quantos dias faltam
 * para o ano novo; de 1º de janeiro ao Dia de Reis, o Feliz Ano Novo. Fora do período, null.
 */
export function fraseDeNatal(agora: Date = new Date()): string | null {
  if (!natalLigado(agora)) return null;
  const ano = agora.getMonth() === 11 ? agora.getFullYear() : agora.getFullYear() - 1;
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const dias = (ate: Date) => Math.round((ate.getTime() - hoje.getTime()) / 86400000);
  if (agora.getMonth() === 0) return 'Feliz Ano Novo! Que ' + (ano + 1) + ' seja de muitas conquistas';
  const paraNatal = dias(new Date(ano, 11, 25));
  if (paraNatal > 1) return 'Faltam ' + paraNatal + ' dias para o Natal';
  if (paraNatal === 1) return 'Hoje é véspera de Natal';
  if (paraNatal === 0) return 'Feliz Natal!';
  const paraAnoNovo = dias(new Date(ano + 1, 0, 1));
  return paraAnoNovo === 1 ? 'Boas festas! Amanhã já é ' + (ano + 1) : 'Boas festas! Faltam ' + paraAnoNovo + ' dias para ' + (ano + 1);
}

