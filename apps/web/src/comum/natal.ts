// O tema de Natal para todos (Vitor, 01/12/2026: "Pode colocar na versão final, pode publicar"): liga a classe natal no
// <html> (o visual em nads.css, "O tema de Natal", e as peças em @nads/ui natal.tsx) até o Dia de Reis; no dia seguinte, o
// nads volta sozinho ao de sempre. Para mudar o período, mude só as duas datas abaixo.

/** O primeiro dia do tema (aaaa-mm-dd, inclusive). */
export const NATAL_DE = '2026-12-01';
/** O último dia do tema (aaaa-mm-dd, inclusive): o Dia de Reis. */
export const NATAL_ATE = '2027-01-06';

/** O tema de Natal vale agora? (do começo de NATAL_DE ao fim de NATAL_ATE, no horário do computador) */
export function natalLigado(agora: Date = new Date()): boolean {
  const dia = (iso: string, fim: boolean) => {
    const [a, m, d] = iso.split('-').map(Number);
    return fim ? new Date(a, m - 1, d, 23, 59, 59, 999) : new Date(a, m - 1, d, 0, 0, 0, 0);
  };
  return agora >= dia(NATAL_DE, false) && agora <= dia(NATAL_ATE, true);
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

