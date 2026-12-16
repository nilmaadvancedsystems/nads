// O Início da Tarefas e o painel de Minhas empresas (27/10/2026: "a parte de inicio, vai ser informações do escritorio
// como avisos, ultima empresa que foi mexida e progresso dela"; "a parte de minhas empresas vai virar um dashboard de
// progresso das empresas"): o mural de avisos do escritório (o admin e o diretor escrevem, todos leem) e o resumo do
// progresso das empresas na competência.
import type { Anexo } from './delegadas';
import type { SituacaoGeral } from './execucao';

/** Um aviso do mural do escritório. */
export interface AvisoDoEscritorio {
  id: string;
  texto: string;
  /** quem escreveu (o nome na equipe) */
  por: string;
  /** quando (ISO) */
  em: string;
  /** fica em cima dos outros */
  fixado?: boolean;
  // o comunicado das Notificações do Início novo (13/11/2026: "Reuniões, avisos vai ficar fixado nessa pagina, links de
  // estudos da legislação, etc, comunicação de equipe em geral (sem chats)"); o aviso antigo não tem nada disso
  /** o tipo (sem tipo, é um aviso) */
  tipo?: TipoDeComunicado;
  /** o título curto (sem título, a lista mostra o começo do texto) */
  titulo?: string;
  /** o link (o estudo da legislação, a sala da reunião): só http(s) */
  link?: string;
  /** o dia e a hora da reunião, 'aaaa-mm-ddThh:mm' */
  quando?: string;
  // (Vitor, 13/11/2026: "Avisos que o diretor/dono marca como 'Pedir confirmação' o usuario deve marcar 'Recebido'"; "O aviso tb
  // pode ser lançado no mural para determinados colaboradores apenas (setor, usuarios)")
  /** o login de quem escreveu (o aviso antigo só tem o nome) */
  porUid?: string;
  /** até que dia o aviso fica nas notificações e no Painel, 'aaaa-mm-dd' (sem isto, fica sempre; Vitor, 10/12/2026: "escolher o tempo de quanto tempo vai ficar a notificacao, ate x data") */
  ate?: string;
  /** o aviso pronto que deu origem (a corujinha animada do popup; 10/12/2026) */
  modelo?: ModeloDeAviso;
  /** cada destinatário marca "Recebido" */
  pedeConfirmacao?: boolean;
  recebidos?: { uid: string; nome: string; em: string }[];
  /** para quem é (sem isto, todos) */
  para?: DestinoDoAviso;
  /** o jeito do aviso (sem isto, o aviso normal) e, na norma da empresa, o PDF */
  jeito?: JeitoDoAviso;
  anexo?: Anexo;
}

/**
 * O jeito do aviso (Vitor, 13/11/2026: "Clicou em aviso / Tipo: Norma da empresa (vo mandar o pdf) / Aviso de datas (Feriados,
 * recessos) / Aviso normal / Avisos nao tem link"): a norma leva o PDF; nenhum aviso tem link.
 */
export type JeitoDoAviso = 'normal' | 'datas' | 'norma';
export const JEITOS_DO_AVISO: readonly { valor: JeitoDoAviso; rotulo: string }[] = [
  { valor: 'normal', rotulo: 'Aviso normal' },
  { valor: 'datas', rotulo: 'Aviso de datas (feriados, recessos)' },
  { valor: 'norma', rotulo: 'Norma da empresa' },
];
export const ehJeitoDoAviso = (v: unknown): v is JeitoDoAviso => JEITOS_DO_AVISO.some(x => x.valor === v);

/** O nome do tipo na tela: o do jeito, no aviso que tem ("Norma da empresa"), senão o do tipo. */
export function rotuloDoTipoDoAviso(a: Pick<AvisoDoEscritorio, 'tipo' | 'jeito'>): string {
  if ((a.tipo || 'aviso') === 'aviso' && a.jeito && a.jeito !== 'normal') return JEITOS_DO_AVISO.find(x => x.valor === a.jeito)?.rotulo || 'Aviso';
  return rotuloDoComunicado(a.tipo);
}

