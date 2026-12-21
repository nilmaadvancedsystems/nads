// O botão das Anotações no topo do nads, à direita do Bater ponto (21/12/2026, o dono: "coloca um botao do lado direito do
// ponto"). O clique abre um mini popup embaixo dele ("voce clica, abre um minipop up pra voce cria uma nova nota ou seleciona
// uma"): a Nova nota, a busca e as notas recentes; escolher abre a janela grande (JanelaDasAnotacoes) já na nota. Com a janela
// aberta, o botão a fecha. Só com a novidade 'anotacoes' ligada.
import { Icone } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { useNovidade } from '../../../../comum/novidades';
import { janelaDasAnotacoes, useJanelaDasAnotacoesAberta } from './estadoDaJanela';
import { useMiniDasAnotacoes } from './useMiniDasAnotacoes';
import './anotacoes.css';

const quando = (iso: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
};

export function BotaoDasAnotacoes() {
  const ligada = useNovidade('anotacoes');
  const janela = useJanelaDasAnotacoesAberta();
  const [mini, setMini] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  // o mini popup fecha ao clicar fora
  useEffect(() => {
    if (!mini) return;
    const fora = (e: MouseEvent) => { if (!caixa.current?.contains(e.target as Node)) setMini(false); };
    document.addEventListener('mousedown', fora);
    return () => document.removeEventListener('mousedown', fora);
  }, [mini]);
  if (!ligada) return null;
  return (
    <div className="popover-wrap anot-mini-caixa" ref={caixa}>
      {/* só o lápis, como o sino ao lado (o dono: "coloca so um lapis") */}
      <button type="button" className="icon-btn anot-botao-topo" aria-haspopup="menu" aria-expanded={mini || janela} aria-label="Anotações"
        onClick={() => { if (janela) janelaDasAnotacoes.fechar(); else setMini(m => !m); }} title={janela ? 'Fechar as anotações' : 'Anotações (só você vê)'}>
        <Icone nome="lapis" width={18} height={18} />
      </button>
      {mini && <MiniPopup fechar={() => setMini(false)} />}
    </div>
  );
}

function MiniPopup({ fechar }: { fechar: () => void }) {
  const vm = useMiniDasAnotacoes(fechar);
  return (
    <div className="popover anot-mini" role="menu" aria-label="Anotações">
      <label className="anot-busca anot-mini-busca">
        <Icone nome="search" width={14} height={14} />
        <input autoFocus type="text" value={vm.busca} placeholder="Buscar nas notas" aria-label="Buscar nas notas"
          onChange={e => vm.setBusca(e.target.value)} onKeyDown={e => { if (vm.tecla(e.key)) e.preventDefault(); }} />
      </label>
      <button type="button" role="menuitem" className={'popover-item anot-mini-nova' + (vm.marcada === 0 ? ' marcado' : '')}
        onMouseEnter={() => vm.marcar(0)} onClick={() => vm.escolher(0)}>
        <Icone nome="plus" /><span className="popover-texto">Nova nota</span>
      </button>
      <div className="popover-label">{vm.busca ? 'Encontradas' : 'Recentes'}</div>
      {!vm.carregadas ? <div className="anot-mini-nada">Carregando…</div>
        : vm.erro ? <div className="anot-mini-nada erro">{vm.erro}</div>
        : !vm.notas.length ? <div className="anot-mini-nada">{vm.busca ? 'Nenhuma nota encontrada.' : 'Nenhuma nota ainda.'}</div>
        : vm.notas.map((n, k) => (
          <button key={n.id} type="button" role="menuitem" className={'popover-item' + (vm.marcada === k + 1 ? ' marcado' : '')}
            onMouseEnter={() => vm.marcar(k + 1)} onClick={() => vm.escolher(k + 1)}>
            <Icone nome={n.icone || 'fileText'} />
            <span className={'popover-texto anot-mini-nome' + (n.semTitulo ? ' sem' : '')}>{n.nome}</span>
            {n.tarefas.total > 0 && <span className="anot-atalho">{n.tarefas.feitas}/{n.tarefas.total}</span>}
            <span className="anot-atalho">{quando(n.atualizadoEm)}</span>
          </button>
        ))}
      <hr className="popover-sep" />
      <button type="button" role="menuitem" className="popover-item" onClick={vm.abrirTudo}>
        <Icone nome="maximizar" /><span className="popover-texto">Abrir as anotações</span>
        {vm.mais > 0 && <span className="anot-atalho">+{vm.mais}</span>}
      </button>
    </div>
  );
}
