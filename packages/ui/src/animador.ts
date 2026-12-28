// O animador do nads (animejs, 01/10/2026): as peças que aparecem por cima da tela entram animadas sozinhas, em
// qualquer aplicativo, sem cada tela precisar lembrar. Um MutationObserver vê o elemento entrar no DOM e anima do
// JEITO escolhido (marca, viva ou suave — as receitas estão em animacao.ts):
//   janela (.modal-overlay + .modal, .cad-janela-fundo)  o fundo acende e a janela chega
//   gaveta ☰ (.drawer)                                   desliza da esquerda; os itens chegam em cascata
//   menus (.popover, .ctx-menu)                          saem do ponto de onde foram abertos
//   faixas e alertas                                     descem de leve e aparecem
//   selo de sucesso (.modal-ok)                          o check encaixa com mola
//   tela de entrar (#login)                              a marca, o título e a caixa chegam em cascata
// E o toque nos botões: apertou, o botão afunda; soltou, volta (com mola, na marca e na viva).
// As saídas: janela, menu e abertura saem animadas mesmo quando o React tira do DOM de uma vez (o "fantasma", abaixo).
// O check da janela de sucesso e o das etapas feitas se desenham.
// Menos movimento (prefers-reduced-motion): só o esmaecer, sem deslocar (animar, em animacao.ts); sem toque nos botões.
// No "Não tem motivo pra usar tanta animação" (15/10/2026: "anime tudo do app"), cada lote passa também pela camada do
// animaTudo.ts (o que chega em cascata, as linhas que deslizam, os números, as barras, os selos) e o conteúdo das
// janelas e dos menus chega em cascata depois da caixa.
import { cleanInlineStyles, stagger } from 'animejs';
import { animarLote, cascataNaJanela, cascataNoMenu, classesMudaram, ligarAnimaTudo } from './animaTudo';
import { afundar, animacoesPedidas, animar, apagarFundo, celebrar, crescerDaOrigem, desenharCheck, ENTRAR, encerrarPaginas, entrar, marcarOrigem, molaViva, origemDe, pegarOrigem, revelarTitulo, sairComo, semMovimento, voltar, voltarParaOrigem } from './animacao';

type Entrada = (el: HTMLElement) => void;

// O que entra no meio da página e empurra o resto (a faixa "N selecionados" do Drive): em vez de empurrar de uma vez,
// abre a altura (o resto desce junto, devagar); ao sair, o fantasma fecha a altura e o resto sobe junto.
function abrirAltura(el: HTMLElement) {
  if (semMovimento()) return;
  const cs = getComputedStyle(el);
  const h = el.offsetHeight;
  el.style.overflow = 'hidden';
  // selecionar é o tempo todo: abre rápido (200 ms), só o suficiente para a tabela não pular
  animar(el, {
    height: [0, h], paddingTop: [0, parseFloat(cs.paddingTop)], paddingBottom: [0, parseFloat(cs.paddingBottom)],
    marginBottom: [0, parseFloat(cs.marginBottom)], opacity: [0, 1], duration: 200, ease: ENTRAR,
    onComplete: a => { cleanInlineStyles(a); el.style.removeProperty('overflow'); },
  });
}
function fecharAltura(f: HTMLElement): Promise<unknown> {
  f.style.overflow = 'hidden';
  return new Promise(ok => animar(f, { height: 0, paddingTop: 0, paddingBottom: 0, marginTop: 0, marginBottom: 0, opacity: 0, duration: 180, ease: ENTRAR, onComplete: () => ok(null) }));
}

