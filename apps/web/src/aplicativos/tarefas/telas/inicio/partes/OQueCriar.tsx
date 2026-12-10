// O "Nova tarefa" do Painel pergunta antes o que a pessoa precisa (Vitor, 10/12/2026: "coloca algo que mistura a tarefa com esse
// pedir documento, pessoal ta confundindo em qual situacao usar qual"): os dois caminhos lado a lado, cada um dizendo quando usar.
import { BotaoFechar, Icone, useJanela, type NomeIcone } from '@nads/ui';
import { useRef } from 'react';

// os textos do Vitor (10/12/2026): "Dever" e "Documento", cada um com uma frase só, sem os exemplos; o Dever em vidro, chamando o clique
const OPCOES: { id: 'tarefa' | 'documentos'; icone: NomeIcone; titulo: string; quando: string }[] = [
  { id: 'tarefa', icone: 'checkCircle', titulo: 'Dever', quando: 'Você ou alguém precisa fazer um dever ou serviço.' },
  { id: 'documentos', icone: 'clipe', titulo: 'Documento', quando: 'Você precisa enviar ou pedir um documento ao seu colega.' },
];

export function OQueCriar({ escolher, fechar }: { escolher: (o: 'tarefa' | 'documentos') => void; fechar: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useJanela(ref, fechar);
  return (
    <div className="modal-overlay">
      <div ref={ref} className="modal ini-o-que" role="dialog" aria-modal="true" aria-label="O que você precisa?">
        {/* sem o título (Vitor, 10/12/2026: "tira esse titulo"): só o X no canto */}
        <header className="ini-o-que-topo so-fechar">
          <BotaoFechar onClick={fechar} />
        </header>
        <div className="ini-o-que-opcoes">
          {OPCOES.map(o => (
            <button key={o.id} type="button" className={'ini-o-que-opcao' + (o.id === 'tarefa' ? ' vidro' : '')} onClick={() => escolher(o.id)} autoFocus={o.id === 'tarefa'}>
              <span className="ini-o-que-icone"><Icone nome={o.icone} /></span>
              <b>{o.titulo}</b>
              <span>{o.quando}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
