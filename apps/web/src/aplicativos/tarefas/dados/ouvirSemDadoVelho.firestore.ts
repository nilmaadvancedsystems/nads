// O cache local só para não pagar a mesma leitura duas vezes (09/11/2026). O banco do Entregas guarda os documentos no
// navegador: ao recarregar, o Firebase pede só o que mudou. Mas ele entregaria primeiro o que tem guardado, e aí a tela
// mostraria dado velho (e os efeitos que gravam sozinhos agiriam em cima dele). Este módulo entra no lugar de
// 'firebase/firestore' (alias no vite.config.ts), segura o que veio só do cache até o servidor confirmar e a tela continua
// esperando o banco, como antes. Sem rede (ou 10 s sem resposta), entrega o guardado.
//
// A aba escondida não ouve os sinais dos robôs (10/11/2026, consumo do banco). Os documentos de robo/*, config/* e
// driveIndice/* são gravados de minuto em minuto (o ponto de cada robô, o andamento da leitura do Gmail, o mapa do Drive)
// e cada gravação é uma leitura em cada navegador que ouve, inclusive com o nads escondido atrás do Alterdata a tarde toda.
// Escondida por mais de 3 min, a aba para de ouvir esses documentos; ao voltar, ouve de novo (1 leitura cada) e a tela
// recebe o que mudou. As consultas (listas) continuam ouvindo: voltar depois de 30 min pagaria a lista inteira de novo.
//
// O getDocs também passa pelo cache (10/11/2026, consumo do banco). O getDocs do Firebase paga a consulta inteira toda vez
// (os ~400 clientes a cada página carregada, todos os itens do "onde parou" a cada empresa aberta), mesmo com os documentos
// guardados no navegador. Aqui, no banco do Entregas, ele vira um ouvinte que se desliga na primeira foto do servidor: o
// ouvinte manda ao banco "até onde eu já tenho" e, com a mesma consulta lida há menos de 30 min (nesta aba, em outra, antes
// de recarregar), o banco cobra só o que mudou. Mais de 30 min: a consulta inteira, como antes.
/* eslint-disable @typescript-eslint/no-explicit-any -- embrulho genérico das assinaturas de onSnapshot */
export * from '@firebase/firestore';
import { getDoc as getDocBruto, getDocFromCache, getDocsFromCache, getDocs as getDocsBruto, getDocFromServer as getDocFromServerBruto, getDocsFromServer as getDocsFromServerBruto, onSnapshot as onSnapshotBruto, queryEqual, refEqual } from '@firebase/firestore';

const ESPERA_SEM_SERVIDOR_MS = 10 * 1000;

// ─── o medidor das leituras (10/11/2026, consumo do banco) ─────────────────────────────────────────────────────────────
// Com a coleta do Uso do sistema ligada (config/uso), conta o que chega do servidor por "coleção @ tela": o ouvinte paga
// os documentos que mudaram (a primeira foto, os da consulta inteira), o getDoc paga 1. Vai ao banco junto com o uso
// (useColetaDeUso, uso/{dia}). Conta aproximada, como o freio dos robôs: serve para achar quem gasta, não para a fatura.
let medindo = false;
let telaDaLeitura = '';
const leituras = new Map<string, number>();
let relogioDasOuvidas: ReturnType<typeof setInterval> | null = null;
let diagnosticou = false;
/** liga ou desliga o medidor (desligado, esquece o que tinha) */
export function medirLeituras(ligado: boolean) {
  medindo = ligado;
  if (!ligado) leituras.clear();
  // o diagnóstico do cache (12/11/2026): uma vez por sessão, este navegador tem o banco local do Firebase?
  if (ligado && !diagnosticou && typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
    diagnosticou = true;
    setTimeout(() => {
      indexedDB.databases().then(dbs => {
        const tem = dbs.some(d => String(d.name).startsWith('firestore/entregas/'));
        const k = '_cache-local ' + (tem ? 'ativo' : 'INATIVO');
        leituras.set(k, (leituras.get(k) || 0) + 1);
      }, () => undefined);
    }, 30 * 1000);
  }
  if (ligado && !relogioDasOuvidas && typeof window !== 'undefined') {
    relogioDasOuvidas = setInterval(() => { for (const e of escutasLigadas) marcarOuvida(colecaoDaReferencia(e.ref)); }, 2 * 60 * 1000);
  }
  if (!ligado && relogioDasOuvidas) { clearInterval(relogioDasOuvidas); relogioDasOuvidas = null; }
}

