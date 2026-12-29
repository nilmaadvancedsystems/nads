// O modo desenvolvedor (Vitor, 06/10/2026: "é livre, não grava nada no banco e são dados hipotéticos"; "deixe a aplicação
// rodar normal… estou na 292 e quero ver dados da 292"). Ligado no perfil (neste navegador), o app lê o banco de verdade
// e funciona normal, mas nada vai para o banco: a gravação (setDoc, updateDoc, deleteDoc e o commit do lote) finge que
// gravou — o que a pessoa fez fica só nesta sessão, na tela — e os pedidos que disparam ação (addDoc: e-mail, robô, IA)
// são recusados. Ficam livres só o que não altera dado: os pedidos para ler o Drive (aberturasDrive, pedidosMapaDrive) e
// o registro do login (nadsSessoes). Ligar ou desligar recarrega a página (desligado, volta tudo ao que está no banco).
// A interface muda de cor (data-dev no <html>; em dezembro, o tema de Natal), para nunca confundir com o uso de verdade.
import { useRetorno } from '@nads/ui';
import { useEffect, useSyncExternalStore } from 'react';
import { travar, travarLote, travarPedido } from './disjuntorDeGravacao';
import { aplicarNatal } from './natal';
import { CHAVE_DO_MODO_DEV as CHAVE, EVENTO_BLOQUEADO, MENSAGEM_BLOQUEADO, modoDevLigado } from './travaDoModoDev';

// a chave e a mensagem moram em travaDoModoDev.ts (sem imports, para a Área do Cliente usar sem levar o disjuntor)
export { EVENTO_BLOQUEADO, MENSAGEM_BLOQUEADO };
const EVENTO = 'nads-modo-desenvolvedor';

/** O que pode gravar mesmo no modo desenvolvedor (não altera dado de ninguém). */
// o pedido do balancete ao robô do Alterdata (Vitor, 14/10/2026: "não tem como pedir o balancete no modo dev"): o robô só
// gera o relatório no Contábil e salva o arquivo; a importação que vem depois continua fingida (só na tela)
// o Lançatudo (18/11/2026: "deixa apenas para dev, vou testar com uma empresa de verdade"): a tela só existe no modo
// desenvolvedor; as regras, as contas aprendidas e as escolhas de cada mês ficam guardadas de verdade (só ela usa esse lugar)
// o Bater ponto (21/12/2026, o dono: "tem que ter como bater no modo dev"): a batida é a hora de verdade da própria pessoa, não um
// dado de teste; só a batida (pontoNads/{uid}/batidas), o resto do Ponto continua fingido
// os Ajustes da Sona (29/12/2026: "que eu consigo fazer e salvar direto"): a tela é só do desenvolvedor, e o que o dono
// marca nela vale de verdade, também no modo desenvolvedor (só esse documento)
const LIVRES = [/^aberturasDrive(\/|$)/, /^pedidosMapaDrive(\/|$)/, /^nadsSessoes(\/|$)/, /^extrator\/[^/]+\/lancatudo(\/|$)/, /^pontoNads\/[^/]+\/batidas(\/|$)/, /^config\/whatsappAjustes$/];

// o Baixar da conversa do WhatsApp (08/12/2026): o robô só busca o arquivo, e nada vai ao cliente; o resto do WhatsApp continua parado
const pedidoLivre = (a: readonly unknown[]) => caminhoDe(a[0]) === 'solicitacoesEmail' && (a[1] as { tipo?: unknown } | undefined)?.tipo === 'whatsapp-arquivo';

export function modoDesenvolvedor(): boolean {
  return modoDevLigado();
}

// a interface azul (o CSS troca o vermelho da marca pelo azul quando o <html> tem data-dev)
// e o tema de Natal: nasceu no modo desenvolvedor (Vitor, 01/12/2026: "coloca no modo DEV") e foi para todos ("pode colocar
// na versão final"), até o Dia de Reis (comum/natal.ts). A classe natal traz o vermelho e o verde, a neve e o pisca-pisca
// (nads.css, "O tema de Natal"; @nads/ui natal.tsx); no modo desenvolvedor, ela também troca o azul dele
if (typeof document !== 'undefined') {
  document.documentElement.toggleAttribute('data-dev', modoDesenvolvedor());
  // a classe natal e a fonte natalina do Feliz NADStal, só com o tema ligado (no período e sem a pessoa ter desligado em
  // Minha conta › Preferências; comum/natal.ts)
  aplicarNatal();
}

