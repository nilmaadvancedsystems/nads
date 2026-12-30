// LCDPR › Lançamentos (o "Importar e conferir" do lcdpr.html) no desenho do nads: sem lançamento, o vazio com o escolher
// os relatórios do SIEG; com eles, o resumo com a barra ("dá pra exportar?") e o Baixar planilha .xls, a barra (Todos /
// Só REVISAR, a seleção com o Classificar como, a busca e importar mais), a lista (a
// categoria muda na própria linha; clicar na linha abre o lançamento) e os arquivos lidos no mês, com o Desfazer.
// Desde 11/11/2026: no topo, o mês (a situação e quando foi salvo), o "Puxar do SIEG" e o "Novo lançamento" (a janela no
// jeito do Alterdata); na lista, a conta de pagamento de cada linha (o Caixa ou um banco) e o "Pagar com" da seleção; e
// a lupa no documento abre a DANFE idêntica à original (o PDF desenhado do XML que o robô traz; o CT-e, no espelho).
import { Alerta, CampoArquivos, Icone, MenuSuspenso, Segmentado, Vazio } from '@nads/ui';
import { VerANota } from '../../fiscal/partes/VerANota';
import { useListaAosPoucos } from '../../../../../comum/useListaAosPoucos';
import { AnoDoLcdpr } from './AnoDoLcdpr';
import { BiparNotas } from './BiparNotas';
import { ConferirPapeis } from './ConferirPapeis';
import { JanelaDoLancamento } from './JanelaDoLancamento';
import { LinhaDoLancamento, useAcoesDaLinha } from './LinhaDoLancamento';
import { useLancamentosLcdpr } from './useLancamentosLcdpr';


const ACEITA = '.xlsx,.xls';

