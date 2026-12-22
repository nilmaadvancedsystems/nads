// O teclado do menu suspenso (22/12/2026: "pelo teclado não se chega às opções"), usado pelo MenuSuspenso (e, com ele, pelo
// CampoEscolha). O menu é de um de dois tipos, visto pelo que está dentro dele na hora da tecla:
// - lista: só itens (.popover-item). As setas andam (com a volta), Home e End vão às pontas, a letra vai à opção que começa
//   com ela, e o Tab fecha e segue da tela;
// - controles: busca com a lista, caixinhas, formulário, calendário. O Tab e o Shift+Tab giram só lá dentro, e as outras
//   teclas ficam com cada controle. Com a busca, as setas vão dela aos itens e voltam.
import type { KeyboardEvent as TeclaDoReact } from 'react';

const FOCAVEIS = 'a[href],button,input:not([type="hidden"]),select,textarea,[tabindex]';
const ITEM = 'button.popover-item,a.popover-item';
const BUSCA = '.busca-curta input,input[type="search"]';

function controles(menu: HTMLElement): HTMLElement[] {
  return Array.from(menu.querySelectorAll<HTMLElement>(FOCAVEIS)).filter(el =>
    el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[hidden],[inert]') && (typeof el.checkVisibility !== 'function' || el.checkVisibility()));
}
const soItens = (lista: readonly HTMLElement[]) => lista.length > 0 && lista.every(el => el.matches(ITEM));

/** sem nada para focar (carregando, tudo desabilitado), o foco fica no próprio menu, para o Esc e o Tab valerem */
function focarOMenu(menu: HTMLElement) {
  if (!menu.hasAttribute('tabindex')) menu.setAttribute('tabindex', '-1');
  menu.focus();
}

/**
 * O ref da busca de dentro de um menu: o foco vai a ela quando o menu abre (o flutuante nasce escondido, enquanto mede onde
 * cabe, e o autoFocus se perdia). É sempre a mesma função, para o React não a chamar a cada redesenho: os dados que chegam com
 * a pessoa andando pelos itens não levam o foco de volta à busca.
 */
export function focarAoAbrir(el: HTMLElement | null): void {
  if (el) setTimeout(() => el.focus(), 0);
}

/** Leva o foco para dentro do menu que abriu: a primeira opção (ou a última, na lista). */
export function entrarNoMenu(menu: HTMLElement, qual: 'primeira' | 'ultima'): void {
  const lista = controles(menu);
  // nos controles, o autoFocus de lá de dentro vale
  if (!soItens(lista) && menu.contains(document.activeElement)) return;
  // [data-foco-inicial]: a lista que abre rolada num item (as horas) e o campo de escolha (a marcada) começam nele
  const alvo = qual === 'ultima' && soItens(lista) ? lista[lista.length - 1] : lista.find(el => el.hasAttribute('data-foco-inicial')) || lista[0];
  if (alvo) alvo.focus();
  else focarOMenu(menu);
}

/** Com o menu aberto pelo mouse e o foco no botão, o Tab entra no menu de controles; false: é uma lista. */
export function entrarPeloTab(menu: HTMLElement): boolean {
  const lista = controles(menu);
  if (!lista.length || soItens(lista)) return false;
  lista[0].focus();
  return true;
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const textoDe = (el: HTMLElement) => semAcento((el.querySelector('.popover-texto') || el).textContent || '');

/** o que a pessoa vem digitando para achar a opção (as letras seguidas, em meio segundo, juntam) */
export type Digitado = { texto: string; quando: number };

function procurar(lista: readonly HTMLElement[], i: number, letra: string, digitado: Digitado): HTMLElement | undefined {
  const agora = Date.now();
  const antes = agora - digitado.quando < 500 ? digitado.texto : '';
  const texto = antes + letra;
  digitado.texto = texto;
  digitado.quando = agora;
  const achar = (t: string, comeco: number) => lista.map((_, k) => lista[(comeco + k) % lista.length]).find(el => textoDe(el).startsWith(t));
  if (texto.length === 1) return achar(letra, i + 1);
  // "11" vai às 11:00; a letra repetida sem opção que comece assim ("jj") vai à próxima da letra
  return achar(texto, Math.max(i, 0)) || (texto === letra.repeat(texto.length) ? achar(letra, i + 1) : undefined);
}

/** no menu com a busca: a seta para baixo vai dela ao item seguinte, a para cima volta (sem dar a volta) */
function entreABuscaEOsItens(lista: readonly HTMLElement[], ativo: HTMLElement, desce: boolean): HTMLElement | undefined {
  const busca = lista.find(el => el.matches(BUSCA));
  if (!busca) return undefined;
  const seq = lista.filter(el => el === busca || el.matches(ITEM));
  const i = seq.indexOf(ativo);
  if (i < 0 || (ativo === busca && !desce)) return undefined;
  // a busca embaixo dos itens (o cabeçalho das colunas): a seta vai ao primeiro
  return seq[i + (desce ? 1 : -1)] || (ativo === busca && seq[0] !== busca ? seq[0] : undefined);
}

/**
 * A tecla dentro do menu aberto. A que o menu usa não passa adiante: o menu flutuante está no body, mas o React a leva a quem
 * tem o botão (a linha da tabela que abre no Enter), e o Esc fecharia também a janela de baixo.
 * fechar: fecha e devolve o foco ao botão.
 */
export function teclaNoMenu(e: TeclaDoReact, menu: HTMLElement | null, fechar: () => void, digitado: Digitado): void {
  if (!menu || e.nativeEvent.isComposing) return;
  // o Ctrl+Enter é da janela (salvar)
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) return;
  const ativo = document.activeElement;
  if (!menu.contains(ativo)) {
    // o Enter da busca escolheu e fechou, e o foco já está no botão: sem isto, o mesmo Enter abriria o menu de novo
    if (e.key === 'Enter' && menu.contains(e.target as Node)) { e.preventDefault(); e.stopPropagation(); }
    return;
  }
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); return; }
  if (e.key === 'Enter' || e.key === ' ') {
    e.stopPropagation();
    // o Enter segurado ao abrir não escolhe sozinho
    if (e.key === 'Enter' && e.repeat && ativo?.matches('button,a')) e.preventDefault();
    return;
  }
  // apagar e digitar ficam no campo (ou em nada): na tela em volta, o Delete exclui o marcado e o Backspace sobe uma pasta
  const letra = e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey;
  if (e.key === 'Delete' || e.key === 'Backspace' || letra) e.stopPropagation();
  const lista = controles(menu);
  const i = lista.indexOf(ativo as HTMLElement);
  const ehLista = soItens(lista);
  if (e.key === 'Tab') {
    // na lista, o foco volta ao botão e o Tab segue dele (na janela, quem gira é o foco preso dela)
    if (ehLista || !lista.length) { fechar(); return; }
    e.stopPropagation();
    if (e.shiftKey && i <= 0) { e.preventDefault(); lista[lista.length - 1].focus(); }
    else if (!e.shiftKey && (i === -1 || i === lista.length - 1)) { e.preventDefault(); lista[0].focus(); }
    return;
  }
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  let alvo: HTMLElement | undefined;
  if (!ehLista) {
    if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || e.isDefaultPrevented()) return;
    alvo = entreABuscaEOsItens(lista, ativo as HTMLElement, e.key === 'ArrowDown');
    if (!alvo) return;
  } else if (e.key === 'ArrowDown') alvo = lista[(i + 1) % lista.length];
  else if (e.key === 'ArrowUp') alvo = lista[i <= 0 ? lista.length - 1 : i - 1];
  else if (e.key === 'Home') alvo = lista[0];
  else if (e.key === 'End') alvo = lista[lista.length - 1];
  else if (letra) { alvo = procurar(lista, i, semAcento(e.key), digitado); if (!alvo) return; }
  else return;
  e.preventDefault();
  e.stopPropagation();
  alvo.focus();
}
