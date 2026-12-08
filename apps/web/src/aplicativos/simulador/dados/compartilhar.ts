// O link do Simulador de jornada com as escalas dentro (04/12/2026: "Compartilhar e imprimir"): as escalas vão no próprio
// endereço, depois do #, em base64 — nada vai para o banco nem para o servidor (o # não sai do navegador). Quem abre o link
// recebe as escalas como funcionários novos na lista dele. Os dias mudados no mês também vão (04/12/2026: "o cliente
// queria poder fazer mensal").
import { DIA_EM_BRANCO, type Fase, type Horarios, type TipoDoDia } from './jornadaDeTrabalho';
import type { DiasMudados } from './mes';

export interface EscalaCompartilhada {
  nome: string;
  /** o salário digitado (texto, como no campo) */
  salario: string;
  acordo: boolean;
  dias: Horarios[];
  tipos: TipoDoDia[];
  /** os dias do mês mudados à mão (o resto segue a semana padrão) */
  mudados?: DiasMudados;
}

export interface Compartilhado { fase: Fase; escalas: EscalaCompartilhada[]; /** o mês aberto, 'aaaa-mm' (quando o link é do mês) */ mes?: string }

const LETRA: Record<TipoDoDia, string> = { normal: 'n', folga: 'l', ferias: 'f', feriado: 'h', atestado: 'a' };
const TIPO: Record<string, TipoDoDia> = { n: 'normal', l: 'folga', f: 'ferias', h: 'feriado', a: 'atestado' };
const HORA = /^\d{2}:\d{2}$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

export function paraBase64Url(texto: string): string {
  const bytes = new TextEncoder().encode(texto);
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function deBase64Url(b64: string): string {
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}

/** o pedaço do link depois do # (e=…) */
export function codificar(c: Compartilhado): string {
  const p = {
    v: 1,
    f: c.fase,
    ...(c.mes ? { m: c.mes } : {}),
    e: c.escalas.map(e => {
      const mudados = Object.entries(e.mudados || {});
      return {
        n: e.nome.slice(0, 60), s: e.salario.slice(0, 20), a: e.acordo ? 1 : 0, d: e.dias.map(d => d.join(',')), t: e.tipos.map(t => LETRA[t]).join(''),
        ...(mudados.length ? { o: Object.fromEntries(mudados.map(([data, x]) => [data, x.h.join(',') + '|' + LETRA[x.t]])) } : {}),
      };
    }),
  };
  return 'e=' + paraBase64Url(JSON.stringify(p));
}

/** lê o # do link; o que não for um link do simulador (ou vier estragado) dá null */
export function decodificar(hash: string): Compartilhado | null {
  const m = /(?:^#?|&)e=([A-Za-z0-9_-]+)/.exec(hash);
  if (!m) return null;
  try {
    const p = JSON.parse(deBase64Url(m[1])) as { f?: unknown; e?: unknown; m?: unknown };
    const fase: Fase = p.f === 42 || p.f === 40 ? p.f : 44;
    if (!Array.isArray(p.e)) return null;
    const escalas = p.e.slice(0, 50).map((x: { n?: unknown; s?: unknown; a?: unknown; d?: unknown; t?: unknown; o?: unknown }, i): EscalaCompartilhada => {
      const dias = Array.from({ length: 7 }, (_, k) => {
        const d = Array.isArray(x.d) && typeof x.d[k] === 'string' ? (x.d[k] as string).split(',') : [];
        return [0, 1, 2, 3].map(j => (HORA.test(d[j] || '') ? d[j] : '')) as unknown as Horarios;
      });
      const letras = typeof x.t === 'string' ? x.t : '';
      const mudados: DiasMudados = {};
      if (x.o && typeof x.o === 'object') {
        for (const [data, v] of Object.entries(x.o as Record<string, unknown>).slice(0, 400)) {
          if (!DATA.test(data) || typeof v !== 'string') continue;
          const [hs, t] = v.split('|');
          const h = (hs || '').split(',');
          mudados[data] = { h: [0, 1, 2, 3].map(j => (HORA.test(h[j] || '') ? h[j] : '')) as unknown as Horarios, t: TIPO[t] || 'normal' };
        }
      }
      return {
        nome: typeof x.n === 'string' && x.n.trim() ? x.n.slice(0, 60) : 'Funcionário ' + (i + 1),
        salario: typeof x.s === 'string' ? x.s.slice(0, 20) : '',
        acordo: x.a === 1,
        dias: dias.length === 7 ? dias : Array.from({ length: 7 }, () => DIA_EM_BRANCO),
        tipos: Array.from({ length: 7 }, (_, k) => TIPO[letras[k]] || 'normal'),
        ...(Object.keys(mudados).length ? { mudados } : {}),
      };
    });
    const mes = typeof p.m === 'string' && /^\d{4}-\d{2}$/.test(p.m) ? p.m : undefined;
    return escalas.length ? { fase, escalas, ...(mes ? { mes } : {}) } : null;
  } catch {
    return null;
  }
}

/** "2.500,00", "2500", "R$ 2.500" → 2500 (vazio ou inválido: 0) */
export function lerSalario(texto: string): number {
  const t = texto.replace(/[^\d,.]/g, '');
  if (!t) return 0;
  const n = /,\d{1,2}$/.test(t) ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t.replace(/[.,]/g, ''));
  return Number.isFinite(n) ? n : 0;
}
