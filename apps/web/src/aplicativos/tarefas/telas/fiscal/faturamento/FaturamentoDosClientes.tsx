// Fiscal › Faturamento (Heverton, 20/10/2026: "relação de faturamento dos clientes"): o período, a busca e o regime em
// cima, a fonte numa dica e o Exportar e o Imprimir no Mais; os números do período (o último mês com a variação); a
// tabela com o cliente parado na rolagem, o total e a variação logo depois dele e um mês por coluna (23/10/2026). Clicar no
// cliente abre o faturamento detalhado (JanelaDoFaturamento, 22/10/2026). Só as peças do
// catálogo (Segmentado, SeletorMes, a busca curta, MenuSuspenso, chip, Tabela padrão, Vazio, Esqueleto). O visual novo
// (30/10/2026, "refazendo o fiscal inteiro"): a tabela num .card com o título e a legenda, o mês escolhido marcado na
// coluna e o mês sem dado com o traço.
import { baixarBytes, Dica, Esqueleto, Icone, MenuSuspenso, Segmentado, SeletorMes, useCarregando, Variacao, Vazio } from '@nads/ui';
import { JanelaDoFaturamento } from './JanelaDoFaturamento';
import { useFaturamentoDosClientes } from './useFaturamentoDosClientes';

const brl = (n: number | null | undefined) => (n == null ? '' : n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export function FaturamentoDosClientes() {
  const vm = useFaturamentoDosClientes();
  useCarregando(vm.carregando);
  return (
    <section className="faturamento">
      <div className="tarefas-barra-topo">
        <Segmentado valor={vm.periodo} opcoes={[...vm.periodos]} onMudar={vm.setPeriodo} />
        <SeletorMes valor={vm.competencia} onMudar={vm.setCompetencia} rotulo="Competência" />
        <label className="busca-curta">
          <Icone nome="search" width={16} height={16} />
          <input type="text" placeholder="Buscar cliente" aria-label="Buscar cliente (nome ou código)" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} />
        </label>
        <MenuSuspenso rotulo={vm.regime || 'Regime'} titulo="Regime" className={'btn btn-outline' + (vm.regime ? ' ativo' : '')}
          itens={[{ rotulo: 'Todos', marcado: !vm.regime, onClick: () => vm.setRegime('') }, ...vm.regimes.map(r => ({ rotulo: r, marcado: r === vm.regime, onClick: () => vm.setRegime(r) }))]} />
        <button type="button" className={'chip-f' + (vm.soComDado ? ' on' : '')} aria-pressed={vm.soComDado} onClick={vm.alternarSoComDado}>Só com faturamento</button>
        <span className="tarefas-barra-espaco" />
        {/* a fonte numa dica (23/10/2026: sem o parágrafo de explicação) */}
        <Dica texto={(vm.receitaConsultada ? 'Fonte: Receita (PGDAS-D), a receita declarada, nos meses que o robô do e-CAC já trouxe (' + vm.receitaConsultada + '; marcados com •). No Simples com o PGDAS-D, só ela: o mês sem a declaração fica vazio. Nos outros: ' : 'Fonte: ') + vm.fonte + ' (a soma das notas do mês, sem as canceladas; a NFS-e ainda não entra). Mês sem dado fica vazio' + (vm.semDado ? ' (' + vm.semDado + ' clientes sem dado no período)' : '') + '.'} />
        <MenuSuspenso rotulo="Mais" titulo="Exportar e imprimir" direita largura={200}
          itens={[
            { rotulo: 'Exportar Excel', icone: 'download', desabilitado: !vm.linhas.length, onClick: () => { const x = vm.exportar(); baixarBytes(x.bytes, x.nome, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); } },
            { rotulo: 'Imprimir', icone: 'printer', desabilitado: !vm.linhas.length, onClick: vm.imprimir },
          ]} />
      </div>
      {vm.exemplos && <p className="fs-aviso"><Icone nome="ajuda" width={14} height={14} />Dados de exemplo: só umas empresas têm saídas do SIEG, com valores inventados.</p>}
      {!vm.carregando && vm.linhas.length > 0 && (
        <>
          {/* o visual da Área do Cliente (30/11/2026: "copia o faturamento da área do cliente"): os números grandes, o gráfico
              mês a mês e os maiores clientes; a tabela de todos continua embaixo */}
          <div className="fsf-numeros">
            <div className="fsf-numero fsf-numero-principal">
              <span className="fsf-sobre">Faturamento · {vm.rotuloDoPeriodo}</span>
              <span className="fsf-valor">R$ {brl(vm.totalGeral)}</span>
              <span className="hint">{vm.linhas.length + (vm.linhas.length === 1 ? ' cliente' : ' clientes')}</span>
            </div>
            {vm.numeros.ultimo && (
              <div className="fsf-numero">
                <span className="fsf-sobre">{vm.numeros.ultimo.rotulo}</span>
                <span className="fsf-valor">R$ {brl(vm.numeros.ultimo.valor)}</span>
                <span className="hint">{vm.numeros.ultimo.anterior ? <><Variacao pct={vm.numeros.ultimo.variacao} /> sobre {vm.numeros.ultimo.anterior}</> : 'o único mês com dado'}</span>
              </div>
            )}
            <div className="fsf-numero">
              <span className="fsf-sobre">Clientes que faturaram</span>
              <span className="fsf-valor">{vm.numeros.clientes}</span>
              <span className="hint">no período</span>
            </div>
          </div>
          <div className="fsf-dupla">
            <section className="card fsf-cartao">
              <div className="card-head">
                <h3>Faturamento por mês</h3>
                {vm.grafico.foco && <span className="fsf-foco" aria-live="polite"><span>{vm.grafico.foco.rotulo} · {vm.grafico.foco.clientes} {vm.grafico.foco.clientes === 1 ? 'cliente' : 'clientes'}</span><b>{vm.grafico.foco.valor}</b></span>}
              </div>
              <div className="fsf-grafico" style={{ ['--fsf-n' as string]: vm.grafico.colunas.length }} onMouseLeave={() => vm.focar(null)}>
                <div className="fsf-eixo" aria-hidden="true">{vm.grafico.eixo.map(l => <span key={l.valor} style={{ bottom: l.posicao + '%' }}>{l.valor}</span>)}</div>
                <div className="fsf-plot">
                  {vm.grafico.eixo.map(l => <span key={l.valor} className={'fsf-grade' + (l.posicao ? '' : ' base')} style={{ bottom: l.posicao + '%' }} aria-hidden="true" />)}
                  <div className="fsf-colunas" role="group" aria-label="O faturamento de cada mês do período">
                    {vm.grafico.colunas.map(c => (
                      <button key={c.chave} type="button" aria-label={c.aria} aria-pressed={c.foco} className={'fsf-coluna' + (c.foco ? ' escolhida' : '')}
                        onMouseEnter={() => vm.focar(c.chave)} onFocus={() => vm.focar(c.chave)} onClick={() => vm.focar(c.chave)}>
                        {c.vazia ? <span className="fsf-barra vazia" /> : <span className="fsf-barra" style={{ height: c.altura + '%' }}>{c.foco && <span className="fsf-barra-valor">{c.valor}</span>}</span>}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="fsf-meses" aria-hidden="true">{vm.grafico.colunas.map(c => <span key={c.chave} className={c.foco ? 'escolhida' : ''}>{c.rotulo}</span>)}</div>
              </div>
            </section>
            <section className="card fsf-cartao">
              <div className="card-head"><h3>Maiores clientes</h3></div>
              <ol className="fsf-ranking">
                {vm.ranking.itens.map(x => (
                  <li key={x.chave}>
                    <button type="button" className="fsf-ranking-topo" onClick={() => vm.abrir(x.codigo)} title={'Ver o faturamento detalhado de ' + x.nome}>
                      <span className="fsf-ranking-nome"><b>{x.nome}</b><span className="hint">{x.detalhe}</span></span>
                      <span className="fsf-ranking-num"><b>{x.valor}</b></span>
                    </button>
                    <span className="fsf-ranking-barra" aria-hidden="true"><span style={{ width: x.largura + '%' }} /></span>
                  </li>
                ))}
                {vm.ranking.fim && (
                  <li className="fsf-ranking-fim">
                    <span className="fsf-ranking-topo"><span className="fsf-ranking-nome"><span className="hint">{vm.ranking.fim.texto}</span></span><span className="fsf-ranking-num"><b>{vm.ranking.fim.valor}</b></span></span>
                  </li>
                )}
              </ol>
            </section>
          </div>
        </>
      )}
      {vm.carregando ? <Esqueleto linhas={8} numeros={4} /> : !vm.linhas.length ? (
        <section className="card fs-fat-cartao">
          <Vazio icone="dinheiro" titulo="Nenhum faturamento no período" texto={vm.soComDado ? 'Nenhum cliente com as saídas do SIEG nestes meses. Desligue "Só com faturamento" para ver todos.' : 'Nenhum cliente com essa busca.'} />
        </section>
      ) : (
        <section className="card fs-fat-cartao">
          {/* a tabela num cartão (30/10/2026, o visual novo do Fiscal): o título com quantos clientes e a legenda em cima */}
          <div className="fs-fat-topo">
            <h3 className="fs-fat-titulo">Clientes<span className="fs-conta">{vm.linhas.length}</span></h3>
            <span className="fs-fat-legenda">Valores em R$ · {vm.rotuloDoPeriodo} · clique no cliente para o detalhe</span>
          </div>
          <div className="table-wrap faturamento-tabela fs-fat-tabela">
            <table className="table-compact">
              <thead>
                <tr>
                  <th className="fat-fixa fat-fixa-cod">Cód.</th><th className="fat-fixa fat-fixa-nome">Cliente</th>
                  <th className="num fat-col-total">Total</th><th className="num" title="O último mês com dado contra o anterior">Variação</th>
                  {vm.competencias.map(c => <th key={c.chave} className={'num' + (c.chave === vm.competencia ? ' fs-fat-mes' : '')}>{c.rotulo}</th>)}
                </tr>
              </thead>
              <tbody>
                {vm.linhas.map(l => (
                  <tr key={l.codigo} className="fat-linha" onClick={() => vm.abrir(l.codigo)} title={'Ver o faturamento detalhado de ' + l.nome}>
                    <td className="num fat-fixa fat-fixa-cod fs-fat-cod">{l.codigo}</td>
                    <td className="faturamento-nome fat-fixa fat-fixa-nome">
                      <button type="button" className="fat-nome-btn" onClick={ev => { ev.stopPropagation(); vm.abrir(l.codigo); }}>{l.nome}</button>
                      {l.regime && <span className="fat-regime">{l.regime}</span>}
                    </td>
                    <td className="num fat-col-total"><b>{brl(l.total)}</b></td>
                    <td className="num"><Variacao pct={l.variacao} titulo="O último mês com dado contra o anterior" /></td>
                    {vm.competencias.map(c => {
                      const v = l.meses[c.chave];
                      return <td key={c.chave} className={'num' + (c.chave === vm.competencia ? ' fs-fat-mes' : '') + (v ? '' : ' fs-fat-sem')} title={v ? 'Fonte: ' + vm.fonteDaCelula(v.fonte) : 'Sem dado neste mês'}>{v ? brl(v.valor) : '—'}{v && v.fonte === 'Receita' && <span className="fs-fat-receita" aria-label="pela Receita"> •</span>}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="fat-fixa fat-fixa-cod" /><td className="fat-fixa fat-fixa-nome"><b>Total ({vm.linhas.length} {vm.linhas.length === 1 ? 'cliente' : 'clientes'})</b></td>
                  <td className="num fat-col-total"><b>{brl(vm.totalGeral)}</b></td><td />
                  {vm.competencias.map(c => <td key={c.chave} className={'num' + (c.chave === vm.competencia ? ' fs-fat-mes' : '')}><b>{brl(c.total)}</b></td>)}
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}
      {vm.aberto && <JanelaDoFaturamento cliente={vm.aberto} competencias={vm.competenciasDoPeriodo} rotuloDoPeriodo={vm.rotuloDoPeriodo} anual={vm.periodo === 'ano'} fechar={vm.fechar} />}
    </section>
  );
}