// Quanto o banco cobra de fato (11/11/2026): a consulta que volta a ser ouvida depois de 30 min paga a lista INTEIRA, mesmo
// com tudo no cache e nada mudado. O medidor contava só o que mudou e via ~12 mil leituras num dia em que os navegadores
// gastaram ~80 mil. Agora cada navegador anota (no localStorage, que as abas dividem e que sobrevive à recarga) quando cada
// coleção foi ouvida pela última vez; a primeira foto do servidor de uma coleção sem escuta nos últimos 30 min conta a
// consulta inteira, com a marca "(inteira)".
const OUVIDAS = 'nads-colecoes-ouvidas';
const JANELA_DO_BANCO_MS = 30 * 60 * 1000;
const ouvidasNaMemoria = new Map<string, number>();
function lerOuvidas(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(OUVIDAS) || '{}') as Record<string, number>; } catch { return {}; }
}
/** alguma escuta desta coleção esteve ligada neste navegador nos últimos 30 min? */
export function ouvidaHaPouco(colecao: string, agora = Date.now(), ouvidas: Record<string, number> = lerOuvidas()): boolean {
  return agora - Math.max(ouvidas[colecao] || 0, ouvidasNaMemoria.get(colecao) || 0) < JANELA_DO_BANCO_MS;
}
function marcarOuvida(colecao: string, agora = Date.now()) {
  if (agora - (ouvidasNaMemoria.get(colecao) || 0) < 60 * 1000) return;
  ouvidasNaMemoria.set(colecao, agora);
  try {
    const o = lerOuvidas();
    o[colecao] = agora;
    for (const [k, t] of Object.entries(o)) if (agora - t > 24 * 36e5) delete o[k];
    localStorage.setItem(OUVIDAS, JSON.stringify(o));
  } catch { /* sem localStorage: fica a memória */ }
}
/** a tela aberta agora (o "@ tela" das contas) */
export function definirTelaDaLeitura(tela: string) { telaDaLeitura = tela; }
/** o que se juntou desde a última vez, e zera */
export function tirarLeituras(): Record<string, number> {
  const r = Object.fromEntries(leituras);
  leituras.clear();
  return r;
}

/** A coleção de uma referência, sem os ids ("rotinas", "usuarios › id › notas" vira usuarios/[id]/notas); robo e config com o documento. */
export function colecaoDaReferencia(ref: any): string {
  try {
    let caminho = '';
    if (ref?.type === 'document' || ref?.type === 'collection') caminho = String(ref.path);
    else if (ref?._query?.collectionGroup) return '**/' + ref._query.collectionGroup;
    else caminho = String(ref?._query?.path?.canonicalString?.() || '');
    const partes = caminho.split('/').filter(Boolean);
    if (!partes.length) return '?';
    const fica = ref?.type === 'document' && partes.length === 2 && (partes[0] === 'robo' || partes[0] === 'config');
    return partes.map((p, i) => (i % 2 === 1 && !fica ? '[id]' : p)).join('/');
  } catch { return '?'; }
}

// Duas escutas da mesma consulta no mesmo navegador: o banco manda (e cobra) uma vez só, e as duas recebem. Conta só a mais
// antiga ainda ligada (a que de fato trouxe do servidor); a outra é servida pela primeira.
const escutasLigadas: { ref: any }[] = [];
const mesmaConsulta = (a: any, b: any) => {
  try {
    if (a?.type === 'document' || b?.type === 'document') return a?.type === b?.type && refEqual(a, b);
    return queryEqual(a, b);
  } catch { return false; }
};
/** Esta escuta é a que conta (nenhuma mais antiga, ainda ligada, ouve a mesma consulta)? */
export function escutaQueConta(eu: { ref: any }, ligadas: readonly { ref: any }[] = escutasLigadas): boolean {
  for (const outra of ligadas) {
    if (outra === eu) return true;
    if (mesmaConsulta(outra.ref, eu.ref)) return false;
  }
  return true;
}

