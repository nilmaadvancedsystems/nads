// Os números que se formatam sozinhos enquanto a pessoa digita (29/12/2026: "cpf ja deixa no formato xxx.xxx.xxx-xx"). O ponto e o traço
// só entram quando vem outro número depois deles: assim o apagar anda sempre.
const numeros = (v: string) => v.replace(/\D/g, '');

/** '#' é um número; o resto do molde entra entre eles */
function noMolde(v: string, molde: string): string {
  let i = 0, sai = '', espera = '';
  for (const c of molde) {
    if (i >= v.length) break;
    if (c === '#') { sai += espera + v[i++]; espera = ''; } else espera += c;
  }
  return sai;
}

export const cpfDigitado = (v: string) => noMolde(numeros(v), '###.###.###-##');
export const pisDigitado = (v: string) => noMolde(numeros(v), '###.#####.##-#');
export const cepDigitado = (v: string) => noMolde(numeros(v), '#####-###');
/** o +55 do número colado sai; com 11 números é celular, com menos é o desenho do fixo */
export function celularDigitado(v: string): string {
  const n = numeros(v), d = n.length > 11 && n.startsWith('55') ? n.slice(2) : n;
  return noMolde(d, d.length > 10 ? '(##) #####-####' : '(##) ####-####');
}

/** Onde o cursor fica depois de formatar: logo depois do mesmo número em que estava. */
export function cursorDepoisDe(texto: string, quantosNumeros: number): number {
  if (!quantosNumeros) return 0;
  let n = 0;
  for (let i = 0; i < texto.length; i++) if (/\d/.test(texto[i]) && ++n === quantosNumeros) return i + 1;
  return texto.length;
}
