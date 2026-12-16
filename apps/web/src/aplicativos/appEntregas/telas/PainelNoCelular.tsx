// O Painel no app (02/12/2026): "Entregas | Números". Entregas: o mês com ‹ ›, a situação em pílulas, o colaborador do Fiscal, a
// busca e a lista (o selo da situação embaixo do nome; tocar abre o cliente ou a entrega), "Sem entrega há tempo" e, no
// navegador, Exportar. Números: o anel de quem já recebeu (tocar filtra a lista), as entregas por dia em barras (tocar mostra
// o dia), o ranking com a meta e os lugares das entregas (cada um abre no mapa).
import { Esqueleto, Icone, Vazio, useCarregando } from '@nads/ui';
import { Anel, Busca, MesComSetas } from './pecas';
import { usePainelNoCelular } from './usePainelNoCelular';

type Vm = ReturnType<typeof usePainelNoCelular>;

export function PainelNoCelular() {
  const vm = usePainelNoCelular();
  useCarregando(vm.carregando);
  return (
    <div className="appx-pagina">
      <div className="appx-segmentos" role="tablist" aria-label="Painel">
        {vm.categorias.map(c => (
          <button key={c.id} type="button" role="tab" aria-selected={vm.categoria === c.id} className={vm.categoria === c.id ? 'ativa' : ''} onClick={() => vm.setCategoria(c.id)}>{c.rotulo}</button>
        ))}
      </div>
      <MesComSetas mes={vm.mes} anterior={vm.anterior} proximo={vm.proximo} />
      {vm.erro && <p className="appx-erro"><Icone nome="alert" />{vm.erro}</p>}
      {vm.avisoDoLimite && <p className="appx-erro"><Icone nome="alert" />{vm.avisoDoLimite}</p>}
      {vm.categoria === 'entregas' ? <Entregas vm={vm} /> : <Numeros vm={vm} />}
    </div>
  );
}

function Entregas({ vm }: { vm: Vm }) {
  return (
    <>
      <div className="appx-pilulas" role="group" aria-label="Situação">
        {vm.filtros.map(f => <button key={f.valor} type="button" aria-pressed={vm.filtro === f.valor} className={'appx-chip' + (vm.filtro === f.valor ? ' ativa' : '')} onClick={() => vm.setFiltro(f.valor)}>{f.rotulo}</button>)}
      </div>
      <Busca valor={vm.busca} mudar={vm.setBusca} dica="Nome, código ou CNPJ" rotulo="Buscar cliente" />
      {vm.colaboradoresDoFiscal.length > 0 && (
        <label className="appx-seletor"><Icone nome="usuario" />
          <select aria-label="Colaborador do Fiscal" value={vm.fiscal} onChange={e => vm.setFiscal(e.target.value)}>
            <option value="">Todo o Fiscal</option>
            {vm.colaboradoresDoFiscal.map(c => <option key={c.valor} value={c.valor}>{c.rotulo}</option>)}
          </select>
          <Icone nome="chevronDown" />
        </label>
      )}

      {vm.semEntrega > 0 && (
        <button type="button" className="appx-faixa-alerta" onClick={vm.verSemEntrega}>
          <Icone nome="alert" />
          <span className="appx-linha-texto"><b>Sem entrega há tempo</b><small>{vm.semEntrega + (vm.semEntrega === 1 ? ' cliente' : ' clientes')} sem receber nada há 3 competências</small></span>
          <Icone nome="chevronRight" />
        </button>
      )}

      {vm.carregando ? <Esqueleto linhas={6} /> : !vm.linhas.length ? <Vazio icone="barChart" texto="Nenhum cliente com esse filtro." /> : (
        <>
          <p className="appx-titulo-secao">{vm.linhas.length} {vm.linhas.length === 1 ? 'cliente' : 'clientes'}</p>
          <ul className="appx-cartao appx-lista-cartao">
            {vm.linhas.map(x => (
              <li key={x.l.chave}><button type="button" onClick={x.abrir}>
                <span className="appx-linha-texto">
                  <b>{x.l.nome}</b>
                  <small>{x.sub}</small>
                  <span className="appx-chips"><span className={'appx-selo ' + x.tomDoApp}>{x.rotulo}</span></span>
                </span>
                <Icone nome="chevronRight" />
              </button></li>
            ))}
          </ul>
        </>
      )}

      {(vm.exportarPdf || vm.exportarPlanilha) && (
        <div className="appx-dia-extras">
          {vm.exportarPdf && <button type="button" className="appx-botao-claro" onClick={vm.exportarPdf}><Icone nome="fileDown" />Exportar PDF</button>}
          {vm.exportarPlanilha && <button type="button" className="appx-botao-claro" onClick={vm.exportarPlanilha}><Icone nome="download" />Exportar planilha</button>}
        </div>
      )}
    </>
  );
}

