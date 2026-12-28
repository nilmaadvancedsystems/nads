// A anotação à mão nos papéis do produtor (10/12/2026, o dono: "ele nao ta lendo nem data nem o banco escrito"). O OCR do
// navegador (Tesseract) só lê letra de máquina: o "PG BB 02/10/26" escrito de caneta passa em branco. Cada página lida no
// "Conferir papéis" vai para o Claude do PC do escritório (robo/lcdpr-anotacoes-claude.js; o dono escolheu o Claude do
// PC, não o Gemini da nuvem), que devolve um JSON { anotacao, banco, dia }. Aqui: entender a resposta, achar a conta de
// pagamento do banco escrito e a data. O banco é sempre o anotado, nunca o do boleto (o fornecedor emite pelo Sicoob
// dele e o Carlos paga no BB).
import { bancosCitados, marcaDoBanco } from '../extratudo/conversor/regras/arquivo';
import { normalizarTexto } from '../formatos';
import { ehCnpj, limparChave, limparDocumento } from '../formatos';
import { soDigitos } from './classificar';
import { cnpjValido } from './historicos';
import { marcaDaConta } from './mes';
import { chaveValida, dataDoPagamento, partesDaChave } from './pagamento';
import { cpfValido, vencimentoDoFator, type PaginaLida, type TipoDoPapel } from './papel';
import { dataDaCelula } from './relatorios';

/** O que o Claude leu escrito à mão na página ('' = não tem). */
export interface AnotacaoDoPapel {
  /** o texto como está escrito ("PG BB 02/10/26") */
  texto: string;
  /** o banco como o Claude entendeu ("BB", "Sicoob", "Dinheiro") */
  banco: string;
  /** o dia como está escrito ("02/10", "02/10/26") */
  dia: string;
  /** o Claude tem certeza; sem ela a tela só mostra o texto e não preenche nada (10/12/2026: "ta lendo tudo errado") */
  certa: boolean;
}

const texto = (v: unknown) => (typeof v === 'string' && !/^(null|nenhum|-)$/i.test(v.trim()) ? v.trim() : '');

