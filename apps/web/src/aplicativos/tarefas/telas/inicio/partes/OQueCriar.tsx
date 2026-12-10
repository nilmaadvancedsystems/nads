// O "Nova tarefa" do Painel pergunta antes o que a pessoa precisa (Vitor, 10/12/2026: "coloca algo que mistura a tarefa com esse
// pedir documento, pessoal ta confundindo em qual situacao usar qual"): os dois caminhos lado a lado, cada um dizendo quando usar.
import { BotaoFechar, Icone, useJanela, type NomeIcone } from '@nads/ui';
import { useRef } from 'react';

// o texto curto (Vitor, 10/12/2026: "deixa o texto resumido"; "nao precisa explicar o que e uma tarefa"; "pedir ou enviar documentos")
const OPCOES: { id: 'tarefa' | 'documentos'; icone: NomeIcone; titulo: string; exemplo: string }[] = [
  { id: 'tarefa', icone: 'checkCircle', titulo: 'Uma tarefa', exemplo: 'Conferir o balancete, lançar as notas, corrigir a folha.' },
  { id: 'documentos', icone: 'clipe', titulo: 'Pedir ou enviar documentos', exemplo: 'O extrato, a nota fiscal, o recibo do cliente.' },
];

export function OQueCriar({ escolher, fechar }: { escolher: (o: 'tarefa' | 'documentos') => void; fechar: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useJanela(ref, fechar);
  return (
    <div className="modal-overlay">
      <div ref={ref} className="modal ini-o-que" role="dialog" aria-modal="true" aria-label="Nova tarefa">
        <header className="ini-o-que-topo">
          <h3>O que você precisa?</h3>
          <BotaoFechar onClick={fechar} />
        </header>
        <div className="ini-o-que-opcoes">
          {OPCOES.map(o => (
            <button key={o.id} type="button" className="ini-o-que-opcao" onClick={() => escolher(o.id)}>
              <span className="ini-o-que-icone"><Icone nome={o.icone} /></span>
              <b>{o.titulo}</b>
              <span className="hint">{o.exemplo}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
