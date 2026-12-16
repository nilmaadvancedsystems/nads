// O tutorial do Lançatudo (18/11/2026: "quero que essa tela tenha um tutorial quando abre pela primeira vez, e quero que
// tenha um botão para iniciar o tutorial de novo"). Cada passo acende uma parte da tela (o alvo, por seletor) e explica em
// uma ou duas frases; o primeiro e o último são o cartão no meio (sem alvo). O passo cuja parte não está na tela (o
// "Confirmar" num mês sem sugestão do razão) fica de fora. Abre sozinho na primeira vez neste aparelho; o botão Tutorial do
// alto abre de novo. Aqui só os passos e o "já viu"; a tela (Tutorial.tsx) só desenha.
import type { NomeIcone } from '@nads/ui';

export interface PassoDoTutorial {
  id: string;
  /** o que acender; sem alvo, o cartão no meio da tela */
  alvo?: string;
  titulo: string;
  texto: string;
  icone: NomeIcone;
  /** o que dá para fazer ali, em tópicos curtos */
  topicos?: string[];
}

// refeito para o Infinitus (16/12/2026: "tutorial tudo bugado e incompleto"): a lateral de seções, o Registro e a janela do lançamento
export const PASSOS_DO_TUTORIAL: readonly PassoDoTutorial[] = [
  { id: 'oi', icone: 'infinito', titulo: 'Bem-vindo ao Infinitus',
    texto: 'O extrato do banco vira lançamentos contábeis prontos, com as contas pelas regras da empresa. Em poucos passos você vê como.' },
  { id: 'topo', alvo: '[data-tut="lt-topo"]', icone: 'predio', titulo: 'Mês e banco',
    texto: 'A empresa fica no alto, ao lado do N (clique nela para trocar). Aqui você escolhe a competência e a conta bancária.' },
  { id: 'lateral', alvo: '[data-tut="lt-lateral"]', icone: 'list', titulo: 'As seções',
    texto: 'Tudo da empresa no mês, de um lado só.',
    topicos: ['Registro contábil: os lançamentos do mês', 'Extrato, comprovantes, notas fiscais e cartões: o que entra', 'Plano de contas, regras e contas bancárias: os cadastros'] },
  { id: 'extrato', alvo: '[data-tut="lt-sec-extrato"]', icone: 'upload', titulo: 'Importar o extrato',
    texto: 'No Extrato bancário, o botão Importar extrato traz o arquivo do computador, do Drive ou do e-mail, e confere com o razão.' },
  { id: 'comprovantes', alvo: '[data-tut="lt-sec-comprovantes"]', icone: 'clipe', titulo: 'Comprovantes',
    texto: 'Do computador ou do Drive (você escolhe o mês e os arquivos). Cada um acha a linha do extrato e diz quem é o cliente ou o fornecedor.' },
  { id: 'progresso', alvo: '[data-tut="lt-progresso"]', icone: 'checkCircle', titulo: 'Quanto falta',
    texto: 'Quantos lançamentos já têm a conta certa. Quando não faltar nenhum, dá para exportar.' },
  { id: 'filtros', alvo: '[data-tut="lt-filtros"]', icone: 'filtro', titulo: 'Os filtros',
    texto: 'Comece pelos Não conciliados: são os que precisam de você.',
    topicos: ['Conciliados: a conta veio de uma regra, foi aprendida ou escolhida', 'Fora: já está no razão do mês ou foi tirado da exportação'] },
  { id: 'linha', alvo: '.lt-registro tbody.lt-par:not(.lt-no-razao):not(.lt-ignorada)', icone: 'list', titulo: 'Cada lançamento',
    texto: 'Clique na linha para abrir a janela do lançamento.',
    topicos: ['Escolha a conta pela lupa (F2); o banco já vem', 'Ao gravar, vira regra para os próximos meses', 'Associe a nota fiscal: as sugeridas vêm pelo valor, e Ver todas abre a lista inteira'] },
  { id: 'confirmar', alvo: '.lt-registro .lt-selo-confirmar', icone: 'check', titulo: 'Sugerido pelo razão',
    texto: 'O nads achou no razão um lançamento do mesmo dia e valor. Se a conta estiver certa, clique em Confirmar: ele aprende para os próximos meses.' },
  { id: 'regras', alvo: '[data-tut="lt-sec-regras"]', icone: 'settings', titulo: 'As regras',
    texto: 'Ex.: o que tiver TARIFA no histórico vai sempre para a conta de tarifas. A regra pega os próximos meses sozinha.' },
  { id: 'exportar', alvo: '[data-tut="lt-exportar"]', icone: 'download', titulo: 'Exportar',
    texto: 'Com tudo conciliado, mande os lançamentos: em Ações, a planilha e a conferência.' },
  { id: 'pronto', icone: 'checkCircle', titulo: 'Tudo pronto!',
    texto: 'Para ver de novo, use o botão Tutorial no alto da tela.' },
];

/** Os passos que dá para mostrar: os sem parte e os cuja parte está na tela. */
export function passosNaTela(existe: (alvo: string) => boolean, passos: readonly PassoDoTutorial[] = PASSOS_DO_TUTORIAL): PassoDoTutorial[] {
  return passos.filter(p => !p.alvo || existe(p.alvo));
}

// a chave nova: o tutorial do Infinitus abre de novo uma vez para quem já tinha visto o do Lançatudo
const CHAVE = 'nads-infinitus|tutorial';

/** já viu (ou pulou) o tutorial neste aparelho; sem armazenamento (janela anônima), conta como visto para não abrir sempre */
export function jaViuOTutorial(): boolean {
  try { return localStorage.getItem(CHAVE) === '1'; } catch { return true; }
}

export function marcarTutorialVisto(): void {
  try { localStorage.setItem(CHAVE, '1'); } catch { /* sem armazenamento */ }
}
