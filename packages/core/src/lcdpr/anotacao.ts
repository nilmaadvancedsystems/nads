// A anotação à mão nos papéis do produtor (10/12/2026, o dono: "ele nao ta lendo nem data nem o banco escrito"). O OCR do
// navegador (Tesseract) só lê letra de máquina: o "PG BB 02/10/26" escrito de caneta passa em branco. Cada página lida no
// "Conferir papéis" vai para o Claude do PC do escritório (robo/lcdpr-anotacoes-claude.js; o dono escolheu o Claude do
// PC, não o Gemini da nuvem), que devolve um JSON { anotacao, banco, dia }. Aqui: entender a resposta, achar a conta de
// pagamento do banco escrito e a data. O banco é sempre o anotado, nunca o do boleto (o fornecedor emite pelo Sicoob
// dele e o Carlos paga no BB).
import { bancosCitados, marcaDoBanco } from '../extratudo/conversor/regras/arquivo';
import { normalizarTexto } from '../formatos';
import { marcaDaConta } from './mes';
import { dataDoPagamento } from './pagamento';

/** O que o Claude leu escrito à mão na página ('' = não tem). */
export interface AnotacaoDoPapel {
  /** o texto como está escrito ("PG BB 02/10/26") */
  texto: string;
  /** o banco como o Claude entendeu ("BB", "Sicoob", "Dinheiro") */
  banco: string;
  /** o dia como está escrito ("02/10", "02/10/26") */
  dia: string;
}

const texto = (v: unknown) => (typeof v === 'string' && !/^(null|nenhum|-)$/i.test(v.trim()) ? v.trim() : '');

/** A resposta do Claude (o JSON, às vezes com texto ou ``` em volta). null = não veio um JSON. */
export function anotacaoDaResposta(saida: string): AnotacaoDoPapel | null {
  const m = /\{[\s\S]*\}/.exec(String(saida || ''));
  if (!m) return null;
  try {
    const o = JSON.parse(m[0]) as Record<string, unknown>;
    return { texto: texto(o.anotacao).slice(0, 120), banco: texto(o.banco).slice(0, 40), dia: texto(o.dia).slice(0, 12) };
  } catch {
    return null;
  }
}

/**
 * A conta de pagamento do banco escrito: "BB" acha a conta do Banco do Brasil; "Pix/Sicoob", a do Sicoob; "dinheiro",
 * o Caixa. Só quando uma conta só bate ('' = a pessoa escolhe).
 */
export function contaDaAnotacao(banco: string, contas: readonly { codigo: string; nome: string }[]): string {
  const n = normalizarTexto(banco);
  if (!n) return '';
  const unica = (achadas: readonly { codigo: string }[]) => (achadas.length === 1 ? achadas[0].codigo : '');
  if (/\b(dinheiro|especie|caixa)\b/.test(n) && !bancosCitados(banco).length) {
    return unica(contas.filter(c => /\b(caixa|dinheiro)\b/.test(normalizarTexto(c.nome)) && !marcaDaConta(c.nome)));
  }
  const marcas = [...new Set(bancosCitados(banco).map(marcaDoBanco).filter(Boolean))];
  if (marcas.length !== 1) return '';
  return unica(contas.filter(c => marcaDaConta(c.nome) === marcas[0]));
}

/** A data do pagamento escrita ("02/10" ganha o ano pela data da nota; '' = não tem ou não existe). */
export function dataDaAnotacao(dia: string, emissao: string, hoje: string): string {
  return dia ? dataDoPagamento(dia, emissao, hoje) : '';
}

/** A anotação que vale para o documento: a da primeira página (a nota, depois os boletos) que diz o banco ou o dia. */
export function anotacaoDoDocumento(anotacoes: readonly (AnotacaoDoPapel | null | undefined)[]): AnotacaoDoPapel | null {
  const lidas = anotacoes.filter((a): a is AnotacaoDoPapel => !!a);
  const comAs2 = lidas.find(a => a.banco && a.dia);
  if (comAs2) return comAs2;
  const banco = lidas.find(a => a.banco)?.banco || '';
  const dia = lidas.find(a => a.dia)?.dia || '';
  if (!banco && !dia) return null;
  return { texto: lidas.map(a => a.texto).filter(Boolean).join(' · '), banco, dia };
}
