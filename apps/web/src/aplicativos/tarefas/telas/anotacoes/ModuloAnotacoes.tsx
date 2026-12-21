// As Anotações (21/12/2026: "iremos precisar de uma anotação no estilo notion, para anotar coisas na pegada scratchpad"):
// à esquerda as páginas da pessoa, à direita a página aberta, em blocos. Os atalhos do Notion valem no começo da linha
// (# título, - lista, 1. numerada, [] tarefa, > citação, --- divisor); o menu ⋮ de cada bloco troca o tipo.
// Desenha o que o useModuloAnotacoes devolve; cada um vê só as suas páginas. Mora dentro da janela (JanelaDasAnotacoes:
// "deixa no estilo popup", 21/12/2026), montado só com ela aberta.
import { anotacoes as an } from '@nads/core';
import { Alerta, BotaoIcone, Esqueleto, Icone, MenuSuspenso, Vazio, type ItemMenu } from '@nads/ui';
import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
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
        <label className="busca-curta anot-busca">
          <Icone nome="search" />
          <input type="text" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} placeholder="Buscar" aria-label="Buscar nas anotações"
            onKeyDown={e => { if (e.key === 'Escape') vm.setBusca(''); }} />
        </label>
        <BotaoIcone icone="plus" titulo="Nova página" onClick={vm.novaPagina} />
      </div>
      {vm.paginas.length ? (
        <ul className="anot-paginas">
          {vm.paginas.map(p => (
            <li key={p.id}>
              <button type="button" className={'anot-pagina' + (p.id === vm.aberta?.id ? ' on' : '')} onClick={() => vm.abrir(p.id)}>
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
        <span className={'anot-salvo' + (vm.salvamento === 'erro' ? ' erro' : '')} title={vm.erroAoSalvar || undefined}>
          {vm.salvamento === 'salvando' ? 'Salvando…' : vm.salvamento === 'erro' ? 'Não salvou' : 'Salvo'}
        </span>
        {vm.exemplos && <span className="badge badge-warn" title="Nada aqui vai para o banco">Dados de exemplo</span>}
        {vm.tarefas.total > 0 && <span className="badge badge-neutral">{vm.tarefas.feitas} de {vm.tarefas.total} feitas</span>}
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
      <p className="anot-dica">Digite no começo da linha: <kbd>#</kbd> título, <kbd>-</kbd> lista, <kbd>1.</kbd> numerada, <kbd>[]</kbd> tarefa, <kbd>&gt;</kbd> citação, <kbd>---</kbd> divisor.</p>
    </section>
  );
}

function LinhaDoBloco({ vm, b, i }: { vm: VmDasAnotacoes; b: an.Bloco; i: number }) {
  const campo = useRef<HTMLTextAreaElement>(null);
  useAltura(campo, b.texto);
  const tipos: ItemMenu[] = [
    ...an.TIPOS_DE_BLOCO.map(t => ({ rotulo: an.ROTULO_DO_TIPO[t], marcado: t === b.tipo, onClick: () => vm.trocarTipo(b.id, t) })),
    'separador',
    { rotulo: 'Apagar bloco', icone: 'lixeira', perigo: true, onClick: () => vm.apagarBloco(b.id) },
  ];
  const teclas = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const noComeco = el.selectionStart === 0 && el.selectionEnd === 0;
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); vm.enter(b.id, el.selectionStart); return; }
    if (e.key === 'Backspace' && noComeco) { if (vm.backspace(b.id)) e.preventDefault(); return; }
    if (e.key === 'ArrowUp' && caretNaPrimeiraLinha(el)) { if (vm.irPara(b.id, -1, el.selectionStart)) e.preventDefault(); return; }
    if (e.key === 'ArrowDown' && caretNaUltimaLinha(el)) { if (vm.irPara(b.id, 1, el.selectionStart)) e.preventDefault(); }
  };
  return (
    <div className={'anot-bloco anot-b-' + b.tipo + (b.feito ? ' feito' : '')}>
      <MenuSuspenso rotulo="" icone="arrastar" titulo="Tipo do bloco" className="anot-alca" semSeta itens={tipos} />
      {b.tipo === 'divisor' ? <hr className="anot-hr" /> : (<>
        {b.tipo === 'lista' && <span className="anot-marca" aria-hidden>•</span>}
        {b.tipo === 'numerada' && <span className="anot-marca anot-num" aria-hidden>{vm.numero(i)}.</span>}
        {b.tipo === 'tarefa' && <input type="checkbox" className="anot-check" checked={!!b.feito} onChange={() => vm.marcar(b.id)} aria-label="Feito" />}
        <textarea ref={campo} data-bloco={b.id} rows={1} value={b.texto} className="anot-campo"
          placeholder={b.tipo === 'texto' ? (i === 0 ? 'Escreva aqui…' : '') : an.ROTULO_DO_TIPO[b.tipo]}
          onChange={e => vm.digitar(b.id, e.target.value, e.target.selectionStart)} onKeyDown={teclas} />
      </>)}
    </div>
  );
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