function contar(ref: any, n: number, semCache = false, inteira = false) {
  if (!medindo || n <= 0) return;
  const k = colecaoDaReferencia(ref) + (inteira ? ' (inteira)' : '') + (semCache ? ' (sem cache)' : '') + ' @ ' + (telaDaLeitura || '?');
  leituras.set(k, (leituras.get(k) || 0) + n);
}

/**
 * Quantos documentos esta foto cobrou (0 = veio do cache ou só mudou o estado local). anterior.doCache: a última foto do
 * cache trouxe documentos (a primeira do servidor, depois dela, é só o que mudou); sem ela, a consulta veio inteira.
 */
function cobradosNaFoto(s: any, anterior: { conteudo: string | null; doCache?: boolean; servidor?: boolean }): number {
  if (s?.metadata?.fromCache && typeof s.docChanges === 'function' && !anterior.servidor) anterior.doCache = s.docChanges().length > 0;
  if (!s?.metadata || s.metadata.fromCache || s.metadata.hasPendingWrites) return 0;
  if (typeof s.docChanges === 'function') return s.docChanges().length;
  const conteudo = JSON.stringify(s.exists?.() ? s.data?.() : null);
  if (conteudo === anterior.conteudo) return 0;
  anterior.conteudo = conteudo;
  return 1;
}
const PAUSA_DA_ABA_ESCONDIDA_MS = 3 * 60 * 1000;
/** Os documentos que param de ser ouvidos com a aba escondida: os sinais dos robôs e as configurações. */
const PAUSA_NA_ABA_ESCONDIDA = /^(robo|config|driveIndice)\/[^/]+$/;

interface OpcoesDaPausa {
  pausaMs: number;
  escondida: () => boolean;
  agendar: (f: () => void, ms: number) => unknown;
  cancelar: (t: unknown) => void;
}

/**
 * Liga o ouvinte já e o desliga depois de pausaMs com a aba escondida; a aba que aparece religa. aoMudar() vem do
 * visibilitychange; parar() desliga de vez.
 */
export function criarPausaDaAbaEscondida(ligar: () => () => void, o: OpcoesDaPausa) {
  let desligar: (() => void) | null = ligar();
  let relogio: unknown = null;
  let parado = false;
  const pararRelogio = () => { if (relogio !== null) { o.cancelar(relogio); relogio = null; } };
  return {
    aoMudar() {
      if (parado) return;
      if (o.escondida()) {
        if (desligar && relogio === null) {
          relogio = o.agendar(() => { relogio = null; if (desligar) { desligar(); desligar = null; } }, o.pausaMs);
        }
        return;
      }
      pararRelogio();
      if (!desligar) desligar = ligar();
    },
    ligado: () => !!desligar,
    parar() {
      parado = true;
      pararRelogio();
      if (desligar) { desligar(); desligar = null; }
    },
  };
}

type Foto = {
  metadata: { fromCache: boolean };
  docChanges?: () => unknown[];
  size?: number;
  exists?: () => boolean;
  data?: () => unknown;
};

interface OpcoesDoFiltro {
  esperaMs: number;
  agendar: (f: () => void, ms: number) => unknown;
  cancelar: (t: unknown) => void;
  online: () => boolean;
  /** a tela que só mostra: o guardado aparece na hora (onSnapshotNaHora) */
  naHora?: boolean;
}

const conteudoDoDocumento = (s: Foto) => JSON.stringify(s.exists?.() ? s.data?.() : null);

