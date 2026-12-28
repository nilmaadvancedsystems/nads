// Os papéis do produtor no LCDPR (09/12/2026: "quero que suba para o nads e confronte as notas la"; "tem notas que nao tem
// nada e tem no boleto"). O cliente manda as notas, os boletos e os recibos em papel, com o dia e o banco escritos à mão;
// o escritório digitaliza tudo num PDF só (a Brother puxa as folhas) e o nads lê cada página: a chave da NF-e/CT-e (o
// código de barras ou os 44 números), o tipo, o CNPJ de quem emitiu, o número, o valor e, no boleto, o vencimento e o
// valor pela linha digitável. Depois confronta com o que veio do SIEG: a nota que bate (falta só marcar o pagamento, com
// a página ao lado), a que já foi marcada, a que só está no papel (NFS-e, nota avulsa, boleto sem nota: lançar à mão) e
// as do SIEG que não vieram no papel. O boleto vai junto da nota dele (o mesmo CNPJ e o mesmo valor, ou o número da nota
// no boleto): o "PG Sicoob" às vezes está só nele. Puro: o desenho da página, o código de barras e o OCR são da tela.
import { cnpjsComLetrasNoTexto, ehCnpj, limparChave, limparDocumento } from '../formatos';
import { soDigitos } from './classificar';
import { cnpjValido } from './historicos';
import { chaveValida, dataDaNota, lancamentoDaChave, partesDaChave } from './pagamento';
import { dataDaCelula, numeroDaCelula } from './relatorios';
import type { Lancamento } from './tipos';

/**
 * o MDF-e (o manifesto da viagem) não é nota: vai junto do CT-e que ele cita. A Conta é a de consumo (a luz da Cemig, a
 * NF3-e; o telefone, a NFCom; a água): não vem no SIEG, é lançada à mão.
 */
export type TipoDoPapel = 'NF-e' | 'CT-e' | 'MDF-e' | 'NFS-e' | 'Conta' | 'Boleto' | 'Outro';

/** O que foi lido de uma página digitalizada. */
export interface PaginaLida {
  /** o arquivo e a página dele (a partir de 1) */
  arquivo: string;
  pagina: number;
  tipo: TipoDoPapel;
  /** a chave da NF-e/CT-e/MDF-e da própria página ('' sem) */
  chave: string;
  /** as outras chaves escritas na página (o CT-e que o MDF-e leva, a NF-e de origem do CT-e) */
  referencias: string[];
  /** os CNPJs e CPFs da página (só os dígitos), menos o do produtor, na ordem em que aparecem */
  documentos: string[];
  /** o número do documento como está no papel ('' sem) */
  numero: string;
  /** o valor do documento (0 = não achou) */
  valor: number;
  /** aaaa-mm-dd ('' sem) */
  emissao: string;
  /** o vencimento do boleto, aaaa-mm-dd ('' sem) */
  vencimento: string;
  /** a linha digitável do boleto, só os dígitos ('' sem): o mesmo boleto em duas páginas é um só */
  linha: string;
  /** o mês de referência da conta de consumo, aaaa-mm ('' sem): a data do lançamento dela (o dono, 09/12/2026) */
  referencia: string;
  /** o nome de quem emitiu, quando o nads sabe (a Cemig) */
  emitente: string;
}

const MESES_ABREVIADOS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

/** O mês de referência da conta ("REFERENTE A: OUT/2026", "MÊS/ANO 10/2026", "REF. OUT/26"), aaaa-mm; '' sem. */
export function referenciaDoTexto(texto: string): string {
  const t = normal(texto);
  for (const r of ['REFERENTE A', 'MES DE REFERENCIA', 'MES REFERENCIA', 'REFERENCIA', 'MES/ANO', 'REF.', 'REF:']) {
    for (let i = t.indexOf(r); i >= 0; i = t.indexOf(r, i + 1)) {
      const resto = t.slice(i + r.length, i + r.length + 40);
      const nome = /\b(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)[A-Z]*\.?\s*[/\-.]?\s*(\d{4}|\d{2})(?!\d)/.exec(resto);
      if (nome) return (nome[2].length === 2 ? '20' + nome[2] : nome[2]) + '-' + String(MESES_ABREVIADOS.indexOf(nome[1]) + 1).padStart(2, '0');
      const num = /(?<![\d/])(0[1-9]|1[0-2])\s*\/\s*(20\d{2})(?![\d/])/.exec(resto);
      if (num) return num[2] + '-' + num[1];
    }
  }
  return '';
}

/** O último dia do mês (aaaa-mm → aaaa-mm-dd): a data do lançamento da conta de consumo. */
export function ultimoDiaDoMes(mes: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(mes || '');
  if (!m) return '';
  return mes + '-' + String(new Date(Date.UTC(+m[1], +m[2], 0)).getUTCDate()).padStart(2, '0');
}

// ---------- o texto ----------

/** maiúsculas sem acento, e o "Nº"/"N°"/"Nro" como "N " (o OCR troca um pelo outro) */
const normal = (s: string) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\bN\s*[º°O]\.?\s/g, 'N ').replace(/\bNRO\.?\s/g, 'N ');

/** dinheiro escrito "1.234,56" */
const DINHEIRO = /(?<![\d,.])(\d{1,3}(?:\.\d{3})*,\d{2})(?![\d])/g;
/** dd/mm/aaaa */
const DATA = /(?<!\d)(\d{2})\/(\d{2})\/(\d{4})(?!\d)/g;

