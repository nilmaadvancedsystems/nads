// Fiscal › Cartas (12/11/2026): a Carta de balanço do fim do ano (o Fiscal marca os clientes e o robô manda o PDF assinado)
// e o Checklist mensal (o robô manda sozinho no último dia útil do mês). Só desenha: tudo vem de useTelaDasCartas.
import { Alerta, BotaoAcao, BotaoIcone, CampoDataComCalendario, Esqueleto, Icone, Interruptor, MenuSuspenso, NumeroQueConta, Segmentado, useCarregando, useEntradaAnimada, Vazio, type NomeIcone } from '@nads/ui';
import { useTelaDasCartas, type AbaDasCartas, type SeloDoChecklist } from './useCartasDoFiscal';

const TOM_DO_SELO: Record<SeloDoChecklist['tom'], string> = { ok: 'badge-ok', fila: 'badge-info', erro: 'badge-bad', aguarda: '', pausado: '', neutro: '' };
type Vm = ReturnType<typeof useTelaDasCartas>;
interface Numero { rotulo: string; valor: string | number; dica: string; tom: string; icone: NomeIcone; titulo?: string }

/** Os cartões de números das duas abas (30/11/2026), no padrão do Painel de entregas. */
function Numeros({ lista }: { lista: Numero[] }) {
  return (
    <div className="stat-grid dp-numeros">
      {lista.map(n => (
        <div key={n.rotulo} className={'stat painel-numero painel-' + n.tom} title={n.titulo}>
          <span className="painel-numero-icone" aria-hidden="true"><Icone nome={n.icone} /></span>
          <p className="stat-label">{n.rotulo}</p>
          <p className="stat-value num">{typeof n.valor === 'number' ? <NumeroQueConta texto={String(n.valor)} /> : n.valor}</p>
          <p className="hint dp-numero-dica">{n.dica}</p>
        </div>
      ))}
    </div>
  );
}

/** O selo da situação do envio, com a hora ao lado (o motivo do erro e para quem foi ao passar o mouse). */
function SeloNaLinha({ selo }: { selo: SeloDoChecklist | null }) {
  if (!selo) return <span className="fraco">—</span>;
  return (
    <span className="cartas-selo" title={selo.dica}>
      <span className={'badge badge-suave ' + TOM_DO_SELO[selo.tom]}>{selo.rotulo}</span>
      {selo.quando && <span className="fraco">{selo.quando}</span>}
    </span>
  );
}

/** O e-mail do cadastro ou o "Sem e-mail", que abre o Cadastro › Contato da empresa (para quem mexe no Cadastro). */
function EmailDaLinha({ vm, l }: { vm: Vm; l: { codigo: number; nome: string; email: string } }) {
  if (l.email) return <>{l.email}</>;
  if (!vm.podeAbrirContato) return <span className="badge badge-suave badge-warn">Sem e-mail</span>;
  return (
    <button type="button" className="badge badge-suave badge-warn cartas-sem-email" onClick={() => vm.abrirContato(l.codigo)} title={'Pôr o e-mail no Cadastro de ' + l.nome}>
      Sem e-mail<Icone nome="lapis" />
    </button>
  );
}

/** Os cartões do alto da Carta de balanço: o prazo que vai na carta, os marcados e os números das empresas da tela. */
function numerosDaCarta(vm: Vm): Numero[] {
  const n = vm.numerosDaCarta;
  const andando = [n.naFila ? n.naFila + ' na fila' : '', n.naoDeu ? n.naoDeu + ' não deu' : ''].filter(Boolean).join(' · ');
  return [
    { rotulo: 'Inventário até', valor: vm.prazoDaCartaCurto, tom: vm.problema ? 'aviso' : 'info', icone: 'calendar', dica: vm.problema ? 'confira o prazo' : 'o prazo que vai na carta', titulo: vm.problema || undefined },
    { rotulo: 'Marcados', valor: vm.quantosMarcados, tom: 'marca', icone: 'check', dica: vm.quantosMarcados ? 'prontos para enviar' : 'marque quem tem estoque' },
    { rotulo: 'Com e-mail', valor: n.comEmail, tom: 'ok', icone: 'envelope', dica: 'podem receber a carta' },
    { rotulo: 'Sem e-mail', valor: n.semEmail, tom: n.semEmail ? 'laranja' : 'ok', icone: 'alert', dica: n.semEmail ? 'falta o e-mail no Cadastro' : 'todos têm e-mail' },
    { rotulo: 'Enviadas', valor: n.enviadas, tom: n.naoDeu ? 'laranja' : 'roxo', icone: 'checkCircle', dica: andando || (n.enviadas ? 'cartas de ' + vm.ano : 'nenhuma ainda') },
  ];
}

