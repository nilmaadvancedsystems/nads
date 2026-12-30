// O painel do ano do LCDPR (07/12/2026: "algo mais facil de se ver nao gostei do lcdpr no alterdata"): uma linha por mês, o
// que está pronto em verde e o que falta em amarelo. Tocar no mês mostra o que falta nele, o que já foi para o Alterdata e o
// botão de abrir só aquele mês.
import { Icone } from '@nads/ui';
import { Fragment } from 'react';
import { useAnoDoLcdpr, type CelulaDoAno } from './useAnoDoLcdpr';

const Celula = ({ c }: { c: CelulaDoAno }) => <span className={'lcdpr-ano-celula ' + c.tom}>{c.tom !== 'nada' && <Icone nome={c.tom === 'ok' ? 'check' : 'alert'} />}{c.texto}</span>;

export function AnoDoLcdpr({ abrirMes }: { abrirMes: (mes: string) => void }) {
  const vm = useAnoDoLcdpr();
  if (!vm.ano) return null;
  return (
    <section className="card lcdpr-ano" aria-label={'O LCDPR de ' + vm.ano}>
      <div className="card-head">
        <h3>LCDPR de {vm.ano}</h3>
        <span className="tarefas-barra-espaco" />
        <button type="button" className="btn btn-ghost" aria-expanded={!vm.escondido} onClick={vm.alternar}>{vm.escondido ? 'Mostrar' : 'Esconder'}</button>
      </div>
      {!vm.escondido && (vm.carregando ? <p className="hint lcdpr-ano-espera">Carregando o ano…</p> : vm.erro ? <p className="hint lcdpr-ano-espera" role="alert">{vm.erro}</p> : (
        <table className="cad-lista lcdpr-ano-tabela">
          <thead><tr><th>Mês</th><th>No Alterdata</th><th>Notas</th><th>Folha e guias</th></tr></thead>
          <tbody>
            {vm.linhas.map(l => (
              <Fragment key={l.mes}>
                <tr className="linha-abre" tabIndex={0} aria-expanded={l.aberta} onClick={() => vm.tocar(l.mes)} onKeyDown={e => { if (e.key === 'Enter') vm.tocar(l.mes); }}>
                  <td className="lcdpr-ano-mes">{l.nome}</td>
                  <td><Celula c={l.alterdata} /></td>
                  <td><Celula c={l.notas} /></td>
                  <td><Celula c={l.folha} /></td>
                </tr>
                {l.detalhe && (
                  <tr><td colSpan={4} className="lcdpr-ano-detalhe">
                    {l.detalhe.titulo && <b>{l.detalhe.titulo}</b>}
                    {l.detalhe.itens.length > 0 && (
                      <ul>{l.detalhe.itens.map((i, k) => <li key={k}><span>{i.quem}<span className="fraco"> · nota {i.documento}</span></span><span className="num">{i.valor}</span></li>)}</ul>
                    )}
                    {l.detalhe.lancados.length > 0 && (
                      <details>
                        <summary>Ver os {l.detalhe.lancados.length} lançados no Alterdata</summary>
                        <ul>{l.detalhe.lancados.map((i, k) => <li key={k} title={i.conta}><span><span className="fraco num">{i.data} </span>{i.texto}</span><span className="num">{i.valor}</span></li>)}</ul>
                      </details>
                    )}
                    <button type="button" className="btn btn-outline" onClick={() => abrirMes(l.mes)}>Abrir só {l.nome}</button>
                  </td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      ))}
    </section>
  );
}
