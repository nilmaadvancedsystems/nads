// Só os tomados no .zip do SIEG (28/12/2026: "no sieg, quero que so venha notas de servicos tomados e ctes tomadas"): a NFS-e em
// que o cliente é o tomador e o CT-e em que ele paga o frete. Com o mês já lido no nads, o robô baixa só estes (28/12/2026); senão, baixa tudo (o faturamento, a antecipação, o
// LCDPR e o Drive usam o resto); a escolha vale só para o .zip que a pessoa baixa. O XML que não diz o tomador fica, se não foi
// o cliente que emitiu: melhor sobrar que sumir (a mesma regra do CT-e no robô/sieg-xmls.js).
import { cnpjValido, limparDocumento } from '../../formatos/documento';

/** o conteúdo da primeira destas tags que o XML tem, com ou sem prefixo ('' = nenhuma) */
function tag(xml: string, ...nomes: string[]): string {
  for (const n of nomes) {
    const m = new RegExp('<(?:\\w+:)?' + n + '(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?' + n + '>').exec(xml);
    if (m) return m[1].trim();
  }
  return '';
}
const docDe = (bloco: string) => limparDocumento(tag(bloco, 'CNPJ', 'CPF', 'Cnpj', 'Cpf'));
const semZeros = (d: string) => d.replace(/^0+/, '');

/**
 * O documento do XML é o do cadastro? Aceita o zero à esquerda que o cadastro perdeu e o produtor rural cadastrado com o número
 * de 14 dígitos que não é CNPJ (a base do CPF + a sequência): o robô busca pelo CPF dele.
 */
export function mesmoDocumentoDoSieg(doXml: string, doCadastro: string): boolean {
  const x = limparDocumento(doXml), c = limparDocumento(doCadastro);
  if (!x || !c) return false;
  if (semZeros(x) === semZeros(c)) return true;
  return x.length === 11 && /^\d{14}$/.test(c) && !cnpjValido(c) && x.slice(0, 9) === c.slice(0, 9);
}

/** Quem paga o frete do CT-e ('' = o XML não diz): o toma3 aponta o papel; o toma4 e o CT-e OS trazem a pessoa. */
function tomadorDoCte(xml: string): string {
  const ide = tag(xml, 'ide');
  const t4 = tag(ide, 'toma4');
  if (t4) return docDe(t4);
  const t3 = tag(ide, 'toma3', 'toma03');
  if (t3) {
    const papel = ({ 0: 'rem', 1: 'exped', 2: 'receb', 3: 'dest' } as Record<string, string>)[tag(t3, 'toma')];
    return papel ? docDe(tag(xml, papel)) : '';
  }
  return docDe(tag(xml, 'toma'));
}

/** A nota (não o evento) é um serviço tomado ou um CT-e tomado pelo cliente? NF-e, NFC-e e CF-e: não. */
export function ehTomado(xml: string, doc: string): boolean {
  if (/Id="(?:NFe|CFe)\d/.test(xml)) return false;
  const cte = /Id="CTe\d/.test(xml);
  const tomador = cte ? tomadorDoCte(xml) : docDe(tag(xml, 'toma', 'TomadorServico', 'Tomador'));
  const quemFez = docDe(cte ? tag(xml, 'emit') : tag(xml, 'prest', 'PrestadorServico', 'Prestador', 'emit'));
  if (tomador) return mesmoDocumentoDoSieg(tomador, doc) && (cte || !mesmoDocumentoDoSieg(quemFez, doc));
  return !mesmoDocumentoDoSieg(quemFez, doc);
}

/**
 * O evento (cancelamento…) de uma nota que não está no .zip: fica o do CT-e e o da NFS-e que não foi o cliente que emitiu
 * (a chave diz quem emitiu).
 */
export function eventoPodeSerDeTomado(chave: string, doc: string): boolean {
  if (/^\d{6}[A-Z\d]{12}\d{26}$/.test(chave)) return /^(57|67)$/.test(chave.slice(20, 22)) && !mesmoDocumentoDoSieg(chave.slice(6, 20), doc);
  if (/^\d{9}[A-Z\d]{12}\d{29}$/.test(chave)) return !mesmoDocumentoDoSieg(chave.slice(9, 23), doc);
  return false;
}
