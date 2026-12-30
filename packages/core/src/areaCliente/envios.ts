// Os envios do cliente na Área do Cliente (Vitor, 16/10/2026): extratos, notas e comprovantes. O cliente só cria na
// caixa de entrada (areaClienteEnvios); o robô valida, guarda no Drive e apaga a caixa; o recibo volta em
// areasCliente/{token}/envios/{id} SÓ com o que sai daqui.

import type { LancamentoLido } from './relacaoDeDocumentos';

export type TipoDeEnvio = 'extrato' | 'nota' | 'comprovante' | 'outro';

export interface ReciboDeEnvio {
  id: string;
  nome: string;
  tipo: TipoDeEnvio;
  /** em bytes */
  tamanho: number;
  /** ISO */
  recebidoEm: string;
  /** o escritório recusou, com o motivo que o cliente vê (22/11/2026, Documentos do cliente) */
  recusa?: { motivo: string; em: string };
  /** a distribuição de lucro em dados, para o Corrigir abrir com o que foi mandado (30/12/2026) */
  distribuicao?: LancamentoLido[];
  /** o escritório conferiu e aprovou (27/11/2026: "nao tem botao de aprovar"; escolhido "Conferido e cliente vê") */
  aprovado?: { em: string };
}

/** O envio como o robô o guarda: com o caminho no Drive, a situação do processamento, erro e tentativas (nada disso sai). */
export interface EnvioInterno {
  id: string;
  nome: string;
  tipo: string;
  tamanho: number;
  recebidoEm: string;
  recusa?: { motivo?: unknown; em?: unknown } | null;
  aprovado?: { em?: unknown } | null;
  distribuicao?: LancamentoLido[];
}

export const TIPOS_DE_ENVIO: { valor: TipoDeEnvio; rotulo: string }[] = [
  { valor: 'extrato', rotulo: 'Extrato do banco' },
  { valor: 'nota', rotulo: 'Nota fiscal' },
  { valor: 'comprovante', rotulo: 'Comprovante' },
  { valor: 'outro', rotulo: 'Outro documento' },
];

export const EXTENSOES_ACEITAS = ['pdf', 'jpg', 'jpeg', 'png', 'xml', 'zip'];
/** o atributo accept do campo de arquivos */
export const ACEITAR_NO_CAMPO = EXTENSOES_ACEITAS.map(e => '.' + e).join(',');
/** o maior arquivo: 700 KB (716800 bytes), o mesmo limite das regras do banco (16/10/2026) */
export const MAIOR_ENVIO = 700 * 1024;
export const LIMITE_DO_ENVIO = '700 KB';
/** o tipo de cada extensão: o navegador às vezes manda o tipo vazio ou octet-stream, e a regra do banco recusa */
export const MIME_DO_ENVIO: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', xml: 'application/xml', zip: 'application/zip',
};

/** O mime pela extensão do nome; '' quando a extensão não é aceita. */
export function mimeDoEnvio(nome: string): string {
  return MIME_DO_ENVIO[(nome.split('.').pop() || '').toLowerCase()] ?? '';
}

const TIPOS = new Set<string>(TIPOS_DE_ENVIO.map(t => t.valor));

/** Confere um arquivo antes de mandar; devolve o erro em português, ou '' se está bom. */
export function erroDoEnvio(arquivo: { nome: string; tamanho: number }): string {
  const ext = (arquivo.nome.split('.').pop() || '').toLowerCase();
  if (!EXTENSOES_ACEITAS.includes(ext)) return arquivo.nome + ': só aceitamos PDF, JPG, PNG, XML e ZIP.';
  if (arquivo.tamanho <= 0) return arquivo.nome + ': o arquivo está vazio.';
  if (arquivo.tamanho > MAIOR_ENVIO) return arquivo.nome + ': passa de ' + LIMITE_DO_ENVIO + '. Mande um arquivo menor.';
  return '';
}

/** O recibo que o cliente vê: lista branca de campos. */
export function reciboDoEnvio(e: EnvioInterno): ReciboDeEnvio {
  const motivo = typeof e.recusa?.motivo === 'string' ? e.recusa.motivo.trim().slice(0, 300) : '';
  const em = typeof e.recusa?.em === 'string' ? e.recusa.em : '';
  // aprovado só vale sem recusa (a recusa é a última palavra)
  const aprovadoEm = !motivo && e.aprovado && typeof e.aprovado.em === 'string' ? e.aprovado.em : '';
  return { id: e.id, nome: e.nome, tipo: (TIPOS.has(e.tipo) ? e.tipo : 'outro') as TipoDeEnvio, tamanho: e.tamanho, recebidoEm: e.recebidoEm, ...(e.distribuicao?.length ? { distribuicao: e.distribuicao } : {}), ...(motivo ? { recusa: { motivo, em } } : {}), ...(aprovadoEm ? { aprovado: { em: aprovadoEm } } : {}) };
}

/** "2,3 MB", "480 KB". */
export function tamanhoLegivel(bytes: number): string {
  if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';
  return Math.max(1, Math.round(bytes / 1024)) + ' KB';
}
