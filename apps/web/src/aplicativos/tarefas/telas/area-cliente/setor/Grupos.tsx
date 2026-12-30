// As empresas em grupos que abrem (a peça "Grupos que abrem" do nads, a do faturamento): cada empresa numa linha, com o resumo;
// clicar abre o que é dela. Com uma empresa só na lista, já vem aberta. Só desenha.
import { Icone } from '@nads/ui';
import { useState, type ReactNode } from 'react';

export function Grupos<G extends { chave: string; codigo: number; nome: string; resumo: string; fim: string }>({ grupos, conteudo }: { grupos: readonly G[]; conteudo: (g: G) => ReactNode }) {
  // os que a pessoa abriu e, com uma empresa só (que já vem aberta), os que ela fechou
  const [abertos, setAbertos] = useState<ReadonlySet<string>>(new Set());
  const [fechados, setFechados] = useState<ReadonlySet<string>>(new Set());
  const sozinho = grupos.length === 1;
  const aberto = (c: string) => (sozinho ? !fechados.has(c) : abertos.has(c));
  const trocar = (s: ReadonlySet<string>, c: string) => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n; };
  const alternar = (c: string) => (sozinho ? setFechados(f => trocar(f, c)) : setAbertos(a => trocar(a, c)));
  return (
    <div className="fat-grupos area-grupos">
      {grupos.map(g => (
        <div key={g.chave} className={'fat-grupo' + (aberto(g.chave) ? ' aberto' : '')}>
          <button type="button" className="fat-grupo-linha" aria-expanded={aberto(g.chave)} onClick={() => alternar(g.chave)}>
            <Icone nome={aberto(g.chave) ? 'chevronDown' : 'chevronRight'} width={14} height={14} />
            <span className="fat-grupo-nome"><b className="num">{g.codigo}</b> · {g.nome}</span>
            <span className="fraco">{g.resumo}</span>
            <span className="fraco">{g.fim}</span>
          </button>
          {aberto(g.chave) && conteudo(g)}
        </div>
      ))}
    </div>
  );
}
