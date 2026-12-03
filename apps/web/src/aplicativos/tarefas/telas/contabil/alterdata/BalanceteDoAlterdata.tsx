// O Balancete e o Razão do Alterdata lidos do backup, no módulo Alterdata (02/12/2026; SÓ no modo desenvolvedor).
// A tela nova (03/12/2026: "deixar o mais dinâmico e bonito possível"): o resumo no topo (Ativo, Passivo, PL e o Resultado do
// período, com a variação), o balancete em árvore que abre e fecha na seta (ou até um nível), a variação de cada saldo e o
// filtro do que mexeu; clicar numa analítica abre o razão dela numa janela larga por cima, com o saldo correndo. Só as
// peças do catálogo: números em painéis, Variação, tabela em árvore (a do Resultado por conta), destaque de valor e a
// janela larga. Nas colunas e no jeito dos sistemas contábeis (03/12/2026: "olha como sistemas contábeis fazem e faz parecido"):
// Classificação, Código e Descrição; débito e crédito sem sinal e o saldo com o lado (D ou C); o razão como o livro razão
// (data, lote, documento, contrapartida, débito, crédito e o saldo a cada lançamento), com o total de cada mês e o da conta.
import { Alerta, BotaoAcao, BotaoFechar, CampoArquivos, Icone, Segmentado, useCarregando, useJanela, Variacao, Vazio, type NomeIcone } from '@nads/ui';
import { tarefas as t } from '@nads/core';
import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import { chaveDaConta, comLado, reduzidaNaTela, totaisDoRazaoPorMes, variacaoDaConta, type LinhaDaArvore, type SaldoDoResumo } from '../../../dados/alterdataBalancete';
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
/** a coluna que só tem o tamanho do que mostra (a primeira da tabela do Resultado tem largura mínima) */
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
const pct = (a: number, b: number) => (b ? Math.round(((a - b) / Math.abs(b)) * 1000) / 10 : null);

/**
 * Um número do resumo: o painel colorido do catálogo, com o ícone, o valor e a linha de baixo. Com onClick, é o número que
 * filtra (o painel do Minhas empresas): clicado, a tabela mostra só aquele grupo; de novo, todos.
 */
function Painel({ tom, icone, rotulo, valor, sub, ativo, onClick }: {
  tom: string; icone: NomeIcone; rotulo: string; valor: string; sub: ReactNode; ativo?: boolean; onClick?: () => void;
}) {
  const dentro = (
    <>
      <span className="painel-numero-icone" aria-hidden="true"><Icone nome={icone} width={16} height={16} /></span>
      <p className="stat-label">{rotulo}</p>
      <p className="stat-value">{valor}</p>
      <div className="stat-comparacao">{sub}</div>
    </>
  );
  if (!onClick) return <div className={'stat painel-numero painel-' + tom}>{dentro}</div>;
  return (
    <button type="button" className={'stat stat-filtro painel-numero painel-' + tom + (ativo ? ' ativo' : '')} aria-pressed={!!ativo} onClick={onClick}
      title={ativo ? 'Mostrar todas as contas' : 'Mostrar só as contas deste grupo'}>{dentro}</button>
  );
}
const comVariacao = (s: SaldoDoResumo, subirEhRuim?: boolean) =>
  s.atual === s.anterior ? <>sem mudança no período</> : <><Variacao pct={pct(s.atual, s.anterior)} subirEhRuim={subirEhRuim} /> sobre {real(s.anterior)}</>;

const NOME_DO_GRUPO = { '': '', ativo: 'o Ativo', passivo: 'o Passivo e o PL', resultado: 'o resultado' } as const;

function Resumo({ vm }: { vm: Vm }) {
  const { ativo, passivo, pl, resultado } = vm.resumo;
  const { totais, grupo } = vm;
  return (
    <div className="stat-grid dp-numeros">
      {ativo && <Painel tom="info" icone="landmark" rotulo="Ativo" valor={real(ativo.atual)} sub={comVariacao(ativo)} ativo={grupo === 'ativo'} onClick={() => vm.escolherGrupo('ativo')} />}
      {passivo && <Painel tom="laranja" icone="recibo" rotulo={passivo.semPl ? 'Passivo (sem o PL)' : 'Passivo e PL'} valor={real(passivo.atual)} sub={comVariacao(passivo, true)} ativo={grupo === 'passivo'} onClick={() => vm.escolherGrupo('passivo')} />}
      {pl && <Painel tom="roxo" icone="predio" rotulo="Patrimônio líquido" valor={real(pl.atual)} sub={comVariacao(pl)} ativo={grupo === 'passivo'} onClick={() => vm.escolherGrupo('passivo')} />}
      {resultado && (
        <Painel tom={resultado.valor < 0 ? 'marca' : 'ok'} icone="barChart" rotulo={resultado.valor < 0 ? 'Prejuízo do período' : 'Lucro do período'} valor={real(Math.abs(resultado.valor))}
          sub={<>receitas {real(resultado.receitas)} · despesas {real(resultado.despesas)}</>} ativo={grupo === 'resultado'} onClick={() => vm.escolherGrupo('resultado')} />
      )}
      <Painel tom={totais.diferenca ? 'aviso' : 'ciano'} icone={totais.diferenca ? 'alert' : 'scale'} rotulo="Débitos e créditos" valor={real(-totais.debito)}
        sub={totais.diferenca ? <>diferença de {real(totais.diferenca)}</> : <>batem com os créditos</>} />
    </div>
  );
}

