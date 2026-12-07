// A Folha de ponto: a equipe num dia, os dias a conferir e os totais do mês; e a folha de cada pessoa. No estilo do Crest UI.
import { ponto as p } from '@nads/core';
import { Alerta, BotaoIcone, CampoDataComCalendario, Esqueleto, Icone, MenuSuspenso, SeletorMes, Stat, Vazio } from '@nads/ui';
import { useState } from 'react';
import { imprimirHtml } from '../dp/imprimirHtml';
import { MenuDeFiltro } from '../dp/MenuDeFiltro';
import { JanelaDoDia } from './JanelaDoDia';
import { Calculadora, DuasDatas, Horas, Pessoa, Saldo } from './partes';
import { aConferir, previstoDe, useFolha, type LinhaDoPonto, type VmDaFolha } from './useFolha';
import { isoDe } from './usePonto';

const DESCANSO: Partial<Record<p.SituacaoDoDia, string>> = { sabado: 'Sábado', domingo: 'Domingo', fora: 'Fora do contrato', aberto: 'Ainda sem o relógio' };

export function Folha() {
  const vm = useFolha();
  const { periodo } = vm;
  const alvo = vm.folha ? [vm.folha] : vm.folhas;
  const ids = alvo.map(f => f.funcionario.id);
  return (
    <>
      <div className="tarefas-barra-topo dp-filtros-linha">
        {vm.folha && <button type="button" className="btn btn-outline" onClick={() => vm.abrirPessoa('')}><Icone nome="chevronLeft" width={16} height={16} />Equipe</button>}
        <SeletorMes valor={vm.livre ? '' : vm.mes} semValor={p.dataBr(periodo.inicio) + ' a ' + p.dataBr(periodo.fim)} onMudar={vm.mudarMes} rotulo="Mês" />
        <MenuSuspenso rotulo="Outro período" titulo="Outro período" className={'btn btn-outline' + (vm.livre ? ' ativo' : '')} largura={460}
          conteudo={fechar => <div className="ponto-menu"><DuasDatas inicio={periodo.inicio} fim={periodo.fim} botao="Ver" onPronto={(a, b) => { vm.mudarPeriodo(a, b); fechar(); }} /><span className="fraco">Até 93 dias.</span></div>} />
        {!vm.folha && <MenuDeFiltro rotulo="Setor" valor={vm.setor} mudar={vm.setSetor} opcoes={vm.cadastro.setores.map(s => ({ valor: s.id, rotulo: s.nome }))} />}
        <span className="tarefas-barra-espaco" />
        <Calculadora />
        <MenuSuspenso rotulo="Imprimir" icone="printer" titulo="Imprimir" direita itens={[
          { rotulo: 'Folha em preto e branco', desabilitado: !ids.length, onClick: () => imprimirHtml(p.htmlDasFolhas(vm.cadastro, alvo, false)) },
          { rotulo: 'Folha colorida', desabilitado: !ids.length, onClick: () => imprimirHtml(p.htmlDasFolhas(vm.cadastro, alvo, true)) },
          { rotulo: 'Marcações originais', desabilitado: !ids.length, onClick: () => imprimirHtml(p.htmlDasOriginais(vm.cadastro, ids, periodo, vm.doMes)) },
        ]} />
      </div>
      {vm.erroDoMes && <Alerta naLinha titulo="Não deu para ler o mês" texto={vm.erroDoMes} />}
      {!vm.carregado ? <Esqueleto linhas={6} numeros={4} /> : vm.folha ? <DaPessoa vm={vm} folha={vm.folha} /> : <DaEquipe vm={vm} />}
      {vm.daJanela && vm.dia && <JanelaDoDia key={vm.daJanela.funcionario.id + vm.dia.data + JSON.stringify([vm.dia.marcas, vm.dia.ajuste])} vm={vm} dia={vm.dia} folha={vm.daJanela} />}
    </>
  );
}

function EscolhaDoDia({ vm }: { vm: VmDaFolha }) {
  const [texto, setTexto] = useState(p.dataBr(vm.diaVisto));
  return (
    <div className="ponto-datas ponto-dia">
      <BotaoIcone icone="chevronLeft" titulo="Dia anterior" onClick={() => vm.mudarDia(p.somarDias(vm.diaVisto, -1))} />
      <CampoDataComCalendario rotulo="Dia" valor={texto} onMudar={v => { setTexto(v); const d = isoDe(v); if (d && d !== vm.diaVisto) vm.mudarDia(d); }} />
      <BotaoIcone icone="chevronRight" titulo="Dia seguinte" onClick={() => vm.mudarDia(p.somarDias(vm.diaVisto, 1))} />
    </div>
  );
}

