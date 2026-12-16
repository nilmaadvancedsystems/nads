// O "Replicar do ano anterior" na etapa (09/12/2026; o ViewModel é useReplicarDoAnoAnterior): a conta, o botão que manda o robô do
// PC puxar os dois razões, a prévia da planilha (os lançamentos que faltam, com o valor da guia ou sem valor para preencher), o
// Importar no Alterdata com a confirmação e, depois, se a conta bateu. Só para o dono do robô de PC.
import { Alerta, Icone } from '@nads/ui';
import { useId } from 'react';
import { FaixaQueAbre } from '../../../../../comum/FaixaQueAbre';
import type { ReplicarDoAnoAnterior as Vm } from '../useReplicarDoAnoAnterior';
import { DarF7NosZerados } from './DarF7NosZerados';

function Situacao({ rotulo, s }: { rotulo: string; s: { tom: 'ok' | 'andando' | 'erro'; texto: string } | null }) {
  if (!s) return null;
  return (
    <span className={'badge ' + (s.tom === 'ok' ? 'badge-success' : s.tom === 'erro' ? 'badge-danger' : 'badge-neutral')} title={s.texto}>
      {s.tom === 'andando' && <Icone nome="robo" />}{rotulo}: {s.texto}
    </span>
  );
}

export function ReplicarDoAnoAnterior({ vm }: { vm: Vm }) {
  const lista = useId();
  if (!vm.disponivel || !vm.ano) return null;
  const r = vm.replicacao;
  const imp = vm.importacao;
  return (
    <FaixaQueAbre titulo={'Replicar do ano anterior (' + vm.anoAnterior + ' → ' + vm.ano + ')'} qtd={r ? r.faltam.length : null} aviso={!!r && r.faltam.length > 0}>
      <div className="replicar" style={{ display: 'grid', gap: 8 }}>
        <p className="hint">
          O robô do PC{vm.rotulo ? ' (' + vm.rotulo + ')' : ''} puxa o razão da conta em {vm.anoAnterior} e em {vm.ano} (até {vm.ateMes}); o nads acha os lançamentos que
          se repetem (a contrapartida, o lado, o dia e o histórico) e mostra os que faltam em {vm.ano}. O valor vem da guia do Controle de tributos do Fiscal; sem guia,
          a linha fica sem valor para você preencher. O que já está lançado não repete.
        </p>
        <div className="btn-row" style={{ alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-start', marginTop: 0 }}>
          <label className="replicar-conta" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span>Conta</span>
            <input type="text" inputMode="numeric" list={lista} value={vm.conta} placeholder="Código" disabled={vm.ocupado}
              onChange={e => { vm.setConta(e.target.value); vm.limpar(); }} aria-label="O código da conta" style={{ width: '8em' }} />
            <datalist id={lista}>{vm.contas.map(c => <option key={c.codigo} value={c.codigo}>{c.nome}</option>)}</datalist>
          </label>
          {vm.nomeDaConta && <b>{vm.nomeDaConta}</b>}
          <button type="button" className="btn btn-primary" disabled={vm.ocupado || !vm.conta} onClick={vm.puxar}
            title={'O robô do PC puxa o razão da ' + (vm.conta || 'conta') + ' em ' + vm.anoAnterior + ' e em ' + vm.ano}>
            <Icone nome="robo" />{r ? 'Puxar de novo' : 'Puxar os razões'}
          </button>
        </div>
        {vm.atalhos.length > 0 && (
          <div className="btn-row" style={{ flexWrap: 'wrap', marginTop: 0, justifyContent: 'flex-start' }}>
            {vm.atalhos.map(c => (
              <button key={c.codigo} type="button" className={'btn btn-sm' + (c.codigo === vm.conta ? ' btn-outline' : ' btn-ghost')} disabled={vm.ocupado}
                onClick={() => { vm.setConta(c.codigo); vm.limpar(); }}>{c.codigo} · {c.nome}</button>
            ))}
          </div>
        )}
        <div className="btn-row" style={{ marginTop: 0, flexWrap: 'wrap', justifyContent: 'flex-start' }}>
          <Situacao rotulo={vm.anoAnterior} s={vm.anterior} />
          <Situacao rotulo={vm.ano} s={vm.atual} />
        </div>
        {vm.erro && <Alerta naLinha titulo="Replicar do ano anterior" texto={vm.erro} />}

        {r && (
          <>
            <p className="hint" style={{ margin: 0 }}>
              {r.padroes.length} lançamento{r.padroes.length === 1 ? '' : 's'} que se repete{r.padroes.length === 1 ? '' : 'm'} em {vm.anoAnterior}
              {' · '}{r.jaLancados} já lançado{r.jaLancados === 1 ? '' : 's'} em {vm.ano}
              {r.avulsos > 0 && <> · {r.avulsos} avulso{r.avulsos === 1 ? '' : 's'} de {vm.anoAnterior} (uma vez só) fica{r.avulsos === 1 ? '' : 'm'} de fora</>}
              {vm.saldoAtual && <> · saldo de {vm.ano}: {vm.saldoAtual}</>}
              {!vm.temGuia && <> · esta conta não tem guia no Controle de tributos: preencha os valores</>}
            </p>
            {r.faltam.length === 0 ? (
              <Alerta naLinha tom="ok" titulo={'Nada falta em ' + vm.ano} texto={'Os lançamentos que se repetem em ' + vm.anoAnterior + ' já estão no razão de ' + vm.ano + '.'} />
            ) : (
              <div className="imp-mov">
                <table className="table-compact">
                  <thead>
                    <tr><th /><th>Data</th><th>Débito</th><th>Crédito</th><th style={{ minWidth: '18em' }}>Histórico</th><th className="num">Valor</th><th>Documento</th><th>Veio de {vm.anoAnterior}</th></tr>
                  </thead>
                  <tbody>
                    {vm.linhas.map(l => (
                      <tr key={l.chave} style={l.marcada ? undefined : { opacity: 0.5 }}>
                        <td><input type="checkbox" checked={l.marcada} disabled={vm.ocupado} onChange={e => vm.marcar(l.chave, e.target.checked)}
                          title={l.banco ? 'Pagamento pelo banco ou Caixa: costuma entrar pelo extrato. Marque só se não entrou.' : 'Entra na planilha'} /></td>
                        <td style={{ whiteSpace: 'nowrap' }}>{l.data}</td>
                        <td title={l.lado === 'D' ? '' : l.nomeContrapartida}>{l.debito}</td>
                        <td title={l.lado === 'C' ? '' : l.nomeContrapartida}>{l.credito}</td>
                        <td className="wrap">{l.historico}{l.banco && <> <span className="badge badge-neutral">banco</span></>}</td>
                        <td className="num" style={{ whiteSpace: 'nowrap' }}>
                          <input type="text" inputMode="decimal" value={l.digitado} placeholder="sem valor" disabled={vm.ocupado} style={{ width: '8em', textAlign: 'right' }}
                            onChange={e => vm.digitar(l.chave, e.target.value)} aria-label={'O valor de ' + l.data} />
                          {l.origem === 'documento' && <span className="badge badge-success" title={'A guia de ' + l.competencia.slice(5) + '/' + l.competencia.slice(0, 4) + ' no Controle de tributos'}>guia</span>}
                        </td>
                        <td>
                          <input type="text" value={l.documento} placeholder="—" disabled={vm.ocupado} style={{ width: '8em' }}
                            onChange={e => vm.documentar(l.chave, e.target.value)} aria-label={'O documento de ' + l.data} title="O número do DAE ou da guia (vai na coluna Documento)" />
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }} title={'O lançamento de ' + l.anterior.data.split('-').reverse().join('/') + ': ' + l.anterior.historico}>
                          <span>{l.anterior.data.split('-').reverse().join('/')} · </span>
                          <button type="button" className="btn btn-ghost btn-sm" disabled={vm.ocupado} title="Usar o mesmo valor" onClick={() => vm.digitar(l.chave, l.anterior.valor.toFixed(2).replace('.', ','))}>
                            {l.anterior.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {r.faltam.length > 0 && (
              <div className="btn-row" style={{ marginTop: 0, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-start' }}>
                <button type="button" className="btn btn-primary" disabled={vm.ocupado || !vm.podeImportar} onClick={vm.importar}
                  title={vm.semValor ? 'Preencha o valor ou desmarque as linhas sem valor' : undefined}><Icone nome="robo" />Importar no Alterdata ({vm.escolhidas})</button>
                <button type="button" className="btn btn-outline" disabled={!vm.escolhidas} onClick={vm.baixar}><Icone nome="download" />Baixar a planilha</button>
                <span className="hint">{vm.escolhidas} lançamento{vm.escolhidas === 1 ? '' : 's'} · {vm.totalEscolhido}{vm.semValor > 0 && <> · <b>{vm.semValor} marcada{vm.semValor === 1 ? '' : 's'} sem valor: preencha ou desmarque para importar</b></>}</span>
              </div>
            )}
          </>
        )}

        {imp && (
          imp.status === 'erro' ? <Alerta naLinha titulo="O robô não importou" texto={imp.erro} />
            : imp.status === 'cancelado' ? <Alerta naLinha titulo="A importação foi cancelada" />
              : imp.status !== 'pronto' ? <p className="hint"><Icone nome="robo" /> Importando {imp.mandados} lançamento{imp.mandados === 1 ? '' : 's'} no lote MOVIMENTO {vm.ano}{imp.etapa ? ': ' + imp.etapa : ''}{imp.pct ? ' (' + imp.pct + '%)' : ''}</p>
                : imp.erroDaConferencia ? <Alerta naLinha titulo="Importado, mas o robô não puxou o razão para conferir" texto={imp.erroDaConferencia} />
                  : !imp.faltaram ? <p className="hint"><Icone nome="robo" /> Importado. Conferindo: o robô puxa o razão de {vm.ano} de novo{imp.conferindo ? ' (' + imp.conferindo + ')' : ''}.</p>
                    : imp.faltaram.length === 0
                      ? <Alerta naLinha tom="ok" titulo="Bateu" texto={'Os ' + imp.mandados + ' lançamentos importados estão no razão de ' + vm.ano + (vm.saldoAtual ? '. Saldo: ' + vm.saldoAtual : '') + '.'} />
                      : <Alerta naLinha titulo={'Não bateu: ' + imp.faltaram.length + ' de ' + imp.mandados + ' não aparece' + (imp.faltaram.length === 1 ? '' : 'm') + ' no razão'}
                        texto={imp.faltaram.map(l => l.data + ' · D ' + l.debito + ' / C ' + l.credito + ' · ' + (l.valor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })).join('; ')} />
        )}

        {/* no fim, com a conta pronta: o F7 nos grupos que zeram (09/12/2026, Vitor) */}
        {!vm.ocupado && <DarF7NosZerados codigo={vm.codigo} empresa={vm.empresa} conta={vm.conta} razao={vm.razaoAtual} />}
      </div>
    </FaixaQueAbre>
  );
}
