// Planilha (razão da conta do banco, relatório de lançamentos ou extrato em Excel/CSV) → lançamentos.
// Acha o cabeçalho pelas palavras (Data, Histórico, Valor ou Débito/Crédito, D/C); sem cabeçalho,
// adivinha pelas colunas (a que mais tem data, a de valores e a de texto mais longo).
// Origem: protótipo do Extrator (leitura.js: lerPlanilha).
import { normalizarTexto } from '../../../formatos';
import type { Lado, Lancamento } from '../tipos';
import { centavos, lerData, lerDataPassada } from './texto';

export type Celula = unknown;

interface Colunas { data?: number; hist?: number; valor?: number; deb?: number; cred?: number; dc?: number; contaD?: number; contaC?: number; contra?: number; compl?: number }

function achaCabecalho(linha: Celula[]): Colunas {
  const c: Colunas = {};
  linha.forEach((v, i) => {
    const n = normalizarTexto(v);
    if (!n) return;
    if (c.data == null && /^(data|dt|data lanc\w*|data do lanc\w*|data mov\w*|dia)$/.test(n)) c.data = i;
    // o razão da conciliação do Alterdata: Contrapartida (o código) e Descrição histórico (o texto do banco)
    else if (c.contra == null && n === 'contrapartida') c.contra = i;
    else if (c.compl == null && c.hist != null && n === 'descricao historico') c.compl = i;
    else if (/conta/.test(n) && /deb/.test(n)) c.contaD = i;
    else if (/conta/.test(n) && /cred/.test(n)) c.contaC = i;
    // ("Valor do lançamento" termina em "lancamento", mas é o valor: entrava como o histórico e a planilha ficava sem valor)
    else if (c.hist == null && /(hist|descri|complement|lancamento$|^observ)/.test(n) && !/^(valor|vlr)\b/.test(n)) c.hist = i;
    else if (c.deb == null && /^(debito|debitos|vlr debito|valor debito|saida|saidas)$/.test(n)) c.deb = i;
    else if (c.cred == null && /^(credito|creditos|vlr credito|valor credito|entrada|entradas)$/.test(n)) c.cred = i;
    else if (c.valor == null && /^(valor|vlr|valor r|valor rs|montante|quantia|valor do lancamento)$/.test(n)) c.valor = i;
    else if (c.dc == null && /^(d c|dc|natureza|nat|tipo|deb cred|c d)$/.test(n)) c.dc = i;
  });
  return c;
}

/**
 * A data da célula. O número solto só é data num ano que faz sentido: o código da conta do balancete (64998) virava 12/2077 e o
 * balancete inteiro entrava como razão (28/12/2026, na 444).
 */
function dataDaCelula(v: Celula, ano: number): string | null {
  const d = lerData(v, ano);
  if (d && typeof v === 'number' && (+d.slice(0, 4) < 2000 || +d.slice(0, 4) > ano + 1)) return null;
  return d;
}

/** É o balancete (as contas com o saldo de cada uma), e não o razão da conta do banco? O título diz, ou o nome do arquivo. */
export function ehBalancete(nome: string, topo: string): boolean {
  const t = normalizarTexto(topo.replace(/(dt|data)\W*balancete/gi, ' ')), n = normalizarTexto(nome);
  const temRazao = /\brazao\b(?! social)/;
  return (/\bbalancete\b/.test(t) && !temRazao.test(t)) || (/\bbalancete\b/.test(n) && !temRazao.test(n + ' ' + t));
}

function adivinhar(linhas: Celula[][], ano: number): Colunas | null {
  let n = 0;
  for (const l of linhas) if (l.length > n) n = l.length;
  const sc = Array.from({ length: n }, () => ({ d: 0, v: 0, t: 0, c: 0, neg: 0 }));
  for (const l of linhas.slice(0, 300)) {
    l.forEach((v, k) => {
      if (dataDaCelula(v, ano)) sc[k].d++;
      else if (centavos(v) != null) { sc[k].v++; if (temCentavos(v)) sc[k].c++; if ((centavos(v) as number) < 0) sc[k].neg++; }
      else if (String(v ?? '').trim().length > 3) sc[k].t += String(v).length;
    });
  }
  const c: Colunas = {};
  let md = 0, mt = 0;
  sc.forEach((s, k) => { if (s.d > md) { md = s.d; c.data = k; } if (s.t > mt) { mt = s.t; c.hist = k; } });
  // a coluna de valor tem centavos; a do número do documento, que costuma vir antes, não (o documento 556000 virava R$ 556.000,00)
  const candidatas = sc.map((s, k) => ({ s, k })).filter(({ s, k }) => k !== c.data && s.v > 0 && s.v >= md * 0.6);
  // (a primeira com negativo já é o valor, mesmo com quantias redondas: documento não tem sinal, e o Saldo vem depois)
  c.valor = (candidatas[0]?.s.neg ? candidatas[0] : candidatas.find(({ s }) => s.c >= s.v / 2) || candidatas[0])?.k;
  return c.data == null || c.valor == null ? null : c;
}

