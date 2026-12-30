// Mandar arquivos para a pasta "Claudio Secretario" do Drive, de onde a rotina de arquivamento (a do PC do escritório)
// tira na próxima rodada e põe nas pastas dos clientes. O navegador não fala com o Drive: o arquivo vai pelo banco do
// Entregas, em pedaços, e o robô da nuvem grava (scripts/envios-do-nads.js no Entregas):
//   enviosSecretario/{id}            { status: 'enviando' → 'pendente' → 'gravando' → 'pronto' | 'erro', nome, tamanho,
//                                      partes, competencia: 'AAAA-MM', cliente?, codigo?, criadoEm, criadoPor, criadoPorUid,
//                                      pasta? (onde ficou), nomeFinal?, erro? }
//   enviosSecretario/{id}/partes/{n} { dados: bytes }   (o robô apaga depois de gravar)
// Destino: Claudio Secretario/<competencia>/<cliente> (sem cliente: "Enviados pelo nads"), como o robô do Gmail faz.
import { semAcento } from './documentos';

/** Cada pedaço cabe folgado num documento do banco (limite de 1 MiB). */
export const TAMANHO_DA_PARTE = 900 * 1024;
/** Até quanto vai o arquivo lido inteiro na memória (o anexo de notificação, o arquivo para o cliente, o Mandei). */
export const MAX_ENVIO = 25 * 1024 * 1024;
/**
 * O "Enviar para o Claudio Secretário" da Tarefas › Drive. Em 30/12/2026 passou de 25 para 50 MB ("da pra aumentar um pouco isso
 * ai?") e, no mesmo dia, para 200 MB (o Vitor: "para caber tbm uns 200mb"): a tela lê o arquivo aos pedaços (nunca inteiro na
 * memória) e, acima de 50 MB, o robô junta no disco e sobe ao Drive em partes (robo/envios-do-nads.js, MAX_BYTES_GRANDE). O
 * mesmo número está na regra do banco (firebase/entregas/firestore.rules, enviosSecretario): mudar um é mudar os três.
 */
export const MAX_ENVIO_SECRETARIO = 200 * 1024 * 1024;
/** O envio direto do navegador ao Drive (robo/envio-direto.js): o arquivo não passa pelo banco. O mesmo limite está na regra e no robô. */
export const MAX_ENVIO_DIRETO = 10 * 1024 * 1024 * 1024;
/** Quantos arquivos por vez. */
export const MAX_ARQUIVOS_POR_ENVIO = 30;
export const PASTA_SEM_CLIENTE = 'Enviados pelo nads';

// ---------- o anexo das notificações no Drive (10/12/2026) ----------
// Vitor: "notificacoes que possuem anexo, sao armazenadas no drive e a cada 30 dias, e excluida"; "fica so o texto". O PDF do
// comunicado e o print da dúvida (Chamar na mesa) vão pelo mesmo envio (enviosSecretario, com anexoDe) para a pasta própria
// "Anexos do nads/AAAA-MM" (fora do Claudio Secretario: o arquivamento não mexe); o robô responde o fileId no documento da
// notificação e, depois de ANEXO_DURA_DIAS, manda o arquivo para a lixeira do Drive e marca a remoção. Fica só o texto.
export const PASTA_DOS_ANEXOS = 'Anexos do nads';
export const ANEXO_DURA_DIAS = 30;
export const ANEXO_REMOVIDO = 'Anexo removido depois de ' + ANEXO_DURA_DIAS + ' dias';
/** De qual notificação é o anexo: o comunicado (nadsAvisos) ou a dúvida da mesa (nadsMesa). */
/** de quem é o anexo: o comunicado, a dúvida da mesa ou a tarefa (anexo = o id do anexo na lista da tarefa) */
export interface AnexoDe { colecao: 'nadsAvisos' | 'nadsMesa' | 'nadsTarefasDelegadas'; id: string; anexo?: string }

