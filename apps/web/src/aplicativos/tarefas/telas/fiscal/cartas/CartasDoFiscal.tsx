// Fiscal › Cartas (12/11/2026): a Carta de balanço do fim do ano (o Fiscal marca os clientes e o robô manda o PDF assinado)
// e o Checklist mensal (o robô manda sozinho no último dia útil do mês). Só desenha: tudo vem de useTelaDasCartas.
import { Alerta, BotaoAcao, BotaoIcone, CampoDataComCalendario, Esqueleto, Icone, Interruptor, MenuSuspenso, NumeroQueConta, Segmentado, useCarregando, useEntradaAnimada, Vazio, type NomeIcone } from '@nads/ui';
import type { cartasFiscal as cf } from '@nads/core';
import { useTelaDasCartas, type AbaDasCartas, type SeloDoChecklist } from './useCartasDoFiscal';

const hora = (iso: string) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
const SELO: Record<cf.SituacaoDoEnvio, { classe: string; rotulo: string }> = {
  fila: { classe: 'badge badge-neutral', rotulo: 'Na fila' },
  enviada: { classe: 'badge badge-ok', rotulo: 'Enviada' },
  erro: { classe: 'badge badge-parada', rotulo: 'Não deu' },
};
const TOM_DO_SELO: Record<SeloDoChecklist['tom'], string> = { ok: 'badge-ok', fila: 'badge-info', erro: 'badge-bad', aguarda: '', pausado: '' };

/** Os cartões do alto do checklist (30/11/2026): o dia do envio, o prazo do cliente e os números das empresas da tela. */
function numeros(vm: ReturnType<typeof useTelaDasCartas>): { rotulo: string; valor: string | number; dica: string; tom: string; icone: NomeIcone; titulo?: string }[] {
  const n = vm.numerosDoChecklist;
  const andando = [n.naFila ? n.naFila + ' enviando' : '', n.naoDeu ? n.naoDeu + ' não deu' : ''].filter(Boolean).join(' · ');
  return [
    { rotulo: 'Sai em', valor: vm.diaCurto, tom: vm.config.ligado ? 'marca' : 'aviso', icone: 'calendar',
      dica: !vm.config.ligado ? 'pausado' : vm.saiHoje ? 'hoje, a partir das 8h' : 'último dia útil, 8h', titulo: 'O robô manda sozinho em ' + vm.diaDoChecklist + ', a partir das 8h' },
    { rotulo: 'Prazo do cliente', valor: vm.prazoCurto, tom: 'info', icone: 'clock', dica: '2º dia útil do mês seguinte', titulo: 'O cliente manda as informações até ' + vm.prazoDoChecklist },
    { rotulo: 'Recebem', valor: n.recebem, tom: 'ok', icone: 'envelope', dica: n.tirados ? n.tirados + (n.tirados === 1 ? ' tirado da lista' : ' tirados da lista') : 'com e-mail no Cadastro' },
    { rotulo: 'Sem e-mail', valor: n.semEmail, tom: n.semEmail ? 'laranja' : 'ok', icone: 'alert', dica: n.semEmail ? 'falta o e-mail no Cadastro' : 'todos têm e-mail' },
    { rotulo: 'Já receberam', valor: n.enviados, tom: n.naoDeu ? 'laranja' : 'roxo', icone: 'checkCircle', dica: andando || (n.enviados ? 'neste mês' : 'o robô ainda não mandou') },
  ];
}

const ABAS: { valor: AbaDasCartas; rotulo: string }[] = [{ valor: 'balanco', rotulo: 'Carta de balanço' }, { valor: 'checklist', rotulo: 'Checklist do mês' }];

function Selo({ s, enviada = 'Enviada' }: { s: cf.SituacaoDoCliente | undefined; enviada?: string }) {
  if (!s) return <span className="fraco">—</span>;
  const selo = SELO[s.situacao];
  return (
    <span title={s.erro || (s.para.length ? 'para ' + s.para.join(', ') : '')}>
      <span className={selo.classe}>{s.situacao === 'enviada' ? enviada : selo.rotulo}</span> <span className="fraco">{hora(s.em)}</span>
    </span>
  );
}

