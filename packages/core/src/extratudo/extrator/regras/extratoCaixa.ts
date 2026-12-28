// Os extratos "por período" da Caixa que o leitor geral errava (Vitor, 07/12/2026, na 175: "Vai ter que melhorar esse leitor da
// Caixa, tem o 1100,43, porém o sistema não leu"):
// - o escaneado, com o Saldo em toda linha: o valor que o OCR estragou volta pela diferença dos saldos (consertarCaixaPeloSaldo);
// - o da conta PJ com a "Data Efetiva" (a 287, 07/12/2026): lancamentosDaCaixaDataEfetiva;
// - o do aplicativo ("30 de Outubro de 2026, Sexta-feira", os lançamentos do dia e o "Saldo do dia"): lancamentosDaCaixaDoApp.
import { normalizarTexto } from '../../../formatos';
import type { ConferenciaPeloSaldo, Lancamento } from '../tipos';
import { centavos, lerData } from './texto';

interface Token { s: string; x: number; x2: number }
interface Linha { y: number; tokens: Token[]; texto: string }

const texto = (c: number) => {
  const n = String(Math.abs(c)).padStart(3, '0');
  return n.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, '.') + ',' + n.slice(-2) + (c < 0 ? 'D' : 'C');
};
const digitos = (s: string) => s.replace(/\D/g, '');

/**
 * O número da tabela como o OCR leu, com o C/D: a vírgula no lugar do ponto ("1,395,00D"), o ponto a mais ("5,.384,25C"), o
 * risco na frente ("—6.069,19C"), o C lido como € ("12.115,00€C") e a vírgula perdida ("3.51895D"; 28/12/2026, na 40). O que não termina em dois centavos, ou fica sem o C/D, é null.
 */
function numeroDoOcr(s: string): number | null {
  const m = s.replace(/\s/g, '').match(/^[^\dA-Z]*(\d[\d.,]*[.,]\d{2}|\d{1,3}(?:[.,]\d{3})*[.,]\d{5})[^\dA-Z€]*([CD€])[^\dD]*$/i);
  if (!m) return null;
  const c = Number(digitos(m[1]));
  return m[2].toUpperCase() === 'D' ? -c : c;
}

