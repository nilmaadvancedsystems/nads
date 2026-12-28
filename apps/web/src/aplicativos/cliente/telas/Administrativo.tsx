// O Faturamento da Área do Cliente (12/11/2026: "quero o faturamento do cliente aqui via fiscal"), pela visão geral da Stripe desde
// 28/12/2026: um controle só no alto (o período), o número do mês com o do anterior ao lado, a linha dos dois somando dia a dia e
// uma coluna estreita de números. As outras abas seguem o mesmo jeito. Só desenha: useAdministrativo.ts.
import { Icone, LogoBanco, LogoExcel, MenuSuspenso, SeletorMes, useRetorno } from '@nads/ui';
import { useRef, useState } from 'react';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { Avatar } from '../partes/Avatar';
import { Comparacao, Escolha, Numeros } from '../partes/Escolha';
import { JanelaDoArquivo } from '../partes/JanelaDoArquivo';
import { MarcaDaTela } from '../partes/MarcaDaTela';
import { Faixa, Fatos, LinhaDoQuadro, ListaDoQuadro, Quadro, Reais, Valor } from '../partes/Quadro';
import { Vazio } from '../partes/Vazio';
import { ControlesDosImpostos, ImpostosDoAno } from './Impostos';
import { useFaturamento, type ColunaDoGrafico, type GraficoDoMes, type VistaDoRelatorio } from './useAdministrativo';
import type { DaCasca } from './useAreaCliente';
import { useImpostos } from './useImpostos';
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

const Traco = ({ cor }: { cor: 'agora' | 'antes' | 'entrou' }) => <i className={'cli-fat-traco ' + cor} aria-hidden="true" />;

/** O gráfico do mês: o que foi vendido somando dia a dia, com o mês anterior em cinza por trás. O mouse, as setas ou o toque
 *  escolhem o dia; o clique (ou o Enter) abre as notas dele. No toque o dia é estreito demais: quem abre é o botão de baixo. */