/** Decide o que chega na tela: nada só do cache enquanto há servidor, e depois só mudança de dados (sem as de metadados). */
export function criarFiltroDeFotos<F extends Foto>(entregar: (s: F) => void, o: OpcoesDoFiltro) {
  let liberado = false;
  let guardada: F | null = null;
  let relogio: unknown = null;
  let ultimoConteudo: string | null = null;

  const pararRelogio = () => { if (relogio !== null) { o.cancelar(relogio); relogio = null; } };
  const passar = (s: F) => {
    if (!s.docChanges) ultimoConteudo = conteudoDoDocumento(s);
    entregar(s);
  };
  return {
    chegou(s: F) {
      if (!liberado) {
        // o guardado vazio espera o servidor: "nada aqui" seria mentira num computador que nunca abriu a tela
        const mostrarJa = o.naHora && (s.docChanges ? (s.size || 0) > 0 : !!s.exists?.());
        if (s.metadata.fromCache && o.online() && !mostrarJa) {
          guardada = s;
          if (relogio === null) {
            relogio = o.agendar(() => {
              relogio = null;
              if (liberado || !guardada) return;
              liberado = true;
              passar(guardada);
            }, o.esperaMs);
          }
          return;
        }
        liberado = true;
        pararRelogio();
        passar(s);
        return;
      }
      if (s.docChanges ? s.docChanges().length > 0 : conteudoDoDocumento(s) !== ultimoConteudo) passar(s);
    },
    parar: pararRelogio,
  };
}

function ouvir(ref: any, ...args: any[]): () => void { return ouvirCom(false, ref, ...args); }
function ouvirCom(naHora: boolean, ref: any, ...args: any[]): () => void {
  const bruto = onSnapshotBruto as (...a: any[]) => () => void;
  if (ref?.firestore?.app?.name !== 'entregas') return bruto(ref, ...args);
  const temOpcoes = !!args[0] && typeof args[0] === 'object' && !('next' in args[0]);
  const opcoes = temOpcoes ? args[0] : {};
  if (opcoes.includeMetadataChanges) return bruto(ref, ...args);
  const alvo = args[temOpcoes ? 1 : 0];
  const observador = typeof alvo === 'function'
    ? { next: alvo, error: args[temOpcoes ? 2 : 1], complete: args[temOpcoes ? 3 : 2] }
    : alvo;
  const filtro = criarFiltroDeFotos<Foto>(s => observador.next?.(s), {
    esperaMs: ESPERA_SEM_SERVIDOR_MS,
    naHora,
    agendar: (f, ms) => setTimeout(f, ms),
    cancelar: t => clearTimeout(t as ReturnType<typeof setTimeout>),
    online: () => typeof navigator === 'undefined' || navigator.onLine !== false,
  });
  const anterior = { conteudo: null as string | null, doCache: false, servidor: false };
  const ligar = () => {
    const eu = { ref };
    escutasLigadas.push(eu);
    const tirar = () => { const i = escutasLigadas.indexOf(eu); if (i >= 0) escutasLigadas.splice(i, 1); };
    const pararBruto = bruto(ref, { ...opcoes, includeMetadataChanges: true }, {
      next: (s: Foto) => {
        if (medindo && escutaQueConta(eu)) {
          const primeiraDoServidor = !anterior.servidor && !s.metadata.fromCache && !(s as any).metadata.hasPendingWrites;
          const colecao = colecaoDaReferencia(ref);
          let n = cobradosNaFoto(s, anterior);
          // a consulta sem escuta nos últimos 30 min: o banco cobra a lista inteira (no mínimo 1, mesmo vazia)
          const inteira = primeiraDoServidor && typeof s.docChanges === 'function' && !ouvidaHaPouco(colecao);
          if (inteira) n = Math.max(1, Number((s as any).size) || 0);
          contar(ref, n, primeiraDoServidor && typeof s.docChanges === 'function' && !anterior.doCache, inteira);
          if (primeiraDoServidor) anterior.servidor = true;
          marcarOuvida(colecao);
        }
        filtro.chegou(s);
      },
      error: (e: unknown) => { tirar(); filtro.parar(); observador.error?.(e); },
      complete: () => observador.complete?.(),
    });
    return () => { tirar(); pararBruto(); };
  };
  if (ref?.type !== 'document' || !PAUSA_NA_ABA_ESCONDIDA.test(String(ref.path)) || typeof document === 'undefined') {
    const parar = ligar();
    return () => { filtro.parar(); parar(); };
  }
  // o mesmo filtro nas religações: a foto do cache, igual à última entregue, não volta à tela
  const pausa = criarPausaDaAbaEscondida(ligar, {
    pausaMs: PAUSA_DA_ABA_ESCONDIDA_MS,
    escondida: () => document.visibilityState === 'hidden',
    agendar: (f, ms) => setTimeout(f, ms),
    cancelar: t => clearTimeout(t as ReturnType<typeof setTimeout>),
  });
  const aoMudar = () => pausa.aoMudar();
  document.addEventListener('visibilitychange', aoMudar);
  pausa.aoMudar();
  return () => { document.removeEventListener('visibilitychange', aoMudar); filtro.parar(); pausa.parar(); };
}

