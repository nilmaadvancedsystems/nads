// Os movimentos que atravessam a tela (29/12/2026; o dono, depois da senha e da pasta: "faz todas as animacoes"): a guia
// carimbada que vai para Todas, a solicitação que se dobra num envelope e vira a linha dela, o quadro do Início que cresce e
// vira a tela, e a marca da empresa que sobe para o lugar da outra. Cada um espera o seu passo e devolve o controle a quem
// chamou, que só então muda os dados. Quem pediu menos movimento não espera nada.
import { MOLA, MOLA_CALMA, semMovimento } from './movimento';
import { avisarTroca } from './numeroQueRola';
import './movimentosDaTela.css';

const esperar = (ms: number) => new Promise<void>(pronto => setTimeout(pronto, ms));
const SUAVE = 'cubic-bezier(.5, 0, .2, 1)';
/** as peças soltas ficam dentro da Área, para terem as cores dela */
const casa = (de: Element | null) => de?.closest('.cli-app') ?? document.querySelector('.cli-app') ?? document.body;
const naTela = (el: Element | null): el is HTMLElement => !!el && el.getClientRects().length > 0;

function solta(classe: string, onde: Element): HTMLElement {
  const el = document.createElement('div');
  el.className = classe;
  el.setAttribute('aria-hidden', 'true');
  onde.append(el);
  return el;
}
/** a Área tem um zoom próprio no computador: o que se mede na tela se divide por ele para virar estilo */
const zoomDe = (el: Element) => (el as Element & { currentCSSZoom?: number }).currentCSSZoom || 1;
/** põe a peça solta exatamente em cima do lugar */
function por(el: HTMLElement, r: { left: number; top: number; width: number; height: number }) {
  const z = zoomDe(el);
  Object.assign(el.style, { left: r.left / z + 'px', top: r.top / z + 'px', width: r.width / z + 'px', height: r.height / z + 'px' });
}