/** Para quem é o aviso: todos, os setores escolhidos ou as pessoas escolhidas. */
export type DestinoDoAviso = { tipo: 'todos' } | { tipo: 'setor'; setores: string[] } | { tipo: 'pessoas'; pessoas: { uid: string; nome: string }[] };

/** A pessoa vê o aviso? (todos; o setor dela; ela escolhida; ou foi ela que escreveu) */
export function avisoParaMim(a: Pick<AvisoDoEscritorio, 'para' | 'porUid'>, eu: { uid: string; departamento?: string | null }): boolean {
  const p = a.para;
  if (!p || p.tipo === 'todos' || (a.porUid && a.porUid === eu.uid)) return true;
  if (p.tipo === 'setor') return !!eu.departamento && p.setores.includes(eu.departamento);
  return p.pessoas.some(x => x.uid === eu.uid);
}

/** A pessoa já marcou o Recebido? */
export const recebeu = (a: Pick<AvisoDoEscritorio, 'recebidos'>, uid: string) => (a.recebidos || []).some(x => x.uid === uid);

/** O aviso com o Recebido da pessoa (uma vez só). */
export function comRecebido<T extends AvisoDoEscritorio>(a: T, quem: { uid: string; nome: string }, em: string): T {
  if (recebeu(a, quem.uid)) return a;
  return { ...a, recebidos: [...(a.recebidos || []), { uid: quem.uid, nome: quem.nome, em }] };
}

/** Quem devia marcar o Recebido e ainda não marcou (da equipe, os destinatários sem quem escreveu). */
export function faltaReceber(a: AvisoDoEscritorio, equipe: readonly { uid: string; nome: string; departamento?: string | null }[]): { uid: string; nome: string }[] {
  if (!a.pedeConfirmacao) return [];
  return equipe.filter(p => p.uid !== a.porUid && avisoParaMim({ para: a.para }, p) && !recebeu(a, p.uid)).map(p => ({ uid: p.uid, nome: p.nome }));
}

/** O nome do destino na tela ("Todos", "Fiscal e DP", "Clara e Felipe"). */
export function rotuloDoDestino(p: DestinoDoAviso | undefined, setores: readonly { id: string; rotulo: string }[] = []): string {
  const junta = (l: string[]) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l[0] || '');
  if (!p || p.tipo === 'todos') return 'Todos';
  if (p.tipo === 'setor') return junta(p.setores.map(s => setores.find(x => x.id === s)?.rotulo || s));
  return junta(p.pessoas.map(x => x.nome));
}

/** Os tipos de comunicado da equipe, na ordem do menu. */
export type TipoDeComunicado = 'aviso' | 'reuniao' | 'estudo' | 'geral';
export const TIPOS_DE_COMUNICADO: readonly { valor: TipoDeComunicado; rotulo: string }[] = [
  { valor: 'aviso', rotulo: 'Aviso' },
  { valor: 'reuniao', rotulo: 'Reunião' },
  { valor: 'estudo', rotulo: 'Estudo da legislação' },
  { valor: 'geral', rotulo: 'Comunicado' },
];
export const ehTipoDeComunicado = (v: unknown): v is TipoDeComunicado => TIPOS_DE_COMUNICADO.some(x => x.valor === v);
export const rotuloDoComunicado = (t: TipoDeComunicado | undefined): string => TIPOS_DE_COMUNICADO.find(x => x.valor === (t || 'aviso'))?.rotulo || 'Aviso';

/** O maior título e o maior link (em caracteres). */
export const MAIOR_TITULO_DO_COMUNICADO = 120;
export const MAIOR_LINK = 500;

/** O link é um endereço da internet (http ou https)? */
export function linkValido(link: string): boolean {
  if (!link) return false;
  try { const u = new URL(link); return (u.protocol === 'https:' || u.protocol === 'http:') && link.length <= MAIOR_LINK; } catch { return false; }
}

