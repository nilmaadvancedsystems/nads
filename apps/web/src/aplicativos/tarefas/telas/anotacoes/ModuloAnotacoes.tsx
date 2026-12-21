// As Anotações (21/12/2026: "iremos precisar de uma anotação no estilo notion, para anotar coisas na pegada scratchpad"):
// à esquerda as páginas da pessoa, à direita a página aberta, em blocos. Os atalhos do Notion valem no começo da linha
// (# título, - lista, 1. numerada, [] tarefa, > citação, --- divisor), e o "/" abre o menu dos blocos, como no Notion
// (21/12/2026: "pesquisa o notion e melhora isso"). Ao lado de cada bloco, o "+" (bloco abaixo) e a alça ⋮⋮ (transformar,
// duplicar, mover, apagar).
// Desenha o que o useModuloAnotacoes devolve; cada um vê só as suas páginas. Mora dentro da janela (JanelaDasAnotacoes:
// "deixa no estilo popup", 21/12/2026), montado só com ela aberta.
import { anotacoes as an } from '@nads/core';
import { Alerta, Esqueleto, Icone, MenuSuspenso, Vazio, type ItemMenu } from '@nads/ui';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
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
  return (
    <aside className="anot-lista">
      <div className="anot-lista-topo">
        <label className="anot-busca">
          <Icone nome="search" width={14} height={14} />
          <input type="text" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} placeholder="Buscar" aria-label="Buscar nas anotações"
            onKeyDown={e => { if (e.key === 'Escape') vm.setBusca(''); }} />
        </label>
        <button type="button" className="anot-nova" onClick={vm.novaPagina} title="Nova página" aria-label="Nova página"><Icone nome="plus" width={16} height={16} /></button>
      </div>
      {vm.paginas.length ? (
        <ul className="anot-paginas">
          {vm.paginas.map(p => (
            <li key={p.id}>
              <button type="button" className={'anot-pagina' + (p.id === vm.aberta?.id ? ' on' : '')} onClick={() => vm.abrir(p.id)}>
                <Icone nome="fileText" width={16} height={16} className="anot-pagina-icone" />
                <span className={'anot-pagina-nome' + (p.titulo.trim() ? '' : ' sem')}>{vm.nome(p)}</span>
                <span className="anot-pagina-quando">{quando(p.atualizadoEm)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="anot-lista-nada">{vm.busca ? 'Nada encontrado.' : 'Nenhuma página.'}</p>}
    </aside>
  );
}

function Pagina({ vm }: { vm: VmDasAnotacoes }) {
  const p = vm.aberta!;
  const titulo = useRef<HTMLTextAreaElement>(null);
  const folha = useRef<HTMLDivElement>(null);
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

  const menuDaPagina: ItemMenu[] = [
    { rotulo: 'Apagar página', icone: 'lixeira', perigo: true, onClick: () => { if (window.confirm('Apagar "' + vm.nome(p) + '"? Não dá para desfazer.')) void vm.apagarPagina(); } },
  ];
  return (
    <section className="anot-folha">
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
      <div className="anot-papel" ref={folha}>
        <textarea ref={titulo} className="anot-titulo" rows={1} value={p.titulo} placeholder="Sem título" aria-label="Título da página"
          onChange={e => vm.mudarTitulo(e.target.value.replace(/\n/g, ''))}
          onKeyDown={e => {
            if (e.key === 'Enter' || (e.key === 'ArrowDown' && caretNaUltimaLinha(e.currentTarget))) { e.preventDefault(); vm.descerDoTitulo(); }
          }} />
        {p.blocos.map((b, i) => <LinhaDoBloco key={b.id} vm={vm} b={b} i={i} />)}
        <div className="anot-fim" onClick={vm.escreverNoFim} aria-hidden />
      </div>
    </section>
  );
}

function LinhaDoBloco({ vm, b, i }: { vm: VmDasAnotacoes; b: an.Bloco; i: number }) {
  const campo = useRef<HTMLTextAreaElement>(null);
  const [menu, setMenu] = useState(false);
  useAltura(campo, b.texto);
  const barra = vm.barra?.id === b.id ? vm.barra : null;
  const teclas = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    // com o menu do "/" aberto, as setas, o Enter, o Tab e o Esc são dele
    if (vm.teclaNaBarra(b.id, e.key)) { e.preventDefault(); e.stopPropagation(); return; }
    const ctrl = e.ctrlKey || e.metaKey;
    // os atalhos do Notion: Ctrl+Enter marca a tarefa; Ctrl+Shift+↑/↓ move o bloco; Ctrl+D duplica
    if (ctrl && e.key === 'Enter' && b.tipo === 'tarefa') { e.preventDefault(); vm.marcar(b.id); return; }
    if (ctrl && e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); vm.mover(b.id, e.key === 'ArrowUp' ? -1 : 1, el.selectionStart); return; }
    if (ctrl && (e.key === 'd' || e.key === 'D')) { e.preventDefault(); vm.duplicar(b.id); return; }
    const noComeco = el.selectionStart === 0 && el.selectionEnd === 0;
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); vm.enter(b.id, el.selectionStart); return; }
    if (e.key === 'Backspace' && noComeco) { if (vm.backspace(b.id)) e.preventDefault(); return; }
    if (e.key === 'ArrowUp' && caretNaPrimeiraLinha(el)) { if (vm.irPara(b.id, -1, el.selectionStart)) e.preventDefault(); return; }
    if (e.key === 'ArrowDown' && caretNaUltimaLinha(el)) { if (vm.irPara(b.id, 1, el.selectionStart)) e.preventDefault(); }
  };
  return (
    <div className={'anot-bloco anot-b-' + b.tipo + (b.feito ? ' feito' : '') + (menu ? ' com-menu' : '')}>
      <div className="anot-alcas">
        <button type="button" className="anot-alca" title="Bloco abaixo (digite / para escolher)" aria-label="Bloco abaixo" onClick={() => vm.novoAbaixo(b.id)}>
          <Icone nome="plus" width={16} height={16} />
        </button>
        <button type="button" className="anot-alca" title="Transformar, duplicar, mover ou apagar" aria-label="Opções do bloco" aria-haspopup="menu" aria-expanded={menu}
          onClick={() => setMenu(m => !m)}>
          <Icone nome="arrastar" width={16} height={16} />
        </button>
        {menu && <MenuDoBloco vm={vm} b={b} fechar={() => setMenu(false)} />}
      </div>
      {b.tipo === 'divisor' ? <hr className="anot-hr" /> : (<>
        {b.tipo === 'lista' && <span className="anot-marca" aria-hidden><i className="anot-bolinha" /></span>}
        {b.tipo === 'numerada' && <span className="anot-marca anot-num" aria-hidden>{vm.numero(i)}.</span>}
        {b.tipo === 'tarefa' && <span className="anot-marca anot-marca-check"><input type="checkbox" className="anot-check" checked={!!b.feito} onChange={() => vm.marcar(b.id)} aria-label="Feito" title="Feito (Ctrl+Enter)" /></span>}
        <textarea ref={campo} data-bloco={b.id} rows={1} value={b.texto} className="anot-campo"
          placeholder={b.tipo === 'texto' ? 'Escreva, ou digite / para escolher o bloco' : an.ROTULO_DO_TIPO[b.tipo]}
          onChange={e => vm.digitar(b.id, e.target.value, e.target.selectionStart)} onKeyDown={teclas}
          onBlur={() => { if (barra) vm.fecharBarra(); }} />
      </>)}
      {barra && <MenuDaBarra vm={vm} barra={barra} />}
    </div>
  );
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
  const fazer = (f: () => void) => () => { fechar(); f(); };
  return (
    <div ref={ref} className={'popover anot-menu' + (acima ? ' acima' : '')} style={altura ? { maxHeight: altura } : undefined} role="menu" aria-label="Opções do bloco">
      <div className="popover-label">Transformar em</div>
      {an.ITENS_DO_MENU.map(it => (
        <button key={it.tipo} type="button" role="menuitemradio" aria-checked={it.tipo === b.tipo} className="popover-item" onClick={fazer(() => vm.trocarTipo(b.id, it.tipo))}>
          <Quadradinho item={it} />
          <span className="popover-texto">{it.rotulo}</span>
          {it.tipo === b.tipo ? <Icone nome="check" className="anot-atual" /> : it.atalho && <span className="anot-atalho">{it.atalho}</span>}
        </button>
      ))}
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
        <Icone nome="lixeira" /><span className="popover-texto">Apagar</span>
      </button>
    </div>
  );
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
