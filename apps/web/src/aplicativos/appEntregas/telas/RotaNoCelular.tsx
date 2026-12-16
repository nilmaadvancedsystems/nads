// A Rota no app (01/12/2026, 2ª versão): o cartão do dia (o anel do progresso, a previsão e as ações: Ler guia, Organizar,
// Aglutinar, Adicionar), "A fazer | Feitas hoje", a busca e as regiões em pílulas, a próxima parada em destaque (Navegar,
// Ligar, Entregar) e as outras numa linha do tempo; depois, Vencendo, Atestados para buscar e Obrigações do mês. O admin troca
// para Ordem fixa, Protocolos e Qualidade (RotaDoAdmin).
import { Esqueleto, Icone, Vazio, useCarregando } from '@nads/ui';
import { JanelaDoDecimoDoDp } from '../../tarefas/telas/entregas/JanelaDoDecimoDoDp';
import { Anel, Busca } from './pecas';
import { OrdemFixaNoCelular, ProtocolosNoCelular, QualidadeNoCelular } from './RotaDoAdmin';
import { useRotaNoCelular } from './useRotaNoCelular';

type Vm = ReturnType<typeof useRotaNoCelular>;
type Parada = Vm['paradas'][number];

export function RotaNoCelular() {
  const vm = useRotaNoCelular();
  useCarregando(vm.carregando);
  return (
    <div className="appx-pagina">
      {vm.categorias.length > 1 && (
        <div className="appx-segmentos rolavel" role="tablist" aria-label="Categorias da rota">
          {vm.categorias.map(c => (
            <button key={c.id} type="button" role="tab" aria-selected={vm.categoria === c.id} className={vm.categoria === c.id ? 'ativa' : ''} onClick={() => vm.setCategoria(c.id)}>{c.rotulo}</button>
          ))}
        </div>
      )}
      {vm.erro && <p className="appx-erro"><Icone nome="alert" />{vm.erro}</p>}
      {vm.categoria === 'paradas' ? <Paradas vm={vm} /> : (
        <>
          {vm.categoria === 'ordem' && <OrdemFixaNoCelular rota={vm.rota} />}
          {vm.categoria === 'protocolos' && <ProtocolosNoCelular rota={vm.rota} />}
          {vm.categoria === 'qualidade' && <QualidadeNoCelular rota={vm.rota} />}
        </>
      )}
      {vm.decimoAberto && <JanelaDoDecimoDoDp onFechar={vm.fecharDecimo} />}
    </div>
  );
}

function Paradas({ vm }: { vm: Vm }) {
  return (
    <>
      {vm.avisosDesligados && <p className="appx-dica"><Icone nome="sino" />Os avisos de parada nova estão desligados. Ligue em Configurações › Apps › Entregas Nilma › Notificações.</p>}

      <section className="appx-cartao appx-dia">
        <div className="appx-dia-topo">
          <Anel fracao={vm.progresso.fracao} numero={String(vm.progresso.feitas)} legenda={'de ' + vm.progresso.total} />
          <div className="appx-dia-textos">
            <b>{vm.resumo}</b>
            {vm.previsao ? <span title={vm.previsao.dica}>{vm.previsao.texto}</span> : <span>{vm.quantas ? vm.quantas + (vm.quantas === 1 ? ' parada' : ' paradas') : 'Nada na rota agora'}</span>}
          </div>
        </div>
        <div className="appx-dia-acoes">
          {vm.lerGuia && <button type="button" className="appx-acao" onClick={vm.lerGuia}><Icone nome="codigoBarras" /><span>Ler guia</span></button>}
          <button type="button" className={'appx-acao' + (vm.organizar ? ' ativa' : '')} aria-pressed={vm.organizar} onClick={vm.alternarOrganizar}><Icone nome="ordenar" /><span>{vm.organizar ? 'Pronto' : 'Organizar'}</span></button>
          <button type="button" className={'appx-acao' + (vm.aglutinar ? ' ativa' : '')} aria-pressed={vm.aglutinar} onClick={vm.alternarAglutinar}><Icone nome="checklist" /><span>Aglutinar</span></button>
          <button type="button" className="appx-acao" onClick={vm.adicionar}><Icone nome="plus" /><span>Adicionar</span></button>
        </div>
        <div className="appx-dia-extras">
          {vm.organizarPelaFixa && <button type="button" className="appx-botao-claro" disabled={vm.organizandoPelaFixa} onClick={vm.organizarPelaFixa}><Icone nome="list" />{vm.organizandoPelaFixa ? 'Organizando…' : 'Organizar pela ordem fixa'}</button>}
          <button type="button" className="appx-botao-claro" onClick={vm.abrirDecimo}><Icone nome="caminhao" />Folha e 13º do DP</button>
        </div>
      </section>

      <div className="appx-segmentos" role="tablist" aria-label="A fazer ou feitas">
        <button type="button" role="tab" aria-selected={vm.vista === 'fazer'} className={vm.vista === 'fazer' ? 'ativa' : ''} onClick={() => vm.setVista('fazer')}>A fazer<span className="appx-conta">{vm.quantas}</span></button>
        <button type="button" role="tab" aria-selected={vm.vista === 'feitas'} className={vm.vista === 'feitas' ? 'ativa' : ''} onClick={() => vm.setVista('feitas')}>Feitas hoje<span className="appx-conta">{vm.feitas.length}</span></button>
      </div>

      {vm.vista === 'fazer' ? <AFazer vm={vm} /> : <Feitas vm={vm} />}
    </>
  );
}

