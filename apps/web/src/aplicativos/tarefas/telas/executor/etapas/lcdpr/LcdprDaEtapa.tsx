// A etapa LCDPR (16/10/2026: a 62 "só precisa do lcdpr"): a mesma ferramenta LCDPR de antes (telas/empresa/lcdpr), sem
// duplicar nada — a aba de cima escolhe a tela: Lançamentos (importar e conferir), as listas da Classificação, as Tabelas
// de apoio e a Configuração. No topo, o "Meses": os meses abertos juntos (11/11/2026). A tela é a mesma do módulo LCDPR.
import { TelaDoLcdpr } from '../../../empresa/lcdpr/TelaDoLcdpr';
import { useLcdprDaEtapa } from './useLcdprDaEtapa';

export function LcdprDaEtapa() {
  const vm = useLcdprDaEtapa();
  return <TelaDoLcdpr pagina={vm.pagina} titulo={vm.titulo} meses={vm.meses} />;
}
