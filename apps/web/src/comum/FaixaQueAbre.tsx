// A faixa grudada no bloco que abre e fecha (▸ Título  N): os Lançamentos e as Pendências da Importação do banco e, no
// Caixa da Tarefas, os Lançamentos e os Pontos de atenção (o número em laranja quando é aviso).
import { Icone } from '@nads/ui';
import { useState, type ReactNode } from 'react';

/**
 * acoes: os botões à direita da barra (Vitor, 13/10/2026: o "gerar os lançamentos" das Pendências), fora do botão que abre.
 * qtd null: ainda não se sabe (sem o número); aoAbrir: na hora de abrir (os comprovantes leem o Drive só então; 01/12/2026).
 */
export function FaixaQueAbre({ titulo, qtd, aviso, acoes, aoAbrir, children }: { titulo: string; qtd: number | null; aviso?: boolean; acoes?: ReactNode; aoAbrir?: () => void; children: ReactNode }) {
  const [aberta, setAberta] = useState(false);
  const barra = (
    <button type="button" className="imp-faixa-barra" aria-expanded={aberta} onClick={() => { if (!aberta) aoAbrir?.(); setAberta(a => !a); }}>
      <Icone nome="caretDown" className="imp-faixa-seta" />
      <b>{titulo}</b>
      {qtd != null && <span className="imp-faixa-qtd">{qtd}</span>}
    </button>
  );
  return (
    <div className={'imp-faixa' + (aviso ? ' aviso' : '') + (aberta ? ' aberta' : '')}>
      {acoes ? <div className="imp-faixa-topo">{barra}<div className="imp-faixa-acoes">{acoes}</div></div> : barra}
      {aberta && <div className="imp-faixa-corpo">{children}</div>}
    </div>
  );
}
