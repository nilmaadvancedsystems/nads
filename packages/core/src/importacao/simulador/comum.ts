// O simulador de importação (17/12/2026, "cria um simulador de importacao do sci e do alterdata pra testes"): faz com a
// planilha o que o Alterdata Contábil e o SCI fazem quando ela é importada, sem abrir nenhum dos dois. Serve para os
// testes conferirem, de ponta a ponta, que o arquivo que o nads gera entra (ou não entra, e por quê) no sistema contábil.
//
// O que vem de verdade e o que é suposição:
//   - os layouts são os reais (Alterdata: o .xls de 10 colunas, creditor/arquivos/gerar.ts; SCI: o gerador "nads",
//     código 13, docs/sci/02 item C e docs/sci/05 fase 0);
//   - a trava contábil do Alterdata é a mensagem vista na 292 em 06/11/2026 (robo/alterdata_importar.py);
//   - a pergunta da diferença de débito e crédito ao liberar o lote é a vista na 429 em 16/12/2026;
//   - as outras recusas (conta que não existe, data ou valor inválidos) são o que se espera dos sistemas, com texto
//     nosso: elas vêm marcadas com SIMULADO, para ninguém tomar a frase como a do sistema.
// Comum aos dois: a leitura das células e o plano de contas da empresa de teste.
import * as XLSX from 'xlsx';

/** Marca as mensagens com texto nosso (o sistema real recusa, mas com outras palavras). */
export const SIMULADO = '(simulado) ';

/** Uma conta do plano da empresa de teste. */
export interface ContaSimulada {
  /** o código reduzido (Alterdata) ou o código curto (SCI) */
  codigo: string;
  /** a classificação (1.1.01.002); o SCI aceita no lugar do código */
  classificacao?: string;
  /** o apelido do SCI, que ele também aceita */
  apelido?: string;
  nome?: string;
  /** false = sintética (não recebe lançamento). Sem o campo, analítica. */
  analitica?: boolean;
  /** SCI: a conta pede o participante (CNPJ ou CPF do fornecedor/cliente) na coluna J ou K */
  pedeParticipante?: boolean;
}

/** Um lançamento como o sistema leu da planilha. */
export interface LancamentoLido {
  /** a linha da planilha (1 = a primeira, como o Excel mostra) */
  linha: number;
  /** aaaa-mm-dd ('' se não deu para ler) */
  data: string;
  /** a conta como veio na planilha */
  debito: string;
  credito: string;
  /** centavos */
  valor: number;
  historico: string;
  complemento: string;
  documento: string;
}

export interface LinhaRecusada {
  linha: number;
  motivos: string[];
}

/** O saldo de uma conta depois das importações (débito positivo, crédito negativo), em centavos. */
export type Saldos = ReadonlyMap<string, number>;

// ── leitura das células

export function lerLivro(bytes: Uint8Array): XLSX.WorkBook {
  return XLSX.read(bytes, { type: 'array', cellDates: false, raw: false });
}

/** As linhas da primeira aba (a que os dois sistemas leem), com as células vazias como ''. */
export function linhasDaPrimeiraAba(wb: XLSX.WorkBook): unknown[][] {
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) return [];
  return XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: '', blankrows: true });
}

const dois = (n: number) => String(n).padStart(2, '0');

function dataValida(a: number, m: number, d: number): boolean {
  const t = new Date(Date.UTC(a, m - 1, d));
  return t.getUTCFullYear() === a && t.getUTCMonth() === m - 1 && t.getUTCDate() === d && a >= 1900 && a <= 2100;
}

/** A data da célula em aaaa-mm-dd: o número de série do Excel, dd/mm/aaaa ou aaaa-mm-dd. '' se não for data. */
export function dataDaCelula(v: unknown): string {
  if (typeof v === 'number' && isFinite(v) && v > 0) {
    const t = new Date(Math.round((v - 25569) * 86400000));
    const a = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate();
    return dataValida(a, m, d) ? a + '-' + dois(m) + '-' + dois(d) : '';
  }
  if (v instanceof Date && !isNaN(v.getTime())) return dataDaCelula(v.getTime() / 86400000 + 25569);
  const s = String(v ?? '').trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m && dataValida(+m[3], +m[2], +m[1])) return m[3] + '-' + dois(+m[2]) + '-' + dois(+m[1]);
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m && dataValida(+m[1], +m[2], +m[3])) return s;
  return '';
}

/** O valor da célula em centavos: número ou texto brasileiro (1.234,56) ou com ponto (1234.56). NaN se não for valor. */
export function centavosDaCelula(v: unknown): number {
  if (typeof v === 'number') return isFinite(v) ? Math.round(v * 100) : NaN;
  let s = String(v ?? '').trim().replace(/^R\$\s*/, '');
  if (!s) return NaN;
  if (/^-?\d{1,3}(\.\d{3})*(,\d+)?$/.test(s) || /^-?\d+,\d+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return Math.round(Number(s) * 100);
}

/** O texto da célula (número inteiro sem o ".0"). */
export function textoDaCelula(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v);
  return String(v).trim();
}

export const linhaVazia = (l: readonly unknown[]) => l.every(c => textoDaCelula(c) === '');

// ── o plano

const semZerosNaClassificacao = (c: string) => c.split('.').map(p => p.replace(/^0+(?=\d)/, '')).join('.');

/** A conta do plano pelo que veio na planilha. `aceita` diz o que o sistema reconhece além do código. */
export function acharConta(plano: readonly ContaSimulada[], texto: string, aceita: { classificacao: boolean; apelido: boolean }): ContaSimulada | null {
  const t = texto.trim();
  if (!t) return null;
  const pelo = plano.find(c => c.codigo === t);
  if (pelo) return pelo;
  if (aceita.apelido) {
    const a = plano.find(c => c.apelido && c.apelido.toUpperCase() === t.toUpperCase());
    if (a) return a;
  }
  if (aceita.classificacao && t.includes('.')) {
    const n = semZerosNaClassificacao(t);
    return plano.find(c => c.classificacao && semZerosNaClassificacao(c.classificacao) === n) || null;
  }
  return null;
}

/** Soma os lançamentos nos saldos (pelo código da conta do plano, ou como veio sem plano). */
export function somarNosSaldos(saldos: Map<string, number>, debito: string, credito: string, valor: number): void {
  if (debito) saldos.set(debito, (saldos.get(debito) || 0) + valor);
  if (credito) saldos.set(credito, (saldos.get(credito) || 0) - valor);
}
