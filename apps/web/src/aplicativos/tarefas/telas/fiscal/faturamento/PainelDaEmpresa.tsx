// O faturamento de uma empresa no visual da Área do Cliente (30/11/2026: "a pessoa seleciona a empresa e vê só da empresa,
// assim como na área do cliente"; era a janela do detalhe, de 22/10/2026). De cima para baixo: quem é e de onde vêm os
// números; os números grandes; o gráfico do período (clicar no mês escolhe as notas dele) com o mix NF-e × NFC-e; a Receita
// (PGDAS-D) contra as notas; as notas do mês por comprador ou por CFOP; e as despesas do mês pelo balancete do Contábil.
import { Esqueleto, Icone, Segmentado, Variacao } from '@nads/ui';
import { VerANota } from '../partes/VerANota';
import { useDetalheDoFaturamento } from './useDetalheDoFaturamento';

const brl = (n: number | null | undefined) => (n == null ? '' : n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export function PainelDaEmpresa({ cliente, competencias, rotuloDoPeriodo, mesEscolhido }: {
  cliente: { codigo: number; nome: string; regime: string }; competencias: readonly string[]; rotuloDoPeriodo: string;
  /** o mês da barra de cima: abre em destaque, com as notas dele */
  mesEscolhido: string;
}) {
  const vm = useDetalheDoFaturamento(cliente.codigo, cliente.nome, competencias, false, cliente.regime, mesEscolhido);
  const g = vm.grafico;
  if (vm.carregando) return <Esqueleto linhas={6} numeros={4} />;
  return (
    <>
      {vm.vendo && <VerANota nota={vm.vendo} codigo={cliente.codigo} competencia={vm.mes?.competencia} fechar={vm.fecharNota} />}
      <div className="fsf-cabeca">
        <span className="fsf-cabeca-cod num">{cliente.codigo}</span>
        <div className="fsf-cabeca-nome">
          <h2>{cliente.nome}</h2>
          <p className="fsf-cabeca-fichas">
            <span className="badge badge-neutral">{cliente.regime || 'Sem regime'}</span>
            <span className="badge badge-neutral">{rotuloDoPeriodo}</span>
            <span className="hint">{vm.semBackup ? 'O backup do Alterdata não abriu: confira a internet e abra a empresa de novo' : vm.fontes ? 'Fonte: ' + vm.fontes : ''}</span>
          </p>
        </div>
      </div>

      <div className="fsf-numeros fsf-numeros-4">
        <div className="fsf-numero fsf-numero-principal">
          <span className="fsf-sobre">Faturado no período</span>
          <span className="fsf-valor">R$ {brl(vm.numeros.total)}</span>
          <span className="hint">{vm.numeros.mesesComDado + (vm.numeros.mesesComDado === 1 ? ' mês com dado' : ' meses com dado')} · média R$ {brl(vm.numeros.media)}</span>
        </div>
        {vm.numeros.ultimo && (
          <div className="fsf-numero">
            <span className="fsf-sobre">{vm.numeros.ultimo.rotulo}</span>
            <span className="fsf-valor">R$ {brl(vm.numeros.ultimo.valor)}</span>
            <span className="hint">{vm.numeros.ultimo.anterior ? <><Variacao pct={vm.numeros.ultimo.variacao} /> sobre {vm.numeros.ultimo.anterior}</> : 'o último mês com dado'}{vm.numeros.ultimo.fonte && ' · ' + vm.numeros.ultimo.fonte}</span>
          </div>
        )}
        <div className="fsf-numero">
          <span className="fsf-sobre">Notas no SIEG</span>
          <span className="fsf-valor">{vm.numeros.notas.toLocaleString('pt-BR')}</span>
          <span className="hint">ticket médio R$ {brl(vm.numeros.ticket)}</span>
        </div>
        <div className="fsf-numero">
          <span className="fsf-sobre">Maior mês</span>
          <span className="fsf-valor">{vm.numeros.maior ? 'R$ ' + brl(vm.numeros.maior.valor) : '—'}</span>
          <span className="hint">{vm.numeros.maior?.rotulo || ' '}</span>
        </div>
      </div>

      <section className="card fsf-cartao">
        <div className="card-head">
          <h3>Faturamento por mês</h3>
          {g.foco && <span className="fsf-foco" aria-live="polite"><span>{g.foco.rotulo}</span><b>{g.foco.valor}</b></span>}
        </div>
        <div className="fsf-grafico" style={{ ['--fsf-n' as string]: g.colunas.length }}>
          <div className="fsf-eixo" aria-hidden="true">{g.eixo.map(l => <span key={l.valor} style={{ bottom: l.posicao + '%' }}>{l.valor}</span>)}</div>
          <div className="fsf-plot">
            {g.eixo.map(l => <span key={l.valor} className={'fsf-grade' + (l.posicao ? '' : ' base')} style={{ bottom: l.posicao + '%' }} aria-hidden="true" />)}
            <div className="fsf-colunas" role="group" aria-label="O faturamento de cada mês. Clique num mês para ver as notas dele">
              {g.colunas.map(c => (
                <button key={c.chave} type="button" aria-label={c.aria} aria-pressed={c.foco} disabled={c.vazia} className={'fsf-coluna' + (c.foco ? ' escolhida' : '')} onClick={() => vm.escolher(c.chave)}>
                  {c.vazia ? <span className="fsf-barra vazia" /> : <span className="fsf-barra" style={{ height: c.altura + '%' }}>{c.foco && <span className="fsf-barra-valor">{c.valor}</span>}</span>}
                </button>
              ))}
            </div>
          </div>
          <div className="fsf-meses" aria-hidden="true">{g.colunas.map(c => <span key={c.chave} className={c.foco ? 'escolhida' : ''}>{c.rotulo}</span>)}</div>
        </div>
        <div className="fs-mix fsf-mix" aria-label="NF-e e NFC-e no período, pelo SIEG">
          <span className="fs-mix-barra" aria-hidden="true">
            <span className="fs-mix-nfe" style={{ width: vm.numeros.mix.pctNfe + '%' }} />
            <span className="fs-mix-nfce" style={{ width: vm.numeros.mix.pctNfce + '%' }} />
          </span>
          <span className="fs-mix-item fraco">Notas no SIEG</span>
          <span className="fs-mix-item"><i className="fs-mix-nfe" /><b>NF-e</b> {vm.numeros.mix.pctNfe}% · R$ {brl(vm.numeros.mix.nfe)}</span>
          <span className="fs-mix-item"><i className="fs-mix-nfce" /><b>NFC-e</b> {vm.numeros.mix.pctNfce}% · R$ {brl(vm.numeros.mix.nfce)}</span>
        </div>
      </section>

      {vm.receita && (
        <section className="card fsf-cartao">
          <div className="card-head"><h3>Na Receita (PGDAS-D)</h3><span className="hint">{vm.receita.consultado}</span></div>
          <div className="table-wrap">
            <table className="table-compact">
              <thead><tr><th>Mês</th><th className="num">Receita declarada</th><th className="num">Notas no SIEG</th><th className="num">Diferença</th></tr></thead>
              <tbody>
                {vm.receita.linhas.map(l => (
                  <tr key={l.competencia}>
                    <td>{l.rotulo}</td>
                    <td className="num">{l.receita == null ? '—' : brl(l.receita)}</td>
                    <td className="num">{l.notas == null ? '—' : brl(l.notas)}</td>
                    <td className="num">{l.diferenca == null ? '—' : brl(l.diferenca)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card fsf-cartao fat-notas">
        <div className="card-head">
          <h3>{vm.mes ? 'As notas de ' + vm.mes.rotulo : 'As notas do mês'}</h3>
          {vm.resumo && <span className="hint">{vm.resumo.quantidade} {vm.resumo.quantidade === 1 ? 'nota' : 'notas'}{vm.resumo.canceladas ? ', ' + vm.resumo.canceladas + (vm.resumo.canceladas === 1 ? ' cancelada' : ' canceladas') + ' fora da conta' : ''}</span>}
        </div>
        <div className="fsf-corpo">
          {!vm.mes ? <p className="fraco">Nenhum mês com faturamento no período.</p>
            : vm.carregandoNotas ? <p className="fraco">Lendo as notas…</p>
            : !vm.resumo ? <p className="fraco">As notas deste mês ainda não foram baixadas. Em Fiscal › SIEG, abra a empresa e use o Baixar XMLs do SIEG para ver as notas aqui.</p>
            : (
              <>
                <div className="fat-notas-barra">
                  <Segmentado valor={vm.modo} onMudar={vm.setModo} opcoes={[{ valor: 'comprador', rotulo: 'Por comprador' }, { valor: 'cfop', rotulo: 'Por CFOP' }]} />
                  <label className="busca-curta">
                    <Icone nome="search" width={16} height={16} />
                    <input type="text" placeholder={vm.modo === 'comprador' ? 'Comprador, CNPJ ou nº da nota' : 'CFOP ou nº da nota'} aria-label="Procurar nas notas do mês" value={vm.busca} onChange={ev => vm.setBusca(ev.target.value)} />
                  </label>
                  <span className="fraco">{vm.busca ? vm.gruposAchados + ' de ' + vm.totalDeGrupos : vm.totalDeGrupos} {vm.modo === 'comprador' ? (vm.totalDeGrupos === 1 ? 'comprador' : 'compradores') : 'CFOPs'}</span>
                </div>
                {!vm.grupos.length ? <p className="fraco">Nada com essa busca.</p> : (
                  <div className="fat-grupos">
                    {vm.grupos.map(x => (
                      <div key={x.chave} className={'fat-grupo' + (x.aberto ? ' aberto' : '')}>
                        <button type="button" className="fat-grupo-linha" aria-expanded={x.aberto} onClick={() => vm.abrirGrupo(x.chave)}>
                          <Icone nome={x.aberto ? 'caretDown' : 'chevronRight'} width={14} height={14} />
                          <span className="fat-grupo-nome" title={x.rotulo}>{x.rotulo}{x.doc && <span className="fraco num"> · {x.doc}</span>}</span>
                          <span className="fraco">{x.notas.length} {x.notas.length === 1 ? 'nota' : 'notas'} · {x.pct.toLocaleString('pt-BR')}%</span>
                          <b className="num">{brl(x.valor)}</b>
                          <span className="fat-grupo-barra" aria-hidden="true"><span style={{ width: x.barra + '%' }} /></span>
                        </button>
                        {x.aberto && (
                          <div className="table-wrap fat-grupo-notas">
                            <table className="table-compact">
                              <thead><tr><th>Nota</th><th>Data</th>{vm.modo === 'cfop' && <th>Para</th>}<th className="num">{vm.modo === 'cfop' ? 'Valor no CFOP' : 'Valor'}</th><th aria-label="Ver a nota" /></tr></thead>
                              <tbody>
                                {x.notas.map(n => (
                                  <tr key={n.chave} className="fat-nota" onClick={() => vm.verNota(n.chave)}>
                                    <td><b>{n.titulo}</b></td><td className="num">{n.data}</td>{vm.modo === 'cfop' && <td className="wrap">{n.para}</td>}
                                    <td className="num">{brl(n.valor)}</td>
                                    <td className="nf-direita"><button type="button" className="btn btn-ghost btn-sm" title="Ver a nota (e a nota original)" onClick={ev => { ev.stopPropagation(); vm.verNota(n.chave); }}><Icone nome="olho" width={14} height={14} />Ver</button></td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {vm.faltam > 0 && <button type="button" className="btn btn-outline fat-mais" onClick={vm.mostrarMais}>Mostrar mais {Math.min(30, vm.faltam)} (faltam {vm.faltam})</button>}
              </>
            )}
        </div>
      </section>

      {vm.mes && (
        <section className="card fsf-cartao fat-detalhe-despesas">
          <div className="card-head"><h3>Despesas de {vm.mes.rotulo}</h3>{vm.despesas && <span className="hint">R$ {brl(vm.despesas.total)}</span>}</div>
          <div className="fsf-corpo">
            {(vm.despesas?.destaques.length || vm.guiaFgts) ? (
              <div className="fat-destaques">
                {vm.guiaFgts && <div className="fat-destaque"><span className="fraco">Guia do FGTS</span><b className="num">R$ {vm.guiaFgts.valor}</b>{vm.guiaFgts.vencimento && <span className="fraco">vence {vm.guiaFgts.vencimento}</span>}</div>}
                {vm.despesas?.destaques.map(x => <div key={x.rotulo} className="fat-destaque"><span className="fraco">{x.rotulo}</span><b className="num">R$ {brl(x.valor)}</b></div>)}
              </div>
            ) : null}
            {!vm.temDinamico ? <p className="fraco">O balancete dinâmico desta empresa ainda não foi importado no Contábil (na etapa Clientes da rotina). Com ele, aparecem aqui as despesas do mês: água, energia, aluguel, salários, FGTS e as outras.</p>
              : !vm.despesas ? <p className="fraco">O balancete dinâmico importado não tem {vm.mes.rotulo}. Importe o mais novo no Contábil.</p>
              : !vm.despesas.contas.length ? <p className="fraco">Nenhuma despesa lançada no mês.</p>
              : (
                <ol className="fsf-ranking">
                  {vm.despesas.contas.map(c => (
                    <li key={c.codigo}>
                      <span className="fsf-ranking-topo"><span className="fsf-ranking-nome"><b title={c.classificacao + ' · ' + c.descricao}>{c.descricao}</b></span><span className="fsf-ranking-num"><b>R$ {brl(c.valor)}</b></span></span>
                      <span className="fsf-ranking-barra" aria-hidden="true"><span style={{ width: Math.max(2, c.pct) + '%' }} /></span>
                    </li>
                  ))}
                  {vm.despesas.outras > 0 && <li className="fsf-ranking-fim"><span className="hint">e mais {vm.despesas.outras} contas</span></li>}
                </ol>
              )}
          </div>
        </section>
      )}
    </>
  );
}
