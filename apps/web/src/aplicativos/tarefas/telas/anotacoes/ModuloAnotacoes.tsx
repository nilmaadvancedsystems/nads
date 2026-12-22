// As Anotações (21/12/2026: "iremos precisar de uma anotação no estilo notion, para anotar coisas na pegada scratchpad"):
// à esquerda as páginas da pessoa, à direita a página aberta, em blocos. Os atalhos do Notion valem no começo da linha
// (# título, - lista, 1. numerada, [] tarefa, > abre e fecha, " citação, ``` código, --- divisor), e o "/" abre o menu dos
// blocos, como no Notion
// (21/12/2026: "pesquisa o notion e melhora isso"). Ao lado de cada bloco, o "+" (bloco abaixo) e a alça ⋮⋮ (transformar,
// duplicar, mover, apagar).
// Desenha o que o useModuloAnotacoes devolve; cada um vê só as suas páginas. Mora dentro da janela (JanelaDasAnotacoes:
// "deixa no estilo popup", 21/12/2026), montado só com ela aberta.
import { anotacoes as an } from '@nads/core';
import { Alerta, Esqueleto, Icone, MenuSuspenso, useRetorno, Vazio, type ItemMenu } from '@nads/ui';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { useModuloAnotacoes, type VmDasAnotacoes } from './useModuloAnotacoes';
import './anotacoes.css';

const quando = (iso: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  const hoje = new Date();
  return d.toDateString() === hoje.toDateString()
    ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
};

/** O Apagar de uma página, com a confirmação do nads. */
function useApagarPagina(vm: VmDasAnotacoes) {
  const { modal } = useRetorno();
  return async (id: string, nome: string) => {
    if (await modal<boolean>({ icone: 'lixeira', titulo: 'Excluir "' + nome + '"?', texto: 'Não dá para desfazer.', botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }] })) await vm.apagarPagina(id);
  };
}