/** O que vai além do texto num comunicado novo. */
/**
 * Os avisos prontos, cada um com a sua animação da corujinha no popup (Vitor, 10/12/2026: "Quero avisos pre prontos com animacoes na
 * popup… faz uma animacao para cada um deles"). Escolher um preenche o título e o texto; dá para mudar antes de publicar.
 */
export const MODELOS_DE_AVISO = [
  { valor: 'celular', rotulo: 'Uso de celular', titulo: 'Uso do celular no expediente',
    texto: 'Durante o expediente, o celular fica no silencioso e longe da mesa. Ligações e mensagens urgentes, atenda rapidinho e volte ao trabalho. Obrigado pela colaboração!' },
  { valor: 'redes', rotulo: 'Redes sociais', titulo: 'Redes sociais durante o expediente',
    texto: 'Instagram, TikTok, WhatsApp pessoal e afins ficam para o intervalo e para depois do expediente. No horário de trabalho, o foco é nas tarefas.' },
  { valor: 'cafe', rotulo: 'Tempo do café', titulo: 'O tempo do café',
    texto: 'O café é de até 10 minutos, um de manhã e um à tarde. Aproveite, descanse e volte no horário para não sobrecarregar a equipe.' },
  // (Vitor, 10/12/2026: "Outro aviso: cafe no maximo 2 pessoas")
  { valor: 'cafe2', rotulo: 'Café: até 2 pessoas', titulo: 'No café, no máximo 2 pessoas',
    texto: 'Para o escritório não ficar vazio, vão ao café no máximo 2 pessoas por vez. Os outros esperam a dupla voltar.' },
  // o comunicado do horário novo (Vitor, 10/12/2026: "faz uma animacao com esse comunicado")
  { valor: 'horario', rotulo: 'Horário de expediente', titulo: 'Novo horário de expediente',
    texto: 'A partir de 16/12/2026, o horário de expediente será:\n\nDe segunda a quinta-feira: das 07:30 às 11:00 e das 13:00 às 18:00.\nNas sextas-feiras: das 07:30 às 11:00 e das 13:00 às 17:30.' },
  { valor: 'atraso', rotulo: 'Atrasos', titulo: 'Sobre os atrasos',
    texto: 'Chegar no horário é respeito com a equipe. Se for atrasar, avise antes pelo grupo. Atrasos frequentes serão conversados com a direção.' },
  // (Vitor, 11/12/2026: "faz uma animacao de banheiro interditado da corujinha, um aviso, banheiro feminino")
  { valor: 'banheiro', rotulo: 'Banheiro feminino interditado', titulo: 'Banheiro feminino interditado',
    texto: 'O bebedouro está em limpeza e a água foi desligada.\n\nEnquanto isso, use o banheiro masculino. Na segunda-feira (14/12), estará tudo certo!' },
] as const;
/**
 * As atualizações do nads, apresentadas pela corujinha num passo a passo (Vitor, 10/12/2026: "coloca um botao, de atualizacoes, para
 * esses avisos de atualizacao, para quem e desenvolvedor"). Publicada, vira um aviso que pede o Recebido.
 */
