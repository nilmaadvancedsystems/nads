// O Balancete e o Razão do Alterdata lidos do backup, no módulo Alterdata (02/12/2026; SÓ no modo desenvolvedor).
// Como o balancete do Alterdata (03/12/2026: "igual ao alterdata, tabela simples sem cartões"): uma tabela só, com
// Classificação, Código, Descrição (a sintética em negrito, recuada pelo nível), Saldo anterior, Débito, Crédito e Saldo
// atual; débito e crédito sem sinal e o saldo com o lado (D azul, C vermelho). Em cima, até que nível mostrar, o que mostrar
// e a busca. Clicar numa analítica abre o razão dela numa janela por cima, como o livro razão (data, lote, documento,
// contrapartida, débito, crédito e o saldo a cada lançamento), com o total de cada mês e o da conta.
import { Alerta, BotaoAcao, BotaoFechar, CampoArquivos, CampoEscolha, Icone, Segmentado, useCarregando, useJanela, Vazio } from '@nads/ui';
import { tarefas as t } from '@nads/core';
import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import { chaveDaConta, comLado, reduzidaNaTela, totaisDoRazaoPorMes, type ContaDoBalancete } from '../../../dados/alterdataBalancete';
import { useBalanceteDoAlterdata } from './useBalanceteDoAlterdata';

type Vm = ReturnType<typeof useBalanceteDoAlterdata>;

const real = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dia = (iso: string) => iso.split('-').reverse().join('/');
/** quando o robô tirou estes números: " · lido em 03/12 às 03:10" (sem a data, nada) */
const quando = (iso: string) => {
  const em = new Date(iso);
  if (!iso || Number.isNaN(em.getTime())) return '';
  return ' · lido em ' + em.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' às ' + em.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
};
const umMes = (competencia: string) => (competencia.length === 4 ? 'ano de ' + competencia : t.rotuloCompetencia(competencia));
const periodo = (d: { competencia: string; desde?: string }) => (d.desde ? umMes(d.desde) + ' a ' : '') + umMes(d.competencia);
/** a coluna que só tem o tamanho do que mostra */
const estreita = { width: '1%', minWidth: 0, whiteSpace: 'nowrap' } as const;
/**
 * a cor de cada lado (03/12/2026: "tudo que for C e D vc coloca cor"; depois, "vermelho bem forte" no C e "um azul mais
 * forte" no D): mais escuras no tema claro, mais vivas no escuro
 */
const COR_DO_LADO = { D: 'light-dark(#0047CC, #3D8BFF)', C: 'light-dark(#C40018, #FF3B3B)' } as const;
/** o saldo como nos relatórios: "1.200,00 D", o valor inteiro na cor do lado (o D azul, o C vermelho); zero com traço */
function Saldo({ v, zero = '—' }: { v: number; zero?: string }) {
  const { valor, lado } = comLado(v);
  if (!lado) return <>{zero}</>;
  return <span style={{ color: COR_DO_LADO[lado] }}>{real(valor)}<span style={{ marginLeft: 4, fontWeight: 700 }}>{lado}</span></span>;
}
/** o débito ou o crédito (sem sinal), na cor do lado; zero com traço */
const Valor = ({ v, lado, vazio = '—' }: { v: number; lado: 'D' | 'C'; vazio?: string }) =>
  (v ? <span style={{ color: COR_DO_LADO[lado] }}>{real(Math.abs(v))}</span> : <>{vazio}</>);
const num = { fontVariantNumeric: 'tabular-nums' } as const;
/** a linha de baixo da tabela, parada no fim da rolagem */
const parado = { position: 'sticky', bottom: 0, zIndex: 1, background: 'var(--surface-2)', fontWeight: 600, padding: '6px 12px', fontSize: 'var(--fs-13)', borderTop: '2px solid var(--border)' } as const;

function LinhaDaConta({ vm, c }: { vm: Vm; c: ContaDoBalancete }) {
  const analitica = c.tipo === 1;
  const chave = chaveDaConta(c);
  const marcada = vm.razaoAberto && !!vm.conta && chaveDaConta(vm.conta) === chave;
  const abrir = analitica ? () => vm.abrirRazao(chave) : undefined;
  // a sintética em negrito, como no relatório
  const forte = (x: ReactNode) => (analitica ? x : <b>{x}</b>);
  return (
    <tr className={marcada ? 'fc-marcada' : undefined} onClick={abrir} tabIndex={abrir ? 0 : undefined}
      onKeyDown={abrir ? ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrir(); } } : undefined}
      title={analitica ? 'Ver o razão' : undefined}>
      <td style={{ ...estreita, ...num }}>{forte(c.classificador)}</td>
      <td className="fraco" style={{ ...estreita, ...num }}>{reduzidaNaTela(c.reduzida)}</td>
      <td><span style={{ paddingLeft: Math.max(0, c.nivel - 1) * 14 }}>{forte(c.descricao)}</span></td>
      <td className="num">{forte(<Saldo v={c.saldoAnterior} />)}</td>
      <td className="num">{forte(<Valor v={c.debito} lado="D" />)}</td>
      <td className="num">{forte(<Valor v={c.credito} lado="C" />)}</td>
      <td className="num">{forte(<Saldo v={c.saldoAtual} />)}</td>
    </tr>
  );
}