export function CartasDoFiscal() {
  const vm = useTelaDasCartas();
  useCarregando(vm.carregando);
  const tabela = useEntradaAnimada<HTMLDivElement>('tbody > tr', [vm.carregando, vm.aba, vm.ano], 'lista');
  const anos = [vm.ano - 1, vm.ano, vm.ano + 1].filter((x, k, l) => l.indexOf(x) === k);
  return (
    <section className="dp-painel">
      <div className="tarefas-barra-topo dp-filtros-linha">
        <Segmentado valor={vm.aba} opcoes={ABAS} onMudar={vm.setAba} />
        <label className="busca-curta">
          <Icone nome="search" />
          <input type="text" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} placeholder="Buscar cliente" aria-label="Buscar cliente (nome ou código)"
            onKeyDown={e => { if (e.key === 'Escape') vm.setBusca(''); }} />
        </label>
        <MenuSuspenso rotulo={'Regime: ' + (vm.regime || 'Todos')} titulo="Regime" dica="Regime" className={'btn btn-outline' + (vm.regime ? ' ativo' : '')}
          itens={[{ rotulo: 'Todos', marcado: !vm.regime, onClick: () => vm.setRegime('') }, ...vm.regimes.map(r => ({ rotulo: r, marcado: r === vm.regime, onClick: () => vm.setRegime(r) }))]} />
        {vm.soAsSuas && <span className="badge badge-suave badge-info" title="Você vê só as empresas em que é o responsável do Fiscal no Cadastro">Só as suas empresas</span>}
        {vm.exemplos && <span className="badge badge-warn" title="Modo de exemplo: nada vai para o robô">Exemplo</span>}
      </div>

      {vm.aba === 'balanco' ? (
        <>
          <section className="card dp-lista">
            <div className="dp-lista-topo">
              <h3 className="dp-titulo">Carta de balanço</h3>
              <span className="hint">A Carta de balanço e a Declaração de inventário em PDF, assinadas com o certificado do escritório, para o e-mail do cadastro de cada cliente marcado.</span>
            </div>
            <div className="tarefas-barra-topo dp-filtros-linha">
              <span className="hint">Ano do balanço</span>
              <select className="select-compact" value={vm.ano} onChange={e => vm.setAno(Number(e.target.value))} aria-label="Ano do balanço">
                {anos.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
              <span className="hint">Entregar o inventário até</span>
              <CampoDataComCalendario valor={vm.prazoTexto} onMudar={vm.setPrazoTexto} rotulo="Prazo de entrega do inventário" />
              {vm.problema && <span className="badge badge-parada">{vm.problema}</span>}
              <span className="tarefas-barra-espaco" />
              <span className="hint">
                {(vm.contagem.enviada || 0)} {(vm.contagem.enviada || 0) === 1 ? 'enviada' : 'enviadas'}
                {vm.contagem.fila ? ' · ' + vm.contagem.fila + ' na fila' : ''}{vm.contagem.erro ? ' · ' + vm.contagem.erro + ' não deu' : ''}
              </span>
              <BotaoAcao className="btn btn-outline" carregando={vm.pedindo === 'teste'} textoCarregando="Pedindo…" disabled={!!vm.problema || !vm.linhas.length}
                onClick={() => void vm.mandarTeste()} title="Manda a carta do 1º marcado só para o e-mail do escritório">
                <Icone nome="envelope" />Mandar teste ao escritório
              </BotaoAcao>
              <BotaoAcao carregando={vm.pedindo === 'enviar'} textoCarregando="Pedindo…" disabled={!vm.quantosMarcados || !!vm.problema} onClick={() => void vm.enviar()}>
                <Icone nome="aviao" />Enviar marcados{vm.quantosMarcados ? ' · ' + vm.quantosMarcados : ''}
              </BotaoAcao>
            </div>
            {vm.carregando ? <Esqueleto linhas={8} /> : !vm.linhas.length ? <p className="hint dp-vazio">Nenhum cliente com esses filtros.</p> : (
              <div className="table-wrap" ref={tabela}>
                <table className="dp-tabela fgts-tabela">
                  <thead>
                    <tr>
                      <th className="fgts-marca"><input type="checkbox" checked={vm.todosMarcados} onChange={e => vm.marcarTodos(e.target.checked)} aria-label="Marcar todos" title="Marcar todos da tela" /></th>
                      <th>Cód.</th><th>Cliente</th><th>Regime</th><th>E-mail</th><th>Carta de {vm.ano}</th><th className="dp-tabela-acao" aria-label="Ver a carta" />
                    </tr>
                  </thead>
                  <tbody>
                    {vm.linhas.map(l => (
                      <tr key={l.codigo} className={'dp-linha' + (l.situacao?.situacao === 'enviada' ? ' feita' : '')}>
                        <td className="fgts-marca">
                          <input type="checkbox" checked={vm.marcado(l.codigo)} disabled={!vm.podeMarcar(l)} onChange={() => vm.alternar(l.codigo)} aria-label={'Marcar ' + l.nome} />
                        </td>
                        <td className="num fraco">{l.codigo}</td>
                        <td className="dp-cliente"><span className="dp-cliente-nome">{l.nome}</span></td>
                        <td className="fraco">{l.regime || '—'}</td>
                        <td className="fraco">{l.email || <span className="badge badge-parada">Sem e-mail</span>}</td>
                        <td><Selo s={l.situacao} /></td>
                        <td className="dp-tabela-acao"><BotaoIcone icone="olho" titulo={'Ver a carta de ' + l.nome} disabled={!!vm.problema} onClick={() => void vm.verCarta(l)} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          <section className="card dp-lista cartas-checklist">
            <div className="dp-lista-topo">
              <h3 className="dp-titulo">Checklist de {vm.mes}</h3>
              <span className="hint">O checklist no corpo do e-mail e o PDF do escritório anexo, para cada cliente ativo.</span>
              <span className="tarefas-barra-espaco" />
              {/* o interruptor de sempre, agora com o nome (30/11/2026: era só um "Sim/Não" solto): pausa o mês inteiro */}
              <span className="cartas-chave">
                <span className="cartas-chave-rotulo">Envio automático</span>
                <Interruptor ligado={vm.config.ligado} rotulo="Envio automático do checklist todo mês" onMudar={() => void vm.pausar(!vm.config.ligado)} />
              </span>
            </div>

            {/* o resumo (30/11/2026: no lugar do parágrafo): quando sai, o prazo do cliente e os números da tela */}
            <div className="cartas-resumo">
              {vm.carregando ? <Esqueleto numeros={5} linhas={0} /> : (
                <div className="stat-grid dp-numeros">
                  {numeros(vm).map(n => (
                    <div key={n.rotulo} className={'stat painel-numero painel-' + n.tom} title={n.titulo}>
                      <span className="painel-numero-icone" aria-hidden="true"><Icone nome={n.icone} /></span>
                      <p className="stat-label">{n.rotulo}</p>
                      <p className="stat-value num">{typeof n.valor === 'number' ? <NumeroQueConta texto={String(n.valor)} /> : n.valor}</p>
                      <p className="hint dp-numero-dica">{n.dica}</p>
                    </div>
                  ))}
                </div>
              )}
              {!vm.config.ligado && (
                <Alerta naLinha titulo="O checklist está pausado" texto={'Com o envio automático desligado, o robô não manda o checklist de ' + vm.mes + '. Ligue a chave acima para voltar.'} />
              )}
            </div>

            {vm.carregando ? <Esqueleto linhas={8} /> : !vm.linhasDoChecklist.length ? <Vazio compacto titulo="Nenhum cliente com esses filtros" /> : (
              <div className="table-wrap" ref={tabela}>
                <table className="dp-tabela fgts-tabela">
                  <thead><tr><th>Cód.</th><th>Cliente</th><th>Regime</th><th>E-mail</th><th>Checklist de {vm.mes}</th><th className="cartas-recebe">Recebe</th></tr></thead>
                  <tbody>
                    {vm.linhasDoChecklist.map(l => (
                      <tr key={l.codigo} className={'dp-linha' + (l.fora ? ' cartas-fora' : '')}>
                        <td className="num fraco">{l.codigo}</td>
                        <td className="dp-cliente"><span className="dp-cliente-nome">{l.nome}</span></td>
                        <td className="fraco">{l.regime || '—'}</td>
                        <td className="fraco">
                          {l.email ? l.email : vm.podeAbrirContato ? (
                            <button type="button" className="badge badge-suave badge-warn cartas-sem-email" onClick={() => vm.abrirContato(l.codigo)} title={'Pôr o e-mail no Cadastro de ' + l.nome}>
                              Sem e-mail<Icone nome="lapis" />
                            </button>
                          ) : <span className="badge badge-suave badge-warn">Sem e-mail</span>}
                        </td>
                        <td>
                          {l.selo ? (
                            <span className="cartas-selo" title={l.selo.dica}>
                              <span className={'badge badge-suave ' + TOM_DO_SELO[l.selo.tom]}>{l.selo.rotulo}</span>
                              {l.selo.quando && <span className="fraco">{l.selo.quando}</span>}
                            </span>
                          ) : <span className="fraco">—</span>}
                        </td>
                        <td className="cartas-recebe">
                          <Interruptor semTexto ligado={!l.fora} rotulo={'Mandar o checklist para ' + l.nome} onMudar={() => void vm.alternarFora(l.codigo, !l.fora)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </section>
  );
}
