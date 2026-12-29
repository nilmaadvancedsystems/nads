// ViewModel da revisão da UI (29/12/2026): a tela publicada de um lado, os ocultos do outro. Só existe nos exemplos. A escolha fica
// neste navegador e sai em texto ("Copiar a lista"); quem tira ou devolve de verdade é dados/ocultos.ts.
import { useCallback, useEffect, useRef, useState } from 'react';
import { OCULTOS } from '../dados/ocultos';
import { marcarTutorialVisto } from '../dados/tutorialVisto';

export const LARGURA = 1430;
export const ALTURA = 800;
export const TELAS = [
  { id: 'inicio', nome: 'Início' }, { id: 'documentos', nome: 'Documentos' }, { id: 'guias', nome: 'Guias' }, { id: 'dp', nome: 'RH' },
  { id: 'chamados', nome: 'Solicitações' }, { id: 'faturamento', nome: 'Faturamento e impostos' }, { id: 'empresa', nome: 'Dados cadastrais' }, { id: 'contato', nome: 'Fale com o escritório' },
] as const;
/** o que se pode tirar: os quadros, as ações do alto, as abas, as linhas do contato e os itens do menu e do alto */
const PECAS = '.cli-main .card, .cli-main .cli-pastas-cartoes, .cli-main .cli-ini-zap, .cli-main .cli-q-pilulas > *, .cli-main .cli-titulo .btn, .cli-main [role="tab"], .cli-main .cli-fo-dados li, .cli-main .cli-gu-grupo, .cli-lateral nav button, .cli-lateral nav a, .cli-busca-topo, .cli-topo-dir > .btn, .cli-topo-dir .cli-sino';

/** `parte` é a aba de dentro aberta na hora (Férias, Impostos); `id` só tem o que já saiu no código */
export interface Item { tela: string; parte: string; nome: string; menu?: boolean; id?: string }
export const chave = (i: Item) => [i.menu ? 'menu' : i.tela, i.parte, i.nome].join('|');
export const lugar = (i: Item) => (i.menu ? 'Menu e alto da tela' : nomeDaTela(i.tela) + (i.parte ? ' › ' + i.parte : ''));
export const nomeDaTela = (id: string) => TELAS.find(t => t.id === id)?.nome ?? id;

const texto = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const nomeDaPeca = (el: Element) => (el.closest('.cli-topo-dir') ? (el.getAttribute('title') || texto(el)).replace(/ \(.*\)$/, '') : texto(el.querySelector('h2')) || el.getAttribute('aria-label') || texto(el.querySelector('b')) || texto(el)).slice(0, 60);
const abaAberta = (d: Document) => texto(d.querySelector('.cli-main [role="tab"][aria-selected="true"]'));

const doMenu = (el: Element) => !!el.closest('.cli-lateral, .cli-topo-dir');
export function achar(d: Document, i: Item): HTMLElement | undefined {
  return [...d.querySelectorAll<HTMLElement>(PECAS)].find(el => nomeDaPeca(el) === i.nome && doMenu(el) === !!i.menu);
}
/** onde a peça está na prévia, de 0 a 1 */
const caixaDe = (el: Element) => { const r = el.getBoundingClientRect(); return { x: r.x / LARGURA, y: r.y / ALTURA, w: r.width / LARGURA, h: r.height / ALTURA }; };
/** tira o convite do passeio e abre a aba de dentro */
export function preparar(d: Document, parte: string) {
  [...d.querySelectorAll('button')].find(b => texto(b) === 'Agora não')?.click();
  const aba = parte && [...d.querySelectorAll<HTMLElement>('.cli-main [role="tab"]')].find(x => texto(x) === parte);
  if (aba && aba.getAttribute('aria-selected') !== 'true') aba.click();
}

function useGuardado(nome: string): [Item[], (f: (a: Item[]) => Item[]) => void] {
  const [v, setV] = useState<Item[]>(() => { try { return JSON.parse(localStorage.getItem(nome) ?? '[]') as Item[]; } catch { return []; } });
  return [v, f => setV(a => { const n = f(a); try { localStorage.setItem(nome, JSON.stringify(n)); } catch { /* sem guardar, vale até fechar */ } return n; })];
}

