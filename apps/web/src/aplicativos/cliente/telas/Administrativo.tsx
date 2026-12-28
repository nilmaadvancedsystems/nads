// O Faturamento da Área do Cliente (12/11/2026: "quero o faturamento do cliente aqui via fiscal"), nos quadros do Início desde
// 28/12/2026 (a referência: o Insights da Mercury): os números no alto e o gráfico no mesmo quadro. Só desenha: useAdministrativo.ts.
import { Icone, LogoBanco, LogoExcel, MenuSuspenso, SeletorMes, useRetorno } from '@nads/ui';
import { useRef } from 'react';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { Avatar } from '../partes/Avatar';
import { Escolha } from '../partes/Escolha';
import { JanelaDoArquivo } from '../partes/JanelaDoArquivo';
import { MarcaDaTela } from '../partes/MarcaDaTela';
import { Faixa, Fatos, LinhaDoQuadro, ListaDoQuadro, Quadro, Reais, Valor } from '../partes/Quadro';
import { Vazio } from '../partes/Vazio';
import { ImpostosDoAno } from './Impostos';
import { useFaturamento, type ColunaDoGrafico, type VistaDoRelatorio } from './useAdministrativo';
import type { DaCasca } from './useAreaCliente';
import { useVisualizar } from './useVisualizar';
import './faturamento.css';

/**
 * O relatório do dia: os totais no alto e uma linha por nota. Enxuto em 16/11/2026 ("muita informação"): cada nota só com o
 * número, o destinatário, o valor e a DANFE (a cancelada continua marcada); a chave de acesso fica no menu "⋯".
 */