function Numeros({ vm }: { vm: Vm }) {
  return (
    <>
      <section className="appx-cartao appx-dia">
        <div className="appx-dia-topo">
          <Anel fracao={vm.fracaoDoMes} numero={vm.numeros.porcento + '%'} legenda="receberam" tamanho={84} />
          <div className="appx-dia-textos">
            <b>{vm.resumoDoMes}</b>
            <span>Toque para ver quem já recebeu ou quem falta</span>
          </div>
        </div>
        <div className="appx-dia-extras">
          <button type="button" className="appx-botao-claro" onClick={() => vm.filtrarPeloAnel('receberam')}><Icone nome="checkCircle" />Já receberam</button>
          <button type="button" className="appx-botao-claro" onClick={() => vm.filtrarPeloAnel('faltam')}><Icone nome="clock" />Ainda não</button>
        </div>
      </section>

      <section className="appx-cartao appx-lista-cartao">
        <h2><Icone nome="barChart" />Entregas por dia</h2>
        {!vm.barras.length ? <Vazio compacto icone="caminhao" texto="Nenhuma entrega confirmada nesta competência ainda." /> : (
          <div className="appx-barras-caixa">
            <div className="appx-barras" role="group" aria-label="Entregas por dia">
              {vm.barras.map(b => (
                <button key={b.chave} type="button" className={'appx-barra' + (b.ativa ? ' ativa' : '')} aria-label={b.leitura} aria-pressed={b.ativa} onClick={b.escolher}>
                  <span className="appx-barra-coluna"><span style={{ height: b.altura + '%' }} /></span>
                  <small>{b.rotulo}</small>
                </button>
              ))}
            </div>
            <p className="appx-suave appx-barras-texto">{vm.textoDoDia}</p>
          </div>
        )}
      </section>

      <section className="appx-cartao appx-lista-cartao">
        <h2><Icone nome="trofeu" />Ranking da equipe</h2>
        {vm.meta && (
          <div className="appx-meta">
            <p>{vm.meta.texto}</p>
            <span className="appx-progresso"><span style={{ width: vm.meta.pct + '%' }} /></span>
          </div>
        )}
        {!vm.ranking.length ? <Vazio compacto icone="caminhao" texto="Nenhuma entrega confirmada nesta competência ainda." /> : (
          <ul>
            {vm.ranking.map(r => (
              <li key={r.nome}><div className="appx-linha-estatica">
                <span className={'appx-posicao' + (r.posicao <= 3 ? ' p' + r.posicao : '')}>{r.posicao}</span>
                <span className="appx-linha-texto">
                  <b>{r.nome}</b>
                  {vm.meta && <span className="appx-progresso pequeno"><span className={r.batida ? 'batida' : ''} style={{ width: r.pct + '%' }} /></span>}
                </span>
                <span className="appx-numero">{r.total}<small>{r.total === 1 ? 'entrega' : 'entregas'}</small></span>
              </div></li>
            ))}
          </ul>
        )}
        {vm.podeDefinirMeta && <button type="button" className="appx-link appx-link-rodape" onClick={vm.definirMeta}><Icone nome="alvo" />Definir a meta do mês</button>}
      </section>

      <section className="appx-cartao appx-lista-cartao">
        <h2><Icone nome="mapaPin" />Onde foram as entregas</h2>
        {!vm.pontos.length ? <Vazio compacto icone="mapaPin" texto="Nenhuma entrega com localização capturada ainda." /> : (
          <ul>
            {vm.pontos.map(p => (
              <li key={p.id}><button type="button" onClick={p.abrirMapa}>
                <span className={'appx-feita-icone' + (p.falha ? ' falha' : '')}><Icone nome={p.falha ? 'alert' : 'mapaPin'} /></span>
                <span className="appx-linha-texto"><b>{p.nome}</b><small>{p.texto} · {p.quando}</small></span>
                <Icone nome="chevronRight" />
              </button></li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
