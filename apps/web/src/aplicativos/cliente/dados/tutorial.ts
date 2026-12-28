// O tutorial guiado da Área do Cliente (13/11/2026: "quero um tutorial tanto no modo pc e no modo celular bem guiado,
// explicando tudo passo a passo"). Cada passo abre a tela dele, acende uma parte (o alvo, por seletor) e explica em duas
// frases; o primeiro e o último são o cartão do meio (sem alvo). No PC o menu é a lateral e a busca é o campo do topo;
// no celular, a barra de baixo, o "Mais" e a lupa. Aqui só a regra: os passos de cada jeito, sem os das telas que a
// área não tem (sem a Central, sem o Registro). A tela (partes/Tutorial.tsx) só desenha.
import type { NomeIcone } from '@nads/ui';

export type ModoDoTutorial = 'pc' | 'celular';

export interface PassoDoTutorial {
  id: string;
  /** a aba que precisa estar aberta; sem ela, fica onde está */
  aba?: string;
  /** o que acender; "a || b" = a primeira que existir (ver acharParte); sem alvo, o cartão no meio da tela */
  alvo?: string;
  titulo: string;
  texto: string;
  /** o texto no celular, quando muda */
  textoCelular?: string;
  icone: NomeIcone;
  /** o capítulo (a barra de progresso é dividida por eles): Menu, Visão geral, Guias, Documentos, Solicitações, Registro, Atalhos */
  capitulo: string;
  /**
   * o que dá para fazer ali, em tópicos curtos no balão (15/11/2026: sem os números em cima da tela, como nos tours do
   * Slack e do Asana: um passo acende uma parte só). O alvo de cada um fica para o teste de que a parte existe.
   */
  marcas?: { alvo: string; texto: string; /** só no PC ou só no celular */ so?: ModoDoTutorial }[];
  /** o texto quando nenhuma das marcas está na tela (sem guia a pagar, não há botão de baixar) */
  semNada?: string;
  /** está no tour de boas-vindas (o curto, que abre sozinho na primeira vez); os outros ficam no "?" de cada tela */
  boasVindas?: true;
  /** o que tocar antes de acender (15/11/2026): a aba de dentro da tela (a Folha, as Férias do Registro) */
  clicar?: string;
}

type Base = PassoDoTutorial & { so?: ModoDoTutorial };

