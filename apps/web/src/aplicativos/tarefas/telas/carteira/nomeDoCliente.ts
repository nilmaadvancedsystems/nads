// O nome do cliente nas telas da Carteira: o MEI leva o começo do CNPJ na frente do nome.

/** o começo do CNPJ com letras ("12.ABC.345 FELIPE…"), só com os pontos: sem eles seria uma palavra do nome */
const COM_LETRAS = /^(?=\S*\d)[A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}(?:\/[A-Z\d]{4}-\d{2})?\s+/;

/** "70.162.470 FELIPE…" → "FELIPE…"; o que não tem o começo do CNPJ fica como está. */
export const semCnpjNoNome = (nome: string, numeros = /^[\d./-]{6,}\s+/): string =>
  nome.replace(numeros, '').replace(COM_LETRAS, '').trim() || nome;
