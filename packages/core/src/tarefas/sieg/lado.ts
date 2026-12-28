// Entrada ou saída (28/12/2026: "ele tá somando entrada e saída"): a mercadoria pela nota, e o CT-e pela mercadoria que ele leva.
// O SIEG diz só quem emitiu e quem recebeu o documento: o frete da venda, pago pela empresa, vinha junto do frete da compra.
import { limparDocumento } from '../../formatos/documento';
import type { NotaDoSieg } from './index';
import { mesmoDocumentoDoSieg } from './tomados';

export type EntradaOuSaida = 'entrada' | 'saida';

const bloco = (xml: string, nome: string) => new RegExp('<(?:\\w+:)?' + nome + '(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?' + nome + '>').exec(xml)?.[1] || '';
const docDe = (b: string) => limparDocumento(bloco(b, 'CNPJ') || bloco(b, 'CPF'));
const daEmpresa = (doc: string) => (chave: string) => mesmoDocumentoDoSieg(chave.slice(6, 20), doc);

/** De que lado é a mercadoria do CT-e: chega na empresa (entrada) ou sai dela. notas: as chaves das NF-e que ele leva. */
function ladoDoFrete(destinatario: string, notas: string[], doc: string): EntradaOuSaida {
  if (notas.some(daEmpresa(doc))) return 'saida';
  return mesmoDocumentoDoSieg(destinatario, doc) || notas.length ? 'entrada' : 'saida';
}

/** O lado de um CT-e do resumo do mês. */
export const ladoDoCte = (n: NotaDoSieg, doc: string): EntradaOuSaida => (mesmoDocumentoDoSieg(n.emitente.doc, doc) ? 'saida' : ladoDoFrete(n.destinatario.doc, n.nfes || [], doc));

/** O lado da NF-e, da NFC-e ou do CT-e, pelo XML; null = outro documento, ou sem o documento da empresa. */
export function ladoDoXml(xml: string, doc: string): EntradaOuSaida | null {
  if (!doc) return null;
  const emitiu = mesmoDocumentoDoSieg(docDe(bloco(xml, 'emit')), doc);
  if (/Id="NFe\d/.test(xml)) return emitiu && bloco(xml, 'tpNF').trim() !== '0' ? 'saida' : 'entrada';
  if (!/Id="CTe\d/.test(xml)) return null;
  if (emitiu) return 'saida';
  const notas = [...bloco(xml, 'infDoc').matchAll(/<(?:\w+:)?chave>([A-Z\d]{44})</g)].map(m => m[1]);
  return ladoDoFrete(docDe(bloco(xml, 'dest') || bloco(xml, 'rem')), notas, doc);
}