function LinhaDaConta({ vm, l }: { vm: Vm; l: LinhaDaArvore }) {
  const c = l.conta;
  const analitica = c.tipo === 1;
  const marcada = vm.razaoAberto && !!vm.conta && chaveDaConta(vm.conta) === l.chave;
  // a analítica abre o razão; o grupo abre e fecha
  const clicar = analitica ? () => vm.abrirRazao(l.chave) : l.temFilhos ? () => vm.alternar(l.chave) : undefined;
  const v = variacaoDaConta(c);
  // o que não mexeu no período fica apagado: o olho vai direto no que andou
  const parada = !c.debito && !c.credito;
  const forte = (x: ReactNode) => (analitica ? x : <b>{x}</b>);
  return (
    <tr className={(l.temFilhos ? 'fin-resultado-pai' : '') + (marcada ? ' fc-marcada' : '') + (parada ? ' fc-zerada' : '')} onClick={clicar} tabIndex={clicar ? 0 : undefined}
      onKeyDown={clicar ? ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); clicar(); } } : undefined}
      title={analitica ? 'Ver o razão' : l.temFilhos ? (l.aberta ? 'Fechar o grupo' : 'Abrir o grupo') : undefined}
      aria-expanded={l.temFilhos ? l.aberta : undefined}>
      <td style={{ ...estreita, fontVariantNumeric: 'tabular-nums' }}>{forte(c.classificador)}</td>
      <td className="fraco" style={{ ...estreita, fontVariantNumeric: 'tabular-nums' }}>{reduzidaNaTela(c.reduzida)}</td>
      <td>
        <span className="fin-resultado-conta" style={{ paddingLeft: l.fundo * 18 }}>
          {l.temFilhos
            ? <span className="fin-resultado-abre" aria-hidden="true"><Icone nome={l.aberta ? 'caretDown' : 'chevronRight'} width={14} height={14} /></span>
            : <span className="fin-resultado-abre-vazio" />}
          <span className="fin-resultado-nome">{forte(c.descricao)}</span>
        </span>
      </td>
      <td className="num fin-resultado-antes"><Saldo v={c.saldoAnterior} /></td>
      <td className="num"><Valor v={c.debito} lado="D" /></td>
      <td className="num"><Valor v={c.credito} lado="C" /></td>
      <td className="num fin-resultado-atual">{forte(<Saldo v={c.saldoAtual} />)}</td>
      <td className="num"><Variacao pct={v.pct} subirEhRuim={v.subirEhRuim} /></td>
      <td className="fc-acao">{analitica && <Icone nome="chevronRight" width={16} height={16} className="fc-seta" />}</td>
    </tr>
  );
}