/** O valor achado pelos saldos parece com o que o OCR leu: até 2 dígitos trocados, a mais ou a menos ("1.100,4A3" e 1.100,43). */
function pareceComOLido(certo: number, lido: string): boolean {
  const a = String(Math.abs(certo)), b = digitos(lido);
  if (!b) return false;
  let d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const n = [i];
    for (let j = 1; j <= b.length; j++) n[j] = Math.min(d[j] + 1, n[j - 1] + 1, d[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    d = n;
  }
  return d[b.length] <= Math.min(2, Math.floor(a.length / 2));
}

interface LinhaDaTabela { linha: Linha; data: string; doValor: Token[]; doSaldo: Token[]; lido: string; valor: number | null; saldo: number | null; saldoDia: boolean }

/** As linhas da tabela (as que têm a hora), com os pedaços da coluna Valor e os da coluna Saldo. */
function linhasDaTabela(todas: Linha[][], ano: number): LinhaDaTabela[] {
  const out: LinhaDaTabela[] = [];
  let xValor: number | null = null, xSaldo: number | null = null;
  for (const l of todas.flat()) {
    const achar = (nome: string) => l.tokens.find(t => normalizarTexto(t.s) === nome);
    const v = achar('valor'), s = achar('saldo');
    if (v && s && achar('favorecido')) { xValor = v.x; xSaldo = s.x; continue; }
    if (xValor == null || xSaldo == null || !/\d{2}:\d{2}:\d{2}/.test(l.texto)) continue;
    const doValor: Token[] = [], doSaldo: Token[] = [];
    for (const t of l.tokens) {
      if (t.x < xValor - 8) continue;
      // (o C/D solto do valor chega perto da coluna Saldo: só o pedaço com número abre o saldo)
      if (doSaldo.length || (t.x >= xSaldo - 12 && /\d/.test(t.s))) doSaldo.push(t); else doValor.push(t);
    }
    const saldoDia = /\bsaldo dia\b/.test(normalizarTexto(l.texto));
    const lido = doValor.map(t => t.s).join(' ');
    out.push({ linha: l, data: lerData(l.tokens[0].s, ano) || '', doValor, doSaldo, lido, valor: saldoDia ? 0 : numeroDoOcr(lido), saldo: numeroDoOcr(doSaldo.map(t => t.s).join(' ')), saldoDia });
  }
  return out;
}

/**
 * A linha em que o OCR perdeu a data ("-16:41:56 231641 PAG BOLETO"): o Nr. Doc é o dia e a hora ("23" "1641"), e o mês é o das duas
 * linhas vizinhas. Sem a data, o lançamento virava texto do de cima, e sumia sem aviso (28/12/2026, na 40).
 */
function porADataDoDocumento(tabela: LinhaDaTabela[]): void {
  tabela.forEach((l, i) => {
    if (l.data || l.saldoDia) return;
    const cima = tabela.slice(0, i).reverse().find(x => x.data), baixo = tabela.slice(i + 1).find(x => x.data);
    const hora = l.linha.texto.match(/(\d{2}):(\d{2}):\d{2}/);
    if (!cima || !baixo || !hora || cima.data.slice(0, 7) !== baixo.data.slice(0, 7)) return;
    const doc = l.linha.tokens.map(t => t.s.match(/^(\d{2})(\d{4})$/)).find(m => m && m[2] === hora[1] + hora[2]);
    if (!doc) return;
    const data = cima.data.slice(0, 8) + doc[1];
    const [menor, maior] = [cima.data, baixo.data].sort();
    if (data < menor || data > maior) return;
    l.data = data;
    const iHora = l.linha.tokens.findIndex(t => /\d{2}:\d{2}:\d{2}/.test(t.s));
    const x = cima.linha.tokens[0].x;
    l.linha.tokens = [{ s: data.split('-').reverse().join('/'), x, x2: cima.linha.tokens[0].x2 }, ...l.linha.tokens.slice(iHora)];
    l.linha.texto = l.linha.tokens.map(t => t.s).join(' ');
  });
}

/**
 * Conserta, nas próprias linhas, o valor e o saldo que o OCR estragou. Cada saldo tem até três contas: o impresso, o de antes mais o
 * valor, e o da linha seguinte menos o valor dela. Vale a que mais se repete; no empate, o valor como foi lido. O valor só muda (ou
 * entra, quando estava ilegível) se o achado for parecido com o lido: a linha que o OCR perdeu inteira não vira um valor inventado.
 */
export function consertarCaixaPeloSaldo(todas: Linha[][], ano: number): ConferenciaPeloSaldo | null {
  const tabela = linhasDaTabela(todas, ano);
  if (!tabela.length) return null;
  const abertura = todas.flat().find(l => /\bsaldo anterior\b/.test(normalizarTexto(l.texto)));
  const inicial = abertura ? numeroDoOcr(abertura.tokens.filter(t => /\d/.test(t.s) || /^[CD€]$/i.test(t.s)).map(t => t.s).join(' ')) : null;
  // o extrato vem do mais novo para o mais velho; se os saldos fecharem mais no outro sentido, vale ele
  const fecham = (ls: LinhaDaTabela[]) => ls.filter((l, i) => i > 0 && !l.saldoDia && l.valor != null && l.saldo != null && ls[i - 1].saldo != null && ls[i - 1].saldo! + l.valor === l.saldo).length;
  const virada = [...tabela].reverse();
  const ordem = fecham(tabela) > fecham(virada) ? tabela : virada;

  const conferencia: ConferenciaPeloSaldo = { conferidos: 0, naoFecham: 0, exemplos: [] };
  let antes = inicial;
  // as linhas de trás em que o saldo não foi confirmado por um impresso
  let semConfirmar: LinhaDaTabela[] = [];
  porADataDoDocumento(tabela);
  ordem.forEach((l, i) => {
    const impresso = l.saldo;
    const prox = ordem[i + 1];
    if (antes != null) {
      const contas = [l.valor != null ? antes + l.valor : null, impresso, prox && prox.saldo != null && prox.valor != null ? prox.saldo - prox.valor : null].filter((c): c is number => c != null);
      const votos = (c: number) => contas.filter(x => x === c).length;
      const saldo = contas.length ? contas.reduce((m, c) => (votos(c) > votos(m) ? c : m)) : null;
      // dois saldos dizem que não fechou, e as linhas de trás estavam sem saldo legível: a diferença é de uma delas, quando só o valor
      // de uma continua parecido com o lido (28/12/2026, na 40: o boleto de 1.968,96 lido "71.968,96"). Se o desta também serve, é o desta
      const parecido = (p: LinhaDaTabela, c: number) => p.valor != null && !p.saldoDia && Math.sign(c) === Math.sign(p.valor) && pareceComOLido(c, p.lido);
      const falta = saldo != null && l.valor != null && votos(saldo) > 1 ? saldo - antes - l.valor : 0;
      if (falta && !parecido(l, l.valor! + falta)) {
        const erradas = semConfirmar.filter(p => parecido(p, (p.valor ?? 0) + falta));
        if (erradas.length === 1) {
          erradas[0].valor! += falta;
          for (const p of semConfirmar.slice(semConfirmar.indexOf(erradas[0]))) if (p.saldo != null) p.saldo += falta;
          antes += falta;
        }
      }
      const valor = saldo != null ? saldo - antes : null;
      if (valor != null && valor !== l.valor && !l.saldoDia && pareceComOLido(valor, l.lido)) l.valor = valor;
      if (l.valor != null && saldo === antes + l.valor) l.saldo = saldo;
      if (l.saldo != null) {
        conferencia.conferidos++;
        const calculado = antes + (l.valor ?? 0);
        if (calculado !== l.saldo) {
          conferencia.naoFecham++;
          if (conferencia.exemplos.length < 5 && l.data) conferencia.exemplos.push({ data: l.data, impresso: l.saldo, calculado });
        }
      }
    }
    antes = l.saldo ?? (antes != null && l.valor != null ? antes + l.valor : null);
    if (impresso != null && l.saldo === impresso) semConfirmar = []; else semConfirmar.push(l);
  });

  // a linha reescrita: o valor e o saldo limpos, cada um num pedaço só, no lugar em que estavam
  const pedaco = (ts: Token[], c: number | null): Token[] => (c == null || !ts.length ? ts : [{ s: texto(c), x: ts[0].x, x2: ts[ts.length - 1].x2 }]);
  for (const l of ordem) {
    if (l.valor == null) continue;
    const fora = new Set([...l.doValor, ...l.doSaldo]);
    l.linha.tokens = [...l.linha.tokens.filter(t => !fora.has(t)), ...pedaco(l.doValor, l.valor), ...pedaco(l.doSaldo, l.saldo)];
    l.linha.texto = l.linha.tokens.map(t => t.s).join(' ');
  }
  return conferencia.conferidos ? conferencia : null;
}

const RE_DIA_DO_APP = /^(\d{1,2}) de ([a-z]+) de (20\d{2}) (?:segunda|terca|quarta|quinta|sexta|sabado|domingo)\b/;

/** O "Extrato por Período" do aplicativo da Caixa, salvo em PDF: o botão Ordenar, o dia por extenso e o "Saldo do dia". */
export function ehCaixaDoApp(texto: string): boolean {
  const linhas = texto.split('\n').map(normalizarTexto);
  return linhas.some(l => /^extrato por periodo$/.test(l)) && linhas.some(l => /\bordenar$/.test(l)) && linhas.some(l => RE_DIA_DO_APP.test(l)) && linhas.some(l => /^saldo do dia\b/.test(l));
}

/**
 * Cada dia abre com a data por extenso e fecha com o "Saldo do dia"; no meio, o tipo ("Recebimento Ted") na altura do valor e o nome
 * embaixo, com a data curta ("30OUT") à direita. O leitor geral punha o lançamento no dia de cima, perdia o primeiro e, com o "-"
 * separado do "R$", a saída virava entrada.
 */
export function lancamentosDaCaixaDoApp(todas: Linha[][], ano: number): { lancamentos: Lancamento[]; pagina: number[]; saldosDoDia: Map<string, number>; conferenciaPeloSaldo: ConferenciaPeloSaldo | null } {
  const lancamentos: Lancamento[] = [], pagina: number[] = [];
  const saldosDoDia = new Map<string, number>();
  let data: string | null = null, ultimo: Lancamento | null = null, inicial: number | null = null;
  const valorDa = (l: Linha) => {
    const i = l.tokens.findIndex(t => /\d,\d{2}$/.test(t.s));
    if (i < 0) return null;
    const c = centavos(l.tokens[i].s.replace(/[^\d.,]/g, ''));
    return c == null ? null : { i, c: l.tokens.some((t, j) => j <= i && /^[-–—](R\$)?\d*/i.test(t.s)) ? -c : c };
  };
  for (const [n, linhas] of todas.entries()) {
    for (const [k, l] of linhas.entries()) {
      const t = normalizarTexto(l.texto);
      const dia = t.match(RE_DIA_DO_APP);
      if (dia) { data = lerData(dia[1] + ' ' + dia[2].slice(0, 3) + ' ' + dia[3], ano); ultimo = null; continue; }
      const v = valorDa(l);
      if (/^saldo (do dia|anterior)\b/.test(t)) {
        if (v && /^saldo anterior/.test(t)) inicial = v.c;
        else if (v && data) saldosDoDia.set(data, v.c);
        ultimo = null;
        continue;
      }
      if (!data) continue;
      // (o desenho do lado do lançamento, que o OCR lê como "G" ou "[7", a data curta e o R$ não são histórico)
      const partes = l.tokens.filter((x, j) => !(v && j === v.i) && !/^\d{1,2}[a-z]{3}$/i.test(x.s) && !/^[-–—]?(R\$)?$/i.test(x.s)).map(x => x.s);
      if (partes.length > 1 && /^(\W?\w|\w\W)$/.test(partes[0])) partes.shift();
      const hist = partes.join(' ').trim();
      if (v) {
        // o tipo vem na linha do valor ou colado em cima dela
        const acima = linhas[k - 1];
        const titulo = !hist && acima && acima.y - l.y < 9 && !valorDa(acima) ? acima.texto : '';
        ultimo = { data, valor: v.c, historico: hist || titulo || '(sem histórico)' };
        lancamentos.push(ultimo);
        pagina.push(n);
      } else if (hist && ultimo) {
        const abaixo = linhas[k + 1];
        if (!(abaixo && l.y - abaixo.y < 9 && valorDa(abaixo))) ultimo.historico += ' ' + hist;
      }
    }
  }
  // do mais velho para o mais novo, o saldo anterior mais os lançamentos do dia tem de dar o saldo do dia
  const conferencia: ConferenciaPeloSaldo = { conferidos: 0, naoFecham: 0, exemplos: [] };
  let antes = inicial;
  for (const [d, impresso] of [...saldosDoDia].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (antes != null) {
      const calculado = antes + lancamentos.filter(l => l.data === d).reduce((s, l) => s + l.valor, 0);
      conferencia.conferidos++;
      if (calculado !== impresso) { conferencia.naoFecham++; if (conferencia.exemplos.length < 5) conferencia.exemplos.push({ data: d, impresso, calculado }); }
    }
    antes = impresso;
  }
  return { lancamentos, pagina, saldosDoDia, conferenciaPeloSaldo: conferencia.conferidos ? conferencia : null };
}

/** O extrato da Caixa com o saldo em toda linha e as colunas Data / Data Efetiva, Documento, Histórico, Valor e Saldo. */
export function ehCaixaDataEfetiva(texto: string): boolean {
  const t = normalizarTexto(texto);
  return /\bsaldo anterior ao periodo solicitado\b/.test(t) && /\bdata efetiva\b/.test(t) && /\bextrato no periodo de\b/.test(t);
}

interface Item { texto: string; x: number; y: number }

/**
 * Cada lançamento é um bloco: o tipo ("DEB PIX CHAVE") em cima do valor, o nome na altura dele e o complemento embaixo. O leitor
 * geral punha o tipo de um lançamento no anterior (Vitor, 07/12/2026, na 287: o PIX recebido saía como "DEB PIX QR COD EST"). As
 * linhas do histórico coladas são um bloco só, e o bloco é do valor que está na altura dele.
 */
export function lancamentosDaCaixaDataEfetiva(paginas: readonly (readonly Item[])[], ano: number): { lancamentos: Lancamento[]; pagina: number[]; saldosDoDia: Map<string, number>; conferenciaPeloSaldo: ConferenciaPeloSaldo | null } {
  const lancamentos: Lancamento[] = [], pagina: number[] = [];
  const saldosDoDia = new Map<string, number>();
  const conferencia: ConferenciaPeloSaldo = { conferidos: 0, naoFecham: 0, exemplos: [] };
  const numero = (s: string) => { const m = s.match(/(\d[\d.]*,\d{2})/); return m ? centavos(m[1]) : null; };
  const perto = (itens: readonly Item[], y: number, folga: number) => itens.filter(i => Math.abs(i.y - y) <= folga).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y));
  let antes: number | null = null, xDoc = 0, xHist = 0, xValor = 0, xSaldo = 0;
  for (const [n, itens] of paginas.entries()) {
    const abertura = itens.find(i => /^saldo anterior ao periodo/.test(normalizarTexto(i.texto)));
    if (abertura) {
      const daLinha = itens.filter(i => i.x >= abertura.x && Math.abs(i.y - abertura.y) < 4).map(i => i.texto).join(' ');
      const c = numero(daLinha);
      if (c != null) antes = /\bD\s*$/.test(daLinha) ? -c : c;
    }
    // as colunas pelo cabeçalho, que repete em cada página
    const titulo = (nome: string) => itens.find(i => normalizarTexto(i.texto) === nome);
    const cab = titulo('historico'), doc = titulo('documento'), val = titulo('valor'), sal = titulo('saldo');
    if (cab && doc && val && sal) { xDoc = doc.x; xHist = cab.x; xValor = val.x; xSaldo = sal.x; }
    if (!xHist) continue;
    const topo = cab ? cab.y - 10 : Infinity;
    const corpo = itens.filter(i => i.y < topo);
    const datas = corpo.filter(i => i.x < xDoc - 5 && /^\d{2}\/\d{2}\/20\d{2}$/.test(i.texto.trim()));
    const ehNumero = (i: Item) => /\d,\d{2}(\s*[CD])?\s*$/.test(i.texto) && /^[-–—+\s]*R\$/.test(i.texto.trim());
    const meio = (xValor + xSaldo) / 2;
    const numeros = corpo.filter(i => i.x > xHist + 100 && ehNumero(i));
    const saldos = numeros.filter(i => i.x >= meio), valores = numeros.filter(i => i.x < meio);
    const documentos = corpo.filter(i => Math.abs(i.x - xDoc) < 10 && /^\d+$/.test(i.texto.trim()));
    // o histórico em blocos: as linhas a menos de 15 uma da outra
    const blocos: Item[][] = [];
    for (const i of corpo.filter(x => x.x >= xHist - 5 && x.x < xValor - 60 && !numeros.includes(x)).sort((a, b) => b.y - a.y || a.x - b.x)) {
      const ultimo = blocos[blocos.length - 1];
      if (ultimo && ultimo[ultimo.length - 1].y - i.y < 15) ultimo.push(i); else blocos.push([i]);
    }
    for (const s of saldos.sort((a, b) => b.y - a.y)) {
      const dataEscrita = perto(datas, s.y, 9)[0];
      const data = dataEscrita ? lerData(dataEscrita.texto.trim(), ano) : null;
      const lido = numero(s.texto);
      if (!data || lido == null) continue;
      const sinalDoSaldo = /\bD\s*$/.test([s, ...itens.filter(i => i.x > s.x && Math.abs(i.y - s.y) < 2)].map(i => i.texto).join(' '));
      const saldo = sinalDoSaldo ? -lido : lido;
      const v = perto(valores, s.y, 4)[0];
      if (!v) { saldosDoDia.set(data, saldo); continue; }
      const c = numero(v.texto);
      if (!c) continue;
      const valor = /^[-–—]/.test(v.texto.trim()) || /D\s*$/.test(v.texto) ? -c : c;
      const bloco = blocos.find(b => b[0].y + 4 >= s.y && b[b.length - 1].y - 4 <= s.y) || [];
      // o número do PIX no Banco Central ("E00360305…") não diz nada de quem recebeu ou pagou
      const partes = [perto(documentos, s.y, 4)[0]?.texto.trim() || '', ...bloco.map(i => i.texto.trim())].filter(t => t && !/^0+$/.test(t) && !/^[ED]\d{8}20\d{6}\w*$/.test(t));
      lancamentos.push({ data, valor, historico: partes.join(' ').replace(/\s+/g, ' ').replace(/(\/\d{4}-) (\d{2})\b/, '$1$2') || '(sem histórico)' });
      pagina.push(n);
      if (antes != null) {
        conferencia.conferidos++;
        if (antes + valor !== saldo) { conferencia.naoFecham++; if (conferencia.exemplos.length < 5) conferencia.exemplos.push({ data, impresso: saldo, calculado: antes + valor }); }
      }
      antes = saldo;
    }
  }
  return { lancamentos, pagina, saldosDoDia, conferenciaPeloSaldo: conferencia.conferidos ? conferencia : null };
}