export const ATUALIZACOES_DO_NADS = [
  // já publicada (Vitor, 14/12/2026: "ja foi publicado, todo mundo ja viu, deixa como publicado"): a apresentação foi para a
  // equipe sem ficar gravada no mural, então o botão não tinha como saber
  { valor: 'chama', rotulo: 'Chama', titulo: 'Precisa de alguém? Chama!', jaPublicada: true,
    texto: 'Para tirar uma dúvida ou só chamar o coleguinha: no suporte, toque na mãozinha. A pessoa recebe o aviso na hora e responde "Já vou" ou pede 1, 5 ou 10 minutos.' },
] as const;
export type AtualizacaoDoNads = (typeof ATUALIZACOES_DO_NADS)[number]['valor'];
export type ModeloDeAviso = (typeof MODELOS_DE_AVISO)[number]['valor'] | AtualizacaoDoNads;
const TODOS_OS_MODELOS: readonly { valor: ModeloDeAviso; titulo: string }[] = [...MODELOS_DE_AVISO, ...ATUALIZACOES_DO_NADS];
export const ehModeloDeAviso = (v: unknown): v is ModeloDeAviso => TODOS_OS_MODELOS.some(m => m.valor === v);
/** O modelo pelo título (o aviso gravado sem o modelo, com a regra antiga no ar). */
export const modeloPeloTitulo = (titulo: unknown): ModeloDeAviso | undefined => TODOS_OS_MODELOS.find(m => m.titulo === titulo)?.valor;