function AFazer({ vm }: { vm: Vm }) {
  return (
    <>
      <Busca valor={vm.busca} mudar={vm.setBusca} dica="Buscar por nome, código ou CNPJ" rotulo="Buscar cliente na rota" />
      <div className="appx-pilulas" role="group" aria-label="Regiões">
        {vm.zonas.map(z => <button key={z.valor} type="button" aria-pressed={z.ativa} className={'appx-chip' + (z.ativa ? ' ativa' : '')} onClick={z.alternar}>{z.rotulo}</button>)}
        {vm.pessoas.length > 1 && (
          <select className="appx-chip appx-chip-select" aria-label="Pessoa" value={vm.pessoa} onChange={e => vm.setPessoa(e.target.value)}>
            <option value="">Todas as pessoas</option>{vm.pessoas.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        )}
      </div>

      {vm.carregando ? <Esqueleto linhas={4} /> : !vm.quantas ? (
        <Vazio icone="caminhao" texto={vm.filtrando ? 'Nenhuma parada com esse filtro.' : 'Nenhuma entrega na rota. Bom trabalho!'} />
      ) : (
        <>
          {vm.destaque && <ProximaParada p={vm.destaque} vm={vm} />}
          {vm.paradas.length > 0 && (
            <>
              {vm.destaque && <h2 className="appx-titulo-secao">Depois</h2>}
              {vm.organizar && <p className="appx-dica"><Icone nome="ordenar" />Use ↑ e ↓ para mudar a ordem. Ela fica salva para todos.</p>}
              <ol className="appx-linha-do-tempo">{vm.paradas.map(p => <LinhaDaParada key={p.e.id} p={p} vm={vm} />)}</ol>
            </>
          )}
        </>
      )}

      {vm.vencimentos.length > 0 && (
        <section className="appx-cartao appx-lista-cartao">
          <h2><Icone nome="clock" />Vencendo</h2>
          <ul>
            {vm.vencimentos.map(v => (
              <li key={v.e.id}><button type="button" onClick={() => vm.abrirParada(v.e)}>
                <span className="appx-linha-texto"><b>{v.e.clienteNome || 'sem cliente'}</b><small>{v.sub}</small></span>
                <span className={'appx-selo ' + (v.vencido ? 'perigo' : 'atencao')}>{v.prazo}</span>
                <Icone nome="chevronRight" />
              </button></li>
            ))}
          </ul>
          {vm.maisVencimentos && <button type="button" className="appx-link" onClick={vm.alternarVencimentos}>{vm.maisVencimentos}</button>}
        </section>
      )}

      {vm.atestados.length > 0 && (
        <section className="appx-cartao appx-lista-cartao">
          <h2><Icone nome="fileText" />Atestados para buscar</h2>
          <ul>
            {vm.atestados.map(a => (
              <li key={a.s.id}><div className="appx-linha-estatica">
                <span className="appx-linha-texto"><b>{a.titulo}</b><small>{a.sub}</small></span>
                {a.s.urgente && <span className="appx-selo atencao">Urgente</span>}
                {a.podeConcluir && <button type="button" className="appx-botao-pequeno" onClick={() => void vm.concluirAtestado(a.s.id)}><Icone nome="check" />Buscado</button>}
              </div></li>
            ))}
          </ul>
        </section>
      )}

      {vm.obrigacoes.length > 0 && (
        <section className="appx-cartao appx-lista-cartao">
          <h2><Icone nome="calendar" />Obrigações do mês</h2>
          <ul>
            {vm.obrigacoes.map(o => (
              <li key={o.obrigacao.id}><div className="appx-linha-estatica">
                <span className="appx-linha-texto"><b>{o.obrigacao.nome}</b><small>{o.data}{o.naRota ? ' · ' + o.naRota + (o.naRota === 1 ? ' guia na rota' : ' guias na rota') : ''}</small></span>
                <span className={'appx-selo ' + (o.classe === 'hoje' ? 'perigo' : o.classe === 'perto' ? 'atencao' : '')}>{o.prazo}</span>
              </div></li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** Os selos da parada: quantas entregas, a 2ª tentativa e o lembrete. */
function Selos({ p }: { p: Parada }) {
  if (p.quantas <= 1 && p.tentativa <= 1 && !p.lembretes) return null;
  return (
    <span className="appx-chips">
      {p.quantas > 1 && <span className="appx-selo">{p.quantas} entregas</span>}
      {p.tentativa > 1 && <span className="appx-selo perigo">{p.tentativa}ª vez</span>}
      {p.lembretes > 0 && <span className="appx-selo atencao" title={p.lembretesTexto}><Icone nome="sino" />Falar com o cliente</span>}
    </span>
  );
}

function ProximaParada({ p, vm }: { p: Parada; vm: Vm }) {
  return (
    <section className="appx-cartao appx-proxima" aria-label="Próxima parada">
      <span className="appx-sobretitulo">Próxima parada · {p.posicao}</span>
      <button type="button" className="appx-proxima-nome" onClick={p.abrirCliente || p.assinar}>
        <b>{p.titulo || 'sem cliente'}</b><Icone nome="chevronRight" />
      </button>
      <Selos p={p} />
      <p className="appx-proxima-docs">{p.sub}</p>
      {p.endereco && <p className="appx-proxima-linha"><Icone nome="mapaPin" />{p.endereco}</p>}
      {p.referencia && <p className="appx-proxima-linha appx-suave">Referência: {p.referencia}</p>}
      {p.quando && <p className="appx-proxima-linha appx-suave"><Icone nome="clock" />{p.quando}</p>}
      {p.aviso && <p className="appx-proxima-linha appx-atencao"><Icone nome="alert" />{p.aviso}</p>}
      {p.lembretes > 0 && <p className="appx-lembrete"><Icone nome="sino" />{p.lembretesTexto}</p>}
      <div className="appx-proxima-acoes">
        <button type="button" className="appx-botao-redondo grande" aria-label="Navegar até o cliente" disabled={!p.irAteLa} onClick={p.irAteLa || undefined}><Icone nome="mapaPin" /><small>Navegar</small></button>
        <button type="button" className="appx-botao-redondo grande" aria-label="Ligar para o cliente" disabled={!p.ligar} onClick={p.ligar || undefined}><Icone nome="telefone" /><small>Ligar</small></button>
        <button type="button" className="appx-botao-grande" onClick={p.assinar}><Icone nome="lapis" />Entregar{p.quantas > 1 ? ' as ' + p.quantas : ''}</button>
      </div>
      {p.juntas && <button type="button" className="appx-botao-claro" title={p.juntas.dica} onClick={() => { if (p.juntas) vm.abrirJuntas(p.juntas.titulo, p.juntas.lista); }}><Icone nome="checklist" />Entregar as {p.juntas.n} deste endereço</button>}
    </section>
  );
}

function LinhaDaParada({ p, vm }: { p: Parada; vm: Vm }) {
  return (
    <li className="appx-tempo-item">
      <span className="appx-tempo-ponto">{p.posicao}</span>
      <div className="appx-tempo-cartao">
        <button type="button" className="appx-tempo-abre" onClick={p.assinar}>
          <b>{p.titulo || 'sem cliente'}</b>
          <Selos p={p} />
          <small>{p.sub}</small>
          {p.endereco && <small className="appx-tempo-endereco"><Icone nome="mapaPin" />{p.endereco}</small>}
          {p.aviso && <small className="appx-atencao"><Icone nome="alert" />{p.aviso}</small>}
        </button>
        {vm.organizar ? (
          <div className="appx-tempo-acoes">
            <button type="button" className="appx-botao-redondo" aria-label={'Subir ' + p.titulo} disabled={!p.subir} onClick={p.subir || undefined}><Icone nome="arrowUp" /></button>
            <button type="button" className="appx-botao-redondo" aria-label={'Descer ' + p.titulo} disabled={!p.descer} onClick={p.descer || undefined}><Icone nome="arrowDown" /></button>
          </div>
        ) : (
          <div className="appx-tempo-acoes">
            {p.irAteLa && <button type="button" className="appx-botao-redondo" aria-label={'Navegar até ' + p.titulo} onClick={p.irAteLa}><Icone nome="mapaPin" /></button>}
            {p.ligar && <button type="button" className="appx-botao-redondo" aria-label={'Ligar para ' + p.titulo} onClick={p.ligar}><Icone nome="telefone" /></button>}
            {p.juntas && <button type="button" className="appx-botao-redondo" aria-label={p.juntas.dica} title={p.juntas.dica} onClick={() => { if (p.juntas) vm.abrirJuntas(p.juntas.titulo, p.juntas.lista); }}><Icone nome="checklist" /></button>}
          </div>
        )}
      </div>
    </li>
  );
}

function Feitas({ vm }: { vm: Vm }) {
  if (!vm.feitas.length) return <Vazio icone="checkCircle" texto="Nenhuma entrega feita hoje ainda." />;
  return (
    <ul className="appx-cartao appx-lista-cartao appx-feitas">
      {vm.feitas.map(f => (
        <li key={f.e.id}><button type="button" onClick={f.abrir}>
          <span className={'appx-feita-icone' + (f.naoEntregue ? ' falha' : '')}><Icone nome={f.naoEntregue ? 'alert' : 'check'} /></span>
          <span className="appx-linha-texto"><b>{f.e.clienteNome || 'sem cliente'}</b><small>{f.sub}</small></span>
          <span className="appx-hora">{f.hora}</span>
        </button></li>
      ))}
    </ul>
  );
}
