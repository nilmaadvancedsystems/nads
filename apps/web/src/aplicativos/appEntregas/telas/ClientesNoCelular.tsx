// A aba Clientes do app (01/12/2026): a busca, "Do Entregas | Todos", as regiões e a lista com a inicial, o nome, a cidade e a
// região, o selo "na rota" e o mapa e a ligação num toque. Tocar abre a página do cliente.
import { Esqueleto, Icone, Vazio, useCarregando } from '@nads/ui';
import { Busca } from './pecas';
import { useClientesNoCelular } from './useClientesNoCelular';

export function ClientesNoCelular() {
  const vm = useClientesNoCelular();
  useCarregando(vm.carregando);
  return (
    <div className="appx-pagina">
      <Busca valor={vm.busca} mudar={vm.setBusca} dica="Nome, código ou CNPJ" rotulo="Buscar cliente" />
      <div className="appx-segmentos" role="tablist" aria-label="Quais clientes">
        <button type="button" role="tab" aria-selected={vm.soEntregas} className={vm.soEntregas ? 'ativa' : ''} onClick={() => vm.setSoEntregas(true)}>Do Entregas</button>
        <button type="button" role="tab" aria-selected={!vm.soEntregas} className={!vm.soEntregas ? 'ativa' : ''} onClick={() => vm.setSoEntregas(false)}>Todos</button>
      </div>
      <div className="appx-pilulas" role="group" aria-label="Regiões">
        {vm.zonas.map(z => <button key={z.valor} type="button" aria-pressed={z.ativa} className={'appx-chip' + (z.ativa ? ' ativa' : '')} onClick={z.alternar}>{z.rotulo}</button>)}
      </div>
      {vm.erro && <p className="appx-erro"><Icone nome="alert" />{vm.erro}</p>}
      {vm.carregando ? <Esqueleto linhas={6} /> : !vm.total ? <Vazio icone="predio" texto="Nenhum cliente com essa busca." /> : (
        <>
          <p className="appx-titulo-secao">{vm.total} {vm.total === 1 ? 'cliente' : 'clientes'}</p>
          <ul className="appx-cartao appx-lista-cartao appx-clientes">
            {vm.clientes.map(c => (
              <li key={c.id}>
                <div className="appx-cliente">
                  <button type="button" className="appx-cliente-abre" onClick={c.abrir}>
                    <span className="appx-avatar" aria-hidden="true">{c.iniciais}</span>
                    <span className="appx-linha-texto"><b>{c.nome}</b><small>{c.sub}</small>{c.naRota && <span className="appx-chips"><span className="appx-selo atencao">na rota</span></span>}</span>
                  </button>
                  {c.irAteLa && <button type="button" className="appx-botao-redondo" aria-label={'Navegar até ' + c.nome} onClick={c.irAteLa}><Icone nome="mapaPin" /></button>}
                  {c.ligar && <button type="button" className="appx-botao-redondo" aria-label={'Ligar para ' + c.nome} onClick={c.ligar}><Icone nome="telefone" /></button>}
                </div>
              </li>
            ))}
          </ul>
          {vm.mais && <button type="button" className="appx-botao-claro largo" onClick={vm.mostrarMais}>{vm.mais}</button>}
        </>
      )}
    </div>
  );
}
