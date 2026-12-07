// Os Erros do balancete (Vitor, 07/12/2026: "eu quero que esteja la os errados para o supervisor ver e corrigir"): as empresas
// com erro no mês; cada uma abre e mostra o que está errado e o que conferir no Alterdata. Só as peças do catálogo.
import { tarefas as t } from '@nads/core';
import { Alerta, CampoEscolha, SeletorMes, useCarregando, Vazio } from '@nads/ui';
import { FaixaQueAbre } from '../../../../../comum/FaixaQueAbre';
import type { ErroDoBalancete } from '../../../dados/errosDoBalancete';
import { useErrosDoBalancete } from './useErrosDoBalancete';

const valor = (v: number) => Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (v < 0 ? ' D' : ' C');
const dia = (d: string) => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
const inteiro = { whiteSpace: 'nowrap', verticalAlign: 'top' } as const;
const quebra = { whiteSpace: 'normal', verticalAlign: 'top' } as const;
const erros = (n: number) => (n === 1 ? '1 erro' : n + ' erros');

function TabelaDosErros({ lista }: { lista: readonly ErroDoBalancete[] }) {
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>O que está errado</th><th>Conta</th><th>Lançamento</th><th className="num">Valor</th></tr></thead>
        <tbody>
          {lista.map((e, i) => (
            <tr key={i}>
              <td style={{ ...quebra, width: '55%' }}><b>{e.titulo}</b>{e.explica && <div>{e.explica}</div>}</td>
              <td style={quebra}>{e.conta == null ? <span className="fraco">O mês todo</span> : <>{e.conta > 0 && <b>{e.conta} </b>}{e.nome}</>}</td>
              <td style={inteiro}>{e.data ? <>{dia(e.data)}{e.lote && <div className="fraco">Lote {e.lote}</div>}</> : <span className="fraco">—</span>}</td>
              <td className="num" style={inteiro}>{valor(e.saldo)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ErrosDoBalancete() {
  const vm = useErrosDoBalancete();
  useCarregando(vm.carregando);
  const mes = t.rotuloCompetencia(vm.competencia);
  return (
    <section className="fc">
      <div className="tarefas-barra-topo fc-topo">
        <SeletorMes valor={vm.competencia} onMudar={vm.setCompetencia} rotulo="Competência" />
        <div style={{ width: 240, flex: 'none' }}><CampoEscolha rotulo="Responsável do Contábil" valor={vm.responsavel} onMudar={vm.setResponsavel} opcoes={vm.opcoes} /></div>
      </div>
      {vm.naoConferidas > 0 && (
        <Alerta naLinha titulo={vm.naoConferidas === 1 ? '1 empresa ainda não conferida neste mês' : vm.naoConferidas + ' empresas ainda não conferidas neste mês'}
          texto={(vm.naoConferidas === 1 ? 'Ela pode ter erro e não aparece na lista.' : 'Elas podem ter erro e não aparecem na lista.') + ' O robô confere de madrugada.'} />
      )}
      <section className="card fc-cartao">
        <header className="fc-cartao-topo">
          <h3 className="fc-cartao-titulo">Empresas com erro · {mes}</h3>
          {!vm.carregando && !vm.erro && <span className="fc-contagem">{vm.comErro} de {vm.noMes}</span>}
        </header>
        {vm.carregando ? (
          <Vazio icone="fileSearch" titulo="Buscando os erros" texto={mes} />
        ) : vm.erro ? (
          <Vazio icone="alert" titulo="Não consegui ler os erros" texto={vm.erro} onTentarDeNovo={vm.tentarDeNovo} />
        ) : !vm.noMes ? (
          <Vazio icone="fileSearch" titulo={'Nenhum balancete de ' + mes} texto="O robô ainda não trouxe este mês do backup do Alterdata." />
        ) : !vm.lista.length ? (
          <Vazio icone="fileSearch" titulo="Nenhuma empresa com erro" texto={vm.naoConferidas ? 'Entre as que o robô já conferiu.' : 'O robô conferiu todas.'} />
        ) : (
          <div className="fc-faixas">
            {vm.lista.map(c => (
              <FaixaQueAbre key={vm.competencia + c.codigo} titulo={c.codigo + ' · ' + c.empresa} qtd={null}
                acoes={<>{c.naoFecha && <span className="badge badge-bad">Não fecha</span>}<span className="badge badge-warn">{erros(c.total)}</span><span className="fraco">{c.responsavel || 'Sem responsável'}</span></>}>
                <TabelaDosErros lista={c.erros || []} />
                {c.total > (c.erros?.length || 0) && <p className="hint">Mostrando {c.erros?.length || 0} de {c.total}. Corrija estes e os outros aparecem no dia seguinte.</p>}
              </FaixaQueAbre>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
