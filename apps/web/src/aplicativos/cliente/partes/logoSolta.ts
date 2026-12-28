// A logo que já traz a própria forma (28/12/2026, a da FITO: "upei sem fundo e ficou com fundo"). A Área põe um quadrado branco
// atrás da logo, para a de letras escuras não sumir no tema escuro. A que tem o fundo recortado e enche a própria forma (uma
// gota, um círculo com o nome dentro) não precisa dele: aparece solta. Só letras, com o resto transparente, segue no branco.

/** quanto da imagem tem de estar pintado para ela se segurar sozinha em qualquer fundo */
export const PINTADO_PARA_FICAR_SOLTA = 0.6;

/** pontos: os pixels em RGBA. Solta = tem parte transparente e a maior parte é pintada. */
export function logoFicaSolta(pontos: ArrayLike<number>): boolean {
  const total = Math.floor(pontos.length / 4);
  let pintados = 0, vazios = 0;
  for (let i = 0; i < total; i++) {
    const a = pontos[i * 4 + 3];
    if (a > 200) pintados++;
    else if (a < 50) vazios++;
  }
  return total > 0 && vazios / total >= 0.02 && pintados / total >= PINTADO_PARA_FICAR_SOLTA;
}