/** "Já paguei": o carimbo bate na linha, ela voa para a aba Todas e o lugar dela fecha. Depois disto a guia pode sair. */
export async function carimbarGuia(id: string): Promise<void> {
  if (semMovimento()) return;
  const li = document.querySelector<HTMLElement>('li[data-guia="' + CSS.escape(id) + '"]');
  if (!naTela(li) || li.classList.contains('carimbada')) return;
  await esperar(160); // a janela da pergunta acabando de fechar
  const carimbo = solta('cli-carimbo', li);
  carimbo.textContent = 'Paga';
  li.classList.add('carimbada');
  const parado = 'translate(-50%, -50%) rotate(-8deg) ';
  carimbo.animate([{ opacity: 0, transform: parado + 'scale(2.8)' }, { opacity: 1, offset: .55 }, { opacity: 1, transform: parado + 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.6, 0, .9, .5)', fill: 'both' });
  // a pancada: a linha cede e volta
  li.animate([{ transform: 'none' }, { transform: 'scale(.985) translateY(2px)', offset: .3 }, { transform: 'none' }], { duration: 380, delay: 250, easing: 'ease-out' });
  await esperar(1050);

  const r = li.getBoundingClientRect();
  const aba = document.querySelector('.cli-gu-abas [data-aba="todas"], .cli-ini-partes .step-pill:last-of-type');
  if (naTela(aba)) {
    const voa = li.cloneNode(true) as HTMLElement;
    voa.classList.remove('carimbada');
  voa.classList.add('cli-voa');
    voa.setAttribute('aria-hidden', 'true');
    // dentro de uma lista igual, para a linha continuar com o desenho dela
    const lista = (li.parentElement ?? li).cloneNode(false) as HTMLElement;
    lista.style.display = 'contents';
    lista.append(voa);
    casa(li).append(lista);
    por(voa, r);
    const a = aba.getBoundingClientRect(), z = zoomDe(voa);
    const x = (a.left + a.width / 2 - r.left - r.width / 2) / z, y = (a.top + a.height / 2 - r.top - r.height / 2) / z;
    // dois tempos na mesma peça: o encolher anda na frente, e o caminho faz uma curva
    voa.animate([{ translate: '0 0' }, { translate: x * .35 + 'px ' + (y * .5 + 26) + 'px', offset: .45 }, { translate: x + 'px ' + y + 'px' }], { duration: 640, easing: SUAVE, fill: 'both' });
    voa.animate([{ scale: 1 }, { scale: .3, offset: .5 }, { scale: .1 }], { duration: 640, easing: SUAVE, fill: 'both' });
    voa.animate([{ opacity: 1 }, { opacity: 1, offset: .82 }, { opacity: 0 }], { duration: 640, fill: 'both' });
    aba.animate([{ transform: 'none' }, { transform: 'scale(1.12)', offset: .35 }, { transform: 'none' }], { duration: 420, delay: 600, easing: MOLA_CALMA });
    setTimeout(() => { lista.remove(); }, 700);
  }
  // a última do grupo leva o grupo inteiro
  const grupo = li.closest<HTMLElement>('.cli-gu-grupo, .cli-ini-grupo, .cli-ini-dia');
  const some = grupo && grupo.querySelectorAll('li[data-guia]').length === 1 ? grupo : li;
  li.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' });
  some.style.overflow = 'hidden';
  some.style.minHeight = '0';
  some.animate([{ height: some.offsetHeight + 'px' }, { height: '0px', paddingTop: '0px', paddingBottom: '0px', marginTop: '0px', marginBottom: '0px', borderTopWidth: '0px', borderBottomWidth: '0px', opacity: 0 }], { duration: 420, delay: 120, easing: SUAVE, fill: 'forwards' });
  await esperar(560);
}

const ENVELOPE = { width: 150, height: 98 };

/** A solicitação foi: o formulário vira uma folha, entra no envelope e ele fecha. Devolve o voo, para depois que a linha dela
 *  existir na lista. */
export const dobrarNoEnvelope = (raiz: ParentNode = document): Promise<() => Promise<void>> => dobrar(raiz).catch(() => async () => undefined);
async function dobrar(raiz: ParentNode): Promise<() => Promise<void>> {
  const form = raiz.querySelector<HTMLElement>('.cli-cx-nova');
  if (semMovimento() || !naTela(form)) return async () => undefined;
  const f = form.getBoundingClientRect();
  const palco = solta('cli-envelope', casa(form));
  // no meio do formulário, mas sempre dentro da tela
  const meioX = f.left + f.width / 2;
  const meioY = Math.min(Math.max((Math.max(f.top, 0) + Math.min(f.bottom, window.innerHeight)) / 2, 130), window.innerHeight - 90);
  const z = zoomDe(palco), largo = ENVELOPE.width * z, alto = ENVELOPE.height * z;
  por(palco, { left: meioX - largo / 2, top: meioY - alto / 2, width: largo, height: alto });
  palco.innerHTML = '<svg class="env-fundo" viewBox="0 0 150 98"><rect x="1" y="1" width="148" height="96" rx="10"/></svg>'
    + '<svg class="env-aba" viewBox="0 0 150 60"><path d="M8 1h134a7 7 0 0 1 4.6 12L82 56a11 11 0 0 1-14 0L3.4 13A7 7 0 0 1 8 1Z"/></svg>'
    + '<div class="env-folha"><i></i><i></i><i></i><i></i></div>'
    + '<svg class="env-frente" viewBox="0 0 150 98"><path d="M1 14 66 58a16 16 0 0 0 18 0l65-44v73a10 10 0 0 1-10 10H11A10 10 0 0 1 1 87Z"/></svg>';
  const peca = (c: string) => palco.querySelector<HTMLElement>('.' + c)!;
  const folha = peca('env-folha'), aba = peca('env-aba');
  const p = palco.getBoundingClientRect();
  // a folha nasce do tamanho do formulário (o que aparece dele)
  const doForm = Math.min(f.height, window.innerHeight);
  form.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' });
  const larga = f.width / 122 / z, alta = doForm / 84 / z;
  const inicio = (f.left + f.width / 2 - p.left - p.width / 2) / z + 'px ' + (Math.max(f.top, 0) + doForm / 2 - p.top - p.height / 2) / z + 'px';
  folha.animate([{ translate: inicio, scale: larga + ' ' + alta }, { translate: '0 -62px', scale: '1 1' }], { duration: 560, easing: 'cubic-bezier(.6, 0, .15, 1)', fill: 'both' });
  folha.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, fill: 'both' });
  for (const c of ['env-fundo', 'env-frente']) peca(c).animate([{ opacity: 0, transform: 'translateY(26px) scale(.7)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 200, easing: MOLA, fill: 'both' });
  aba.animate([{ opacity: 0, transform: 'translateY(26px) scale(.7, -.7)' }, { opacity: 1, transform: 'scale(1, -1)' }], { duration: 520, delay: 200, easing: MOLA, fill: 'both' });
  await esperar(640);
  folha.animate([{ translate: '0 -62px' }, { translate: '0 2px' }], { duration: 300, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'both' });
  await esperar(280);
  // a aba desce e passa para a frente
  aba.animate([{ transform: 'scale(1, -1)', zIndex: 1 }, { transform: 'scale(1, 0)', zIndex: 4, offset: .5 }, { transform: 'none', zIndex: 4 }], { duration: 320, easing: 'ease-in-out', fill: 'both' });
  palco.animate([{ transform: 'none' }, { transform: 'scale(1.06, .95)', offset: .4 }, { transform: 'none' }], { duration: 360, delay: 260, easing: 'ease-out' });
  await esperar(520);

  return async () => {
    // a linha nova (no celular a lista está escondida: vai para o título da conversa)
    const ondeFica = () => [...raiz.querySelectorAll('.cli-cx-item[aria-current="true"], .cli-cx-cabeca h2')].find(naTela);
    for (let i = 0; i < 20 && !ondeFica(); i++) await esperar(20);
    const alvo = ondeFica();
    if (!alvo) { await palco.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished; palco.remove(); return; }
    const a = alvo.getBoundingClientRect();
    const x = (a.left + Math.min(a.width / 2, 120) - meioX) / z, y = (a.top + a.height / 2 - meioY) / z;
    alvo.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 460 });
    palco.animate([{ translate: '0 0' }, { translate: x * .45 + 'px ' + (y * .6 - 40) + 'px', offset: .5 }, { translate: x + 'px ' + y + 'px' }], { duration: 560, easing: SUAVE, fill: 'both' });
    palco.animate([{ scale: 1, rotate: '0deg' }, { scale: .6, rotate: '-9deg', offset: .5 }, { scale: .24, rotate: '0deg' }], { duration: 560, easing: SUAVE, fill: 'both' });
    palco.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, delay: 420, fill: 'both' });
    await esperar(450);
    alvo.animate([{ opacity: 0, transform: 'translateX(-10px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 480, easing: MOLA_CALMA });
    await esperar(160);
    palco.remove();
  };
}

// ---------- o quadro que vira a tela ----------
/** o quadro que abriu a tela de agora: o Início volta para dentro dele */
let veioDo = '';
const NOME = 'cli-abre';
const nomeDo = (quadro: Element) => quadro.querySelector('h2')?.textContent ?? '';
const podeTrocar = () => !semMovimento() && typeof document.startViewTransition === 'function';

async function trocarCom(de: HTMLElement, mudar: () => void, achar: () => HTMLElement | null) {
  const html = document.documentElement;
  de.style.viewTransitionName = NOME;
  html.style.setProperty('--abre-fundo', getComputedStyle(casa(de)).backgroundColor);
  html.classList.add('abrindo-quadro');
  let chegou: HTMLElement | null = null;
  const troca = document.startViewTransition(async () => {
    mudar();
    for (let i = 0; i < 40; i++) { chegou = achar(); if (chegou) break; await esperar(8); }
    de.style.viewTransitionName = '';
    if (chegou) chegou.style.viewTransitionName = NOME;
  });
  troca.ready.catch(() => undefined);
  await troca.finished.catch(() => undefined);
  if (chegou) (chegou as HTMLElement).style.viewTransitionName = '';
  html.classList.remove('abrindo-quadro');
}

/** toca no nome do quadro: ele cresce até virar a tela que abre */
export function abrirDoQuadro(quadro: HTMLElement | null, mudar: () => void, raiz: ParentNode = document): void {
  if (!quadro || !podeTrocar()) { mudar(); return; }
  const nome = nomeDo(quadro);
  void trocarCom(quadro, () => { mudar(); veioDo = nome; }, () => (quadro.isConnected ? null : raiz.querySelector<HTMLElement>('.cli-main')));
}
/** de volta ao Início: a tela encolhe para dentro do quadro de onde saiu. Sem quadro, só muda. */
export function voltarAoQuadro(mudar: () => void, raiz: ParentNode = document): void {
  const tela = raiz.querySelector<HTMLElement>('.cli-main');
  const nome = veioDo;
  veioDo = '';
  if (!nome || !tela || !podeTrocar()) { mudar(); return; }
  void trocarCom(tela, mudar, () => [...raiz.querySelectorAll<HTMLElement>('.cli-q')].find(q => nomeDo(q) === nome) ?? null);
}
/** foi para outra tela por outro caminho */
export const esquecerQuadro = () => { veioDo = ''; };

// ---------- a troca de empresa ----------
/** a marca escolhida sobe para o lugar da outra, o nome novo entra por baixo e os números do painel rolam */
export function trocarDeMarca(marca: Element | null, mudar: () => void, raiz: ParentNode = document): void {
  avisarTroca();
  const lugar = () => raiz.querySelector('.cli-empresa-ico');
  const antes = lugar();
  if (semMovimento() || !naTela(marca) || !naTela(antes)) { mudar(); return; }
  const de = marca.getBoundingClientRect(), ate = antes.getBoundingClientRect();
  const nome = () => raiz.querySelector('.cli-empresa-txt b')?.textContent ?? '';
  const era = nome();
  const voa = marca.cloneNode(true) as HTMLElement;
  voa.classList.add('cli-marca-voa');
  voa.setAttribute('aria-hidden', 'true');
  casa(antes).append(voa);
  por(voa, de);
  const z = zoomDe(voa);
  mudar();
  const x = (ate.left + ate.width / 2 - de.left - de.width / 2) / z, y = (ate.top + ate.height / 2 - de.top - de.height / 2) / z;
  voa.animate([{ translate: '0 0', scale: 1 }, { translate: x + 'px ' + y + 'px', scale: ate.width / de.width }], { duration: 620, easing: MOLA_CALMA, fill: 'both' });
  void (async () => {
    // a outra empresa leva um instante para chegar; enquanto isso a marca já está no lugar
    const comeco = Date.now();
    while (Date.now() - comeco < 2500 && (!nome() || nome() === era || !raiz.querySelector('.cli-empresa-troca'))) await esperar(16);
    // a marca de verdade só aparece quando a que voa chega: nunca duas ao mesmo tempo
    const guardada = lugar()?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 5000 });
    raiz.querySelector('.cli-empresa-txt')?.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 460, easing: MOLA_CALMA });
    await esperar(Math.max(0, 620 - (Date.now() - comeco)));
    guardada?.cancel();
    lugar()?.animate([{ transform: 'scale(1.14)' }, { transform: 'none' }], { duration: 420, easing: MOLA });
    await voa.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).finished.catch(() => undefined);
    voa.remove();
  })();
}
