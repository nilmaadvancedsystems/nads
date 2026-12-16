// Calcula as fórmulas da planilha da DEFIS (07/12/2026: "quero igual uma planilha so que bonito"): o arquivo sai com os
// resultados guardados, para a tela do nads (e a prévia do celular) mostrar os números sem o Excel. Só o que a planilha da
// DEFIS usa: + - * /, comparação, SUM, IF, célula, intervalo e célula de outra aba. Fórmula que não entender fica sem
// resultado (o Excel calcula ao abrir).
import type { Cell, Workbook, Worksheet } from 'exceljs';

const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|((?:'[^']+'|[A-Za-zÀ-ú_][\wÀ-ú]*)!)?\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?|(SUM|IF)(?=\()|([-+*/(),=<>]))/y;

type Token =
  | { t: 'n'; v: number }
  | { t: 'ref'; aba: string | null; c1: string; l1: number; c2: string | null; l2: number | null }
  | { t: 'f'; nome: string }
  | { t: 'op'; v: string };

function ler(formula: string): Token[] {
  const saida: Token[] = [];
  TOKEN.lastIndex = 0;
  const texto = formula.replace(/^=/, '').trim();
  while (TOKEN.lastIndex < texto.length) {
    const m = TOKEN.exec(texto);
    if (!m) throw new Error('fórmula que não sei calcular: ' + formula);
    if (m[1]) saida.push({ t: 'n', v: Number(m[1]) });
    else if (m[3]) saida.push({ t: 'ref', aba: m[2] ? m[2].slice(0, -1).replace(/^'|'$/g, '') : null, c1: m[3], l1: Number(m[4]), c2: m[5] ?? null, l2: m[6] ? Number(m[6]) : null });
    else if (m[7]) saida.push({ t: 'f', nome: m[7] });
    else saida.push({ t: 'op', v: m[8] });
  }
  return saida;
}

const numeroDaColuna = (c: string) => [...c].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0);

/** Calcula e guarda o resultado de todas as fórmulas do arquivo. */
export function calcularFormulas(wb: Workbook): void {
  const feitos = new Map<string, number>();
  const andando = new Set<string>();
  const formulaDe = (c: Cell) => (c.value && typeof c.value === 'object' && ('formula' in c.value || 'sharedFormula' in c.value) ? c.formula : '');

  const valorDe = (aba: Worksheet, coluna: number, linha: number): number => {
    const c = aba.getCell(linha, coluna);
    const formula = formulaDe(c);
    if (!formula) return typeof c.value === 'number' ? c.value : 0;
    const chave = aba.name + '!' + coluna + ':' + linha;
    const pronto = feitos.get(chave);
    if (pronto !== undefined) return pronto;
    if (andando.has(chave)) throw new Error('fórmula em círculo em ' + chave);
    andando.add(chave);
    try {
      const v = avaliar(aba, formula);
      feitos.set(chave, v);
      return v;
    } finally { andando.delete(chave); }
  };

  const avaliar = (daqui: Worksheet, formula: string): number => {
    const tokens = ler(formula);
    let i = 0;
    const eh = (v: string) => { const t = tokens[i]; return t?.t === 'op' && t.v === v; };
    const exigir = (v: string) => { if (!eh(v)) throw new Error('faltou ' + v + ' em ' + formula); i++; };
    const celulas = (r: Extract<Token, { t: 'ref' }>): number[] => {
      const aba = r.aba ? wb.getWorksheet(r.aba) : daqui;
      if (!aba) throw new Error('não há a aba ' + r.aba);
      const saida: number[] = [];
      for (let c = numeroDaColuna(r.c1); c <= numeroDaColuna(r.c2 ?? r.c1); c++) for (let l = r.l1; l <= (r.l2 ?? r.l1); l++) saida.push(valorDe(aba, c, l));
      return saida;
    };
    const comparacao = (): number => {
      let a = soma();
      while (eh('=') || eh('<') || eh('>')) {
        const op = (tokens[i++] as { v: string }).v;
        const b = soma();
        a = Number(op === '=' ? a === b : op === '<' ? a < b : a > b);
      }
      return a;
    };
    const soma = (): number => {
      let a = produto();
      while (eh('+') || eh('-')) a = (tokens[i++] as { v: string }).v === '+' ? a + produto() : a - produto();
      return a;
    };
    const produto = (): number => {
      let a = fator();
      while (eh('*') || eh('/')) {
        if ((tokens[i++] as { v: string }).v === '*') a *= fator();
        else { const b = fator(); a = b ? a / b : 0; }
      }
      return a;
    };
    const fator = (): number => {
      const t = tokens[i++];
      if (!t) throw new Error('fórmula cortada: ' + formula);
      if (t.t === 'n') return t.v;
      if (t.t === 'ref') return celulas(t).reduce((s, v) => s + v, 0);
      if (t.t === 'f') {
        exigir('(');
        const argumentos = [comparacao()];
        while (eh(',')) { i++; argumentos.push(comparacao()); }
        exigir(')');
        return t.nome === 'IF' ? (argumentos[0] ? argumentos[1] : argumentos[2] ?? 0) : argumentos.reduce((s, v) => s + v, 0);
      }
      if (t.v === '-') return -fator();
      if (t.v === '+') return fator();
      if (t.v !== '(') throw new Error('não esperava ' + t.v + ' em ' + formula);
      const v = comparacao();
      exigir(')');
      return v;
    };
    const v = comparacao();
    if (i < tokens.length) throw new Error('sobrou texto em ' + formula);
    return v;
  };

  wb.eachSheet(aba => aba.eachRow(linha => linha.eachCell(c => {
    if (!formulaDe(c)) return;
    const modelo = c.model as { result?: number };
    // o resultado guardado no modelo é de outra empresa: some antes, e só volta o que der para calcular
    delete modelo.result;
    try { modelo.result = Math.round(valorDe(aba, Number(c.col), Number(c.row)) * 1e6) / 1e6; } catch { /* o Excel calcula ao abrir */ }
  })));
}