function RelatorioDoDia({ r, onCopiar, pegarDanfe }: { r: VistaDoRelatorio; onCopiar: (chave: string) => void; pegarDanfe: (chave: string) => Promise<{ nome: string; arquivo: Blob } | { erro: string }> }) {
  // a DANFE abre na janela de visualização (a mesma da guia), por cima do relatório
  const vista = useVisualizar();
  const verDanfe = (chave: string) => { if (!vista.abrindo) vista.ver(chave, () => pegarDanfe(chave)); };
  return (
    <div className="cli-app cli-janela cli-relatorio-dia">
      <Fatos itens={r.resumo} />
      {r.aviso && <p className="cli-q-sub">{r.aviso}</p>}
      {r.vazio ? <p className="cli-q-sub cli-fat-sem-nota">Nenhuma nota emitida neste dia.</p> : (
        <div className="cli-fat-rolo">
          <table className="cli-fat-tabela cli-fat-notas">
            <thead><tr><th>Número</th><th>Destinatário</th><th className="num">Valor</th><th aria-label="Ações" /></tr></thead>
            <tbody>
              {r.notas.map(n => (
                <tr key={n.chave} className={(n.cancelada ? 'cancelada' : '') + (n.temDanfe ? ' clica' : '')} onClick={n.temDanfe ? () => verDanfe(n.chave) : undefined}>
                  <td className="numero">{n.numero}<small>{n.tipo}</small></td>
                  <td className="cliente" title={n.cliente}>{n.cliente}{n.cancelada && <small>Cancelada</small>}</td>
                  <td className="num">{n.valor}</td>
                  <td className="acoes">
                    <span onClick={ev => ev.stopPropagation()}>
                      {n.temDanfe && (
                        <button type="button" className="cli-q-pilula pequena" disabled={!!vista.abrindo} aria-label={'Ver a ' + n.rotuloDanfe + ' da nota ' + n.numero} onClick={() => verDanfe(n.chave)}>
                          {vista.abrindo === n.chave ? 'Abrindo…' : n.rotuloDanfe}
                        </button>
                      )}
                      {n.chaveCurta ? (
                        <MenuSuspenso rotulo="" icone="mais" className="icon-btn" semSeta direita flutuante compacto dica="Mais ações" titulo={'Mais ações: nota ' + n.numero}
                          itens={[{ rotulo: 'Copiar a chave de acesso', icone: 'copiar', onClick: () => onCopiar(n.chaveInteira) }]} />
                      ) : <span className="cli-fat-vaga" aria-hidden="true" />}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {vista.abrindo && <p className="cli-q-sub">Pedindo o PDF da nota ao escritório… o primeiro de cada mês pode levar um minuto.</p>}
      {vista.aberto && <JanelaDoArquivo arquivo={vista.aberto} onBaixar={vista.baixar} onFechar={vista.fechar} />}
    </div>
  );
}

/** O gráfico de colunas: os dias do mês, os 12 meses ou os pares do banco (faturado e entrou). A em foco fica em carmim. */
function Colunas({ tipo, colunas, eixo, rotulo, onFoco, onClique }: {
  tipo: 'dias' | 'meses' | 'pares'; colunas: ColunaDoGrafico[]; eixo: { valor: string; posicao: number }[]; rotulo: string;
  onFoco?: (i: number | null) => void; onClique: (chave: string) => void;
}) {
  return (
    <div className={'cli-grafico cli-fat-grafico ' + tipo} style={{ ['--cli-n' as string]: colunas.length }} onMouseLeave={() => onFoco?.(null)}>
      <div className="cli-eixo" aria-hidden="true">
        {eixo.map(l => <span key={l.posicao} style={{ bottom: l.posicao + '%' }}>{l.valor}</span>)}
      </div>
      <div className="cli-plot">
        {eixo.map(l => <span key={l.posicao} className={'cli-grade' + (l.posicao ? '' : ' base')} style={{ bottom: l.posicao + '%' }} aria-hidden="true" />)}
        <div className="cli-colunas" role="group" aria-label={rotulo}>
          {colunas.map((c, i) => (
            <button key={c.chave} type="button" aria-label={c.aria} title={tipo === 'dias' ? undefined : c.aria} aria-pressed={c.foco}
              className={'cli-coluna-mes' + (c.foco ? ' escolhida' : '') + (c.apagada ? ' andamento' : '')}
              onClick={() => { onFoco?.(i); onClique(c.chave); }} onMouseEnter={() => onFoco?.(i)} onFocus={() => onFoco?.(i)}>
              <span className="cli-col-fat" style={{ height: c.altura + '%' }} />
              {c.banco !== undefined && <span className={'cli-fat-entrou' + (c.banco == null ? ' vazio' : '')} style={{ height: (c.banco ?? 30) + '%' }} />}
            </button>
          ))}
        </div>
      </div>
      <div className="cli-meses" aria-hidden="true">
        {colunas.map(c => <span key={c.chave} className={c.foco ? 'escolhida' : ''}><span className="cli-so-largo-in">{c.rotulo}</span><span className="cli-so-estreito-in">{c.rotuloCurto}</span></span>)}
      </div>
    </div>
  );
}

const Variou = ({ v }: { v: { texto: string; subiu: boolean; sobre: string } }) => (
  <span><span className={'cli-fat-variou ' + (v.subiu ? 'subiu' : 'caiu')}><Icone nome="seta" width={13} height={13} />{v.texto}</span> {v.sobre}</span>
);

const MarcaDoBanco = ({ marca }: { marca?: string }) => (marca ? <span className="cli-fat-logo"><LogoBanco banco={marca} cor /></span> : <Icone nome="landmark" width={15} height={15} />);

export function Faturamento(props: DaCasca) {
  const vm = useFaturamento(props);
  const { painel: p, banco, lancamentos, ano, limite } = vm;
  const topo = useRef<HTMLDivElement>(null);
  const { modal } = useRetorno();
  // o clique no dia abre o relatório do dia (as notas)
  const abrirDia = async (i: number) => {
    const r = await vm.relatorioDoDia(i);
    if (r) void modal<null>({ titulo: 'Notas de ' + r.titulo.toLowerCase(), corpo: <RelatorioDoDia r={r} onCopiar={vm.copiarChave} pegarDanfe={vm.pegarDanfe} />, botoes: [{ rotulo: 'Voltar', valor: null, variante: 'btn-outline' }] });
  };
  // a coluna do ano troca o mês do painel e sobe até ele
  const abrir = (c: string) => { vm.abrirMes(c); topo.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  return (
    <>
      <div className="cli-titulo cli-titulo-fat" ref={topo}>
        <div><MarcaDaTela /><h1 className="page-title">Faturamento e impostos</h1><AjudaDaTela /></div>
        {vm.tem && (
          <span className="cli-acoes">
            {vm.empresas.length > 1 && <Escolha rotulo="Empresa" itens={vm.empresas} valor={vm.empresa} onEscolher={vm.escolher} />}
            <SeletorMes valor={vm.mes} onMudar={vm.abrirMes} rotulo="Mês do painel" max={vm.maxMes} />
            <button type="button" className="btn cli-botao-excel" onClick={vm.baixarPlanilha}><LogoExcel />Baixar planilha</button>
          </span>
        )}
      </div>
      {!vm.tem ? (
        <>
          <Quadro><Vazio icone="barChart" titulo="O faturamento ainda não chegou" texto="Ele aparece aqui quando o escritório puxa as notas emitidas do mês." /></Quadro>
          {(props.area.emitidas.length > 0 || (props.area.pessoal?.historico ?? []).length > 0) && <ImpostosDoAno {...props} />}
        </>
      ) : !p ? (
        <Quadro><Vazio icone="calendar" titulo="Sem dados deste mês" texto="Escolha um mês dos últimos dois anos." /></Quadro>
      ) : (
        <>
          {/* as abas (13/11/2026: "muita informação aqui"): uma parte por vez */}
          <nav className="cli-fat-abas cli-fat-partes" role="tablist" aria-label="Partes do faturamento">
            {vm.secoes.map(x => (
              <button key={x.id} type="button" role="tab" data-aba={x.id} aria-selected={x.ativa} className={'cli-fat-aba' + (x.ativa ? ' ativa' : '')} onClick={() => vm.escolherSecao(x.id)}>{x.rotulo}</button>
            ))}
          </nav>

          {/* ---------- o mês e o ano ---------- */}
          {vm.secao === 'mes' && (
            <div className="cli-q-grade">
              <Quadro titulo={p.titulo} className="largo">
                <div className="cli-fat-numeros">
                  <div>
                    <Valor v={p.total} grande />
                    {(p.variacao || p.fonte) && <p className="cli-q-sub">{p.variacao && <Variou v={p.variacao} />}{p.fonte && <span>{p.fonte}</span>}</p>}
                  </div>
                  <Fatos itens={[
                    { rotulo: 'Notas emitidas', valor: p.notas },
                    ...(p.canceladas ? [{ rotulo: 'Canceladas', valor: p.canceladas }] : []),
                    ...(p.media != null ? [{ rotulo: 'Média por nota', valor: <Reais v={p.media} /> }] : []),
                    ...(p.melhorDia ? [{ rotulo: 'Melhor dia', valor: p.melhorDia }] : []),
                  ]} />
                </div>
                <div className="cli-fat-dias">
                  {p.temNotas ? <>
                    {p.dias.foco && <p className="cli-fat-foco" aria-live="polite"><span>{p.dias.foco.texto}</span><span>{p.dias.foco.valor}</span></p>}
                    <Colunas tipo="dias" colunas={p.dias.colunas} eixo={p.dias.eixo} rotulo="A venda de cada dia do mês. Clique num dia para ver as notas dele" onFoco={vm.focarDia} onClique={c => void abrirDia(Number(c) - 1)} />
                  </> : <Vazio icone="barChart" titulo="Ainda sem a venda por dia" texto="Aparece quando as notas do mês chegam ao escritório." />}
                </div>
              </Quadro>

              <Quadro titulo="O ano" className={limite ? '' : 'largo'}>
                <Valor v={ano.total} />
                <p className="cli-q-sub"><span>{ano.periodo}</span>{ano.variacao && <Variou v={ano.variacao} />}</p>
                {ano.fatos.length > 0 && <Fatos itens={ano.fatos} className="cli-fat-embaixo" />}
                <Colunas tipo="meses" colunas={ano.colunas} eixo={ano.eixo} rotulo="O faturamento de cada mês. Clique num mês para abri-lo" onClique={abrir} />
              </Quadro>

              {limite && (
                <Quadro titulo={limite.titulo}>
                  <Valor v={limite.usado} />
                  <p className="cli-q-sub"><span className={limite.situacao.tom && 'cli-fat-tom t-' + limite.situacao.tom}>{limite.situacao.rotulo}</span></p>
                  <Fatos itens={limite.fatos} className="colunas cli-fat-embaixo" />
                  <div className="cli-fat-limite">
                    <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={limite.fracao} aria-label={limite.texto}>
                      <Faixa partes={[{ id: limite.situacao.tom ? 'perto' : 'principal', parte: limite.fracao }]} />
                      {limite.sublimite && <span className="cli-fat-marca" style={{ left: limite.sublimite.posicao + '%' }} aria-hidden="true" />}
                    </div>
                    {limite.sublimite && <p className="cli-fat-sublimite" style={{ width: limite.sublimite.posicao + '%' }}>{limite.sublimite.rotulo}</p>}
                    <p className="cli-q-sub">Conta as notas emitidas (NF-e, NFC-e e NFS-e).</p>
                  </div>
                </Quadro>
              )}
            </div>
          )}

          {/* ---------- o banco: o faturado contra o que entrou, as contas e os lançamentos ---------- */}
          {banco && vm.secao === 'banco' && (
            <div className="cli-q-grade">
              <Quadro titulo="Faturado e banco" className="largo cli-fat-quebra" acoes={banco.escolhas.length > 0 && <Escolha rotulo="Conta" itens={banco.escolhas} valor={banco.escolhida} onEscolher={banco.escolher} />}>
                <div className="cli-fat-dois">
                  <div><span className="cli-fat-rotulo"><i className="cli-fat-ponto cor-depois" />Faturado</span><Valor v={banco.faturado} /></div>
                  <div title="Todos os créditos dos extratos: entram também transferências entre as suas contas e empréstimos"><span className="cli-fat-rotulo"><i className="cli-fat-ponto entrou" />{banco.rotuloEntradas}</span><Valor v={banco.entradas} /></div>
                </div>
                <p className="cli-q-sub">{banco.leitura.forte && <span className={'cli-fat-tom t-' + banco.tom}>{banco.leitura.forte}</span>}{banco.leitura.resto && <span>{banco.leitura.resto}</span>}</p>
                <Colunas tipo="pares" colunas={banco.colunas} eixo={banco.eixo} rotulo="Os últimos meses: o faturado e o que entrou no banco, lado a lado. Clique num mês para abri-lo" onClique={vm.abrirMes} />
              </Quadro>

              {banco.contas.length > 0 && (
                <Quadro titulo="Contas" className="largo">
                  <ListaDoQuadro>
                    {banco.contas.map(x => (
                      <LinhaDoQuadro key={x.id} marca={<MarcaDoBanco marca={x.marca} />} nome={x.nome} sub={x.saiu}
                        valor={<span className="cli-fat-saldo">{x.saldo == null ? '—' : <Reais v={x.saldo} />}<small>{x.saldoEm}</small></span>} tom={x.saldo != null && x.saldo < 0 ? 'ruim' : undefined} />
                    ))}
                  </ListaDoQuadro>
                </Quadro>
              )}

              {lancamentos && (lancamentos.carregando || lancamentos.tem) && (
                <Quadro titulo="Lançamentos do mês" className="largo cli-fat-quebra" acoes={<Escolha rotulo="Mostrar" itens={[{ id: 'todos', nome: 'Todos' }, { id: 'entradas', nome: 'Entradas' }, { id: 'saidas', nome: 'Saídas' }]} valor={lancamentos.filtro} onEscolher={lancamentos.filtrar} />}>
                  {lancamentos.carregando ? <p className="cli-q-sub">Carregando os lançamentos…</p> : <>
                    {lancamentos.linhas.length > 0 ? (
                      <table className={'cli-fat-tabela cli-fat-lanc' + (lancamentos.linhas.some(l => l.conta) ? ' com-conta' : '')}>
                        <thead><tr><th className="data">Data</th><th>Histórico</th>{lancamentos.linhas.some(l => l.conta) && <th className="conta"><span>Conta</span></th>}<th className="num">Valor</th></tr></thead>
                        <tbody>
                          {lancamentos.linhas.map(l => (
                            <tr key={l.chave}>
                              <td className="data">{l.data}</td>
                              <td title={l.historico}>{l.historico}</td>
                              {l.conta && <td className="conta" title={l.conta.nome}><span className="cli-fat-marca-da-conta" aria-hidden="true"><MarcaDoBanco marca={l.conta.marca} /></span><span>{l.conta.nome}</span></td>}
                              <td className={'num' + (l.entrada ? ' entra' : '')}>{l.valor}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : <p className="cli-q-sub">Nenhum lançamento deste tipo no mês.</p>}
                    {lancamentos.mais > 0 && <button type="button" className="cli-q-pilula pequena cli-fat-mais" onClick={lancamentos.verMais}>Mostrar mais ({lancamentos.mais})</button>}
                    {lancamentos.cortados > 0 && <p className="cli-q-sub">Mais {lancamentos.cortados} lançamentos no extrato: peça o extrato completo ao escritório.</p>}
                  </>}
                </Quadro>
              )}
            </div>
          )}

          {/* ---------- os clientes: como vendeu e para quem ---------- */}
          {vm.secao === 'clientes' && (
            <div className="cli-q-grade">
              <Quadro titulo="Como vendeu" className={p.clientes.length ? '' : 'largo'}>
                {p.formas.length ? <>
                  <Faixa partes={p.formas} />
                  <ListaDoQuadro className="cli-fat-lista">
                    {p.formas.map(x => <LinhaDoQuadro key={x.id} nome={<><i className={'cli-fat-ponto cor-' + x.id} />{x.nome}</>} sub={x.sub} meio={<span className="cli-fat-parte">{x.texto}</span>} valor={<Reais v={x.valor} />} />)}
                  </ListaDoQuadro>
                </> : <Vazio icone="recibo" titulo="Nenhuma nota no mês" texto="Sem venda neste mês." />}
              </Quadro>
              {p.clientes.length > 0 && (
                <Quadro titulo="Maiores clientes">
                  <ListaDoQuadro className="cli-fat-lista">
                    {p.clientes.map((c, i) => <LinhaDoQuadro key={c.chave} marca={<Avatar nome={c.nome} tamanho={30} />} nome={c.nome} sub={c.notas} dica={c.nome} meio={<span className="cli-fat-curta"><Faixa partes={[{ id: i ? 'depois' : 'principal', parte: c.largura }]} /></span>} valor={<Reais v={c.valor} />} />)}
                    {p.outrosClientes && <LinhaDoQuadro nome={<span className="cli-fat-rotulo">{p.outrosClientes.texto}</span>} valor={<Reais v={p.outrosClientes.valor} />} />}
                  </ListaDoQuadro>
                </Quadro>
              )}
            </div>
          )}

          {/* os impostos do ano (23/11/2026: "impostos entram dentro do faturamento") */}
          {vm.secao === 'impostos' && <ImpostosDoAno {...props} />}
        </>
      )}
    </>
  );
}