// (15/11/2026: "melhora o tutorial") o balão mais curto: uma frase e os tópicos; os passos novos (as férias, o custo da
// folha, o Faturamento, os Dados cadastrais e o Fale com o escritório); o "clicar" abre a aba de dentro da tela (a Folha,
// as Férias) antes de acender a parte.
// (15/11/2026: "procura exemplos de tutorias em sites famosos, e use como base") o tour de boas-vindas ficou com 4
// passos (os tours de 3 a 4 passos são os mais concluídos, pelos números da Chameleon), só o essencial: o menu, o que
// precisa de você, pagar uma guia e pedir algo ao escritório. O resto de cada tela fica no "?" ao lado do título, que a
// pessoa abre quando quer (a ajuda puxada, não empurrada, como recomenda a Nielsen Norman Group). A busca e o sino
// entram no "?" da Visão geral; a troca de empresa, no dos Dados cadastrais.
// (16/11/2026: "muita informação") as telas ficaram mais enxutas: a guia com um botão e o "⋯"; os textos e as marcas
// acompanham.
// (28/12/2026: "atualiza e melhora os tutoriais") o tour ganhou a Central (5 passos); os textos falam do Pix, do .zip, das várias
// pastas, do botão direito e da conversa do pedido; "Pagar uma guia" acende uma guia só (antes, a lista inteira, com o balão por
// cima); o cartão do fim, e o do começo para quem já viu, abre o tutorial de qualquer tela (a inicial não tem o "?").
const PASSOS: Base[] = [
  { id: 'oi', capitulo: 'Começo', titulo: 'Bem-vindo à sua Área do Cliente', icone: 'home',
    texto: 'Um passeio rápido pelo que você mais vai usar: pagar uma guia, achar um documento e pedir algo ao escritório.' },
  { id: 'menu', boasVindas: true, capitulo: 'Menu', so: 'pc', aba: 'inicio', alvo: '.cli-lateral .cli-menu', titulo: 'O menu', icone: 'menu',
    texto: 'Cada parte da sua empresa tem uma tela. O número avisa o que é novo ou venceu.' },
  { id: 'abas', boasVindas: true, capitulo: 'Menu', so: 'celular', aba: 'inicio', alvo: '.cli-abas-baixo', titulo: 'As abas', icone: 'menu',
    texto: 'Embaixo ficam as telas que você mais usa; o resto fica no Mais. O número avisa o que é novo ou venceu.' },
  // (17/11/2026: a tela inicial virou "Guias e documentos", sem o "Precisa de você" e sem as próximas guias)
  { id: 'precisa', boasVindas: true, capitulo: 'Guias e documentos', aba: 'inicio', alvo: '.cli-ini-guias', titulo: 'As guias a pagar', icone: 'recibo',
    texto: 'O total e cada guia; a que venceu vem primeiro.',
    marcas: [{ alvo: '.cli-ini-guia-abre', texto: 'Toque na guia para ver sem baixar' }, { alvo: '.cli-ini-pedir-nova', texto: 'Venceu? Peça uma guia nova' }, { alvo: '.cli-ini-ja-paguei', texto: 'Já pagou? Ela sai da lista' }] },
  { id: 'proximos', capitulo: 'Guias e documentos', aba: 'inicio', alvo: '.cli-ini-docs', titulo: 'Os documentos', icone: 'pastaAberta',
    texto: 'O que o escritório enviou por último. Todos ficam no Ver todos.' },
  { id: 'enviar', capitulo: 'Guias e documentos', aba: 'inicio', alvo: '.cli-ini-enviar', titulo: 'Envie documentos', icone: 'upload',
    texto: 'Extrato, nota ou comprovante: o arquivo vai direto para o escritório.' },
  { id: 'direito', capitulo: 'Atalhos', so: 'pc', aba: 'inicio', alvo: '.cli-ini-guia || .cli-ini-doc || .cli-ini-docs', titulo: 'O botão direito', icone: 'mao',
    texto: 'Clique com o botão direito numa guia, num documento ou num funcionário: aparece o que dá para fazer com ele.' },
  { id: 'guias-numeros', capitulo: 'Guias', aba: 'guias', alvo: '.cli-numeros-guias', titulo: 'As guias do mês', icone: 'recibo',
    texto: 'O total a pagar no mês e o que venceu (ou o próximo vencimento). Troque o mês no botão do alto.' },
  { id: 'agenda', capitulo: 'Guias', aba: 'guias', alvo: '.cli-agenda-mes', titulo: 'A agenda', icone: 'calendar',
    texto: 'Os dias com guia a pagar, vencida ou paga.',
    marcas: [{ alvo: '.cli-agenda-mes .cli-cal-hoje, .cli-agenda-mes .cli-calendario button', texto: 'Toque num dia para ver o que vence nele' }, { alvo: '.cli-agenda-mes .cli-legenda-cal', texto: 'O que cada bolinha quer dizer' }] },
  { id: 'a-pagar', boasVindas: true, capitulo: 'Guias', aba: 'guias', alvo: '[data-tutorial="a-pagar"] .cli-linha-guia:not(.s-vencida):not(.s-paga) || [data-tutorial="a-pagar"]', titulo: 'Pagar uma guia', icone: 'download',
    texto: 'Cada guia mostra o valor e o dia em que vence.', semNada: 'Quando o escritório enviar uma guia, ela aparece aqui, pronta para pagar.',
    marcas: [{ alvo: '[data-tutorial="a-pagar"] .cli-linha-guia:not(.s-vencida):not(.s-paga)[data-pix]', texto: 'No ⋯, Copiar Pix: cole no aplicativo do seu banco' }, { alvo: '[data-tutorial="a-pagar"] .cli-linha-guia:not(.s-vencida):not(.s-paga) .cli-gu-principal[data-baixa]:not([disabled])', texto: 'Baixar guarda o PDF' }, { alvo: '[data-tutorial="a-pagar"] .cli-linha-guia:not(.s-vencida):not(.s-paga) .cli-gu-mais', texto: 'Já pagou? No ⋯, tire da lista ou envie o comprovante' }] },
  { id: 'vencida', capitulo: 'Guias', aba: 'guias', alvo: '[data-tutorial="a-pagar"] .cli-linha-guia.s-vencida', titulo: 'A guia venceu?', icone: 'repeat',
    texto: 'Toque em Pedir nova: a vencida não passa no banco. O escritório envia outra com o valor atualizado.' },
  { id: 'pastas', capitulo: 'Documentos', aba: 'documentos', alvo: '.cli-pastas-cartoes', titulo: 'Seus documentos por pasta', icone: 'pastaAberta',
    texto: 'Toque numa pasta para ver só o que tem nela. Dá para escolher mais de uma.' },
  { id: 'lista', boasVindas: true, capitulo: 'Documentos', aba: 'documentos', alvo: '.cli-doc-mes || .cli-biblioteca-lista', titulo: 'Ver e baixar documentos', icone: 'olho',
    texto: 'Tudo o que o escritório enviou, do mais novo para o mais antigo.',
    marcas: [{ alvo: '.cli-biblioteca-abrir', texto: 'Toque no nome para ver, até o que tem dentro de um .zip' }, { alvo: '.cli-biblioteca-marca', so: 'pc', texto: 'Arraste o mouse para marcar vários e baixar juntos' }, { alvo: '.cli-biblioteca-marca', so: 'celular', texto: 'Marque vários para baixar juntos' }, { alvo: '.cli-biblioteca-lista .cli-baixar-tudo', texto: 'Ou baixe o mês inteiro' }] },
  { id: 'doc-enviar', capitulo: 'Documentos', aba: 'documentos', alvo: '.cli-titulo .cli-acoes .btn-primary', titulo: 'Envie um documento', icone: 'upload',
    texto: 'Extrato, nota ou comprovante: vai direto para o escritório e fica guardado aqui.' },
  { id: 'sol-filtros', capitulo: 'Solicitações', aba: 'chamados', alvo: '.cli-sc-lista', titulo: 'Seus pedidos ao escritório', icone: 'mensagem',
    texto: 'Cada pedido com a situação dele.',
    marcas: [{ alvo: '.cli-sc-filtros', texto: 'As abas separam os abertos, os respondidos e os concluídos' }, { alvo: '.cli-sc-itens', texto: 'Toque num pedido para ver a conversa, responder e abrir o que você enviou' }] },
  { id: 'sol-nova', boasVindas: true, capitulo: 'Solicitações', aba: 'chamados', alvo: '[data-tutorial="nova-solicitacao"]', titulo: 'Peça o que precisar', icone: 'plus',
    texto: 'Admissão, férias, um documento ou uma dúvida: escolha o assunto e escreva. A resposta chega aqui e no sino.' },
  { id: 'equipe', capitulo: 'RH', aba: 'dp', clicar: '.cli-fat-abas [data-aba="equipe"]', alvo: '.cli-reg-equipe', titulo: 'Sua equipe', icone: 'equipe',
    texto: 'Quem trabalha na empresa, um por linha.',
    marcas: [{ alvo: '.cli-reg-equipe .cli-eq-cartao', texto: 'Toque na pessoa para ver a ficha, pedir férias ou desligar' }, { alvo: '.cli-reg-equipe .cli-reg-busca', texto: 'Busque pelo nome, CPF ou matrícula' }] },
  { id: 'admissao', capitulo: 'RH', aba: 'dp', clicar: '.cli-fat-abas [data-aba="equipe"]', alvo: '.cli-rh-barra .btn-primary', titulo: 'Vai contratar alguém?', icone: 'plus',
    texto: 'Preencha os dados e o escritório faz o registro. Peça antes do primeiro dia de trabalho.' },
  { id: 'ferias', capitulo: 'RH', aba: 'dp', clicar: '.cli-fat-abas [data-aba="ferias"]', alvo: '.cli-fe', titulo: 'As férias da equipe', icone: 'calendar',
    texto: 'Quem precisa tirar férias, a vencida primeiro.',
    marcas: [{ alvo: '.cli-fe-linha .cli-eq-ferias', texto: 'Em dia, vence logo ou vencida' }, { alvo: '.cli-fe-linha .btn', texto: 'Marque os dias no calendário e envie ao escritório' }] },
  { id: 'custo', capitulo: 'RH', aba: 'dp', clicar: '.cli-fat-abas [data-aba="folha"]', alvo: '.cli-cf', titulo: 'Quanto custa a folha', icone: 'barChart',
    texto: 'Os salários, o FGTS e o líquido pago. Toque num mês da lista: o custo e os documentos mudam juntos.' },
  { id: 'folha', capitulo: 'RH', aba: 'dp', clicar: '.cli-fat-abas [data-aba="folha"]', alvo: '.cli-reg-folha', titulo: 'Os documentos da folha', icone: 'arquivo',
    texto: 'A folha, os recibos, as férias e as guias do mês. Baixe um ou todos de uma vez.' },
  { id: 'datas', capitulo: 'RH', aba: 'dp', clicar: '.cli-fat-abas [data-aba="calendario"]', alvo: '.cli-cd', titulo: 'As datas do mês', icone: 'clock',
    texto: 'O dia do salário, do FGTS e do INSS, o que vem primeiro no alto.' },
  { id: 'fat-mes', capitulo: 'Administrativo', aba: 'faturamento', clicar: '.cli-fat-abas [data-aba="mes"]', alvo: '.cli-fat-numeros', titulo: 'O que você vendeu', icone: 'barChart',
    texto: 'O faturamento do mês pelas notas emitidas, comparado com o mês anterior.' },
  { id: 'fat-dias', capitulo: 'Administrativo', aba: 'faturamento', clicar: '.cli-fat-abas [data-aba="mes"]', alvo: '.cli-fat-dias', titulo: 'A venda de cada dia', icone: 'calendar',
    texto: 'Clique num dia para ver as notas dele e abrir a DANFE.', textoCelular: 'Toque num dia para ver as notas dele e abrir a DANFE.' },
  { id: 'fat-abas', capitulo: 'Administrativo', aba: 'faturamento', alvo: '.cli-fat-abas', titulo: 'O resto fica nas abas', icone: 'menu',
    texto: 'Cada aba mostra uma parte por vez, para não misturar os números.' },
  { id: 'fat-topo', capitulo: 'Administrativo', aba: 'faturamento', alvo: '.cli-titulo-fat .cli-acoes', titulo: 'Outro mês ou a planilha', icone: 'download',
    texto: 'Troque o mês do painel ou baixe tudo numa planilha do Excel.' },
  { id: 'cadastro', capitulo: 'Administrativo', aba: 'empresa', alvo: '.cli-fl', titulo: 'Os dados da empresa', icone: 'predio',
    texto: 'CNPJ, inscrições, endereço e sócios, prontos para copiar.',
    marcas: [{ alvo: '.cli-fl-lista', so: 'pc', texto: 'Clique num dado para copiar' }, { alvo: '.cli-fl-lista', so: 'celular', texto: 'Toque num dado para copiar' }, { alvo: '.cli-fl .cli-fi-pe .cli-link-mini', texto: 'Algum dado mudou? Avise aqui' }] },
  { id: 'contato', capitulo: 'Administrativo', aba: 'contato', alvo: '.cli-fo-escrever', titulo: 'Fale com o escritório', icone: 'atendimento',
    texto: 'Escolha o assunto e escreva.',
    marcas: [{ alvo: '.cli-fo-pe .btn:not(.cli-sc-whats)', texto: 'Por aqui, a resposta chega em Solicitações' }, { alvo: '.cli-fo-escrever .cli-sc-whats', texto: 'Ou continue a conversa no WhatsApp' }] },
  { id: 'horario', capitulo: 'Administrativo', aba: 'contato', alvo: '.cli-fo-dados', titulo: 'Horário e endereço', icone: 'clock',
    texto: 'Se estamos abertos agora, o WhatsApp, o e-mail e o endereço, prontos para copiar.' },
  { id: 'busca', capitulo: 'Atalhos', aba: 'inicio', alvo: '[data-tutorial="busca"]', titulo: 'Ache qualquer coisa', icone: 'search',
    texto: 'Uma guia, um documento, um pedido ou um funcionário, de qualquer tela. O atalho é Ctrl+K.', textoCelular: 'Uma guia, um documento, um pedido ou um funcionário, de qualquer tela.' },
  { id: 'sino', capitulo: 'Atalhos', aba: 'inicio', alvo: '.cli-sino', titulo: 'O sino', icone: 'sino',
    texto: 'Avisa quando uma guia vence, chega documento novo ou o escritório responde.' },
  { id: 'empresa', capitulo: 'Administrativo', aba: 'empresa', alvo: '.cli-empresa-troca', titulo: 'Mais de uma empresa?', icone: 'predio',
    texto: 'Abriu o link de outra empresa neste aparelho? Troque entre elas por aqui.' },
  { id: 'pronto', capitulo: 'Fim', titulo: 'Tudo pronto!', icone: 'checkCircle',
    texto: 'Quer ver alguma tela com calma? Escolha uma. Depois, é só tocar no ? ao lado do título dela.' },
];

