// As Tarefas e os Documentos do Início novo (o print de My tasks): um cartão por grupo (Atrasadas, Hoje, Amanhã, Esta semana,
// Mais adiante, Sem prazo; nos Documentos, também os Concluídos), cada um com a tabela: a caixinha (concluir), a tarefa, o
// prazo, a situação, a prioridade, o cliente (no lugar de Team) e a pessoa. Qual lista das Tarefas (Minhas, Delegadas por mim,
// Concluídas) vem da barra lateral padrão da casca ("Menu lateral padrão nads!"); a busca, as pílulas e o cliente vêm da busca
// do alto (uma busca só na tela); aqui ficam a prioridade, a pessoa e a planilha. O ViewModel é o da Central
// (useCentralDeTarefas), com os grupos do print e, nos Documentos, todos os documentos delegados juntos.
import { tarefas } from '@nads/core';
import { BotaoIcone, Icone, LogoExcel, MenuSuspenso, Vazio } from '@nads/ui';
import { createPortal } from 'react-dom';
import { useNovidade } from '../../../../../comum/novidades';
import { MenuDeFiltro } from '../../dp/MenuDeFiltro';
import { SeloDaPrioridade, SeloDoStatus } from '../../delegador/partes/SelosDaTarefa';
import { useCentralDeTarefas, type AbaDaCentral } from '../../delegador/useCentralDeTarefas';
import type { PessoaComFoto } from '../useInicioNovo';
import { ClienteDaLinha, DelegadasPorMim, TituloDaLinha } from './DelegadasPorMim';
import { Foto } from './PainelDoInicio';

