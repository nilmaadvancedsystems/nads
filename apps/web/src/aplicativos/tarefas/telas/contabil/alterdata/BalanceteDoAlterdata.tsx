// O Balancete e o Razão do Alterdata lidos do backup, no módulo Alterdata (02/12/2026; SÓ no modo
// desenvolvedor). O balancete com a hierarquia (sintéticas em negrito, recuadas pelo nível) e as quatro colunas; clicar numa
// analítica abre o razão dela, com o saldo acumulado. Só as peças do catálogo, no desenho da página do SCI.
import { Alerta, BotaoAcao, CampoArquivos, CampoEscolha, Icone, Segmentado, useCarregando, Vazio } from '@nads/ui';
import { tarefas as t } from '@nads/core';
import { useEffect, useRef } from 'react';
import { chaveDaConta, reduzidaNaTela, saldoNaTela, type ContaDoBalancete, type LadoDoLancamento } from '../../../dados/alterdataBalancete';
import { useBalanceteDoAlterdata } from './useBalanceteDoAlterdata';

type Vm = ReturnType<typeof useBalanceteDoAlterdata>;

const real = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ouTraco = (n: number) => (n ? real(n) : '—');
const dia = (iso: string) => iso.split('-').reverse().join('/');
/** quando o robô tirou estes números: " · lido em 03/12 às 03:10" (sem a data, nada) */
const quando = (iso: string) => {
  const em = new Date(iso);
  if (!iso || Number.isNaN(em.getTime())) return '';
  return ' · lido em ' + em.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' às ' + em.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
};
const nomeConta = (c: LadoDoLancamento) => (c.classificador ? c.classificador + ' · ' : '') + c.descricao;
const umMes = (competencia: string) => (competencia.length === 4 ? 'ano de ' + competencia : t.rotuloCompetencia(competencia));
const periodo = (d: { competencia: string; desde?: string }) => (d.desde ? umMes(d.desde) + ' a ' : '') + umMes(d.competencia);

