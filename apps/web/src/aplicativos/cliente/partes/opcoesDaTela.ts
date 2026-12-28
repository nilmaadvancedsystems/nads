// O que o menu do botão direito mostra (28/12/2026: "quero botao direito especial tem TODAS as opcoes da PAGINA"): lê os
// botões que estão na tela, em vez de uma lista à parte, e por isso acompanha qualquer botão novo. No arquivo (na
// guia, no funcionário…), só os dele, com os do "⋯"; no fundo, os da página ("era por pagina, direito no arquivo e afins").
import { itensDoMenuDoBotao, type NomeIcone } from '@nads/ui';

export interface OpcaoDaTela { rotulo: string; icone?: NomeIcone; atalho?: string; /** o ícone do próprio botão, com a cor dele */ desenho?: { svg: SVGElement; cor: string }; /** quantos tem (a pasta, a aba) */ conta?: string; /** uma das vistas da página (a pasta, a aba): é a aberta? */ vista?: boolean; fazer: () => void }

const LINHA = 'li, tr';
const NA_LINHA = 'main li button, main li a[href], main tr button, main tr a[href]';
const limpar = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();
const naTela = (el: HTMLElement) => !el.matches(':disabled') && !el.closest('[inert], [hidden], [aria-hidden="true"], .cli-menu-pagina') && (typeof el.checkVisibility !== 'function' || el.checkVisibility());

const ICONES: [RegExp, NomeIcone][] = [
  [/mapa/i, 'mapaPin'], [/^avis/i, 'mensagem'], [/^baixar/i, 'download'], [/^(ver|abrir|mostrar)\b/i, 'olho'], [/^copiar/i, 'copiar'], [/^enviar/i, 'upload'], [/pag(uei|a)/i, 'check'],
  [/^(nova|novo|pedir|admitir|adicionar)/i, 'plus'], [/imprimir/i, 'printer'], [/e-?mail/i, 'envelope'], [/whats|conversa/i, 'mensagem'],
];
const iconeDe = (rotulo: string) => ICONES.find(([r]) => r.test(rotulo))?.[1];

/** o texto à vista do botão, sem as contagens e sem a linha de baixo */
function textoDoBotao(b: HTMLElement): string {
  if (b.dataset.menu) return b.dataset.menu;
  const forte = b.querySelector('b');
  if (forte && /\D/.test(limpar(forte.textContent))) return limpar(forte.textContent);
  const copia = b.cloneNode(true) as HTMLElement;
  copia.querySelectorAll('svg, b, kbd, .hint, .cli-baixar-n, .cli-tab-n, [aria-hidden="true"]').forEach(x => x.remove());
  // a contagem da aba ("A pagar 2") fica de fora
  copia.querySelectorAll('*').forEach(x => { if (/^\d+$/.test(limpar(x.textContent))) x.remove(); });
  return limpar(copia.textContent) || limpar(b.getAttribute('aria-label')) || limpar(b.title);
}

/** o nome da linha: o primeiro texto em destaque */
export const nomeDaLinha = (linha: Element) => limpar([...linha.querySelectorAll('b')].map(b => (b.firstChild ?? b).textContent).find(t => /[a-zà-ú]/i.test(t ?? '')));

/** as opções da linha clicada: os botões dela (sem repetir o nome da linha no rótulo) e os itens do "⋯" */
export function opcoesDaLinha(alvo: Element): { titulo: string; /** o nome com o mês (data-ref da linha) e o valor, para não misturar duas guias de mesmo nome na conversa */ assunto: string; opcoes: OpcaoDaTela[] } | null {
  const linha = alvo.closest(LINHA);
  if (!linha || !linha.closest('main')) return null;
  // a mensagem de uma conversa não é um item: sem nome, não tem o que perguntar
  const titulo = linha.closest('.cli-sol-tempo') ? '' : nomeDaLinha(linha);
  const opcoes: OpcaoDaTela[] = [];
  const por = (rotulo: string, fazer: () => void) => { if (rotulo && !opcoes.some(o => o.rotulo === rotulo)) opcoes.push({ rotulo, icone: iconeDe(rotulo), fazer }); };
  linha.querySelectorAll<HTMLElement>('button, a[href]').forEach(b => {
    if (!naTela(b)) return;
    const doMenu = itensDoMenuDoBotao(b);
    if (doMenu) {
      for (const i of doMenu) if (i !== 'separador' && !i.desabilitado && typeof i.rotulo === 'string') por(i.rotulo, i.onClick);
      return;
    }
    const inteiro = limpar(b.getAttribute('aria-label')) || limpar(b.title) || textoDoBotao(b);
    const semNome = titulo && inteiro.endsWith(titulo) ? limpar(inteiro.slice(0, -titulo.length)).replace(/(\s(a|o|de|da|do)|:)$/i, '') : inteiro;
    por(semNome || 'Abrir', () => b.click());
  });
  // a caixinha da linha (a Central): marcar para baixar vários
  const caixa = linha.querySelector<HTMLInputElement>('input[type="checkbox"]');
  if (caixa && !caixa.disabled) opcoes.push({ rotulo: caixa.checked ? 'Desmarcar' : 'Marcar para baixar junto', icone: 'checkCircle', fazer: () => caixa.click() });
  const ref = linha.getAttribute('data-ref') ?? '';
  const valor = limpar(linha.textContent).match(/R\$ ?[\d.]+,\d{2}/)?.[0];
  return titulo || opcoes.length ? { titulo, assunto: titulo && [titulo, ref, valor].filter(Boolean).join(' · '), opcoes } : null;
}

