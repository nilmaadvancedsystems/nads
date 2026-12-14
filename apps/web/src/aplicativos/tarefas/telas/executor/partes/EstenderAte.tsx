// O "Estender até" no botão do período da Tarefa (Vitor, 14/12/2026: "atualizei a 309 até o 09, pela metade, agora quero
// atualizar até o 10, aproveitando dados do 09"): escolhe o novo último mês e a Tarefa passa a ir até ele. O que já foi
// feito fica (cada mês tem a própria execução); só entram os meses novos. Vale em qualquer etapa, não só na Importação.
import { tarefas } from '@nads/core';
import { useState } from 'react';

export interface Estender {
  /** os meses que dá para pôr como o novo fim (depois do último, até o mês passado) */
  opcoes: readonly string[];
  ate: (competencia: string) => void;
}

export function EstenderAte({ estender, fechar }: { estender: Estender; fechar: () => void }) {
  const [ate, setAte] = useState(estender.opcoes[0] || '');
  if (!estender.opcoes.length) return null;
  const mmaaaa = tarefas.rotuloNumericoCompetencia;
  return (
    <div className="comp-estender">
      <p className="hint">Estender a Tarefa: o que já foi feito fica como está; só entram os meses novos.</p>
      <div className="varios-de-ate">
        <label>Estender até
          <select value={ate} onChange={e => setAte(e.target.value)} aria-label="Estender até">
            {estender.opcoes.map(c => <option key={c} value={c}>{mmaaaa(c)}</option>)}
          </select>
        </label>
      </div>
      <button type="button" className="btn btn-outline comp-varios-botao" disabled={!ate} onClick={() => { fechar(); estender.ate(ate); }}>
        Estender até {ate ? mmaaaa(ate) : ''}
      </button>
    </div>
  );
}