function LinhaDoMes({ g, onAbrir }: { g: GraficoDoMes; onAbrir: (dia: number) => void }) {
  const fileira = useRef<HTMLDivElement>(null);
  const [foco, setFoco] = useState<number | null>(null);
  const [dia, setDia] = useState(g.inicial);
  const [toque, setToque] = useState(false);
  const d = foco == null ? null : g.dias[foco];
  const escolher = (i: number) => { setFoco(i); setDia(i); };
  const teclar = (ev: React.KeyboardEvent) => {
    setToque(false);
    const ultimo = g.dias.length - 1, teclas: Record<string, number | undefined> = { ArrowRight: dia + 1, ArrowLeft: dia - 1, Home: 0, End: ultimo }, para = teclas[ev.key];
    if (para == null) return;
    ev.preventDefault();
    (fileira.current?.children[Math.max(0, Math.min(ultimo, para))] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className={'cli-fat-linha' + (toque ? ' com-toque' : '')}>
      <div className="cli-fat-eixo" aria-hidden="true">{g.eixo.map(l => <span key={l.posicao} style={{ bottom: l.posicao + '%' }}>{l.valor}</span>)}</div>
      <div className="cli-fat-plot" onPointerDown={ev => setToque(ev.pointerType === 'touch')} onPointerLeave={ev => { if (ev.pointerType !== 'touch') setFoco(null); }}>
        {g.eixo.map(l => <span key={l.posicao} className="cli-fat-risco" style={{ bottom: l.posicao + '%' }} aria-hidden="true" />)}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {g.antes && <path className="antes" d={g.antes} />}
          <path className="agora" d={g.agora} />
        </svg>
        {d && <span className="cli-fat-guia" style={{ left: d.x + '%' }} aria-hidden="true" />}
        {d?.yAntes != null && <span className="cli-fat-bola antes" style={{ left: d.x + '%', top: d.yAntes + '%' }} aria-hidden="true" />}
        <span className="cli-fat-bola" style={{ left: (d ?? g.fim).x + '%', top: (d ?? g.fim).y + '%' }} aria-hidden="true" />
        <div ref={fileira} className="cli-fat-fileira" role="group" aria-label="A venda somada dia a dia. Escolha um dia para ver as notas dele" style={{ gridTemplateColumns: 'repeat(' + g.total + ',minmax(0,1fr))' }} onKeyDown={teclar}>
          {g.dias.map((x, i) => (
            <button key={i} type="button" aria-label={x.aria} tabIndex={i === dia ? 0 : -1} onPointerEnter={() => escolher(i)} onFocus={() => escolher(i)} onBlur={() => setFoco(null)}
              onClick={() => { escolher(i); if (!toque) onAbrir(i); }} />
          ))}
        </div>
        {d && (
          <div className={'cli-fat-dica' + (d.x > 50 ? ' antes-da-guia' : '')} style={{ ['--x' as string]: d.x + '%' }} aria-hidden="true">
            <small>{d.data}</small>
            <span><span>Neste dia</span><b>{d.valor}</b></span>
            <span><span><Traco cor="agora" />{g.nome} até aqui</span><b>{d.soma}</b></span>
            {d.somaAntes && <span><span><Traco cor="antes" />{g.nomeAntes} até aqui</span><b>{d.somaAntes}</b></span>}
          </div>
        )}
      </div>
      <div className="cli-fat-marcas" aria-hidden="true">{g.marcas.map(m => <span key={m.dia} className={m.soNoLargo ? 'so-largo' : undefined} style={{ left: m.x + '%' }}>{m.dia}</span>)}</div>
      <button type="button" className="cli-q-pilula cli-fat-ver-dia" onClick={() => onAbrir(dia)}>Ver as notas de {g.dias[dia]?.curta}</button>
    </div>
  );
}

/** O gráfico de colunas: os 12 meses ou os pares do banco (o faturado e o que entrou). O mês aberto fica em destaque. */
function Colunas({ tipo, colunas, eixo = [], rotulo, onClique }: {
  tipo: 'meses' | 'pares'; colunas: ColunaDoGrafico[]; eixo?: { valor: string; posicao: number }[]; rotulo: string; onClique: (chave: string) => void;
}) {
  return (
    <div className={'cli-grafico cli-fat-grafico ' + tipo} style={{ ['--cli-n' as string]: colunas.length }}>
      {eixo.length > 0 && <div className="cli-eixo" aria-hidden="true">{eixo.map(l => <span key={l.posicao} style={{ bottom: l.posicao + '%' }}>{l.valor}</span>)}</div>}
      <div className="cli-plot">
        {eixo.map(l => <span key={l.posicao} className="cli-grade" style={{ bottom: l.posicao + '%' }} aria-hidden="true" />)}
        <div className="cli-colunas" role="group" aria-label={rotulo}>
          {colunas.map(c => (
            <button key={c.chave} type="button" aria-label={c.aria} title={c.aria} aria-pressed={c.foco} className={'cli-coluna-mes' + (c.foco ? ' escolhida' : '') + (c.apagada ? ' andamento' : '')} onClick={() => onClique(c.chave)}>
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

/** A subida ou a queda. No `curto`, o outro período já está escrito ao lado: o "sobre outubro" fica só para o leitor de tela. */
const Variou = ({ v, curto }: { v: { texto: string; subiu: boolean; sobre: string }; curto?: boolean }) => (
  <span className="cli-fat-variacao"><span className={'cli-fat-variou ' + (v.subiu ? 'subiu' : 'caiu')}><Icone nome="seta" width={13} height={13} /><span className="cli-fat-leitor">{v.subiu ? 'subiu ' : 'caiu '}</span>{v.texto}</span> <span className={curto ? 'cli-fat-leitor' : undefined}>{v.sobre}</span></span>
);

const MarcaDoBanco = ({ marca }: { marca?: string }) => (marca ? <span className="cli-fat-logo"><LogoBanco banco={marca} cor /></span> : <Icone nome="landmark" width={15} height={15} />);

export function Faturamento(props: DaCasca) {
  const vm = useFaturamento(props);
  const impostos = useImpostos(props);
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
  const soImpostos = !vm.tem && (props.area.emitidas.length > 0 || (props.area.pessoal?.historico ?? []).length > 0);
  const noAno = soImpostos || (vm.tem && !!p && vm.secao === 'impostos');
  return (
    <>
      {/* um controle só no alto: o mês ou, nos Impostos, o ano */}
      <div className="cli-titulo cli-titulo-fat" ref={topo}>
        <div><MarcaDaTela /><h1 className="page-title">Faturamento e impostos</h1><AjudaDaTela /></div>
        {(vm.tem || soImpostos) && (
          <span className="cli-acoes">
            {noAno ? <ControlesDosImpostos vm={impostos} /> : <>
              <SeletorMes valor={vm.mes} onMudar={vm.abrirMes} rotulo="Mês do painel" max={vm.maxMes} />
              <button type="button" className="btn cli-botao-excel" onClick={vm.baixarPlanilha}><LogoExcel />Baixar planilha</button>
            </>}
          </span>
        )}
      </div>
      {!vm.tem ? (
        <>
          <Quadro><Vazio icone="barChart" titulo="O faturamento ainda não chegou" texto="Ele aparece aqui quando o escritório puxa as notas emitidas do mês." /></Quadro>
          {soImpostos && <div className="cli-fat"><ImpostosDoAno vm={impostos} /></div>}
        </>
      ) : !p ? (
        <>
          {vm.empresas.length > 1 && <Escolha rotulo="Empresa" itens={vm.empresas} valor={vm.empresa} onEscolher={vm.escolher} />}
          <Quadro><Vazio icone="calendar" titulo="Sem dados deste mês" texto="Escolha um mês dos últimos dois anos." /></Quadro>
        </>
      ) : (
        <>
          {/* as abas (13/11/2026: "muita informação aqui"): uma parte por vez */}
          <div className="cli-fat-barra">
            <nav className="cli-fat-abas cli-fat-partes" role="tablist" aria-label="Partes do faturamento">
              {vm.secoes.map(x => (
                <button key={x.id} type="button" role="tab" data-aba={x.id} aria-selected={x.ativa} className={'cli-fat-aba' + (x.ativa ? ' ativa' : '')} onClick={() => vm.escolherSecao(x.id)}>{x.rotulo}</button>
              ))}
            </nav>
            {vm.empresas.length > 1 && !noAno && <Escolha rotulo="Empresa" itens={vm.empresas} valor={vm.empresa} onEscolher={vm.escolher} />}
          </div>

          <div className={'cli-fat cli-fat-' + vm.secao} role="tabpanel" aria-label={vm.secoes.find(x => x.ativa)?.rotulo}><div className="cli-fat-grade">
            {/* ---------- o mês contra o anterior; embaixo, discretos, o ano e o limite ---------- */}
            {vm.secao === 'mes' && <>
              <Quadro titulo={<>Faturado{p.variacao && <Variou v={p.variacao} curto />}</>} className="inteiro">
                <div className="cli-fat-corpo">
                  <div className="cli-fat-principal">
                    <Comparacao agora={{ valor: p.total, rotulo: p.rotulo, traco: p.grafico ? 'agora' : undefined }} antes={p.antes && { ...p.antes, traco: p.grafico?.antes ? 'antes' : undefined }} />
                    {p.fonte && <p className="cli-q-sub">{p.fonte}</p>}
                    <div className="cli-fat-dias">
                      {p.grafico ? <LinhaDoMes key={vm.empresa + vm.mes} g={p.grafico} onAbrir={i => void abrirDia(i)} />
                        : <Vazio icone="barChart" titulo="Ainda sem a venda por dia" texto="Aparece quando as notas do mês chegam ao escritório." />}
                    </div>
                  </div>
                  <Numeros itens={[
                    { id: 'notas', rotulo: 'Notas emitidas', valor: p.notas },
                    ...(p.canceladas ? [{ id: 'canceladas', rotulo: 'Canceladas', valor: p.canceladas }] : []),
                    ...(p.media != null ? [{ id: 'media', rotulo: 'Média por nota', valor: <Reais v={p.media} /> }] : []),
                    ...(p.melhorDia ? [{ id: 'melhor', rotulo: 'Melhor dia', valor: p.melhorDia }] : []),
                  ]} />
                </div>
              </Quadro>

              <Quadro titulo="No ano" className={limite ? '' : 'inteiro'}>
                <div className="cli-fat-ano">
                  <div>
                    <Valor v={ano.total} />
                    <p className="cli-q-sub"><span>{ano.periodo}</span>{ano.variacao && <Variou v={ano.variacao} />}</p>
                    {ano.fatos.length > 0 && <Fatos itens={ano.fatos} />}
                  </div>
                  <Colunas tipo="meses" colunas={ano.colunas} rotulo="O faturamento de cada mês. Clique num mês para abri-lo" onClique={abrir} />
                </div>
              </Quadro>

              {limite && (
                <Quadro titulo={limite.titulo} acoes={limite.situacao.tom && <span className={'cli-fat-tom t-' + limite.situacao.tom}>{limite.situacao.rotulo}</span>}>
                  <Valor v={limite.numero.valor} unidade={limite.numero.unidade} />
                  <div className="cli-fat-limite">
                    <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={limite.fracao} aria-label={limite.texto}>
                      <Faixa partes={[{ id: limite.situacao.tom ? 'perto' : 'principal', parte: limite.fracao }]} />
                      {limite.sublimite && <span className="cli-fat-marca" style={{ left: limite.sublimite.posicao + '%' }} aria-hidden="true" />}
                    </div>
                    <p className="cli-q-sub"><span>{limite.usado}</span>{limite.sublimite && <span><i className="cli-fat-marquinha" aria-hidden="true" />{limite.sublimite.rotulo}</span>}</p>
                  </div>
                </Quadro>
              )}
            </>}

            {/* ---------- o banco: o que entrou contra o faturado, as contas e os lançamentos ---------- */}
            {banco && vm.secao === 'banco' && <>
              <Quadro titulo={banco.rotuloEntradas} className="inteiro cli-fat-quebra" acoes={banco.escolhas.length > 0 && <Escolha rotulo="Conta" itens={banco.escolhas} valor={banco.escolhida} onEscolher={banco.escolher} />}>
                <div className={'cli-fat-corpo' + (banco.contas.length ? '' : ' sozinho')}>
                  <div className="cli-fat-principal">
                    <Comparacao agora={{ valor: banco.entradas, rotulo: p.nome, traco: 'entrou' }} antes={{ valor: banco.faturado, rotulo: 'faturado', traco: 'antes' }} />
                    <p className="cli-q-sub">{banco.leitura.forte && <span className={'cli-fat-tom t-' + banco.tom}>{banco.leitura.forte}</span>}{banco.leitura.resto && <span>{banco.leitura.resto}</span>}</p>
                    <Colunas tipo="pares" colunas={banco.colunas} eixo={banco.eixo} rotulo="Os últimos meses: o faturado e o que entrou no banco, lado a lado. Clique num mês para abri-lo" onClique={vm.abrirMes} />
                  </div>
                  {banco.contas.length > 0 && <Numeros itens={banco.contas.map(x => ({
                    id: x.id, rotulo: <><span className="cli-fat-marca-da-conta" aria-hidden="true"><MarcaDoBanco marca={x.marca} /></span>{x.nome}</>,
                    valor: x.saldo == null ? '—' : <Reais v={x.saldo} />, sub: <><span>{x.saldoEm}</span>{x.saiu && <span>{x.saiu}</span>}</>, tom: x.saldo != null && x.saldo < 0 ? 'ruim' as const : undefined,
                  }))} />}
                </div>
              </Quadro>

              {lancamentos && (lancamentos.carregando || lancamentos.tem) && (
                <Quadro titulo="Lançamentos do mês" className="inteiro cli-fat-quebra" acoes={<Escolha rotulo="Mostrar" itens={[{ id: 'todos', nome: 'Todos' }, { id: 'entradas', nome: 'Entradas' }, { id: 'saidas', nome: 'Saídas' }]} valor={lancamentos.filtro} onEscolher={lancamentos.filtrar} />}>
                  {lancamentos.carregando ? <p className="cli-q-sub">Carregando os lançamentos…</p> : <>
                    {lancamentos.linhas.length > 0 ? (
                      <table className="cli-fat-tabela cli-fat-lanc">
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
            </>}

            {/* ---------- os clientes: quantos, os maiores e, ao lado, como vendeu ---------- */}
            {vm.secao === 'clientes' && (
              <Quadro titulo="Clientes" className="inteiro">
                {p.clientes.length || p.formas.length ? (
                  <div className={'cli-fat-corpo' + (p.formas.length && p.clientes.length ? '' : ' sozinho')}>
                    {p.clientes.length > 0 && (
                      <div className="cli-fat-principal">
                        {p.quantosClientes && <Comparacao agora={p.quantosClientes.agora} antes={p.quantosClientes.antes} />}
                        <ListaDoQuadro className="cli-fat-lista">
                          {p.clientes.map((c, i) => <LinhaDoQuadro key={c.chave} marca={<Avatar nome={c.nome} tamanho={36} />} nome={c.nome} sub={c.notas} dica={c.nome} meio={<span className="cli-fat-curta"><Faixa partes={[{ id: i ? 'depois' : 'principal', parte: c.largura }]} /></span>} valor={<Reais v={c.valor} />} />)}
                          {p.outrosClientes && <LinhaDoQuadro nome={<span className="cli-fat-resto">{p.outrosClientes.texto}</span>} valor={<Reais v={p.outrosClientes.valor} />} />}
                        </ListaDoQuadro>
                      </div>
                    )}
                    {p.formas.length > 0 && (
                      <Numeros titulo="Como vendeu" antes={<Faixa partes={p.formas} />} itens={p.formas.map(x => ({ id: x.id, rotulo: <><i className={'cli-fat-ponto cor-' + x.id} aria-hidden="true" />{x.nome}</>, valor: <Reais v={x.valor} />, sub: <><span>{x.texto}</span>{x.sub && <span>{x.sub}</span>}</> }))} />
                    )}
                  </div>
                ) : <Vazio icone="recibo" titulo="Nenhuma nota no mês" texto="Sem venda neste mês." />}
              </Quadro>
            )}

            {/* os impostos do ano (23/11/2026: "impostos entram dentro do faturamento") */}
            {vm.secao === 'impostos' && <ImpostosDoAno vm={impostos} />}
          </div></div>
        </>
      )}
    </>
  );
}
