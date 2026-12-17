// A faixa das abas do nads (Vitor, 08/12/2026), no alto do cabeçalho da Casca: as telas que a pessoa deixou abertas, uma por aba,
// com o ×. Quem diz quais são é o aplicativo (a Tarefas: casca/TelasAbertas.tsx), pelo AbasDaCasca. Com uma só, não aparece.
// (09/12/2026: "segurar e organizar elas, juntamente se for abas do mesmo app, fazer um grupo automatico") segurar e arrastar
// muda a ordem (no celular, segurar um pouco antes de arrastar); as do mesmo app ficam num grupo com a cor dele, que recolhe
// no clique no nome e arrasta inteiro pelo nome. Pelo teclado: Alt+Shift+← e → na aba.
import { InfinitoAnimado } from './infinito';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as EventoDeTecla, type PointerEvent as EventoDoPonteiro } from 'react';
import { createPortal } from 'react-dom';
import { MenuSuspenso } from './componentes';
import { Icone, type NomeIcone } from './icones';
import { LogoDrive, LogoGmail, LogoWhatsApp } from './logos';

export interface AbaDaCasca { id: number; nome: string; dica: string; icone: NomeIcone; marca?: 'drive' | 'gmail' | 'minimum' | 'infinitus' | 'whatsapp'; ativa: boolean; grupo?: string; fixa?: boolean }
/** o grupo das abas do mesmo app (só com duas ou mais); cor: uma cor do CSS */
export interface GrupoDaCasca { id: string; nome: string; cor: string; recolhido: boolean }
export const AbasDaCasca = createContext<{
  abas: readonly AbaDaCasca[]; grupos?: readonly GrupoDaCasca[];
  abrir: (id: number) => void; fechar: (id: number) => void;
  /** antesDe: a aba que fica depois dela (null = no fim) */
  mover?: (id: number, antesDe: number | null) => void;
  moverGrupo?: (grupo: string, antesDe: number | null) => void;
  alternarGrupo?: (grupo: string) => void;
  /** fixa ou solta a aba (o botão direito) */
  fixar?: (id: number) => void;
  /** as abas dentro da linha do cabeçalho, ao lado do N, no lugar do nome do sistema (11/12/2026); aparecem mesmo com uma só */
  noCabecalho?: boolean;
  /** fechar a última guia volta para a tela inicial (o Início não tem guia, 14/12/2026): o × aparece mesmo com uma só */
  voltaAoInicio?: boolean;
} | null>(null);

/** O elemento é de uma aba escondida (a tela dela continua na página, sem aparecer)? */
export const emAbaEscondida = (el: Element): boolean => !!el.closest('[data-aba-escondida]');

/** As janelas soltas no body que a aba escondida escondeu (o Activity põe display:none nelas): marcadas, não travam a rolagem. */
function marcarJanelasEscondidas(): void {
  for (const el of document.querySelectorAll<HTMLElement>('.modal-overlay')) el.toggleAttribute('data-janela-escondida', el.style.display === 'none');
}

/** Marca as janelas escondidas a cada troca de aba e quando uma janela entra no body (a tela escondida pode abrir uma). */
export function useJanelasEscondidas(ativa: number): void {
  useLayoutEffect(marcarJanelasEscondidas, [ativa]);
  useEffect(() => {
    const o = new MutationObserver(marcarJanelasEscondidas);
    o.observe(document.body, { childList: true });
    return () => o.disconnect();
  }, []);
}

/** no celular, segurar este tempo antes de arrastar (antes disso, o dedo rola a faixa) */
const SEGURAR_NO_TOQUE = 350;

interface Arrasto {
  tipo: 'aba' | 'grupo'; id: number | string; x0: number; y0: number; toque: boolean; ativo: boolean; relogio?: number; antesDe?: number | null;
  /** os ouvintes da janela deste arrasto (os mesmos para tirar, mesmo que a faixa redesenhe) */
  ouvintes?: { moveu: (e: PointerEvent) => void; soltou: () => void; cancelou: () => void };
}

