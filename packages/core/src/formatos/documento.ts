// O CNPJ e o CPF num lugar só (28/12/2026): desde 31/07/2026 a Receita emite CNPJ com letras (12.ABC.345/01DE-35). As 12
// primeiras posições aceitam A a Z e 0 a 9; as duas últimas, os dígitos verificadores, continuam números. Os CNPJs de antes
// não mudam. A conta do verificador é a mesma, com o valor de cada letra = código ASCII − 48 (A = 17); no número, o próprio.
// Quem precisa limpar, conferir, mostrar ou achar um documento usa daqui: `replace(/\D/g, '')` come as letras e, com o que
// sobra, uma empresa vira outra.
// O robô (CommonJS) usa a mesma coisa por robo/gerado/documento.js (scripts/robo-documento.mjs).

const valorDe = (c: string) => c.charCodeAt(0) - 48;
const texto = (v: unknown) => String(v ?? '');
const soNumeros = (v: unknown) => texto(v).replace(/\D/g, '');
/** sem a palavra "CNPJ:" da frente e sem a pontuação do documento (ponto, barra, traço de qualquer tipo, espaço), em maiúsculas */
const semPontuacao = (v: unknown) => texto(v).toUpperCase().replace(/^\s*(CNPJ|CPF)\b[\s:.]*/, '').replace(/[\s./\\\-‐‑‒–—−]/g, '');

const FORMA_DO_CNPJ = /^[A-Z\d]{12}\d{2}$/;
const TEM_LETRA = /[A-Z]/;

const PESOS = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
function verificadorDoCnpj(base: string): number {
  const pesos = PESOS.slice(PESOS.length - base.length);
  const r = [...base].reduce((s, c, i) => s + valorDe(c) * pesos[i], 0) % 11;
  return r < 2 ? 0 : 11 - r;
}

/** o CNPJ já limpo confere */
function cnpjLimpoConfere(d: string): boolean {
  if (!FORMA_DO_CNPJ.test(d) || /^(\d)\1{13}$/.test(d)) return false;
  return verificadorDoCnpj(d.slice(0, 12)) === Number(d[12]) && verificadorDoCnpj(d.slice(0, 13)) === Number(d[13]);
}

/** o texto inteiro é um CNPJ com letras que confere (os verificadores certos), limpo; '' se não é */
function cnpjComLetras(v: unknown): string {
  const d = semPontuacao(v);
  return TEM_LETRA.test(d) && cnpjLimpoConfere(d) ? d : '';
}

/**
 * O documento para guardar e comparar: o CNPJ com letras que confere fica inteiro, em maiúsculas; tudo o mais, só os números,
 * exatamente como era antes. É o substituto do `replace(/\D/g, '')` onde o valor é um CNPJ ou um CPF.
 */
export function limparDocumento(v: unknown): string {
  return cnpjComLetras(v) || soNumeros(v);
}

/**
 * O que a pessoa digitou num campo de CNPJ/CPF, para conferir e dizer o erro: com a forma de um CNPJ com letras, mantém as
 * letras mesmo com o verificador errado (senão o erro seria "faltam números"). Para gravar, confira com `documentoValido`.
 */
export function documentoDigitado(v: unknown): string {
  const d = semPontuacao(v);
  return TEM_LETRA.test(d) && FORMA_DO_CNPJ.test(d) ? d : soNumeros(v);
}

/** Tem a forma de um CNPJ já limpo (14 posições, com ou sem letras)? Não confere os verificadores. */
export const ehCnpj = (limpo: string): boolean => FORMA_DO_CNPJ.test(limpo);

/** O CNPJ, com ou sem pontuação e com ou sem letras, tem os verificadores certos? */
export const cnpjValido = (v: unknown): boolean => cnpjLimpoConfere(limparDocumento(v));

/** O CPF tem 11 números e os verificadores batem? */
export function cpfValido(v: unknown): boolean {
  // o CNPJ com letras e verificador errado não vira CPF com os números que sobram
  const d = documentoDigitado(v);
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n: number) => { const r = [...d.slice(0, n)].reduce((s, c, i) => s + Number(c) * (n + 1 - i), 0) % 11; return r < 2 ? 0 : 11 - r; };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

/** CNPJ ou CPF que confere */
export const documentoValido = (v: unknown): boolean => cnpjValido(v) || cpfValido(v);