/** o ícone que o botão já mostra (a setinha do fim não conta) */
function desenhoDoBotao(b: HTMLElement): OpcaoDaTela['desenho'] {
  const svg = [...b.querySelectorAll<SVGElement>('svg')].find(s => !(s.previousSibling && b.lastElementChild === s));
  return svg ? { svg, cor: getComputedStyle(svg).color } : undefined;
}
const contaDoBotao = (b: HTMLElement) => [...b.querySelectorAll('*')].map(x => limpar(x.textContent)).find(t => /^\d+$/.test(t));

/** a pasta, a aba e o filtro (trocam o que a página mostra), e não uma ação */
const ehVista = (b: Element) => !!b.closest('nav, [role="tablist"], [role="radiogroup"], .chip-row') || ['aria-current', 'aria-selected', 'aria-pressed'].some(a => b.hasAttribute(a));
const vistaAberta = (b: Element) => ['aria-current', 'aria-selected', 'aria-pressed', 'aria-checked'].some(a => (b.getAttribute(a) ?? 'false') !== 'false');

/** as opções da página: os botões de fora das linhas. O que se repete em vários blocos (o "Baixar o mês" de cada mês) só
 *  entra se for do bloco em que a pessoa clicou. */
export function opcoesDaPagina(alvo: Element): OpcaoDaTela[] {
  const bloco = alvo.closest('main .card'), categoria = alvo.closest('.cli-doc-bloco');
  const botoes = [...document.querySelectorAll<HTMLElement>('main button, main a[href]')]
    .filter(b => !b.matches(NA_LINHA) && naTela(b) && (!b.dataset.menu || !!categoria?.contains(b)) && !b.closest('.popover, .cli-tut, .cli-ajuda-tela, .cli-grafico, .cli-gu-agenda') && !itensDoMenuDoBotao(b) && b.getAttribute('aria-haspopup') == null)
    .map(b => ({ b, rotulo: textoDoBotao(b) })).filter(x => /[a-zà-ú]{2}/i.test(x.rotulo));
  const vezes = new Map<string, number>();
  for (const x of botoes) vezes.set(x.rotulo, (vezes.get(x.rotulo) ?? 0) + 1);
  return botoes.filter(x => vezes.get(x.rotulo) === 1 || (!!bloco && bloco.contains(x.b)))
    .filter((x, i, l) => l.findIndex(y => y.rotulo === x.rotulo) === i)
    .map(({ b, rotulo }) => ({ rotulo, icone: iconeDe(rotulo), desenho: desenhoDoBotao(b), ...(ehVista(b) ? { vista: vistaAberta(b), conta: contaDoBotao(b) } : {}), fazer: () => b.click() }));
}

/** as setas ↑ ↓ andam de linha em linha (com o foco já numa linha): devolve o botão da linha vizinha, na mesma posição */
export function botaoDaLinhaVizinha(foco: Element, desce: boolean): HTMLElement | null {
  const linha = foco.closest<HTMLElement>(LINHA);
  if (!linha || !linha.closest('main') || !foco.matches('button, a')) return null;
  const daLinha = (l: Element) => [...l.querySelectorAll<HTMLElement>('button, a[href]')].filter(naTela);
  const linhas = [...document.querySelectorAll<HTMLElement>('main li, main tr')].filter(l => daLinha(l).length);
  const vizinha = linhas[linhas.indexOf(linha) + (desce ? 1 : -1)];
  if (!vizinha) return null;
  const n = daLinha(linha).indexOf(foco as HTMLElement), la = daLinha(vizinha);
  return la[Math.min(n, la.length - 1)] ?? null;
}
