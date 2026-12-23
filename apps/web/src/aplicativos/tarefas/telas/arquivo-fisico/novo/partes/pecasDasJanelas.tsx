// O que as janelas da caixa e do envelope dividem: a moldura (o ⋯ e o fechar sempre juntos no canto, na linha do nome, também
// no celular) e o formulário de quem leva.
import { BotaoFechar, useJanela } from '@nads/ui';
import { useRef, type ReactNode } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import '../janelas.css';

export function Janela({ nome, titulo, sub, menu, baixa, fechar, children }: {
  /** o nome para o leitor de tela */
  nome: string;
  titulo: ReactNode;
  sub?: ReactNode;
  menu?: ReactNode;
  /** da altura do conteúdo */
  baixa?: boolean;
  fechar: () => void;
  children: ReactNode;
}) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar);
  return (
    <div className="modal-overlay pessoal-fundo" onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
      <div ref={janela} className={'pessoal-janela afn-janela' + (baixa ? ' afn-janela-baixa' : '')} role="dialog" aria-modal="true" aria-label={nome}>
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

/** Quem leva (já com o meu nome) e para quê; Enter registra, Esc desiste só da retirada. */
export function FormDaRetirada({ vm, registrar }: { vm: ArquivoNovo; registrar: () => Promise<void> }) {
  const { hoje } = vm;
  const r = hoje.retirando;
  if (!r) return null;
  return (
    <form className="afn-retirada" onSubmit={e => { e.preventDefault(); if (r.quem.trim() && !vm.ocupado) void registrar(); }}
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); hoje.cancelarRetirada(); } }}>
      <input type="text" value={r.quem} onChange={e => hoje.mudarRetirada({ quem: e.target.value })} placeholder="Quem leva" aria-label="Quem leva" maxLength={80} autoFocus />
      <input type="text" value={r.motivo} onChange={e => hoje.mudarRetirada({ motivo: e.target.value })} placeholder="Para quê (opcional)" aria-label="Para quê" maxLength={120} />
      <button type="submit" className="btn btn-primary" disabled={!r.quem.trim() || vm.ocupado}>Registrar</button>
      <button type="button" className="btn btn-outline" onClick={hoje.cancelarRetirada}>Cancelar</button>
    </form>
  );
}
