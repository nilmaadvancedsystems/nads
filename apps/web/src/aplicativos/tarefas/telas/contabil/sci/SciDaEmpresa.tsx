// A página SCI da empresa aberta (02/12/2026, Vitor: "ler o SCI direto do banco"; SÓ no modo desenvolvedor, para testar com
// uma empresa de verdade antes de liberar). O mês e o Pedir ao robô na barra; o aviso quando o robô do servidor não está
// lendo o banco; os pedidos da empresa com a situação ao vivo; e, do pedido pronto, o balancete (derivado dos lançamentos) e
// o razão por conta lidos do Firebird do SCI. Só as peças do catálogo. O razão NÃO mostra o complemento (BDCOMPL): pode ter
// nome de pessoa física (LGPD).
import { Alerta, BotaoAcao, CampoEscolha, Esqueleto, Icone, SeletorMes, useCarregando, Vazio } from '@nads/ui';
import { tarefas as t } from '@nads/core';
import { useState } from 'react';
import { type ContaDoBalancete, type LancamentoDoRazao, type PedidoDoSci } from '../../../dados/sci';
import { situacaoDoSci, useSciDaEmpresa, type SituacaoDoPedidoSci } from './useSciDaEmpresa';

const SELO: Record<SituacaoDoPedidoSci, { classe: string; rotulo: string }> = {
  fila: { classe: 'badge badge-neutral', rotulo: 'Na fila' },
  trabalhando: { classe: 'badge badge-warn', rotulo: 'Lendo o banco' },
  pronto: { classe: 'badge badge-ok', rotulo: 'Pronto' },
  parcial: { classe: 'badge badge-warn', rotulo: 'Saiu em parte' },
  erro: { classe: 'badge badge-parada', rotulo: 'Não deu' },
  cancelado: { classe: 'badge badge-neutral', rotulo: 'Cancelado' },
};
const hora = (iso: string) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
const real = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function detalhe(p: PedidoDoSci): string {
  const s = situacaoDoSci(p);
  if (s === 'trabalhando') return p.passos.length ? p.passos[p.passos.length - 1].nome : 'Começando…';
  if (s === 'erro' || s === 'parcial') return p.erro;
  return '';
}

/** O andamento do robô (pct + etapa), enquanto lê o banco. */
function AndamentoDoPedido({ p }: { p: PedidoDoSci }) {
  const a = p.andamento;
  const pct = a ? a.pct : 0;
  const etapa = a && a.etapa && a.etapa !== 'começando' ? maiuscula(a.etapa) : 'Começando…';
  return (
    <div className="card gmail-andamento sieg-andamento" role="status" aria-live="polite">
      <div className="fgts-resumo-topo">
        <div className="fgts-resumo-titulo"><h3>Lendo {t.rotuloCompetencia(p.competencia)} no SCI</h3></div>
        <b className="sieg-andamento-pct num">{pct}%</b>
      </div>
      <span className="tarefas-barra fgts-barra andando"><span style={{ width: pct + '%' }} /></span>
      <span className="fgts-robo-linha"><span className="bolinha-sit em-andamento" aria-hidden="true" />{etapa}</span>
    </div>
  );
}

const nomeConta = (c: { classificador: string; descricao: string }) => (c.classificador ? c.classificador + ' · ' : '') + c.descricao;

