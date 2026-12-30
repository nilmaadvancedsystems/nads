// Os números que rolam até o valor novo (29/12/2026): o total quando uma guia sai da lista, e o painel ao trocar de mês ou de
// empresa. Só quando o número muda na frente da pessoa: abrindo a tela ele já está pronto.
import { formatos } from '@nads/core';
import { useLayoutEffect, useRef, useState } from 'react';
import { semMovimento } from './movimento';

const DURA_MS = 750;
type Escrita = { n: number; escrever: (n: number) => number | string };

/** o número dentro do texto e como ele se escreve; null: não é número */
export function lerNumero(v: number | string): Escrita | null {
  if (typeof v === 'number') return { n: v, escrever: n => Math.round(n * 100) / 100 };
  if (/^R\$\s?-?[\d.]+,\d\d$/.test(v)) return { n: Number(v.replace(/[^\d,-]/g, '').replace(',', '.')), escrever: n => formatos.reais(Math.round(n * 100) / 100) };
  if (/^\d+$/.test(v)) return { n: Number(v), escrever: n => String(Math.round(n)) };
  if (/^\d+%$/.test(v)) return { n: parseInt(v, 10), escrever: n => Math.round(n) + '%' };
  return null;
}

// o que cada quadro mostrava por último: na troca de empresa a tela nasce de novo, e o número sai do da empresa anterior
const ultimos = new Map<string, number>();
let trocaAte = 0;
/** a empresa vai trocar: os quadros que nascerem agora rolam a partir do que estava na tela */
export const avisarTroca = () => { trocaAte = Date.now() + 4000; };

export function useNumeroQueRola(v: number | string, memoria?: string): number | string {
  const lido = lerNumero(v);
  const n = lido?.n ?? null;
  const [passando, setPassando] = useState<number | null>(null);
  const naTela = useRef<number | null>(null);
  useLayoutEffect(() => {
    const de = naTela.current ?? (memoria && Date.now() < trocaAte ? ultimos.get(memoria) ?? null : null);
    naTela.current = n;
    if (memoria && n !== null) ultimos.set(memoria, n);
    if (n === null || de === null || de === n || semMovimento()) return;
    const desde = performance.now();
    let quadro = 0;
    const passo = (agora: number) => {
      const k = Math.min(1, Math.max(0, (agora - desde) / DURA_MS));
      const onde = de + (n - de) * (1 - (1 - k) ** 4);
      naTela.current = k < 1 ? onde : n;
      setPassando(k < 1 ? onde : null);
      if (k < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => { cancelAnimationFrame(quadro); };
  }, [n, memoria]);
  return passando === null || !lido ? v : lido.escrever(passando);
}