export function ModuloAnotacoes() {
  const vm = useModuloAnotacoes();
  return (
    <div className="anot">
      {vm.erro && <Alerta naLinha titulo="Não deu para ler as anotações" texto={vm.erro} />}
      {!vm.carregadas ? <div className="anot-carregando"><Esqueleto linhas={6} /></div> : (
        <div className="anot-grade">
          <ListaDePaginas vm={vm} />
          {vm.aberta ? <Pagina vm={vm} key={vm.aberta.id} /> : (
            <section className="anot-folha anot-folha-vazia">
              <Vazio icone="lapis" titulo="Nenhuma anotação ainda" texto="Cada página é só sua: ninguém mais vê.">
                <button type="button" className="btn btn-primary" onClick={vm.novaPagina}><Icone nome="plus" width={16} height={16} />Nova página</button>
              </Vazio>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function ListaDePaginas({ vm }: { vm: VmDasAnotacoes }) {
  // o botão direito numa página (21/12/2026, o dono: "botao direito especial"): o menu da página no lugar do do navegador
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [vazio, setVazio] = useState<{ x: number; y: number } | null>(null);
  const campoDaBusca = useRef<HTMLInputElement>(null);
  const [naBusca, setNaBusca] = useState<{ x: number; y: number; ini: number; fim: number } | null>(null);
  return (
    <aside className="anot-lista" onContextMenu={e => {
      if ((e.target as HTMLElement).closest('.anot-pagina, input, .popover')) return;
      const pt = pontoDoClique(e);
      if (pt) { e.preventDefault(); setVazio(pt); }
    }}>
      <div className="anot-lista-topo">
        <label className="anot-busca">
          <Icone nome="search" width={14} height={14} />
          <input ref={campoDaBusca} type="text" value={vm.busca}
            onContextMenu={e => {
              const pt = pontoDoClique(e);
              if (pt) { e.preventDefault(); setNaBusca({ ...pt, ini: e.currentTarget.selectionStart ?? 0, fim: e.currentTarget.selectionEnd ?? 0 }); }
            }} onChange={e => vm.setBusca(e.target.value)} placeholder="Buscar" aria-label="Buscar nas anotações"
            onKeyDown={e => { if (e.key === 'Escape') vm.setBusca(''); }} />
        </label>
        <button type="button" className="anot-nova" onClick={vm.novaPagina} title="Nova página" aria-label="Nova página"><Icone nome="plus" width={16} height={16} /></button>
      </div>
      {vm.paginas.length ? (
        <ul className="anot-paginas">
          {vm.paginas.map(p => (
            <li key={p.id}>
              <button type="button" className={'anot-pagina' + (p.id === vm.aberta?.id ? ' on' : '') + (menu?.id === p.id ? ' com-menu' : '')} onClick={() => vm.abrir(p.id)}
                onContextMenu={e => { const pt = pontoDoClique(e); if (pt) { e.preventDefault(); setMenu({ id: p.id, ...pt }); } }}>
                <Icone nome={p.icone || 'fileText'} width={16} height={16} className="anot-pagina-icone" />
                <span className={'anot-pagina-nome' + (p.titulo.trim() ? '' : ' sem')}>{vm.nome(p)}</span>
                <span className="anot-pagina-quando">{quando(p.atualizadoEm)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="anot-lista-nada">{vm.busca ? 'Nada encontrado.' : 'Nenhuma página.'}</p>}
      {menu && <MenuDaPaginaNaLista vm={vm} {...menu} fechar={() => setMenu(null)} />}
      {naBusca && (
        <MenuNoMouse x={naBusca.x} y={naBusca.y} fechar={() => setNaBusca(null)} rotulo="Opções da busca" className="anot-menu-contexto">
          <EdicaoDoTexto texto={vm.busca} escrever={t => vm.setBusca(t.replace(/\r?\n/g, ' '))} oQue="a busca" campo={campoDaBusca} ini={naBusca.ini} fim={naBusca.fim} fechar={() => setNaBusca(null)} />
        </MenuNoMouse>
      )}
      {vazio && <MenuDoVazioDaLista vm={vm} {...vazio} fechar={() => setVazio(null)} />}
    </aside>
  );
}

/** o menu do botão direito numa página da lista */
function MenuDaPaginaNaLista({ vm, id, x, y, fechar }: { vm: VmDasAnotacoes; id: string; x: number; y: number; fechar: () => void }) {
  const [copiado, setCopiado] = useState(false);
  const apagar = useApagarPagina(vm);
  const p = vm.paginas.find(q => q.id === id);
  if (!p) return null;
  const fazer = (f: () => void) => () => { fechar(); f(); };
  return (
    <MenuNoMouse x={x} y={y} fechar={fechar} rotulo={'Página ' + vm.nome(p)} className="anot-menu-contexto">
      <div className="popover-label anot-menu-contexto-nome">{vm.nome(p)}</div>
      <button type="button" role="menuitem" className="popover-item" onClick={fazer(() => vm.abrir(id))}>
        <Icone nome="fileText" /><span className="popover-texto">Abrir</span>
      </button>
      <button type="button" role="menuitem" className="popover-item" onClick={fazer(() => vm.renomear(id))}>
        <Icone nome="lapis" /><span className="popover-texto">Renomear</span>
      </button>
      <button type="button" role="menuitem" className="popover-item" onClick={fazer(() => void vm.duplicarPagina(id))}>
        <Icone nome="copiar" /><span className="popover-texto">Duplicar</span>
      </button>
      <button type="button" role="menuitem" className="popover-item"
        onClick={() => { void vm.copiarTexto(id).then(ok => { if (ok) { setCopiado(true); setTimeout(fechar, 700); } else fechar(); }); }}>
        <Icone nome={copiado ? 'check' : 'list'} /><span className="popover-texto">{copiado ? 'Copiado' : 'Copiar o texto'}</span>
      </button>
      <hr className="popover-sep" />
      <button type="button" role="menuitem" className="popover-item anot-perigo"
        onClick={fazer(() => void apagar(id, vm.nome(p)))}>
        <Icone nome="lixeira" /><span className="popover-texto">Excluir</span>
      </button>
      <div className="anot-menu-contexto-pe">Mexida {quando(p.atualizadoEm)}</div>
    </MenuNoMouse>
  );
}

/** o menu do botão direito no vazio da lista: só a página nova */
function MenuDoVazioDaLista({ vm, x, y, fechar }: { vm: VmDasAnotacoes; x: number; y: number; fechar: () => void }) {
  return (
    <MenuNoMouse x={x} y={y} fechar={fechar} rotulo="Anotações" className="anot-menu-contexto">
      <button type="button" role="menuitem" className="popover-item" onClick={() => { fechar(); vm.novaPagina(); }}>
        <Icone nome="plus" /><span className="popover-texto">Nova página</span>
      </button>
    </MenuNoMouse>
  );
}

/**
 * A casca dos menus do botão direito (21/12/2026, o dono: "quero botao direito em todo a notacao"): aparece onde o mouse
 * clicou, sem passar da tela; fecha ao clicar fora, no Esc, ao rolar e ao sair da janela do navegador. O Shift + botão direito
 * continua abrindo o menu do navegador.
 */
function MenuNoMouse({ x, y, fechar, rotulo, className, children }: { x: number; y: number; fechar: () => void; rotulo: string; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [lugar, setLugar] = useState<{ left: number; top: number; maxHeight?: number }>({ left: x, top: y });
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const alto = window.innerHeight - 16;
    const h = Math.min(r.height, alto);
    setLugar({
      left: x + r.width > window.innerWidth - 8 ? Math.max(8, x - r.width) : x,
      top: y + h > window.innerHeight - 8 ? Math.max(8, Math.min(y - h, window.innerHeight - 8 - h)) : y,
      maxHeight: r.height > alto ? alto : undefined,
    });
  }, [x, y]);
  useEffect(() => {
    const fora = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) fechar(); };
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
    const rolou = (e: Event) => { if (!ref.current?.contains(e.target as Node)) fechar(); };
    document.addEventListener('mousedown', fora);
    window.addEventListener('keydown', esc, true);
    window.addEventListener('blur', fechar);
    window.addEventListener('scroll', rolou, true);
    return () => {
      document.removeEventListener('mousedown', fora); window.removeEventListener('keydown', esc, true);
      window.removeEventListener('blur', fechar); window.removeEventListener('scroll', rolou, true);
    };
  }, [fechar]);
  return (
    <div ref={ref} className={'popover anot-menu anot-menu-mouse' + (className ? ' ' + className : '')} style={lugar} role="menu" aria-label={rotulo}
      onContextMenu={e => e.preventDefault()} onMouseDown={e => { if ((e.target as HTMLElement).closest('button')) e.preventDefault(); }}>
      {children}
    </div>
  );
}

/** o clique com o botão direito: o ponto do mouse, ou null se for o do navegador (Shift) */
const pontoDoClique = (e: React.MouseEvent) => (e.shiftKey ? null : { x: e.clientX, y: e.clientY });

function Pagina({ vm }: { vm: VmDasAnotacoes }) {
  const p = vm.aberta!;
  const apagar = useApagarPagina(vm);
  const titulo = useRef<HTMLTextAreaElement>(null);
  const folha = useRef<HTMLDivElement>(null);
  const [icones, setIcones] = useState(false);
  // o botão direito fora dos blocos: as ações da página; no título, com o Recortar, Copiar e Colar dele em cima
  const [noMouse, setNoMouse] = useState<{ x: number; y: number; titulo?: { ini: number; fim: number } } | null>(null);
  const [copiado, setCopiado] = useState(false);
  // o arrastar pela alça ⋮⋮: qual bloco vai e onde a linha azul aparece
  const [arrasto, setArrasto] = useState<{ de: string; alvo: string; depois: boolean } | null>(null);
  useAltura(titulo, p.titulo);

  // o cursor vai onde o ViewModel pediu (depois do Enter, do Backspace, das setas)
  useLayoutEffect(() => {
    const f = vm.foco;
    if (!f) return;
    const el = f.id === 'titulo' ? titulo.current : folha.current?.querySelector<HTMLTextAreaElement>('[data-bloco="' + f.id + '"]');
    if (!el) return;
    el.focus();
    const pos = Math.min(f.posicao, el.value.length);
    el.setSelectionRange(pos, pos);
  }, [vm.foco]);

  // Ctrl+Z desfaz e Ctrl+Shift+Z (ou Ctrl+Y) refaz, em qualquer lugar da página
  const desfazer = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { if (vm.desfazer()) e.preventDefault(); }
    else if ((k === 'z' && e.shiftKey) || k === 'y') { if (vm.refazer()) e.preventDefault(); }
  };

  const menuDaPagina: ItemMenu[] = [
    { rotulo: p.icone ? 'Trocar o ícone' : 'Adicionar ícone', icone: 'imagem', onClick: () => setIcones(true) },
    'separador',
    { rotulo: 'Excluir página', icone: 'lixeira', perigo: true, onClick: () => void apagar(p.id, vm.nome(p)) },
  ];
  const arrastando = arrasto?.de || '';
  return (
    <section className="anot-folha" onContextMenu={e => {
      const el = e.target as HTMLElement;
      if (el.closest('.anot-bloco, .popover')) return;
      const pt = pontoDoClique(e);
      if (!pt) return;
      e.preventDefault();
      setCopiado(false);
      const t = titulo.current;
      setNoMouse(t && el === t ? { ...pt, titulo: { ini: t.selectionStart, fim: t.selectionEnd } } : pt);
    }}>
      {noMouse && (
        <MenuNoMouse x={noMouse.x} y={noMouse.y} fechar={() => setNoMouse(null)} rotulo="Opções da página" className="anot-menu-contexto">
          {noMouse.titulo && (<>
            <EdicaoDoTexto texto={p.titulo} escrever={t => vm.mudarTitulo(t.replace(/\r?\n/g, ' '))} oQue="o título" campo={titulo} {...noMouse.titulo} fechar={() => setNoMouse(null)} />
            <hr className="popover-sep" />
          </>)}
          <button type="button" role="menuitem" className="popover-item" onClick={() => { setNoMouse(null); vm.escreverNoFim(); }}>
            <Icone nome="plus" /><span className="popover-texto">Novo bloco no fim</span>
          </button>
          <button type="button" role="menuitem" className="popover-item" onClick={() => { setNoMouse(null); setIcones(true); }}>
            <Icone nome="imagem" /><span className="popover-texto">{p.icone ? 'Trocar o ícone' : 'Adicionar ícone'}</span>
          </button>
          <button type="button" role="menuitem" className="popover-item"
            onClick={() => { void vm.copiarTexto(p.id).then(ok => { if (ok) { setCopiado(true); setTimeout(() => setNoMouse(null), 700); } else setNoMouse(null); }); }}>
            <Icone nome={copiado ? 'check' : 'list'} /><span className="popover-texto">{copiado ? 'Copiado' : 'Copiar o texto da página'}</span>
          </button>
          <button type="button" role="menuitem" className="popover-item" onClick={() => { setNoMouse(null); void vm.duplicarPagina(p.id); }}>
            <Icone nome="copiar" /><span className="popover-texto">Duplicar a página</span>
          </button>
          <hr className="popover-sep" />
          <button type="button" role="menuitem" className="popover-item anot-perigo"
            onClick={() => { setNoMouse(null); void apagar(p.id, vm.nome(p)); }}>
            <Icone nome="lixeira" /><span className="popover-texto">Excluir a página</span>
          </button>
        </MenuNoMouse>
      )}
      <div className="anot-folha-topo">
        {/* como o topo da página do Notion: só texto cinza, sem caixinhas */}
        <span className="anot-topo-texto">
          {vm.exemplos && <span title="Nada aqui vai para o banco">Exemplo · </span>}
          {vm.tarefas.total > 0 && <span>{vm.tarefas.feitas} de {vm.tarefas.total} feitas · </span>}
          <span className={vm.salvamento === 'erro' ? 'erro' : ''} title={vm.erroAoSalvar || undefined}>
            {vm.salvamento === 'salvando' ? 'Salvando…' : vm.salvamento === 'erro' ? 'Não salvou' : 'Salvo'}
          </span>
        </span>
        <span className="tarefas-barra-espaco" />
        <MenuSuspenso rotulo="" icone="mais" titulo="Mais" className="btn btn-ghost btn-sm" semSeta direita itens={menuDaPagina} />
      </div>
      {vm.erroAoSalvar && <Alerta naLinha titulo="Não deu para salvar" texto={vm.erroAoSalvar} />}
      <div className="anot-papel" ref={folha} onKeyDown={desfazer}
        onDragOver={e => { if (arrastando) e.preventDefault(); }}
        onDrop={e => { e.preventDefault(); if (arrasto && arrasto.alvo) vm.soltar(arrasto.de, arrasto.alvo, arrasto.depois); setArrasto(null); }}>
        {/* o ícone da página (como no Notion): grande em cima do título; sem ele, o "Adicionar ícone" aparece ao passar o mouse */}
        <div className="anot-cabeca">
          {p.icone
            ? <button type="button" className="anot-icone-grande" onClick={() => setIcones(v => !v)} title="Trocar o ícone" aria-label="Trocar o ícone"><Icone nome={p.icone} width={44} height={44} strokeWidth={1.5} /></button>
            : <button type="button" className="anot-por-icone" onClick={() => setIcones(v => !v)}><Icone nome="imagem" width={14} height={14} />Adicionar ícone</button>}
          {icones && <EscolherIcone atual={p.icone || ''} escolher={ic => { vm.mudarIcone(ic); setIcones(false); }} fechar={() => setIcones(false)} />}
        </div>
        <textarea ref={titulo} className="anot-titulo" rows={1} value={p.titulo} placeholder="Sem título" aria-label="Título da página"
          onChange={e => vm.mudarTitulo(e.target.value.replace(/\n/g, ''))}
          onKeyDown={e => {
            if (e.key === 'Enter' || (e.key === 'ArrowDown' && caretNaUltimaLinha(e.currentTarget))) { e.preventDefault(); vm.descerDoTitulo(); }
          }} />
        {vm.visiveis.map(i => {
          const b = p.blocos[i];
          return <LinhaDoBloco key={b.id} vm={vm} b={b} i={i}
            linha={arrasto && arrasto.alvo === b.id && arrasto.de !== b.id ? (arrasto.depois ? 'depois' : 'antes') : null}
            arrastado={arrastando === b.id}
            comecarArrasto={() => setArrasto({ de: b.id, alvo: '', depois: false })}
            acabarArrasto={() => setArrasto(null)}
            passarPorCima={depois => setArrasto(a => (a && (a.alvo !== b.id || a.depois !== depois) ? { ...a, alvo: b.id, depois } : a))} />;
        })}
        <div className="anot-fim" onClick={vm.escreverNoFim} aria-hidden />
      </div>
    </section>
  );
}

/** o seletor do ícone da página: os ícones de traço do nads e o Remover */
function EscolherIcone({ atual, escolher, fechar }: { atual: string; escolher: (i: an.IconeDaPagina | '') => void; fechar: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fora = (e: MouseEvent) => { if (!ref.current?.parentElement?.contains(e.target as Node)) fechar(); };
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
    document.addEventListener('mousedown', fora);
    window.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', fora); window.removeEventListener('keydown', esc, true); };
  }, [fechar]);
  return (
    <div ref={ref} className="popover anot-icones" role="dialog" aria-label="Ícone da página">
      <div className="anot-icones-topo">
        <span className="popover-label">Ícone</span>
        {atual && <button type="button" className="anot-icones-remover" onClick={() => escolher('')}>Remover</button>}
      </div>
      <div className="anot-icones-grade">
        {an.ICONES_DA_PAGINA.map(ic => (
          <button key={ic} type="button" className={'anot-icone-op' + (ic === atual ? ' on' : '')} onClick={() => escolher(ic)} aria-label={ic}><Icone nome={ic} width={18} height={18} /></button>
        ))}
      </div>
    </div>
  );
}

function LinhaDoBloco({ vm, b, i, linha, arrastado, comecarArrasto, acabarArrasto, passarPorCima }: {
  vm: VmDasAnotacoes; b: an.Bloco; i: number;
  /** a linha azul de onde o bloco arrastado vai cair */
  linha: 'antes' | 'depois' | null; arrastado: boolean;
  comecarArrasto: () => void; acabarArrasto: () => void; passarPorCima: (depois: boolean) => void;
}) {
  const campo = useRef<HTMLTextAreaElement>(null);
  const linhaRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState(false);
  // o botão direito no bloco: o menu do bloco onde o mouse clicou, com a seleção do texto guardada (para Recortar e Copiar)
  const [noMouse, setNoMouse] = useState<{ x: number; y: number; ini: number; fim: number } | null>(null);
  useAltura(campo, b.texto);
  const barra = vm.barra?.id === b.id ? vm.barra : null;
  const codigo = b.tipo === 'codigo';
  const teclas = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    // com o menu do "/" aberto, as setas, o Enter, o Tab e o Esc são dele
    if (vm.teclaNaBarra(b.id, e.key)) { e.preventDefault(); e.stopPropagation(); return; }
    const ctrl = e.ctrlKey || e.metaKey;
    // os atalhos do Notion: Ctrl+Enter marca a tarefa (e abre e fecha o "abre e fecha"); Ctrl+Shift+↑/↓ move o bloco; Ctrl+D duplica
    if (ctrl && e.key === 'Enter' && b.tipo === 'tarefa') { e.preventDefault(); vm.marcar(b.id); return; }
    if (ctrl && e.key === 'Enter' && b.tipo === 'alternar') { e.preventDefault(); vm.alternarAberto(b.id); return; }
    if (ctrl && e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); vm.mover(b.id, e.key === 'ArrowUp' ? -1 : 1, el.selectionStart); return; }
    if (ctrl && (e.key === 'd' || e.key === 'D')) { e.preventDefault(); vm.duplicar(b.id); return; }
    // no código, o Tab põe dois espaços e o Enter quebra a linha (sair: seta para baixo no fim, ou Ctrl+Enter)
    if (codigo && e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const ini = el.selectionStart;
      vm.digitar(b.id, el.value.slice(0, ini) + '  ' + el.value.slice(el.selectionEnd), ini + 2);
      requestAnimationFrame(() => { el.setSelectionRange(ini + 2, ini + 2); });
      return;
    }
    if (codigo && e.key === 'Enter' && !ctrl) return;
    // Tab e Shift+Tab: o recuo, como no Notion
    if (e.key === 'Tab') { e.preventDefault(); vm.recuar(b.id, e.shiftKey ? -1 : 1, el.selectionStart); return; }
    const noComeco = el.selectionStart === 0 && el.selectionEnd === 0;
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); vm.enter(b.id, codigo ? el.value.length : el.selectionStart); return; }
    if (e.key === 'Backspace' && noComeco) { if (vm.backspace(b.id)) e.preventDefault(); return; }
    if (e.key === 'ArrowUp' && caretNaPrimeiraLinha(el)) { if (vm.irPara(b.id, -1, el.selectionStart)) e.preventDefault(); return; }
    if (e.key === 'ArrowDown' && caretNaUltimaLinha(el)) { if (vm.irPara(b.id, 1, el.selectionStart)) e.preventDefault(); }
  };
  const nivel = an.nivelDe(b);
  const aberto = b.aberto !== false;
  return (
    <div ref={linhaRef} className={'anot-bloco anot-b-' + b.tipo + (b.feito ? ' feito' : '') + (menu ? ' com-menu' : '') + (b.cor ? ' anot-cor-' + b.cor : '')
      + (arrastado ? ' arrastado' : '') + (linha ? ' linha-' + linha : '')}
      style={nivel ? { marginLeft: nivel * 26 } : undefined}
      onDragOver={e => { const r = linhaRef.current?.getBoundingClientRect(); if (r) passarPorCima(e.clientY > r.top + r.height / 2); }}
      onContextMenu={e => {
        if ((e.target as HTMLElement).closest('.popover')) return;
        const pt = pontoDoClique(e);
        if (!pt) return;
        e.preventDefault();
        e.stopPropagation();
        const el = campo.current;
        setMenu(false);
        setNoMouse({ ...pt, ini: el?.selectionStart ?? 0, fim: el?.selectionEnd ?? 0 });
      }}>
      <div className="anot-alcas">
        <button type="button" className="anot-alca" title="Bloco abaixo (digite / para escolher)" aria-label="Bloco abaixo" onClick={() => vm.novoAbaixo(b.id)}>
          <Icone nome="plus" width={16} height={16} />
        </button>
        <button type="button" className="anot-alca anot-alca-arrastar" title="Arraste para mover · clique para o menu" aria-label="Opções do bloco" aria-haspopup="menu" aria-expanded={menu}
          draggable onDragStart={e => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', b.texto);
            if (linhaRef.current) e.dataTransfer.setDragImage(linhaRef.current, 20, 14);
            setMenu(false);
            comecarArrasto();
          }} onDragEnd={acabarArrasto}
          onClick={() => setMenu(m => !m)}>
          <Icone nome="arrastar" width={16} height={16} />
        </button>
        {menu && <MenuDoBloco vm={vm} b={b} fechar={() => setMenu(false)} />}
      </div>
      {b.tipo === 'divisor' ? <hr className="anot-hr" /> : (<>
        {b.tipo === 'lista' && <span className="anot-marca" aria-hidden><i className="anot-bolinha" /></span>}
        {b.tipo === 'numerada' && <span className="anot-marca anot-num" aria-hidden>{vm.numero(i)}.</span>}
        {b.tipo === 'tarefa' && <span className="anot-marca anot-marca-check"><input type="checkbox" className="anot-check" checked={!!b.feito} onChange={() => vm.marcar(b.id)} aria-label="Feito" title="Feito (Ctrl+Enter)" /></span>}
        {b.tipo === 'alternar' && (
          <span className="anot-marca">
            <button type="button" className={'anot-seta' + (aberto ? ' aberta' : '')} onClick={() => vm.alternarAberto(b.id)} aria-expanded={aberto} aria-label={aberto ? 'Fechar' : 'Abrir'} title={(aberto ? 'Fechar' : 'Abrir') + ' (Ctrl+Enter)'}>
              <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden><path d="M4 2.5 8 6l-4 3.5z" fill="currentColor" /></svg>
            </button>
          </span>
        )}
        {b.tipo === 'destaque' && <span className="anot-marca anot-marca-destaque" aria-hidden>💡</span>}
        <div className="anot-campo-caixa">
          {codigo && <span className="anot-codigo-rotulo">Código</span>}
          <textarea ref={campo} data-bloco={b.id} rows={1} value={b.texto} className="anot-campo" spellCheck={!codigo}
            placeholder={b.tipo === 'texto' ? 'Escreva, ou digite / para escolher o bloco' : an.ROTULO_DO_TIPO[b.tipo]}
            onChange={e => vm.digitar(b.id, e.target.value, e.target.selectionStart)} onKeyDown={teclas}
            onBlur={() => { if (barra) vm.fecharBarra(); }} />
          {/* o "abre e fecha" aberto e vazio: como o "Vazio. Clique para escrever dentro" do Notion */}
          {b.tipo === 'alternar' && aberto && !vm.temFilhos(i) && (
            <button type="button" className="anot-alternar-vazio" onClick={() => vm.novoDentro(b.id)}>Vazio. Clique para escrever dentro.</button>
          )}
        </div>
      </>)}
      {barra && <MenuDaBarra vm={vm} barra={barra} />}
      {noMouse && (
        <MenuNoMouse x={noMouse.x} y={noMouse.y} fechar={() => setNoMouse(null)} rotulo="Opções do bloco">
          {b.tipo !== 'divisor' && (<>
            <EdicaoDoTexto texto={b.texto} escrever={(t, pos) => vm.digitar(b.id, t, pos)} oQue="o bloco" campo={campo} ini={noMouse.ini} fim={noMouse.fim} fechar={() => setNoMouse(null)} />
            <hr className="popover-sep" />
          </>)}
          <ItensDoBloco vm={vm} b={b} fechar={() => setNoMouse(null)} compacto />
        </MenuNoMouse>
      )}
    </div>
  );
}

/** Recortar, Copiar, Colar e Selecionar tudo de um campo: o bloco, o título ou a busca (o que o menu do navegador fazia) */
function EdicaoDoTexto({ texto, escrever, oQue, campo, ini, fim, fechar }: {
  texto: string; escrever: (texto: string, cursor: number) => void;
  /** o nome do campo no rótulo sem nada selecionado ("Copiar o título") */
  oQue: string; campo: React.RefObject<HTMLTextAreaElement | HTMLInputElement | null>; ini: number; fim: number; fechar: () => void;
}) {
  const marcado = texto.slice(ini, fim);
  // o texto novo vai para a tela antes do cursor (senão o navegador joga o cursor no fim)
  const trocar = (novo: string, pos: number) => {
    flushSync(() => escrever(novo, pos));
    const el = campo.current;
    if (el) { el.focus(); el.setSelectionRange(pos, pos); }
  };
  const copiar = async (recortar: boolean) => {
    fechar();
    try { await navigator.clipboard.writeText(marcado || texto); } catch { return; }
    if (recortar) {
      if (marcado) trocar(texto.slice(0, ini) + texto.slice(fim), ini); else trocar('', 0);
    }
  };
  const colar = async () => {
    fechar();
    const t = (await navigator.clipboard.readText().catch(() => '')).replace(/\r\n/g, '\n');
    if (!t) return;
    trocar(texto.slice(0, ini) + t + texto.slice(fim), ini + t.length);
  };
  return (<>
    <button type="button" role="menuitem" className="popover-item" disabled={!texto} onClick={() => void copiar(true)}>
      <Icone nome="tesoura" /><span className="popover-texto">{marcado ? 'Recortar' : 'Recortar ' + oQue}</span><span className="anot-atalho">Ctrl+X</span>
    </button>
    <button type="button" role="menuitem" className="popover-item" disabled={!texto} onClick={() => void copiar(false)}>
      <Icone nome="copiar" /><span className="popover-texto">{marcado ? 'Copiar' : 'Copiar ' + oQue}</span><span className="anot-atalho">Ctrl+C</span>
    </button>
    <button type="button" role="menuitem" className="popover-item" onClick={() => void colar()}>
      <Icone nome="comprovante" /><span className="popover-texto">Colar</span><span className="anot-atalho">Ctrl+V</span>
    </button>
    <button type="button" role="menuitem" className="popover-item" disabled={!texto} onClick={() => { fechar(); requestAnimationFrame(() => { campo.current?.focus(); campo.current?.select(); }); }}>
      <Icone nome="checklist" /><span className="popover-texto">Selecionar tudo</span><span className="anot-atalho">Ctrl+A</span>
    </button>
  </>);
}

/** o quadradinho que mostra o jeito do bloco (como o do Notion) */
const Quadradinho = ({ item }: { item: an.ItemDoMenu }) => <span className={'anot-quadro anot-quadro-' + item.tipo} aria-hidden>{item.marca}</span>;

/** o menu do "/": os tipos que a busca acha; as setas andam, o Enter escolhe, o Esc fecha. O foco fica no texto */
function MenuDaBarra({ vm, barra }: { vm: VmDasAnotacoes; barra: NonNullable<VmDasAnotacoes['barra']> }) {
  const lista = useRef<HTMLDivElement>(null);
  const { acima, altura } = useAbrirParaCima(lista);
  useLayoutEffect(() => { lista.current?.querySelector('.popover-item.marcado')?.scrollIntoView({ block: 'nearest' }); }, [barra.marcado]);
  return (
    <div ref={lista} className={'popover anot-menu anot-menu-barra' + (acima ? ' acima' : '')} style={altura ? { maxHeight: altura } : undefined} role="listbox" aria-label="Escolher o bloco" onMouseDown={e => e.preventDefault()}>
      {barra.itens.length ? (<>
        <div className="popover-label">{barra.termo ? 'Blocos' : 'Blocos básicos'}</div>
        {barra.itens.map((it, k) => (
          <button key={it.tipo} type="button" role="option" aria-selected={k === barra.marcado} className={'popover-item' + (k === barra.marcado ? ' marcado' : '')}
            onMouseEnter={() => vm.marcarNaBarra(k)} onClick={() => vm.escolherNaBarra(it.tipo)}>
            <Quadradinho item={it} />
            <span className="popover-texto"><span className="anot-item-nome">{it.rotulo}</span><span className="anot-item-desc">{it.descricao}</span></span>
            {it.atalho && <span className="anot-atalho">{it.atalho}</span>}
          </button>
        ))}
      </>) : <div className="popover-label">Nenhum bloco com “{barra.termo}”</div>}
    </div>
  );
}

/** o menu da alça ⋮⋮: Transformar em (com o tipo atual marcado), Duplicar, Mover e Apagar */
function MenuDoBloco({ vm, b, fechar }: { vm: VmDasAnotacoes; b: an.Bloco; fechar: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { acima, altura } = useAbrirParaCima(ref);
  // fecha ao clicar fora e no Esc
  useEffect(() => {
    const fora = (e: MouseEvent) => { if (!ref.current?.parentElement?.contains(e.target as Node)) fechar(); };
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
    document.addEventListener('mousedown', fora);
    window.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', fora); window.removeEventListener('keydown', esc, true); };
  }, [fechar]);
  return (
    <div ref={ref} className={'popover anot-menu' + (acima ? ' acima' : '')} style={altura ? { maxHeight: altura } : undefined} role="menu" aria-label="Opções do bloco">
      <ItensDoBloco vm={vm} b={b} fechar={fechar} />
    </div>
  );
}

/** Transformar em, a Cor, Duplicar, Mover e Apagar: o miolo do menu do bloco */
function ItensDoBloco({ vm, b, fechar, compacto }: { vm: VmDasAnotacoes; b: an.Bloco; fechar: () => void; compacto?: boolean }) {
  const fazer = (f: () => void) => () => { fechar(); f(); };
  // no botão direito o menu é curto (como no Notion): "Transformar em" e "Cor" abrem por dentro, um de cada vez
  const [parte, setParte] = useState<'tipo' | 'cor' | null>(null);
  const ver = (q: 'tipo' | 'cor') => !compacto || parte === q;
  const tipoAtual = an.ITENS_DO_MENU.find(it => it.tipo === b.tipo);
  return (<>
      {compacto && (
        <button type="button" role="menuitem" aria-expanded={parte === 'tipo'} className={'popover-item anot-abre-parte' + (parte === 'tipo' ? ' aberta' : '')} onClick={() => setParte(x => (x === 'tipo' ? null : 'tipo'))}>
          <Icone nome="trocar" /><span className="popover-texto">Transformar em</span><span className="anot-atalho">{tipoAtual?.rotulo}</span><Icone nome="chevronRight" className="anot-seta-parte" />
        </button>
      )}
      {ver('tipo') && (<>
      {!compacto && <div className="popover-label">Transformar em</div>}
      {an.ITENS_DO_MENU.map(it => (
        <button key={it.tipo} type="button" role="menuitemradio" aria-checked={it.tipo === b.tipo} className="popover-item" onClick={fazer(() => vm.trocarTipo(b.id, it.tipo))}>
          <Quadradinho item={it} />
          <span className="popover-texto">{it.rotulo}</span>
          {it.tipo === b.tipo && <Icone nome="check" className="anot-atual" />}
        </button>
      ))}
      {!compacto && <hr className="popover-sep" />}
      </>)}
      {compacto && (
        <button type="button" role="menuitem" aria-expanded={parte === 'cor'} className={'popover-item anot-abre-parte' + (parte === 'cor' ? ' aberta' : '')} onClick={() => setParte(x => (x === 'cor' ? null : 'cor'))}>
          <span className={'anot-cor-amostra' + (b.cor ? ' anot-cor-' + b.cor : '')} aria-hidden>A</span><span className="popover-texto">Cor</span><Icone nome="chevronRight" className="anot-seta-parte" />
        </button>
      )}
      {ver('cor') && (<>
      {/* a cor, como no Notion: a do texto e a do fundo */}
      {!compacto && <div className="popover-label">Cor</div>}
      <div className="anot-cores">
        <button type="button" className={'anot-cor-op' + (!b.cor ? ' on' : '')} onClick={fazer(() => vm.pintar(b.id, null))} title="Padrão" aria-label="Cor padrão">A</button>
        {an.CORES.map(c => (
          <button key={c} type="button" className={'anot-cor-op anot-cor-' + c + (b.cor === c ? ' on' : '')} onClick={fazer(() => vm.pintar(b.id, c))} title={an.ROTULO_DA_COR[c]} aria-label={'Texto ' + an.ROTULO_DA_COR[c]}>A</button>
        ))}
      </div>
      <div className="anot-cores">
        <button type="button" className={'anot-cor-op anot-cor-fundo' + (!b.cor ? ' on' : '')} onClick={fazer(() => vm.pintar(b.id, null))} title="Sem fundo" aria-label="Sem fundo">A</button>
        {an.CORES.map(c => (
          <button key={c} type="button" className={'anot-cor-op anot-cor-fundo-' + c + (b.cor === 'fundo-' + c ? ' on' : '')} onClick={fazer(() => vm.pintar(b.id, ('fundo-' + c) as an.CorDoBloco))} title={'Fundo ' + an.ROTULO_DA_COR[c].toLowerCase()} aria-label={'Fundo ' + an.ROTULO_DA_COR[c]}>A</button>
        ))}
      </div>
      </>)}
      <hr className="popover-sep" />
      <button type="button" role="menuitem" className="popover-item" onClick={fazer(() => vm.duplicar(b.id))}>
        <Icone nome="copiar" /><span className="popover-texto">Duplicar</span><span className="anot-atalho">Ctrl+D</span>
      </button>
      <button type="button" role="menuitem" className="popover-item" onClick={fazer(() => vm.mover(b.id, -1))}>
        <Icone nome="arrowUp" /><span className="popover-texto">Mover para cima</span><span className="anot-atalho">Ctrl+Shift+↑</span>
      </button>
      <button type="button" role="menuitem" className="popover-item" onClick={fazer(() => vm.mover(b.id, 1))}>
        <Icone nome="arrowDown" /><span className="popover-texto">Mover para baixo</span><span className="anot-atalho">Ctrl+Shift+↓</span>
      </button>
      <hr className="popover-sep" />
      <button type="button" role="menuitem" className="popover-item perigo" onClick={fazer(() => vm.apagarBloco(b.id))}>
        <Icone nome="lixeira" /><span className="popover-texto">Excluir</span>
      </button>
  </>);
}

/** o menu abre para cima quando não cabe embaixo, dentro da página que rola */
function useAbrirParaCima(ref: React.RefObject<HTMLDivElement | null>) {
  const [lado, setLado] = useState<{ acima: boolean; altura?: number }>({ acima: false });
  useLayoutEffect(() => {
    const el = ref.current;
    const folha = el?.closest('.anot-folha');
    const bloco = el?.parentElement?.closest('.anot-bloco') || el?.parentElement;
    if (!el || !folha || !bloco) return;
    const b = bloco.getBoundingClientRect();
    const f = folha.getBoundingClientRect();
    const abaixo = f.bottom - b.bottom - 12;
    const acima = b.top - f.top - 52;
    const precisa = el.scrollHeight;
    if (precisa <= abaixo) return;
    // o lado com mais espaço; o menu rola por dentro se ainda não couber
    setLado(acima > abaixo ? { acima: true, altura: Math.max(160, acima) } : { acima: false, altura: Math.max(160, abaixo) });
  }, [ref]);
  return lado;
}

/** o campo cresce com o texto (sem barra de rolagem dentro do bloco) */
function useAltura(ref: React.RefObject<HTMLTextAreaElement | null>, valor: string) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = el.scrollHeight + 'px';
  }, [ref, valor]);
}

/** o cursor está na primeira linha do texto (antes do primeiro \n); as linhas quebradas pela largura não contam */
function caretNaPrimeiraLinha(el: HTMLTextAreaElement) {
  return el.selectionStart === el.selectionEnd && !el.value.slice(0, el.selectionStart).includes('\n');
}
function caretNaUltimaLinha(el: HTMLTextAreaElement) {
  return el.selectionStart === el.selectionEnd && !el.value.slice(el.selectionEnd).includes('\n');
}