function DaEquipe({ vm }: { vm: VmDaFolha }) {
  if (!vm.cadastro.funcionarios.length) return <Vazio icone="clock" titulo="O ponto ainda está vazio" texto="Traga o histórico do Expert Ponto em Importar do relógio, ou cadastre os funcionários." />;
  const aba = (id: typeof vm.ver, rotulo: string, n?: number) => (
    <button type="button" role="tab" className="iniciar-aba" aria-selected={vm.ver === id} onClick={() => vm.setVer(id)}>{rotulo}{!!n && <span className="imp-periodo-qtd">{n}</span>}</button>
  );
  return (
    <>
      <div className="iniciar-abas ponto-abas" role="tablist" aria-label="O que ver">{aba('dia', 'Por dia')}{aba('conferir', 'A conferir', vm.aVer.length)}{aba('mes', 'Totais do período')}</div>
      <div className="ponto-cabeca">
        <label className="busca-curta"><Icone nome="search" /><input type="text" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} placeholder="Buscar" aria-label="Buscar funcionário" /></label>
        <span className="tarefas-barra-espaco" />
        {vm.ver === 'dia' && <EscolhaDoDia key={vm.diaVisto} vm={vm} />}
      </div>
      {vm.ver === 'mes' ? <Totais vm={vm} /> : (
        <section className="card dp-lista">
          {vm.ver === 'dia'
            ? vm.doDia.length ? <TabelaDeDias vm={vm} linhas={vm.doDia} comPessoa /> : <Vazio compacto texto="Ninguém aqui neste dia." />
            : vm.aVer.length ? <TabelaDeDias vm={vm} linhas={vm.aVer} comPessoa /> : <Vazio compacto icone="checkCircle" texto="Nenhum dia a conferir." />}
        </section>
      )}
    </>
  );
}

