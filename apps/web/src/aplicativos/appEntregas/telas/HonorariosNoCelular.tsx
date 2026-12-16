// Os Honorários no app (01/12/2026, a aba Honorários do entregas.html): o mês com ‹ ›, os filtros com a contagem, a busca e a
// lista (a situação em selo colorido, a forma e o dia; o mapa e a ligação num toque).
import { Esqueleto, Icone, Vazio, useCarregando } from '@nads/ui';
import { Busca, MesComSetas } from './pecas';
import { useHonorariosNoCelular } from './useHonorariosNoCelular';

const TOM = { pendente: 'perigo', 'na-rota': 'atencao', entregue: 'ok', 'sem-visita': '' } as const;

export function HonorariosNoCelular() {
  const vm = useHonorariosNoCelular();
  useCarregando(vm.carregando);
  return (
    <div className="appx-pagina">
      <MesComSetas mes={vm.mes} anterior={vm.anterior} proximo={vm.proximo} />
      <div className="appx-segmentos rolavel" role="tablist" aria-label="Situação do honorário">
        {vm.filtros.map(f => <button key={f.id} type="button" role="tab" aria-selected={f.ativo} className={f.ativo ? 'ativa' : ''} onClick={f.escolher}>{f.rotulo}<span className="appx-conta">{f.conta}</span></button>)}
      </div>
      <Busca valor={vm.busca} mudar={vm.setBusca} dica="Nome, código ou CNPJ" rotulo="Buscar cliente" />
      {vm.erro && <p className="appx-erro"><Icone nome="alert" />{vm.erro}</p>}
      {vm.carregando ? <Esqueleto linhas={6} /> : !vm.linhas.length ? <Vazio icone="dinheiro" texto="Nenhum honorário nesta situação." /> : (
        <ul className="appx-cartao appx-lista-cartao appx-clientes">
          {vm.linhas.map(h => (
            <li key={h.clienteId}>
              <div className="appx-cliente">
                <button type="button" className="appx-cliente-abre" onClick={h.abrir}>
                  <span className="appx-linha-texto"><b>{h.nome}</b><small>{h.sub}</small><span className="appx-chips"><span className={'appx-selo ' + TOM[h.situacao]}>{h.rotulo}</span></span></span>
                </button>
                {h.irAteLa && <button type="button" className="appx-botao-redondo" aria-label={'Navegar até ' + h.nome} onClick={h.irAteLa}><Icone nome="mapaPin" /></button>}
                {h.ligar && <button type="button" className="appx-botao-redondo" aria-label={'Ligar para ' + h.nome} onClick={h.ligar}><Icone nome="telefone" /></button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