function alertaChegou(el: HTMLElement) {
  const ok = el.classList.contains('alert-ok') || (el.getAttribute('style') || '').includes('success');
  entrar('alerta', el, { mais: { clipPath: ['inset(0% 100% 0% 0% round 6px)', 'inset(0% 0% 0% 0% round 6px)'] } });
  animar(el.querySelectorAll(':scope > div > *'), { opacity: [0, 1], translateX: [-10, 0], delay: stagger(70, { start: 160 }), duration: 520, ease: ENTRAR,
    onComplete: a => { cleanInlineStyles(a); } });
  el.style.setProperty('--alerta-faixa', '0');
  animar(el, { '--alerta-faixa': 1, duration: 620, delay: 80, ease: ENTRAR } as never);
  const svg = el.querySelector<SVGSVGElement>(':scope > svg');
  if (!svg) return;
  if (ok && svg.querySelector('circle')) { celebrar(svg, false); return; }
  animar(svg, {
    opacity: [0, 1], scale: [0.5, 1], ease: molaViva(), delay: 120,
    rotate: [{ to: 0, duration: 380 }, { to: -16, duration: 90 }, { to: 12, duration: 110 }, { to: -6, duration: 110 }, { to: 0, duration: 160 }],
  });
}

// As telas flutuantes nascem de onde foram abertas (o botão, a linha, o ponto do clique direito) e voltam para lá ao
// fechar — a origem é marcada no clique (apertar, abaixo) e guardada em animacao.ts (marcarOrigem/pegarOrigem).
function janela(el: HTMLElement, caixa: HTMLElement | null) {
  encerrarPaginas();
  entrar('fundo', el);
  // a janela que anima a própria entrada (o seletor de competência, 14/10/2026) só ganha o fundo daqui
  if (!caixa || el.hasAttribute('data-entrada-propria')) return;
  if (!crescerDaOrigem(caixa, pegarOrigem(el) || origemDe(el))) entrar('janela', caixa);
  cascataNaJanela(caixa);
}

