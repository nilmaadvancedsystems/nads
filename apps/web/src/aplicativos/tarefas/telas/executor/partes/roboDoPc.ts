// O nome do robô do PC de quem está usando (o "Vitor" do botão), para a tela do Importar razão (02/12/2026: saiu da tela, a View não
// fala com o repositório)
import { roboDePcDoUsuario } from '../../../dados/notasDoFiscal.firestore';

export function rotuloDoRoboDoPc(): string {
  return roboDePcDoUsuario()?.rotulo || 'Vitor';
}
