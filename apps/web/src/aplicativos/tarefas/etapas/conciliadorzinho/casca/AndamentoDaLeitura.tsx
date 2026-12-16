// O andamento do Vendas no cartão (Vitor, 10/12/2026: "aquele negócio das saídas, quando upa muito de uma vez, um loading"):
// a mesma janela do canto da importação das saídas (conferencia/casca/GravacaoNaNuvem.tsx), com o brilho correndo na barra.
// O que termina em menos de 150 ms nem aparece; terminou, fica verde um instante e some sozinha.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export interface Andamento { id: number; titulo: string; detalhe: string; pct: number; pronto: boolean }

const ESPERA_MS = 150;
const PRONTO_MS = 2500;

export function AndamentoDaLeitura({ a, fechar }: { a: Andamento | null; fechar: (id: number) => void }) {
  const [aparece, setAparece] = useState(0);
  const id = a?.id ?? 0;
  const pronto = !!a?.pronto;
  useEffect(() => {
    if (!id || pronto) return;
    const t = setTimeout(() => setAparece(id), ESPERA_MS);
    return () => clearTimeout(t);
  }, [id, pronto]);
  useEffect(() => {
    if (!id || !pronto) return;
    const t = setTimeout(() => fechar(id), PRONTO_MS);
    return () => clearTimeout(t);
  }, [id, pronto, fechar]);
  if (!a || aparece !== a.id) return null;
  return createPortal(
    <div className="card gmail-andamento sieg-flutuante sieg-andamento" role="status" aria-live="polite">
      <div className="fgts-resumo-topo">
        <div className="fgts-resumo-titulo">
          <h3>{a.titulo}</h3>
          <span className="hint">{a.pronto ? 'Pode continuar' : 'Não feche nem atualize a página'}</span>
        </div>
        {!a.pronto && <span className="btn-spinner" aria-hidden="true" />}
      </div>
      <span className={'tarefas-barra fgts-barra' + (a.pronto ? '' : ' andando')}><span style={{ width: a.pct + '%' }} /></span>
      <span className="fgts-robo-linha"><span className={'bolinha-sit ' + (a.pronto ? 'concluida' : 'em-andamento')} aria-hidden="true" />{a.detalhe}</span>
    </div>,
    document.body,
  );
}