export function definirModoDesenvolvedor(ligado: boolean) {
  try { if (ligado) localStorage.setItem(CHAVE, '1'); else localStorage.removeItem(CHAVE); } catch { /* sem armazenamento: não liga */ }
  window.dispatchEvent(new Event(EVENTO));
  // recarrega: o que foi feito no modo (só na tela) some, e volta tudo ao que está no banco
  window.location.reload();
}

/** O app está ligado ao banco? (o site do banco; no modo desenvolvedor também: lê de verdade, só não grava) */
export function ligadoAoBanco(): boolean {
  return import.meta.env.VITE_FONTE === 'banco';
}

function assinar(f: () => void) {
  window.addEventListener(EVENTO, f);
  window.addEventListener('storage', f);
  return () => { window.removeEventListener(EVENTO, f); window.removeEventListener('storage', f); };
}

/** O modo desenvolvedor, ao vivo (o mesmo em todas as guias e nas ferramentas dentro da Tarefa). */
/**
 * A janela pode abrir sozinha? No modo desenvolvedor, não (a regra do Vitor, 11/12/2026: "popup é só quando pede, no modo dev"): lá
 * ela só abre pelo ⚡ Dados de teste. Toda janela que abre sozinha pergunta aqui antes.
 */
export function usePopupSozinho(): boolean {
  const [dev] = useModoDesenvolvedor();
  return !dev;
}

export function useModoDesenvolvedor(): [boolean, (ligado: boolean) => void] {
  const ligado = useSyncExternalStore(assinar, modoDesenvolvedor, () => false);
  return [ligado, definirModoDesenvolvedor];
}

/** Grava neste caminho do banco? No modo desenvolvedor, não (só o que é livre). */
function gravaDeVerdade(caminho = ''): boolean {
  return !modoDesenvolvedor() || LIVRES.some(r => r.test(caminho));
}

const caminhoDe = (ref: unknown) => (ref && typeof ref === 'object' && 'path' in ref ? String((ref as { path: unknown }).path) : '');

// a gravação de verdade passa também pelo disjuntor (disjuntorDeGravacao.ts, 07/11/2026): o mesmo documento gravado sem
// parar (um ciclo) para por uns minutos, com aviso na auditoria

/** setDoc / updateDoc / deleteDoc com a trava: no modo desenvolvedor, finge que gravou (a tela segue com o que a pessoa fez). */
export function guardar<A extends unknown[], R>(gravar: (...a: A) => Promise<R>): (...a: A) => Promise<R> {
  const comDisjuntor = travar(gravar);
  return (...a: A) => (gravaDeVerdade(caminhoDe(a[0])) ? comDisjuntor(...a) : Promise.resolve(undefined as R));
}

/** addDoc com a trava: os pedidos que disparam ação (e-mail, robô, IA) são recusados no modo desenvolvedor. */
export function guardarPedido<A extends unknown[], R>(gravar: (...a: A) => Promise<R>): (...a: A) => Promise<R> {
  const comDisjuntor = travarPedido(gravar);
  return (...a: A) => {
    if (gravaDeVerdade(caminhoDe(a[0])) || pedidoLivre(a)) return comDisjuntor(...a);
    window.dispatchEvent(new CustomEvent(EVENTO_BLOQUEADO));
    return Promise.reject(new Error(MENSAGEM_BLOQUEADO));
  };
}

/** O lote do Firestore com a trava no commit (no modo desenvolvedor, finge que gravou). */
export function guardarLote<L extends { commit: () => Promise<void> }>(loteBruto: L): L {
  const lote = travarLote(loteBruto);
  const commit = lote.commit.bind(lote);
  lote.commit = () => (gravaDeVerdade() ? commit() : Promise.resolve());
  return lote;
}

/** Na casca de cada aplicativo: quando o modo desenvolvedor recusa um pedido (e-mail, robô, IA), o aviso em cima. */
export function useAvisoDeBloqueio() {
  const { aviso } = useRetorno();
  useEffect(() => {
    let ultimo = 0;
    const f = () => {
      if (Date.now() - ultimo < 4000) return;
      ultimo = Date.now();
      aviso({ tom: 'info', titulo: 'Modo desenvolvedor', texto: 'Nada foi enviado (e-mail, robô e IA ficam parados no modo).' });
    };
    window.addEventListener(EVENTO_BLOQUEADO, f);
    return () => window.removeEventListener(EVENTO_BLOQUEADO, f);
  }, [aviso]);
}
