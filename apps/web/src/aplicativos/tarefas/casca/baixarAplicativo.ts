// "Baixar o aplicativo" no menu da foto (22/12/2026, "coloca a opcao de baixar o app em algum lugar do nads"). O instalador tem
// ~113 MB: fica nas versões (Releases) do nads-instalador, um repositório
// público só com o instalador (25/12/2026: o do código vai ser privado), e não no site, que o guardaria de novo a cada publicação. O endereço é
// fixo: a versão nova do aplicativo troca o arquivo no mesmo lugar (programas/nadszap-windows/LEIAME.md).
import { aplicativoDoWindows } from '../telas/suporte/avisoDoComputador';

export const INSTALADOR_DO_WINDOWS = 'https://github.com/nilmaadvancedsystems/nads-instalador/releases/download/nads-windows/Instalar-NADS.exe';

/** Só para quem está no Windows, no navegador: dentro do aplicativo, no celular e no Mac o botão não aparece. */
export const podeBaixarOAplicativo = (agente = navigator.userAgent): boolean => /Windows NT/.test(agente) && !aplicativoDoWindows();

export function baixarOAplicativo(): void {
  const a = document.createElement('a');
  a.href = INSTALADOR_DO_WINDOWS;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