/** A tabela rola por dentro, com o cabeçalho e os totais parados: a empresa com o plano grande não vira uma lista sem fim. */
function TabelaBalancete({ vm }: { vm: Vm }) {
  const { totais } = vm;
  const parado = { position: 'sticky', bottom: 0, zIndex: 1 } as const;
  return (
    <div className="table-wrap fin-resultado-wrap fc-tabela fc-clicavel" style={{ maxHeight: 'calc(100vh - 150px)', overflowY: 'auto' }}>
      <table className="table-compact fin-resultado">
        <thead>
          <tr>
            <th style={estreita}>Classificação</th>
            <th style={estreita}>Código</th>
            <th>Descrição</th>
            <th className="num">Saldo anterior</th><th className="num">Débito <span style={{ color: COR_DO_LADO.D }}>D</span></th><th className="num">Crédito <span style={{ color: COR_DO_LADO.C }}>C</span></th>
            {/* o cabeçalho fica parado em cima das linhas: o fundo da coluna destacada não pode ser transparente */}
            <th className="num fin-resultado-atual" style={{ background: 'color-mix(in srgb, var(--ink) 4%, var(--surface-2))' }}>Saldo atual</th>
            <th className="num"><span className="fin-resultado-col">Variação<small>do saldo</small></span></th>
            <th aria-label="Razão" />
          </tr>
        </thead>
        <tbody>{vm.linhas.map(l => <LinhaDaConta key={l.chave} vm={vm} l={l} />)}</tbody>
        <tfoot>
          <tr>
            <td style={parado} colSpan={3}>Totais do período{vm.grupo ? ' (todas as contas)' : ''}</td><td style={parado} />
            <td className="num" style={parado}><Valor v={totais.debito} lado="D" vazio="0,00" /></td>
            <td className="num" style={parado}><Valor v={totais.credito} lado="C" vazio="0,00" /></td>
            <td className="num" style={parado}>{totais.diferenca ? 'diferença ' + real(totais.diferenca) : 'débitos = créditos'}</td><td style={parado} /><td style={parado} />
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
          {conta && (
            <div className="fat-destaques" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
              <div className="fat-destaque"><span className="fraco">Saldo anterior</span><b className="num"><Saldo v={conta.saldoAnterior} zero="0,00" /></b></div>
              <div className="fat-destaque"><span className="fraco">Saldo atual</span><b className="num"><Saldo v={conta.saldoAtual} zero="0,00" /></b></div>
            </div>
          )}
          {!conta ? (
            <Vazio icone="list" titulo="Escolha uma conta" texto="Busque a conta aqui em cima, ou clique numa conta analítica do balancete: saem os lançamentos dela com o saldo acumulado." />
          ) : !razao.length ? (
            <Vazio icone="list" titulo="Sem lançamentos no período" texto={conta.descricao + ' não teve movimento.'} />
          ) : (
            <div className="table-wrap fin-resultado-wrap">
              <table className="table-compact fin-resultado">
                <thead>
                  {/* como o livro razão: cada lançamento numa linha só (03/12/2026: "aproveita mais a tela"), a data estreita e a
                      contrapartida com o resto; o saldo com o lado a cada lançamento, o total de cada mês e o da conta */}
                  <tr>
                    <th style={estreita}>Data</th><th style={estreita}>Lote</th><th style={estreita}>Documento</th><th>Contrapartida</th>
                    <th className="num">Débito <span style={{ color: COR_DO_LADO.D }}>D</span></th><th className="num">Crédito <span style={{ color: COR_DO_LADO.C }}>C</span></th>
                    <th className="num fin-resultado-atual" style={{ background: 'color-mix(in srgb, var(--ink) 4%, var(--surface-2))' }}>Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="fin-resultado-pai"><td colSpan={6}>Saldo anterior</td><td className="num fin-resultado-atual"><Saldo v={conta.saldoAnterior} zero="0,00" /></td></tr>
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
                          <td className="num fin-resultado-atual"><Saldo v={saldo} zero="0,00" /></td>
                        </tr>
                      ))}
                      {/* com mais de um mês (o trimestre, o ano), o total de cada um */}
                      {meses.length > 1 && (
                        <tr className="fin-resultado-total"><td colSpan={4}>Total de {t.rotuloCompetencia(m.mes).toLowerCase()}</td><td className="num"><Valor v={m.debito} lado="D" /></td><td className="num"><Valor v={m.credito} lado="C" /></td><td className="num fin-resultado-atual"><Saldo v={m.saldo} zero="0,00" /></td></tr>
                      )}
                    </Fragment>
                  ))}
                  <tr className="fin-resultado-final">
                    <td colSpan={4}>Total da conta</td>
                    <td className="num"><Valor v={conta.debito} lado="D" /></td><td className="num"><Valor v={conta.credito} lado="C" /></td>
                    <td className="num fin-resultado-atual"><Saldo v={conta.saldoAtual} zero="0,00" /></td>
                  </tr>
                </tbody>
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
      {d && <Resumo vm={vm} />}
      <section className="card fc-cartao">
        <header className="fc-cartao-topo">
          <h3 className="fc-cartao-titulo">{titulo}</h3>
          {d && <span className="fc-contagem">{vm.grupo ? 'só ' + NOME_DO_GRUPO[vm.grupo] + ' · ' : ''}{vm.contas.length === 1 ? '1 conta' : vm.contas.length + ' contas'} · {d.origem}{quando(d.geradoEm)}</span>}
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
              <Segmentado valor={vm.mostrar} onMudar={vm.setMostrar} opcoes={[{ valor: 'saldo', rotulo: 'Com saldo ou movimento' }, { valor: 'movimento', rotulo: 'Só o que mexeu' }, { valor: 'todas', rotulo: 'Todas' }]} />
              <Segmentado valor={String(vm.nivel)} onMudar={v => vm.setNivel(Number(v))}
                opcoes={vm.niveis.map(n => ({ valor: String(n), rotulo: n === vm.TUDO ? 'Tudo aberto' : n === 1 ? 'Nível 1' : String(n) }))} />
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