/** o valor escrito com os centavos ("10,50", 10.5), e não um número inteiro */
function temCentavos(v: Celula): boolean {
  return typeof v === 'number' ? !Number.isInteger(v) : /[.,]\d{1,2}\s*[)CD-]*\s*$/i.test(String(v));
}

/** O D/C da coluna: "D", "C", "DB", "CR", "Débito", "Crédito", "Devedor", "Credor", "C - Crédito". O nome da operação (o "Tipo" com "Depósito", "Cartão", "Compra") não diz o sinal. */
function letraDoDC(v: Celula): 'd' | 'c' | null {
  const n = normalizarTexto(v);
  return /^(?:d|db|dr|deb\w*|devedora?)(?: |$)/.test(n) ? 'd' : /^(?:c|cr|cred\w*)(?: |$)/.test(n) ? 'c' : null;
}

const texto = (v: Celula) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();

/**
 * Linhas da planilha → lançamentos, no sinal do banco (+ entrou, − saiu).
 * No sistema, débito na conta do banco é entrada; no extrato, débito é saída.
 * Com colunas Conta Débito / Conta Crédito e um Valor só, a conta que aparece em mais linhas é a do
 * banco: débito nela = entrada.
 */
export function lancamentosDaPlanilha(linhas: Celula[][], lado: Lado, anoPadrao = new Date().getFullYear()): { lancamentos: Lancamento[]; erro: string | null } {
  let inicio = 0;
  let cols: Colunas | null = null;
  for (let i = 0; i < Math.min(linhas.length, 40); i++) {
    const c = achaCabecalho(linhas[i] || []);
    if (c.data != null && (c.valor != null || c.deb != null || c.cred != null)) { inicio = i + 1; cols = c; break; }
  }
  if (!cols) cols = adivinhar(linhas, anoPadrao);
  if (!cols) return { lancamentos: [], erro: 'Não achei as colunas de data e valor.' };
  const k = cols;

  let contaBanco: string | null = null;
  if (k.contaD != null && k.contaC != null) {
    const conta: Record<string, number> = {};
    for (const l of linhas.slice(inicio)) for (const v of [texto(l[k.contaD]), texto(l[k.contaC])]) if (v) conta[v] = (conta[v] || 0) + 1;
    for (const c of Object.keys(conta)) if (!contaBanco || conta[c] > conta[contaBanco]) contaBanco = c;
  }

  const saida: Lancamento[] = [];
  let ultimo: Lancamento | null = null;
  for (const l of linhas.slice(inicio)) {
    // (a detecção das colunas segue com a data como está; só o lançamento volta para o ano passado)
    const data = k.data != null && dataDaCelula(l[k.data], anoPadrao) ? lerDataPassada(l[k.data], anoPadrao) : null;
    const hist = k.hist != null ? texto(l[k.hist]) : '';
    if (!data) {
      // linha de continuação do histórico
      const semValor = [k.valor, k.deb, k.cred].every(c => c == null || centavos(l[c]) == null);
      if (ultimo && hist && semValor) ultimo.historico = (ultimo.historico + ' ' + hist).trim();
      continue;
    }
    if (/saldo anterior|saldo inicial|saldo final|saldo do dia|saldo atual|^total/.test(normalizarTexto(hist))) continue;
    let c: number | null = null;
    if (k.deb != null || k.cred != null) {
      const db = k.deb != null ? Math.abs(centavos(l[k.deb]) || 0) : 0;
      const cr = k.cred != null ? Math.abs(centavos(l[k.cred]) || 0) : 0;
      if (db || cr) c = lado === 'sistema' ? db - cr : cr - db;
    }
    if (c == null && k.valor != null) {
      c = centavos(l[k.valor]);
      if (c != null && k.dc != null) {
        const dc = letraDoDC(l[k.dc]);
        if (dc === 'd') c = lado === 'sistema' ? Math.abs(c) : -Math.abs(c);
        else if (dc === 'c') c = lado === 'sistema' ? -Math.abs(c) : Math.abs(c);
      } else if (c != null && contaBanco && k.contaD != null && k.contaC != null) {
        if (texto(l[k.contaD]) === contaBanco) c = Math.abs(c);
        else if (texto(l[k.contaC]) === contaBanco) c = -Math.abs(c);
      }
    }
    if (c == null || c === 0) continue;
    const conta = k.contra != null ? texto(l[k.contra]) : '';
    const complemento = k.compl != null ? texto(l[k.compl]) : '';
    ultimo = { data, valor: c, historico: hist || '(sem histórico)', ...(conta ? { conta } : {}), ...(complemento ? { complemento } : {}) };
    saida.push(ultimo);
  }
  return { lancamentos: saida, erro: saida.length ? null : 'Não achei lançamentos com data e valor.' };
}