export interface DestinoDoEnvio {
  /** 'AAAA-MM' */
  competencia: string;
  /** o nome do cliente (a pasta dentro do mês); vazio = "Enviados pelo nads" */
  cliente: string;
  /** o código do cliente (o robô usa o nome do cadastro do Entregas) */
  codigo: string;
  /** DAS/DAE lido do PDF (16/10/2026): o robô também põe a guia na Área do Cliente quando vêm os três */
  guia?: { guia: 'DAS' | 'DAE'; vencimento: string; valor: string };
}

export interface ArquivoParaEnviar { nome: string; bytes: Uint8Array }
/** O arquivo lido aos pedaços (o File do navegador pelo slice): o de 200 MB não cabe inteiro na memória da aba. */
export interface ArquivoAosPedacos { nome: string; tamanho: number; ler(inicio: number, fim: number): Promise<Uint8Array> }
export type ArquivoDoEnvio = ArquivoParaEnviar | ArquivoAosPedacos;

/** Qualquer arquivo do envio como leitura aos pedaços. */
export function aosPedacos(a: ArquivoDoEnvio): ArquivoAosPedacos {
  if ('ler' in a) return a;
  const { bytes } = a;
  return { nome: a.nome, tamanho: bytes.length, ler: (inicio, fim) => Promise.resolve(bytes.subarray(inicio, fim)) };
}

/** Em quantos pedaços o arquivo sobe. */
export const quantasPartes = (tamanho: number, parte = TAMANHO_DA_PARTE) => Math.ceil(Math.max(0, tamanho) / parte);

/** "37%" do que já subiu (nunca 100% antes da última parte). */
export function porcentoDoEnvio(enviadas: number, partes: number): string {
  if (!(partes > 0)) return '';
  return Math.min(enviadas >= partes ? 100 : 99, Math.floor((Math.max(0, enviadas) / partes) * 100)) + '%';
}
/** O arquivo do navegador (File), lido aos pedaços: um arquivo de GB não cabe na memória da aba. */
export interface ArquivoDoNavegador { name: string; size: number; slice(de: number, ate: number): Blob; arrayBuffer(): Promise<ArrayBuffer> }

export interface AndamentoDoEnvio {
  status: 'enviando' | 'pendente' | 'gravando' | 'pronto' | 'erro';
  /** partes já subidas (enquanto 'enviando') */
  enviadas?: number;
  partes?: number;
  /** o envio direto ao Drive: quanto já subiu (0 a 100) */
  porcento?: number;
  /** "2026-09/58 - TORNEARIA" (onde ficou) */
  pasta?: string;
  nomeFinal?: string;
  erro?: string;
  /** o imposto mandado ao cliente: a guia que o robô leu e, quando o cliente não recebeu, por quê (30/12/2026) */
  comoGuia?: string;
  vencimento?: string;
  valor?: number;
  soNoDrive?: string;
  /** o que conferir na guia que entrou: ficou ao lado de outra do mesmo mês, ou tomou o lugar dela (30/12/2026) */
  avisoDaGuia?: string;
}