/**
 * O valor de algum dos rótulos (na ordem deles): o que vem logo depois do rótulo na mesma linha; senão, o da linha de
 * baixo na coluna do rótulo (a DANFE põe os rótulos numa linha e os valores na outra: "VALOR TOTAL DA NOTA" é a última
 * coluna, e o primeiro número da linha é o frete ou o desconto); senão, o primeiro até `alcance` letras depois.
 */
function valorDepois(t: string, rotulos: readonly string[], alcance = 160): number {
  const linhas = t.split('\n');
  for (const r of rotulos) {
    for (let n = 0; n < linhas.length; n++) {
      const l = linhas[n];
      for (let i = l.indexOf(r); i >= 0; i = l.indexOf(r, i + 1)) {
        const logo = /^[\s:.R$]*(\d{1,3}(?:\.\d{3})*,\d{2})(?!\d)/.exec(l.slice(i + r.length));
        if (logo && numeroDaCelula(logo[1]) > 0) return numeroDaCelula(logo[1]);
        const baixo = linhas.slice(n + 1, n + 3).find(x => /\d,\d{2}/.test(x));
        if (!baixo) continue;
        const centro = (i + r.length / 2) / Math.max(1, l.length);
        let melhor = 0, distancia = Infinity;
        for (const m of baixo.matchAll(DINHEIRO)) {
          const v = numeroDaCelula(m[1]);
          const d = Math.abs(((m.index ?? 0) + m[1].length / 2) / Math.max(1, baixo.length) - centro);
          if (v > 0 && d < distancia) { melhor = v; distancia = d; }
        }
        if (melhor) return melhor;
      }
    }
  }
  for (const r of rotulos) {
    for (let i = t.indexOf(r); i >= 0; i = t.indexOf(r, i + 1)) {
      for (const m of t.slice(i + r.length, i + r.length + alcance).matchAll(DINHEIRO)) {
        const v = numeroDaCelula(m[1]);
        if (v > 0) return v;
      }
    }
  }
  return 0;
}

/** A primeira data depois de algum dos rótulos. */
function dataDepois(t: string, rotulos: readonly string[], alcance = 160): string {
  for (const r of rotulos) {
    const i = t.indexOf(r);
    if (i < 0) continue;
    for (const m of t.slice(i + r.length, i + r.length + alcance).matchAll(DATA)) {
      const d = dataDaCelula(m[1] + '/' + m[2] + '/' + m[3]);
      if (d) return d;
    }
  }
  return '';
}

/** O primeiro número (com a barra do ano, "2401/2026") depois de algum dos rótulos; a data e o CNPJ não contam. */
function numeroDepois(t: string, rotulos: readonly string[], alcance = 120): string {
  for (const r of rotulos) {
    const i = t.indexOf(r);
    if (i < 0) continue;
    let resto = t.slice(i + r.length, i + r.length + alcance).replace(DATA, ' ').replace(/\d{2}\.?\d{3}\.?\d{3}\/\d{4}-?\d{2}/g, ' ');
    for (const c of cnpjsComLetrasNoTexto(resto).reverse()) resto = resto.slice(0, c.inicio) + ' ' + resto.slice(c.fim);
    // o da DANFE vem com os pontos ("000.001.490")
    const m = /(?<![\d,.])(\d{1,3}(?:\.\d{3})+|\d{1,15})(\/\d{4})?(?![\d,.])/.exec(resto);
    if (m) return m[1].replace(/\./g, '') + (m[2] || '');
  }
  return '';
}