function Totais({ vm }: { vm: VmDaFolha }) {
  const t = vm.equipe;
  return (
    <>
      <div className="stat-grid">
        <Stat rotulo="Trabalhadas" valor={p.duracao(t.trabalhadas)} />
        <Stat rotulo="Horas extras" valor={p.duracao(t.extras)} />
        <Stat rotulo="Descontos" valor={p.duracao(t.descontos)} />
        <Stat rotulo="Abonadas" valor={p.duracao(t.abonadas)} />
      </div>
      <section className="card dp-lista">
        {vm.folhas.length ? (
          <div className="table-wrap ponto-rola">
            <table className="dp-tabela ponto-tabela">
              <thead><tr><th>Funcionário</th><th>Previstas</th><th>Trabalhadas</th><th>Extras</th><th>Descontos</th><th>Abonadas</th><th>Banco</th><th>Situação</th></tr></thead>
              <tbody>
                {vm.folhas.map(f => {
                  const conferir = f.dias.filter(aConferir).length;
                  return (
                    <tr key={f.funcionario.id} className="linha-abre" tabIndex={0} title={'Abrir a folha de ' + f.funcionario.nome} onClick={() => vm.abrirPessoa(f.funcionario.id)} onKeyDown={e => { if (e.key === 'Enter') vm.abrirPessoa(f.funcionario.id); }}>
                      <td><Pessoa nome={f.funcionario.nome} sub={vm.setorDe(f.funcionario)} /></td>
                      <td><Horas n={f.dias.reduce((x, d) => x + previstoDe(d), 0)} /></td>
                      <td><Horas n={f.totais.trabalhadas} /></td>
                      <td className="ponto-mais"><Horas n={f.totais.extras} /></td>
                      <td className="ponto-menos"><Horas n={f.totais.descontos} /></td>
                      <td><Horas n={f.totais.abonadas} /></td>
                      <td><Saldo minutos={f.totais.bancoGeral} /></td>
                      <td>{conferir ? <span className="badge badge-suave badge-warn">{conferir} a conferir</span> : <span className="badge badge-suave badge-info">Completo</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <Vazio compacto texto="Ninguém com esse filtro." />}
      </section>
    </>
  );
}

/** uma linha por dia: a entrada, os intervalos, a saída, a duração e a situação */
function TabelaDeDias({ vm, linhas, comPessoa }: { vm: VmDaFolha; linhas: readonly LinhaDoPonto[]; comPessoa?: boolean }) {
  return (
    <div className="table-wrap ponto-rola">
      <table className="dp-tabela ponto-tabela">
        <thead><tr>{comPessoa && <th>Funcionário</th>}<th>Data</th><th>Entrada</th><th>Intervalo</th><th>Saída</th><th>Duração</th><th>Diferença</th><th>Situação</th></tr></thead>
        <tbody>
          {linhas.map(({ folha, dia: d }) => {
            const f = folha.funcionario, abrir = () => vm.abrirDia(f.id, d.data), semBatida = d.marcas.every(m => m === null), fim = d.marcas.length + (d.marcas.length % 2) - 1;
            return (
              <tr key={f.id + d.data} className={'linha-abre' + (d.situacao === 'trabalho' || d.situacao === 'livre' ? '' : ' ponto-descanso')} tabIndex={0} title="Abrir o dia" onClick={abrir} onKeyDown={e => { if (e.key === 'Enter') abrir(); }}>
                {comPessoa && <td><button type="button" className="ponto-abre-pessoa" title={'Abrir a folha de ' + f.nome} onKeyDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); vm.abrirPessoa(f.id); }}><Pessoa nome={f.nome} sub={vm.setorDe(f)} /></button></td>}
                <td>{p.dataBr(d.data).slice(0, 5)} <span className="fraco">{p.DIAS_CURTOS[p.diaDaSemana(d.data)]}</span></td>
                {semBatida ? <td colSpan={3}><span className="fraco">{d.situacao === 'trabalho' ? 'Nenhuma batida' : DESCANSO[d.situacao] ?? d.nome}</span></td> : <>
                  <td><Batida d={d} i={0} /></td>
                  <td>{Array.from({ length: (fim - 1) / 2 }, (_, k) => <span key={k} className="ponto-intervalo"><Batida d={d} i={2 * k + 1} /> às <Batida d={d} i={2 * k + 2} /></span>)}{fim < 3 && <span className="fraco">—</span>}</td>
                  <td><Batida d={d} i={fim} /></td>
                </>}
                <td><Horas n={d.trabalhadas} /></td>
                <td><span className="ponto-diferenca">{d.extras > 0 && <span className="ponto-mais">+{p.duracao(d.extras)}</span>}{d.descontos > 0 && <span className="ponto-menos">-{p.duracao(d.descontos)}</span>}{!d.extras && !d.descontos && <span className="fraco">—</span>}</span></td>
                <td><Situacao d={d} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** a hora da batida, na cor do que aconteceu nela, com a sigla do abono */
function Batida({ d, i }: { d: p.DiaDaFolha; i: number }) {
  const m = d.marcas[i] ?? null, item = d.itens.find(x => x.posicao === i), sigla = d.ajuste?.siglas?.[i];
  const tom = sigla ? 'abonado' : m === null ? 'falta' : item ? (item.tipo === 'extra' ? 'extra' : 'atraso') : '';
  return <span className={'ponto-marca ' + tom}>{m === null ? '--:--' : p.horaCerta(m)}{sigla && <small> {sigla}</small>}</span>;
}

/** o que aconteceu no dia, numa etiqueta: o que mais pede atenção primeiro */
function Situacao({ d }: { d: p.DiaDaFolha }) {
  const item = d.itens.find(i => i.tipo !== 'extra');
  if (aConferir(d)) return <span className="badge badge-suave badge-warn">{d.incompleto ? 'Falta batida' : 'Batida a mais'}</span>;
  if (d.dsr && !d.dsr.pago) return <span className="badge badge-suave badge-bad">DSR descontado</span>;
  if (d.descontos > 0 && item) return <span className="badge badge-suave badge-bad">{d.marcas.every(m => m === null) ? 'Falta' : item.tipo === 'saida' ? 'Saiu antes' : item.tipo === 'pausa' ? 'Pausa' : item.tipo === 'falta' ? 'Falta parcial' : 'Atraso'}</span>;
  if (d.abonadas > 0) return <span className="badge badge-suave badge-info">{'Abonado ' + p.duracao(d.abonadas)}</span>;
  if (d.extras > 0) return <span className="badge badge-suave badge-ok">Hora extra</span>;
  if (d.banco) return <span className="badge badge-suave badge-neutral">No banco</span>;
  if (d.ajuste) return <span className="badge badge-suave badge-neutral">Ajustado</span>;
  return d.situacao === 'trabalho' ? <span className="badge badge-suave badge-info">No horário</span> : null;
}

const dias = (n: number) => (n ? ' · ' + n + (n === 1 ? ' dia' : ' dias') : '');

function DaPessoa({ vm, folha }: { vm: VmDaFolha; folha: p.FolhaDePonto }) {
  const t = folha.totais, f = folha.funcionario;
  const detalhes: [string, string][] = [
    ['Atrasos', p.duracao(t.porTipo.atraso)], ['Saídas antecipadas', p.duracao(t.porTipo.saida)], ['Faltas', p.duracao(t.porTipo.falta) + dias(t.diasFalta)],
    ...(t.porTipo.pausa ? [['Pausas', p.duracao(t.porTipo.pausa)] as [string, string]] : []),
    ...t.perExtra.map((x): [string, string] => ['Extra ' + x.per + '%', p.duracao(x.minutos)]), ['Horas noturnas', p.duracao(t.noturno)],
    ['DSR pago', p.duracao(t.dsrPago) + dias(t.diasDsrPago)], ['DSR descontado', p.duracao(t.dsrDescontado) + dias(t.diasDsrDescontado)], ['Banco no período', p.duracao(t.bancoPeriodo)],
  ];
  return (
    <>
      <div className="ponto-cabeca">
        <Pessoa nome={f.nome} sub={[vm.setorDe(f), vm.cadastro.escalas.find(e => e.id === f.escala)?.nome].filter(Boolean).join(' · ')} />
        <BotaoIcone icone="chevronLeft" titulo={vm.anterior ? vm.anterior.nome : 'Primeira pessoa'} disabled={!vm.anterior} onClick={() => vm.anterior && vm.abrirPessoa(vm.anterior.id)} />
        <BotaoIcone icone="chevronRight" titulo={vm.proxima ? vm.proxima.nome : 'Última pessoa'} disabled={!vm.proxima} onClick={() => vm.proxima && vm.abrirPessoa(vm.proxima.id)} />
        <span className="tarefas-barra-espaco" />
        <MenuSuspenso rotulo="Enviar ao banco" icone="scale" titulo="Enviar ao banco de horas" direita itens={[
          { rotulo: 'As horas extras do período', desabilitado: !folha.dias.some(d => vm.livres(d, true).length), onClick: () => void vm.periodoParaOBanco(true) },
          { rotulo: 'Os atrasos e as faltas do período', desabilitado: !folha.dias.some(d => vm.livres(d, false).length), onClick: () => void vm.periodoParaOBanco(false) },
        ]} />
      </div>
      <div className="stat-grid">
        <Stat rotulo="Trabalhadas" valor={p.duracao(t.trabalhadas)} />
        <Stat rotulo="Horas extras" valor={p.duracao(t.extras)} />
        <Stat rotulo="Total descontado" valor={p.duracao(t.descontos)} />
        <Stat rotulo="Abonadas" valor={p.duracao(t.abonadas)} />
        <Stat rotulo="Saldo do banco" valor={p.duracao(t.bancoGeral)} />
      </div>
      <div className="ponto-colunas">
        <section className="card dp-lista">
          <TabelaDeDias vm={vm} linhas={vm.dias.map(dia => ({ folha, dia }))} />
          {vm.futuros > 0 && <button type="button" className="btn btn-ghost ponto-futuros" onClick={() => vm.setComFuturos(!vm.comFuturos)}>{vm.comFuturos ? 'Ocultar os dias sem o relógio' : 'Mostrar ' + vm.futuros + (vm.futuros === 1 ? ' dia' : ' dias') + ' ainda sem o relógio'}</button>}
        </section>
        <aside className="card ponto-resumo">
          <h3>Resumo do período</h3>
          <dl>{detalhes.map(([r, v]) => <div key={r}><dt>{r}</dt><dd className="num">{v}</dd></div>)}</dl>
          {f.observacao && <p className="fraco">{f.observacao}</p>}
        </aside>
      </div>
    </>
  );
}
