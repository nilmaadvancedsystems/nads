// O menu do botão direito da Área do Cliente (28/12/2026: "quero botao direito especial" e "era por pagina, direito no arquivo e
// afins"): no arquivo, na guia ou no funcionário, só o que dá para fazer com ele; no fundo, as opções daquela página. Pelo
// teclado ("coloca navegacao por teclado tambem"): Shift+F10 (ou a tecla de menu) abre; ↑ ↓ andam, Home e End vão às pontas, a
// letra vai à opção, Enter escolhe e Esc fecha. Fica o menu do navegador nos campos de texto, com um texto selecionado, com o
// Shift apertado, no toque e nas janelas. Na busca, na lateral e no alto ("botao direito na pesquisa", "sidebar"), as opções vêm da casca. Os atalhos (Alt+1 a Alt+9, Alt+N, Alt+U) valem na tela toda.
import { Icone } from '@nads/ui';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { botaoDaLinhaVizinha, opcoesDaLinha, opcoesDaPagina, type OpcaoDaTela } from './opcoesDaTela';

interface Aberto { peloTeclado: boolean; x: number; y: number; linha: ReturnType<typeof opcoesDaLinha>; pagina: OpcaoDaTela[]; daCasca: boolean; antes: HTMLElement | null }
const CAMPO = 'input:not([type="checkbox"]), textarea, select, [contenteditable="true"]';
const temJanela = () => !!document.querySelector('.modal-overlay:not([data-fantasma]), .cad-janela-fundo:not([data-fantasma]), .cli-tut');

/** o ícone copiado do botão da tela, com a cor dele */
function DesenhoDoBotao({ de }: { de: NonNullable<OpcaoDaTela['desenho']> }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const copia = de.svg.cloneNode(true) as SVGElement;
    copia.setAttribute('width', '16'); copia.setAttribute('height', '16');
    ref.current?.replaceChildren(copia);
  }, [de]);
  return <span ref={ref} style={{ display: 'inline-flex', color: de.cor }} />;
}

