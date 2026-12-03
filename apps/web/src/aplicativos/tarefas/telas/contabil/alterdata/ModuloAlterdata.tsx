// O módulo Alterdata (02/12/2026: "coloca a tela como um módulo próprio"; só no modo desenvolvedor): a empresa e o mês na
// barra e, embaixo, o balancete e o razão lidos do backup. Só as peças do catálogo.
import { SeletorMes, useCarregando, Vazio } from '@nads/ui';
import { EmpresaDaBarra } from '../../fiscal/partes/EmpresaDaBarra';
import { BalanceteDoAlterdata } from './BalanceteDoAlterdata';
import { useModuloAlterdata } from './useModuloAlterdata';

export function ModuloAlterdata() {
  const vm = useModuloAlterdata();
  useCarregando(vm.carregando);
  return (
    <section className="fc">
      <div className="tarefas-barra-topo fc-topo">
        <EmpresaDaBarra vm={vm} id="alterdata-empresas" />
        <SeletorMes valor={vm.competencia} onMudar={vm.setCompetencia} rotulo="Competência" />
      </div>
      {vm.codigo == null ? (
        <div className="card fc-cartao"><Vazio icone="briefcase" titulo="Escolha a empresa" texto="Busque pelo código ou pelo nome: saem o balancete e o razão do mês escolhido." /></div>
      ) : (
        <BalanceteDoAlterdata key={vm.codigo} codigo={vm.codigo} competencia={vm.competencia} onCompetencia={vm.setCompetencia} exemplos={vm.exemplos} />
      )}
    </section>
  );
}