/** Os passos do jeito (PC ou celular), sem os das telas que a área não tem. */
function doJeito(modo: ModoDoTutorial, abas: readonly string[]): PassoDoTutorial[] {
  return PASSOS.filter(p => (!p.so || p.so === modo) && (!p.aba || abas.includes(p.aba)))
    .map(({ so: _so, textoCelular, ...p }) => ({
      ...p, texto: modo === 'celular' ? textoCelular ?? p.texto : p.texto,
      ...(p.marcas ? { marcas: p.marcas.filter(m => !m.so || m.so === modo) } : {}),
    }));
}

/** O tour de boas-vindas: o cartão do começo, os passos essenciais e o cartão do fim. */
export function passosDoTutorial(modo: ModoDoTutorial, abas: readonly string[]): PassoDoTutorial[] {
  return doJeito(modo, abas).filter(p => !p.alvo || p.boasVindas);
}

/**
 * Só os passos de uma tela (15/11/2026: o "?" ao lado do título de cada tela), sem o cartão do começo e do fim, sem os do
 * menu e sem os atalhos do topo.
 */
export function passosDaTela(modo: ModoDoTutorial, abas: readonly string[], aba: string): PassoDoTutorial[] {
  return doJeito(modo, abas).filter(p => p.aba === aba && !!p.alvo && p.capitulo !== 'Menu');
}