export function MenuDaPagina({ raiz, atalhos: osAtalhos, daCasca: asDaCasca, perguntar }: {
  raiz: RefObject<HTMLElement | null>; atalhos: OpcaoDaTela[];
  /** as opções de fora da página: na busca do topo, numa seção da lateral (o id dela) ou no resto da lateral e do alto */
  daCasca: (onde: { busca: boolean; secao: string }) => { titulo: string; opcoes: OpcaoDaTela[] };
  /** abre a conversinha com o escritório sobre o item */
  perguntar: (sobre: string) => void;
}) {
  const [menu, setMenu] = useState<Aberto | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  // os atalhos de agora, sem religar o ouvinte a cada desenho
  const atalhos = useRef<OpcaoDaTela[]>([]);
  const daCasca = useRef(asDaCasca);
  useEffect(() => { atalhos.current = osAtalhos; daCasca.current = asDaCasca; });

  useEffect(() => {
    const abrir = (ev: MouseEvent) => {
      const alvo = ev.target as HTMLElement;
      if (!raiz.current?.contains(alvo) || !alvo.closest('main, .cli-menu-pagina, .cli-lateral, .cli-topo') || !!alvo.closest('.popover') || ev.shiftKey && ev.button === 2 || alvo.closest(CAMPO) || (ev as PointerEvent).pointerType === 'touch' || temJanela()) return;
      if (alvo.closest('.cli-menu-pagina')) { ev.preventDefault(); return; }
      if (window.getSelection()?.toString().trim()) return;
      ev.preventDefault();
      // pelo teclado, o menu nasce no botão com o foco
      const r = ev.button === 2 ? null : alvo.getBoundingClientRect();
      const fora = !alvo.closest('main') && !alvo.closest('.cli-menu-pagina')
        ? daCasca.current({ busca: !!alvo.closest('.cli-busca-topo'), secao: alvo.closest<HTMLElement>('[data-secao]')?.dataset.secao ?? '' }) : null;
      const linha = !fora ? opcoesDaLinha(alvo) : fora.titulo ? { titulo: fora.titulo, assunto: '', opcoes: fora.opcoes } : null;
      const pagina = linha ? [] : fora ? fora.opcoes : opcoesDaPagina(alvo);
      if (!linha && !pagina.length) return;
      setMenu({ peloTeclado: !!r, x: r ? r.left + 12 : ev.clientX, y: r ? Math.min(r.bottom, window.innerHeight - 60) : ev.clientY, linha, pagina, daCasca: !!fora, antes: document.activeElement as HTMLElement | null });
    };
    const tecla = (ev: globalThis.KeyboardEvent) => {
      const alvo = ev.target as HTMLElement;
      if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || temJanela()) return;
      if (ev.altKey && !ev.shiftKey) {
        // o Alt com o teclado numérico digita símbolo; no Mac, o Option muda a letra (por isso o code)
        if (ev.code.startsWith('Numpad')) return;
        const nome = 'Alt+' + (/^(Digit\d|Key[A-Z])$/.test(ev.code) ? ev.code.slice(-1) : ev.key.toUpperCase());
        const o = atalhos.current.find(x => x.atalho === nome);
        if (o) { ev.preventDefault(); setMenu(null); o.fazer(); }
        return;
      }
      if ((ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && !ev.shiftKey && !alvo.closest('[role="menu"], [role="dialog"], [role="radiogroup"], [aria-haspopup]')) {
        const b = botaoDaLinhaVizinha(alvo, ev.key === 'ArrowDown');
        if (b) { ev.preventDefault(); b.focus(); b.scrollIntoView({ block: 'nearest' }); }
      }
    };
    document.addEventListener('contextmenu', abrir);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('contextmenu', abrir); document.removeEventListener('keydown', tecla); };
  }, [raiz]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!menu || !el) return;
    // a Área fica a 90% no computador: a posição do mouse vem na conta da janela
    const z = (raiz.current && Number(getComputedStyle(raiz.current).zoom)) || 1;
    setPos({ x: Math.max(8, Math.min(menu.x, window.innerWidth - el.offsetWidth * z - 8)) / z, y: Math.max(8, Math.min(menu.y, window.innerHeight - el.offsetHeight * z - 8)) / z });
    // pelo mouse, nada começa marcado; pelo teclado, a primeira opção
    (menu.peloTeclado ? el.querySelector<HTMLElement>('button') ?? el : el).focus({ preventScroll: true });
    const fora = (ev: Event) => { if (!el.contains(ev.target as Node)) setMenu(null); };
    const fechar = () => setMenu(null);
    document.addEventListener('pointerdown', fora, true);
    document.addEventListener('scroll', fora, true);
    window.addEventListener('resize', fechar);
    window.addEventListener('blur', fechar);
    return () => {
      document.removeEventListener('pointerdown', fora, true);
      document.removeEventListener('scroll', fora, true);
      window.removeEventListener('resize', fechar);
      window.removeEventListener('blur', fechar);
    };
  }, [menu, raiz]);

  if (!menu) return null;
  const fechar = () => { setMenu(null); if (menu.antes?.isConnected) menu.antes.focus({ preventScroll: true }); };
  const teclas = (ev: KeyboardEvent) => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === 'Escape' || ev.key === 'Tab') { ev.preventDefault(); ev.stopPropagation(); fechar(); return; }
    const todos = [...ref.current!.querySelectorAll<HTMLButtonElement>('button')], i = todos.indexOf(document.activeElement as HTMLButtonElement);
    let ir: HTMLButtonElement | undefined;
    if (ev.key === 'ArrowDown') ir = todos[(i + 1) % todos.length];
    else if (ev.key === 'ArrowUp') ir = todos[i <= 0 ? todos.length - 1 : i - 1];
    else if (ev.key === 'Home') ir = todos[0];
    else if (ev.key === 'End') ir = todos[todos.length - 1];
    else if (ev.key.length === 1 && ev.key !== ' ') {
      const letra = ev.key.toLowerCase();
      ir = [...todos.slice(i + 1), ...todos.slice(0, i + 1)].find(b => b.textContent?.trim().toLowerCase().startsWith(letra));
    } else return;
    ev.preventDefault();
    ir?.focus();
  };
  const item = (o: OpcaoDaTela) => (
    <button key={o.rotulo} type="button" role={o.vista === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={o.vista} tabIndex={-1} title={o.rotulo}
      onPointerMove={ev => { if (document.activeElement !== ev.currentTarget) ev.currentTarget.focus({ preventScroll: true }); }} onClick={() => { fechar(); o.fazer(); }}>
      {(o.vista === undefined || o.desenho || o.icone && menu.daCasca) && <span className="cli-mp-ico" aria-hidden="true">{o.vista !== undefined && o.desenho ? <DesenhoDoBotao de={o.desenho} /> : o.icone ? <Icone nome={o.icone} width={16} height={16} /> : o.desenho ? <DesenhoDoBotao de={{ ...o.desenho, cor: 'inherit' }} /> : <Icone nome="chevronRight" width={16} height={16} />}</span>}
      <span className="cli-mp-rotulo">{o.rotulo}</span>
      {o.vista ? <span className="cli-mp-fim" aria-hidden="true"><Icone nome="check" width={15} height={15} /></span> : o.conta && <span className="cli-mp-fim" aria-hidden="true">{o.conta}</span>}
    </button>
  );
  const acoes = menu.pagina.filter(o => o.vista === undefined), vistas = menu.pagina.filter(o => o.vista !== undefined);
  const nome = menu.linha?.titulo;
  const grupos = menu.linha
    ? [menu.linha.opcoes, menu.linha.assunto ? [{ rotulo: 'Perguntar ao escritório', icone: 'mensagem' as const, fazer: () => perguntar(menu.linha!.assunto) }] : []]
    : [acoes, vistas];
  return (
    <div ref={ref} className="ctx-menu cli-menu-pagina" role="menu" tabIndex={-1} aria-label={nome || 'Opções da página'} style={{ left: pos.x, top: pos.y }} onKeyDown={teclas}>
      {nome && <p className="cli-mp-titulo">{nome}</p>}
      {grupos.filter(g => g.length).map((g, i) => <div key={i} role="group">{g.map(item)}</div>)}
    </div>
  );
}