export const onSnapshot = ouvir as unknown as typeof onSnapshotBruto;

/**
 * O onSnapshot das telas que SÓ MOSTRAM (22/12/2026, o dono: "Sim, mostra na hora", para Insights, Feedbacks, Saúde do banco e
 * Registro de alterações): entrega o que está guardado neste computador e, quando o servidor responde, o que mudou. Não use
 * onde a tela trabalha com o número ou algum efeito grava sozinho: por ~1 s o dado pode ser antigo.
 */
export const onSnapshotNaHora = ((ref: any, ...args: any[]) => ouvirCom(true, ref, ...args)) as unknown as typeof onSnapshotBruto;

/** O guardado neste computador (o documento ou a consulta), sem ir ao banco; null = nada guardado. Só para as mesmas telas. */
export async function soOGuardado(ref: any): Promise<any | null> {
  try {
    if (ref?.type === 'document') { const s = await getDocFromCache(ref); return s.exists() ? s : null; }
    const s = await getDocsFromCache(ref);
    return s.size ? s : null;
  } catch { return null; }
}

/** Uma foto da consulta por um ouvinte que se desliga na primeira resposta (a primeira que o filtro de ouvir() deixa passar). */
export function umaFotoPeloOuvinte<T>(ouvirUmaVez: (chegou: (s: T) => void, falhou: (e: unknown) => void) => () => void): Promise<T> {
  return new Promise((pronto, falhou) => {
    let parar: (() => void) | null = null;
    let chegou = false;
    parar = ouvirUmaVez(s => {
      if (chegou) return;
      chegou = true;
      pronto(s);
      if (parar) parar(); else queueMicrotask(() => parar?.());
    }, falhou);
  });
}

function lerConsulta(q: any): Promise<any> {
  if (q?.firestore?.app?.name !== 'entregas') return getDocsBruto(q);
  return umaFotoPeloOuvinte((chegou, falhou) => ouvir(q, chegou, falhou));
}

export const getDocs = lerConsulta as unknown as typeof getDocsBruto;

function lerDocumento(ref: any): Promise<any> {
  const p = getDocBruto(ref);
  if (ref?.firestore?.app?.name === 'entregas' && medindo) p.then(s => { if (!s.metadata.fromCache) contar(ref, 1); }, () => {});
  return p;
}

export const getDoc = lerDocumento as unknown as typeof getDocBruto;

// as leituras direto do servidor também entram no medidor (30/12/2026): passavam por fora, e as Tarefas reliam a lista inteira a cada
// gravação sem ninguém ver
export const getDocFromServer = ((ref: any) => {
  const p = getDocFromServerBruto(ref);
  if (ref?.firestore?.app?.name === 'entregas' && medindo) p.then(() => contar(ref, 1, true), () => {});
  return p;
}) as unknown as typeof getDocFromServerBruto;
export const getDocsFromServer = ((q: any) => {
  const p = getDocsFromServerBruto(q);
  if (q?.firestore?.app?.name === 'entregas' && medindo) p.then(s => contar(q, Math.max(1, s.size), true, true), () => {});
  return p;
}) as unknown as typeof getDocsFromServerBruto;
