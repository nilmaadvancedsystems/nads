// O Bater ponto no topo do nads (17/12/2026, o dono: "faz uma opção pra quem trabalha meio período bater ponto"): só aparece para
// quem o Diretor ligou a um funcionário do Ponto (Funcionários › Dados › Bate o ponto pelo nads). A hora é a do servidor; a batida
// não se apaga (errou, o Diretor corrige na folha).
import { Icone } from '@nads/ui';
import { useBaterPonto } from './useBaterPonto';

export function BaterPonto() {
  const vm = useBaterPonto();
  if (!vm.aparece) return null;
  return (
    <button type="button" className="btn btn-outline btn-sm ponto-bater" disabled={vm.batendo} onClick={() => void vm.bater()}
      title={vm.horas.length ? 'Hoje: ' + vm.horas.join(', ') : 'Nenhuma batida hoje'}>
      <Icone nome="clock" width={16} height={16} />{vm.batendo ? 'Batendo…' : 'Bater ' + vm.qual}
    </button>
  );
}