const ENTRADAS: [string, Entrada][] = [
  ['.modal-overlay', el => {
    janela(el, el.querySelector<HTMLElement>('.modal'));
    const selo = el.querySelector<HTMLElement>('.modal-ok .modal-icon');
    if (selo) {
      animar(selo, { opacity: [0, 1], scale: [0.5, 1], rotate: [-40, 0], delay: 220, ease: molaViva() });
      const svg = selo.querySelector('svg');
      if (svg) desenharCheck(svg, 320);
    }
  }],
  // a etapa feita (a caixinha da lateral): a caixinha encaixa e o check se desenha
  ['.subnav-caixa.marcada > svg', el => {
    if (el.parentElement) animar(el.parentElement, { scale: [0.6, 1], ease: molaViva() });
    desenharCheck(el as unknown as SVGSVGElement, 80);
  }],
  ['.cad-janela-fundo', el => { janela(el, el.firstElementChild as HTMLElement | null); }],
  ['.drawer-overlay', el => { entrar('fundo', el); }],
  // a gaveta desliza; os itens dela (ícone e nome) já estão no lugar (Vitor, 02/10/2026: sem a animação dos ícones)
  ['.drawer', el => { entrar('gaveta', el); }],
  // os menus de botão nascem do canto que encosta no botão (o .popover-wrap): à direita ou à esquerda, em cima ou embaixo
  ['.popover', el => {
    // o menu que anima a própria entrada (o do avatar, 14/10/2026): duas animações no mesmo menu brigavam e ele sumia
    if (el.hasAttribute('data-entrada-propria')) return;
    if (el.closest('[data-menu-ao-lado]')) { void deslizarDoLado(el, true); return; }
    pegarOrigem(el);
    const pai = el.parentElement?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (pai) el.style.transformOrigin = (r.top >= pai.top ? 'top ' : 'bottom ') + (Math.abs(r.right - pai.right) < Math.abs(r.left - pai.left) ? 'right' : 'left');
    entrar('menu', el);
    cascataNoMenu(el);
  }],
  // o menu do botão direito nasce no ponteiro (o canto de cima à esquerda)
  // o menu do botão direito é usado o tempo todo: abre rápido, no ponteiro, sem desfoque
  ['.ctx-menu', el => {
    encerrarPaginas();
    pegarOrigem(el);
    el.style.transformOrigin = 'top left';
    entrar('menuRepetido', el);
  }],
  ['#login', el => { entrar('login', el.querySelectorAll(':scope > *, .auth > *')); }],
  // o alerta: a caixa se abre da esquerda para a direita (o recorte, como o "Nilma" da abertura) enquanto desce; a
  // faixa colorida da esquerda cresce; o título e o texto chegam logo atrás; o ícone encaixa — o de atenção dá uma
  // balançada (chama o olho uma vez só) e o verde (deu certo) desenha o check
  ['.alert', el => { alertaChegou(el); }],
  ['.imp-aviso-barra, .drive-pedido, .liberar-aviso, .versao-nova, .envio-lista li, .meus-lista li', el => { entrar('alerta', el); }],
  // tudo pronto no executor (todas as etapas feitas): é raro — o selo, o check, as faíscas e o título revelado
  ['.executor-fim', el => {
    const svg = el.querySelector<SVGSVGElement>('svg');
    if (svg) celebrar(svg);
    const h = el.querySelector<HTMLElement>('h2');
    if (h) revelarTitulo(h);
  }],
  // a faixa "N selecionados" do Drive: abre a altura (a tabela desce junto, sem pular)
  ['.drive-card:not(.drive-faixa-so) > .card-head, .drive-faixa-so', el => { abrirAltura(el); }],
  // "Solte para enviar ao Claudio Secretário": sobe e acende (pelo WAAPI, nas propriedades scale/translate: o CSS dela
  // já usa transform para centralizar)
  ['.explorador-soltar', el => {
    if (!semMovimento()) el.animate([{ opacity: 0, translate: '0 16px', scale: '0.92' }, { opacity: 1, translate: '0 0', scale: '1' }], { duration: 320, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
  }],
  // o Ok do banco (extrato e razão batem): encaixa com mola. Dentro de tabela, não (10/12/2026, #T59NLK): um selo por linha,
  // e milhares de uma vez travavam a tela por segundos, mesmo com as animações no Normal
  ['.badge-ok:not(td *)', el => { animar(el, { opacity: [0, 1], scale: [0.6, 1], ease: molaViva() }); }],
];

/** O menu que abre ao lado do cartão (o do status, como no Discord): cresce de leve saindo do lado do botão, com um quique
 *  pequeno, e as opções chegam uma atrás da outra; na volta, recolhe para o mesmo lado enquanto some. Não encolhe até o botão,
 *  como os outros menus: atravessava o cartão (28/12/2026, o dono: "animacao de volta feia"; e o deslize só, "mto seco").
 *  É das feitas a pedido: anima também no Normal, como o cartão. */
function deslizarDoLado(el: HTMLElement, chegando: boolean): Promise<unknown> {
  if (!animacoesPedidas()) return Promise.resolve();
  const pai = el.parentElement?.getBoundingClientRect(), r = el.getBoundingClientRect();
  const aoLado = !!pai && r.right <= pai.left; // ao lado, só 6px de deslize: mais do que isso entrava por cima do cartão
  el.style.transformOrigin = aoLado ? 'right 32px' : 'top center';
  const perto = { opacity: 1, translate: '0 0', scale: '1' };
  const longe = (px: number, scale: string) => ({ opacity: 0, translate: aoLado ? px + 'px 0' : '0 ' + -px + 'px', scale });
  if (!chegando) return el.animate([perto, longe(6, '0.9')], { duration: 240, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' }).finished.catch(() => undefined);
  el.querySelectorAll<HTMLElement>('.popover-item, .popover-sep').forEach((item, i) => item.animate(
    [{ opacity: 0, translate: aoLado ? '-12px 0' : '0 -8px' }, { opacity: 1, translate: '0 0' }],
    { duration: 300, delay: 60 + i * 35, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' }));
  // o quique é só do tamanho e do lugar; a opacidade chega antes, sem passar do ponto
  el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
  const { opacity: _a, ...de } = longe(6, '0.84'), { opacity: _b, ...ate } = perto;
  return el.animate([de, ate], { duration: 380, easing: 'cubic-bezier(0.34, 1.4, 0.64, 1)' }).finished.catch(() => undefined);
}

/** O calendário do mês fechando: recolhe de leve para o canto do botão enquanto some. Encolhendo até o tamanho do botão, como
 *  os outros menus, os meses saíam amassados (28/12/2026, o dono: "animacao feia quando volta a selecao"). */
function recolherOCalendario(f: HTMLElement): Promise<unknown> | null {
  if (!f.matches('.seletor-mes-pop') || !animacoesPedidas()) return null;
  const pai = f.parentElement?.getBoundingClientRect(), r = f.getBoundingClientRect();
  const acima = !!pai && r.bottom <= pai.top + 1;
  f.style.transformOrigin = (acima ? 'bottom ' : 'top ') + (f.classList.contains('direita') ? 'right' : 'left');
  return f.animate([{ opacity: 1, translate: '0 0', scale: '1' }, { opacity: 0, translate: '0 ' + (acima ? 6 : -6) + 'px', scale: '0.95' }],
    { duration: 220, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' }).finished.catch(() => undefined);
}

/**
 * O movimento leve (28/12/2026, a Área do Cliente: "revisa as animacoes tambem", no menu da empresa): onde a tela tem
 * [data-movimento-leve], o que abre por cima sobe uns pixels enquanto aparece e some no mesmo lugar, mais rápido. Nada cresce
 * do botão nem encolhe até ele: o menu e a janela saíam amassados, em mais de meio segundo.
 */
const leve = () => !!document.querySelector('[data-movimento-leve]') && animacoesPedidas();
const DE_LONGE = (y: number, scale: string) => ({ opacity: 0, translate: '0 ' + y + 'px', scale });
const DE_PERTO = { opacity: 1, translate: '0 0', scale: '1' };
function chegarLeve(el: HTMLElement, y: number, scale: string, duration: number): void {
  el.animate([DE_LONGE(y, scale), DE_PERTO], { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
}
function sairLeve(el: HTMLElement, y: number, scale: string, duration = 140): Promise<unknown> {
  return el.animate([DE_PERTO, DE_LONGE(y, scale)], { duration, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }).finished.catch(() => undefined);
}
const caixaDaJanela = (fundo: HTMLElement) => (fundo.querySelector<HTMLElement>('.modal') || fundo.firstElementChild) as HTMLElement | null;
/** De que lado do botão o menu abriu: acima dele, vem de baixo. */
function ladoDoMenu(el: HTMLElement): number {
  const pai = el.parentElement?.getBoundingClientRect(), r = el.getBoundingClientRect();
  const acima = !!pai && r.bottom <= pai.top + 1;
  el.style.transformOrigin = (acima ? 'bottom ' : 'top ') + (pai && Math.abs(r.right - pai.right) < Math.abs(r.left - pai.left) ? 'right' : 'left');
  return acima ? 6 : -6;
}
/** Chegou no movimento leve? (false: segue a entrada de sempre) */
function entrouLeve(el: HTMLElement, seletor: string): boolean {
  if (!leve() || el.hasAttribute('data-entrada-propria') || el.closest('[data-menu-ao-lado]')) return false;
  if (seletor === '.popover') chegarLeve(el, ladoDoMenu(el), '0.98', 200);
  else if (seletor === '.ctx-menu') { el.style.transformOrigin = 'top left'; chegarLeve(el, 0, '0.97', 120); }
  else if (seletor === '.modal-overlay') {
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
    const caixa = caixaDaJanela(el);
    if (caixa) chegarLeve(caixa, 10, '0.985', 260);
  } else return false;
  return true;
}
/** A saída leve do que abre por cima (null: a tela não usa o movimento leve). A janela do retorno chama direto. */
export function saiuLeve(f: HTMLElement): Promise<unknown> | null {
  if (!leve() || f.closest('[data-menu-ao-lado]')) return null;
  if (f.matches('.popover')) return sairLeve(f, ladoDoMenu(f) / 2, '0.985');
  if (f.matches('.ctx-menu')) return sairLeve(f, 0, '0.98', 90);
  if (f.matches('.modal-overlay')) {
    const caixa = caixaDaJanela(f);
    if (caixa) void sairLeve(caixa, 6, '0.99', 160);
    return f.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => undefined);
  }
  return null;
}

const vistos = new WeakSet<Element>();
// todos os seletores numa busca só: o que entrou sem nada animável sai na hora (Vitor, 19/10/2026: "o nads está lerdo em
// outras máquinas" — eram 22 buscas por pedaço que entra na tela, e uma tabela de milhares de linhas travava)
const TODAS_AS_ENTRADAS = ENTRADAS.map(e => e[0]).join(', ');

function animarSeEntrou(no: Node) {
  if (!(no instanceof Element) || (!no.matches(TODAS_AS_ENTRADAS) && !no.querySelector(TODAS_AS_ENTRADAS)) || no.closest('[data-fantasma]')) return;
  for (const [seletor, chegar] of ENTRADAS) {
    const achados: HTMLElement[] = [];
    if (no.matches(seletor)) achados.push(no as HTMLElement);
    no.querySelectorAll<HTMLElement>(seletor).forEach(x => achados.push(x));
    for (const el of achados) {
      if (vistos.has(el)) continue;
      vistos.add(el);
      if (!entrouLeve(el, seletor)) chegar(el);
    }
  }
}

// As saídas: o React tira a janela (ou o menu) do DOM de uma vez; o animador põe no lugar uma cópia inerte (o
// "fantasma"), anima a saída dela do jeito do app e a apaga. Quem já anima a própria saída (o modal do retorno, a
// gaveta) marca data-saida-propria.
type Saida = (fantasma: HTMLElement, original?: HTMLElement) => Promise<unknown>;
const SAIDAS: [string, Saida, 'fixo' | 'no-lugar'][] = [
  ['.modal-overlay:not([data-saida-propria]), .cad-janela-fundo', (f, original) => {
    const caixa = (f.querySelector<HTMLElement>('.modal') || f.firstElementChild) as HTMLElement | null;
    // volta para onde foi aberta (o botão, a linha), encolhendo até o tamanho dela; sem origem, sai do jeito do app
    const volta = caixa && original ? voltarParaOrigem(caixa, origemDe(original)) : null;
    if (volta) return Promise.all([apagarFundo(f), volta]);
    return Promise.all([sairComo('fundo', f), caixa ? sairComo('janela', caixa) : null]);
  }, 'fixo'],
  // a faixa "N selecionados": fecha a altura (a tabela sobe junto)
  ['.drive-card:not(.drive-faixa-so) > .card-head, .drive-faixa-so', f => fecharAltura(f), 'no-lugar'],
  ['.explorador-soltar', f => f.animate([{ opacity: 1 }, { opacity: 0, translate: '0 12px', scale: '0.94' }], { duration: 220, easing: 'ease-out', fill: 'forwards' }).finished, 'no-lugar'],
  // o aviso de liberação (aprovou, recusou, pronto): sai para o lado e os outros fecham o espaço
  ['.liberar-aviso', f => new Promise(ok => animar(f, { opacity: 0, translateX: -40, duration: 240, ease: ENTRAR, onComplete: () => { void fecharAltura(f).then(ok); } })), 'no-lugar'],
  ['.liberar-avisos', f => Promise.all(Array.from(f.querySelectorAll<HTMLElement>('.liberar-aviso')).map(a => new Promise(ok => animar(a, { opacity: 0, translateX: -40, duration: 260, ease: ENTRAR, onComplete: () => ok(null) })))), 'fixo'],
  ['.ctx-menu', f => sairComo('menuRepetido', f), 'fixo'],
  ['.popover', (f, original) => (f.closest('[data-menu-ao-lado]') && deslizarDoLado(f, false)) || recolherOCalendario(f) || (original && voltarParaOrigem(f, origemDe(original))) || sairComo('menu', f), 'no-lugar'],
  // a abertura do app: some crescendo de leve e saindo do foco (a tela de baixo aparece por trás)
  ['.abertura', f => new Promise(ok => {
    animar(f, { opacity: 0, ...(f.classList.contains('vidro') ? {} : { scale: 1.04, filter: ['blur(0px)', 'blur(6px)'] }), duration: 480, ease: 'out(3)', onComplete: () => ok(null) });
  }), 'fixo'],
];
const TODAS_AS_SAIDAS = SAIDAS.map(s => s[0]).join(', ');

// Os botões que trocam de texto (Salvar → Salvando… → Salvo): o texto novo chega saindo de um desfoque de leve, em vez
// de trocar seco. Um botão que muda toda hora (uma contagem) não pisca: no máximo uma vez a cada 700 ms.
const trocados = new WeakMap<Element, number>();
function botaoTrocouDeTexto(no: Node) {
  const el = (no.nodeType === Node.TEXT_NODE ? no.parentElement : (no as Element))?.closest?.('.btn') as HTMLElement | null;
  if (!el || el.closest('[data-fantasma]') || semMovimento() || document.hidden) return;
  // o número no canto do botão (quantos esperam no WhatsApp) não é o texto dele (22/12/2026, o print do botão do N borrado)
  if ((no.nodeType === Node.TEXT_NODE ? no.parentElement : (no as Element))?.closest('.suporte-botao-qtd') || el.matches('.suporte-botao-mesa')) return;
  const agora = performance.now();
  if (agora - (trocados.get(el) || -1e9) < 700) return;
  trocados.set(el, agora);
  // pelo navegador (WAAPI), sem escrever no style: com a janela escondida no meio, a de antes parava e o botão ficava borrado
  el.animate?.([{ opacity: 0.5, filter: 'blur(2px)' }, { opacity: 1, filter: 'blur(0px)' }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
}

// fechou pelo Esc (teclado): sai na hora, sem animação (atalho de teclado não anima)
let ultimoEsc = -1e9;
function animarSeSaiu(no: Node, pai: Node, depois: Node | null) {
  if (!(no instanceof HTMLElement) || no.hasAttribute('data-fantasma') || performance.now() - ultimoEsc < 150) return;
  // o que saiu sem janela, menu ou gaveta dentro: nada a fazer (uma busca só, em vez de uma por seletor)
  if (!no.matches(TODAS_AS_SAIDAS) && !no.querySelector(TODAS_AS_SAIDAS)) return;
  for (const [seletor, sair, onde] of SAIDAS) {
    const achados: HTMLElement[] = [];
    if (no.matches(seletor)) achados.push(no);
    else if (onde === 'fixo') no.querySelectorAll<HTMLElement>(seletor).forEach(x => achados.push(x));
    for (const el of achados) {
      // só o de fora (um menu dentro de uma janela sai junto com ela)
      if (el !== no && el.parentElement?.closest(TODAS_AS_SAIDAS)) continue;
      const f = el.cloneNode(true) as HTMLElement;
      f.setAttribute('data-fantasma', '');
      f.setAttribute('aria-hidden', 'true');
      f.setAttribute('inert', '');
      f.style.pointerEvents = 'none';
      // o que estava digitado nos campos (o clone só copia o atributo, não o valor de agora)
      const campos = el.querySelectorAll<HTMLInputElement>('input, textarea, select');
      f.querySelectorAll<HTMLInputElement>('input, textarea, select').forEach((c, i) => { if (campos[i]) c.value = campos[i].value; });
      if (onde === 'no-lugar') {
        if (!pai.isConnected) continue;
        pai.insertBefore(f, depois && depois.parentNode === pai ? depois : null);
      } else if (el === no && pai.isConnected) {
        pai.insertBefore(f, depois && depois.parentNode === pai ? depois : null);
      } else {
        document.body.appendChild(f);
      }
      void (saiuLeve(f) || sair(f, el)).then(() => f.remove());
    }
  }
}

// o toque nos botões
const TOCAVEIS = '.btn:not(:disabled), .icon-btn:not(:disabled), .explorador-cmd:not(:disabled), .chip-f:not(:disabled), .step-pill, .gh-hamb';
let apertado: HTMLElement | null = null;
// o quique de recusa: clicou fora de uma janela que não fecha assim (tem algo a decidir) — ela dá um "não" de leve
function recusar(fundo: HTMLElement) {
  setTimeout(() => {
    if (!fundo.isConnected || fundo.hasAttribute('data-fantasma')) return;
    const caixa = (fundo.querySelector<HTMLElement>('.modal') || fundo.firstElementChild) as HTMLElement | null;
    if (caixa) animar(caixa, { scale: [{ to: 0.97, duration: 90, ease: 'out(2)' }, { to: 1, duration: 260, ease: molaViva() }] });
  }, 90);
}
function apertar(ev: PointerEvent) {
  const alvo0 = ev.target as Element | null;
  if (ev.button === 0 && alvo0) {
    // a origem de uma tela que abrir agora: a linha, o botão, o item clicado
    const de = alvo0.closest<HTMLElement>('tr.linha-abre, .linha-abre, button, a[href], [role="button"], [role="menuitem"], .drive-no');
    if (de) marcarOrigem({ el: de });
    // clicou fora de uma janela: se ela não fechar assim, dá o "não" de leve
    if (alvo0.matches('.cad-janela-fundo') || (alvo0.matches('.modal-overlay') && !alvo0.hasAttribute('data-fecha-fora'))) recusar(alvo0 as HTMLElement);
  }
  const alvo = (ev.target as Element | null)?.closest<HTMLElement>(TOCAVEIS);
  if (!alvo || ev.button !== 0 || semMovimento()) return;
  apertado = alvo;
  afundar(alvo);
}
function soltar() {
  if (!apertado) return;
  voltar(apertado);
  apertado = null;
}

let ligado = false;

/** Liga o animador (uma vez, no main.tsx). */
export function iniciarAnimador(): void {
  if (ligado || typeof window === 'undefined') return;
  ligado = true;
  new MutationObserver(lista => {
    for (const m of lista) {
      if (m.type === 'characterData') { botaoTrocouDeTexto(m.target); continue; }
      m.removedNodes.forEach(no => animarSeSaiu(no, m.target, m.nextSibling));
      m.addedNodes.forEach(animarSeEntrou);
      if (m.target instanceof Element && m.target.closest('.btn') && (m.addedNodes.length || m.removedNodes.length)) botaoTrocouDeTexto(m.target);
    }
    animarLote(lista);
  }).observe(document.body, { childList: true, subtree: true, characterData: true, characterDataOldValue: true });
  // as classes que mudam (só o animaTudo.ts usa: o selo que mudou de tom, a aba que ficou ativa)
  new MutationObserver(classesMudaram).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  ligarAnimaTudo();
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') ultimoEsc = performance.now(); }, true);
  // o clique direito: o menu nasce (e volta) no ponto do clique
  document.addEventListener('contextmenu', ev => { marcarOrigem({ ponto: { x: ev.clientX, y: ev.clientY } }); }, true);
  document.addEventListener('pointerdown', apertar, true);
  document.addEventListener('pointerup', soltar, true);
  document.addEventListener('pointercancel', soltar, true);
}