function TabelaBalancete({ vm }: { vm: Vm }) {
  const { totais } = vm;
  const linha = (c: ContaDoBalancete) => {
    const analitica = c.tipo === 1;
    const marcada = !!vm.conta && chaveDaConta(vm.conta) === chaveDaConta(c);
    const abrir = analitica ? () => vm.escolher(chaveDaConta(c)) : undefined;
    return (
      <tr key={chaveDaConta(c)} className={marcada ? 'fc-marcada' : undefined} onClick={abrir} tabIndex={analitica ? 0 : undefined}
        onKeyDown={abrir ? ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrir(); } } : undefined}
        title={analitica ? 'Ver o razão' : undefined}>
        <td>
          <div style={{ paddingLeft: Math.max(0, c.nivel - 1) * 14 }}>
            {analitica ? <span>{c.descricao}</span> : <b>{c.descricao}</b>}
            <div className="fraco">{c.classificador} · {reduzidaNaTela(c.reduzida)}</div>
          </div>
        </td>
        <td className="num">{ouTraco(saldoNaTela(c, c.saldoAnterior))}</td>
        <td className="num">{ouTraco(c.debito)}</td>
        <td className="num">{ouTraco(c.credito)}</td>
        <td className="num">{analitica ? ouTraco(saldoNaTela(c, c.saldoAtual)) : <b>{ouTraco(saldoNaTela(c, c.saldoAtual))}</b>}</td>
        <td className="fc-acao">{analitica && <Icone nome="chevronRight" width={16} height={16} className="fc-seta" />}</td>
      </tr>
    );
  };
  return (
    <div className="table-wrap fc-tabela fc-clicavel">
      <table className="table-compact">
        <thead>
          <tr><th>Conta</th><th className="num">Saldo anterior</th><th className="num">Débito</th><th className="num">Crédito</th><th className="num">Saldo atual</th><th aria-label="Razão" /></tr>
        </thead>
        <tbody>{vm.contas.map(linha)}</tbody>
        <tfoot>
          <tr>
            <td>Totais do período</td><td />
            <td className="num">{real(totais.debito)}</td>
            <td className="num">{real(totais.credito)}</td>
            <td className="num">{totais.diferenca ? 'diferença ' + real(totais.diferenca) : 'bate'}</td><td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function RazaoPorConta({ vm }: { vm: Vm }) {
  const { conta, razao } = vm;
  const topo = useRef<HTMLElement>(null);
  // escolhida no balancete, que é comprido: a tela vai até o razão
  useEffect(() => { if (conta) topo.current?.scrollIntoView({ block: 'nearest' }); }, [conta?.reduzida]); // eslint-disable-line react-hooks/exhaustive-deps
  const opcoes = vm.opcoesDoRazao.map(c => ({ valor: chaveDaConta(c), rotulo: nomeConta(c) + ' (' + reduzidaNaTela(c.reduzida) + ')' }));
  return (
    <section className="card fc-cartao" ref={topo}>
      <header className="fc-cartao-topo">
        <h3 className="fc-cartao-titulo">Razão</h3>
        {conta && <span className="fc-contagem">{razao.length === 1 ? '1 lançamento' : razao.length + ' lançamentos'}</span>}
        <div className="fc-acoes">
          <CampoEscolha valor={conta ? chaveDaConta(conta) : ''} opcoes={opcoes} onMudar={vm.escolher} vazio="Escolha uma conta" rotulo="Conta do razão" />
          {!!razao.length && <BotaoAcao className="btn btn-outline btn-sm" onClick={vm.baixarRazaoDaConta}><Icone nome="download" width={14} height={14} />Baixar esta conta</BotaoAcao>}
        </div>
      </header>
      {!conta ? (
        <Vazio icone="list" titulo="Escolha uma conta" texto="Clique numa conta analítica do balancete, ou escolha aqui: saem os lançamentos dela com o saldo acumulado." />
      ) : !razao.length ? (
        <Vazio icone="list" titulo="Sem lançamentos no período" texto={conta.descricao + ' não teve movimento.'} />
      ) : (
        <div className="table-wrap fc-tabela">
          <table className="table-compact">
            <thead>
              <tr><th>Data</th><th>Contrapartida</th><th>Documento</th><th>Lote</th><th className="num">Débito</th><th className="num">Crédito</th><th className="num">Saldo</th></tr>
            </thead>
            <tbody>
              <tr><td colSpan={6} className="fraco">Saldo anterior</td><td className="num">{real(saldoNaTela(conta, conta.saldoAnterior))}</td></tr>
              {razao.map(({ l, ehDebito, contrapartida, saldo }) => (
                <tr key={l.chave}>
                  <td>{dia(l.data)}</td>
                  <td>{contrapartida ? <>{contrapartida.descricao}<div className="fraco">{contrapartida.classificador}</div></> : <span className="fraco">várias contas</span>}</td>
                  <td>{l.documento || <span className="fraco">—</span>}</td>
                  <td className="fraco">{l.lote}</td>
                  <td className="num">{ehDebito ? real(-l.valor) : '—'}</td>
                  <td className="num">{ehDebito ? '—' : real(l.valor)}</td>
                  <td className="num">{real(saldoNaTela(conta, saldo))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function BalanceteDoAlterdata(props: Parameters<typeof useBalanceteDoAlterdata>[0]) {
  const vm = useBalanceteDoAlterdata(props);
  const d = vm.dados;
  useCarregando(vm.carregando);
  const abrir = <CampoArquivos id="alterdata-balancete" aceitar=".json,application/json" compacto={!!d} rotulo="Abrir os dados do backup (.json)" onEscolher={fs => void vm.abrir(fs[0])} />;
  return (
    <>
      <Alerta naLinha titulo="Em testes (modo desenvolvedor)" texto="Balancete e razão lidos do backup do Alterdata, sem abrir o programa. Confira contra o balancete oficial antes de usar para valer. Um arquivo aberto aqui fica só neste navegador." />
      {d?.alertaDados && <Alerta naLinha titulo="Atenção com estes números" texto={d.alertaDados} />}
      <Segmentado valor={vm.periodo} onMudar={vm.setPeriodo} opcoes={[{ valor: 'mes', rotulo: 'Mês' }, { valor: 'trimestre', rotulo: 'Trimestre até o mês' }, { valor: 'ano', rotulo: 'Ano até o mês' }]} />
      <section className="card fc-cartao">
        <header className="fc-cartao-topo">
          <h3 className="fc-cartao-titulo">Balancete{d ? ' · ' + periodo(d) : ''}</h3>
          {d && <span className="fc-contagem">{vm.contas.length === 1 ? '1 conta' : vm.contas.length + ' contas'} · {d.origem}{quando(d.geradoEm)}</span>}
          {d && (
            <div className="fc-acoes">
              <Segmentado valor={vm.todas ? 'todas' : 'saldo'} onMudar={v => vm.setTodas(v === 'todas')} opcoes={[{ valor: 'saldo', rotulo: 'Com saldo ou movimento' }, { valor: 'todas', rotulo: 'Todas' }]} />
              <label className="busca-curta fc-busca">
                <Icone nome="search" width={16} height={16} />
                <input type="text" placeholder="Classificação, código ou nome" aria-label="Buscar a conta" value={vm.busca} onChange={ev => vm.setBusca(ev.target.value)} />
              </label>
              <BotaoAcao className="btn btn-outline btn-sm" onClick={vm.baixarBalancete} title="O balancete do mês em .xlsx, no formato do arquivo do programa"><Icone nome="download" width={14} height={14} />Baixar balancete</BotaoAcao>
              <BotaoAcao className="btn btn-outline btn-sm" onClick={vm.baixarRazao} title="O razão de todas as contas em .csv"><Icone nome="download" width={14} height={14} />Baixar razão</BotaoAcao>
              {abrir}
            </div>
          )}
        </header>
        {!d && vm.carregando ? (
          <Vazio icone="fileText" titulo="Buscando o balancete" texto={t.rotuloCompetencia(vm.competencia)} />
        ) : !d && vm.erro ? (
          <Vazio icone="fileText" titulo="Não consegui ler o balancete" texto={vm.erro}>{abrir}</Vazio>
        ) : !d ? (
          <Vazio icone="fileText" titulo={'Sem dados do backup para ' + vm.faltam.map(m => t.rotuloCompetencia(m)).join(', ')} texto={vm.meses.length > 1 ? 'O período só sai com todos os meses. Escolha um período menor ou outro mês.' : 'O robô ainda não trouxe esta empresa neste mês. Para testar, dá para abrir um arquivo do backup.'}>{abrir}</Vazio>
        ) : !vm.contas.length ? (
          <Vazio icone="fileSearch" titulo="Nenhuma conta" texto={vm.busca ? 'Nada com essa busca.' : 'O balancete não trouxe conta com saldo ou movimento.'} />
        ) : (
          <TabelaBalancete vm={vm} />
        )}
      </section>
      {d && <RazaoPorConta vm={vm} />}
    </>
  );
}
