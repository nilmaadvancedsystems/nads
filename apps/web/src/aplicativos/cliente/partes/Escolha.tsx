// As peças comuns das abas do Faturamento e impostos (o estilo fica em telas/faturamento.css): a escolha de um entre poucos, o
// número grande com o da comparação ao lado e a coluna estreita de números.
import type { ReactNode } from 'react';
import { Valor } from './Quadro';

/** A escolha de um entre poucos (a empresa, a conta do banco, o filtro, o ano) em pílulas: só a escolhida tem fundo. */
export function Escolha<T extends string | number>({ rotulo, itens, valor, onEscolher }: { rotulo: string; itens: readonly { id: T; nome: string }[]; valor: T; onEscolher: (id: T) => void }) {
  return (
    <span className="cli-fat-escolha" role="radiogroup" aria-label={rotulo}>
      {itens.map(x => <button key={x.id} type="button" role="radio" aria-checked={x.id === valor} className="cli-q-pilula pequena" onClick={() => onEscolher(x.id)}>{x.nome}</button>)}
    </span>
  );
}

interface Periodo { valor: number | string; rotulo: string; /** o traço da cor dele no gráfico: faz a legenda */ traco?: 'agora' | 'antes' | 'entrou' }

/** O número do período, grande, e o da comparação logo ao lado, menor e apagado. O nome embaixo de cada um é a legenda do gráfico. */
export function Comparacao({ agora, antes }: { agora: Periodo; antes?: Periodo | null }) {
  const nome = (x: Periodo) => <span className="cli-fat-rotulo">{x.traco && <i className={'cli-fat-traco ' + x.traco} aria-hidden="true" />}{x.rotulo}</span>;
  return (
    <div className="cli-fat-numeros">
      <div><Valor v={agora.valor} grande />{nome(agora)}</div>
      {antes && <div className="antes"><Valor v={antes.valor} />{nome(antes)}</div>}
    </div>
  );
}

/** A coluna estreita: poucos números empilhados, com o fio entre eles. */
export function Numeros({ titulo, antes, itens }: { titulo?: string; antes?: ReactNode; itens: readonly { id: string; rotulo: ReactNode; valor: ReactNode; sub?: ReactNode; tom?: 'ruim' }[] }) {
  return (
    <div className="cli-fat-lado">
      {titulo && <h3>{titulo}</h3>}
      {antes}
      <dl>{itens.map(x => <div key={x.id}><dt>{x.rotulo}</dt><dd className={x.tom && 'cli-fat-tom t-' + x.tom}>{x.valor}</dd>{x.sub && <dd className="sub">{x.sub}</dd>}</div>)}</dl>
    </div>
  );
}
