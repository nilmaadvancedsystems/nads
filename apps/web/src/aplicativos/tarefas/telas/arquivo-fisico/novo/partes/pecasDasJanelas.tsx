// O que as janelas da caixa e do envelope dividem: a moldura (o ⋯ e o fechar sempre juntos no canto, na linha do nome, também
// no celular), o lugar em destaque e o formulário de quem leva.
import { arquivoFisico as af } from '@nads/core';
import { BotaoFechar, Icone, useJanela } from '@nads/ui';
import { useId, useRef, useState, type ReactNode } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import '../janelas.css';

export function Janela({ nome, titulo, sub, menu, baixa, semFocoInicial, fechar, children }: {
  /** o nome para o leitor de tela */
  nome: string;
  titulo: ReactNode;
  sub?: ReactNode;
  menu?: ReactNode;
  /** a mais estreita (o envelope e o Editar) */
  baixa?: boolean;
  /** ao abrir, o foco fica na própria janela: na da caixa ele iria para o ⋯, que parecia escolhido */
  semFocoInicial?: boolean;
  fechar: () => void;
  children: ReactNode;
}) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar);
  return (
    <div className="modal-overlay pessoal-fundo" onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
      <div ref={janela} className={'pessoal-janela afn-janela' + (baixa ? ' afn-janela-baixa' : '')} role="dialog" aria-modal="true" aria-label={nome} data-sem-foco-inicial={semFocoInicial || undefined}>
        <section className="pessoal-conteudo">
          <header className="pessoal-topo afn-topo">
            <div className="afn-topo-quem"><h2>{titulo}</h2>{sub && <div className="afn-topo-sub fraco">{sub}</div>}</div>
            <div className="afn-topo-botoes">{menu}<BotaoFechar onClick={fechar} /></div>
          </header>
          <div className="pessoal-rola">{children}</div>
        </section>
      </div>
    </div>
  );
}

/** 'Caixa 001 · 2026 · PJ-F', como na etiqueta; o departamento, só na caixa sem tipo. */
export const nomeNaEtiqueta = (c: Pick<af.Caixa, 'numero' | 'ano' | 'tipo' | 'departamento'>) => ['Caixa ' + af.codigoDaCaixa(c.numero), c.ano, c.tipo || c.departamento].join(' · ');

/** Onde a caixa está, em destaque. O próprio lugar abre a fileira, com ela apontada; a que saiu do escritório só diz onde ficava. */
export function LugarDaCaixa({ vm, linha: l }: { vm: ArquivoNovo; linha: af.LinhaDaCaixa }) {
  const { lugar } = l;
  return (
    <div className="afn-onde-texto">
      {lugar && !af.saiuDoEscritorio(l.caixa)
        ? <button type="button" className="link-btn afn-onde-local" title="Ver a fileira" onClick={() => vm.verFileira(lugar, false, l.id)}>{l.ondeEsta}<Icone nome="chevronRight" /></button>
        : <strong className="afn-onde-local">{l.ondeEsta}</strong>}
      {l.localDeAntes && <div className="fraco">{l.localDeAntes}</div>}
    </div>
  );
}

/** Quem leva (já com o meu nome) e para quê; Enter registra, Esc desiste só da retirada. */
export function FormDaRetirada({ vm, registrar }: { vm: ArquivoNovo; registrar: () => Promise<void> }) {
  const { hoje } = vm;
  const r = hoje.retirando;
  const idDeQuem = useId();
  // no toque, com o nome já escrito, o foco vai para o Registrar: no campo, o teclado subiria sem precisar
  const [semTeclado] = useState(() => !!r?.quem.trim() && !!window.matchMedia?.('(pointer: coarse)').matches);
  if (!r) return null;
  return (
    <form className="afn-retirada" data-sem-foco-inicial={semTeclado || undefined} onSubmit={e => { e.preventDefault(); if (r.quem.trim() && !vm.ocupado) void registrar(); }}
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); hoje.cancelarRetirada(); } }}>
      <label htmlFor={idDeQuem}>Quem leva</label>
      <input id={idDeQuem} type="text" value={r.quem} onChange={e => hoje.mudarRetirada({ quem: e.target.value })} maxLength={80} autoFocus={!semTeclado} />
      <input type="text" value={r.motivo} onChange={e => hoje.mudarRetirada({ motivo: e.target.value })} placeholder="Para quê (opcional)" aria-label="Para quê" maxLength={120} />
      <div className="af-painel-acoes">
        <button type="submit" className="btn btn-primary" autoFocus={semTeclado} disabled={!r.quem.trim() || vm.ocupado}>Registrar</button>
        <button type="button" className="btn btn-outline" onClick={hoje.cancelarRetirada}>Cancelar</button>
      </div>
    </form>
  );
}