/**
 * Tira os passos cuja parte não está na tela aberta (28/12/2026: "ta travado o tutorial": a agenda some no mês sem guias e o
 * passo dela ficava procurando). O passo de uma aba de dentro vale se a aba existe. Se não sobrar nenhum, ficam todos.
 */
export function passosQueExistem(passos: readonly PassoDoTutorial[], existe: (seletor: string) => boolean): PassoDoTutorial[] {
  const ficam = passos.filter(p => existe((p.clicar ?? p.alvo)!));
  return ficam.length ? ficam : [...passos];
}

/** Tira os passos do que o escritório ainda não mandou (28/12/2026): sem a folha, o custo dela; sem o faturamento, a tela toda. */
export function passosComDados(passos: readonly PassoDoTutorial[], tem: { folha: boolean; faturamento: boolean }): PassoDoTutorial[] {
  return passos.filter(p => (tem.folha || p.id !== 'custo') && (tem.faturamento || p.aba !== 'faturamento'));
}

/** A parte do passo na tela: das opções separadas por "||", a primeira que existir e estiver à vista (não a escondida no celular). */
export function acharParte(alvo: string): HTMLElement | null {
  for (const s of alvo.split('||')) {
    const el = [...document.querySelectorAll<HTMLElement>(s.trim())].find(e => e.checkVisibility?.() ?? true);
    if (el) return el;
  }
  return null;
}

/** As telas que têm tutorial, na ordem do menu. */
export function telasComTutorial<T extends { id: string }>(modo: ModoDoTutorial, abas: readonly T[]): T[] {
  const ids = abas.map(a => a.id);
  return abas.filter(a => passosDaTela(modo, ids, a.id).length > 0);
}

/** Todos os passos com parte (para o teste de que cada parte existe na tela). */
export function todosOsPassos(modo: ModoDoTutorial, abas: readonly string[]): PassoDoTutorial[] {
  return doJeito(modo, abas).filter(p => !!p.alvo);
}

/** O ícone de cada capítulo (o roteiro do começo e o resumo do fim). */
export const ICONE_DO_CAPITULO: Record<string, NomeIcone> = {
  Menu: 'menu', 'Guias e documentos': 'home', Guias: 'recibo', Documentos: 'pastaAberta', Solicitações: 'mensagem', RH: 'equipe', Administrativo: 'predio', Atalhos: 'search',
};

/** Os capítulos do tutorial, na ordem, sem o começo e o fim. */
export function capitulosDoTutorial(passos: readonly PassoDoTutorial[]): string[] {
  return [...new Set(passos.map(p => p.capitulo))].filter(c => c !== 'Começo' && c !== 'Fim');
}
