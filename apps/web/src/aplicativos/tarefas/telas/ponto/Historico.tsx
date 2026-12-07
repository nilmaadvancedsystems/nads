// O Histórico do ponto: quem mudou o quê (os 200 mais novos).
import { ponto as p } from '@nads/core';
import { Alerta, Esqueleto, Icone, Vazio } from '@nads/ui';
import { useState } from 'react';
import { usePonto } from './usePonto';

const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export function Historico() {
  const h = usePonto().repo.historico();
  const [busca, setBusca] = useState('');
  const lista = h.valor.filter(r => (r.texto + ' ' + r.por).toLowerCase().includes(busca.trim().toLowerCase()));
  if (!h.carregado) return <Esqueleto linhas={6} />;
  return (
    <>
      {h.erro && <Alerta naLinha titulo="Não deu para ler o histórico" texto={h.erro} />}
      <div className="tarefas-barra-topo dp-filtros-linha">
        <label className="busca-curta"><Icone nome="search" /><input type="text" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar" aria-label="Buscar no histórico" /></label>
      </div>
      <section className="card dp-lista">
        {lista.length ? (
          <div className="table-wrap ponto-rola"><table className="dp-tabela ponto-tabela">
            <thead><tr><th>Quando</th><th>O que mudou</th><th>Quem</th></tr></thead>
            <tbody>{lista.map(r => <tr key={r.id}><td className="num fraco" title={p.dataBr(r.em.slice(0, 10))}>{quando(r.em)}</td><td className="ponto-texto">{r.texto}</td><td>{r.por}</td></tr>)}</tbody>
          </table></div>
        ) : <Vazio compacto icone="list" texto={busca ? 'Nada com essa busca.' : 'Nenhuma alteração ainda.'} />}
      </section>
    </>
  );
}