/** A resposta do Claude (o JSON, às vezes com texto ou ``` em volta). null = não veio um JSON. */
export function anotacaoDaResposta(saida: string): AnotacaoDoPapel | null {
  const m = /\{[\s\S]*\}/.exec(String(saida || ''));
  if (!m) return null;
  try {
    const o = JSON.parse(m[0]) as Record<string, unknown>;
    return { texto: texto(o.anotacao).slice(0, 120), banco: texto(o.banco).slice(0, 40), dia: texto(o.dia).slice(0, 12), certa: o.certeza === 'alta' };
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

/** A anotação que vale para o documento: a da primeira página (a nota, depois os boletos) que diz o banco e o dia; as certas na frente. */
export function anotacaoDoDocumento(anotacoes: readonly (AnotacaoDoPapel | null | undefined)[]): AnotacaoDoPapel | null {
  const lidas = anotacoes.filter((a): a is AnotacaoDoPapel => !!a);
  const certas = lidas.filter(a => a.certa);
  const comAs2 = certas.find(a => a.banco && a.dia);
  if (comAs2) return comAs2;
  // a incerta não completa a certa: ou vale só o que é certo, ou (sem nada certo) mostra o que pareceu
  const usar = certas.some(a => a.banco || a.dia || a.texto) ? certas : lidas;
  const banco = usar.find(a => a.banco)?.banco || '';
  const dia = usar.find(a => a.dia)?.dia || '';
  const escrito = [...new Set(usar.map(a => a.texto).filter(Boolean))].join(' · ');
  if (!banco && !dia && !escrito) return null;
  return { texto: escrito, banco, dia, certa: usar === certas };
}

// ---------- o impresso ----------
// 10/12/2026 ("ta tudo bugado, ta lendo tudo errado"): o OCR do navegador lia R$ 3,56 numa nota de R$ 231,74 e não achava a
// chave nem o CNPJ de uma DANFE legível. O Claude já recebe a página: na mesma pergunta ele lê os dados impressos (28 de 28
// certas no lote do Carlos). A chave, o CNPJ e a linha do boleto só valem com o dígito verificador certo.

/** O que o Claude leu impresso na página ('' ou 0 = não tem). */
export interface ImpressoDoPapel {
  tipo: TipoDoPapel;
  chave: string;
  linha: string;
  cnpj: string;
  emitente: string;
  numero: string;
  valor: number;
  emissao: string;
  vencimento: string;
  referencia: string;
}

const TIPOS: readonly TipoDoPapel[] = ['NF-e', 'CT-e', 'MDF-e', 'NFS-e', 'Conta', 'Boleto', 'Outro'];
const MODELOS = ['55', '57', '58', '62', '65', '66', '67'];

/** A linha digitável com os dígitos dos três primeiros campos certos (módulo 10). */
function linhaCerta(d: string): boolean {
  if (d.length !== 47) return false;
  const campo = (ini: number, n: number) => {
    let soma = 0;
    for (let i = n - 1, peso = 2; i >= 0; i--, peso = 3 - peso) { const x = Number(d[ini + i]) * peso; soma += x > 9 ? x - 9 : x; }
    return (10 - (soma % 10)) % 10 === Number(d[ini + n]);
  };
  return campo(0, 9) && campo(10, 10) && campo(21, 10);
}

/** Os dados impressos da resposta do Claude; null = não veio (o robô de antes, que só lia a anotação). */
export function impressoDaResposta(saida: string): ImpressoDoPapel | null {
  const m = /\{[\s\S]*\}/.exec(String(saida || ''));
  if (!m) return null;
  let o: Record<string, unknown>;
  try { o = JSON.parse(m[0]) as Record<string, unknown>; } catch { return null; }
  const tipo = TIPOS.find(t => t === o.tipo);
  if (!tipo) return null;
  const txt = (v: unknown) => texto(typeof v === 'number' ? String(v) : v);
  const chave = limparChave(txt(o.chave));
  const linha = soDigitos(txt(o.linha));
  const doc = limparDocumento(txt(o.cnpj));
  const valor = typeof o.valor === 'number' ? o.valor : 0;
  const referencia = txt(o.referencia);
  return {
    tipo,
    chave: chave.length === 44 && MODELOS.includes(chave.slice(20, 22)) && chaveValida(chave) ? chave : '',
    linha: linhaCerta(linha) ? linha : '',
    cnpj: (ehCnpj(doc) && cnpjValido(doc)) || (doc.length === 11 && cpfValido(doc)) ? doc : '',
    emitente: txt(o.emitente).slice(0, 80),
    numero: txt(o.numero).slice(0, 30),
    valor: valor > 0 ? Math.round(valor * 100) / 100 : 0,
    emissao: dataDaCelula(txt(o.emissao)),
    vencimento: dataDaCelula(txt(o.vencimento)),
    referencia: /^20\d\d-(0[1-9]|1[0-2])$/.test(referencia) ? referencia : '',
  };
}

/** A página lida pelo OCR, com o que o Claude leu na frente (o que ele não achou fica o do OCR). */
export function completarPagina<P extends PaginaLida>(p: P, i: ImpressoDoPapel | null | undefined, produtor = ''): P {
  if (!i) return p;
  const chave = i.chave || p.chave;
  const modelo = chave.slice(20, 22);
  const tipo: TipoDoPapel = !chave ? i.tipo : modelo === '58' ? 'MDF-e' : ['62', '66'].includes(modelo) ? 'Conta' : partesDaChave(chave).cte ? 'CT-e' : 'NF-e';
  const daChave = chave ? partesDaChave(chave).cnpj : '';
  const doLido = i.cnpj && i.cnpj !== limparDocumento(produtor) ? i.cnpj : '';
  const linha = i.linha || p.linha;
  const doBoleto = linha.length === 47;
  return {
    ...p, tipo, chave,
    referencias: [...new Set([...p.referencias, ...(p.chave && p.chave !== chave ? [p.chave] : [])])].filter(k => k !== chave),
    documentos: [...new Set([daChave, doLido, ...p.documentos].filter(Boolean))],
    numero: chave ? String(Number(chave.slice(25, 34))) : i.numero || p.numero,
    valor: (doBoleto && Number(linha.slice(37)) / 100) || i.valor || p.valor,
    emissao: i.emissao || p.emissao,
    vencimento: tipo === 'Boleto' || tipo === 'Conta' ? i.vencimento || (doBoleto ? vencimentoDoFator(Number(linha.slice(33, 37))) : '') || p.vencimento : '',
    linha,
    referencia: tipo === 'Conta' ? i.referencia || p.referencia : '',
    emitente: p.emitente || i.emitente,
  };
}