/** A tabela rola por dentro, com o cabeçalho e os totais parados: o plano grande não vira uma lista sem fim. */
function TabelaBalancete({ vm }: { vm: Vm }) {
  const { totais } = vm;
  return (
    <div className="table-wrap fc-tabela fc-clicavel" style={{ maxHeight: 'calc(100vh - 220px)', overflowY: 'auto' }}>
      <table className="table-compact">
        <thead>
          <tr>
            <th style={estreita}>Classificação</th><th style={estreita}>Código</th><th>Descrição</th>
            <th className="num">Saldo anterior</th><th className="num">Débito</th><th className="num">Crédito</th><th className="num">Saldo atual</th>
          </tr>
        </thead>
        <tbody>{vm.contas.map(c => <LinhaDaConta key={chaveDaConta(c)} vm={vm} c={c} />)}</tbody>
        <tfoot>
          <tr>
            <td style={parado} colSpan={4}>Totais do período</td>
            <td className="num" style={parado}><Valor v={totais.debito} lado="D" vazio="0,00" /></td>
            <td className="num" style={parado}><Valor v={totais.credito} lado="C" vazio="0,00" /></td>
            <td className="num" style={parado}>{totais.diferenca ? 'diferença ' + real(totais.diferenca) : 'débitos = créditos'}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** O razão de uma conta numa janela larga por cima do balancete: os números da conta e os lançamentos com o saldo correndo. */
function JanelaDoRazao({ vm, titulo }: { vm: Vm; titulo: string }) {
  const { conta, razao } = vm;
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, vm.fecharRazao);
  // os achados caem embaixo da busca (a peça da empresa na barra): digitando, ou sem conta escolhida ainda
  const aberta = !!vm.buscaDoRazao || !conta;
  const lista = useRef<HTMLUListElement>(null);
  // a destacada (↑ ↓) fica à vista na lista
  useEffect(() => { lista.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [vm.destaqueNoRazao]);
  return (
    <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) vm.fecharRazao(); }}>
      <div ref={janela} className="modal registro-novo fin-resultado-janela" role="dialog" aria-modal="true" aria-label={'Razão' + (conta ? ' de ' + conta.descricao : '')}>
        <header className="registro-topo">
          <span className="registro-caminho"><Icone nome="scale" width={16} height={16} />{titulo}<Icone nome="chevronRight" width={16} height={16} /><b>Razão{conta ? ' · ' + conta.descricao : ''}</b></span>
          <BotaoFechar onClick={vm.fecharRazao} />
        </header>
        <div className="registro-corpo fin-resultado-corpo">
          <div className="tarefas-barra-topo">
            <div className="empresa-da-barra-busca">
              <label className="busca-curta" style={{ width: 420, maxWidth: '100%' }}>
                <Icone nome="search" width={16} height={16} />
                <input type="text" autoFocus={!conta} placeholder={conta ? 'Buscar outra conta: nome, classificação ou código' : 'Buscar a conta: nome, classificação ou código'}
                  aria-label="Buscar a conta do razão" autoComplete="off" role="combobox" aria-expanded={aberta} aria-controls="alterdata-contas-do-razao"
                  value={vm.buscaDoRazao} onChange={ev => vm.setBuscaDoRazao(ev.target.value)}
                  onKeyDown={ev => {
                    if (ev.key === 'ArrowDown') { ev.preventDefault(); vm.moverNoRazao(1); }
                    else if (ev.key === 'ArrowUp') { ev.preventDefault(); vm.moverNoRazao(-1); }
                    else if (ev.key === 'Enter') { ev.preventDefault(); vm.escolherNoRazao(); }
                    // com a busca escrita, o Esc só limpa (não fecha a janela)
                    else if (ev.key === 'Escape' && vm.buscaDoRazao) { ev.preventDefault(); vm.setBuscaDoRazao(''); }
                  }} />
              </label>
              {aberta && (
                <ul ref={lista} className="nf-achados" id="alterdata-contas-do-razao" role="listbox" aria-label="Contas do razão" style={{ maxHeight: 320, overflowY: 'auto' }}>
                  {vm.opcoesDoRazao.map((c, i) => (
                    <li key={chaveDaConta(c)}>
                      <button type="button" className={'popover-item' + (i === vm.destaqueNoRazao ? ' nf-ativo' : '')} role="option" aria-selected={i === vm.destaqueNoRazao} tabIndex={-1}
                        onMouseEnter={() => vm.setDestaqueNoRazao(i)} onClick={() => vm.escolherNoRazao(chaveDaConta(c))}>
                        <span className="popover-texto">{c.descricao} <span className="fin-peso">· {c.classificador} · {reduzidaNaTela(c.reduzida)}</span></span>
                        <span className="popover-dica"><Saldo v={c.saldoAtual} /></span>
                      </button>
                    </li>
                  ))}
                  {!vm.opcoesDoRazao.length && <li className="fraco" style={{ padding: 8 }}>Nenhuma conta com essa busca.</li>}
                </ul>
              )}
            </div>
            <span className="tarefas-barra-espaco" />
            {conta && <span className="fc-contagem">{conta.classificador} · {reduzidaNaTela(conta.reduzida)} · {razao.length === 1 ? '1 lançamento' : razao.length + ' lançamentos'}</span>}
          </div>
          {!conta ? (
            <Vazio icone="list" titulo="Escolha uma conta" texto="Busque a conta aqui em cima, ou clique numa conta analítica do balancete: saem os lançamentos dela com o saldo acumulado." />
          ) : !razao.length ? (
            <Vazio icone="list" titulo="Sem lançamentos no período" texto={conta.descricao + ' não teve movimento.'} />
          ) : (
            <div className="table-wrap">
              <table className="table-compact">
                <thead>
                  {/* como o livro razão: cada lançamento numa linha só (03/12/2026: "aproveita mais a tela"), a data estreita e a
                      contrapartida com o resto; o saldo com o lado a cada lançamento, o total de cada mês e o da conta */}
                  <tr>
                    <th style={estreita}>Data</th><th style={estreita}>Lote</th><th style={estreita}>Documento</th><th>Contrapartida</th>
                    <th className="num">Débito <span style={{ color: COR_DO_LADO.D }}>D</span></th><th className="num">Crédito <span style={{ color: COR_DO_LADO.C }}>C</span></th>
                    <th className="num">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td colSpan={6}><b>Saldo anterior</b></td><td className="num"><b><Saldo v={conta.saldoAnterior} zero="0,00" /></b></td></tr>
                  {totaisDoRazaoPorMes(razao).map((m, n, meses) => (
                    <Fragment key={m.mes}>
                      {razao.filter(x => x.l.data.startsWith(m.mes)).map(({ l, ehDebito, contrapartida, saldo }) => (
                        <tr key={l.chave}>
                          <td style={estreita}>{dia(l.data)}</td>
                          <td className="fraco" style={estreita}>{l.lote}</td>
                          <td style={estreita}>{l.documento || <span className="fraco">—</span>}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{contrapartida ? <>{contrapartida.descricao} <span className="fin-peso">· {contrapartida.classificador}</span></> : <span className="fraco">várias contas</span>}</td>
                          <td className="num">{ehDebito && <Valor v={l.valor} lado="D" />}</td>
                          <td className="num">{!ehDebito && <Valor v={l.valor} lado="C" />}</td>
                          <td className="num"><Saldo v={saldo} zero="0,00" /></td>
                        </tr>
                      ))}
                      {/* com mais de um mês (o trimestre, o ano), o total de cada um */}
                      {meses.length > 1 && (
                        <tr style={{ fontWeight: 600 }}><td colSpan={4}>Total de {t.rotuloCompetencia(m.mes).toLowerCase()}</td><td className="num"><Valor v={m.debito} lado="D" /></td><td className="num"><Valor v={m.credito} lado="C" /></td><td className="num"><Saldo v={m.saldo} zero="0,00" /></td></tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4} style={parado}>Total da conta</td>
                    <td className="num" style={parado}><Valor v={conta.debito} lado="D" /></td><td className="num" style={parado}><Valor v={conta.credito} lado="C" /></td>
                    <td className="num" style={parado}><Saldo v={conta.saldoAtual} zero="0,00" /></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
        <footer className="registro-pe">
          <span className="tarefas-barra-espaco" />
          {!!razao.length && <BotaoAcao className="btn btn-outline" onClick={vm.baixarRazaoDaConta}><Icone nome="download" width={16} height={16} />Baixar esta conta</BotaoAcao>}
          <button type="button" className="btn btn-outline" onClick={vm.fecharRazao}>Fechar</button>
        </footer>
      </div>
    </div>
  );
}

export function BalanceteDoAlterdata(props: Parameters<typeof useBalanceteDoAlterdata>[0]) {
  const vm = useBalanceteDoAlterdata(props);
  const d = vm.dados;
  useCarregando(vm.carregando);
  const abrir = <CampoArquivos id="alterdata-balancete" aceitar=".json,application/json" compacto={!!d} rotulo="Abrir os dados do backup (.json)" onEscolher={fs => void vm.abrir(fs[0])} />;
  const titulo = 'Balancete' + (d ? ' · ' + periodo(d) : '');
  return (
    <>
      <Alerta naLinha titulo="Em testes (modo desenvolvedor)" texto="Balancete e razão lidos do backup do Alterdata, sem abrir o programa. Confira contra o balancete oficial antes de usar para valer. Um arquivo aberto aqui fica só neste navegador." />
      {d?.alertaDados && <Alerta naLinha titulo="Atenção com estes números" texto={d.alertaDados} />}
      <Segmentado valor={vm.periodo} onMudar={vm.setPeriodo} opcoes={[{ valor: 'mes', rotulo: 'Mês' }, { valor: 'trimestre', rotulo: 'Trimestre até o mês' }, { valor: 'ano', rotulo: 'Ano até o mês' }]} />
      <section className="card fc-cartao">
        <header className="fc-cartao-topo">
          <h3 className="fc-cartao-titulo">{titulo}</h3>
          {d && <span className="fc-contagem">{vm.contas.length === 1 ? '1 conta' : vm.contas.length + ' contas'} · {d.origem}{quando(d.geradoEm)}</span>}
          {d && (
            <div className="fc-acoes">
              <BotaoAcao className="btn btn-outline btn-sm" onClick={() => vm.abrirRazao()} title="O razão de uma conta, com o saldo acumulado"><Icone nome="list" width={14} height={14} />Razão de uma conta</BotaoAcao>
              <BotaoAcao className="btn btn-outline btn-sm" onClick={vm.baixarBalancete} title="O balancete do mês em .xlsx, no formato do arquivo do programa"><Icone nome="download" width={14} height={14} />Baixar balancete</BotaoAcao>
              <BotaoAcao className="btn btn-outline btn-sm" onClick={vm.baixarRazao} title="O razão de todas as contas em .csv"><Icone nome="download" width={14} height={14} />Baixar razão</BotaoAcao>
              {abrir}
            </div>
          )}
        </header>
        {d && (
          <div className="fc-corpo fc-corpo-busca">
            <div className="tarefas-barra-topo">
              <div style={{ width: 180, flex: 'none' }}>
                <CampoEscolha rotulo="Até que nível" valor={String(vm.nivel)} onMudar={v => vm.setNivel(Number(v))}
                  opcoes={[{ valor: '0', rotulo: 'Todos os níveis' }, ...vm.niveis.map(n => ({ valor: String(n), rotulo: 'Até o nível ' + n }))]} />
              </div>
              <Segmentado valor={vm.mostrar} onMudar={vm.setMostrar} opcoes={[{ valor: 'saldo', rotulo: 'Com saldo ou movimento' }, { valor: 'movimento', rotulo: 'Só o que mexeu' }, { valor: 'todas', rotulo: 'Todas' }]} />
              <span className="tarefas-barra-espaco" />
              <label className="busca-curta fc-busca">
                <Icone nome="search" width={16} height={16} />
                <input type="text" placeholder="Classificação, código ou nome" aria-label="Buscar a conta" value={vm.busca} onChange={ev => vm.setBusca(ev.target.value)} />
              </label>
            </div>
          </div>
        )}
        {!d && vm.carregando ? (
          <Vazio icone="fileText" titulo="Buscando o balancete" texto={t.rotuloCompetencia(vm.competencia)} />
        ) : !d && vm.erro ? (
          <Vazio icone="fileText" titulo="Não consegui ler o balancete" texto={vm.erro}>{abrir}</Vazio>
        ) : !d ? (
          <Vazio icone="fileText" titulo={'Sem dados do backup para ' + vm.faltam.map(m => t.rotuloCompetencia(m)).join(', ')} texto={vm.meses.length > 1 ? 'O período só sai com todos os meses. Escolha um período menor ou outro mês.' : 'O robô ainda não trouxe esta empresa neste mês. Para testar, dá para abrir um arquivo do backup.'}>{abrir}</Vazio>
        ) : !vm.contas.length ? (
          <Vazio icone="fileSearch" titulo="Nenhuma conta" texto={vm.busca ? 'Nada com essa busca.' : vm.mostrar === 'movimento' ? 'Nenhuma conta teve movimento no período.' : 'O balancete não trouxe conta com saldo ou movimento.'} />
        ) : (
          <TabelaBalancete vm={vm} />
        )}
      </section>
      {d && vm.razaoAberto && <JanelaDoRazao vm={vm} titulo={titulo} />}
    </>
  );
}