/** Os cartões do alto do checklist (30/11/2026): o dia do envio, o prazo do cliente e os números das empresas da tela. */
function numeros(vm: Vm): Numero[] {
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
        {vm.responsaveis.length > 0 && (
          // mais de um responsável de uma vez (30/11/2026): o menu fica aberto e cada clique marca ou desmarca
          <MenuSuspenso titulo="Responsável do Fiscal" dica="Responsável do Fiscal (pode marcar mais de um)"
            className={'btn btn-outline' + (vm.responsaveisEscolhidos.length ? ' ativo' : '')}
            rotulo={'Responsável: ' + (!vm.responsaveisEscolhidos.length ? 'Todos'
              : vm.responsaveisEscolhidos.length <= 2 ? vm.responsaveisEscolhidos.join(', ') : vm.responsaveisEscolhidos.length + ' pessoas')}
            conteudo={() => (
              <>
                <button type="button" className="popover-item" role="menuitemcheckbox" aria-checked={!vm.responsaveisEscolhidos.length} onClick={vm.todosOsResponsaveis}>
                  <span className="popover-marca">{!vm.responsaveisEscolhidos.length && <Icone nome="check" />}</span>
                  <span className="popover-texto">Todos</span>
                </button>
                <hr className="popover-sep" />
                {vm.responsaveis.map(r => (
                  <button key={r} type="button" className="popover-item" role="menuitemcheckbox" aria-checked={vm.responsavelEscolhido(r)} onClick={() => vm.alternarResponsavel(r)}>
                    <span className="popover-marca">{vm.responsavelEscolhido(r) && <Icone nome="check" />}</span>
                    <span className="popover-texto">{r}</span>
                  </button>
                ))}
              </>
            )} />
        )}
        {vm.soAsSuas && <span className="badge badge-suave badge-info" title="Você vê só as empresas em que é o responsável do Fiscal no Cadastro">Só as suas empresas</span>}
        {vm.exemplos && <span className="badge badge-warn" title="Modo de exemplo: nada vai para o robô">Exemplo</span>}
      </div>

      {vm.aba === 'balanco' ? (
        <>
          <section className="card dp-lista cartas-balanco">
            <div className="dp-lista-topo">
              <h3 className="dp-titulo">Carta de balanço de {vm.ano}</h3>
              <span className="hint">A carta e a Declaração de inventário em PDF, assinadas com o certificado do escritório, para o e-mail de cada cliente marcado.</span>
            </div>
            {/* o ano, o prazo e os botões numa barra com margem (30/11/2026: colavam na borda do cartão) */}
            <div className="tarefas-barra-topo dp-filtros-linha cartas-controles">
              <label className="cartas-campo">
                <span className="cartas-campo-rotulo">Ano do balanço</span>
                <select className="select-compact" value={vm.ano} onChange={e => vm.setAno(Number(e.target.value))} aria-label="Ano do balanço">
                  {anos.map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              </label>
              <span className="cartas-campo">
                <span className="cartas-campo-rotulo">Entregar o inventário até</span>
                <CampoDataComCalendario valor={vm.prazoTexto} onMudar={vm.setPrazoTexto} rotulo="Prazo de entrega do inventário" />
              </span>
              <span className="tarefas-barra-espaco" />
              <BotaoAcao className="btn btn-outline" carregando={vm.pedindo === 'teste'} textoCarregando="Pedindo…" disabled={!!vm.problema || !vm.linhas.length}
                onClick={() => void vm.mandarTeste()} title="Manda a carta do 1º marcado só para o e-mail do escritório">
                <Icone nome="envelope" />Mandar teste ao escritório
              </BotaoAcao>
              {/* as cartas dos marcados num PDF só, para entregar em mãos (02/12/2026) */}
              <BotaoAcao className="btn btn-outline" carregando={vm.pedindo === 'imprimir'} textoCarregando="Montando…" disabled={!vm.quantosParaImprimir || !!vm.problema}
                onClick={() => void vm.imprimirCartas()} title="Abre as cartas dos marcados num PDF só, para imprimir e entregar em mãos">
                <Icone nome="printer" />Imprimir marcados{vm.quantosParaImprimir ? ' · ' + vm.quantosParaImprimir : ''}
              </BotaoAcao>
              <BotaoAcao carregando={vm.pedindo === 'enviar'} textoCarregando="Pedindo…" disabled={!vm.quantosMarcados || !!vm.problema} onClick={() => void vm.enviar()}>
                <Icone nome="aviao" />Enviar marcados{vm.quantosMarcados ? ' · ' + vm.quantosMarcados : ''}
              </BotaoAcao>
            </div>

            <div className="cartas-resumo">
              {vm.carregando ? <Esqueleto numeros={5} linhas={0} /> : <Numeros lista={numerosDaCarta(vm)} />}
              {vm.problema && <Alerta naLinha titulo="Não dá para mandar ainda" texto={'O ' + vm.problema + '.'} />}
            </div>

            {vm.carregando ? <Esqueleto linhas={8} /> : !vm.linhas.length ? <Vazio compacto titulo="Nenhum cliente com esses filtros" /> : (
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
                      <tr key={l.codigo} className={'dp-linha' + (l.situacao?.situacao === 'enviada' ? ' feita' : '') + (vm.marcado(l.codigo) ? ' cartas-marcada' : '')}>
                        <td className="fgts-marca">
                          <input type="checkbox" checked={vm.marcado(l.codigo)} disabled={!vm.podeMarcar(l)} onChange={() => vm.alternar(l.codigo)} aria-label={'Marcar ' + l.nome} />
                        </td>
                        <td className="num fraco">{l.codigo}</td>
                        <td className="dp-cliente"><span className="dp-cliente-nome">{l.nome}</span></td>
                        <td className="fraco">{l.regime || '—'}</td>
                        <td className="fraco"><EmailDaLinha vm={vm} l={l} /></td>
                        <td><SeloNaLinha selo={l.selo} /></td>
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
              {/* desliga o "Recebe" de todos os sem e-mail da tela de uma vez (30/11/2026) */}
              <button type="button" className="btn btn-outline" disabled={!vm.semEmailLigados || vm.pedindo === 'config'}
                title="Desligar o Recebe de quem não tem e-mail no Cadastro (os da tela)" onClick={() => void vm.desligarOsSemEmail()}>
                <Icone nome="envelope" />Desligar os sem e-mail{vm.semEmailLigados ? ' (' + vm.semEmailLigados + ')' : ''}
              </button>
              {/* o interruptor de sempre, agora com o nome (30/11/2026: era só um "Sim/Não" solto): pausa o mês inteiro; só o admin (02/12/2026) */}
              {vm.podePausar && (
                <span className="cartas-chave">
                  <span className="cartas-chave-rotulo">Envio automático</span>
                  <Interruptor ligado={vm.config.ligado} rotulo="Envio automático do checklist todo mês" onMudar={() => void vm.pausar(!vm.config.ligado)} />
                </span>
              )}
              {/* o checklist na hora (02/12/2026): os da tela com o Recebe ligado que ainda não receberam neste mês */}
              <button type="button" className="btn btn-primary" disabled={!vm.paraMandarAgora || !!vm.pedindo}
                title="Mandar agora o checklist do mês para os clientes da tela com o Recebe ligado" onClick={() => void vm.mandarAgora()}>
                <Icone nome="aviao" />Mandar agora{vm.paraMandarAgora ? ' · ' + vm.paraMandarAgora : ''}
              </button>
            </div>

            {/* o resumo (30/11/2026: no lugar do parágrafo): quando sai, o prazo do cliente e os números da tela */}
            <div className="cartas-resumo">
              {vm.carregando ? <Esqueleto numeros={5} linhas={0} /> : <Numeros lista={numeros(vm)} />}
              {!vm.config.ligado && (
                <Alerta naLinha titulo="O checklist está pausado" texto={'Com o envio automático desligado, o robô não manda o checklist de ' + vm.mes + '. Ligue a chave acima para voltar.'} />
              )}
            </div>

            {vm.carregando ? <Esqueleto linhas={8} /> : !vm.linhasDoChecklist.length ? <Vazio compacto titulo="Nenhum cliente com esses filtros" /> : (
              <div className="table-wrap" ref={tabela}>
                <table className="dp-tabela fgts-tabela">
                  <thead><tr><th>Cód.</th><th>Cliente</th><th>Regime</th><th>E-mail</th><th>Checklist de {vm.mes}</th><th className="cartas-recebe">
                    {/* a chave de todos (30/11/2026): desliga ou liga de uma vez todos os clientes da tela (com a busca e os filtros) */}
                    <span className="cartas-recebe-todos">Recebe
                      <Interruptor semTexto ligado={vm.todosRecebem} rotulo={vm.todosRecebem ? 'Desligar todos os clientes da tela' : 'Ligar todos os clientes da tela'} onMudar={() => void vm.alternarTodos()} />
                    </span>
                  </th></tr></thead>
                  <tbody>
                    {vm.linhasDoChecklist.map(l => (
                      <tr key={l.codigo} className={'dp-linha' + (l.fora ? ' cartas-fora' : '')}>
                        <td className="num fraco">{l.codigo}</td>
                        <td className="dp-cliente"><span className="dp-cliente-nome">{l.nome}</span></td>
                        <td className="fraco">{l.regime || '—'}</td>
                        <td className="fraco">
                          <EmailDaLinha vm={vm} l={l} />
                        </td>
                        <td>
                          <SeloNaLinha selo={l.selo} />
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
