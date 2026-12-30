// A barrinha de carregamento no topo da página, igual à do GitHub, no vermelho da marca. Qualquer tela
// avisa que está carregando com useCarregando(true); enquanto alguém estiver carregando, a barra anda
// devagar até quase o fim; quando todos terminam, ela completa e some. Carregamento rápido (menos de
// 150 ms) nem aparece. Dentro de uma etapa da Tarefas, a barra é a dela (no alto da página, de ponta a
// ponta): esta só conta a ela quando começa e termina.
import { animate, utils } from 'animejs';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ENTRAR, prefereMenosMovimento } from './animacao';
import { origemDoPai } from './origem';

let ativos = 0;
const ouvintes = new Set<() => void>();
function mudar(d: number) {
  ativos = Math.max(0, ativos + d);
  for (const f of ouvintes) f();
}
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export const algumCarregando = () => ativos > 0;

// o que está enviando ou gravando sem a barra do topo (o extrato subindo ao Drive...): a página não atualiza no meio
// (Vitor, 12/11/2026: "se o processo estiver rolando, bloqueie a atualização da página")
const ocupados = new Map<number, string>();
let proximoOcupado = 0;

/** Enquanto ativo, o Atualizar da versão nova fica travado com este motivo ("Espere terminar de enviar ao Drive."). */
export function useOcupado(ativo: boolean, motivo: string): void {
  useEffect(() => {
    if (!ativo) return;
    const id = ++proximoOcupado;
    ocupados.set(id, motivo);
    for (const f of ouvintes) f();
    return () => { ocupados.delete(id); for (const f of ouvintes) f(); };
  }, [ativo, motivo]);
}

/**
 * O mesmo para o que continua depois que a tela fecha (o arquivo de GB subindo ao Drive): até a promessa terminar, a página não se
 * atualiza sozinha e o navegador pergunta antes de fechar. Devolve a mesma promessa.
 */
export function ocupadoAte<T>(motivo: string, promessa: Promise<T>): Promise<T> {
  const id = ++proximoOcupado;
  const segurar = (ev: BeforeUnloadEvent) => { ev.preventDefault(); };
  ocupados.set(id, motivo);
  window.addEventListener('beforeunload', segurar);
  for (const f of ouvintes) f();
  return promessa.finally(() => { ocupados.delete(id); window.removeEventListener('beforeunload', segurar); for (const f of ouvintes) f(); });
}

/** Por que esperar para atualizar a página ('' = pode): o que está enviando, ou a barra do topo andando. */
export function motivoParaEsperar(): string {
  for (const m of ocupados.values()) return m;
  return ativos > 0 ? 'Espere terminar de carregar.' : '';
}

/** O motivoParaEsperar ao vivo (o botão Atualizar se redesenha quando começa ou termina). */
export const useMotivoParaEsperar = (): string => useSyncExternalStore(assinar, motivoParaEsperar, () => '');

/** A tela está carregando algo (dado do banco, arquivo…): a barra do topo aparece enquanto for true. */
export function useCarregando(ativo: boolean): void {
  useEffect(() => {
    if (!ativo) return;
    mudar(1);
    return () => mudar(-1);
  }, [ativo]);
}

/**
 * Enquanto a promessa não termina, a barra do topo anda: para o que carrega fora de uma tela (o pedaço do site que está
 * chegando, comum/pedaco.tsx no web; revisão da UI, 18/10/2026). Devolve a mesma promessa.
 */
export function carregandoAte<T>(promessa: Promise<T>): Promise<T> {
  mudar(1);
  return promessa.finally(() => mudar(-1));
}

let semEspera = false;
// o N no vidro, por cima da tela inteira a cada troca (09/11/2026), saiu (03/12/2026, o dono: "toda vez que troco a tela pisca o
// loading, tá me dando dor no olho"; "remove essa quantidade de loading excessiva"): na troca de tela, só a barra do topo

/**
 * Trocar de tela (09/11/2026: "o sistema dá uma travada… deixe um feedback"): a barra aparece no clique, sem os 150 ms de
 * espera; só depois de ela ser pintada a tela nova começa a desenhar (desenhando, o navegador não pinta nada) e ela fica
 * até o navegador desocupar. Quem ainda busca dados segue com o useCarregando.
 */
export function trocarDeTelaComBarra<T>(navegar: () => T): Promise<T> {
  semEspera = true;
  mudar(1);
  const soltar = () => { semEspera = false; mudar(-1); };
  return new Promise(resolver => {
    let foi = false;
    const seguir = () => {
      if (foi) return;
      foi = true;
      resolver(navegar());
      if (typeof requestIdleCallback === 'function') requestIdleCallback(soltar, { timeout: 4000 });
      else setTimeout(soltar, 200);
    };
    requestAnimationFrame(() => requestAnimationFrame(seguir));
    // com a aba em segundo plano não há quadros: o limite garante que a navegação nunca fica presa
    setTimeout(seguir, 80);
  });
}

type Fase = 'parada' | 'andando' | 'terminando';

/** A barra em si: vai uma vez só, no alto da página (main.tsx). */
export function BarraDeCarregamento() {
  const carregando = useSyncExternalStore(assinar, algumCarregando, algumCarregando);
  const [fase, setFase] = useState<Fase>('parada');
  const [pai] = useState(origemDoPai);

  // dentro de uma etapa da Tarefas: avisa a de fora (a barra aparece lá)
  useEffect(() => {
    if (pai) window.parent.postMessage({ nads: 'carregando', ativo: carregando }, pai);
  }, [pai, carregando]);

  useEffect(() => {
    if (carregando) {
      if (fase === 'andando') return;
      if (semEspera) { setFase('andando'); return; }
      const t = setTimeout(() => setFase('andando'), fase === 'terminando' ? 0 : 150);
      return () => clearTimeout(t);
    }
    if (fase === 'andando') setFase('terminando');
  }, [carregando, fase]);

  // o movimento é do animejs (01/10/2026), por scaleX (só transform): andando, corre no começo e freia perto do fim (nunca chega sozinha);
  // terminando, completa num instante e apaga; sem movimento, só aparece e some
  const barra = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = barra.current;
    if (!el) return;
    if (fase === 'andando') {
      if (prefereMenosMovimento()) { utils.set(el, { scaleX: 0.6, opacity: 1 }); return; }
      const a = animate(el, { scaleX: [0, 0.88], opacity: [1, 1], duration: 9000, ease: 'out(5)' });
      return () => { a.pause(); };
    }
    if (fase === 'terminando') {
      const a = animate(el, { scaleX: 1, duration: prefereMenosMovimento() ? 0 : 200, ease: ENTRAR, onComplete: () => {
        animate(el, { opacity: 0, duration: prefereMenosMovimento() ? 0 : 240, ease: 'linear', onComplete: () => setFase('parada') });
      } });
      return () => { a.pause(); };
    }
    utils.set(el, { scaleX: 0, opacity: 0 });
  }, [fase]);

  if (pai) return null;
  return <div ref={barra} className={'barra-carregamento ' + fase} role="progressbar" aria-hidden={fase === 'parada'} aria-label="Carregando" />;
}
