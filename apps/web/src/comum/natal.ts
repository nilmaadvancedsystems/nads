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
