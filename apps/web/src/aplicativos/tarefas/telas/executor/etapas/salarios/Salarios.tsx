// A etapa Salários e INSS como tela própria (Vitor, 07/10/2026): o título e, embaixo, as abas Salários / INSS; o FGTS saiu
// (Vitor, 10/11/2026: "remove o fgts, já que conferimos no início")
// (o Segmentado, como em Clientes); cada aba mostra a parte dela. O mês devedor (ou a folha que não zerou) trava o Próximo.
import { tarefas } from '@nads/core';
import { Segmentado } from '@nads/ui';
import { useChaveDaEtapa, useEtapaAberta } from '../contexto';
import { useGuardado } from '../../../../../../comum/guardado';
import { InssDaEtapa } from '../../partes/InssDaEtapa';
import { FeriasDoDp } from '../../partes/FeriasDoDp';
import { FolhaDoDp } from '../../partes/FolhaDoDp';
import { InssPorFuncionarioDoDp } from '../../partes/InssPorFuncionarioDoDp';
import { useSalarios } from './useSalarios';

const CONFERIR = tarefas.ROTINA_CONTABIL.etapas.find(e => e.id === 'folha')?.conferir;

type Aba = 'salarios' | 'inss';
const ABAS: { valor: Aba; rotulo: string }[] = [{ valor: 'salarios', rotulo: 'Salários' }, { valor: 'inss', rotulo: 'INSS' }];

export function Salarios() {
  const vm = useSalarios();
  const s = useEtapaAberta();
  // a aba fica guardada (Vitor, 15/10/2026: voltou, está onde parou)
  const [guardada, setAba] = useGuardado<Aba>(useChaveDaEtapa('salarios') + '|aba', 'salarios');
  // quem tinha parado na aba do FGTS volta para Salários
  const aba: Aba = guardada === 'inss' ? 'inss' : 'salarios';
  return (
    <section>
      <header className="topbar"><div><h2 className="page-title">Salários e INSS</h2></div></header>
      <div className="tarefas-barra-topo">
        <Segmentado<Aba> valor={aba} onMudar={setAba} opcoes={ABAS} />
      </div>
      <InssDaEtapa inss={vm.inss} conferir={CONFERIR} teste={vm.teste} folha={vm.folha} so={aba} />
      {/* o INSS por funcionário do DP (10/12/2026, a gravação do Vitor): o robô puxa a Conferência INSS por Funcionário do mês */}
      {aba === 'inss' && <InssPorFuncionarioDoDp codigo={s.codigo ?? null} empresa={s.nome} meses={s.meses} />}
      {/* as férias do DP (10/12/2026, a gravação do Vitor): o robô puxa os recibos de férias iniciadas no período, nas duas abas */}
      <FeriasDoDp codigo={s.codigo ?? null} empresa={s.nome} meses={s.meses} />
      {/* a folha de pagamento do DP (10/12/2026, a gravação do Vitor): o robô puxa a folha do mês */}
      <FolhaDoDp codigo={s.codigo ?? null} empresa={s.nome} meses={s.meses} />
    </section>
  );
}
