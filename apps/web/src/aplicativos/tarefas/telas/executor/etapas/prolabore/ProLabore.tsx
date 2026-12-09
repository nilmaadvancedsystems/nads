// A etapa Pró-labore (Vitor, 07/10/2026: "só importar o razão e ver se tá zerando"): a linha do razão do Pró-labore a pagar,
// como a de Salários. O razão é obrigatório; o mês pode fechar credor (o pró-labore do mês), mas o de antes tem que ser pago
// no mês — sobra antiga ou mês devedor trava o Próximo.
import { useDadosDeTesteDaEtapa, useEtapaAberta, useRequisitosDaEtapa } from '../contexto';
import { useRazaoDaFolha } from '../../useRazaoDaFolha';
import { RazaoDaFolha } from '../../partes/RazaoDaFolha';
import { Icone } from '@nads/ui';

function useProLabore() {
  const s = useEtapaAberta();
  const vm = useRazaoDaFolha('prolabore', s.nome + '|prolabore|' + s.meses.join(','), s.meses, s.nome);
  // o ⚡ de cima: os mesmos razões de teste da linha
  useDadosDeTesteDaEtapa(s.dev ? vm.teste.map((x, i) => ({ id: String(i), rotulo: x.rotulo })) : [], id => vm.teste[+id]?.onClick());
  // sem a conta, nada a pedir (09/12/2026, na 49: aberta antes da vez, a etapa pedia o razão de uma conta que a empresa não tem)
  const faltam = vm.semConta ? [] : [
    ...(!vm.temRazao ? ['Importar o razão do Pró-labore a pagar'] : []),
    ...vm.sobras.map(x => 'O pró-labore de antes não zerou em ' + x.mes + ' (sobrou ' + x.valor + ')'),
    ...(vm.devedores.length ? ['Corrigir o saldo devedor do Pró-labore a pagar em ' + vm.devedores.join(', ')] : []),
  ];
  // sem conta de pró-labore na empresa (nada no dinâmico, no Cadastro e no balancete; 01/12/2026): a Tarefa dispensa a etapa
  useRequisitosDaEtapa({ pronto: !faltam.length, faltam, ...(vm.semConta ? { semProlabore: true } : {}) });
  return { vm, dev: s.dev };
}

export function ProLabore() {
  const { vm, dev } = useProLabore();
  return (
    <section>
      <header className="topbar"><div><h2 className="page-title">Pró-labore</h2></div></header>
      <div className="imp-lista">
        {vm.semConta ? (
          <div className="imp-bloco imp-ok">
            <div className="imp-linha">
              <span className="imp-ico"><Icone nome="check" /></span>
              <div className="imp-txt imp-txt-larga">
                <span><b>Pró-labore a pagar</b></span>
                <div className="imp-resumo"><div><span>A empresa não tem a conta (nem no balancete dinâmico, nem no plano): nada a conferir</span></div></div>
              </div>
            </div>
          </div>
        ) : <RazaoDaFolha vm={vm} dev={dev} />}
      </div>
    </section>
  );
}