/** "11/12/2026 às 08:00", a data do aviso pronto (que sai sem o nome de quem publicou). */
export function dataEHora(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export interface ExtrasDoComunicado { tipo: TipoDeComunicado; titulo: string; link: string; quando: string; pedeConfirmacao?: boolean; para?: DestinoDoAviso; jeito?: JeitoDoAviso; comPdf?: boolean; ate?: string; modelo?: ModeloDeAviso }

/** O aviso ainda vale no dia ('aaaa-mm-dd'): sem o "fica até", sempre; com ele, até aquele dia inteiro. */
export function avisoValeEm(a: Pick<AvisoDoEscritorio, 'ate'>, hoje: string): boolean {
  return !a.ate || a.ate >= hoje.slice(0, 10);
}

/** O que impede de publicar o comunicado ('' quando pode): o texto, o título, o link e, na reunião, o dia e a hora. */
export function problemaDoComunicado(texto: string, x: ExtrasDoComunicado): string {
  if (x.titulo.trim().length > MAIOR_TITULO_DO_COMUNICADO) return 'O título passou de ' + MAIOR_TITULO_DO_COMUNICADO + ' caracteres.';
  if (x.tipo !== 'aviso' && x.link.trim() && !linkValido(x.link.trim())) return 'O link precisa começar com https://';
  if (x.tipo === 'aviso' && x.jeito === 'norma' && !x.comPdf) return 'Anexe o PDF da norma.';
  if (x.tipo === 'estudo' && !x.link.trim()) return 'Ponha o link do estudo.';
  if (x.tipo === 'reuniao' && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(x.quando)) return 'Escolha o dia e a hora da reunião.';
  if (x.ate && !/^\d{4}-\d{2}-\d{2}$/.test(x.ate)) return 'A data do "fica até" não está certa.';
  if (x.para?.tipo === 'setor' && !x.para.setores.length) return 'Escolha o setor.';
  if (x.para?.tipo === 'pessoas' && !x.para.pessoas.length) return 'Escolha as pessoas.';
  return problemaDoAviso(texto);
}

/** Os campos de um comunicado novo para gravar (só os que têm valor; o aviso simples fica como o antigo). */
export function camposDoComunicado(x: ExtrasDoComunicado): Partial<Pick<AvisoDoEscritorio, 'tipo' | 'titulo' | 'link' | 'quando' | 'pedeConfirmacao' | 'para' | 'jeito' | 'ate' | 'modelo'>> {
  return {
    ...(x.tipo !== 'aviso' ? { tipo: x.tipo } : {}),
    ...(x.titulo.trim() ? { titulo: x.titulo.trim() } : {}),
    // o aviso não tem link; o jeito só no aviso (o normal fica sem, como o antigo)
    ...(x.tipo !== 'aviso' && x.link.trim() ? { link: x.link.trim() } : {}),
    ...(x.tipo === 'aviso' && x.jeito && x.jeito !== 'normal' ? { jeito: x.jeito } : {}),
    ...(x.tipo === 'reuniao' && x.quando ? { quando: x.quando } : {}),
    ...(x.pedeConfirmacao ? { pedeConfirmacao: true } : {}),
    ...(x.para && x.para.tipo !== 'todos' ? { para: x.para } : {}),
    ...(x.ate && /^\d{4}-\d{2}-\d{2}$/.test(x.ate) ? { ate: x.ate } : {}),
    ...(x.tipo === 'aviso' && ehModeloDeAviso(x.modelo) ? { modelo: x.modelo } : {}),
  };
}

/** As reuniões que ainda vão acontecer ('aaaa-mm-ddThh:mm' de agora), a mais próxima primeiro. */
export function proximasReunioes<T extends Pick<AvisoDoEscritorio, 'tipo' | 'quando'>>(lista: readonly T[], agora: string): T[] {
  return lista.filter(a => a.tipo === 'reuniao' && !!a.quando && a.quando >= agora).sort((a, b) => a.quando!.localeCompare(b.quando!));
}

/** O maior aviso (em caracteres). */
export const MAIOR_AVISO = 1000;

/** O texto do aviso pronto para gravar: sem espaços sobrando nas pontas e sem linhas em branco repetidas. */
export function limparAviso(texto: string): string {
  return texto.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** O que impede de publicar o aviso ('' quando pode). */
export function problemaDoAviso(texto: string): string {
  const t = limparAviso(texto);
  if (!t) return 'Escreva o aviso.';
  if (t.length > MAIOR_AVISO) return 'O aviso passou de ' + MAIOR_AVISO + ' caracteres.';
  return '';
}

/** A ordem do mural: os fixados em cima; em cada grupo, o mais novo primeiro. */
export function ordenarAvisos<T extends Pick<AvisoDoEscritorio, 'em' | 'fixado'>>(lista: readonly T[]): T[] {
  return [...lista].sort((a, b) => Number(!!b.fixado) - Number(!!a.fixado) || b.em.localeCompare(a.em));
}

/**
 * O mural junta os avisos mais novos (a leitura com limite) com os fixados (lidos à parte: 30/10/2026, o fixado antigo
 * saía da leitura dos mais novos e sumia do mural). O mesmo aviso nas duas fica uma vez, como está nos mais novos (a
 * leitura que chega primeiro quando alguém fixa ou desafixa).
 */
export function juntarAvisos<T extends Pick<AvisoDoEscritorio, 'id'>>(recentes: readonly T[], fixados: readonly T[]): T[] {
  const ids = new Set(recentes.map(a => a.id));
  return [...recentes, ...fixados.filter(a => !ids.has(a.id))];
}

/** O resumo do progresso das empresas (o painel de Minhas empresas). */
export interface ResumoDoProgresso {
  empresas: number;
  porSituacao: Record<SituacaoGeral, number>;
  /** etapas feitas (ou que não se aplicam) e o total de etapas, somando todas as empresas */
  etapasFeitas: number;
  etapasTotal: number;
  /** de 0 a 100, arredondado para baixo (só dá 100 com tudo feito) */
  porcentagem: number;
}

export function resumoDoProgresso(linhas: readonly { situacao: SituacaoGeral; concluidas: number; total: number }[]): ResumoDoProgresso {
  const porSituacao: Record<SituacaoGeral, number> = { 'nao-iniciada': 0, 'em-andamento': 0, parada: 0, concluida: 0 };
  let etapasFeitas = 0, etapasTotal = 0;
  for (const l of linhas) {
    porSituacao[l.situacao]++;
    etapasFeitas += l.concluidas;
    etapasTotal += l.total;
  }
  return { empresas: linhas.length, porSituacao, etapasFeitas, etapasTotal, porcentagem: porcentagemDe(etapasFeitas, etapasTotal) };
}

/** A porcentagem de feitas (0 a 100, para baixo: 99,9% fica 99). Sem total, 0. */
export function porcentagemDe(feitas: number, total: number): number {
  return total > 0 ? Math.floor((100 * Math.min(feitas, total)) / total) : 0;
}