export function cpfValido(v: string): boolean {
  const d = soDigitos(v);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const dv = (n: number) => { const r = (Array.from(d.slice(0, n)).reduce((t, x, i) => t + Number(x) * (n + 1 - i), 0) * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

/** Os CNPJs (escritos com ou sem a pontuação) e os CPFs pontuados da página, válidos, sem repetir. */
export function documentosDoTexto(texto: string): string[] {
  const saida: string[] = [];
  const por = (d: string) => { if (!saida.includes(d)) saida.push(d); };
  // os de número e os com letras, na ordem em que aparecem (o primeiro é o candidato a emitente)
  const achados = cnpjsComLetrasNoTexto(String(texto || '')).map(c => ({ d: c.cnpj, inicio: c.inicio }));
  for (const m of String(texto || '').matchAll(/(?<![\d])(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2}|\d{14})(?![\d])/g)) {
    const d = soDigitos(m[1]);
    if (d.length === 14 ? cnpjValido(d) : cpfValido(d)) achados.push({ d, inicio: m.index });
  }
  for (const a of achados.sort((x, y) => x.inicio - y.inicio)) por(a.d);
  // o OCR troca o ponto pela vírgula e gruda o que vem depois ("18,460.972/0008-091E:"): o dígito verificador decide
  for (const m of String(texto || '').matchAll(/(?<![\d])(\d{2}[.,]\s?\d{3}[.,]\s?\d{3}\s?\/\s?\d{4}\s?-\s?\d{2})/g)) {
    const d = soDigitos(m[1]);
    if (cnpjValido(d)) por(d);
  }
  return saida;
}

/** As UFs do IBGE que começam uma chave (11 a 53). */
const UF_DA_CHAVE = /^(1[1-7]|2[1-9]|3[1-35]|4[1-3]|5[0-3])$/;

/**
 * As chaves de NF-e/CT-e escritas no texto (a DANFE imprime os 44 números em grupos de 4 embaixo do código de barras; o
 * OCR põe espaço onde quer). Só a que tem o dígito certo, a UF, o mês e o modelo (55, 57, 65, 67, o 58 do MDF-e, o 66 da
 * conta de luz e o 62 da de telefone).
 */
export function chavesDoTexto(texto: string): string[] {
  const saida: string[] = [];
  const procurar = (d: string) => {
    for (let i = 0; i + 44 <= d.length; i++) {
      const k = d.slice(i, i + 44);
      const mes = Number(k.slice(4, 6));
      if (UF_DA_CHAVE.test(k.slice(0, 2)) && mes >= 1 && mes <= 12 && ['55', '57', '58', '62', '65', '66', '67'].includes(k.slice(20, 22)) && chaveValida(k) && !saida.includes(k)) saida.push(k);
    }
  };
  // há DANFE que escreve a chave com os traços e a barra do CNPJ ("31-2610-64.382.120/0001-83-55-001-000.196.187-…")
  const SEQUENCIA = /\d[\d .\-/]{10,100}\d/g;
  for (const m of String(texto || '').matchAll(SEQUENCIA)) if (m[0].length >= 44) procurar(m[0].replace(/\D/g, ''));
  // a chave partida em duas linhas (o OCR lê o DACTE em colunas e às vezes põe a 2ª metade antes da 1ª): as sequências de
  // linhas vizinhas juntas, nas duas ordens; o dígito verificador não deixa juntar o que não é
  const linhas = String(texto || '').split('\n').map(l => [...l.matchAll(SEQUENCIA)].map(m => m[0].replace(/\D/g, '')).filter(d => d.length >= 12));
  for (let i = 0; i + 1 < linhas.length; i++) {
    for (const a of linhas[i]) for (const b of linhas[i + 1]) { procurar(a + b); procurar(b + a); }
  }
  // a chave com letras no CNPJ do emissor (posições 7 a 18), inteira ou em grupos
  const COM_LETRAS = /(?<![A-Z\d])(?=(\d(?:[\s.\-/]*\d){5}(?:[\s.\-/]*[A-Z\d]){12}(?:[\s.\-/]*\d){26}))/g;
  for (const m of String(texto || '').toUpperCase().matchAll(COM_LETRAS)) {
    const k = m[1].replace(/[^A-Z\d]/g, '');
    if (/[A-Z]/.test(k)) procurar(k);
  }
  return saida;
}

/** O dia do fator de vencimento do boleto: desde 22/02/2025 o fator recomeçou em 1000; 0 = sem vencimento. */
export function vencimentoDoFator(fator: number): string {
  if (!fator) return '';
  const base = Date.UTC(2025, 1, 22) + (fator - 1000) * 864e5;
  return new Date(base).toISOString().slice(0, 10);
}

/** A linha digitável do boleto bancário (47 números): os dígitos, o vencimento e o valor. null sem. */
export function linhaDoBoleto(texto: string): { linha: string; vencimento: string; valor: number } | null {
  const m = /(?<!\d)(\d{5})[.\s]?(\d{5})\s+(\d{5})[.\s]?(\d{6})\s+(\d{5})[.\s]?(\d{6})\s+(\d)\s+(\d{4})(\d{10})(?!\d)/.exec(String(texto || ''));
  if (!m) return null;
  return { linha: m.slice(1).join(''), vencimento: vencimentoDoFator(Number(m[8])), valor: Number(m[9]) / 100 };
}

/**
 * A linha da conta de consumo (o código de arrecadação: 48 números em 4 blocos de 11 + o dígito, começa com 8): o valor
 * (quando o 3º número diz que é em reais: 6 ou 8). null sem.
 */
export function linhaDaConta(texto: string): { linha: string; valor: number } | null {
  const m = /(?<!\d)(8\d{10})[\s-]*\d\s+(\d{11})[\s-]*\d\s+(\d{11})[\s-]*\d\s+(\d{11})[\s-]*\d(?!\d)/.exec(String(texto || ''));
  if (!m) return null;
  const codigo = m[1] + m[2] + m[3] + m[4];
  return { linha: codigo, valor: ['6', '8'].includes(codigo[2]) ? Number(codigo.slice(4, 15)) / 100 : 0 };
}

const ROTULOS_DO_VALOR: Record<TipoDoPapel, readonly string[]> = {
  'NF-e': ['VALOR TOTAL DA NOTA', 'VR.TOTAL DA NOTA', 'VR. TOTAL DA NOTA', 'V. TOTAL DA NOTA', 'VALOR TOTAL'],
  'CT-e': ['VALOR TOTAL DO SERVICO', 'VALOR A RECEBER', 'VALOR TOTAL DA PRESTACAO'],
  'MDF-e': [],
  Conta: ['TOTAL A PAGAR', 'VALOR A PAGAR', 'VALOR TOTAL', 'TOTAL'],
  'NFS-e': ['VALOR LIQUIDO DA NFS-E', 'VALOR LIQUIDO', 'VALOR TOTAL DA NFS-E', 'VALOR DO SERVICO', 'VALOR SERVICO', 'VALOR DOS SERVICOS', 'VALOR TOTAL'],
  Boleto: ['VALOR DO DOCUMENTO', 'VALOR DOCUMENTO', 'VALOR COBRADO', 'VALOR'],
  Outro: ['VALOR TOTAL', 'TOTAL A PAGAR', 'VALOR PAGO', 'TOTAL', 'VALOR'],
};

/**
 * Lê o texto de uma página (o do OCR, ou o do PDF quando ele tem texto) e os códigos de barras que a tela achou nela.
 * produtor: o CPF/CNPJ do dono das notas (não é o fornecedor).
 */
export function lerPagina(texto: string, o: { arquivo: string; pagina: number; produtor?: string; codigos?: readonly string[] }): PaginaLida {
  const t = normal(texto);
  const modelo = (k: string) => k.slice(20, 22);
  const lidas = [...new Set([...(o.codigos || []).map(c => limparChave(c)).filter(c => c.length === 44 && chaveValida(c)), ...chavesDoTexto(texto)])];
  // a chave da própria página: o modelo do papel (o DACTE também escreve a chave da NF-e de origem; o DAMDFE, a do CT-e)
  const preferidos = /\bDAMDFE\b|MANIFESTO ELETRONICO/.test(t) ? ['58'] : /\bDACTE\b|CONHECIMENTO DE TRANSPORTE/.test(t) ? ['57', '67'] : ['55', '65', '57', '67'];
  // o DACTE sem a chave do próprio CT-e lida não pega a chave da NF-e de origem (ela também está no texto): a página fica sem
  // chave e acha o CT-e pelo número e o CNPJ (11/12/2026: o CT-e 990 caiu na NF-e da Belocal, com o valor dela)
  const ehDacte = /\bDACTE\b|CONHECIMENTO DE TRANSPORTE/.test(t);
  const chave = lidas.find(k => preferidos.includes(modelo(k))) || (ehDacte ? '' : lidas.find(k => modelo(k) !== '58') || lidas[0] || '');
  const referencias = lidas.filter(k => k !== chave);
  const produtor = limparDocumento(o.produtor || '');
  const documentos = documentosDoTexto(texto).filter(d => d !== produtor);
  const boleto = linhaDoBoleto(texto);
  const conta = linhaDaConta(texto);
  const ehServico = /NFS-?E|NOTA FISCAL DE SERVICO|NOTA FISCAL AVULSA|DANFSE/.test(t);
  const tipo: TipoDoPapel = chave ? (modelo(chave) === '58' ? 'MDF-e' : ['62', '66'].includes(modelo(chave)) ? 'Conta' : partesDaChave(chave).cte ? 'CT-e' : 'NF-e')
    // o título do DACTE às vezes sai ilegível no OCR: o "Conhecimento" sozinho basta (a NFS-e de transporte não tem)
    : /\bDACTE\b|CONHECIMENTO/.test(t) && !ehServico ? 'CT-e'
    : /\bDANFE\b|NOTA FISCAL ELETRONICA/.test(t) && !ehServico ? 'NF-e'
    : ehServico ? 'NFS-e'
    : conta || /\bCEMIG\b|ENERGIA ELETRICA|\bNF3-?E\b|\bNFCOM\b|COPASA|CONTA DE (LUZ|ENERGIA|AGUA)/.test(t) ? 'Conta'
    : boleto || /LOCAL DE PAGAMENTO|NOSSO NUMERO|FICHA DE COMPENSACAO|LINHA DIGITAVEL/.test(t) ? 'Boleto'
    : 'Outro';
  const fornecedor = chave ? partesDaChave(chave).cnpj : '';
  const numero = chave ? String(Number(chave.slice(25, 34)))
    : tipo === 'Boleto' ? numeroDepois(t, ['N DOCUMENTO', 'NUMERO DO DOCUMENTO', 'N DO DOCUMENTO', 'NO DOCUMENTO', 'DOCUMENTO'])
    // a DANFE e o DACTE sem a chave lida: o "Nº 000.001.490" (o CNPJ e o número acham a nota do SIEG)
    // (um número de um algarismo é a série ou o "1 - SAÍDA", não o da nota)
    : tipo === 'NF-e' || tipo === 'CT-e' ? numeroDepois(t, ['N ', 'NUMERO']).replace(/^0+(?=\d)/, '').replace(/^\d$/, '')
    : numeroDepois(t, ['NUMERO DA NFS-E', 'N NOTA:', 'N NOTA', 'N DA NOTA FISCAL', 'NUMERO DA NOTA', 'NUMERO DA NFSE', 'N DA NFS-E']);
  return {
    arquivo: o.arquivo, pagina: o.pagina, tipo, chave, referencias,
    documentos: fornecedor ? [fornecedor, ...documentos.filter(d => d !== fornecedor)] : documentos,
    numero,
    valor: boleto?.valor || conta?.valor || valorDepois(t, ROTULOS_DO_VALOR[tipo]),
    emissao: dataDepois(t, ['DATA DE EMISSAO', 'DATA DA EMISSAO', 'DATA E HORA DA EMISSAO DA NFS-E', 'DATA E HORA DE EMISSAO', 'EMITIDO EM', 'DATA DOCUMENTO', 'EMISSAO']),
    vencimento: boleto?.vencimento || (tipo === 'Boleto' || tipo === 'Conta' ? dataDepois(t, ['VENCIMENTO']) : ''),
    linha: boleto?.linha || conta?.linha || '',
    referencia: tipo === 'Conta' ? referenciaDoTexto(texto) : '',
    emitente: /\bCEMIG\b/.test(t) ? 'CEMIG DISTRIBUICAO S.A.' : '',
  };
}

/** O número curto da NFS-e nacional ("2600000000407" → "407"): o ano na frente e os zeros não contam. */
export function numeroCurto(numero: string): string {
  const n = String(numero || '').split('/')[0].replace(/\D/g, '');
  const sem = n.length >= 13 && /^2\d/.test(n) ? n.slice(2) : n;
  return sem.replace(/^0+/, '') || (n ? '0' : '');
}

// ---------- o confronto ----------

export type SituacaoDoPapel =
  /** a nota do SIEG achada, falta marcar o pagamento */
  | 'bate'
  /** a nota achada já tem o pagamento marcado */
  | 'marcada'
  /** a NF-e/CT-e não está nos meses abertos (puxar o mês do SIEG) */
  | 'foraDoSieg'
  /** o papel sem nota no SIEG (NFS-e, nota avulsa, boleto, recibo): lançar à mão */
  | 'soNoPapel'
  /** a página que não deu para ler (em branco, folha pequena): passar de novo */
  | 'semLeitura';

/** Um documento do papel: as páginas dele (repetidas também), os boletos que pagam ele e o lançamento achado. */
export interface DocumentoDoPapel {
  /** a chave, a linha do boleto ou o arquivo e a página: não muda entre as leituras */
  id: string;
  tipo: TipoDoPapel;
  chave: string;
  /** o CNPJ/CPF de quem emitiu ('' sem) */
  documento: string;
  numero: string;
  valor: number;
  emissao: string;
  /** o vencimento do boleto dele (o dia do pagamento quando o papel não diz) */
  vencimento: string;
  /** as páginas do próprio documento (a mesma folha passada duas vezes fica junto) */
  paginas: PaginaLida[];
  /** as páginas que vão junto: os boletos dele, o MDF-e e o CIOT do frete */
  boletos: PaginaLida[];
  /**
   * as parcelas que os boletos dele sugerem (dois ou mais boletos diferentes: a nota foi paga em vários dias), na ordem do
   * vencimento; vazio com um boleto só
   */
  parcelas: ParcelaDoPapel[];
  lancamento: Lancamento | null;
  situacao: SituacaoDoPapel;
}

/** Uma parcela sugerida por um boleto da nota: o valor, o vencimento e a página. */
export interface ParcelaDoPapel { valor: number; vencimento: string; numero: string; pagina: PaginaLida }

/** Os boletos diferentes (pela linha digitável; sem ela, pelo número, o valor e o vencimento), na ordem do vencimento; com menos de dois, nenhum. */
export function parcelasDosBoletos(boletos: readonly PaginaLida[]): ParcelaDoPapel[] {
  const vistos = new Set<string>();
  const saida: ParcelaDoPapel[] = [];
  for (const b of boletos) {
    if (b.tipo !== 'Boleto') continue;
    const k = b.linha || [b.numero, b.valor, b.vencimento].join('|');
    if (vistos.has(k)) continue;
    vistos.add(k);
    saida.push({ valor: b.valor, vencimento: b.vencimento, numero: b.numero, pagina: b });
  }
  saida.sort((a, b) => (a.vencimento || '9').localeCompare(b.vencimento || '9'));
  return saida.length >= 2 ? saida : [];
}

export interface ConfrontoDosPapeis {
  documentos: DocumentoDoPapel[];
  /** as notas do SIEG dos meses dos papéis que ainda não têm pagamento e não vieram no papel */
  soNoSieg: Lancamento[];
  /** os meses que precisam ser puxados do SIEG (a nota do papel é de um mês que não está aberto) */
  mesesParaPuxar: string[];
}

const mesmoValor = (a: number, b: number) => a > 0 && b > 0 && Math.abs(a - b) < 0.005;

/** O lançamento sem chave (o à mão, o da NFS-e) pelo CNPJ e o número: algum dos CNPJs da folha (o OCR não sabe qual é o do emitente). */
function lancamentoDoNumero(docs: readonly string[], numero: string, lancs: readonly Lancamento[]): Lancamento | null {
  const n = numeroCurto(numero);
  if (!docs.length || !n) return null;
  return lancs.find(l => docs.includes(limparDocumento(l.cnpj)) && numeroCurto(l.documento) === n) || null;
}

/** A nota com chave lançada à mão: o lançamento à mão não leva a chave, só o CNPJ de quem emitiu e o número (11/12/2026: a nota lançada à mão continuava em "Só no papel" quando a página não tinha o valor lido). */
function lancamentoAMaoDaChave(chave: string, lancs: readonly Lancamento[]): Lancamento | null {
  const p = partesDaChave(chave);
  return lancs.find(l => l.origem === 'Manual' && !l.chave && limparDocumento(l.cnpj) === p.cnpj && numeroCurto(l.documento) === numeroCurto(p.documento)) || null;
}

/** Todos os CNPJs/CPFs das folhas do documento (o primeiro pode ser o do destinatário, não o do emitente). */
const documentosDe = (d: Pick<DocumentoDoPapel, 'documento' | 'paginas'>): string[] => [...new Set([d.documento, ...d.paginas.flatMap(p => p.documentos)].filter(Boolean))];

/** A situação pelo lançamento achado (o lançado à mão já nasce com o dia e o banco do pagamento). */
const situacaoDe = (l: Lancamento | null, semEle: SituacaoDoPapel): SituacaoDoPapel => (l ? (l.emissao || l.origem === 'Manual' ? 'marcada' : 'bate') : semEle);

/**
 * Confronta as páginas lidas com os lançamentos dos meses abertos. mesesAbertos: os meses cujos lançamentos vieram em
 * `lancs` (a nota de outro mês não é "fora do SIEG", é "puxar o mês").
 */
export function confrontarPapeis(paginas: readonly PaginaLida[], lancs: readonly Lancamento[], mesesAbertos: readonly string[] = []): ConfrontoDosPapeis {
  const docs: DocumentoDoPapel[] = [];
  const novo = (p: PaginaLida, id: string): DocumentoDoPapel => {
    const d: DocumentoDoPapel = { id, tipo: p.tipo, chave: p.chave, documento: p.documentos[0] || '', numero: p.numero, valor: p.valor, emissao: p.emissao, vencimento: p.tipo === 'Conta' ? p.vencimento : '', paginas: [p], boletos: [], parcelas: [], lancamento: null, situacao: 'soNoPapel' };
    docs.push(d);
    return d;
  };
  const boletos: PaginaLida[] = [];
  const manifestos: PaginaLida[] = [];
  const vazias: PaginaLida[] = [];

  for (const p of paginas) {
    if (p.tipo === 'Boleto') { boletos.push(p); continue; }
    if (p.tipo === 'MDF-e') { manifestos.push(p); continue; }
    if (p.chave) {
      const ja = docs.find(d => d.chave === p.chave);
      if (ja) { ja.paginas.push(p); if (!ja.valor) ja.valor = p.valor; continue; }
      novo(p, p.chave);
      continue;
    }
    if (p.tipo === 'Outro' && !p.documentos.length && !p.valor) { vazias.push(p); continue; }
    // a mesma NFS-e passada duas vezes: o mesmo emitente e o mesmo número
    const ja = p.numero && p.documentos[0] ? docs.find(d => !d.chave && d.documento === p.documentos[0] && numeroCurto(d.numero) === numeroCurto(p.numero)) : undefined;
    if (ja) { ja.paginas.push(p); if (!ja.valor) ja.valor = p.valor; continue; }
    novo(p, p.arquivo + '#' + p.pagina);
  }

  // o MDF-e vai junto do CT-e que ele leva; sem a folha do CT-e, é por ele que o CT-e é achado
  for (const p of manifestos) {
    const leva = p.referencias.filter(k => k.slice(20, 22) !== '58');
    const dono = docs.find(d => !!d.chave && leva.includes(d.chave));
    // sem a chave do CT-e lida: o CT-e do mesmo transportador no papel (um só)
    const transportador = p.chave ? partesDaChave(p.chave).cnpj : p.documentos[0] || '';
    const doMesmo = leva.length ? [] : docs.filter(d => d.tipo === 'CT-e' && !!transportador && documentosDe(d).includes(transportador));
    const destino = dono || (doMesmo.length === 1 ? doMesmo[0] : undefined);
    if (destino) { destino.boletos.push(p); continue; }
    if (!leva.length) { vazias.push(p); continue; }
    const k = leva[0];
    const ja = docs.find(d => d.chave === k);
    if (ja) { ja.paginas.push(p); continue; }
    // a folha do CT-e está no papel, mas a chave dela não foi lida (um dígito borrado): o número e o CNPJ juntam as duas
    const ref = partesDaChave(k);
    // (o mesmo tipo e o mesmo número; com mais de um, o que tem o CNPJ da chave)
    const doNumero = docs.filter(d => !d.chave && (d.tipo === 'CT-e' || d.tipo === 'NF-e') && (d.tipo === 'CT-e') === ref.cte && numeroCurto(d.numero) === ref.numero);
    const comCnpj = doNumero.filter(d => documentosDe(d).includes(ref.cnpj));
    const semChave = doNumero.length === 1 ? doNumero : comCnpj;
    if (semChave.length === 1) {
      Object.assign(semChave[0], { chave: k, documento: ref.cnpj });
      semChave[0].boletos.push(p);
      continue;
    }
    const d = novo({ ...p, tipo: partesDaChave(k).cte ? 'CT-e' : 'NF-e', chave: k, numero: partesDaChave(k).numero, documentos: [partesDaChave(k).cnpj] }, k);
    d.paginas = [p];
  }

  // o lançamento de cada documento
  for (const d of docs) {
    if (d.chave && d.tipo !== 'Conta') {
      d.lancamento = lancamentoDaChave(d.chave, lancs) || lancamentoAMaoDaChave(d.chave, lancs);
      // não achou: o mês fechado é "puxar do SIEG"; no mês aberto, o SIEG não trouxe (a nota avulsa, por exemplo)
      d.situacao = situacaoDe(d.lancamento, mesesAbertos.includes(partesDaChave(d.chave).mes) ? 'soNoPapel' : 'foraDoSieg');
    } else {
      const cnpjs = documentosDe(d);
      // a NFS-e não vem do SIEG: o mesmo número numa NF-e/CT-e de outro valor é outro documento (28/12/2026)
      d.lancamento = lancamentoDoNumero(cnpjs, d.numero, d.tipo === 'NFS-e' ? lancs.filter(l => l.origem === 'Manual' || mesmoValor(l.valor, d.valor)) : lancs);
      const ehNota = d.tipo === 'NF-e' || d.tipo === 'CT-e';
      // a nota sem a chave e sem o número lidos: o CNPJ e o valor (uma só)
      if (!d.lancamento && ehNota && cnpjs.length && d.valor) {
        const mesmos = lancs.filter(l => cnpjs.includes(limparDocumento(l.cnpj)) && mesmoValor(l.valor, d.valor));
        if (mesmos.length === 1) d.lancamento = mesmos[0];
      }
      // a conta de consumo já lançada: o CNPJ, o valor e o mês de referência (o lançamento vai no último dia dele)
      if (!d.lancamento && d.tipo === 'Conta' && cnpjs.length && d.valor) {
        const ref = d.paginas.map(p => p.referencia).find(Boolean) || '';
        d.lancamento = lancs.find(l => cnpjs.includes(limparDocumento(l.cnpj)) && mesmoValor(l.valor, d.valor) && (!ref || (l.data || '').startsWith(ref))) || null;
      }
      // o emitente é o do lançamento achado (o primeiro CNPJ da folha pode ser o do destinatário)
      if (d.lancamento && limparDocumento(d.lancamento.cnpj)) d.documento = limparDocumento(d.lancamento.cnpj);
      // a NF-e/CT-e sem a chave, de um mês que não foi puxado (ou sem a data lida): puxar o mês. A NF-e e o CT-e vêm do SIEG
      const mes = (d.emissao || '').slice(0, 7);
      d.situacao = situacaoDe(d.lancamento, ehNota && (!mes || !mesesAbertos.includes(mes)) ? 'foraDoSieg' : 'soNoPapel');
    }
    if (d.lancamento) {
      // a nota achada pela chave: o valor é o do SIEG (o do papel pode ter saído errado); a parcela tem o valor só dela
      if (!d.valor || (d.chave && d.tipo !== 'Conta' && d.lancamento.valor > 0 && !d.lancamento.parcela)) d.valor = d.lancamento.valor;
      if (!d.emissao) d.emissao = dataDaNota(d.lancamento);
    }
  }

  // os boletos: o mesmo boleto duas vezes é um; vai para a nota dele (o CNPJ e o valor, ou o número da nota nele)
  const vistos = new Map<string, DocumentoDoPapel>();
  for (const b of boletos) {
    const repetido = b.linha ? vistos.get(b.linha) : undefined;
    if (repetido) { (repetido.tipo === 'Boleto' ? repetido.paginas : repetido.boletos).push(b); continue; }
    // o boleto que não deu para ler (sem linha, sem CNPJ e sem valor): passar de novo
    if (!b.linha && !b.documentos.length && !b.valor) { vazias.push(b); continue; }
    // o mesmo fornecedor: a raiz do CNPJ (a nota da filial 0002 e o boleto da matriz 0001 são da mesma empresa)
    const raiz = (x: string) => (ehCnpj(x) ? x.slice(0, 8) : x);
    const raizes = b.documentos.map(raiz);
    const doMesmo = (d: DocumentoDoPapel) => d.tipo !== 'Boleto' && documentosDe(d).some(x => raizes.includes(raiz(x)));
    const doFornecedor = docs.filter(doMesmo);
    const doValor = docs.filter(d => d.tipo !== 'Boleto' && mesmoValor(d.valor, b.valor) && d.boletos.every(x => x.tipo !== 'Boleto'));
    // a parcela: o valor menor que o da nota e a mesma data de emissão (o boleto de outra nota é de outro dia)
    const parcelaDe = (d: DocumentoDoPapel) => b.valor > 0 && d.valor > 0 && b.valor <= d.valor + 0.005 && (!b.emissao || !d.emissao || b.emissao === d.emissao);
    const temONumero = (d: DocumentoDoPapel) => { const n = numeroCurto(d.numero); return (!!b.numero && numeroCurto(b.numero) === n) || (n.length >= 3 && soDigitos(b.numero).includes(n)); };
    // no empate de valor, o número da nota decide; sem ele, a nota que ainda não tem boleto (28/12/2026: os dois boletos iam para a primeira)
    const dono = doFornecedor.find(d => mesmoValor(d.valor, b.valor) && temONumero(d))
      || doFornecedor.find(d => mesmoValor(d.valor, b.valor) && d.boletos.every(x => x.tipo !== 'Boleto'))
      || doFornecedor.find(d => !!b.numero && numeroCurto(b.numero) === numeroCurto(d.numero))
      // o número da nota dentro do número do boleto ("F59985/1" é a parcela 1 da 9985; "24758.862/2" da 24758862)
      || doFornecedor.find(d => { const n = numeroCurto(d.numero); return n.length >= 3 && soDigitos(b.numero).includes(n); })
      || doFornecedor.find(d => mesmoValor(d.valor, b.valor))
      || (doFornecedor.length === 1 && parcelaDe(doFornecedor[0]) ? doFornecedor[0] : undefined)
      // um valor que o OCR não leu (ou leu errado): a única nota do fornecedor no papel é a dele
      || (doFornecedor.length === 1 && (!doFornecedor[0].valor || !b.valor || !doFornecedor[0].lancamento) ? doFornecedor[0] : undefined)
      // o boleto sem o CNPJ lido: a única nota com o mesmo valor (que ainda não tem boleto)
      || (!b.documentos.length && doValor.length === 1 ? doValor[0] : undefined);
    if (dono) {
      dono.boletos.push(b);
      if (!dono.vencimento) dono.vencimento = b.vencimento;
      if (!dono.valor) dono.valor = b.valor;
      if (b.linha) vistos.set(b.linha, dono);
      continue;
    }
    // o boleto sem a nota no papel: talvez a nota esteja no SIEG (o mesmo CNPJ e o mesmo valor)
    const d = novo(b, b.linha || b.arquivo + '#' + b.pagina);
    d.vencimento = b.vencimento;
    const doValorNoSieg = lancs.filter(l => !!limparDocumento(l.cnpj) && b.documentos.includes(limparDocumento(l.cnpj)) && mesmoValor(l.valor, b.valor));
    // primeiro a nota sem pagamento, emitida até o vencimento e de nenhum outro papel: a do dia do boleto, ou a mais próxima
    // do vencimento; sem ela, a já paga continua valendo (28/12/2026)
    const deOutroPapel = new Set(docs.map(x => x.lancamento?.id));
    const abertas = doValorNoSieg.filter(l => situacaoDe(l, 'soNoPapel') === 'bate' && !deOutroPapel.has(l.id) && (!b.vencimento || l.data <= b.vencimento)).sort((a, z) => z.data.localeCompare(a.data));
    d.lancamento = abertas.find(l => l.data === b.emissao) || abertas[0] || doValorNoSieg.find(l => situacaoDe(l, 'soNoPapel') === 'marcada') || doValorNoSieg[0] || null;
    d.situacao = situacaoDe(d.lancamento, 'soNoPapel');
    if (b.linha) vistos.set(b.linha, d);
  }

  // a página solta (o CIOT do frete, o recibo) com o valor de uma nota vai junto dela
  for (const solto of docs.filter(d => d.tipo === 'Outro' && d.valor > 0 && !d.lancamento)) {
    const deles = documentosDe(solto);
    const donos = docs.filter(d => d !== solto && d.tipo !== 'Outro' && mesmoValor(d.valor, solto.valor) && (!deles.length || documentosDe(d).some(x => deles.includes(x))));
    if (donos.length !== 1) continue;
    donos[0].boletos.push(...solto.paginas);
    docs.splice(docs.indexOf(solto), 1);
  }

  for (const p of vazias) { const d = novo(p, p.arquivo + '#' + p.pagina); d.situacao = 'semLeitura'; }

  const usados = new Set(docs.map(d => d.lancamento?.id).filter((x): x is number => x != null));
  const mesesDosPapeis = new Set(docs.map(d => (d.chave ? partesDaChave(d.chave).mes : (d.emissao || '').slice(0, 7))).filter(Boolean));
  const soNoSieg = lancs.filter(l => (l.origem === 'NF' || l.origem === 'CTe') && !l.emissao && !usados.has(l.id) && mesesDosPapeis.has((l.data || '').slice(0, 7)));
  const mesesParaPuxar = [...new Set(docs.filter(d => d.situacao === 'foraDoSieg').map(d => (d.chave ? partesDaChave(d.chave).mes : d.emissao.slice(0, 7))).filter(Boolean))].filter(m => !mesesAbertos.includes(m)).sort();
  // as parcelas: os boletos diferentes do documento (o mesmo boleto passado duas vezes é um só)
  for (const d of docs) d.parcelas = parcelasDosBoletos(d.boletos);
  // a NF-e/CT-e que o OCR não leu (sem a chave e sem o número): a soma dos boletos dela é o valor de uma nota só do
  // mesmo CNPJ (a Ditrasa 9985: 2.207,77 + 2.207,77 + 2.207,78 = 6.623,32)
  const usadosAgora = new Set(docs.map(d => d.lancamento?.id).filter((x): x is number => x != null));
  for (const d of docs) {
    if (d.lancamento || (d.tipo !== 'NF-e' && d.tipo !== 'CT-e')) continue;
    const boletosDela = d.parcelas.length ? d.parcelas.map(p => p.valor) : d.boletos.filter(b => b.tipo === 'Boleto').map(b => b.valor);
    const soma = Math.round(boletosDela.reduce((t, v) => t + v, 0) * 100) / 100;
    const cnpjs = documentosDe(d);
    const doCnpj = lancs.filter(l => !usadosAgora.has(l.id) && cnpjs.includes(limparDocumento(l.cnpj)));
    // ou o número da nota dentro do número de um boleto dela ("F59985/1" → 9985), quando o OCR não leu os valores
    const numerosDosBoletos = d.boletos.filter(b => b.tipo === 'Boleto').map(b => soDigitos(b.numero)).filter(Boolean);
    const peloValor = doCnpj.filter(l => mesmoValor(l.valor, soma) || mesmoValor(l.valor, d.valor));
    const peloNumero = doCnpj.filter(l => { const n = numeroCurto(l.documento); return n.length >= 3 && numerosDosBoletos.some(x => x.includes(n)); });
    // as parcelas da mesma nota (já dividida) contam como uma
    const umaNota = (ls: Lancamento[]) => (ls.length && new Set(ls.map(l => l.origem + '|' + numeroCurto(l.documento) + '|' + limparDocumento(l.cnpj))).size === 1 ? [ls[0]] : ls);
    const iguais = umaNota(peloValor).length === 1 ? umaNota(peloValor) : umaNota(peloNumero);
    if (iguais.length !== 1) continue;
    d.lancamento = iguais[0];
    usadosAgora.add(iguais[0].id);
    d.documento = limparDocumento(iguais[0].cnpj);
    d.valor = iguais[0].valor;
    if (!d.emissao) d.emissao = dataDaNota(iguais[0]);
    d.situacao = situacaoDe(d.lancamento, 'soNoPapel');
  }
  const ordem: Record<SituacaoDoPapel, number> = { bate: 0, foraDoSieg: 1, soNoPapel: 2, semLeitura: 3, marcada: 4 };
  docs.sort((a, b) => ordem[a.situacao] - ordem[b.situacao] || (a.emissao || '9').localeCompare(b.emissao || '9'));
  return { documentos: docs, soNoSieg, mesesParaPuxar };
}