/** o ícone da aba: a logo do app, quando tem */
// a animação só no cabeçalho (16/12/2026: "deixa só no m grande"; 17/12: "se já tem uma animada na tela, não precisa animar as 2"):
// a aba do Infinitus anima quando ele não está na tela (17/12/2026: "e aqui quando não tá na tela"); aberto, fica parada; o m do
// minimum fica sempre parado
const simbolo = (a: AbaDaCasca) => (a.marca === 'drive' ? <LogoDrive cor /> : a.marca === 'gmail' ? <LogoGmail /> : a.marca === 'whatsapp' ? <LogoWhatsApp /> : a.marca === 'minimum' ? <span className="logo-minimum aba-aberta-m" aria-hidden="true">m</span> : a.marca === 'infinitus' ? (a.ativa ? <Icone nome="infinito" /> : <InfinitoAnimado />) : <Icone nome={a.icone} />);

/** O menu do botão direito na aba. */
function MenuDaAba({ x, y, fixa, fixar, fecharAba, sair }: { x: number; y: number; fixa: boolean; fixar: () => void; fecharAba?: () => void; sair: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    ref.current?.querySelector('button')?.focus();
    const fora = (e: Event) => { if (!ref.current?.contains(e.target as Node)) sair(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); antes?.focus(); sair(); } };
    document.addEventListener('pointerdown', fora, true);
    document.addEventListener('keydown', esc, true);
    window.addEventListener('blur', sair);
    window.addEventListener('resize', sair);
    return () => {
      document.removeEventListener('pointerdown', fora, true);
      document.removeEventListener('keydown', esc, true);
      window.removeEventListener('blur', sair);
      window.removeEventListener('resize', sair);
    };
  }, [sair]);
  return createPortal(
    <div ref={ref} className="ctx-menu aba-menu" role="menu" aria-label="Opções da guia" style={{ left: Math.max(8, Math.min(x, window.innerWidth - 188)), top: y }} onContextMenu={e => e.preventDefault()}>
      <div className="ctx-lista">
        <button type="button" role="menuitem" onClick={() => { sair(); fixar(); }}><Icone nome="alfinete" />{fixa ? 'Desafixar guia' : 'Fixar guia'}</button>
        {fecharAba && <button type="button" role="menuitem" onClick={() => { sair(); fecharAba(); }}><Icone nome="x" />Fechar guia</button>}
      </div>
    </div>,
    document.body,
  );
}

