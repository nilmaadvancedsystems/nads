// A página Alterdata da empresa aberta (03/12/2026: "substituir apenas no dev"): no modo desenvolvedor, o balancete e o
// razão que o robô já guardou entram no lugar; fora dele, a de sempre (pedir ao robô). Só as peças do catálogo.
import { Segmentado, SeletorMes, Vazio } from '@nads/ui';
import { AlterdataDaEmpresa } from './AlterdataDaEmpresa';
import { BalanceteDoAlterdata } from './BalanceteDoAlterdata';
import { useBalanceteNaEmpresa } from './useBalanceteNaEmpresa';

export function PaginaAlterdataDaEmpresa() {
  const vm = useBalanceteNaEmpresa();
  if (!vm.dev) return <AlterdataDaEmpresa />;
  if (vm.codigo == null) return <div className="card fc-cartao"><Vazio icone="briefcase" titulo="Empresa não encontrada" /></div>;
  const vistas = <Segmentado valor={vm.vista} onMudar={vm.setVista} opcoes={[{ valor: 'balancete', rotulo: 'Balancete e razão' }, { valor: 'pedidos', rotulo: 'Pedidos ao robô' }]} />;
  // a de pedidos é a página de sempre, com o mês e o Pedir dela
  if (vm.vista === 'pedidos') return <section className="fc">{vistas}<AlterdataDaEmpresa /></section>;
  return (
    <section className="fc">
      <div className="tarefas-barra-topo fc-topo">
        <SeletorMes valor={vm.competencia} onMudar={vm.setCompetencia} rotulo="Competência" />
        {vistas}
      </div>
      <BalanceteDoAlterdata key={vm.codigo} codigo={vm.codigo} competencia={vm.competencia} onCompetencia={vm.setCompetencia} />
    </section>
  );
}
