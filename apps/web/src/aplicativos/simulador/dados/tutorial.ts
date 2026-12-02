// O tutorial do Simulador de jornada (02/12/2026: "monta um tutorial tipo da area do cliente para ser facil de
// entender"): os passos no formato do tutorial da Área do Cliente (cliente/partes/Tutorial.tsx desenha). Cada passo
// acende uma parte da tela pela classe sim-*; o primeiro e o último são o cartão do meio.
import type { PassoDoTutorial } from '../../cliente/dados/tutorial';

export const PASSOS_DO_SIMULADOR: readonly PassoDoTutorial[] = [
  { id: 'oi', capitulo: 'Começo', icone: 'clock', titulo: 'Simulador de jornada',
    texto: 'Em quatro passos rápidos você vê se a escala da sua empresa cabe na nova regra do fim da 6x1.' },
  { id: 'regra', capitulo: 'A regra', alvo: '.sim-regra', icone: 'scale', titulo: 'Escolha a regra',
    texto: 'O limite da semana vai baixando:',
    marcas: [
      { alvo: '.sim-regra', texto: '44h: vale hoje' },
      { alvo: '.sim-regra', texto: '42h: a partir de 16/12/2026' },
      { alvo: '.sim-regra', texto: '40h: a partir de 16/12/2027' },
    ] },
  { id: 'horarios', capitulo: 'Os horários', alvo: '.sim-horarios', icone: 'calendar', titulo: 'Lance os horários',
    texto: 'Entrada, almoço e saída de cada dia. Dia em branco conta como folga.',
    marcas: [{ alvo: '.sim-exemplos', texto: 'Ou comece por um dos Exemplos e só ajuste' }] },
  { id: 'resultado', capitulo: 'O resultado', alvo: '.sim-numeros', icone: 'checkCircle', titulo: 'Veja o resultado',
    texto: 'O total da semana, quanto ainda cabe e os dias de descanso.',
    marcas: [{ alvo: '.sim-horarios', texto: 'O selo de cada dia diz se está tudo certo; se não, embaixo aparece o que ajustar' }] },
  { id: 'nova-regra', capitulo: 'A nova regra', alvo: '.sim-botao-regra', icone: 'ajuda', titulo: 'A regra explicada',
    texto: 'Neste botão ficam as três fases, quem fica de fora e a fonte.' },
  { id: 'fim', capitulo: 'Fim', icone: 'check', titulo: 'Pronto!',
    texto: 'É uma simulação: na dúvida, fale com o escritório. O tutorial volta no botão Como usar.' },
];
