// O SIEG por período (10/12/2026: "no SIEG, em vez de puxar por competência, coloca a opção de puxar por período"). O robô
// baixa e grava os XMLs mês a mês (siegNotas/{código}_{AAAA-MM}); por período, a tela junta os meses que o período toca e
// fica só com as notas das datas escolhidas (do dia inicial ao final, os dois inclusive).
import type { NotaDoSieg, NotasSieg } from '.';

/** até quantos meses um período pode ter (cada mês é um pedido ao robô) */
export const MESES_NO_PERIODO = 12;

/** 'dd/mm/aaaa' → 'aaaa-mm-dd' (null se não for uma data de verdade) */
export function dataIsoDoSieg(d: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((d || '').trim());
  if (!m) return null;
  const dt = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  if (dt.getFullYear() !== Number(m[3]) || dt.getMonth() !== Number(m[2]) - 1 || dt.getDate() !== Number(m[1])) return null;
  return m[3] + '-' + m[2] + '-' + m[1];
}

/** as competências (AAAA-MM) de um período em 'aaaa-mm-dd', em ordem; vazio se o fim vem antes do início */
export function mesesDoPeriodo(inicio: string, fim: string): string[] {
  if (!inicio || !fim || fim < inicio) return [];
  const out: string[] = [];
  let [a, m] = inicio.slice(0, 7).split('-').map(Number);
  const ultimo = fim.slice(0, 7);
  for (;;) {
    const c = a + '-' + String(m).padStart(2, '0');
    out.push(c);
    if (c >= ultimo) break;
    m++; if (m > 12) { m = 1; a++; }
  }
  return out;
}

/** O que falta para o período valer: '' = pode consultar */
export function problemaDoPeriodo(inicio: string, fim: string): string {
  const i = dataIsoDoSieg(inicio), f = dataIsoDoSieg(fim);
  if (!i || !f) return 'Digite as duas datas (dd/mm/aaaa).';
  if (f < i) return 'A data final vem antes da inicial.';
  if (mesesDoPeriodo(i, f).length > MESES_NO_PERIODO) return 'O período vai até ' + MESES_NO_PERIODO + ' meses.';
  return '';
}

/**
 * Junta os meses baixados num só resumo, só com as notas do período (inicio e fim em 'aaaa-mm-dd', inclusive). A nota
 * sem data que dê para ler fica de fora. O resumo fica o menor dos meses (o mais antigo manda no que a tela sabe mostrar).
 */
export function notasDoPeriodo(meses: NotasSieg[], inicio: string, fim: string, codigo: string): NotasSieg {
  const dentro = (n: NotaDoSieg) => { const d = dataIsoDoSieg(n.data); return !!d && d >= inicio && d <= fim; };
  const resumos = meses.map(x => x.resumo || 1);
  return {
    codigo, competencia: inicio.slice(0, 7), em: meses.map(x => x.em).sort().pop() || '', pasta: '',
    arquivos: meses.reduce((s, x) => s + (x.arquivos || 0), 0), novos: meses.reduce((s, x) => s + (x.novos || 0), 0),
    emitidas: meses.flatMap(x => x.emitidas.filter(dentro)),
    recebidas: meses.flatMap(x => x.recebidas.filter(dentro)),
    itensCortados: meses.some(x => x.itensCortados),
    resumo: resumos.length ? Math.min(...resumos) : undefined,
  };
}