export function LancamentosLcdpr({ abrirMes }: { abrirMes: (mes: string) => void }) {
  const vm = useLancamentosLcdpr();
  const acoes = useAcoesDaLinha(vm);
  const lista = useListaAosPoucos(vm.linhas.length);
  return (
    <>
      {vm.aberto !== null && <JanelaDoLancamento key={vm.aberto} id={vm.aberto} fechar={vm.fechar} inicial={vm.rascunhoInicial} rascunhoDe={vm.rascunhoAberto ?? undefined} />}
      {vm.bipando && <BiparNotas fechar={vm.fecharBipar} />}
      {vm.conferindoPapeis && <ConferirPapeis fechar={vm.fecharPapeis} />}
      {vm.vendo && <VerANota nota={vm.vendo.nota} codigo={vm.empresa} competencia={vm.vendo.competencia} fechar={vm.fecharNota} />}
      {vm.desfazer && (
        <Alerta tom="ok" titulo={vm.desfazer.titulo} onFechar={vm.esquecerDesfazer}>
          <div className="btn-row"><button type="button" className="btn" onClick={vm.voltarDesfeito}><Icone nome="girar" />Desfazer</button></div>
        </Alerta>
      )}
      {vm.erro && <p className="registro-dica registro-dica-erro nf-exemplos"><Icone nome="alert" />{vm.erro}</p>}

      <div className="lcdpr-mes">
        <span className="fgts-robo-linha">
          <span className={'bolinha-sit ' + vm.situacao.classe} aria-hidden="true" />
          <b>{vm.competencia}</b> · {vm.situacao.rotulo}{vm.situacao.baixada ? ' · ' + vm.situacao.baixada : ''}
        </span>
        {vm.meses.map(m => (
          <span key={m.mes} className="lcdpr-mes-chip" title={m.situacao}><span className={'bolinha-sit ' + m.classe} aria-hidden="true" />{m.rotulo}</span>
        ))}
        {vm.salvo && <span className="hint">{vm.salvo}</span>}
        <span className="tarefas-barra-espaco" />
        {vm.sieg.baixando ? (
          <span className="lcdpr-sieg-andamento" role="status" title={vm.sieg.andamento}>
            <span className="btn-spinner" aria-hidden="true" />
            <span className="lcdpr-sieg-passo">{vm.sieg.andamento}</span>
            {vm.sieg.pct !== null && <b className="num">{vm.sieg.pct}%</b>}
            <span className="lcdpr-sieg-barra" aria-hidden="true"><span style={{ width: (vm.sieg.pct ?? 6) + '%' }} /></span>
          </span>
        ) : vm.sieg.baixadasEm && vm.carregada && !vm.erro ? (
          <MenuSuspenso rotulo="Puxar do SIEG" titulo={'As notas do mês, baixadas pelo robô em ' + vm.sieg.baixadasEm} className="btn btn-outline" largura={300} itens={[
            { rotulo: 'Usar as notas já baixadas (' + vm.sieg.baixadasEm + ')', icone: 'fileDown', onClick: () => void vm.puxarDoSieg() },
            { rotulo: 'Baixar de novo do SIEG', icone: 'girar', onClick: () => void vm.puxarDoSieg(true) },
          ]} />
        ) : (
          <button type="button" className="btn btn-outline" disabled={!vm.carregada || !!vm.erro || vm.sieg.baixando} title={vm.sieg.motivo || 'O robô baixa as notas e os CT-e do mês no SIEG'} onClick={() => void vm.puxarDoSieg()}>
            <Icone nome="fileDown" />Puxar do SIEG
          </button>
        )}
        <button type="button" className="btn btn-outline" disabled={!vm.carregada || !!vm.erro} onClick={vm.abrirBipar} title="Com a nota na mão: leia o código de barras e marque o dia e o banco em que foi paga"><Icone nome="codigoBarras" />Bipar notas</button>
        <button type="button" className="btn btn-outline" disabled={!vm.carregada || !!vm.erro} onClick={vm.abrirPapeis} title="O PDF que a impressora digitalizou: o nads lê cada página, confronta com as notas do SIEG e mostra a página para marcar o dia e o banco"><Icone nome="fileSearch" />Conferir papéis</button>
        <button type="button" className="btn btn-primary" disabled={!vm.carregada || !!vm.erro} onClick={vm.novoLancamento}><Icone nome="plus" />Novo lançamento</button>
      </div>

      <AnoDoLcdpr abrirMes={abrirMes} />

      {vm.rascunhos.length > 0 && (
        <section className="card fgts-resumo">
          <div className="fgts-resumo-topo">
            <div className="fgts-resumo-titulo">
              <h3>Rascunhos</h3>
              <span className="hint">lançamentos começados à mão: ficam salvos enquanto você escreve e só entram no mês quando você clica em Salvar</span>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table-compact">
              <thead><tr><th>Fornecedor</th><th>Documento</th><th>Data</th><th className="num">Valor</th><th>Salvo em</th><th aria-label="Ações" /></tr></thead>
              <tbody>
                {vm.rascunhos.map(r => (
                  <tr key={r.id}>
                    <td><b>{r.fornecedor}</b></td>
                    <td>{r.documento || <span className="fraco">—</span>}</td>
                    <td>{r.data || <span className="fraco">—</span>}</td>
                    <td className="num">{r.valor || <span className="fraco">—</span>}</td>
                    <td>{r.salvoEm}</td>
                    <td className="fc-acao">
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => vm.abrirRascunho(r.id)}>Continuar</button>{' '}
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void vm.descartarRascunho(r.id)}>Descartar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {/* o mês que não abriu não é um mês vazio: fica só o erro de cima */}
      {vm.total === 0 && vm.erro && !vm.carregada ? null : vm.total === 0 ? (
        <div className="gh-blank">
          <Icone nome="fileUp" />
          <h4>Nenhum lançamento ainda</h4>
          <p>Puxe as notas do mês do SIEG, faça um lançamento à mão ou importe o Relatório de Detalhamento de Produtos e o de CT-e (.xlsx). Os lançamentos ficam salvos no mês.</p>
          <p className="cad-botoes">
            <CampoArquivos id="lcdpr-relatorios" aceitar={ACEITA} desabilitado={!vm.carregada || !!vm.lendo || !!vm.erro} onEscolher={fs => void vm.importar(fs)}
              rotulo={vm.lendo || (vm.carregada ? 'Escolher os relatórios do SIEG' : 'Carregando as regras…')} />
          </p>
        </div>
      ) : (
        <>
          <section className="card fgts-resumo">
            <div className="fgts-resumo-topo">
              <div className="fgts-resumo-titulo">
                <h3>Lançamentos do LCDPR</h3>
                <span className="hint"><b className="num">{vm.classificados}</b> de <b className="num">{vm.total}</b> classificados · {vm.valor} · <b className="num">{vm.pagos}</b> com o pagamento marcado</span>
              </div>
              <span className="fgts-robo-linha">
                <span className={'bolinha-sit ' + (vm.revisar ? 'parada' : 'concluida')} aria-hidden="true" />
                {vm.revisar ? <>Faltam <b>{vm.revisar}</b> para revisar antes de baixar</> : 'Tudo classificado: pode baixar a planilha'}
              </span>
              <button type="button" className={'btn ' + (vm.pronto ? 'btn-primary' : 'btn-outline')} disabled={!vm.carregada} onClick={() => void vm.baixar()}>
                <Icone nome="download" />Baixar planilha .xls
              </button>
            </div>
            <span className="tarefas-barra fgts-barra" role="img" aria-label={vm.classificados + ' de ' + vm.total + ' lançamentos classificados'}>
              <span style={{ width: vm.pct + '%' }} />
            </span>
          </section>

          <div className="tarefas-barra-topo">
            <Segmentado valor={vm.soRevisar ? 'revisar' : 'todos'} onMudar={v => { if ((v === 'revisar') !== vm.soRevisar) vm.alternarRevisar(); }}
              opcoes={[{ valor: 'todos', rotulo: 'Todos' }, { valor: 'revisar', rotulo: 'Só REVISAR · ' + vm.revisar }]} />
            {vm.selecionados > 0 ? (
              <>
                <span className="tarefas-contador"><Icone nome="check" /><b>{vm.selecionados}</b> selecionada(s)</span>
                <MenuSuspenso rotulo="Classificar como" titulo="A categoria para os selecionados" className="btn btn-primary" largura={320}
                  itens={vm.categorias.map(c => ({ rotulo: c, onClick: () => vm.classificarSelecao(c) }))} />
                <MenuSuspenso rotulo="Pagar com" titulo="A conta de pagamento (Conta Credora) dos selecionados" className="btn btn-outline" largura={280}
                  itens={vm.contas.map(c => ({ rotulo: c.rotulo, onClick: () => vm.pagarSelecaoCom(c.valor) }))} />
                <button type="button" className="btn btn-ghost" onClick={vm.limparSelecao}>Limpar seleção</button>
              </>
            ) : (
              <MenuSuspenso rotulo="Selecionar" titulo="Selecionar" itens={[
                { rotulo: 'Todas as REVISAR', icone: 'alert', onClick: vm.marcarRevisar },
                { rotulo: 'Todas as visíveis', icone: 'checklist', onClick: () => vm.marcarVisiveis(true) },
              ]} />
            )}
            <span className="tarefas-barra-espaco" />
            {vm.anosAnteriores.corrigir > 0 && (
              <button type="button" className="btn btn-outline" onClick={vm.usarContaDosAnosAnteriores}
                title={'Lançamentos de fornecedores que o escritório sempre lançou em outra conta no LCDPR do Alterdata (o backup). O que foi escolhido à mão fica.'}>
                <Icone nome="girar" />Conta do Alterdata · {vm.anosAnteriores.corrigir}
              </button>
            )}
            {vm.bancos.length > 1 && (
              // o filtro por banco (17/12/2026), com multisseleção: o menu fica aberto enquanto marca; nenhum marcado, todos
              <MenuSuspenso rotulo={vm.bancosMarcados ? 'Banco · ' + vm.bancosMarcados : 'Banco'} icone="landmark" titulo="Filtrar pela conta de pagamento"
                className={'btn ' + (vm.bancosMarcados ? 'btn-primary' : 'btn-outline')} largura={320} direita conteudo={() => (
                  <>
                    <button type="button" className="popover-item" role="menuitemcheckbox" aria-checked={!vm.bancosMarcados} onClick={vm.todosOsBancos}>
                      <span className="popover-marca">{!vm.bancosMarcados && <Icone nome="check" />}</span>
                      <span className="popover-texto">Todos os bancos</span>
                    </button>
                    <hr className="popover-sep" />
                    {vm.bancos.map(b => (
                      <button key={b.valor} type="button" className="popover-item" role="menuitemcheckbox" aria-checked={b.marcado} title={b.quantos + ' lançamento(s) · ' + b.soma}
                        onClick={() => vm.alternarBanco(b.valor)}>
                        <span className="popover-marca">{b.marcado && <Icone nome="check" />}</span>
                        <span className="popover-texto">{b.rotulo}</span>
                        <span className="popover-dica">{b.quantos}</span>
                      </button>
                    ))}
                  </>
                )} />
            )}
            <label className="busca-curta">
              <Icone nome="search" />
              <input type="text" placeholder="Fornecedor, documento, histórico" aria-label="Buscar por fornecedor, documento, histórico ou produto" value={vm.busca}
                onChange={e => vm.setBusca(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') vm.setBusca(''); }} />
            </label>
            <CampoArquivos id="lcdpr-mais" compacto aceitar={ACEITA} desabilitado={!vm.carregada || !!vm.lendo || !!vm.erro} onEscolher={fs => void vm.importar(fs)}
              rotulo="Importar mais relatórios do SIEG" />
          </div>
          {vm.lendo && <p className="registro-dica nf-exemplos"><Icone nome="clock" />{vm.lendo}</p>}

          <div className="table-wrap lcdpr-tabela">
            <table className="cad-lista lcdpr-lancamentos">
              {/* as larguras fixas (12/11/2026: "essa lista não pode ficar assim tendo que arrastar pro lado"): o fornecedor
                  fica com o que sobra e corta com "…" */}
              <colgroup>
                <col className="c-marca" /><col className="c-situacao" /><col className="c-categoria" /><col className="c-conta" />
                {vm.varios && <col className="c-mes" />}<col className="c-data" /><col /><col className="c-documento" /><col className="c-valor" />
              </colgroup>
              <thead>
                <tr>
                  <th className="lcdpr-marca"><input type="checkbox" checked={vm.todosVisiveisMarcados} onChange={e => vm.marcarVisiveis(e.target.checked)} aria-label="Selecionar os visíveis" /></th>
                  <th>Situação</th><th>Categoria</th><th>Pago com</th>{vm.varios && <th>Mês</th>}<th>Data</th><th>Fornecedor</th><th>Documento</th><th className="num">Valor</th>
                </tr>
              </thead>
              <tbody>
                {vm.linhas.slice(0, lista.quantas).map(l => <LinhaDoLancamento key={l.id} l={l} varios={vm.varios} categorias={vm.categorias} contas={vm.contas} acoes={acoes} />)}
                {lista.quantas < vm.linhas.length && <tr ref={lista.fim}><td colSpan={vm.varios ? 9 : 8} className="fraco">Carregando mais…</td></tr>}
                {!vm.linhas.length && <tr><td colSpan={vm.varios ? 9 : 8}><Vazio compacto texto="Nenhum lançamento com isso." /></td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}

      {vm.erroDoAlterdata && <p className="registro-dica registro-dica-erro nf-exemplos"><Icone nome="alert" />{vm.erroDoAlterdata}</p>}

      {vm.importacoes.length > 0 && (
        <div className="card lcdpr-arquivos">
          <div className="card-head"><h3>{vm.varios ? 'Importados nos meses' : 'Importados no mês'}</h3><span className="badge badge-neutral">{vm.importacoes.length}</span></div>
          <div className="table-wrap">
            <table className="cad-lista">
              <thead><tr><th>Arquivo</th><th>Lido em</th><th>Resultado</th><th /></tr></thead>
              <tbody>
                {vm.importacoes.map(i => (
                  <tr key={i.id}>
                    <td>{i.arquivo}</td>
                    <td className="num fraco">{i.em}</td>
                    <td>{i.erro ? <span className="badge badge-bad">{i.erro}</span> : <span className="fraco">{i.resultado}</span>}</td>
                    <td className="num">
                      {i.podeDesfazer ? <button type="button" className="btn btn-danger" onClick={() => void vm.desfazerImportacao(i.id)}>Desfazer</button>
                        : i.desfeita ? <span className="fraco">desfeita</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
