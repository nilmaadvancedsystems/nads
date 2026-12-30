// O delegador de tarefas (28/10/2026: "preciso montar um delegador de tarefas, esse é o antigo do Toriba"; o "Minhas
// Tarefas" de lá): qualquer pessoa da equipe cria uma tarefa e delega para qualquer outra; quem recebe vê no correio ao
// lado da engrenagem. Cada tarefa tem o título, a descrição, o cliente vinculado (opcional), a prioridade, o prazo, o
// status, quem criou e quem é o responsável, os pareceres (os comentários), o histórico das mudanças e os anexos.
// Aqui só as regras (TypeScript puro): validar, ordenar, filtrar por aba, buscar, montar o histórico de cada mudança e ler
// o documento do banco. A gravação é do repositório da Tarefas (dados/tarefasDelegadas*.ts).
import { diaEmBrasilia, nomeNorm } from '../../formatos';
import { ehFeriado } from './diasUteis';
import { mesmoPeriodoDaTarefa } from './competencias';
import { proximaOcorrencia, type Recorrencia } from './recorrencia';
import { desmarcarTudo, juntarDescricoes } from './checklist';
import { mudancasDoChecklist, separar as separarChecklist } from './checklist';

export type Prioridade = 'baixa' | 'normal' | 'alta' | 'urgente';
export type Status = 'pendente' | 'andamento' | 'pausada' | 'cancelada' | 'concluida';

/** Uma pessoa da equipe (o uid do login do Entregas e o nome). */
export interface Pessoa { uid: string; nome: string }
/** O cliente vinculado (o código do ERP e o nome; o código pode faltar na empresa nova). */
export interface ClienteVinculado { codigo: number | null; nome: string }
/** Uma linha do parecer ou do histórico: quem (o nome), quando (ISO) e o texto. */
export interface Nota {
  por: string; em: string; texto: string;
  /**
   * o parecer que é a cobrança de quem delegou ou a resposta de quem faz (13/11/2026: "um icone de sino, nas tarefas delegadas,
   * para meio que 'Cobrar' a tarefa"); sem o campo, é um parecer comum
   */
  tipo?: 'cobranca' | 'resposta' | 'adiamento' | 'ciente';
  /** o adiamento (16/11/2026: "Mais 5 minutos, + 10minutos… mas que tenha uma justificativa escrita"): quantos minutos; o texto é a justificativa */
  minutos?: number;
}
/**
 * Um anexo: o arquivo vai em pedaços no banco; aqui só o que a lista mostra. tamanho = o do arquivo (o que a pessoa baixa);
 * gzip = os pedaços estão em gzip (descomprime ao baixar; sem o campo, os bytes são o próprio arquivo).
 */
/** Um link fixado na tarefa: o endereço, quem fixou e quando. */
export interface LinkDaTarefa { url: string; por: string; em: string }

export interface Anexo { id: string; nome: string; extensao: string; tamanho: number; em: string; por: string; partes: number; gzip?: true;
  /** o anexo da notificação no Drive (10/12/2026: "notificacoes que possuem anexo, sao armazenadas no drive e a cada 30 dias, e
   *  excluida"): o arquivo não fica no banco (partes 0); o robô grava e responde o fileId; 30 dias depois apaga e marca removidoEm */
  noDrive?: true; fileId?: string; removidoEm?: string }

/**
 * A etapa que dá para delegar (Vitor, 10/11/2026: Clientes e Fornecedores; 11/11/2026: a Contabilização da Folha, id 'dp', em
 * que os "contas" são os itens do checklist: o código é o id do item).
 */
export type EtapaQueDelega = 'clientes' | 'fornecedores' | 'dp';
export interface ContaDelegada { codigo: string; nome: string }
/**
 * A etapa da Tarefa que foi delegada: a empresa, o período, todas as contas ou só as escolhidas e as que quem recebeu já marcou
 * como feitas. Quem recebe abre só essa etapa; quem pediu vê as feitas ofuscadas.
 */
export interface EtapaDelegada {
  /** Clientes, Fornecedores ou a Folha; na tarefa em conjunto, o id de qualquer etapa da rotina */
  etapa: EtapaQueDelega | (string & {});
  /** o endereço da empresa e o período, como na rota do executor */
  rota: string; periodo: string;
  todas: boolean;
  /** as escolhidas (vazio com todas) */
  contas: ContaDelegada[];
  /** o código das contas já feitas */
  feitas: string[];
  /**
   * a tarefa em conjunto (Vitor, 12/11/2026: "mais de uma pessoa delegada, aí você coloca todas as boxes, quando o usuário
   * entrar na empresa, vai ter apenas os processos que ele vai fazer"): a etapa inteira, que a pessoa faz e conclui na rotina
   */
  conjunto?: true;
}

export interface TarefaDelegada {
  id: string;
  /** o número para falar da tarefa ("a tarefa 12"), como o ID do Toriba */
  numero: number;
  titulo: string;
  descricao: string;
  /** o primeiro dos clientes vinculados (o campo de antes; quem ainda lê só ele segue vendo um cliente) */
  cliente: ClienteVinculado | null;
  /** os clientes vinculados (09/11/2026: "deixe eu colocar mais de um") */
  clientes: ClienteVinculado[];
  prioridade: Prioridade;
  /** 'aaaa-mm-dd' ou '' (sem prazo) */
  prazo: string;
  /** a hora do prazo, 'hh:mm', ou '' (o dia todo; 09/11/2026) */
  prazoHora: string;
  status: Status;
  criadaPor: Pessoa;
  responsavel: Pessoa;
  /** ISO */
  criadaEm: string;
  /** ISO, ou '' (só a concluída tem) */
  concluidaEm: string;
  /** ISO da última mudança */
  atualizadaEm: string;
  pareceres: Nota[];
  historico: Nota[];
  anexos: Anexo[];
  /** os links fixados (o Início novo; 13/11/2026: "coloque o icone de link, para fixar o link") */
  links?: LinkDaTarefa[];
  etapaDelegada?: EtapaDelegada;
  /** o pedido de documentos (12/11/2026): quem recebeu anexa e confirma "Anexei tudo, concluir"; o envio (13/11/2026): quem recebe baixa e confirma o recebimento */
  tipo?: TipoDaTarefa;
  /** o requerer de documentos (13/11/2026): quem recebeu enviou para conferir, ou quem pediu contestou ('' = ainda não enviou) */
  entrega?: Entrega;
  /** ISO de quando quem recebeu abriu a tarefa pela primeira vez (o Visualizado de quem delegou; 12/11/2026) */
  visualizadaEm?: string;
  /** a tarefa recorrente (18/11/2026): concluída, nasce a próxima (recorrencia.ts) */
  recorrencia?: Recorrencia;
  /**
   * a tarefa em conjunto (Vitor, 08/12/2026: "vem com o criador marcado e ele marca outras pessoas para ver aquela tarefa"): quem,
   * além de quem criou e do responsável, vê a tarefa. Só vê: não inicia, não conclui e não muda. Não é a etapaDelegada.conjunto
   * (aquela divide as etapas de uma empresa)
   */
  participantes?: Pessoa[];
  /** o lembrete do prazo (Vitor, 10/12/2026: "coloque um botao de adicionar lembrete, que vai aparecer em notificacoes, e a pessoa
   *  pode escolher o tempo antes do lembrete"): quantos minutos antes do prazo; sem o campo, sem lembrete */
  lembreteMin?: number;
}

/** O que a pessoa preenche no cadastro da tarefa (a nova e a aberta). */
export interface Rascunho {
  titulo: string;
  descricao: string;
  clientes: ClienteVinculado[];
  prioridade: Prioridade;
  prazo: string;
  prazoHora: string;
  status: Status;
  responsavel: Pessoa | null;
  /** só ao criar: a etapa que esta tarefa delega */
  etapaDelegada?: EtapaDelegada;
  /** só ao criar: o pedido de documentos ou o envio */
  tipo?: TipoDaTarefa;
  /** o requerer de documentos: enviou para conferir, contestou ou voltou ao começo ('', no repasse) */
  entrega?: Entrega;
  /** só ao criar: a recorrência (o prazo vai para o próximo dia útil) */
  recorrencia?: Recorrencia;
  /** a tarefa em conjunto: quem mais vê (sem o campo, não mexe; vazio, ninguém). Só quem criou muda */
  participantes?: Pessoa[];
  /** o lembrete: minutos antes do prazo (0 ou sem o campo = sem lembrete) */
  lembreteMin?: number;
}

/** Os documentos (13/11/2026): 'documentos' = requerer (quem recebe anexa e envia); 'envio' = quem delega manda os arquivos. */
export type TipoDaTarefa = 'documentos' | 'envio';
/** Onde está o requerer: '' (esperando os documentos), 'enviada' (para quem pediu conferir) ou 'contestada' (faltou algo). */
export type Entrega = '' | 'enviada' | 'contestada';

// ---------------------------------------------------------------------------------------------------------------------
// rótulos e limites
// ---------------------------------------------------------------------------------------------------------------------

/** Da mais baixa para a mais alta (a ordem do select, como o Toriba: NORMAL no meio). */
export const PRIORIDADES: readonly { valor: Prioridade; rotulo: string }[] = [
  { valor: 'baixa', rotulo: 'Baixa' },
  { valor: 'normal', rotulo: 'Normal' },
  { valor: 'alta', rotulo: 'Alta' },
  { valor: 'urgente', rotulo: 'Urgente' },
];

/** A legenda do Toriba (Pendente, Em andamento, Cancelada, Concluída) e o tom da bolinha de cada um. */
export const STATUS: readonly { valor: Status; rotulo: string; tom: 'warn' | 'info' | 'neutral' | 'ok' }[] = [
  { valor: 'pendente', rotulo: 'Pendente', tom: 'warn' },
  { valor: 'andamento', rotulo: 'Em andamento', tom: 'info' },
  { valor: 'pausada', rotulo: 'Pausada', tom: 'neutral' },
  { valor: 'concluida', rotulo: 'Concluída', tom: 'ok' },
  { valor: 'cancelada', rotulo: 'Cancelada', tom: 'neutral' },
];

export const ehPrioridade = (v: unknown): v is Prioridade => PRIORIDADES.some(p => p.valor === v);
export const ehStatus = (v: unknown): v is Status => STATUS.some(s => s.valor === v);
export const rotuloDaPrioridade = (p: Prioridade): string => PRIORIDADES.find(x => x.valor === p)?.rotulo || p;
export const rotuloDoStatus = (s: Status): string => STATUS.find(x => x.valor === s)?.rotulo || s;
export const tomDoStatus = (s: Status) => STATUS.find(x => x.valor === s)?.tom || 'neutral';

export const MAIS_CLIENTES = 20;
/** quantas pessoas dá para marcar na tarefa em conjunto (além de quem criou e do responsável); a regra do banco confere */
export const MAIS_PARTICIPANTES = 30;
export const MAIOR_TITULO = 200;
export const MAIOR_DESCRICAO = 5000;
export const MAIOR_PARECER = 2000;
/** a tarefa guarda as últimas 300 mudanças (as mais antigas saem) */
export const MAIOR_HISTORICO = 300;
export const MAIS_PARECERES = 200;
/** cada arquivo até 10 MB; a tarefa inteira até 30 MB e 20 arquivos */
export const MAIOR_ANEXO = 10 * 1024 * 1024;
export const MAIOR_TOTAL_DE_ANEXOS = 30 * 1024 * 1024;
export const MAIS_ANEXOS = 20;
export const MAIOR_NOME_DE_ANEXO = 160;
/** a imagem anexada vira WebP com o lado maior até 2000 px (o print e a foto de documento seguem legíveis) */
export const MAIOR_LADO_DA_IMAGEM = 2000;
export const QUALIDADE_DA_IMAGEM = 0.8;