const TOM: Record<string, 'warn' | 'info' | 'neutral' | 'ok'> = { pendente: 'warn', andamento: 'info', pausada: 'neutral', concluida: 'ok', cancelada: 'neutral' };
export function ListaDoInicio({ documentos = false, lista: qual = 'minhas', busca, filtrar, abrir, comFoto, lugarDosFiltros, lugarDoFim }: {
  documentos?: boolean; lista?: AbaDaCentral; busca: string; filtrar: (t: tarefas.delegadas.TarefaDelegada) => boolean;
  abrir: (id: string) => void; comFoto: (p: { uid: string; nome: string }) => PessoaComFoto;
  /** onde ficam os filtros e a planilha na fileira do alto (13/11/2026: "todos esses elementos em uma linha so"); sem eles, numa barra própria */
  lugarDosFiltros?: HTMLElement | null; lugarDoFim?: HTMLElement | null;
}) {
  const vm = useCentralDeTarefas(qual, { agenda: true, documentos, semDocumentos: !documentos, busca, filtrar });
  // o sino de cobrar (a novidade 'cobrar-tarefa', aprovada para todos em 13/11/2026)
  const cobrarLigado = useNovidade('cobrar-tarefa');
  // com a janela grande da cobrança (16/11/2026), o Cobrada da lista fica só o sino
  const discreta = useNovidade('cobranca-notificada');
  // Delegadas por mim reestruturada, com o Por pessoa (a novidade 'delegadas-por-pessoa'; 23/11/2026)
  const delegadasNovas = useNovidade('delegadas-por-pessoa') && !documentos && vm.aba === 'delegadas';
  // a tarefa da etapa em partes em Minhas tarefas e Concluídas (a novidade 'titulo-da-etapa'; 23/11/2026)
  const emPartes = useNovidade('titulo-da-etapa');
  const organizada = useNovidade('lista-organizada');
  // nas Concluídas, a situação só aparece na cancelada, ao lado do nome
  const semSituacao = organizada && vm.aba === 'concluidas' && !documentos;
  if (delegadasNovas) return <DelegadasPorMim vm={vm} abrir={abrir} comFoto={comFoto} cobrarLigado={cobrarLigado} discreta={discreta} lugarDosFiltros={lugarDosFiltros} lugarDoFim={lugarDoFim} />;
  const filtros = !vm.abaVazia && (
    <>
      <MenuDeFiltro rotulo="Prioridade" valor={vm.prioridade} mudar={vm.setPrioridade} todos="Todas as prioridades" opcoes={vm.opcoesDePrioridade} />
      {vm.pessoas.length > 0 && <MenuDeFiltro rotulo={vm.colunaDaPessoa} valor={vm.quem} mudar={vm.setQuem} todos="Todas as pessoas" opcoes={vm.pessoas} />}
      {vm.algumFiltro && <button type="button" className="btn btn-ghost dp-limpar" onClick={vm.limparFiltros}><Icone nome="x" />Limpar</button>}
    </>
  );
  const planilha = !vm.abaVazia && (
    <MenuSuspenso rotulo={<LogoExcel />} semSeta className="icon-btn" titulo="Exportar a lista" dica="Exportar a lista" direita
      itens={[
        { rotulo: 'Planilha do Excel (.xlsx)', icone: 'relatorio', desabilitado: !vm.podeExportar, onClick: () => vm.exportar('xlsx') },
        { rotulo: 'Texto separado (.csv)', icone: 'relatorio', desabilitado: !vm.podeExportar, onClick: () => vm.exportar('csv') },
      ]} />
  );
  return (
    <section className={'ini-lista' + (organizada ? ' organizada' : '')}>
      {lugarDosFiltros && lugarDoFim ? <>{createPortal(filtros, lugarDosFiltros)}{createPortal(planilha, lugarDoFim)}</> : (
        <div className="tarefas-barra-topo">
          {filtros}
          <span className="tarefas-barra-espaco" />
          {planilha}
        </div>
      )}
      {vm.erro && <p className="registro-dica registro-dica-erro"><Icone nome="alert" />{vm.erro}</p>}
      {!vm.carregando && !vm.temLinhas && (
        <section className="card">
          <Vazio icone={vm.abaVazia ? 'checkCircle' : 'search'} titulo={documentos && vm.abaVazia ? 'Nenhum documento delegado' : vm.vazio.titulo} texto={documentos && vm.abaVazia ? 'Os pedidos de documentos que você recebe ou envia aparecem aqui.' : vm.vazio.texto}>
            {!vm.abaVazia && <button type="button" className="btn btn-outline" onClick={vm.limparFiltros}>Limpar os filtros</button>}
          </Vazio>
        </section>
      )}
      {vm.grupos.map(g => (
        <section key={g.id} className="card ini-grupo">
          {g.rotulo && <div className="card-head"><h3>{g.rotulo}</h3></div>}
          <div className="table-wrap">
            <table className="table-compact ini-tabela">
              <thead>
                <tr><th aria-label="Concluir" /><th>Tarefa</th><th className="col-prazo">Prazo</th>{!semSituacao && <th className="col-situacao">Situação</th>}<th className="col-prioridade">Prioridade</th>{!organizada && <th>Cliente</th>}<th className="col-pessoa">{documentos ? vm.colunaDaPessoa : vm.aba === 'minhas' && g.id !== 'conjunto' ? 'Quem delegou' : 'Responsável'}</th></tr>
              </thead>
              <tbody>
                {g.linhas.map(l => {
                  // os documentos (o envio e o requerer) não concluem pela caixinha: o requerer termina quando quem pediu confere e o
                  // envio quando quem recebeu confirma, na janela (13/11/2026)
                  const concluir = tarefas.delegadas.pedeDocumentos(l) ? undefined : l.acoes?.find(a => a.id === 'concluir');
                  return (
                    <tr key={l.id} className="ini-tr" onClick={() => abrir(l.id)} title="Abrir a tarefa">
                      <td className="ini-marca" onClick={e => e.stopPropagation()}>
                        {/* a Caixinha da etapa (o catálogo): vazia conclui; a concluída fica marcada (Vitor, 13/11/2026: "Melhora esse check") */}
                        {/* a tarefa em conjunto em que a pessoa só foi marcada: o olho, sem caixinha para concluir (08/12/2026) */}
                        {l.soOlha && l.status.valor !== 'concluida' ? <span className="tdl-so-ve" title="Marcaram você para ver esta tarefa"><Icone nome="olho" /></span> : concluir
                          ? <button type="button" className="subnav-caixa vazia" title="Concluir" aria-label={'Concluir ' + l.titulo} onClick={() => vm.fazerAcao(l.id, concluir.status)} />
                          : <span className={'subnav-caixa ' + (l.status.valor === 'concluida' ? 'marcada' : 'vazia')} aria-hidden="true">{l.status.valor === 'concluida' && <Icone nome="check" />}</span>}
                      </td>
                      <td className="col-tarefa">{emPartes ? <TituloDaLinha l={l} abrir={abrir} /> : <button type="button" className="ini-abrir" onClick={e => { e.stopPropagation(); abrir(l.id); }}>{l.titulo}</button>}
                        {semSituacao && l.status.valor === 'cancelada' && <> <SeloDoStatus rotulo={l.status.rotulo} tom="neutral" /></>}
                        {organizada && l.cliente && <span className="hint ini-cliente-embaixo" title={l.clientes}><ClienteDaLinha l={l} /></span>}
                      </td>
                      <td className={'col-prazo' + (l.atrasada ? ' tdl-atrasada' : '')}>{l.prazoCurto || '—'}</td>
                      {!semSituacao && <td><SeloDoStatus rotulo={l.status.rotulo} tom={TOM[l.status.valor] || 'neutral'} /></td>}
                      <td className="col-prioridade">{organizada && l.prioridade.valor === 'normal' ? <span className="fraco">{l.prioridade.rotulo}</span> : <SeloDaPrioridade valor={l.prioridade.valor} rotulo={l.prioridade.rotulo} />}</td>
                      {!organizada && <td title={l.clientes}>{emPartes ? <ClienteDaLinha l={l} /> : <>{l.cliente ? <span className="ini-empresa">{l.cliente}</span> : '—'}{(l.maisClientes ?? 0) > 0 && <span className="fraco"> +{l.maisClientes}</span>}</>}</td>}
                      <td>
                        {/* o sino ao lado da pessoa (Vitor, 13/11/2026: "Coloca o sino do lado do responsavel"): cobrar quem faz, a
                            cobrança esperando a resposta, ou (em Minhas tarefas) que quem delegou cobrou */}
                        <span className="ini-pessoa-com-sino">
                          {(vm.aba === 'minhas' && !l.soVe) || documentos ? l.pessoa
                            : <span className="ini-pessoa"><Foto p={comFoto(l.responsavel)} />{l.responsavel.nome}</span>}
                          {cobrarLigado && l.cobranca === 'cobrada' && <span className="ini-sino" title={l.dicaDaCobranca}><Icone nome="sino" />{!discreta && 'Cobrada'}</span>}
                          {cobrarLigado && l.cobranca === 'esperando' && <span className="ini-sino" title="Você cobrou uma atualização: esperando a resposta"><Icone nome="sino" /></span>}
                          {cobrarLigado && l.cobranca === 'cobrar' && (
                            <span onClick={e => e.stopPropagation()}><BotaoIcone pequeno className="ini-sino-cobrar" icone="sino" titulo={'Cobrar uma atualização de ' + l.responsavel.nome} onClick={() => { void vm.cobrar(l.id); }} /></span>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </section>
  );
}