export function FaixaDasAbas() {
  const [menu, setMenu] = useState<{ id: number; x: number; y: number } | null>(null);
  const sairDoMenu = useCallback(() => setMenu(null), []);
  const vm = useContext(AbasDaCasca);
  const faixa = useRef<HTMLElement>(null);
  const ativa = vm?.abas.find(a => a.ativa)?.id;
  const quantas = vm?.abas.length ?? 0;
  const arrasto = useRef<Arrasto | null>(null);
  // o arrasto termina depois de a faixa redesenhar: vale o que ela recebeu por último
  const atual = useRef(vm);
  atual.current = vm;
  const engolirClique = useRef(false);
  const [puxando, setPuxando] = useState<{ tipo: 'aba' | 'grupo'; id: number | string; dx: number; marca: number | null } | null>(null);
  // com muitas abas a faixa rola para o lado: a da tela fica à vista
  useLayoutEffect(() => {
    const f = faixa.current;
    const el = f?.querySelector<HTMLElement>('.aba-aberta.active');
    if (!f || !el) return;
    const r = el.getBoundingClientRect(), dela = f.getBoundingClientRect();
    if (r.left < dela.left + 16) f.scrollLeft += r.left - dela.left - 16;
    else if (r.right > dela.right - 16) f.scrollLeft += r.right - dela.right + 16;
  }, [ativa, quantas]);
  // arrastando no celular, o dedo não rola a faixa nem a página
  const minimo = vm?.noCabecalho ? 1 : 2;
  const temFaixa = !!vm && quantas >= minimo;
  useEffect(() => {
    const f = faixa.current;
    if (!f) return;
    const segurar = (e: TouchEvent) => { if (arrasto.current?.ativo) e.preventDefault(); };
    f.addEventListener('touchmove', segurar, { passive: false });
    return () => f.removeEventListener('touchmove', segurar);
  }, [temFaixa]);
  // as guias que não cabem no cabeçalho (os ids), para a setinha
  const [fora, setFora] = useState('');
  const abasDaFaixa = vm?.abas, gruposDela = vm?.grupos, noCabecalho = vm?.noCabecalho;
  useLayoutEffect(() => {
    const f = faixa.current;
    if (!f || !noCabecalho) return;
    const medir = () => {
      const r = f.getBoundingClientRect();
      setFora(f.scrollWidth <= f.clientWidth + 1 ? '' : [...f.querySelectorAll<HTMLElement>('.aba-aberta')].filter(el => {
        const d = el.getBoundingClientRect();
        return d.left < r.left - 8 || d.right > r.right + 8;
      }).map(el => el.dataset.antes).join(','));
    };
    medir();
    f.addEventListener('scroll', medir, { passive: true });
    const o = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir);
    o?.observe(f);
    return () => { f.removeEventListener('scroll', medir); o?.disconnect(); };
  }, [abasDaFaixa, gruposDela, noCabecalho, temFaixa]);
  // a faixa sai no meio do arrasto (ficou uma aba só): os ouvintes da janela saem junto
  useEffect(() => () => {
    const a = arrasto.current;
    if (!a) return;
    window.clearTimeout(a.relogio);
    if (a.ouvintes) { window.removeEventListener('pointermove', a.ouvintes.moveu); window.removeEventListener('pointerup', a.ouvintes.soltou); window.removeEventListener('pointercancel', a.ouvintes.cancelou); }
  }, []);
  if (!vm || quantas < minimo) return null;
  const { mover, moverGrupo, alternarGrupo } = vm;

  /** onde solta: antes da primeira (aba ou grupo) cujo meio está depois do ponteiro */
  function alvo(a: Arrasto, x: number): { antesDe: number | null; marca: number | null } {
    const f = faixa.current;
    if (!f) return { antesDe: null, marca: null };
    // a aba vai entre as do grupo dela; os outros grupos contam inteiros (ela não entra no grupo de outro app)
    const meuGrupo = a.tipo === 'grupo' ? String(a.id) : f.querySelector<HTMLElement>('[data-antes="' + a.id + '"]')?.closest<HTMLElement>('[data-grupo]')?.dataset.grupo;
    const lugares = [...f.querySelectorAll<HTMLElement>('[data-segmento]')].flatMap(el => {
      if (meuGrupo && el.dataset.grupo === meuGrupo) return a.tipo === 'grupo' ? [] : [...el.querySelectorAll<HTMLElement>('[data-antes]')];
      return [el];
    }).filter(el => Number(el.dataset.antes) !== a.id || el.matches('.aba-grupo-nome'));
    const base = f.getBoundingClientRect().left - f.scrollLeft;
    for (const el of lugares) {
      const r = el.getBoundingClientRect();
      if (x < r.left + r.width / 2) return { antesDe: Number(el.dataset.antes ?? el.dataset.segmento), marca: r.left - base - 3 };
    }
    const ultimo = lugares.at(-1)?.getBoundingClientRect();
    return { antesDe: null, marca: ultimo ? ultimo.right - base + 1 : null };
  }

  function terminar(soltou: boolean) {
    const a = arrasto.current;
    arrasto.current = null;
    window.clearTimeout(a?.relogio);
    if (a?.ouvintes) {
      window.removeEventListener('pointermove', a.ouvintes.moveu);
      window.removeEventListener('pointerup', a.ouvintes.soltou);
      window.removeEventListener('pointercancel', a.ouvintes.cancelou);
    }
    setPuxando(null);
    if (!a?.ativo) return;
    // o clique que vem depois de soltar não abre a aba nem recolhe o grupo
    engolirClique.current = true;
    window.setTimeout(() => { engolirClique.current = false; }, 0);
    if (!soltou || a.antesDe === undefined) return;
    if (a.tipo === 'grupo') atual.current?.moverGrupo?.(String(a.id), a.antesDe);
    else atual.current?.mover?.(Number(a.id), a.antesDe);
  }
  function moveu(e: PointerEvent) {
    const a = arrasto.current;
    if (!a) return;
    const dx = e.clientX - a.x0, dy = e.clientY - a.y0;
    if (!a.ativo) {
      // no celular, mexer antes da hora é rolar a faixa; com o mouse, arrastar começa depois de 5 px
      if (a.toque) { if (Math.hypot(dx, dy) > 8) terminar(false); return; }
      if (Math.hypot(dx, dy) < 5) return;
      a.ativo = true;
    }
    e.preventDefault();
    const f = faixa.current;
    if (f) {
      const r = f.getBoundingClientRect();
      if (e.clientX < r.left + 32) f.scrollLeft -= 8; else if (e.clientX > r.right - 32) f.scrollLeft += 8;
    }
    const onde = alvo(a, e.clientX);
    a.antesDe = onde.antesDe;
    setPuxando({ tipo: a.tipo, id: a.id, dx, marca: onde.marca });
  }

  function segurou(e: EventoDoPonteiro, tipo: 'aba' | 'grupo', id: number | string) {
    if (e.button !== 0 || (tipo === 'aba' ? !mover : !moverGrupo) || (e.target as Element).closest('.aba-aberta-x')) return;
    if (arrasto.current) terminar(false);
    const a: Arrasto = { tipo, id, x0: e.clientX, y0: e.clientY, toque: e.pointerType !== 'mouse', ativo: false };
    if (a.toque) a.relogio = window.setTimeout(() => {
      a.ativo = true;
      navigator.vibrate?.(10);
      setPuxando({ tipo, id, dx: 0, marca: null });
    }, SEGURAR_NO_TOQUE);
    a.ouvintes = { moveu, soltou: () => terminar(true), cancelou: () => terminar(false) };
    arrasto.current = a;
    window.addEventListener('pointermove', a.ouvintes.moveu, { passive: false });
    window.addEventListener('pointerup', a.ouvintes.soltou);
    window.addEventListener('pointercancel', a.ouvintes.cancelou);
  }

  /** Alt+Shift+← e → mudam a aba de lugar */
  function teclou(e: EventoDeTecla, id: number) {
    if (!mover || !e.altKey || !e.shiftKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    const i = vm!.abas.findIndex(a => a.id === id);
    if (e.key === 'ArrowLeft') { if (i > 0) mover(id, vm!.abas[i - 1].id); }
    else if (i < vm!.abas.length - 1) mover(id, vm!.abas[i + 2]?.id ?? null);
    window.setTimeout(() => faixa.current?.querySelector<HTMLElement>('[data-antes="' + id + '"] .aba-aberta-ir')?.focus(), 0);
  }

  const puxado = (tipo: 'aba' | 'grupo', id: number | string): CSSProperties | undefined =>
    (puxando && puxando.tipo === tipo && puxando.id === id ? { transform: 'translateX(' + puxando.dx + 'px)' } : undefined);

  const grupos = new Map((vm.grupos ?? []).map(g => [g.id, g]));
  type Pedaco = { aba: AbaDaCasca } | { grupo: GrupoDaCasca; abas: AbaDaCasca[] };
  const pedacos: Pedaco[] = [];
  for (const a of vm.abas) {
    const g = a.grupo ? grupos.get(a.grupo) : undefined;
    const ultimo = pedacos.at(-1);
    if (g && ultimo && 'grupo' in ultimo && ultimo.grupo.id === g.id) ultimo.abas.push(a);
    else pedacos.push(g ? { grupo: g, abas: [a] } : { aba: a });
  }

  const umaAba = (a: AbaDaCasca, sozinha: boolean) => (
    // o botão do meio do mouse fecha, como no navegador
    <div key={a.id} data-antes={a.id} data-segmento={sozinha ? a.id : undefined} style={puxado('aba', a.id)}
      className={'aba-aberta' + (a.fixa ? ' fixa' : '') + (a.ativa ? ' active' : '') + (puxando?.tipo === 'aba' && puxando.id === a.id ? ' arrastando' : '')}
      onPointerDown={e => segurou(e, 'aba', a.id)} onContextMenu={e => {
        if (arrasto.current?.toque) { e.preventDefault(); return; }
        if (!vm.fixar) return;
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        setMenu({ id: a.id, x: e.clientX || r.left, y: r.bottom + 4 });
      }}
      onAuxClick={e => { if (e.button === 1) { e.preventDefault(); vm.fechar(a.id); } }}>
      <button type="button" className="aba-aberta-ir" title={a.dica} aria-current={a.ativa ? 'page' : undefined}
        onClick={() => { if (!engolirClique.current) vm.abrir(a.id); }} onKeyDown={e => teclou(e, a.id)}>
        {simbolo(a)}
        {/* o Infinitus com o nome na serifada da logo dele (16/12/2026: "a mesma fonte") */}
        <span className={a.marca === 'infinitus' ? 'logo-minimum nome-infinitus' : undefined}>{a.nome}</span>
      </button>
      {a.fixa ? <button type="button" className="aba-aberta-x aba-aberta-pino" title="Desafixar guia" aria-label={'Desafixar a guia ' + a.nome} onClick={() => vm.fixar?.(a.id)}><Icone nome="alfinete" /></button>
        : (quantas > 1 || vm.voltaAoInicio) && <button type="button" className="aba-aberta-x" title="Fechar a aba" aria-label={'Fechar a aba ' + a.nome} onClick={() => vm.fechar(a.id)}><Icone nome="x" /></button>}
    </div>
  );

  const abaDoMenu = menu && vm.abas.find(a => a.id === menu.id);
  const nav = (
    <nav ref={faixa} className={'abas-abertas' + (puxando ? ' arrastando-aba' : '')} aria-label="Abas abertas">
      {pedacos.map(p => {
        if ('aba' in p) return umaAba(p.aba, true);
        const { grupo: g, abas } = p;
        return (
          <div key={'g:' + g.id} role="group" aria-label={'Grupo ' + g.nome} data-segmento={abas[0].id} data-grupo={g.id}
            className={'aba-grupo' + (g.recolhido ? ' recolhido' : '') + (puxando?.tipo === 'grupo' && puxando.id === g.id ? ' arrastando' : '')}
            style={{ '--cor-grupo': g.cor, ...puxado('grupo', g.id) } as CSSProperties}
            // o grupo pega pelo nome e pelo espaço entre as abas dele (a aba arrasta sozinha)
            onPointerDown={e => { if (!(e.target as Element).closest('.aba-aberta')) segurou(e, 'grupo', g.id); }}
            onContextMenu={e => { if (arrasto.current?.toque) e.preventDefault(); }}>
            <button type="button" className="aba-grupo-nome" data-antes={abas[0].id} aria-expanded={!g.recolhido}
              title={(g.recolhido ? 'Mostrar' : 'Recolher') + ' as abas de ' + g.nome + ' (segure e arraste para mudar o grupo de lugar)'}
              onClick={() => { if (!engolirClique.current) alternarGrupo?.(g.id); }}>
              <Icone nome={g.recolhido ? 'chevronRight' : 'chevronDown'} />
              <span>{g.nome}</span>
              {g.recolhido && <span className="aba-grupo-conta">{abas.length}</span>}
            </button>
            {/* recolhido, fica à vista só a aba da tela */}
            {(g.recolhido ? abas.filter(a => a.ativa) : abas).map(a => umaAba(a, false))}
          </div>
        );
      })}
      {abaDoMenu && menu && <MenuDaAba x={menu.x} y={menu.y} fixa={!!abaDoMenu.fixa} fixar={() => vm.fixar?.(abaDoMenu.id)} fecharAba={abaDoMenu.fixa || (quantas < 2 && !vm.voltaAoInicio) ? undefined : () => vm.fechar(abaDoMenu.id)} sair={sairDoMenu} />}
      {puxando?.marca != null && <span className="abas-soltar" style={{ left: puxando.marca }} aria-hidden="true" />}
    </nav>
  );
  if (!vm.noCabecalho) return nav;
  // a setinha: só quando as guias não cabem, e só com as que ficaram de fora (Vitor, 11/12/2026)
  const deFora = vm.abas.filter(a => fora.split(',').includes(String(a.id)));
  return (
    <div className="abas-no-topo">
      {nav}
      {deFora.length > 0 && (
        <MenuSuspenso className="icon-btn abas-lista" semSeta direita flutuante largura={280} dica={'Guias que não couberam (' + deFora.length + ')'} titulo="Guias que não couberam" rotulo={<Icone nome="chevronDown" />}
          conteudo={fechar => deFora.map(a => (
            <button key={a.id} type="button" className="popover-item abas-lista-item" role="menuitem" onClick={() => { fechar(); vm.abrir(a.id); }}>
              {simbolo(a)}<span className={'popover-texto' + (a.marca === 'infinitus' ? ' logo-minimum nome-infinitus' : '')}>{a.nome}</span>
            </button>
          ))} />
      )}
    </div>
  );
}
