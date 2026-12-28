// A escolha de um entre poucos, comum às abas do Faturamento e impostos (o estilo fica em telas/faturamento.css).
/** A escolha de um entre poucos (a empresa, a conta do banco, o filtro, o ano) em pílulas: só a escolhida tem fundo. */
export function Escolha<T extends string | number>({ rotulo, itens, valor, onEscolher }: { rotulo: string; itens: readonly { id: T; nome: string }[]; valor: T; onEscolher: (id: T) => void }) {
  return (
    <span className="cli-fat-escolha" role="radiogroup" aria-label={rotulo}>
      {itens.map(x => <button key={x.id} type="button" role="radio" aria-checked={x.id === valor} className="cli-q-pilula pequena" onClick={() => onEscolher(x.id)}>{x.nome}</button>)}
    </span>
  );
}