export function useRevisao() {
  // o convite do passeio não cobre a prévia, nem na primeira vez neste navegador
  useState(() => marcarTutorialVisto('exemplo'));
  const [lado, setLado] = useState<'publicada' | 'ocultos'>('publicada');
  const [tela, setTela] = useState('inicio');
  const [mexer, setMexer] = useState(false);
  const [tirar, mudarTirar] = useGuardado('nads-revisao-tirar');
  const [voltar, mudarVoltar] = useGuardado('nads-revisao-voltar');
  const [alvo, setAlvo] = useState<{ item: Item; caixa: { x: number; y: number; w: number; h: number } } | null>(null);
  /** o oculto que a prévia mostra no lugar dele, para decidir se volta */
  const [foco, setFoco] = useState<Item | null>(null);
  const [copiado, setCopiado] = useState(false);
  const quadro = useRef<HTMLIFrameElement>(null);

  // o que foi escolhido some da prévia; a tela redesenha sozinha, então confere de novo de tempos em tempos
  useEffect(() => {
    if (lado !== 'publicada') return;
    const t = setInterval(() => {
      const d = quadro.current?.contentDocument;
      if (!d?.querySelector('.cli-main')) return;
      preparar(d, '');
      const parte = abaAberta(d), fora = new Set(tirar.filter(i => !(foco && chave(foco) === chave(i))).filter(i => i.menu || (i.tela === tela && (i.parte === parte || !i.parte))).map(i => (i.menu ? 'menu|' : '') + i.nome));
      d.querySelectorAll<HTMLElement>(PECAS).forEach(el => { const some = fora.has((doMenu(el) ? 'menu|' : '') + nomeDaPeca(el)); if (some || el.dataset.revisao) { el.style.display = some ? 'none' : ''; el.dataset.revisao = some ? '1' : ''; } });
      if (!foco) return;
      preparar(d, foco.parte);
      const el = achar(d, foco);
      if (!el) return;
      if (!el.dataset.visto) { el.dataset.visto = '1'; const r = el.getBoundingClientRect(); d.defaultView?.scrollBy({ top: r.y - (ALTURA - r.height) / 2, behavior: 'instant' }); }
      setAlvo({ item: foco, caixa: caixaDe(el) });
    }, 250);
    return () => clearInterval(t);
  }, [lado, tela, tirar, foco]);

  /** x e y de 0 a 1, dentro da prévia */
  const pecaEm = useCallback((x: number, y: number) => {
    const d = quadro.current?.contentDocument;
    const el = d?.elementFromPoint(x * LARGURA, y * ALTURA)?.closest<HTMLElement>(PECAS);
    if (!d || !el) return null;
    const nome = nomeDaPeca(el);
    return { item: { tela, menu: doMenu(el) || undefined, parte: doMenu(el) || el.getAttribute('role') === 'tab' ? '' : abaAberta(d), nome }, caixa: caixaDe(el) };
  }, [tela]);
  const apontar = (x: number, y: number) => setAlvo(pecaEm(x, y));

  const jaFora: Item[] = OCULTOS.map(o => ({ id: o.id, tela: o.tela, parte: '', nome: o.nome, menu: o.menu }));
  const mostrar = [...new Set([...voltar, ...(foco ? [foco] : [])].map(i => i.id).filter(Boolean))];
  const volta = new Set(voltar.map(chave));
  const ocultos: Item[] = [...jaFora, ...tirar];
  const linhas = (t: string, is: Item[]) => (is.length ? t + '\n' + is.map(i => '- ' + lugar(i) + ': ' + i.nome).join('\n') : '');
  return {
    lado, irPara: (l: 'publicada' | 'ocultos') => { setLado(l); setAlvo(null); setFoco(null); },
    foco, verNoLugar: (i: Item) => { setFoco(i); setTela(i.tela); setMexer(false); setAlvo(null); setLado('publicada'); },
    /** a prévia já traz de volta o que foi pedido */
    endereco: '/cliente/exemplo/' + tela + (mostrar.length ? '?mostrar=' + mostrar.join(',') : ''),
    tela, abrirTela: (t: string) => { setTela(t); setAlvo(null); setFoco(null); }, mexer, mudarMexer: () => { setMexer(m => !m); setAlvo(null); },
    quadro, alvo, apontar, soltar: () => setAlvo(null),
    rolar: (y: number) => { quadro.current?.contentWindow?.scrollBy(0, y); setAlvo(null); },
    ocultar: (x: number, y: number) => { const i = (pecaEm(x, y) ?? alvo)?.item; if (i) { mudarTirar(a => (a.some(x => chave(x) === chave(i)) ? a : [...a, i])); setAlvo(null); } },
    quantos: ocultos.length,
    /** um bloco por tela, na ordem do menu; o que é do menu do lado vem no fim */
    grupos: [...TELAS.map(t => ({ nome: t.nome, itens: ocultos.filter(i => !i.menu && i.tela === t.id) })), { nome: 'Menu e alto da tela', itens: ocultos.filter(i => i.menu) }].filter(g => g.itens.length),
    volta: (i: Item) => volta.has(chave(i)),
    trocar: (i: Item) => { if (!i.id) mudarTirar(a => a.filter(x => chave(x) !== chave(i))); else mudarVoltar(a => (a.some(x => chave(x) === chave(i)) ? a.filter(x => chave(x) !== chave(i)) : [...a, i])); },
    mudou: tirar.length + voltar.length, copiado,
    copiar: () => {
      void navigator.clipboard.writeText([linhas('Ocultar:', tirar), linhas('Trazer de volta:', voltar)].filter(Boolean).join('\n\n')).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 2000); });
    },
  };
}