/** 00.000.000/0000-00 (com letras também) ou 000.000.000-00; o que não é nem um nem outro sai só com os números */
export function documentoComPontuacao(v: unknown): string {
  const d = limparDocumento(v);
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return ehCnpj(d) ? d.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5') : d;
}

/** Os 8 primeiros do CNPJ (a empresa, sem a filial); '' se não é CNPJ */
export function raizDoCnpj(v: unknown): string {
  const d = limparDocumento(v);
  return ehCnpj(d) ? d.slice(0, 8) : '';
}

/**
 * Máscara do CNPJ ou do CPF enquanto digita: só números, até 11 é o CPF e de 12 a 14 o CNPJ; com letra, é CNPJ desde a
 * primeira (o CPF não tem letra), e as duas últimas posições só aceitam número.
 */
export function mascaraDocumento(v: string): string {
  const cru = semPontuacao(v).replace(/[^A-Z\d]/g, '');
  const comLetra = TEM_LETRA.test(cru);
  const s = comLetra ? cru.slice(0, 12) + cru.slice(12).replace(/\D/g, '').slice(0, 2) : cru.slice(0, 14);
  if (!comLetra && s.length <= 11) {
    return s.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4');
  }
  return s.slice(0, 2) + (s.length > 2 ? '.' + s.slice(2, 5) : '') + (s.length > 5 ? '.' + s.slice(5, 8) : '')
    + (s.length > 8 ? '/' + s.slice(8, 12) : '') + (s.length > 12 ? '-' + s.slice(12) : '');
}

export interface CnpjNoTexto { cnpj: string; inicio: number; fim: number }

/**
 * Os CNPJs COM LETRAS escritos num texto (um PDF, um histórico de extrato), com a posição. Só os que têm letra e conferem: os
 * de número continuam com quem já os lia. Com a pontuação, em qualquer lugar; sem ela, só como palavra inteira.
 */
export function cnpjsComLetrasNoTexto(t: string): CnpjNoTexto[] {
  const achados: CnpjNoTexto[] = [];
  // o PDF cola a palavra vizinha ("CNPJ12.ABC.345/01DE-35CENTRO"): com a pontuação, só outro número ao lado impede
  const re = /(?<!\d)[A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\s?\/\s?[A-Z\d]{4}\s?-\s?\d{2}(?!\d)|(?<![A-Z\d])[A-Z\d]{12}-?\d{2}(?![A-Z\d])/gi;
  for (const m of texto(t).matchAll(re)) {
    const cnpj = cnpjComLetras(m[0]);
    if (cnpj) achados.push({ cnpj, inicio: m.index, fim: m.index + m[0].length });
  }
  return achados;
}

// ---------- a chave de acesso ----------

// a chave leva o CNPJ do emissor dentro, então também pode ter letras: na NF-e, NFC-e, CT-e e MDF-e (44), nas posições 7 a 18
// (Nota Técnica Conjunta 2025.001); o resto é número
const FORMA_DA_CHAVE = /^\d{6}[A-Z\d]{12}\d{26}$/;

/** A chave de 44 posições para guardar e comparar: com letras no CNPJ, inteira; tudo o mais, só os números, como era. */
export function limparChave(v: unknown): string {
  const d = semPontuacao(v).replace(/^(NFE|CTE|MDFE)/, '');
  return TEM_LETRA.test(d) && FORMA_DA_CHAVE.test(d) && chaveLimpaConfere(d) ? d : soNumeros(v);
}

/** Tem a forma de uma chave de 44 já limpa? Não confere o verificador. */
export const ehChave = (limpa: string): boolean => FORMA_DA_CHAVE.test(limpa);

function chaveLimpaConfere(d: string): boolean {
  if (!FORMA_DA_CHAVE.test(d)) return false;
  let soma = 0, peso = 2;
  for (let i = 42; i >= 0; i--) { soma += valorDe(d[i]) * peso; peso = peso === 9 ? 2 : peso + 1; }
  const r = soma % 11;
  return (r < 2 ? 0 : 11 - r) === Number(d[43]);
}

/** A chave de 44 posições tem o verificador certo? */
export const chaveValida = (v: unknown): boolean => chaveLimpaConfere(limparChave(v));

/** O CNPJ (ou o CPF com zeros na frente) do emissor, as 14 posições dentro da chave de 44; '' se não é chave */
export const emissorDaChave = (v: unknown): string => { const d = limparChave(v); return ehChave(d) ? d.slice(6, 20) : ''; };