/** 'AAAA-MM' da data. */
export function competenciaDe(d: Date): string {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

export const competenciaValida = (c: string) => /^20\d{2}-(0[1-9]|1[0-2])$/.test(c);

/** O nome como vai para o Drive (sem caminho e sem caractere que o Windows recusa), igual ao robô. */
export function nomeParaEnviar(nome: string): string {
  const base = String(nome || '').split(/[\\/]/).pop() || '';
  return base.replace(/[\\/:*?"<>|]/g, '_').trim().slice(0, 120) || 'arquivo';
}

/** "50 MB", "10 GB" */
export const tamanhoDoLimite = (max: number) => (max >= 1024 ** 3 ? max / 1024 ** 3 + ' GB' : max / 1024 ** 2 + ' MB');

/** O que impede de mandar este arquivo (ou '' quando pode). */
export function problemaDoArquivo(a: { nome: string; tamanho: number }, max = MAX_ENVIO): string {
  if (!a.tamanho) return 'está vazio';
  if (a.tamanho > max) return 'passa de ' + tamanhoDoLimite(max);
  return '';
}

/** Os pedaços do arquivo, na ordem. */
export function partesDoArquivo(bytes: Uint8Array, tamanho = TAMANHO_DA_PARTE): Uint8Array[] {
  const partes: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; i += tamanho) partes.push(bytes.subarray(i, Math.min(i + tamanho, bytes.length)));
  return partes;
}

/** O documento do envio conferido. */
export function andamentoDoEnvio(doc: Record<string, unknown> | null | undefined): AndamentoDoEnvio {
  const d = doc || {};
  const st = d.status;
  // 'conferir': o arquivo já subiu direto ao Drive e o robô confere
  const status = st === 'conferir' ? 'gravando' : st === 'pendente' || st === 'gravando' || st === 'pronto' || st === 'erro' ? st : 'enviando';
  const a: AndamentoDoEnvio = { status };
  if (typeof d.partes === 'number') a.partes = d.partes;
  if (d.pasta) a.pasta = String(d.pasta);
  if (d.nomeFinal) a.nomeFinal = String(d.nomeFinal);
  if (d.erro) a.erro = String(d.erro);
  if (d.comoGuia) a.comoGuia = String(d.comoGuia);
  if (d.guiaVencimento) a.vencimento = String(d.guiaVencimento);
  if (typeof d.guiaValor === 'number') a.valor = d.guiaValor;
  if (d.soNoDrive) a.soNoDrive = String(d.soNoDrive);
  if (d.avisoDaGuia) a.avisoDaGuia = String(d.avisoDaGuia);
  return a;
}

/** "Claudio Secretario › 2026-09 › 58 - TORNEARIA" para mostrar onde vai (ou foi). */
export function ondeVai(destino: Pick<DestinoDoEnvio, 'competencia' | 'cliente'>): string {
  return ['Claudio Secretario', destino.competencia, destino.cliente.trim() || PASTA_SEM_CLIENTE].join(' › ');
}

// ---------- "Ajudar o Claude" (Vitor, 10/11/2026): a pessoa indica os clientes e os meses dos arquivos ----------
// O cliente e o mês chegam ao arquivamento pela pasta do Claudio Secretario. Com um só, todos os arquivos vão para ele. Com
// vários, vale o que aparece no arquivo; sem um só que apareça, o arquivo vai como no automático e o Claude decide.

export interface ClienteDaAjuda { nome: string; cliente: string; codigo: string }

const palavrasDe = (s: string) => ' ' + semAcento(s).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
const semSufixo = (s: string) => s.replace(/ (ltda|me|epp|eireli|mei|s a|sa)(?= )/g, '').replace(/ +/g, ' ');

/** O único cliente da lista cujo nome aparece no texto (o nome contido no de outro achado não conta); senão, null. */
export function clienteNoTexto<T extends { nome: string }>(texto: string, clientes: readonly T[]): T | null {
  const t = semSufixo(palavrasDe(texto));
  const achados = clientes.map(c => ({ c, n: semSufixo(palavrasDe(c.nome)) })).filter(x => x.n.trim().length >= 4 && t.includes(x.n));
  const fora = achados.filter(x => !achados.some(y => y !== x && y.n.includes(x.n)));
  return fora.length === 1 ? fora[0].c : null;
}

/** O único mês da lista que aparece no texto (dd/mm/aaaa ou mm/aaaa); senão, null. */
export function mesNoTexto(texto: string, meses: readonly string[]): string | null {
  const vistos = new Set([...texto.matchAll(/(?<!\d)(0[1-9]|1[0-2])[/.-](20\d{2})(?!\d)/g)].map(m => m[2] + '-' + m[1]));
  const achados = meses.filter(m => vistos.has(m));
  return achados.length === 1 ? achados[0] : null;
}

/** Para onde vai um arquivo. texto: o nome e o conteúdo (só precisa com mais de um cliente ou mês). mesDaFila: o mês atual. */
export function destinoDaAjuda(texto: string, clientes: readonly ClienteDaAjuda[], meses: readonly string[], mesDaFila: string): DestinoDoEnvio {
  const cliente = clientes.length === 1 ? clientes[0] : clienteNoTexto(texto, clientes);
  const mes = meses.length === 1 ? meses[0] : mesNoTexto(texto, meses);
  return { competencia: mes || mesDaFila, cliente: cliente?.cliente || '', codigo: cliente?.codigo || '' };
}

/** "Claudio Secretario › o mês do arquivo › o cliente do arquivo" para mostrar antes de enviar. */
export function ondeVaiNaAjuda(clientes: readonly ClienteDaAjuda[], meses: readonly string[], mesDaFila: string): string {
  return ['Claudio Secretario', meses.length > 1 ? 'o mês do arquivo' : meses[0] || mesDaFila,
    clientes.length > 1 ? 'o cliente do arquivo' : clientes[0]?.cliente || PASTA_SEM_CLIENTE].join(' › ');
}

// ---------- Meus envios: o que já mandei e onde foi parar (01/10/2026) ----------
// Depois de cada rodada do arquivamento, o robô grava no envio o destino (enviosSecretario/{id}.arquivamento):
//   { situacao: 'arquivado' | 'nao_identificado' | 'duplicado', em, execucao, codigo?, cliente?, subpasta?, final?, motivo? }
// O envio fica 30 dias no banco.

export interface ArquivamentoDoEnvio {
  situacao: 'arquivado' | 'nao_identificado' | 'duplicado';
  em: string;
  codigo: string;
  cliente: string;
  /** "CONTÁBIL/EXTRATOS/2026/08" (dentro da pasta do cliente) */
  subpasta: string;
  /** o nome que o arquivo ganhou ("08-2026.pdf") */
  final: string;
  motivo: string;
}

export interface EnvioFeito {
  id: string;
  nome: string;
  criadoEm: string;
  status: AndamentoDoEnvio['status'];
  /** "2026-09/TORNEARIA" (no Claudio Secretario) */
  pasta: string;
  erro: string;
  arquivamento: ArquivamentoDoEnvio | null;
  /** o campo cliente e o código como a tela mandou (26/11/2026: o envio ao cliente, "@area-do-cliente/dp") */
  cliente?: string;
  codigo?: string;
  /** o envio ao cliente que o robô leu como guia ("DARF IRPJ"; 26/11/2026): foi para as Guias da Área do Cliente */
  comoGuia?: string;
  /** o imposto que o cliente não recebeu, e por quê (30/12/2026) */
  soNoDrive?: string;
  /** o que conferir na guia que entrou (30/12/2026) */
  avisoDaGuia?: string;
}

/** O pedido do envio direto que ainda sobe (aparece no andamento da tela) ou que foi pelo caminho antigo (outro documento): fora da lista. */
export const foraDosMeusEnvios = (d: Record<string, unknown>) => d.status === 'pedindo' || d.status === 'subindo' || d.status === 'pelobanco';

const txt = (v: unknown) => (v == null ? '' : String(v));

export function envioFeitoDoDocumento(id: string, d: Record<string, unknown>): EnvioFeito {
  const a = d.arquivamento && typeof d.arquivamento === 'object' ? (d.arquivamento as Record<string, unknown>) : null;
  const situacao = a && (a.situacao === 'arquivado' || a.situacao === 'nao_identificado' || a.situacao === 'duplicado') ? a.situacao : null;
  return {
    id, nome: txt(d.nomeFinal || d.nome), criadoEm: txt(d.criadoEm), status: andamentoDoEnvio(d).status, pasta: txt(d.pasta), erro: txt(d.erro),
    cliente: txt(d.cliente), codigo: txt(d.codigo), comoGuia: txt(d.comoGuia), ...(d.soNoDrive ? { soNoDrive: txt(d.soNoDrive) } : {}), ...(d.avisoDaGuia ? { avisoDaGuia: txt(d.avisoDaGuia) } : {}),
    arquivamento: a && situacao ? {
      situacao, em: txt(a.em), codigo: txt(a.codigo), cliente: txt(a.cliente), subpasta: txt(a.subpasta), final: txt(a.final), motivo: txt(a.motivo),
    } : null,
  };
}

/** Quanto tempo um envio pode ficar subindo sem ninguém mandar os pedaços antes de virar erro (a aba foi fechada no meio). */
export const SUBIDA_PARADA_MS = 15 * 60 * 1000;

export type StatusDoArquivo = 'arquivando' | 'arquivado' | 'erro';
export const ROTULO_DO_STATUS: Record<StatusDoArquivo, string> = { arquivando: 'Arquivando', arquivado: 'Arquivado', erro: 'Erro' };

/**
 * O arquivo em um dos três status do histórico do Drive (Vitor, 30/12/2026: "Arquivando, Arquivado, Erro"), com o detalhe em
 * palavras simples: a pasta onde ficou, ou o motivo do erro. O repetido conta como arquivado: já estava guardado.
 */
export function statusDoArquivo(e: EnvioFeito, agora: Date): { status: StatusDoArquivo; detalhe: string } {
  if (e.status === 'erro') return { status: 'erro', detalhe: e.erro || 'Não deu para enviar' };
  if (e.status === 'enviando' && agora.getTime() - Date.parse(e.criadoEm) > SUBIDA_PARADA_MS) return { status: 'erro', detalhe: 'Não terminou de subir' };
  const a = e.arquivamento;
  if (e.status !== 'pronto' || !a) return { status: 'arquivando', detalhe: e.status === 'enviando' ? 'Subindo' : e.status === 'pronto' ? 'Recebido, esperando a vez' : 'Recebido' };
  if (a.situacao === 'arquivado') return { status: 'arquivado', detalhe: [a.codigo + ' - ' + a.cliente, ...a.subpasta.split('/').filter(Boolean)].join(' › ') };
  if (a.situacao === 'duplicado') return { status: 'arquivado', detalhe: 'Já estava guardado' };
  return { status: 'erro', detalhe: 'Não deu para saber de qual cliente é' + (a.motivo ? ' (' + a.motivo + ')' : '') };
}

/** Como o envio está, em uma frase (e o tom: ok, esperando, atenção). */
export function situacaoDoEnvioFeito(e: EnvioFeito): { tom: 'ok' | 'espera' | 'aviso'; texto: string } {
  if (e.status === 'erro') return { tom: 'aviso', texto: 'Não foi: ' + (e.erro || 'erro') };
  if (e.status !== 'pronto') return { tom: 'espera', texto: e.status === 'gravando' ? 'O robô está gravando no Drive' : 'Na fila do robô' };
  const a = e.arquivamento;
  if (!a) return { tom: 'espera', texto: 'Em Claudio Secretario › ' + e.pasta.split('/').join(' › ') + ' — esperando a próxima rodada do arquivamento' };
  if (a.situacao === 'arquivado') return { tom: 'ok', texto: 'Arquivado em ' + [a.codigo + ' - ' + a.cliente, ...a.subpasta.split('/').filter(Boolean), a.final].join(' › ') };
  if (a.situacao === 'duplicado') return { tom: 'aviso', texto: 'O arquivamento achou igual já guardado' + (a.motivo ? ': ' + a.motivo : '') };
  return { tom: 'aviso', texto: 'O arquivamento não identificou o cliente' + (a.motivo ? ' (' + a.motivo + ')' : '') };
}
