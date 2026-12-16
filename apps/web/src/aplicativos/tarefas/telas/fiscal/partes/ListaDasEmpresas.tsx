// A lista das empresas nas ferramentas do Fiscal (09/12/2026: "coloque todos os layouts do fiscal em listas"): sem empresa
// escolhida, no lugar do "Escolha a empresa", a tabela de todas as que a pessoa pode abrir (código, nome e regime); a busca da
// barra (EmpresaDaBarra com comLista) filtra esta lista em vez de abrir o menu, e clicar na linha abre a empresa.
import { empresas as emp, tarefas as t } from '@nads/core';
import { Icone, Vazio } from '@nads/ui';
import type { EmpresaAchada } from './EmpresaDaBarra';

export function ListaDasEmpresas<E extends EmpresaAchada>({ empresas, busca, escolher, titulo, dica }: {
  empresas: readonly E[]; busca: string; escolher: (e: E) => void;
  /** o que a lista é (ex.: "Empresas do Simples") */ titulo?: string;
  /** a linha de baixo do título (o que abre ao clicar) */ dica?: string;
}) {
  const q = busca.trim();
  const linhas = q ? emp.buscarEmpresas(empresas.map(e => ({ nome: e.nome, regime: e.regime || '', codigo: e.codigo == null ? null : Number(e.codigo) })), q).map(x => empresas.find(e => String(e.codigo) === String(x.codigo) && e.nome === x.nome) as E) : empresas;
  const regime = (e: E) => (e.codigo != null ? t.regimeDaEmpresa(Number(e.codigo)) : '') || e.regime || '—';
  return (
    <section className="card fr-cartao lista-empresas">
      <div className="fr-cartao-topo">
        <b>{titulo || 'Empresas'}</b>
        <span className="hint">{q ? linhas.length + ' de ' + empresas.length : empresas.length} · {dica || 'clique na empresa para abrir'}</span>
      </div>
      {!linhas.length ? <Vazio compacto icone="search" texto={q ? 'Nenhuma empresa com "' + q + '".' : 'Nenhuma empresa para você aqui.'} /> : (
        <div className="fr-rola">
          <table className="cad-lista lista-empresas-tabela">
            <colgroup><col className="le-cod" /><col /><col className="le-regime" /><col className="le-abrir" /></colgroup>
            <thead><tr><th className="num">Nº</th><th>Empresa</th><th>Regime</th><th aria-label="Abrir" /></tr></thead>
            <tbody>
              {linhas.map(e => (
                <tr key={String(e.codigo) + '|' + e.nome} className="linha-abre" tabIndex={0} title={'Abrir ' + e.nome}
                  onClick={() => escolher(e)} onKeyDown={ev => { if (ev.key === 'Enter') escolher(e); }}>
                  <td className="num">{e.codigo ?? '—'}</td>
                  <td><span className="lista-empresas-nome" title={e.nome}>{e.nome}</span></td>
                  <td className="fraco">{regime(e)}</td>
                  <td className="num"><Icone nome="chevronRight" width={14} height={14} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
