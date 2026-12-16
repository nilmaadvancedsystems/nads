// O tutorial do Simulador de jornada (02/12/2026: "monta um tutorial tipo da area do cliente para ser facil de
// entender"): os passos no formato do tutorial da Área do Cliente (cliente/partes/Tutorial.tsx desenha). Cada passo
// acende uma parte da tela pela classe sim-*; o primeiro e o último são o cartão do meio. 04/12/2026: os passos dos
// funcionários, do tipo do dia, do antes e depois e do compartilhar; cada passo abre a etapa dele (aba = a etapa).
import type { PassoDoTutorial } from '../../cliente/dados/tutorial';

const PASSOS_DO_SIMULADOR: readonly PassoDoTutorial[] = [
  { id: 'oi', capitulo: 'Começo', icone: 'clock', titulo: 'Simulador de jornada',
    texto: 'São 4 etapas: o funcionário, a regra, os horários e o resultado. Veja rapidinho o que tem em cada uma.' },
  { id: 'funcionario', aba: 'funcionario', capitulo: 'Os funcionários', alvo: '.sim-funcionario', icone: 'equipe', titulo: 'Um funcionário de cada vez',
    texto: 'Dê um nome (ou o cargo) e, se quiser, o salário: ele serve só para calcular o custo das horas extras.',
    marcas: [{ alvo: '.sim-funcionario', texto: 'No botão Funcionários você cria outro, duplica a escala ou troca entre eles' }] },
  { id: 'regra', aba: 'regra', capitulo: 'A regra', alvo: '.sim-regra', icone: 'scale', titulo: 'Escolha a regra',
    texto: 'O limite da semana vai baixando:',
    marcas: [
      { alvo: '.sim-regra', texto: '44h: vale hoje' },
      { alvo: '.sim-regra', texto: '42h: a partir de 16/12/2026' },
      { alvo: '.sim-regra', texto: '40h: a partir de 16/12/2027' },
    ] },
  { id: 'horarios', aba: 'horarios', capitulo: 'Os horários', alvo: '.sim-horarios', icone: 'calendar', titulo: 'Lance os horários',
    texto: 'Entrada, almoço e saída de cada dia. Dia em branco conta como folga.',
    marcas: [
      { alvo: '.sim-exemplos', texto: 'Ou comece por um dos Exemplos e só ajuste' },
      { alvo: '.sim-horarios', texto: 'No ▾ ao lado do dia, marque folga, férias, feriado ou atestado' },
    ] },
  { id: 'mes', aba: 'horarios', capitulo: 'O mês', alvo: '.sim-modo', icone: 'calendar', titulo: 'Semana ou mês',
    texto: 'Em Mês, o calendário inteiro: cada dia começa com a semana que você lançou e dá para mudar só ele (folga trocada, férias, feriado da cidade).' },
  { id: 'resultado', aba: 'resultado', capitulo: 'O resultado', alvo: '.sim-numeros', icone: 'checkCircle', titulo: 'Veja o resultado',
    texto: 'O total da semana, quanto ainda cabe e os dias de descanso.',
    marcas: [{ alvo: '.sim-horarios', texto: 'O selo de cada dia diz se está tudo certo; se não, embaixo aparece o que ajustar' }] },
  { id: 'comparar', aba: 'resultado', capitulo: 'Antes e depois', alvo: '.sim-comparar', icone: 'barChart', titulo: 'Antes e depois',
    texto: 'A mesma escala na regra de hoje, na de 42h e na de 40h: se cabe, as horas extras, o custo e o que mudar.' },
  { id: 'compartilhar', aba: 'resultado', capitulo: 'Compartilhar', alvo: '.sim-compartilhar', icone: 'link', titulo: 'Compartilhe ou imprima',
    texto: 'Copie o link ou imprima em PDF. O link leva as escalas junto.' },
  { id: 'fim', capitulo: 'Fim', icone: 'check', titulo: 'Pronto!',
    texto: 'É uma simulação: na dúvida, fale com o escritório. O tutorial volta no botão Como usar.' },
];
const PASSOS_DO_MES = PASSOS_DO_SIMULADOR.filter(p => p.id !== 'comparar');

/** Os passos do que está na tela: no mês inteiro não há o antes e depois (07/12/2026: "ta bugado o tutorial do antes e depois"). */
export const passosDoSimulador = (modo: 'semana' | 'mes'): readonly PassoDoTutorial[] => (modo === 'mes' ? PASSOS_DO_MES : PASSOS_DO_SIMULADOR);

/** A Escala da equipe (08/12/2026): as 3 etapas dela. */
export const PASSOS_DA_EQUIPE: readonly PassoDoTutorial[] = [
  { id: 'eq-oi', capitulo: 'Começo', icone: 'equipe', titulo: 'Escala da equipe',
    texto: 'São 3 etapas: os horários, a equipe e a escala do mês, que sai pronta para imprimir.' },
  { id: 'eq-horarios', aba: 'horarios', capitulo: 'Os horários', alvo: '.eq-horarios', icone: 'clock', titulo: 'Cadastre os horários',
    texto: 'Cada horário uma vez só: o de segunda a sexta, o do sábado, o do domingo.' },
  { id: 'eq-equipe', aba: 'equipe', capitulo: 'A equipe', alvo: '.eq-equipe', icone: 'equipe', titulo: 'Cadastre a equipe',
    texto: 'Diga o horário e a folga de cada pessoa, e se ela trabalha aos domingos.',
    marcas: [{ alvo: '.eq-trazer', texto: 'Já tem a planilha preenchida? Abra no botão Trazer' }] },
  { id: 'eq-escala', aba: 'escala', capitulo: 'A escala', alvo: '.eq-escala', icone: 'calendar', titulo: 'A escala do mês',
    texto: 'As folgas já vêm distribuídas. Clique num dia para trocar a folga ou lançar férias.' },
  { id: 'eq-fim', capitulo: 'Fim', icone: 'check', titulo: 'Pronto!',
    texto: 'Imprima a folha ou copie o link. Tudo fica só neste navegador.' },
];
