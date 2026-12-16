// Compras Forestry (08/12/2026, o módulo do Fernando: "que ele possa alterar e conferir tipo o LCDPR"), no desenho da lista do
// LCDPR: o mês e a planilha do Aegro em cima; o resumo com a barra, o Conferir as seguras e o Baixar de cada empresa; a lista
// com a conta na própria linha (escolher já confere); clicar na linha abre a nota. Os dados vêm do backup do Alterdata.
import { creditor } from '@nads/core';
import { baixarBytes, CampoArquivos, Esqueleto, Icone, MenuSuspenso, Segmentado, useCarregando, SeletorLeve, Vazio } from '@nads/ui';
import { useListaAosPoucos } from '../../../../../comum/useListaAosPoucos';
import { MenuDeFiltro } from '../../dp/MenuDeFiltro';
import { JanelaDaCompra } from './JanelaDaCompra';
import { useComprasForestry } from './useComprasForestry';
import './comprasForestry.css';

const SELO = { revisar: 'badge-warn', segura: 'badge-neutral', conferida: 'badge-ok', saiu: 'badge-ok', lancada: 'badge-neutral' } as const;

export function ComprasForestry() {
  const vm = useComprasForestry();
  const lista = useListaAosPoucos(vm.linhas.length);
  useCarregando(vm.carregando);
  const baixar = async (e: number) => { const x = await vm.baixar(e); if (x) baixarBytes(x.bytes, x.nome, creditor.TIPO_XLS); };
  const deNovo = async (e: number, saiu: string) => { const x = await vm.baixarDeNovo(e, saiu); if (x) baixarBytes(x.bytes, x.nome, creditor.TIPO_XLS); };
  return (
    <section className="forestry">
      {vm.aberta && <JanelaDaCompra key={vm.aberta.id} compra={vm.aberta} vm={vm} />}
      <div className="lcdpr-mes">
        <MenuSuspenso rotulo={vm.competencia} titulo="O mês das compras" className="btn btn-primary" itens={vm.meses.map(m => ({ rotulo: m.rotulo, marcado: m.marcado, onClick: m.escolher }))} />
        {vm.planilha ? <span className="hint">{vm.planilha.arquivo} · lida em {vm.planilha.quando}</span> : !vm.carregando && <span className="hint">Falta a planilha do Aegro deste mês</span>}
        <span className="tarefas-barra-espaco" />
        <CampoArquivos id="forestry-planilha" compacto={!!vm.planilha} aceitar=".xlsx,.xlsm" desabilitado={vm.carregando || vm.lendo || vm.falhou} onEscolher={fs => void vm.escolherPlanilha([...fs])}
          rotulo={vm.lendo ? 'Lendo…' : vm.planilha ? 'Trocar a planilha do Aegro' : 'Escolher a planilha do Aegro'} />
      </div>
      {vm.exemplos && <p className="hint">Dados de exemplo: o que se escreve fica só nesta aba.</p>}
      {vm.falhou && <p className="registro-dica registro-dica-erro"><Icone nome="alert" />Não deu para ler as compras: confira a internet (ou a permissão do banco) e recarregue.</p>}

      {vm.carregando ? <Esqueleto linhas={8} /> : vm.falhou ? null : vm.semBase || !vm.total ? (
        <div className="gh-blank"><Icone nome="recibo" /><h4>Nenhuma nota de {vm.competencia}</h4><p>O robô traz as notas do backup do Alterdata toda noite, depois de escrituradas no Fiscal.</p></div>
      ) : (
        <>
          <section className="card fgts-resumo">
            <div className="fgts-resumo-topo">
              <div className="fgts-resumo-titulo">
                <h3>Compras das Forestry</h3>
                <span className="hint"><b className="num">{vm.feitas}</b> de <b className="num">{vm.total}</b> conferidas ou lançadas · R$ {vm.valor}</span>
              </div>
              {vm.quantas.segura > 0 && (
                <button type="button" className="btn btn-outline" onClick={vm.conferirSeguras} title="As notas em que o fornecedor e a categoria apontam a conta, sem nada para revisar">
                  <Icone nome="check" />Conferir as {vm.quantas.segura} seguras
                </button>
              )}
              {vm.deNovo.length > 0 && (
                <MenuSuspenso rotulo="Baixar de novo" titulo="As planilhas que já saíram" className="btn btn-outline" largura={420} direita
                  itens={vm.deNovo.map(i => ({ rotulo: i.rotulo, icone: i.saiu ? 'clock' as const : 'girar' as const, onClick: () => void deNovo(i.empresa, i.saiu) }))} />
              )}
              <MenuSuspenso rotulo="Baixar importação" titulo="Só as conferidas, uma planilha por empresa" className="btn btn-primary" largura={420} direita
                itens={vm.importacoes.length ? vm.importacoes.map(i => ({ rotulo: i.rotulo + ' (' + i.quantas + ' · R$ ' + i.valor + ')', icone: 'download' as const, onClick: () => void baixar(i.empresa) }))
                  : [{ rotulo: 'Nenhuma nota conferida para importar', onClick: () => {} }]} />
            </div>
            <span className="tarefas-barra fgts-barra" role="img" aria-label={vm.feitas + ' de ' + vm.total + ' notas conferidas ou lançadas'}><span style={{ width: (vm.feitas / vm.total) * 100 + '%' }} /></span>
          </section>

          <div className="tarefas-barra-topo">
            <Segmentado valor={vm.filtro} onMudar={vm.setFiltro} opcoes={[
              { valor: 'revisar', rotulo: 'Revisar · ' + vm.quantas.revisar }, { valor: 'segura', rotulo: 'Seguras · ' + vm.quantas.segura }, { valor: 'conferida', rotulo: 'Conferidas · ' + vm.quantas.conferida },
              { valor: 'todas', rotulo: 'Todas · ' + vm.quantas.todas }, { valor: 'planilha', rotulo: 'Só na planilha · ' + vm.quantas.planilha },
            ]} />
            {vm.selecionadas > 0 && <button type="button" className="btn btn-primary" onClick={vm.conferirMarcadas}><Icone nome="check" />Conferir {vm.selecionadas}</button>}
            {vm.conferidasMarcadas > 0 && <button type="button" className="btn btn-outline" onClick={vm.desmarcarMarcadas}>Desmarcar {vm.conferidasMarcadas}</button>}
            <span className="tarefas-barra-espaco" />
            {vm.filtro !== 'planilha' && <MenuDeFiltro rotulo="Empresa" valor={vm.empresa} mudar={vm.setEmpresa} opcoes={vm.empresas} todos="Todas" />}
            <label className="busca-curta">
              <Icone nome="search" />
              <input type="text" placeholder="Fornecedor, nota, conta" aria-label="Buscar por fornecedor, nota ou conta" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') vm.setBusca(''); }} />
            </label>
          </div>

          {vm.filtro === 'planilha' ? (
            <div className="table-wrap lcdpr-tabela">
              <table className="cad-lista">
                <thead><tr><th>Empresa</th><th>Fornecedor</th><th>Nota</th><th>Data</th><th>Categoria</th><th>Situação</th><th className="num">Valor</th></tr></thead>
                <tbody>
                  {vm.soNaPlanilha.map(s => <tr key={s.id}><td>{s.empresa}</td><td><span className="lcdpr-corta" title={s.fornecedor}>{s.fornecedor}</span></td><td>{s.documento}</td><td className="num">{s.data}</td><td><span className="lcdpr-corta" title={s.destino}>{s.destino}</span></td><td>{s.situacao}</td><td className="num">{s.valor}</td></tr>)}
                  {!vm.soNaPlanilha.length && <tr><td colSpan={7}><Vazio compacto texto="Nenhuma compra só na planilha." /></td></tr>}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="table-wrap lcdpr-tabela">
              <table className="cad-lista lcdpr-lancamentos forestry-lista">
                <colgroup><col className="c-marca" /><col className="c-emp" /><col className="c-data" /><col /><col className="c-nota" /><col className="c-conta-d" /><col className="c-sit" /><col className="c-valor" /><col className="c-ok" /></colgroup>
                <thead>
                  <tr>
                    <th className="lcdpr-marca"><input type="checkbox" checked={vm.todasMarcadas} onChange={e => vm.marcarTodas(e.target.checked)} aria-label="Selecionar as visíveis" /></th>
                    <th>Emp.</th><th>Data</th><th>Fornecedor</th><th>Nota</th><th>Conta de destino</th><th>Situação</th><th className="num">Valor</th><th>Ok</th>
                  </tr>
                </thead>
                <tbody>
                  {vm.linhas.slice(0, lista.quantas).map(l => (
                    <tr key={l.id} className="linha-abre" tabIndex={0} title="Ver e corrigir a nota" onClick={() => vm.abrir(l.id)} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) vm.abrir(l.id); }}>
                      <td className="lcdpr-marca" onClick={e => e.stopPropagation()}><input type="checkbox" disabled={l.fixa} checked={l.marcada} onChange={() => vm.marcar(l.id)} aria-label={'Selecionar ' + l.fornecedor + ' ' + l.documento} /></td>
                      <td className="num" title={l.nomeDaEmpresa}>{l.empresa}</td>
                      <td className="num">{l.data}</td>
                      <td><span className="lcdpr-fornecedor"><span className="lcdpr-corta" title={l.fornecedor}>{l.fornecedor}</span>{l.destino && <span className="lcdpr-itens" title={[l.destino, l.detalhe].filter(Boolean).join(' · ')}>{l.destino}</span>}</span></td>
                      <td className="num">{l.documento}</td>
                      <td onClick={e => e.stopPropagation()}>
                        {l.fixa ? <span className="lcdpr-corta" title={l.debito}>{l.opcoes[0]?.rotulo || l.debito}</span> : (
                          <SeletorLeve className={'select-compact lanc-sel' + (l.debito ? ' preenchido' : '')} value={l.debito} title={l.porque} aria-label={'Conta de destino de ' + l.fornecedor + ' ' + l.documento}
                            rotulo={l.debito ? l.opcoes.find(o => o.valor === l.debito)?.rotulo || l.debito : '— escolher —'}
                            onChange={e => { if (e.target.value === 'outra') vm.abrir(l.id); else vm.mudarConta(l.id, e.target.value); }}
                            opcoes={() => <>
                              {!l.debito && <option value="">— escolher —</option>}
                              {l.opcoes.map(o => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
                              <option value="outra">Pesquisar outra conta…</option>
                            </>} />
                        )}
                      </td>
                      <td>
                        <span className="lcdpr-fornecedor">
                          <span className="lcdpr-selos"><span className={'badge ' + SELO[l.situacao]}>{l.rotulo}</span>{l.integracao && <span className="badge badge-neutral" title="A integração do Fiscal lança esta nota: ela não vai na planilha de importação">Integração</span>}</span>
                          {l.situacao === 'revisar' && <span className="lcdpr-itens" title={l.motivos}>{l.motivos}</span>}
                        </span>
                      </td>
                      <td className="num">{l.valor}</td>
                      <td onClick={e => e.stopPropagation()}>
                        {!l.fixa && <input type="checkbox" checked={l.conferida} disabled={!l.podeConferir} onChange={() => vm.alternarConferida(l.id)} title={l.podeConferir ? 'Conferida' : 'Falta a conta: abra a nota'} aria-label={'Conferida: ' + l.fornecedor + ' ' + l.documento} />}
                      </td>
                    </tr>
                  ))}
                  {lista.quantas < vm.linhas.length && <tr ref={lista.fim}><td colSpan={9} className="fraco">Carregando mais…</td></tr>}
                  {!vm.linhas.length && <tr><td colSpan={9}><Vazio compacto texto="Nenhuma nota aqui." /></td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