/** O texto pronto para gravar: sem espaços sobrando nas pontas e sem linhas em branco repetidas. */
export function limparTexto(texto: string): string {
  return String(texto || '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ---------------------------------------------------------------------------------------------------------------------
// datas
// ---------------------------------------------------------------------------------------------------------------------

/** Hoje, 'aaaa-mm-dd' no fuso do computador. */
export function hojeIso(d = new Date()): string {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/** '' ou uma data que existe ('2026-02-30' não). */
export function prazoValido(p: string): boolean {
  if (p === '') return true;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(p);
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
}

/** '' ou uma hora que existe, 'hh:mm' (24h). */
export const horaValida = (h: string): boolean => h === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(h);

/** O prazo como a tela mostra: 'dd/mm/aaaa' ou 'dd/mm/aaaa hh:mm'. */
export const prazoComHora = (t: Pick<TarefaDelegada, 'prazo' | 'prazoHora'>): string => (t.prazo ? prazoParaTela(t.prazo) + (t.prazoHora ? ' ' + t.prazoHora : '') : '');

/** 'aaaa-mm-dd' → 'dd/mm/aaaa' ('' fica ''). */
export function prazoParaTela(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
}

/** 'dd/mm/aaaa' (do CampoData) → 'aaaa-mm-dd'; vazio → ''; incompleta ou que não existe → null. */
export function prazoDaTela(br: string): string | null {
  const s = String(br || '').trim();
  if (!s) return '';
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (!m) return null;
  const iso = m[3] + '-' + m[2] + '-' + m[1];
  return prazoValido(iso) ? iso : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// validação
// ---------------------------------------------------------------------------------------------------------------------

/** O que impede de salvar a tarefa ('' quando pode). */
export function problemaDaTarefa(r: Rascunho): string {
  const titulo = limparTexto(r.titulo);
  if (!titulo) return 'Escreva o título da tarefa.';
  if (titulo.length > MAIOR_TITULO) return 'O título passou de ' + MAIOR_TITULO + ' caracteres.';
  if (limparTexto(r.descricao).length > MAIOR_DESCRICAO) return 'A descrição passou de ' + MAIOR_DESCRICAO + ' caracteres.';
  if (r.clientes.length > MAIS_CLIENTES) return 'A tarefa aceita até ' + MAIS_CLIENTES + ' clientes.';
  if (!r.responsavel || !r.responsavel.uid) return 'Escolha para quem delegar.';
  if (!ehPrioridade(r.prioridade)) return 'Escolha a prioridade.';
  if (!ehStatus(r.status)) return 'Escolha o status.';
  if (!prazoValido(r.prazo)) return 'O prazo não é uma data válida.';
  if (!horaValida(r.prazoHora)) return 'A hora do prazo não é válida.';
  if (r.prazoHora && !r.prazo) return 'Escolha a data do prazo.';
  if (r.clientes.some(c => !limparTexto(c.nome))) return 'O cliente vinculado está sem nome.';
  if ((r.participantes?.length || 0) > MAIS_PARTICIPANTES) return 'A tarefa em conjunto aceita até ' + MAIS_PARTICIPANTES + ' pessoas.';
  return '';
}

/** O que impede de escrever o parecer ('' quando pode). */
export function problemaDoParecer(texto: string, t?: Pick<TarefaDelegada, 'pareceres'>): string {
  const x = limparTexto(texto);
  if (!x) return 'Escreva o parecer.';
  if (x.length > MAIOR_PARECER) return 'O parecer passou de ' + MAIOR_PARECER + ' caracteres.';
  if (t && t.pareceres.length >= MAIS_PARECERES) return 'A tarefa chegou ao limite de ' + MAIS_PARECERES + ' pareceres.';
  return '';
}

/** A extensão do arquivo, minúscula e sem o ponto ('' sem extensão). */
export function extensaoDe(nome: string): string {
  const m = /\.([A-Za-z0-9]{1,10})$/.exec(String(nome || '').trim());
  return m ? m[1].toLowerCase() : '';
}

/** O nome do arquivo sem a pasta e sem os caracteres que o Windows não aceita, até 160 caracteres. */
export function nomeDoAnexo(nome: string): string {
  const base = String(nome || '').split(/[\\/]/).pop() || '';
  // os caracteres de controle saem (sem regex: o lint não deixa); os proibidos no Windows viram _
  const limpo = Array.from(base).filter(ch => ch.charCodeAt(0) >= 32).join('').replace(/[\\/:*?"<>|]/g, '_').trim();
  if (limpo.length <= MAIOR_NOME_DE_ANEXO) return limpo || 'arquivo';
  const ext = extensaoDe(limpo);
  return ext ? limpo.slice(0, MAIOR_NOME_DE_ANEXO - ext.length - 1) + '.' + ext : limpo.slice(0, MAIOR_NOME_DE_ANEXO);
}

const IMAGENS = new Set(['jpg', 'jpeg', 'png', 'bmp', 'webp']);
// o que já vem comprimido (o gzip quase não tira nada): compactados, Office novo, áudio, vídeo e as imagens que não redesenho
const JA_COMPRIMIDOS = new Set(['zip', 'rar', '7z', 'gz', 'tgz', 'bz2', 'xz', 'xlsx', 'xlsm', 'docx', 'pptx', 'odt', 'ods', 'odp',
  'mp3', 'm4a', 'ogg', 'mp4', 'mov', 'avi', 'mkv', 'webm', 'gif', 'heic', 'heif']);

/**
 * Como o anexo gasta menos no banco: 'imagem' (redesenha em WebP, menor), 'gzip' (sem perda: PDF, XML, TXT, planilha
 * antiga...) ou 'nada' (já vem comprimido).
 */
export function comoEncolher(nome: string): 'imagem' | 'gzip' | 'nada' {
  const ext = extensaoDe(nome);
  if (IMAGENS.has(ext)) return 'imagem';
  return JA_COMPRIMIDOS.has(ext) ? 'nada' : 'gzip';
}

/** Vale guardar o encolhido só se tirou pelo menos 5% (senão fica o original, sem o trabalho de abrir). */
export const valeEncolher = (original: number, encolhido: number) => encolhido > 0 && encolhido <= original * 0.95;

/** O nome da imagem que virou WebP (foto.PNG → foto.webp). */
export function nomeDaImagemEncolhida(nome: string): string {
  const ext = extensaoDe(nome);
  return (ext ? nome.slice(0, -ext.length - 1) : nome) + '.webp';
}

const PRINT_COLADO = /^Print colado (\d+)\.[A-Za-z0-9]{1,10}$/;

/** O anexo veio de um print colado nos Detalhes? (mostra a miniatura embaixo do campo) */
export const ehPrintColado = (nome: string) => PRINT_COLADO.test(nome);

/**
 * O nome do print colado nos Detalhes (16/11/2026: "Coloca a opção de colar print, nos detalhes, para requerer os
 * pagamentos"): "Print colado 3.png", o número seguinte ao maior que a tarefa já tem; a extensão pelo tipo da imagem.
 */
export function nomeDoPrintColado(nomesAtuais: readonly string[], tipo: string): string {
  const maior = nomesAtuais.reduce((n, nome) => Math.max(n, Number(PRINT_COLADO.exec(nome)?.[1] || 0)), 0);
  const ext = tipo === 'image/jpeg' ? 'jpg' : tipo === 'image/webp' ? 'webp' : tipo === 'image/bmp' ? 'bmp' : 'png';
  return 'Print colado ' + (maior + 1) + '.' + ext;
}

/**
 * O que impede de anexar estes arquivos à tarefa ('' quando pode): vazio, maior que 10 MB, mais de 20 na tarefa ou a
 * tarefa passando de 30 MB somando os que já tem.
 */
export function problemaDosAnexos(novos: readonly { nome: string; tamanho: number }[], atuais: readonly Pick<Anexo, 'tamanho'>[] = []): string {
  for (const a of novos) {
    if (!a.tamanho) return a.nome + ': o arquivo está vazio.';
    if (a.tamanho > MAIOR_ANEXO) return a.nome + ': passa de ' + MAIOR_ANEXO / 1024 / 1024 + ' MB.';
  }
  if (atuais.length + novos.length > MAIS_ANEXOS) return 'A tarefa aceita até ' + MAIS_ANEXOS + ' arquivos.';
  const total = [...atuais, ...novos].reduce((s, a) => s + a.tamanho, 0);
  if (total > MAIOR_TOTAL_DE_ANEXOS) return 'Os anexos da tarefa passam de ' + MAIOR_TOTAL_DE_ANEXOS / 1024 / 1024 + ' MB.';
  return '';
}

// ---------------------------------------------------------------------------------------------------------------------
// a lista: em aberto, atrasada, ordem, abas e busca
// ---------------------------------------------------------------------------------------------------------------------

/** Pendente, em andamento ou pausada (o que o correio conta). */
export const emAberto = (t: Pick<TarefaDelegada, 'status'>): boolean => t.status === 'pendente' || t.status === 'andamento' || t.status === 'pausada';

/** Em aberto e com o prazo antes de hoje ('aaaa-mm-dd'); com a hora do prazo e a de agora ('hh:mm'), hoje também pode ter passado. */
export function atrasada(t: Pick<TarefaDelegada, 'status' | 'prazo'> & { prazoHora?: string }, hoje: string, agora = ''): boolean {
  if (!emAberto(t) || !t.prazo) return false;
  return t.prazo < hoje || (t.prazo === hoje && !!t.prazoHora && !!agora && t.prazoHora < agora);
}

export type GrupoDoPrazo = 'atrasadas' | 'hoje' | 'proximos' | 'depois' | 'sem-prazo';

/** Os grupos da lista, na ordem em que aparecem. */
export const GRUPOS_DO_PRAZO: readonly { valor: GrupoDoPrazo; rotulo: string }[] = [
  { valor: 'atrasadas', rotulo: 'Atrasadas' },
  { valor: 'hoje', rotulo: 'Hoje' },
  { valor: 'proximos', rotulo: 'Próximos 7 dias' },
  { valor: 'depois', rotulo: 'Mais adiante' },
  { valor: 'sem-prazo', rotulo: 'Sem prazo' },
];

/** Em que grupo da lista a tarefa em aberto cai, pelo prazo. */
export function grupoDoPrazo(t: Pick<TarefaDelegada, 'status' | 'prazo'> & { prazoHora?: string }, hoje: string, agora = ''): GrupoDoPrazo {
  if (!t.prazo) return 'sem-prazo';
  if (atrasada(t, hoje, agora)) return 'atrasadas';
  if (t.prazo === hoje) return 'hoje';
  const limite = new Date(Date.parse(hoje + 'T12:00:00Z') + 7 * 86400000).toISOString().slice(0, 10);
  return t.prazo <= limite ? 'proximos' : 'depois';
}

const PESO_DA_PRIORIDADE: Record<Prioridade, number> = { urgente: 0, alta: 1, normal: 2, baixa: 3 };

/**
 * A ordem da lista: as em aberto primeiro — as atrasadas, depois as urgentes, depois o resto —, cada grupo pelo prazo (a
 * sem prazo por último), depois a prioridade e a mais nova. As encerradas (concluídas e canceladas) depois, a que fechou
 * por último em cima.
 */
export function ordenar<T extends Pick<TarefaDelegada, 'status' | 'prazo' | 'prioridade' | 'criadaEm' | 'concluidaEm' | 'atualizadaEm'> & { prazoHora?: string }>(lista: readonly T[], hoje: string, agora = ''): T[] {
  const grupo = (t: T) => (!emAberto(t) ? 3 : atrasada(t, hoje, agora) ? 0 : t.prioridade === 'urgente' ? 1 : 2);
  const fechou = (t: T) => t.concluidaEm || t.atualizadaEm || t.criadaEm;
  return [...lista].sort((a, b) => {
    const g = grupo(a) - grupo(b);
    if (g) return g;
    if (grupo(a) === 3) return fechou(b).localeCompare(fechou(a));
    const pa = a.prazo ? a.prazo + (a.prazoHora || '') : '9999-99-99', pb = b.prazo ? b.prazo + (b.prazoHora || '') : '9999-99-99';
    return pa.localeCompare(pb) || PESO_DA_PRIORIDADE[a.prioridade] - PESO_DA_PRIORIDADE[b.prioridade] || b.criadaEm.localeCompare(a.criadaEm);
  });
}

/** As abas da Central: as minhas (eu sou o responsável), as que eu deleguei a outro e as encerradas (minhas ou que criei). */
export type Aba = 'minhas' | 'delegadas' | 'concluidas';

export const ABAS: readonly { valor: Aba; rotulo: string }[] = [
  { valor: 'minhas', rotulo: 'Minhas tarefas' },
  { valor: 'delegadas', rotulo: 'Delegadas por mim' },
  { valor: 'concluidas', rotulo: 'Concluídas' },
];

/** A tarefa é da aba, para quem tem este uid? */
export function naAba(t: Pick<TarefaDelegada, 'status' | 'criadaPor' | 'responsavel' | 'participantes'>, aba: Aba, uid: string): boolean {
  const minha = t.responsavel.uid === uid;
  const criei = t.criadaPor.uid === uid;
  if (aba === 'minhas') return minha && emAberto(t);
  if (aba === 'delegadas') return criei && !minha && emAberto(t);
  // a encerrada em que a pessoa só foi marcada (a tarefa em conjunto) também fica nas Concluídas; a em aberto, não entra nas
  // minhas (não é dela para fazer): a lista mostra à parte (soVe)
  return (minha || criei || soVe(t, uid)) && !emAberto(t);
}

export function daAba<T extends Pick<TarefaDelegada, 'status' | 'criadaPor' | 'responsavel' | 'participantes'>>(lista: readonly T[], aba: Aba, uid: string): T[] {
  return lista.filter(t => naAba(t, aba, uid));
}

/** Quantas tem em cada aba (os contadores da lateral; o das minhas é o número do correio). */
export function contarAbas(lista: readonly Pick<TarefaDelegada, 'status' | 'criadaPor' | 'responsavel' | 'participantes'>[], uid: string): Record<Aba, number> {
  return { minhas: daAba(lista, 'minhas', uid).length, delegadas: daAba(lista, 'delegadas', uid).length, concluidas: daAba(lista, 'concluidas', uid).length };
}

/** Os status que cada aba mostra (o filtro de status da barra só oferece estes). */
export function statusDaAba(aba: Aba): Status[] {
  return aba === 'concluidas' ? ['concluida', 'cancelada'] : ['pendente', 'andamento', 'pausada'];
}

/** O número clicado no alto da lista: um status, as atrasadas ou '' (todas da aba). */
export type FiltroDaLista = Status | 'atrasadas' | '';

const ROTULO_DO_NUMERO: Record<Status, string> = { pendente: 'Pendentes', andamento: 'Em andamento', pausada: 'Pausadas', concluida: 'Concluídas', cancelada: 'Canceladas' };

export function filtrarPorSituacao<T extends Pick<TarefaDelegada, 'status' | 'prazo'> & { prazoHora?: string }>(lista: readonly T[], filtro: FiltroDaLista, hoje: string, agora = ''): T[] {
  if (filtro === 'atrasadas') return lista.filter(t => atrasada(t, hoje, agora));
  return filtro ? lista.filter(t => t.status === filtro) : [...lista];
}

/** Os números do alto da lista (09/11/2026: "no pique do financeiro"): o total da aba, um por status e, nas em aberto, as atrasadas. */
export function numerosDaLista(lista: readonly (Pick<TarefaDelegada, 'status' | 'prazo'> & { prazoHora?: string })[], aba: Aba, hoje: string, agora = ''): { filtro: FiltroDaLista; rotulo: string; quantas: number }[] {
  const numeros: { filtro: FiltroDaLista; rotulo: string; quantas: number }[] = [
    { filtro: '', rotulo: aba === 'concluidas' ? 'Encerradas' : 'Em aberto', quantas: lista.length },
    ...statusDaAba(aba).map(s => ({ filtro: s as FiltroDaLista, rotulo: ROTULO_DO_NUMERO[s], quantas: lista.filter(t => t.status === s).length })),
  ];
  if (aba !== 'concluidas') numeros.push({ filtro: 'atrasadas', rotulo: 'Atrasadas', quantas: filtrarPorSituacao(lista, 'atrasadas', hoje, agora).length });
  return numeros;
}

/** A busca "O que você procura?": no número, no título, na descrição e no cliente (o código ou o nome), sem acento. */
export function buscar<T extends Pick<TarefaDelegada, 'numero' | 'titulo' | 'descricao' | 'clientes'>>(lista: readonly T[], q: string): T[] {
  const termos = nomeNorm(q).split(' ').filter(Boolean);
  if (!termos.length) return [...lista];
  return lista.filter(t => {
    const onde = nomeNorm([t.numero, t.titulo, t.descricao, ...t.clientes.flatMap(c => [c.codigo ?? '', c.nome])].join(' '));
    return termos.every(x => onde.includes(x));
  });
}

/** Quem pode mudar a tarefa: quem criou ou o responsável. */
export const podeMudar = (t: Pick<TarefaDelegada, 'criadaPor' | 'responsavel'>, uid: string): boolean => !!uid && (t.criadaPor.uid === uid || t.responsavel.uid === uid);
/** Os Detalhes da tarefa concluída (a normal e a de documentos) não se editam mais, para ninguém, nem para quem criou
 *  (Vitor, 16/11/2026: "Detalhes depois das tarefas e documentos concluidas não pode ser editadas"). */
export const detalhesTravados = (t: Pick<TarefaDelegada, 'status'>): boolean => t.status === 'concluida';
/** Quem pode excluir: quem criou (ou o admin). */
export const podeExcluir = (t: Pick<TarefaDelegada, 'criadaPor'>, uid: string, admin = false): boolean => admin || (!!uid && t.criadaPor.uid === uid);

/** Um botão de quem vai fazer a tarefa e o status para onde ele leva. */
export interface AcaoDaTarefa { id: 'iniciar' | 'retomar' | 'pausar' | 'concluir'; rotulo: string; status: Status }

/**
 * Os botões do responsável (09/11/2026: "um botão de iniciar, ele pode pausar, e ele pode clicar em concluir"): a pendente
 * inicia ou conclui; a em andamento pausa ou conclui; a pausada retoma ou conclui; a encerrada não tem botão. O Concluir
 * fica em toda tarefa em aberto (12/11/2026: a Clara não conseguiu concluir a que recebeu, a pendente só tinha o Iniciar).
 */
export function acoesDoStatus(s: Status): AcaoDaTarefa[] {
  const concluir: AcaoDaTarefa = { id: 'concluir', rotulo: 'Concluir', status: 'concluida' };
  if (s === 'pendente') return [{ id: 'iniciar', rotulo: 'Iniciar', status: 'andamento' }, concluir];
  if (s === 'andamento') return [{ id: 'pausar', rotulo: 'Pausar', status: 'pausada' }, concluir];
  if (s === 'pausada') return [{ id: 'retomar', rotulo: 'Retomar', status: 'andamento' }, concluir];
  return [];
}

const MOVIMENTO = /^(Iniciou|Retomou|Pausou|Concluiu) a tarefa$|^Mudou o status /;

/** O último movimento da tarefa no histórico (quem iniciou, pausou, retomou ou concluiu, e quando): o controle de quem delegou. */
export function ultimoMovimento(t: Pick<TarefaDelegada, 'historico'>): Nota | null {
  for (let i = t.historico.length - 1; i >= 0; i--) if (MOVIMENTO.test(t.historico[i].texto)) return t.historico[i];
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// o expediente: a pausa sozinha no almoço e à noite (12/11/2026)
// ---------------------------------------------------------------------------------------------------------------------
// "a pessoa clica em Iniciar; o sistema pausa sozinho às 11:05 e despausa às 13:00; pausa de novo às 18:05 e despausa às
// 07:00 do dia seguinte". O horário de cada dia (13/11/2026): "Seg a quin: 07:00 as 11:05 13:00 ate 18:05 e sex 07:00 as 11:05 e
// das 13:00 ate as 17:05"; "sabado e domingo nao funciona". O banco não muda: a tarefa segue Em andamento e a tela mostra Pausada nos intervalos; o tempo
// trabalhado conta só o que caiu dentro do expediente. Os horários são os de Brasília (UTC−3, sem horário de verão desde
// 2019), não os do computador.

const MIN = 60_000;
const FUSO_DE_BRASILIA = -3 * 60;
/** os trechos do dia em que a tarefa em andamento corre, em minutos desde a meia-noite: 07:00–11:05 e 13:00–18:05 */
export const EXPEDIENTE: readonly { de: number; ate: number }[] = [{ de: 7 * 60, ate: 11 * 60 + 5 }, { de: 13 * 60, ate: 18 * 60 + 5 }];
/** na sexta-feira a tarde acaba uma hora antes: 07:00–11:05 e 13:00–17:05 (Vitor, 13/11/2026: "sexta feira o cronometro das tarefas delegadas pausa as 17:05") */
export const EXPEDIENTE_DE_SEXTA: readonly { de: number; ate: number }[] = [{ de: 7 * 60, ate: 11 * 60 + 5 }, { de: 13 * 60, ate: 17 * 60 + 5 }];

const hhmm = (m: number) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const msDe = (quando: Date | string) => (typeof quando === 'string' ? Date.parse(quando) : quando.getTime());
/** a meia-noite de Brasília do dia de "ms" (em ms UTC) e os minutos desde ela */
function noDiaDeBrasilia(ms: number): { meiaNoite: number; minuto: number } {
  const local = ms + FUSO_DE_BRASILIA * MIN;
  const meiaNoiteLocal = Math.floor(local / (1440 * MIN)) * 1440 * MIN;
  return { meiaNoite: meiaNoiteLocal - FUSO_DE_BRASILIA * MIN, minuto: Math.floor((local - meiaNoiteLocal) / MIN) };
}

/** O dia da semana (0 = domingo) do dia de Brasília que começa em "meiaNoite" (ms UTC). */
const diaDaSemana = (meiaNoite: number) => new Date(meiaNoite + FUSO_DE_BRASILIA * MIN).getUTCDay();

/** O dia de Brasília que começa em "meiaNoite" (ms UTC), 'AAAA-MM-DD'. */
const dataDoDia = (meiaNoite: number) => new Date(meiaNoite + FUSO_DE_BRASILIA * MIN).toISOString().slice(0, 10);

/**
 * O expediente do dia de Brasília que começa em "meiaNoite" (ms UTC): de segunda a quinta até 18:05, na sexta até 17:05, e no
 * sábado, no domingo e nos feriados nada (o cronômetro não anda). Os feriados são os do calendário de Taiobeiras e os
 * nacionais, que valem mesmo sem o decreto do ano (diasUteis.ts; 30/12/2026);
 * o ponto facultativo e o meio expediente seguem como um dia comum (Vitor, 15/11/2026: "Só nos feriados").
 */
export function expedienteDoDia(meiaNoite: number): readonly { de: number; ate: number }[] {
  const dia = diaDaSemana(meiaNoite);
  if (dia === 0 || dia === 6 || ehFeriado(dataDoDia(meiaNoite), 'municipal')) return [];
  return dia === 5 ? EXPEDIENTE_DE_SEXTA : EXPEDIENTE;
}

const DIAS_DA_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** Agora é intervalo (11:05–13:00, ou 18:05–07:00; na sexta, 17:05–07:00; o sábado, o domingo e o feriado inteiros)? */
export function noIntervalo(agora: Date | string): boolean {
  const ms = msDe(agora);
  if (!Number.isFinite(ms)) return false;
  const { meiaNoite, minuto } = noDiaDeBrasilia(ms);
  return !expedienteDoDia(meiaNoite).some(e => minuto >= e.de && minuto < e.ate);
}

/** A próxima virada (pausa ou volta) depois de agora: a tela se redesenha nela (no fim de semana e no feriado, a do próximo dia útil). */
export function proximaVirada(agora: Date | string): Date {
  const ms = msDe(agora);
  const { meiaNoite } = noDiaDeBrasilia(ms);
  // até 15 dias à frente: pula o sábado, o domingo e os feriados, que não têm expediente
  const viradas = Array.from({ length: 15 }, (_, i) => i).flatMap(dia => expedienteDoDia(meiaNoite + dia * 1440 * MIN).flatMap(e => [e.de, e.ate]).map(m => meiaNoite + (dia * 1440 + m) * MIN));
  return new Date(viradas.find(v => v > ms) as number);
}

/**
 * Quando o intervalo de agora acaba: '13:00' ou '07:00' (hoje ou amanhã); depois do fim de semana, com o dia ('segunda 07:00');
 * fora do intervalo, ''.
 */
export function voltaDoIntervalo(agora: Date | string): string {
  if (!noIntervalo(agora)) return '';
  const ms = msDe(agora);
  const volta = noDiaDeBrasilia(msDe(proximaVirada(agora)));
  const dias = Math.round((volta.meiaNoite - noDiaDeBrasilia(ms).meiaNoite) / (1440 * MIN));
  return (dias > 1 ? DIAS_DA_SEMANA[diaDaSemana(volta.meiaNoite)] + ' ' : '') + hhmm(volta.minuto);
}

/** A situação da tarefa na tela agora: a em andamento aparece Pausada nos intervalos (automatica), e diz quando volta. */
export function situacaoNoHorario(t: Pick<TarefaDelegada, 'status'>, agora: Date | string): { status: Status; automatica: boolean; volta: string } {
  if (t.status !== 'andamento' || !noIntervalo(agora)) return { status: t.status, automatica: false, volta: '' };
  return { status: 'pausada', automatica: true, volta: voltaDoIntervalo(agora) };
}

/** O rótulo do status na tela, com a pausa do intervalo ("Pausada até 13:00"). */
export function rotuloNoHorario(t: Pick<TarefaDelegada, 'status'>, agora: Date | string): string {
  const s = situacaoNoHorario(t, agora);
  return s.automatica ? 'Pausada até ' + s.volta : rotuloDoStatus(s.status);
}

/** Os botões na tela agora: no intervalo, só o Concluir (a tarefa volta sozinha no horário). */
export function acoesNoHorario(t: Pick<TarefaDelegada, 'status'>, agora: Date | string): AcaoDaTarefa[] {
  const acoes = acoesDoStatus(t.status);
  return situacaoNoHorario(t, agora).automatica ? acoes.filter(a => a.id === 'concluir') : acoes;
}

/** Os minutos de expediente entre dois instantes (ms UTC): o que cai fora de 07:00–11:05 e 13:00–18:05 (na sexta, 17:05; sábado, domingo e feriado, nada) não conta. */
export function minutosDeExpediente(inicio: number, fim: number): number {
  if (!(fim > inicio)) return 0;
  let total = 0;
  for (let dia = noDiaDeBrasilia(inicio).meiaNoite; dia < fim; dia += 1440 * MIN) {
    for (const e of expedienteDoDia(dia)) total += Math.max(0, Math.min(fim, dia + e.ate * MIN) - Math.max(inicio, dia + e.de * MIN));
  }
  return Math.round(total / MIN);
}

const COMECA = /^(Iniciou|Retomou) a tarefa$|^Mudou o status de .* para Em andamento$/;
const PARA = /^(Pausou|Concluiu) a tarefa$|^Mudou o status de Em andamento para /;

/**
 * Os trechos em que a tarefa esteve em andamento, pelo histórico (Iniciou/Retomou até Pausou/Concluiu); o que ainda está
 * em andamento vai até agora. A tarefa criada já em andamento ("Já estava fazendo") sem a linha do Iniciou começa em criadaEm.
 */
export function trechosEmAndamento(t: Pick<TarefaDelegada, 'status' | 'historico' | 'criadaEm'>, agora: Date | string): { de: number; ate: number }[] {
  const trechos: { de: number; ate: number }[] = [];
  let desde: number | null = null;
  let algumMovimento = false;
  for (const h of t.historico) {
    const em = Date.parse(h.em);
    if (!Number.isFinite(em)) continue;
    if (COMECA.test(h.texto)) { algumMovimento = true; if (desde === null) desde = em; }
    else if (PARA.test(h.texto)) {
      // parou sem ter começado no histórico: a tarefa nasceu em andamento
      if (desde === null && !algumMovimento && /^Pausou|^Mudou/.test(h.texto)) desde = Date.parse(t.criadaEm);
      algumMovimento = true;
      if (desde !== null && Number.isFinite(desde)) trechos.push({ de: desde, ate: em });
      desde = null;
    }
  }
  if (t.status === 'andamento') {
    if (desde === null && !algumMovimento) desde = Date.parse(t.criadaEm);
    if (desde !== null && Number.isFinite(desde)) trechos.push({ de: desde, ate: msDe(agora) });
  }
  return trechos;
}

/** Os minutos trabalhados na tarefa: os trechos em andamento, sem os intervalos. */
export const minutosTrabalhados = (t: Pick<TarefaDelegada, 'status' | 'historico' | 'criadaEm'>, agora: Date | string): number =>
  trechosEmAndamento(t, agora).reduce((s, x) => s + minutosDeExpediente(x.de, x.ate), 0);

// ---------------------------------------------------------------------------------------------------------------------
// o pedido de documentos e o Visualizado (12/11/2026)
// ---------------------------------------------------------------------------------------------------------------------
// "Onde o cara que foi delegado a função anexe documentos; após anexar, já dá como concluído": quem recebeu anexa e
// confirma ("Anexei tudo, concluir"; às vezes são vários arquivos). "Visualizado: se a pessoa clicou e visualizou a
// tarefa ou não": a primeira vez que quem recebeu abre a tarefa fica gravada.

export const TITULO_DO_PEDIDO = 'Documentos delegados';
/** É de documentos (o requerer ou o envio): a aba Documentos e a janela própria. */
export const pedeDocumentos = (t: Pick<TarefaDelegada, 'tipo'>): boolean => t.tipo === 'documentos' || t.tipo === 'envio';
/** O requerer de documentos: quem recebe anexa e envia; quem pediu confirma ou contesta. */
export const requerDocumentos = (t: Pick<TarefaDelegada, 'tipo'>): boolean => t.tipo === 'documentos';
/** O envio de documentos: quem recebe baixa e confirma o recebimento. */
export const enviaDocumentos = (t: Pick<TarefaDelegada, 'tipo'>): boolean => t.tipo === 'envio';
const CONFIRMOU_O_RECEBIMENTO = 'Confirmou o recebimento';
/**
 * O envio com o recebimento confirmado. Confirmar só passa a tarefa para Em andamento (30/12/2026, o dono: "quero que quando ele
 * clique em salvar não suma e quando conclua fique na parte de concluídas"): antes já concluía, e ela sumia da lista de quem
 * ainda tinha o que fazer com os documentos. Concluir é outro botão.
 */
export const recebimentoConfirmado = (t: Pick<TarefaDelegada, 'tipo' | 'status'> & Partial<Pick<TarefaDelegada, 'historico'>>): boolean =>
  enviaDocumentos(t) && (t.status !== 'pendente' || !!t.historico?.some(h => h.texto === CONFIRMOU_O_RECEBIMENTO));
/** A tarefa entra nas listas das Tarefas: os documentos em aberto ficam só na aba Documentos; os encerrados, também nas Concluídas. */
export const naListaDasTarefas = (t: Pick<TarefaDelegada, 'tipo' | 'status'>): boolean => !pedeDocumentos(t) || !emAberto(t);

/**
 * Quem recebe os documentos da tarefa (Vitor, 16/11/2026: "os documentos enviados para pessoa, dê a opção de quem recebeu, baixar
 * tudo, e cair em .zip"): no envio, a pessoa para quem foram; no pedido, quem pediu (os anexos são de quem atendeu).
 */
export function recebeOsDocumentos(t: Pick<TarefaDelegada, 'tipo' | 'responsavel' | 'criadaPor'>, uid: string): boolean {
  if (!uid) return false;
  if (t.tipo === 'envio') return t.responsavel.uid === uid;
  if (t.tipo === 'documentos') return t.criadaPor.uid === uid;
  return false;
}

/** O nome do .zip dos documentos: "Documentos - 389 LATORRES DISTRIBUIDORA LTDA.zip" (sem cliente, o título da tarefa). */
export function nomeDoZipDosDocumentos(t: Pick<TarefaDelegada, 'titulo' | 'clientes'>): string {
  const c = t.clientes[0];
  const base = c ? 'Documentos - ' + (c.codigo != null ? c.codigo + ' ' : '') + c.nome : t.titulo || 'Documentos';
  return base.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) + '.zip';
}

/** Os nomes dos arquivos dentro do .zip, sem repetir: o segundo "extrato.pdf" vira "extrato (2).pdf". */
export function nomesSemRepetir(nomes: readonly string[]): string[] {
  const usados = new Set<string>();
  return nomes.map(n => {
    const limpo = n.replace(/[\\/]+/g, '-').trim() || 'arquivo';
    const m = /^(.*?)(\.[^.]*)?$/.exec(limpo) as RegExpExecArray;
    let nome = limpo;
    for (let k = 2; usados.has(nome.toLowerCase()); k++) nome = m[1] + ' (' + k + ')' + (m[2] || '');
    usados.add(nome.toLowerCase());
    return nome;
  });
}

/**
 * Delegar documentos no Início novo (Vitor, 13/11/2026: "a pergunta se o cara quer enviar ou requerer documentos / E qual
 * cliente é"). Enviar: "para quem, uma ou mais pessoas", sem prazo nem prioridade; "a pessoa de lá consegue baixar, e ela
 * deve confirmar o recebimento". Requerer: "só pode pedir PARA UMA PESSOA, ela deve colocar o prazo, sem hora definida,
 * prioridade ela tem tbm"; quem recebe anexa e envia, quem pediu confirma ou contesta, e quem recebeu pode repassar.
 */
export type ModoDosDocumentos = 'enviar' | 'requerer';
export const TITULO_DO_PEDIDO_NOVO = 'Pedido de documentos';
export const TITULO_DO_ENVIO = 'Envio de documentos';

/** O rascunho no modo escolhido: o título e o tipo do modo; sem a hora do prazo, e o envio sem prazo nem prioridade. */
export function rascunhoDosDocumentos(r: Rascunho, modo: ModoDosDocumentos): Rascunho {
  const base = { ...r, prazoHora: '', status: 'pendente' as const };
  return modo === 'requerer' ? { ...base, titulo: TITULO_DO_PEDIDO_NOVO, tipo: 'documentos' } : { ...base, prazo: '', prioridade: 'normal', titulo: TITULO_DO_ENVIO, tipo: 'envio' };
}

/** O que falta para delegar os documentos (vazio = pode): o envio leva um arquivo ou um link; o requerer, uma pessoa só e o prazo. */
export function problemaDosDocumentos(o: { modo: ModoDosDocumentos | null; clientes: number; pessoas: number; anexos: number; links: number; prazo?: string }): string {
  if (!o.modo) return 'Escolha se vai enviar ou requerer os documentos.';
  if (!o.clientes) return 'Escolha o cliente (ou um avulso).';
  if (!o.pessoas) return 'Escolha para quem.';
  if (o.modo === 'requerer' && o.pessoas > 1) return 'O requerer vai para uma pessoa só.';
  if (o.modo === 'requerer' && !o.prazo) return 'Coloque o prazo.';
  if (o.modo === 'enviar' && !o.anexos && !o.links) return 'Anexe os arquivos ou cole o link do que vai enviar.';
  return '';
}

/** as linhas do histórico do envio e da contestação (passoDosDocumentos lê a hora por elas) */
const ENVIOU_OS_DOCUMENTOS = 'Enviou os documentos para conferir';
const CONTESTOU_OS_DOCUMENTOS = 'Contestou os documentos';

/** Os botões dos documentos, de quem está com a tarefa agora. */
export type AcaoDosDocumentos = 'confirmarRecebimento' | 'concluirEnvio' | 'enviarDocumentos' | 'repassar' | 'contestar' | 'confirmarTudo';

/**
 * O envio: quem recebe confirma o recebimento e, terminado, conclui. O requerer: quem recebe envia os documentos (com algum arquivo ou link) ou
 * repassa; enviado, quem pediu contesta ou confirma que veio tudo (e a tarefa conclui). Encerrada, nada.
 */
export function acoesDosDocumentos(t: Pick<TarefaDelegada, 'tipo' | 'status' | 'entrega' | 'criadaPor' | 'responsavel' | 'anexos' | 'links'> & Partial<Pick<TarefaDelegada, 'historico'>>, uid: string): { id: AcaoDosDocumentos; rotulo: string }[] {
  if (!uid || !emAberto(t)) return [];
  const recebeu = t.responsavel.uid === uid, pediu = t.criadaPor.uid === uid;
  if (enviaDocumentos(t)) return !recebeu ? [] : recebimentoConfirmado(t) ? [{ id: 'concluirEnvio', rotulo: 'Concluir' }] : [{ id: 'confirmarRecebimento', rotulo: 'Confirmar recebimento' }];
  if (!requerDocumentos(t)) return [];
  if (t.entrega === 'enviada') return pediu ? [{ id: 'contestar', rotulo: 'Contestar' }, { id: 'confirmarTudo', rotulo: 'Veio tudo, concluir' }] : [];
  if (!recebeu || pediu) return [];
  const temAlgo = t.anexos.length > 0 || (t.links?.length ?? 0) > 0;
  return [{ id: 'repassar', rotulo: 'Repassar' }, ...(temAlgo ? [{ id: 'enviarDocumentos' as const, rotulo: 'Enviar os documentos' }] : [])];
}

/** Onde estão os documentos, em uma frase (o aviso no alto da tarefa). */
export function situacaoDosDocumentos(t: Pick<TarefaDelegada, 'tipo' | 'status' | 'entrega' | 'visualizadaEm' | 'responsavel'> & Partial<Pick<TarefaDelegada, 'pareceres' | 'criadaPor' | 'historico'>>): string {
  if (enviaDocumentos(t)) return t.status === 'concluida' ? t.responsavel.nome + ' confirmou o recebimento e concluiu.' : t.status === 'cancelada' ? 'Cancelado.'
    : recebimentoConfirmado(t) ? t.responsavel.nome + ' confirmou o recebimento e ainda não concluiu.' : t.visualizadaEm ? t.responsavel.nome + ' visualizou e ainda não confirmou o recebimento.' : t.responsavel.nome + ' ainda não visualizou.';
  if (!requerDocumentos(t)) return '';
  if (t.status === 'concluida') return 'Concluído: veio tudo.';
  if (t.status === 'cancelada') return 'Cancelado.';
  if (t.entrega === 'enviada') return t.responsavel.nome + ' enviou os documentos: falta conferir.';
  if (t.entrega === 'contestada') {
    // o motivo é o último comentário de quem pediu (a janela do Início novo não tem mais a conversa; 13/11/2026)
    const motivo = [...(t.pareceres || [])].reverse().find(p => p.por === t.criadaPor?.nome)?.texto;
    return 'Contestado' + (motivo ? ' ("' + motivo + '")' : '') + ': ' + t.responsavel.nome + ' precisa mandar o que faltou.';
  }
  return 'Esperando ' + t.responsavel.nome + ' anexar e enviar os documentos.';
}

/**
 * Em que passo os documentos estão e desde quando (22/12/2026): o reenvio e a contestação são notificações novas. A hora é a da
 * última nota do histórico daquele passo; a da última mudança da tarefa mudaria com qualquer edição.
 */
export function passoDosDocumentos(t: Pick<TarefaDelegada, 'tipo' | 'entrega' | 'historico' | 'criadaEm'>): { estado: 'envio' | 'pedido' | 'enviada' | 'contestada'; em: string } {
  if (!requerDocumentos(t)) return { estado: 'envio', em: t.criadaEm };
  const ultima = (texto: string) => [...t.historico].reverse().find(h => h.texto === texto)?.em || t.criadaEm;
  if (t.entrega === 'enviada') return { estado: 'enviada', em: ultima(ENVIOU_OS_DOCUMENTOS) };
  if (t.entrega === 'contestada') return { estado: 'contestada', em: ultima(CONTESTOU_OS_DOCUMENTOS) };
  return { estado: 'pedido', em: t.criadaEm };
}

/** De quanto em quanto tempo o sistema pede para confirmar o recebimento (Vitor: "de 10 em 10 min"). */
export const LEMBRETE_DE_RECEBIMENTO_MS = 10 * 60_000;

/** O envio que a pessoa já visualizou e ainda não confirmou: o sistema pede a confirmação. */
export const lembraDeConfirmar = (t: Pick<TarefaDelegada, 'tipo' | 'status' | 'visualizadaEm' | 'responsavel' | 'criadaPor'> & Partial<Pick<TarefaDelegada, 'historico'>>, uid: string): boolean =>
  !!uid && enviaDocumentos(t) && emAberto(t) && !recebimentoConfirmado(t) && !!t.visualizadaEm && t.responsavel.uid === uid && t.criadaPor.uid !== uid;

/** O pedido de documentos com anexo e em aberto: quem recebeu já pode confirmar que anexou tudo. */
export const podeConfirmarDocumentos = (t: Pick<TarefaDelegada, 'tipo' | 'anexos' | 'status'>): boolean => requerDocumentos(t) && t.anexos.length > 0 && emAberto(t);

/** Os botões do pedido de documentos: o Concluir vira "Anexei tudo, concluir" quando já tem anexo. */
export function acoesDaTarefa(t: Pick<TarefaDelegada, 'status' | 'tipo' | 'anexos'>, agora: Date | string): AcaoDaTarefa[] {
  const acoes = acoesNoHorario(t, agora);
  return podeConfirmarDocumentos(t) ? acoes.map(a => (a.id === 'concluir' ? { ...a, rotulo: 'Anexei tudo, concluir' } : a)) : acoes;
}

/**
 * O Pausar e o Retomar de quem delegou (Vitor, 03/12/2026: "poder pausar as tarefas que eu deleguei"): os mesmos botões de
 * quem faz, só os dois, na em andamento e na pausada; a gravação é a de sempre (o status e o "Pausou a tarefa" no histórico),
 * então o cronômetro para e volta igual. Quem delegou é conferido pelo uid; a delegada para si mesma já tem os botões de quem
 * faz; a de documentos tem o fluxo dela; na pausa do intervalo (o banco segue Em andamento) não tem o que pausar.
 */
export function pausaDeQuemDelegou(t: Pick<TarefaDelegada, 'status' | 'tipo' | 'criadaPor' | 'responsavel'>, uid: string, agora: Date | string): AcaoDaTarefa | null {
  if (!uid || t.criadaPor.uid !== uid || t.responsavel.uid === uid || pedeDocumentos(t)) return null;
  return acoesNoHorario(t, agora).find(a => a.id === 'pausar' || a.id === 'retomar') || null;
}

/**
 * Os botões de cada pessoa. Na tarefa em conjunto (Vitor, 16/12/2026: "a pessoa incluida pode editar e mexer na tarefa que foi
 * delegada, então também deixa a opção de concluir para ambos"), quem criou, o responsável e os incluídos têm os mesmos botões
 * (`conjuntoMexe` liga isso). Fora dela: o responsável, e o Pausar e o Retomar de quem delegou.
 */
export function acoesDeQuem(t: Pick<TarefaDelegada, 'status' | 'tipo' | 'anexos' | 'criadaPor' | 'responsavel' | 'participantes'>, uid: string, agora: Date | string, conjuntoMexe: boolean): AcaoDaTarefa[] {
  const emConjunto = conjuntoMexe && !!t.participantes?.length && !pedeDocumentos(t) && !!uid && quemVe(t).includes(uid);
  if (!!uid && (t.responsavel.uid === uid || emConjunto)) return acoesDaTarefa(t, agora);
  const pausa = pausaDeQuemDelegou(t, uid, agora);
  return pausa ? [pausa] : [];
}

/** Quem recebeu abriu agora e ainda não estava marcada: gravar o visualizadaEm (quem delegou para si mesmo não conta). */
export const marcaVisualizada = (t: Pick<TarefaDelegada, 'responsavel' | 'criadaPor' | 'visualizadaEm'>, uid: string): boolean =>
  !!uid && t.responsavel.uid === uid && t.criadaPor.uid !== uid && !t.visualizadaEm;

/** O Visualizado para quem delegou: 'Visualizada 12/11 14:03' ou 'Ainda não visualizada' (para si mesmo, vazio). */
export function rotuloDaVisualizacao(t: Pick<TarefaDelegada, 'responsavel' | 'criadaPor' | 'visualizadaEm'>): string {
  if (t.responsavel.uid === t.criadaPor.uid) return '';
  const ms = Date.parse(t.visualizadaEm || '');
  if (!Number.isFinite(ms)) return 'Ainda não visualizada';
  const { meiaNoite, minuto } = noDiaDeBrasilia(ms);
  const dia = new Date(meiaNoite - FUSO_DE_BRASILIA * MIN);
  return 'Visualizada ' + String(dia.getUTCDate()).padStart(2, '0') + '/' + String(dia.getUTCMonth() + 1).padStart(2, '0') + ' ' + hhmm(minuto);
}

/** '2h 35min', '40min', '0min'. */
export function duracaoParaTela(minutos: number): string {
  const h = Math.floor(minutos / 60), m = minutos % 60;
  return h ? h + 'h' + (m ? ' ' + m + 'min' : '') : m + 'min';
}
// ---------------------------------------------------------------------------------------------------------------------
// o histórico de cada mudança
// ---------------------------------------------------------------------------------------------------------------------

const clienteLimpo = (c: ClienteVinculado): ClienteVinculado => ({ codigo: c.codigo ?? null, nome: limparTexto(c.nome) });
const nomeDoCliente = (c: ClienteVinculado) => (c.codigo != null ? c.codigo + ' · ' : '') + c.nome;
const mesmoCliente = (a: ClienteVinculado, b: ClienteVinculado) => a.codigo === b.codigo && a.nome === b.nome;
const mesmosClientes = (a: readonly ClienteVinculado[], b: readonly ClienteVinculado[]) => a.length === b.length && a.every((c, i) => mesmoCliente(c, b[i]));

/** A linha do histórico de uma mudança de status: o que os botões fazem tem nome próprio. */
function linhaDoStatus(de: Status, para: Status): string {
  if (para === 'concluida') return 'Concluiu a tarefa';
  if (para === 'pausada') return 'Pausou a tarefa';
  if (para === 'andamento' && de === 'pendente') return 'Iniciou a tarefa';
  if (para === 'andamento' && de === 'pausada') return 'Retomou a tarefa';
  return 'Mudou o status de ' + rotuloDoStatus(de) + ' para ' + rotuloDoStatus(para);
}

/** Junta as linhas novas no histórico, guardando só as últimas MAIOR_HISTORICO. */
export function noHistorico(historico: readonly Nota[], novas: readonly Nota[]): Nota[] {
  const junto = [...historico, ...novas];
  return junto.length > MAIOR_HISTORICO ? junto.slice(junto.length - MAIOR_HISTORICO) : junto;
}

/** As linhas do histórico de uma tarefa nova: criou e, se for para outra pessoa, delegou. */
export function historicoDaCriacao(t: Pick<TarefaDelegada, 'criadaPor' | 'responsavel'>, em: string): Nota[] {
  const por = t.criadaPor.nome;
  const linhas: Nota[] = [{ por, em, texto: 'Criou a tarefa' }];
  if (t.responsavel.uid !== t.criadaPor.uid) linhas.push({ por, em, texto: 'Delegou para ' + t.responsavel.nome });
  return linhas;
}

/** O que mudou entre a tarefa e o rascunho salvo, uma linha por mudança (vazio = nada mudou); detalhado = o checklist item por item. */
export function historicoDaMudanca(antes: TarefaDelegada, r: Rascunho, por: string, em: string, detalhado = false): Nota[] {
  const linhas: string[] = [];
  const titulo = limparTexto(r.titulo);
  if (titulo !== antes.titulo) linhas.push('Mudou o título para "' + titulo + '"');
  if (limparTexto(r.descricao) !== antes.descricao) {
    const doChecklist = detalhado ? mudancasDoChecklist(antes.descricao, limparTexto(r.descricao)) : [];
    linhas.push(...doChecklist);
    // o texto livre mudou (ou mudou o checklist de um jeito que não tem linha própria)
    if (!doChecklist.length || separarChecklist(limparTexto(r.descricao)).texto.trim() !== separarChecklist(antes.descricao).texto.trim()) linhas.push('Mudou a descrição');
  }
  const clientes = r.clientes.map(clienteLimpo);
  const sairam = antes.clientes.filter(c => !clientes.some(x => mesmoCliente(x, c)));
  const entraram = clientes.filter(c => !antes.clientes.some(x => mesmoCliente(x, c)));
  if (sairam.length === 1 && entraram.length === 1 && clientes.length === 1) linhas.push('Trocou o cliente de ' + nomeDoCliente(sairam[0]) + ' para ' + nomeDoCliente(entraram[0]));
  else {
    for (const c of sairam) linhas.push('Tirou o cliente ' + nomeDoCliente(c));
    for (const c of entraram) linhas.push('Vinculou o cliente ' + nomeDoCliente(c));
  }
  if (r.responsavel && r.responsavel.uid !== antes.responsavel.uid) linhas.push('Delegou de ' + antes.responsavel.nome + ' para ' + r.responsavel.nome);
  if (r.entrega !== undefined && r.entrega !== (antes.entrega ?? '')) {
    if (r.entrega === 'enviada') linhas.push(ENVIOU_OS_DOCUMENTOS);
    if (r.entrega === 'contestada') linhas.push(CONTESTOU_OS_DOCUMENTOS);
  }
  // confirmar (Em andamento) é uma linha só; concluir direto, sem ter confirmado, são as duas
  const confirmaAgora = r.status !== antes.status && (r.status === 'concluida' || r.status === 'andamento') && enviaDocumentos(antes) && !recebimentoConfirmado(antes);
  if (confirmaAgora) linhas.push(CONFIRMOU_O_RECEBIMENTO);
  if (r.status !== antes.status && r.status === 'concluida' && requerDocumentos(antes) && antes.entrega === 'enviada') linhas.push('Conferiu: veio tudo');
  if (r.status !== antes.status && !(confirmaAgora && r.status === 'andamento')) linhas.push(linhaDoStatus(antes.status, r.status));
  if (r.prioridade !== antes.prioridade) linhas.push('Mudou a prioridade de ' + rotuloDaPrioridade(antes.prioridade) + ' para ' + rotuloDaPrioridade(r.prioridade));
  if (r.prazo !== antes.prazo || r.prazoHora !== antes.prazoHora) {
    if (!antes.prazo) linhas.push('Pôs o prazo ' + prazoComHora(r));
    else if (!r.prazo) linhas.push('Tirou o prazo ' + prazoComHora(antes));
    else linhas.push('Mudou o prazo de ' + prazoComHora(antes) + ' para ' + prazoComHora(r));
  }
  if (r.participantes) {
    const eram = antes.participantes || [], ficam = participantesLimpos(r.participantes, antes.criadaPor.uid);
    for (const p of eram) if (!ficam.some(x => x.uid === p.uid)) linhas.push('Tirou ' + p.nome + ' da tarefa em conjunto');
    for (const p of ficam) if (!eram.some(x => x.uid === p.uid)) linhas.push('Marcou ' + p.nome + ' na tarefa em conjunto');
  }
  return linhas.map(texto => ({ por, em, texto }));
}

export const historicoDoAnexo = (acao: 'anexou' | 'tirou', nome: string, por: string, em: string): Nota =>
  ({ por, em, texto: (acao === 'anexou' ? 'Anexou o arquivo ' : 'Tirou o arquivo ') + nome });
export const historicoDoParecer = (por: string, em: string): Nota => ({ por, em, texto: 'Escreveu um parecer' });

/** quanto antes de concluir a observação ainda é o retorno (a tela grava as duas em seguida; a folga é para a internet lenta) */
const FOLGA_DO_RETORNO = 2 * 60_000;
/** Uma mensagem da conversa da tarefa; retorno = o que quem concluiu escreveu no "Mais algo que Fulano deva saber?". */
export interface MensagemDaTarefa extends Nota { retorno: boolean }

/**
 * A conversa da tarefa, da mais velha para a mais nova (Vitor, 30/12/2026: "o que fulano precisa saber, coloque na parte da tarefa
 * concluida e nas notificacoes"; "nao tem o chat, nem o retorno"). O retorno é reconhecido pelo histórico (o parecer de quem
 * concluiu, escrito logo antes da conclusão que vale), então as tarefas já concluídas também mostram; reaberta, nada é retorno.
 */
export function conversaDaTarefa(t: Pick<TarefaDelegada, 'pareceres' | 'historico' | 'status'>): MensagemDaTarefa[] {
  const conclusao = t.status !== 'concluida' ? undefined : [...t.historico].reverse().find(h => /^Concluiu |^Mudou o status de .+ para Concluída$/.test(h.texto));
  const fim = conclusao ? Date.parse(conclusao.em) : NaN;
  const retorno = conclusao && [...t.pareceres].reverse().find(p => !p.tipo && p.por === conclusao.por && Date.parse(p.em) <= fim && fim - Date.parse(p.em) <= FOLGA_DO_RETORNO);
  return t.pareceres.map(p => ({ ...p, retorno: p === retorno })).sort((a, b) => a.em.localeCompare(b.em));
}

// ---------------------------------------------------------------------------------------------------------------------
// cobrar (13/11/2026: "Adiciona um icone de sino, nas tarefas delegadas, para meio que 'Cobrar' a tarefa e cobrar atualizacoes,
// o usuario cobrado vai ter o botao, 'Responder cobranca'"). A cobrança e a resposta vão nos pareceres (o campo que o banco já
// aceita), marcadas pelo tipo; a cobrança fica aberta até a resposta de quem faz.
// ---------------------------------------------------------------------------------------------------------------------

/** o texto da cobrança quando quem cobra não escreve nada */
export const TEXTO_DA_COBRANCA = 'Como está esta tarefa? Me passa uma atualização, por favor.';

/** A cobrança ainda sem resposta (a última cobrança depois da última resposta), ou null. */
export function cobrancaAberta(t: Pick<TarefaDelegada, 'pareceres'>): Nota | null {
  for (let i = t.pareceres.length - 1; i >= 0; i--) {
    const p = t.pareceres[i];
    if (p.tipo === 'resposta') return null;
    if (p.tipo === 'cobranca') return p;
  }
  return null;
}

/** A última resposta a uma cobrança (para quem cobrou ver), se ela é a mais nova das duas; null sem resposta ou com cobrança nova. */
export function ultimaResposta(t: Pick<TarefaDelegada, 'pareceres'>): Nota | null {
  for (let i = t.pareceres.length - 1; i >= 0; i--) {
    const p = t.pareceres[i];
    if (p.tipo === 'cobranca') return null;
    if (p.tipo === 'resposta') return p;
  }
  return null;
}

/** Quem delegou cobra: só a tarefa em aberto, delegada a outra pessoa, e sem outra cobrança esperando resposta. */
export function podeCobrar(t: Pick<TarefaDelegada, 'criadaPor' | 'responsavel' | 'status' | 'pareceres'>, uid: string): boolean {
  return !!uid && t.criadaPor.uid === uid && t.responsavel.uid !== uid && emAberto(t) && !cobrancaAberta(t);
}

/** Quem faz a tarefa tem uma cobrança para responder. */
export function deveResponderCobranca(t: Pick<TarefaDelegada, 'responsavel' | 'pareceres'>, uid: string): boolean {
  return !!uid && t.responsavel.uid === uid && !!cobrancaAberta(t);
}

/** O que impede de cobrar ('' = pode). */
export function problemaDaCobranca(t: Pick<TarefaDelegada, 'criadaPor' | 'responsavel' | 'status' | 'pareceres'>, uid: string, texto = ''): string {
  if (t.criadaPor.uid !== uid) return 'Só quem delegou a tarefa cobra.';
  if (t.responsavel.uid === uid) return 'A tarefa está com você mesmo.';
  if (!emAberto(t)) return 'A tarefa já foi encerrada.';
  if (cobrancaAberta(t)) return 'Já tem uma cobrança esperando a resposta.';
  if (limparTexto(texto).length > MAIOR_PARECER) return 'A cobrança passou de ' + MAIOR_PARECER + ' caracteres.';
  if (t.pareceres.length >= MAIS_PARECERES) return 'A tarefa chegou ao limite de ' + MAIS_PARECERES + ' pareceres.';
  return '';
}

/** O que impede de responder ('' = pode). */
export function problemaDaResposta(t: Pick<TarefaDelegada, 'responsavel' | 'pareceres'>, uid: string, texto: string): string {
  if (t.responsavel.uid !== uid) return 'Só quem faz a tarefa responde à cobrança.';
  if (!cobrancaAberta(t)) return 'Não tem cobrança esperando resposta.';
  const x = limparTexto(texto);
  if (!x) return 'Escreva a resposta: como está a tarefa.';
  if (x.length > MAIOR_PARECER) return 'A resposta passou de ' + MAIOR_PARECER + ' caracteres.';
  if (t.pareceres.length >= MAIS_PARECERES) return 'A tarefa chegou ao limite de ' + MAIS_PARECERES + ' pareceres.';
  return '';
}

/** As atualizações de uma tarefa feitas por outra pessoa: quem, quando foi a última e o que fez. */
export interface AtualizacaoDaTarefa { tarefa: TarefaDelegada; por: string; pessoa: Pessoa | null; em: string; textos: string[] }

/** por quantos dias a atualização fica nas Notificações */
export const DIAS_DA_ATUALIZACAO = 7;
// o que já tem a sua notificação (a tarefa nova e a cobrança)
const FORA_DAS_ATUALIZACOES = /^(Criou a tarefa$|Delegou para |Cobrou uma atualização|Respondeu à cobrança|Pediu mais \d+ minutos|Deu ok na resposta)/;

/**
 * As atualizações das tarefas da pessoa (que ela criou, faz ou vê em conjunto) feitas pelos outros nos últimos dias (Vitor,
 * 11/12/2026: "notificar a pessoa sobre as atualizacoes daquela tarefa"): a última leva de cada tarefa, de quem mexeu por
 * último, a mais nova primeiro. O histórico só guarda o nome de quem fez: o da própria pessoa é o que a tarefa tem no uid dela.
 */
export function atualizacoesDasTarefas(lista: readonly TarefaDelegada[], uid: string, nome: string, agora: string, comNovas = false): AtualizacaoDaTarefa[] {
  if (!uid) return [];
  const desde = new Date(Date.parse(agora) - DIAS_DA_ATUALIZACAO * 864e5).toISOString();
  return lista.flatMap((t): AtualizacaoDaTarefa[] => {
    const pessoas = [t.criadaPor, t.responsavel, ...(t.participantes || [])];
    if (pedeDocumentos(t) || !pessoas.some(p => p.uid === uid)) return [];
    const meus = new Set([nome, ...pessoas.filter(p => p.uid === uid).map(p => p.nome)]);
    // comNovas: a tarefa nova que outra pessoa me passou também entra (antes era só o aviso que passa na tela; 16/12/2026)
    const nova = (texto: string) => comNovas && t.criadaPor.uid !== uid && /^(Criou a tarefa$|Delegou para )/.test(texto);
    const dosOutros = t.historico.filter(h => h.em >= desde && !meus.has(h.por) && (nova(h.texto) || !FORA_DAS_ATUALIZACOES.test(h.texto)));
    const ultima = dosOutros[dosOutros.length - 1];
    if (!ultima) return [];
    // a leva: o que a mesma pessoa fez no mesmo dia
    const leva = dosOutros.filter(h => h.por === ultima.por && h.em.slice(0, 10) === ultima.em.slice(0, 10));
    const textos = [...new Set(leva.map(h => h.texto).reverse())];
    return [{ tarefa: t, por: ultima.por, pessoa: pessoas.find(p => p.nome === ultima.por) || null, em: ultima.em, textos }];
  }).sort((a, b) => b.em.localeCompare(a.em));
}

/** por quantos dias a atualização ainda vira aviso na tela e no computador (a linha do sino fica mais) */
export const DIAS_DO_AVISO_DA_ATUALIZACAO = 3;
// só o sino: marcar, desmarcar, incluir e tirar itens do checklist (sai um a um, enquanto a pessoa trabalha)
const SO_NO_SINO = /^(Marcou (?!.+ na tarefa em conjunto$)|Desmarcou|Incluiu |Tirou (?!o (arquivo|link|prazo|cliente) |.+ da tarefa em conjunto$))/;

/**
 * As mudanças das tarefas da pessoa, feitas pelos outros, que viram aviso na tela e no computador (22/12/2026), cada linha do
 * histórico, a mais nova primeiro. Fica de fora o que já tem aviso próprio (a cobrança, a tarefa nova ou passada para a pessoa e
 * ela ter entrado na tarefa em conjunto), o que nasceu com a tarefa ou é de antes de a pessoa entrar nela, e o checklist, que fica
 * só no sino. A tarefa que volta para a pessoa (ela criou ou já fez) avisa aqui: o aviso da tarefa nova não repete.
 */
export function novidadesDasTarefas(lista: readonly TarefaDelegada[], uid: string, nome: string, agora: string): { tarefa: TarefaDelegada; nota: Nota }[] {
  if (!uid) return [];
  const desde = new Date(Date.parse(agora) - DIAS_DO_AVISO_DA_ATUALIZACAO * 864e5).toISOString();
  return lista.flatMap(t => {
    const pessoas = [t.criadaPor, t.responsavel, ...(t.participantes || [])];
    if (pedeDocumentos(t) || !pessoas.some(p => p.uid === uid)) return [];
    const meus = new Set([nome, ...pessoas.filter(p => p.uid === uid).map(p => p.nome)]);
    const nomes = [...meus];
    const passou = (texto: string) => texto.startsWith('Delegou de ') && nomes.some(n => texto.endsWith(' para ' + n));
    const marcou = (texto: string) => nomes.some(n => texto === 'Marcou ' + n + ' na tarefa em conjunto');
    const criei = t.criadaPor.uid === uid;
    const jaFiz = criei || t.historico.some(h => nomes.some(n => h.texto.startsWith('Delegou de ' + n + ' para ')));
    // quem criou vê a tarefa desde sempre; os outros, desde que ela passou para eles ou que foram marcados
    const entrada = criei ? '' : t.historico.filter(h => passou(h.texto) || marcou(h.texto)).map(h => h.em).sort().at(-1) || '';
    return t.historico.filter(h => h.em >= desde && h.em !== t.criadaEm && !meus.has(h.por)
      && (passou(h.texto) ? jaFiz && h.em >= entrada : h.em > entrada && !marcou(h.texto))
      && !FORA_DAS_ATUALIZACOES.test(h.texto) && !h.texto.startsWith('Tarefa em conjunto com ') && !SO_NO_SINO.test(h.texto)).map(nota => ({ tarefa: t, nota }));
  }).sort((a, b) => b.nota.em.localeCompare(a.nota.em));
}

/** Uma cobrança que a pessoa recebeu (as Notificações do Início; 16/11/2026): a tarefa, quem cobrou, quando e se ainda espera a resposta. */
export interface CobrancaRecebida { tarefa: TarefaDelegada; nota: Nota; aberta: boolean }

/**
 * As cobranças das tarefas que a pessoa faz, a mais nova primeiro (16/11/2026: "faça aparecer em notificações que houve uma
 * cobrança"); aberta = a última cobrança da tarefa, ainda sem resposta.
 */
export function cobrancasRecebidas(lista: readonly TarefaDelegada[], uid: string): CobrancaRecebida[] {
  if (!uid) return [];
  return lista.filter(t => t.responsavel.uid === uid && t.criadaPor.uid !== uid).flatMap(t => {
    const aberta = cobrancaAberta(t);
    return t.pareceres.filter(p => p.tipo === 'cobranca').map(nota => ({ tarefa: t, nota, aberta: nota === aberta }));
  }).sort((a, b) => b.nota.em.localeCompare(a.nota.em));
}

/** por quantos dias a cobrança e o que voltou dela ficam no sino (o histórico antigo não entra todo de uma vez; 22/12/2026) */
export const DIAS_DA_COBRANCA = 7;
const desdeDaCobranca = (agora: string) => new Date(Date.parse(agora) - DIAS_DA_COBRANCA * 864e5).toISOString();

/** As cobranças recebidas dos últimos dias, para o sino; a da tarefa já encerrada não espera mais a resposta. */
export function cobrancasNoSino(lista: readonly TarefaDelegada[], uid: string, agora: string): CobrancaRecebida[] {
  const desde = desdeDaCobranca(agora);
  return cobrancasRecebidas(lista, uid).filter(c => c.nota.em >= desde).map(c => ({ ...c, aberta: c.aberta && emAberto(c.tarefa) }));
}

/** O que voltou das cobranças da pessoa nos últimos dias (a resposta e o pedido de mais tempo), para o sino. */
export function retornosNoSino(lista: readonly TarefaDelegada[], uid: string, agora: string): { tarefa: TarefaDelegada; nota: Nota }[] {
  const desde = desdeDaCobranca(agora);
  return retornosDasCobrancas(lista, uid).filter(c => c.nota.em >= desde);
}

// ---------------------------------------------------------------------------------------------------------------------
// o lembrete do prazo (Vitor, 10/12/2026): quantos minutos antes; chegou a hora, aparece nas Notificações de quem faz a tarefa
// (e de quem criou, quando é a mesma pessoa) até ela ser concluída ou cancelada. O prazo sem hora conta às 18:00.

/**
 * O lembrete na hora exata do prazo (Vitor, 14/12/2026: "coloca a opcao de 5 minutos antes e na hora"). O 0 já quer dizer "sem
 * lembrete" (e a regra do banco só aceita de 0 a 43200), então a hora exata é gravada como este número reservado, que conta 0
 * minuto antes.
 */
export const LEMBRETE_NA_HORA = 43200;
/** Os minutos antes do prazo de verdade (o "na hora" conta 0). */
export const minutosDoLembrete = (min: number): number => (min === LEMBRETE_NA_HORA ? 0 : min);
/** Os minutos de um lembrete de verdade: inteiros, até o maior que o banco aceita (o 0 é sem lembrete). */
export const lembreteValido = (v: unknown): v is number => Number.isInteger(v) && Number(v) > 0 && Number(v) <= LEMBRETE_NA_HORA;
/** As escolhas do "Adicionar lembrete", em minutos antes do prazo (como no Google Agenda: na hora, 5, 10, 30 minutos…). */
export const LEMBRETES: readonly { min: number; rotulo: string }[] = [
  { min: LEMBRETE_NA_HORA, rotulo: 'Na hora do prazo' }, { min: 5, rotulo: '5 minutos antes' }, { min: 10, rotulo: '10 minutos antes' }, { min: 30, rotulo: '30 minutos antes' }, { min: 60, rotulo: '1 hora antes' },
  { min: 120, rotulo: '2 horas antes' }, { min: 1440, rotulo: '1 dia antes' }, { min: 2880, rotulo: '2 dias antes' },
];
export const rotuloDoLembrete = (min: number): string => LEMBRETES.find(x => x.min === min)?.rotulo || min + ' minutos antes';
/** O prazo sem hora conta às 18:00 (o fim do expediente). */
export const HORA_DO_PRAZO_SEM_HORA = '18:00';

/** Quando o lembrete toca, 'aaaa-mm-ddThh:mm' (hora local), ou '' sem prazo ou sem lembrete. */
export function horaDoLembrete(t: Pick<TarefaDelegada, 'prazo' | 'prazoHora' | 'lembreteMin'>): string {
  if (!t.prazo || !lembreteValido(t.lembreteMin)) return '';
  const [a, m, d] = t.prazo.split('-').map(Number);
  const [h, mi] = (t.prazoHora || HORA_DO_PRAZO_SEM_HORA).split(':').map(Number);
  const x = new Date(a, m - 1, d, h, mi - minutosDoLembrete(t.lembreteMin));
  if (Number.isNaN(x.getTime())) return '';
  const dois = (n: number) => String(n).padStart(2, '0');
  return x.getFullYear() + '-' + dois(x.getMonth() + 1) + '-' + dois(x.getDate()) + 'T' + dois(x.getHours()) + ':' + dois(x.getMinutes());
}

/** Quando toca o próximo lembrete da pessoa (agora e a resposta = 'aaaa-mm-ddThh:mm', hora local), ou '' sem nenhum pela frente. */
export function proximoLembrete(lista: readonly TarefaDelegada[], uid: string, agora: string): string {
  if (!uid) return '';
  return lista.filter(t => t.responsavel.uid === uid && emAberto(t)).map(horaDoLembrete).filter(em => em > agora).sort()[0] || '';
}

/** Os lembretes que já tocaram para a pessoa (agora = 'aaaa-mm-ddThh:mm', hora local): as tarefas dela ainda abertas. */
export function lembretesQueTocaram(lista: readonly TarefaDelegada[], uid: string, agora: string): { tarefa: TarefaDelegada; em: string }[] {
  if (!uid) return [];
  return lista.filter(t => t.responsavel.uid === uid && t.status !== 'concluida' && t.status !== 'cancelada')
    .map(t => ({ tarefa: t, em: horaDoLembrete(t) }))
    .filter(x => x.em && x.em <= agora)
    .sort((a, b) => b.em.localeCompare(a.em));
}

// ---------------------------------------------------------------------------------------------------------------------
// mais tempo para responder (16/11/2026: "assim que cobrar, não deixa o usuario sair enquanto nao responder a cobrança, faça
// uma bela popup. Deixa com a opção 'Mais 5 minutos, + 10minutos'… E para quem cobrou aparece que o usuario pediu + 5 +10
// minutos..., mas que tenha uma justificativa escrita"). O adiamento também vai nos pareceres (tipo 'adiamento', com os
// minutos e a justificativa no texto): a cobrança continua aberta, e a janela volta quando o tempo acaba.
// ---------------------------------------------------------------------------------------------------------------------

/** as opções de mais tempo, em minutos */
export const MINUTOS_DE_ADIAMENTO = [5, 10] as const;

/** O último pedido de mais tempo depois da cobrança aberta, ou null. */
export function adiamentoDaCobranca(t: Pick<TarefaDelegada, 'pareceres'>): Nota | null {
  for (let i = t.pareceres.length - 1; i >= 0; i--) {
    const p = t.pareceres[i];
    if (p.tipo === 'adiamento') return cobrancaAberta(t) ? p : null;
    if (p.tipo === 'cobranca' || p.tipo === 'resposta') return null;
  }
  return null;
}

/** Até quando a cobrança aberta está adiada (ISO), ou '' (sem adiamento). */
export function cobrancaAdiadaAte(t: Pick<TarefaDelegada, 'pareceres'>): string {
  const a = adiamentoDaCobranca(t);
  const em = a ? Date.parse(a.em) : NaN;
  return a && Number.isFinite(em) ? new Date(em + (a.minutos || 0) * 60_000).toISOString() : '';
}

/** A janela da cobrança aparece para quem faz: cobrança aberta e sem mais tempo correndo. */
export function deveMostrarCobranca(t: Pick<TarefaDelegada, 'responsavel' | 'pareceres'>, uid: string, agora: Date): boolean {
  if (!deveResponderCobranca(t, uid)) return false;
  const ate = cobrancaAdiadaAte(t);
  return !ate || Date.parse(ate) <= agora.getTime();
}

/** O que impede de pedir mais tempo ('' = pode). */
export function problemaDoAdiamento(t: Pick<TarefaDelegada, 'responsavel' | 'pareceres'>, uid: string, minutos: number, justificativa: string, agora = new Date()): string {
  if (t.responsavel.uid !== uid) return 'Só quem faz a tarefa pede mais tempo.';
  if (!cobrancaAberta(t)) return 'Não tem cobrança esperando resposta.';
  if (!(MINUTOS_DE_ADIAMENTO as readonly number[]).includes(minutos)) return 'Escolha mais 5 ou mais 10 minutos.';
  const ate = cobrancaAdiadaAte(t);
  if (ate && Date.parse(ate) > agora.getTime()) return 'O tempo pedido ainda não acabou.';
  const x = limparTexto(justificativa);
  if (!x) return 'Escreva a justificativa: por que precisa de mais tempo.';
  if (x.length > MAIOR_PARECER) return 'A justificativa passou de ' + MAIOR_PARECER + ' caracteres.';
  if (t.pareceres.length >= MAIS_PARECERES) return 'A tarefa chegou ao limite de ' + MAIS_PARECERES + ' pareceres.';
  return '';
}

/** O pedido de mais tempo (a justificativa no texto). */
export const notaDoAdiamento = (minutos: number, justificativa: string, por: string, em: string): Nota => ({ por, em, texto: limparTexto(justificativa), tipo: 'adiamento', minutos });
export const historicoDoAdiamento = (por: string, em: string, minutos: number): Nota => ({ por, em, texto: 'Pediu mais ' + minutos + ' minutos para responder à cobrança' });

/**
 * O andamento da última cobrança, na ordem: a cobrança, os pedidos de mais tempo e a resposta (quem cobrou vê na tarefa;
 * 16/11/2026). Vazio sem cobrança.
 */
export function andamentoDaCobranca(t: Pick<TarefaDelegada, 'pareceres'>): Nota[] {
  for (let i = t.pareceres.length - 1; i >= 0; i--) {
    if (t.pareceres[i].tipo === 'cobranca') return t.pareceres.slice(i).filter(p => p.tipo === 'cobranca' || p.tipo === 'adiamento' || p.tipo === 'resposta' || p.tipo === 'ciente');
  }
  return [];
}

/** O texto de um passo da cobrança para a tela ("Fulano pediu mais 10 minutos: …", "Fulano respondeu: …"). */
export function textoDoPassoDaCobranca(n: Nota): string {
  if (n.tipo === 'adiamento') return n.por + ' pediu mais ' + (n.minutos || 0) + ' minutos: ' + n.texto;
  if (n.tipo === 'resposta') return n.por + ' respondeu: ' + n.texto;
  if (n.tipo === 'ciente') return n.por + ' viu a resposta e deu ok';
  return n.por + ' cobrou uma atualização: ' + n.texto;
}

/**
 * O que quem cobrou recebe de volta (as Notificações do Início; 16/11/2026): os pedidos de mais tempo e as respostas das
 * tarefas que a pessoa delegou, o mais novo primeiro.
 */
export function retornosDasCobrancas(lista: readonly TarefaDelegada[], uid: string): { tarefa: TarefaDelegada; nota: Nota }[] {
  if (!uid) return [];
  return lista.filter(t => t.criadaPor.uid === uid && t.responsavel.uid !== uid)
    .flatMap(t => t.pareceres.filter(p => p.tipo === 'adiamento' || p.tipo === 'resposta').map(nota => ({ tarefa: t, nota })))
    .sort((a, b) => b.nota.em.localeCompare(a.nota.em));
}

// o ok na resposta (Vitor, 24/11/2026: "Coloca alguma coisa para [quem respondeu] saber que eu vi e dei um ok na resposta da cobrança e que
// ela fique informada disso"): quem cobrou dá o ok depois da resposta; vai nos pareceres (tipo 'ciente'), sem mudar a regra.

/** O ok de quem cobrou na última resposta, ou null (sem resposta, sem ok, ou com cobrança nova depois). */
export function okDaResposta(t: Pick<TarefaDelegada, 'pareceres'>): Nota | null {
  for (let i = t.pareceres.length - 1; i >= 0; i--) {
    const p = t.pareceres[i];
    if (p.tipo === 'ciente') return p;
    if (p.tipo === 'resposta' || p.tipo === 'cobranca') return null;
  }
  return null;
}

/** Quem cobrou dá o ok: a tarefa que delegou, com a resposta ainda sem ok. */
export function podeDarOk(t: Pick<TarefaDelegada, 'criadaPor' | 'responsavel' | 'pareceres'>, uid: string): boolean {
  return !!uid && t.criadaPor.uid === uid && t.responsavel.uid !== uid && !!ultimaResposta(t) && !okDaResposta(t) && t.pareceres.length < MAIS_PARECERES;
}

export const notaDoOk = (por: string, em: string): Nota => ({ por, em, texto: 'Viu a resposta e deu ok', tipo: 'ciente' });
export const historicoDoOk = (por: string, em: string): Nota => ({ por, em, texto: 'Deu ok na resposta da cobrança' });

/** Os oks que a pessoa recebeu nas respostas dela (as Notificações do Início), o mais novo primeiro. */
export function oksRecebidos(lista: readonly TarefaDelegada[], uid: string): { tarefa: TarefaDelegada; nota: Nota }[] {
  if (!uid) return [];
  return lista.filter(t => t.responsavel.uid === uid && t.criadaPor.uid !== uid)
    .flatMap(t => t.pareceres.filter(p => p.tipo === 'ciente').map(nota => ({ tarefa: t, nota })))
    .sort((a, b) => b.nota.em.localeCompare(a.nota.em));
}

/** O que aparece ao passar o mouse no Cobrada (quando = a data e a hora já escritas para a tela). */
export const dicaDaCobranca = (n: Pick<Nota, 'por'>, quando: string) => n.por + ' cobrou uma atualização em ' + quando + '. Abra a tarefa e responda.';

/** A cobrança (o texto escrito, ou o de sempre). */
export const notaDaCobranca = (texto: string, por: string, em: string): Nota => ({ por, em, texto: limparTexto(texto) || TEXTO_DA_COBRANCA, tipo: 'cobranca' });
/** A resposta de quem faz. */
export const notaDaResposta = (texto: string, por: string, em: string): Nota => ({ por, em, texto: limparTexto(texto), tipo: 'resposta' });
export const historicoDaCobranca = (por: string, em: string, quem: string): Nota => ({ por, em, texto: 'Cobrou uma atualização de ' + quem });
export const historicoDaRespostaDaCobranca = (por: string, em: string): Nota => ({ por, em, texto: 'Respondeu à cobrança' });

/** A tarefa com a cobrança (ou a resposta) e a linha do histórico (o repositório em memória e os testes). */
export function comCobranca<T extends TarefaDelegada>(t: T, nota: Nota, linha: Nota): T {
  return { ...t, pareceres: [...t.pareceres, nota], historico: noHistorico(t.historico, [linha]), atualizadaEm: nota.em };
}

// ---------------------------------------------------------------------------------------------------------------------
// criar e mudar
// ---------------------------------------------------------------------------------------------------------------------

export function rascunhoVazio(responsavel: Pessoa | null): Rascunho {
  return { titulo: '', descricao: '', clientes: [], prioridade: 'normal', prazo: '', prazoHora: '', status: 'pendente', responsavel };
}

export function rascunhoDe(t: TarefaDelegada): Rascunho {
  return { titulo: t.titulo, descricao: t.descricao, clientes: t.clientes, prioridade: t.prioridade, prazo: t.prazo, prazoHora: t.prazoHora, status: t.status, responsavel: t.responsavel,
    ...(t.participantes?.length ? { participantes: t.participantes } : {}), ...(t.lembreteMin ? { lembreteMin: t.lembreteMin } : {}) };
}

/** O rascunho mudou alguma coisa da tarefa? */
export const mudouAlgo = (t: TarefaDelegada, r: Rascunho): boolean => historicoDaMudanca(t, r, '', '').length > 0;


/** Os clientes para gravar e o primeiro deles no campo de antes. */
const comOsClientes = (lista: readonly ClienteVinculado[]) => { const clientes = lista.map(clienteLimpo); return { clientes, cliente: clientes[0] || null }; };

/** A tarefa nova, pronta para gravar (o rascunho já passou por problemaDaTarefa). */
export function nova(r: Rascunho, o: { id: string; numero: number; por: Pessoa; em: string }): TarefaDelegada {
  const responsavel = r.responsavel || o.por;
  const base = { criadaPor: o.por, responsavel };
  return {
    id: o.id, numero: o.numero, titulo: limparTexto(r.titulo), descricao: limparTexto(r.descricao), ...comOsClientes(r.clientes),
    prioridade: r.prioridade, prazo: r.prazo, prazoHora: r.prazoHora, status: r.status, ...base,
    criadaEm: o.em, concluidaEm: r.status === 'concluida' ? o.em : '', atualizadaEm: o.em,
    // a que nasce em andamento ("Já estava fazendo") já leva o Iniciou: o tempo trabalhado conta dali (12/11/2026)
    pareceres: [], historico: [...historicoDaCriacao(base, o.em), ...(r.status === 'andamento' ? [{ por: o.por.nome, em: o.em, texto: 'Iniciou a tarefa' }] : [])], anexos: [],
    ...(r.etapaDelegada ? { etapaDelegada: r.etapaDelegada } : {}),
    ...(r.tipo === 'documentos' || r.tipo === 'envio' ? { tipo: r.tipo } : {}),
    ...(r.recorrencia ? { recorrencia: r.recorrencia } : {}),
    ...(r.lembreteMin && r.prazo ? { lembreteMin: r.lembreteMin } : {}),
  };
}

/**
 * As tarefas em conjunto em aberto desta empresa e período (a rota e o período do executor): a canceladas não entram; as
 * concluídas, sim (a etapa continua da pessoa, para ela rever). A delegada antes de estender o período vale no estendido.
 */
export function tarefasEmConjunto<T extends Pick<TarefaDelegada, 'status' | 'etapaDelegada'>>(lista: readonly T[], rota: string, periodo: string): T[] {
  return lista.filter(x => !!x.etapaDelegada?.conjunto && x.etapaDelegada.rota === rota && mesmoPeriodoDaTarefa(x.etapaDelegada.periodo, periodo) && x.status !== 'cancelada');
}

/** As etapas que estão com a pessoa na tarefa em conjunto (vazio: ela não recebeu nenhuma e vê a empresa inteira). */
export function etapasDaPessoaEmConjunto(lista: readonly Pick<TarefaDelegada, 'status' | 'etapaDelegada' | 'responsavel'>[], rota: string, periodo: string, uid: string): string[] {
  if (!uid) return [];
  return [...new Set(tarefasEmConjunto(lista, rota, periodo).filter(x => x.responsavel.uid === uid).map(x => x.etapaDelegada!.etapa))];
}

/** A conta está no que foi delegado? */
export const contaNaDelegacao = (e: EtapaDelegada, codigo: string): boolean => e.todas || e.contas.some(c => c.codigo === codigo);

/** A linha do histórico da conta marcada (ou desmarcada) como feita. */
export const historicoDaContaFeita = (conta: ContaDelegada, feita: boolean, por: string, em: string): Nota => ({ por, em, texto: (feita ? 'Marcou como feita: ' : 'Desmarcou: ') + conta.codigo + ' ' + conta.nome });

/** A tarefa com a conta marcada (ou desmarcada) como feita. */
export function comContaFeita(t: TarefaDelegada, conta: ContaDelegada, feita: boolean, por: string, em: string): TarefaDelegada {
  if (!t.etapaDelegada) return t;
  const resto = t.etapaDelegada.feitas.filter(c => c !== conta.codigo);
  return { ...t, etapaDelegada: { ...t.etapaDelegada, feitas: feita ? [...resto, conta.codigo] : resto }, atualizadaEm: em, historico: noHistorico(t.historico, [historicoDaContaFeita(conta, feita, por, em)]) };
}

/**
 * A tarefa com o rascunho salvo: os campos novos, o histórico do que mudou e a data de conclusão (concluiu agora: hoje;
 * saiu de concluída: limpa). Sem mudança, a mesma tarefa.
 */
export function mudar(antes: TarefaDelegada, r: Rascunho, por: Pessoa, em: string, detalhado = false): TarefaDelegada {
  const linhas = historicoDaMudanca(antes, r, por.nome, em, detalhado);
  if (!linhas.length) return antes;
  const concluidaEm = r.status === 'concluida' ? (antes.status === 'concluida' ? antes.concluidaEm : em) : '';
  return {
    ...antes, titulo: limparTexto(r.titulo), descricao: limparTexto(r.descricao), ...comOsClientes(r.clientes),
    prioridade: r.prioridade, prazo: r.prazo, prazoHora: r.prazoHora, status: r.status, responsavel: r.responsavel || antes.responsavel,
    concluidaEm, atualizadaEm: em, historico: noHistorico(antes.historico, linhas),
    ...(r.entrega !== undefined && r.entrega !== (antes.entrega ?? '') ? { entrega: r.entrega } : {}),
    ...(r.participantes && !mesmasPessoas(r.participantes, antes.participantes) ? { participantes: participantesLimpos(r.participantes, antes.criadaPor.uid) } : {}),
    ...(r.lembreteMin !== undefined && (r.lembreteMin || 0) !== (antes.lembreteMin || 0) ? { lembreteMin: r.lembreteMin || 0 } : {}),
  };
}

// gravar só o que a pessoa mudou (30/10/2026, revisão dos dados): o formulário parava de seguir o banco quando a pessoa
// mexia nele, e o Salvar regravava todos os campos do rascunho; o status ou o responsável que outra pessoa tinha mudado
// nesse meio-tempo voltavam ao que era, e o histórico punha a volta no nome de quem salvou

/** O que a pessoa mudou no formulário: só os campos do rascunho diferentes do que ela abriu (vazio = nada). */
export function mudancasDoRascunho(inicial: Rascunho, r: Rascunho): Partial<Rascunho> {
  const m: Partial<Rascunho> = {};
  if (limparTexto(r.titulo) !== limparTexto(inicial.titulo)) m.titulo = r.titulo;
  if (limparTexto(r.descricao) !== limparTexto(inicial.descricao)) m.descricao = r.descricao;
  if (!mesmosClientes(inicial.clientes.map(clienteLimpo), r.clientes.map(clienteLimpo))) m.clientes = r.clientes;
  if (r.prioridade !== inicial.prioridade) m.prioridade = r.prioridade;
  if (r.prazo !== inicial.prazo) m.prazo = r.prazo;
  if (r.prazoHora !== inicial.prazoHora) m.prazoHora = r.prazoHora;
  if (r.status !== inicial.status) m.status = r.status;
  if ((r.responsavel?.uid || '') !== (inicial.responsavel?.uid || '')) m.responsavel = r.responsavel;
  if (!mesmasPessoas(r.participantes, inicial.participantes)) m.participantes = r.participantes || [];
  if ((r.lembreteMin || 0) !== (inicial.lembreteMin || 0)) m.lembreteMin = r.lembreteMin || 0;
  return m;
}

/** O rascunho da tarefa como está agora com as mudanças da pessoa por cima (o resto fica como está no banco). */
export const comMudancas = (t: TarefaDelegada, m: Partial<Rascunho>): Rascunho => ({ ...rascunhoDe(t), ...m });

/**
 * As mudanças com a descrição junta com a do banco (30/12/2026): partida é a descrição de quando a pessoa começou a mexer. O que
 * outra pessoa marcou no checklist nesse meio-tempo fica (juntarDescricoes). Sem a partida ou sem mexer na descrição, as mesmas.
 */
export const comDescricaoJunta = (t: Pick<TarefaDelegada, 'descricao'>, m: Partial<Rascunho>, partida?: string): Partial<Rascunho> =>
  (m.descricao === undefined || partida === undefined ? m : { ...m, descricao: juntarDescricoes(partida, m.descricao, t.descricao) });

const CAMPOS_DA_MUDANCA = ['titulo', 'descricao', 'cliente', 'clientes', 'prioridade', 'prazo', 'prazoHora', 'status', 'responsavel', 'concluidaEm', 'entrega', 'participantes'] as const;
export type CampoDaMudanca = typeof CAMPOS_DA_MUDANCA[number];

/**
 * A gravação das mudanças da pessoa sobre a tarefa como está no banco agora: os campos que mudam de fato (só os que a
 * pessoa mexeu, e a data de conclusão quando o status muda), as linhas do histórico só desses campos e a tarefa já mudada.
 * Sem mudança (a pessoa voltou atrás, ou outra pessoa já tinha feito o mesmo), nada a gravar: linhas vazias.
 */
export function gravacaoDasMudancas(antes: TarefaDelegada, m: Partial<Rascunho>, por: Pessoa, em: string, detalhado = false): {
  campos: Partial<Pick<TarefaDelegada, CampoDaMudanca>>; linhas: Nota[]; tarefa: TarefaDelegada;
} {
  const r = comMudancas(antes, m);
  // quem está na tarefa em conjunto, só quem criou muda (a regra do banco também confere)
  if (por.uid !== antes.criadaPor.uid) delete r.participantes;
  const linhas = historicoDaMudanca(antes, r, por.nome, em, detalhado);
  const tarefa = mudar(antes, r, por, em, detalhado);
  const campos: Record<string, unknown> = {};
  for (const k of CAMPOS_DA_MUDANCA) if (JSON.stringify(tarefa[k]) !== JSON.stringify(antes[k])) campos[k] = tarefa[k];
  return { campos: campos as Partial<Pick<TarefaDelegada, CampoDaMudanca>>, linhas, tarefa };
}

export function comParecer(t: TarefaDelegada, texto: string, por: string, em: string): TarefaDelegada {
  return { ...t, pareceres: [...t.pareceres, { por, em, texto: limparTexto(texto) }], historico: noHistorico(t.historico, [historicoDoParecer(por, em)]), atualizadaEm: em };
}

export function comAnexos(t: TarefaDelegada, anexos: readonly Anexo[], por: string, em: string): TarefaDelegada {
  if (!anexos.length) return t;
  return { ...t, anexos: [...t.anexos, ...anexos], historico: noHistorico(t.historico, anexos.map(a => historicoDoAnexo('anexou', a.nome, por, em))), atualizadaEm: em };
}

/** Até quantos links e o maior endereço. */
export const MAIS_LINKS = 20;
export const MAIOR_LINK_DA_TAREFA = 500;

/** O que impede de fixar o link ('' quando pode): só http(s), sem repetir e até MAIS_LINKS. */
export function problemaDoLink(url: string, atuais: readonly Pick<LinkDaTarefa, 'url'>[] = []): string {
  const u = url.trim();
  if (!u) return 'Cole o link.';
  if (u.length > MAIOR_LINK_DA_TAREFA) return 'O link passou de ' + MAIOR_LINK_DA_TAREFA + ' caracteres.';
  try { const x = new URL(u); if (x.protocol !== 'https:' && x.protocol !== 'http:') return 'O link precisa começar com https://'; } catch { return 'O link precisa começar com https://'; }
  if (atuais.some(l => l.url === u)) return 'Este link já está na tarefa.';
  if (atuais.length >= MAIS_LINKS) return 'Até ' + MAIS_LINKS + ' links por tarefa.';
  return '';
}

/**
 * O link como vai para a tarefa: o colado sem o https:// (www.site.com.br/x) ganha o https:// (15/11/2026: "melhora a questao dos
 * links"); o resto fica como veio (o problemaDoLink diz se não serve).
 */
export function linkCompleto(texto: string): string {
  const u = texto.trim();
  if (!u || /^[a-z][a-z0-9+.-]*:/i.test(u) || /\s/.test(u) || !/^[^/]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(u)) return u;
  return 'https://' + u.replace(/^\/+/, '');
}

/** O nome curto do link na lista: o site sem o www e o caminho (sem o https://, a consulta e a barra do fim). */
export function rotuloDoLink(url: string): string {
  try {
    const x = new URL(url);
    const caminho = decodeURIComponent(x.pathname).replace(/\/+$/, '');
    return x.hostname.replace(/^www\./, '') + caminho;
  } catch { return url; }
}

export const historicoDoLink = (acao: 'fixou' | 'tirou', url: string, por: string, em: string): Nota => ({ por, em, texto: (acao === 'fixou' ? 'Fixou o link ' : 'Tirou o link ') + url });

export function comLink(t: TarefaDelegada, url: string, por: string, em: string): TarefaDelegada {
  const u = url.trim();
  return { ...t, links: [...(t.links || []), { url: u, por, em }], historico: noHistorico(t.historico, [historicoDoLink('fixou', u, por, em)]), atualizadaEm: em };
}

export function semLink(t: TarefaDelegada, url: string, por: string, em: string): TarefaDelegada {
  if (!(t.links || []).some(l => l.url === url)) return t;
  return { ...t, links: (t.links || []).filter(l => l.url !== url), historico: noHistorico(t.historico, [historicoDoLink('tirou', url, por, em)]), atualizadaEm: em };
}

export function semAnexo(t: TarefaDelegada, anexoId: string, por: string, em: string): TarefaDelegada {
  const a = t.anexos.find(x => x.id === anexoId);
  if (!a) return t;
  return { ...t, anexos: t.anexos.filter(x => x.id !== anexoId), historico: noHistorico(t.historico, [historicoDoAnexo('tirou', a.nome, por, em)]), atualizadaEm: em };
}

/** As pessoas da tarefa (quem criou e o responsável, sem repetir): o banco busca por elas. */
export const pessoasDaTarefa = (t: Pick<TarefaDelegada, 'criadaPor' | 'responsavel'>): string[] => [...new Set([t.criadaPor.uid, t.responsavel.uid])];

// ---------------------------------------------------------------------------------------------------------------------
// a tarefa em conjunto (08/12/2026): quem criou marca outras pessoas para ver
// ---------------------------------------------------------------------------------------------------------------------
// ao lado da nova e da pessoasDaTarefa, sem mexer nelas: os robôs usam as duas (robo/gerado) e nunca criam tarefa em conjunto

const mesmasPessoas = (a: readonly Pessoa[] = [], b: readonly Pessoa[] = []): boolean => a.length === b.length && a.every(p => b.some(x => x.uid === p.uid));

/** Os marcados para gravar: pelo uid, sem repetir, sem quem criou (já vê) e sem os que vierem em tirar. */
export function participantesLimpos(lista: readonly Pessoa[], ...tirar: string[]): Pessoa[] {
  return lista.filter((p, i) => !!p.uid && !tirar.includes(p.uid) && lista.findIndex(x => x.uid === p.uid) === i).map(p => ({ uid: p.uid, nome: p.nome }));
}

/** A pessoa só vê a tarefa (foi marcada, e não é quem criou nem o responsável)? */
export const soVe = (t: Pick<TarefaDelegada, 'criadaPor' | 'responsavel' | 'participantes'>, uid: string): boolean =>
  !!uid && t.criadaPor.uid !== uid && t.responsavel.uid !== uid && !!t.participantes?.some(p => p.uid === uid);

/** Todos os que veem a tarefa (quem criou, o responsável e os marcados): o campo pessoas do banco. */
export const quemVe = (t: Pick<TarefaDelegada, 'criadaPor' | 'responsavel' | 'participantes'>): string[] =>
  [...new Set([...pessoasDaTarefa(t), ...(t.participantes || []).map(p => p.uid)])];

/** A tarefa nova com os marcados da tarefa em conjunto (sem ninguém marcado, a tarefa de sempre). */
export function novaComParticipantes(r: Rascunho, o: { id: string; numero: number; por: Pessoa; em: string }): TarefaDelegada {
  const t = nova(r, o);
  const participantes = participantesLimpos(r.participantes || [], t.criadaPor.uid, t.responsavel.uid);
  if (!participantes.length) return t;
  return { ...t, participantes, historico: [...t.historico, { por: o.por.nome, em: o.em, texto: 'Tarefa em conjunto com ' + participantes.map(p => p.nome).join(', ') }] };
}

/** O selo Em conjunto da lista, ao passar o mouse: todos os que veem ('' = não é em conjunto). */
export function dicaDoConjunto(t: Pick<TarefaDelegada, 'criadaPor' | 'responsavel' | 'participantes'>): string {
  if (!t.participantes?.length) return '';
  const todos = [t.criadaPor, t.responsavel, ...t.participantes];
  return 'Tarefa em conjunto: ' + todos.filter((p, i) => todos.findIndex(x => x.uid === p.uid) === i).map(p => p.nome).join(', ');
}

// ---------------------------------------------------------------------------------------------------------------------
// ler do banco
// ---------------------------------------------------------------------------------------------------------------------

const texto = (v: unknown) => (v == null ? '' : String(v));
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null);
const lerPessoa = (v: unknown): Pessoa => { const p = obj(v); return { uid: texto(p?.uid), nome: texto(p?.nome) }; };
// o tipo da cobrança e da resposta vem junto (16/11/2026: "O cobrar atualizacoes tbm não ta funcionando": a leitura jogava o
// tipo fora, a cobrança gravava no banco e voltava como parecer comum, sem o Cobrada nem o Responder cobrança)
const lerNotas = (v: unknown): Nota[] => (Array.isArray(v) ? v.map(obj).filter((x): x is Record<string, unknown> => !!x)
  .map(x => ({
    por: texto(x.por), em: texto(x.em), texto: texto(x.texto), ...(x.tipo === 'cobranca' || x.tipo === 'resposta' || x.tipo === 'adiamento' || x.tipo === 'ciente' ? { tipo: x.tipo } : {}),
    ...(x.tipo === 'adiamento' && Number.isInteger(x.minutos) && Number(x.minutos) > 0 && Number(x.minutos) <= 60 ? { minutos: Number(x.minutos) } : {}),
  })) : []);

/** O documento do banco como tarefa (o que falta ou veio torto fica no padrão, sem quebrar a lista). */
const REPETE = ['diaria', 'semanal', 'quinzenal', 'mensal', 'anual'];
function lerRecorrencia(v: unknown): Recorrencia | null {
  const r = v && typeof v === 'object' ? v as Record<string, unknown> : null;
  if (!r || !REPETE.includes(String(r.repete)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(r.ancora)) || !(Number(r.dia) >= 1 && Number(r.dia) <= 31)) return null;
  const vezes = Number(r.vezes), n = Number(r.n);
  const conta = Number.isInteger(vezes) && vezes >= 1 ? { vezes, n: Number.isInteger(n) && n >= 1 ? n : 1 } : {};
  const serie = typeof r.serie === 'string' && r.serie ? { serie: r.serie } : {};
  return { repete: r.repete as Recorrencia['repete'], ancora: String(r.ancora), dia: Number(r.dia), ...conta, ...serie };
}

export function lerTarefa(id: string, x: Record<string, unknown>): TarefaDelegada {
  const lerCliente = (v: unknown): ClienteVinculado | null => {
    const c = obj(v);
    return c && texto(c.nome) ? { codigo: c.codigo == null || c.codigo === '' || !Number.isFinite(Number(c.codigo)) ? null : Number(c.codigo), nome: texto(c.nome) } : null;
  };
  const cliente = lerCliente(x.cliente);
  // a tarefa de antes só tem o campo cliente
  const clientes = Array.isArray(x.clientes) && x.clientes.length ? x.clientes.map(lerCliente).filter((c): c is ClienteVinculado => !!c) : cliente ? [cliente] : [];
  const anexos = Array.isArray(x.anexos) ? x.anexos.map(obj).filter((a): a is Record<string, unknown> => !!a) : [];
  const participantes = Array.isArray(x.participantes) ? participantesLimpos(x.participantes.map(lerPessoa)) : [];
  const ed = obj(x.etapaDelegada);
  const lerContas = (v: unknown): ContaDelegada[] => (Array.isArray(v) ? v.map(obj).filter((c): c is Record<string, unknown> => !!c).map(c => ({ codigo: texto(c.codigo), nome: texto(c.nome) })) : []);
  const conjunto = ed?.conjunto === true;
  const etapaDelegada: EtapaDelegada | null = ed && (ed.etapa === 'clientes' || ed.etapa === 'fornecedores' || ed.etapa === 'dp' || (conjunto && typeof ed.etapa === 'string' && !!ed.etapa))
    ? { etapa: ed.etapa as string, rota: texto(ed.rota), periodo: texto(ed.periodo), todas: ed.todas === true, contas: lerContas(ed.contas), feitas: Array.isArray(ed.feitas) ? ed.feitas.map(texto) : [], ...(conjunto ? { conjunto: true as const } : {}) }
    : null;
  return {
    id, numero: Number(x.numero) || 0, titulo: texto(x.titulo), descricao: texto(x.descricao),
    cliente, clientes,
    prioridade: ehPrioridade(x.prioridade) ? x.prioridade : 'normal',
    prazo: typeof x.prazo === 'string' && prazoValido(x.prazo) ? x.prazo : '',
    prazoHora: typeof x.prazoHora === 'string' && horaValida(x.prazoHora) ? x.prazoHora : '',
    status: ehStatus(x.status) ? x.status : 'pendente',
    criadaPor: lerPessoa(x.criadaPor), responsavel: lerPessoa(x.responsavel),
    criadaEm: texto(x.criadaEm), concluidaEm: texto(x.concluidaEm), atualizadaEm: texto(x.atualizadaEm) || texto(x.criadaEm),
    pareceres: lerNotas(x.pareceres), historico: lerNotas(x.historico),
    anexos: anexos.map(a => ({ id: texto(a.id), nome: texto(a.nome), extensao: texto(a.extensao), tamanho: Number(a.tamanho) || 0, em: texto(a.em), por: texto(a.por), partes: Number(a.partes) || 0, ...(a.gzip === true ? { gzip: true as const } : {}),
      // o anexo no Drive (10/12/2026): sem pedaços no banco; o fileId que o robô respondeu e quando ele apagou (30 dias)
      ...(a.noDrive === true ? { noDrive: true as const } : {}), ...(a.fileId ? { fileId: texto(a.fileId) } : {}), ...(a.removidoEm ? { removidoEm: texto(a.removidoEm) } : {}) }))
      .filter(a => a.id && (a.partes > 0 || a.noDrive)),
    ...(Array.isArray(x.links) && x.links.length ? { links: x.links.map(obj).filter((l): l is Record<string, unknown> => !!l && !!texto(l.url)).map(l => ({ url: texto(l.url), por: texto(l.por), em: texto(l.em) })) } : {}),
    ...(etapaDelegada ? { etapaDelegada } : {}),
    ...(x.tipo === 'documentos' || x.tipo === 'envio' ? { tipo: x.tipo } : {}),
    ...(x.entrega === 'enviada' || x.entrega === 'contestada' || x.entrega === '' ? { entrega: x.entrega } : {}),
    ...(texto(x.visualizadaEm) ? { visualizadaEm: texto(x.visualizadaEm) } : {}),
    // a recorrência (18/11/2026)
    ...(lerRecorrencia(x.recorrencia) ? { recorrencia: lerRecorrencia(x.recorrencia)! } : {}),
    ...(participantes.length ? { participantes } : {}),
    // o lembrete do prazo (22/12/2026: era gravado e sumia aqui, e nunca tocava)
    ...(lembreteValido(x.lembreteMin) ? { lembreteMin: x.lembreteMin } : {}),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// exportar
// ---------------------------------------------------------------------------------------------------------------------

export const CABECALHO_DA_PLANILHA = ['Nº', 'Status', 'Título', 'Prioridade', 'Prazo', 'Cliente', 'Responsável', 'Delegada por', 'Criada em', 'Concluída em', 'Descrição'] as const;

// o dia em Brasília (31/10/2026: cortar o ISO, que é UTC, dava o dia seguinte para a tarefa criada ou concluída depois das 21h)
const dataDoIso = (iso: string) => (iso ? prazoParaTela(diaEmBrasilia(iso)) : '');

/** As linhas da planilha (o .xlsx e o .csv do Exportar), na ordem da lista. */
export function linhasDaPlanilha(lista: readonly TarefaDelegada[]): (string | number)[][] {
  return lista.map(t => [
    t.numero, rotuloDoStatus(t.status), t.titulo, rotuloDaPrioridade(t.prioridade), prazoComHora(t), t.clientes.map(nomeDoCliente).join(', '),
    t.responsavel.nome, t.criadaPor.nome, dataDoIso(t.criadaEm), dataDoIso(t.concluidaEm), t.descricao,
  ]);
}

/** Uma célula do CSV do escritório (separador ";"): entre aspas quando tem ; aspas ou quebra de linha. */
export function celulaDoCsv(v: string | number): string {
  const s = String(v);
  return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/**
 * A próxima de uma tarefa recorrente que foi concluída (18/11/2026): o mesmo título, os detalhes, os clientes, a prioridade, a hora
 * e quem faz; nasce pendente, com a âncora um período adiante e o prazo no próximo dia útil. null quando não é recorrente.
 */
export function rascunhoDaProxima(t: TarefaDelegada): Rascunho | null {
  if (!t.recorrencia) return null;
  const p = proximaOcorrencia(t.recorrencia);
  if (!p) return null;
  return {
    // o checklist volta desmarcado (28/12/2026)
    titulo: t.titulo, descricao: desmarcarTudo(t.descricao), clientes: t.clientes, prioridade: t.prioridade, prazo: p.prazo, prazoHora: t.prazoHora,
    // a série (a primeira tarefa dela) é o que reconhece a próxima, mesmo renomeada (28/12/2026)
    status: 'pendente', responsavel: t.responsavel, recorrencia: { ...p.recorrencia, serie: t.recorrencia.serie || t.id },
    ...(t.lembreteMin ? { lembreteMin: t.lembreteMin } : {}),
    // a próxima continua em conjunto com os mesmos
    ...(t.participantes?.length ? { participantes: t.participantes } : {}),
  };
}

/** título, quem faz, clientes e âncora: o que identifica a ocorrência sem série */
const chaveSemSerie = (t: TarefaDelegada, ancora: string) =>
  [t.titulo, t.responsavel.uid, t.clientes.map(c => c.codigo ?? c.nome).sort().join(','), ancora].join('|');

/** A próxima esperada de uma recorrente concluída: a chave (uma vez só por ela), o id fixo no banco e se ela já está na lista. */
export interface ProximaDaRecorrente { t: TarefaDelegada; r: Rascunho; chave: string; id?: string; jaTem: boolean }

/** As próximas das recorrentes concluídas de quem criou (minhas = as que a pessoa criou). */
export function proximasDasRecorrentes(minhas: readonly TarefaDelegada[]): ProximaDaRecorrente[] {
  const proximas = minhas.flatMap(t => {
    if (t.status !== 'concluida' || !t.recorrencia) return [];
    const r = rascunhoDaProxima(t);
    return r?.recorrencia ? [{ t, r, recorrencia: r.recorrencia }] : [];
  });
  // as próximas esperadas: a que é exatamente de uma série não vale para outra
  const esperadas = new Set(proximas.map(p => chaveSemSerie(p.t, p.recorrencia.ancora)));
  return proximas.map(({ t, r, recorrencia: { ancora, serie } }) => {
    const propria = t.recorrencia!.serie;
    const igual = chaveSemSerie(t, ancora);
    const jaTem = minhas.some(x => {
      if (x.recorrencia?.ancora !== ancora) return false;
      if (x.recorrencia.serie === serie) return true;
      const dela = chaveSemSerie(x, ancora);
      if (!propria && dela === igual) return true;
      if (x.recorrencia.serie) return false;
      // a de antes: igual, ou a de mesmo título que foi repassada (não é exatamente a de nenhuma outra)
      return dela === igual || (x.titulo === t.titulo && !esperadas.has(dela));
    });
    // o mesmo id em toda aba e aparelho (30/12/2026): a segunda gravação não vira outra tarefa. A regra dos anexos aceita até 60
    const id = 'rec-' + serie + '-' + ancora;
    return { t, r, chave: propria ? propria + '|' + ancora : igual, ...(/^[A-Za-z0-9_-]{1,60}$/.test(id) ? { id } : {}), jaTem };
  });
}

/**
 * O que acontece ao excluir uma recorrente (30/12/2026: a excluída voltava sozinha ao recarregar). renasce: uma anterior concluída a
 * criaria de novo, então ela fica Cancelada em vez de sair do banco. acaba: ela era a última da fila, e as próximas não nascem mais.
 */
export function aoExcluirRecorrente(t: TarefaDelegada, lista: readonly TarefaDelegada[]): { renasce: boolean; acaba: boolean } {
  if (!t.recorrencia) return { renasce: false, acaba: false };
  const outras = lista.filter(x => x.id !== t.id && x.criadaPor.uid === t.criadaPor.uid);
  const faltavam = new Set(proximasDasRecorrentes([...outras, t]).filter(p => !p.jaTem).map(p => p.t.id));
  const dela = proximasDasRecorrentes([...outras, { ...t, status: 'concluida' }]).find(p => p.t.id === t.id);
  // a repetida (duas da mesma vez): tirar uma não encerra, a outra segue
  const { ancora, serie } = t.recorrencia;
  const temIgual = outras.some(x => x.status !== 'cancelada' && x.recorrencia?.ancora === ancora
    && (serie || x.recorrencia.serie ? (serie || t.id) === (x.recorrencia.serie || x.id) : chaveSemSerie(x, ancora) === chaveSemSerie(t, ancora)));
  return {
    renasce: proximasDasRecorrentes(outras).some(p => !p.jaTem && !faltavam.has(p.t.id)),
    acaba: t.status !== 'cancelada' && !!dela && !dela.jaTem && !temIgual,
  };
}

/** A ocorrência seguinte de quem é pulada ("só esta", 30/12/2026): a mesma que nasceria se ela fosse concluída, com o mesmo id fixo. */
export const proximaAoPular = (t: TarefaDelegada): ProximaDaRecorrente | null => proximasDasRecorrentes([{ ...t, status: 'concluida' }])[0] || null;

// ---------------------------------------------------------------------------------------------------------------------
// os dados das delegadas por pessoa (23/11/2026)
// ---------------------------------------------------------------------------------------------------------------------
// "quero tambem uma opção de ver dados de tarefas delegadas por usuario, quanto tempo tá demorando, etc, dados uteis para mim".
// Só com o que a tarefa já guarda: criadaEm, visualizadaEm, o histórico (Iniciou, Pausou, Concluiu), concluidaEm, o prazo e os
// pareceres de cobrança e de mais tempo. Os tempos contam só o expediente (o mesmo relógio do cronômetro): a tarefa passada às
// 17:50 e vista às 7:10 do dia seguinte demorou 20 minutos, não 13 horas.

/** Os números de uma pessoa: o que está com ela agora e o que fez no período. As médias em minutos de expediente (null = sem caso). */
export interface DadosDaPessoa {
  pessoa: Pessoa;
  /** agora: em aberto (pendente, em andamento ou pausada), em andamento e com o prazo passado */
  abertas: number; emAndamento: number; atrasadas: number;
  /** no período: concluídas, e quantas delas tinham prazo e quantas passaram dele */
  concluidas: number; comPrazo: number; foraDoPrazo: number;
  /** as médias das tarefas passadas no período: da criação até abrir, até começar e até concluir */
  ateVer: number | null; ateIniciar: number | null; ateConcluir: number | null;
  /** o cronômetro: os minutos em andamento dentro do período */
  trabalhados: number;
  /** no período: as cobranças que recebeu, os pedidos de mais tempo e quantos minutos pediu */
  cobrancas: number; adiamentos: number; minutosPedidos: number;
  /** a em aberto parada há mais tempo (pendente ou pausada), desde o último movimento (ou a criação) */
  maisAntigaParada: { id: string; numero: number; titulo: string; desde: string } | null;
}

/** O dia e a hora de Brasília de um instante ISO ('aaaa-mm-dd', 'hh:mm'). */
function diaEHoraDeBrasilia(iso: string): { dia: string; hora: string } {
  const local = new Date(Date.parse(iso) + FUSO_DE_BRASILIA * MIN).toISOString();
  return { dia: local.slice(0, 10), hora: local.slice(11, 16) };
}

/** A concluída passou do prazo? (o dia depois do prazo; no dia, só se tem a hora e passou dela) */
export function concluidaForaDoPrazo(t: Pick<TarefaDelegada, 'status' | 'prazo' | 'prazoHora' | 'concluidaEm'>): boolean {
  if (t.status !== 'concluida' || !t.prazo || !t.concluidaEm || !Number.isFinite(Date.parse(t.concluidaEm))) return false;
  const c = diaEHoraDeBrasilia(t.concluidaEm);
  return c.dia > t.prazo || (c.dia === t.prazo && !!t.prazoHora && c.hora > t.prazoHora);
}

const media = (xs: readonly number[]): number | null => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null);
const expedienteEntre = (de: string, ate: string): number | null => {
  const a = Date.parse(de), b = Date.parse(ate);
  return Number.isFinite(a) && Number.isFinite(b) ? minutosDeExpediente(a, b) : null;
};

/**
 * Os dados de quem recebeu as tarefas que eu deleguei (uid), uma linha por pessoa, quem tem mais em aberto primeiro. desde = o
 * começo do período (ISO; '' = tudo). As canceladas e as que a pessoa passou para si mesma ficam de fora.
 */
export function dadosPorPessoa(lista: readonly TarefaDelegada[], uid: string, desde: string, agora: Date | string): DadosDaPessoa[] {
  const inicio = desde ? Date.parse(desde) : -Infinity;
  const noPeriodo = (iso: string | undefined) => !!iso && Date.parse(iso) >= inicio;
  const hoje = diaEHoraDeBrasilia(new Date(msDe(agora)).toISOString());
  const porPessoa = new Map<string, TarefaDelegada[]>();
  for (const t of lista) {
    if (t.criadaPor.uid !== uid || t.responsavel.uid === uid || t.status === 'cancelada') continue;
    porPessoa.set(t.responsavel.uid, [...(porPessoa.get(t.responsavel.uid) || []), t]);
  }
  const linhas: DadosDaPessoa[] = [];
  for (const tarefas of porPessoa.values()) {
    const abertas = tarefas.filter(emAberto);
    const concluidas = tarefas.filter(t => t.status === 'concluida' && noPeriodo(t.concluidaEm));
    const passadas = tarefas.filter(t => noPeriodo(t.criadaEm));
    const ver: number[] = [], iniciar: number[] = [], concluir: number[] = [];
    for (const t of passadas) {
      const v = t.visualizadaEm ? expedienteEntre(t.criadaEm, t.visualizadaEm) : null;
      if (v != null) ver.push(v);
      const comecou = trechosEmAndamento(t, agora)[0];
      if (comecou) iniciar.push(minutosDeExpediente(Date.parse(t.criadaEm), comecou.de));
      const c = t.status === 'concluida' && t.concluidaEm ? expedienteEntre(t.criadaEm, t.concluidaEm) : null;
      if (c != null) concluir.push(c);
    }
    const notas = tarefas.flatMap(t => t.pareceres.filter(p => noPeriodo(p.em)));
    const adiamentos = notas.filter(p => p.tipo === 'adiamento');
    let parada: DadosDaPessoa['maisAntigaParada'] = null;
    for (const t of abertas) {
      if (t.status === 'andamento') continue;
      const desdeQuando = ultimoMovimento(t)?.em || t.criadaEm;
      if (!parada || desdeQuando < parada.desde) parada = { id: t.id, numero: t.numero, titulo: t.titulo, desde: desdeQuando };
    }
    linhas.push({
      pessoa: tarefas[0].responsavel,
      abertas: abertas.length,
      emAndamento: abertas.filter(t => t.status === 'andamento').length,
      atrasadas: abertas.filter(t => atrasada(t, hoje.dia, hoje.hora)).length,
      concluidas: concluidas.length,
      comPrazo: concluidas.filter(t => !!t.prazo).length,
      foraDoPrazo: concluidas.filter(concluidaForaDoPrazo).length,
      ateVer: media(ver), ateIniciar: media(iniciar), ateConcluir: media(concluir),
      trabalhados: tarefas.reduce((s, t) => s + trechosEmAndamento(t, agora).reduce((m, x) => m + minutosDeExpediente(Math.max(x.de, inicio), x.ate), 0), 0),
      cobrancas: notas.filter(p => p.tipo === 'cobranca').length,
      adiamentos: adiamentos.length,
      minutosPedidos: adiamentos.reduce((s, p) => s + (p.minutos || 0), 0),
      maisAntigaParada: parada,
    });
  }
  return linhas.sort((a, b) => b.abertas - a.abertas || b.atrasadas - a.atrasadas || a.pessoa.nome.localeCompare(b.pessoa.nome, 'pt-BR'));
}

/** Os períodos do Por pessoa: os últimos 7, 30 e 90 dias, ou tudo. */
export const PERIODOS_DOS_DADOS = [
  { valor: '7', rotulo: 'Últimos 7 dias', dias: 7 },
  { valor: '30', rotulo: 'Últimos 30 dias', dias: 30 },
  { valor: '90', rotulo: 'Últimos 90 dias', dias: 90 },
  { valor: 'tudo', rotulo: 'Desde o começo', dias: 0 },
] as const;
export type PeriodoDosDados = (typeof PERIODOS_DOS_DADOS)[number]['valor'];

/** O começo do período (ISO), ou '' para tudo. */
export function inicioDoPeriodo(p: PeriodoDosDados, agora: Date | string): string {
  const dias = PERIODOS_DOS_DADOS.find(x => x.valor === p)?.dias || 0;
  return dias ? new Date(msDe(agora) - dias * 1440 * MIN).toISOString() : '';
}

/**
 * O título da tarefa que veio de uma etapa ("Fornecedores · 309 · EMPRESA LTDA · Janeiro a Setembro/2026") em partes, só para a tela
 * (23/11/2026: "Deixa mais bonitinho essa apresentacao, de empresa, periodo e tarefa"): o nome da etapa e o período; a empresa fica
 * na coluna Cliente. O que está gravado não muda; o título que não segue esse formato (editado à mão, por exemplo) fica inteiro.
 */
export function partesDoTitulo(t: Pick<TarefaDelegada, 'titulo' | 'etapaDelegada' | 'clientes'>): { titulo: string; periodo: string } {
  const inteiro = { titulo: t.titulo, periodo: '' };
  if (!t.etapaDelegada) return inteiro;
  const partes = t.titulo.split(' · ');
  if (partes.length < 3 || !partes[0].trim()) return inteiro;
  const empresa = partes.slice(1, -1).join(' · ');
  const c = t.clientes[0];
  if (c && empresa !== nomeDoCliente(c) && empresa !== c.nome) return inteiro;
  return { titulo: partes[0], periodo: partes[partes.length - 1] };
}

// ---------------------------------------------------------------------------------------------------------------------
// Outros colaboradores (Vitor, 24/11/2026: "os seniores, diretores e donos, conseguem ver as tarefas dos juniores e plenos …
// apenas visualizar, nada de alterar"): só a leitura; quem pode ver e de quem são as tarefas, pelo nível.
// ---------------------------------------------------------------------------------------------------------------------

type NivelDaPessoa = 'dono' | 'diretor' | 'senior' | 'pleno' | 'junior' | null | undefined;
/** o Sênior, o Diretor e o Dono veem as tarefas dos outros colaboradores */
export const veOutrosColaboradores = (nivel: NivelDaPessoa): boolean => nivel === 'senior' || nivel === 'diretor' || nivel === 'dono';
/** as tarefas que aparecem lá: as delegadas para um Júnior ou um Pleno */
export const colaboradorObservado = (nivel: NivelDaPessoa): boolean => nivel === 'junior' || nivel === 'pleno';

/** As tarefas dos colaboradores, por pessoa (a de mais tarefas em aberto primeiro), já na ordem do prazo. */
export function porColaborador(lista: readonly TarefaDelegada[], hoje: string, agora = ''): { pessoa: Pessoa; tarefas: TarefaDelegada[]; abertas: number; atrasadas: number }[] {
  const grupos = new Map<string, TarefaDelegada[]>();
  for (const t of lista) grupos.set(t.responsavel.uid, [...(grupos.get(t.responsavel.uid) || []), t]);
  return [...grupos.values()].map(ts => ({
    pessoa: ts[0].responsavel,
    tarefas: ordenar(ts, hoje, agora),
    abertas: ts.filter(t => t.status !== 'concluida' && t.status !== 'cancelada').length,
    atrasadas: ts.filter(t => atrasada(t, hoje, agora)).length,
  })).sort((a, b) => b.abertas - a.abertas || a.pessoa.nome.localeCompare(b.pessoa.nome, 'pt-BR'));
}
