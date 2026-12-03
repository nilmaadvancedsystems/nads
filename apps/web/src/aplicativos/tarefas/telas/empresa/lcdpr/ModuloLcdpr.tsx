// O módulo LCDPR do menu (03/12/2026: "deixa apenas para gustavo.s um modulo do lcdpr"): a mesma tela da etapa LCDPR, com
// a empresa embaixo do título (e a escolha dela, quando houver mais de uma) e o "Meses" no topo.
import { MenuSuspenso } from '@nads/ui';
import { TelaDoLcdpr } from './TelaDoLcdpr';
import { useModuloLcdpr } from './useModuloLcdpr';

export function ModuloLcdpr({ pagina }: { pagina: string }) {
  const vm = useModuloLcdpr(pagina);
  const subtitulo = vm.outras.length
    ? <MenuSuspenso rotulo={vm.empresa} titulo="A empresa do LCDPR" className="btn btn-ghost" largura={320}
      itens={vm.outras.map(o => ({ rotulo: o.rotulo, marcado: o.marcado, onClick: () => vm.escolherEmpresa(o.codigo) }))} />
    : vm.empresa;
  return <TelaDoLcdpr key={vm.empresa} pagina={vm.pagina} titulo={vm.titulo} meses={vm.meses} subtitulo={subtitulo} />;
}