/** A tabela do balancete, com os totais de débito e crédito do mês (devem bater, por partida dobrada). */
function TabelaBalancete({ contas }: { contas: readonly ContaDoBalancete[] }) {
  const totDeb = contas.reduce((s, c) => s + c.debito, 0);
  const totCred = contas.reduce((s, c) => s + c.credito, 0);
  return (
    <div className="table-wrap fc-tabela">
      <table className="table-compact">
        <thead>
          <tr><th>Conta</th><th className="num">Saldo anterior</th><th className="num">Débito</th><th className="num">Crédito</th><th className="num">Saldo atual</th></tr>
        </thead>
        <tbody>
          {contas.map(c => (
            <tr key={c.reduzida + '-' + c.classificador}>
              <td><b>{c.classificador}</b><div className="fraco">{c.descricao}{c.tipo === 0 ? ' (sintética)' : ''}</div></td>
              <td className="num">{real(c.saldoAnterior)}</td>
              <td className="num">{c.debito ? real(c.debito) : '—'}</td>
              <td className="num">{c.credito ? real(c.credito) : '—'}</td>
              <td className="num">{real(c.saldoAtual)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><td><b>Totais do mês</b></td><td /><td className="num"><b>{real(totDeb)}</b></td><td className="num"><b>{real(totCred)}</b></td><td className="num fraco">{Math.abs(totDeb - totCred) < 0.005 ? 'bate' : 'diferença ' + real(totDeb - totCred)}</td></tr>
        </tfoot>
      </table>
    </div>
  );
}

/** O razão de uma conta: escolhe a conta e mostra os lançamentos com o saldo acumulado (saldo = Σdéb − Σcréd). */
function RazaoPorConta({ contas, lancamentos }: { contas: readonly ContaDoBalancete[]; lancamentos: readonly LancamentoDoRazao[] }) {
  // as contas que têm lançamento no mês (os dois lados), para o seletor
  const comMov = new Map<number, { valor: string; rotulo: string }>();
  for (const l of lancamentos) for (const lado of [l.debito, l.credito]) if (lado) comMov.set(lado.reduzida, { valor: String(lado.reduzida), rotulo: nomeConta(lado) });
  const opcoes = [...comMov.values()].sort((a, b) => a.rotulo.localeCompare(b.rotulo));
  const [sel, setSel] = useState<string>('');
  const reduzida = Number(sel) || 0;
  const conta = contas.find(c => c.reduzida === reduzida);
  const doMes = lancamentos.filter(l => l.debito?.reduzida === reduzida || l.credito?.reduzida === reduzida);
  let saldo = conta?.saldoAnterior ?? 0;
  const linhas = doMes.map(l => {
    const ehDebito = l.debito?.reduzida === reduzida;
    const contrapartida = ehDebito ? l.credito : l.debito;
    saldo += ehDebito ? l.valor : -l.valor;
    return { l, ehDebito, contrapartida, saldo };
  });
  return (
    <>
      <div className="tarefas-barra-topo"><CampoEscolha valor={sel} opcoes={opcoes} onMudar={setSel} vazio="Escolha uma conta" rotulo="Conta do razão" /></div>
      {!reduzida ? (
        <Vazio icone="list" titulo="Escolha uma conta" texto="O razão mostra os lançamentos do mês da conta escolhida, com o saldo acumulado." />
      ) : !doMes.length ? (
        <Vazio icone="list" titulo="Sem lançamentos no mês" texto="Essa conta não teve movimento na competência escolhida." />
      ) : (
        <div className="table-wrap fc-tabela">
          <table className="table-compact">
            <thead>
              <tr><th>Data</th><th>Contrapartida</th><th>Documento</th><th>Lote</th><th className="num">Débito</th><th className="num">Crédito</th><th className="num">Saldo</th></tr>
            </thead>
            <tbody>
              <tr><td colSpan={6} className="fraco">Saldo anterior</td><td className="num">{real(conta?.saldoAnterior ?? 0)}</td></tr>
              {linhas.map(({ l, ehDebito, contrapartida, saldo }) => (
                <tr key={l.chave}>
                  <td>{l.data}</td>
                  <td>{contrapartida ? <span title={nomeConta(contrapartida)}>{contrapartida.classificador || contrapartida.descricao}</span> : <span className="fraco">—</span>}</td>
                  <td>{l.documento || <span className="fraco">—</span>}</td>
                  <td className="fraco">{l.lote}</td>
                  <td className="num">{ehDebito ? real(l.valor) : '—'}</td>
                  <td className="num">{ehDebito ? '—' : real(l.valor)}</td>
                  <td className="num">{real(saldo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function SciDaEmpresa() {
  const vm = useSciDaEmpresa();
  useCarregando(vm.carregando);
  if (!vm.empresa) return <div className="card fc-cartao"><Vazio icone="briefcase" titulo="Empresa não encontrada" /></div>;
  const andando = vm.andandoNoMes;
  const r = vm.resultado;
  const pronto = vm.prontoAtual;
  return (
    <section className="fc">
      <div className="tarefas-barra-topo fc-topo">
        <SeletorMes valor={vm.competencia} onMudar={vm.setCompetencia} rotulo="Competência" />
        <BotaoAcao onClick={() => void vm.pedir()} carregando={vm.fazendo === 'pedir'} textoCarregando="Pedindo…" disabled={!!andando}
          title={andando ? vm.rotuloCompetencia + ' já está na fila do robô' : 'O robô lê o balancete e o razão direto do banco do SCI'}>
          <Icone nome="download" width={16} height={16} />{andando ? 'Já está na fila' : 'Ler balancete e razão do SCI'}
        </BotaoAcao>
      </div>
      <Alerta naLinha titulo="Em testes (modo desenvolvedor)" texto="A leitura do SCI direto do banco está em teste. Confira os números contra um balancete oficial do SCI antes de usar para valer." />
      {vm.robo.carregado && !vm.robo.pronto && (
        <Alerta naLinha titulo="O robô não está lendo o banco do SCI" texto={vm.robo.motivo + ' Os pedidos esperam até o leitor do SCI voltar no NILMA-SERVER.'} />
      )}
      {vm.lista.filter(p => p.status === 'trabalhando').map(p => <AndamentoDoPedido key={p.id} p={p} />)}

      <section className="card fc-cartao">
        <header className="fc-cartao-topo">
          <h3 className="fc-cartao-titulo">Pedidos ao robô do SCI</h3>
          <span className="fc-contagem">{vm.lista.length === 1 ? '1 pedido' : vm.lista.length + ' pedidos'}</span>
        </header>
        {vm.carregando ? <Esqueleto linhas={4} /> : !vm.lista.length ? (
          <Vazio icone="fileText" titulo="Nenhum pedido ainda" texto="Escolha o mês e clique em Ler: o robô lê o balancete e o razão direto do banco do SCI e mostram aqui." />
        ) : (
          <div className="table-wrap fc-tabela">
            <table className="table-compact">
              <thead><tr><th>Mês</th><th>Situação</th><th>Empresa no SCI</th><th>Pedido por</th><th aria-label="Ações" /></tr></thead>
              <tbody>
                {vm.lista.map(p => {
                  const s = situacaoDoSci(p);
                  const d = detalhe(p);
                  return (
                    <tr key={p.id}>
                      <td><b>{t.rotuloCompetencia(p.competencia)}</b></td>
                      <td><span className={SELO[s].classe}>{SELO[s].rotulo}</span>{d && <div className="fraco">{d}</div>}</td>
                      <td>{p.bdcodemp ? <><b>{p.bdcodemp}</b>{p.empresaSci && <div className="fraco">{p.empresaSci}</div>}</> : <span className="fraco">—</span>}</td>
                      <td>{p.criadoPor}<div className="fraco">{hora(p.criadoEm)}</div></td>
                      <td>{(s === 'fila' || s === 'trabalhando') && (
                        <BotaoAcao className="btn btn-ghost btn-sm" onClick={() => void vm.cancelar(p)} carregando={vm.fazendo === 'cancelar:' + p.id} textoCarregando="Cancelando…">Cancelar</BotaoAcao>
                      )}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {pronto && (
        <section className="card fc-cartao">
          <header className="fc-cartao-topo">
            <h3 className="fc-cartao-titulo">Balancete {t.rotuloCompetencia(pronto.competencia)}{pronto.empresaSci ? ' · ' + pronto.empresaSci : ''}</h3>
            {!!r.contas.length && <span className="fc-contagem">{r.contas.length} contas</span>}
          </header>
          {r.carregando ? <Esqueleto linhas={6} /> : r.erro ? (
            <Vazio icone="alert" titulo="Não consegui montar o resultado" texto={r.erro} />
          ) : !r.contas.length ? (
            <Vazio icone="fileText" titulo="Sem contas" texto="O balancete não trouxe nenhuma conta para esse mês." />
          ) : (
            <TabelaBalancete contas={r.contas} />
          )}
        </section>
      )}
      {pronto && !r.carregando && !r.erro && !!r.contas.length && (
        <section className="card fc-cartao">
          <header className="fc-cartao-topo">
            <h3 className="fc-cartao-titulo">Razão {t.rotuloCompetencia(pronto.competencia)}</h3>
            <span className="fc-contagem">{r.lancamentos.length} lançamentos</span>
          </header>
          <RazaoPorConta contas={r.contas} lancamentos={r.lancamentos} />
        </section>
      )}
    </section>
  );
}
