// O "Enviar para a contabilidade" do Enviar documentos (30/12/2026: "depois dele upar os arquivos aparece o botao, enviar para
// contabilidade, isso fica registrado nas solicitacoes, alem da sona mandar uma confirmacao no whatsapp da pessoa"): o registro é um
// chamado de documento com este título e, embaixo, o que foi, uma linha por documento. A Área escreve, o nads e a Sona leem. Só a lógica.
import { MAIOR_TEXTO_DO_CHAMADO, type ChamadoDoCliente } from './chamados';

export interface DocumentoDoEnvio { documento: string; arquivos: number }
export interface EnvioDeDocumentos { /** 'mm/aaaa' */ mes: string; documentos: DocumentoDoEnvio[]; total: number }

const TITULO = /^Documentos de (\d{2}\/\d{4}) enviados$/;
const LINHA = /^(.+): (\d+) arquivos?$/;
const linha = (d: DocumentoDoEnvio) => d.documento + ': ' + d.arquivos + (d.arquivos === 1 ? ' arquivo' : ' arquivos');

/** `competencia` em 'aaaa-mm'. Os documentos do mês que têm arquivo, com quantos; se não couber tudo, o resto se junta no fim. */
export function textoDoEnvio(competencia: string, documentos: readonly DocumentoDoEnvio[]): string {
  const com = documentos.filter(d => d.arquivos > 0);
  let texto = 'Documentos de ' + competencia.slice(5, 7) + '/' + competencia.slice(0, 4) + ' enviados\n';
  for (const [i, d] of com.entries()) {
    const nova = '\n' + linha(d);
    if (texto.length + nova.length > MAIOR_TEXTO_DO_CHAMADO - 60) return texto + '\n' + linha({ documento: 'Outros documentos', arquivos: com.slice(i).reduce((s, x) => s + x.arquivos, 0) });
    texto += nova;
  }
  return texto;
}

/** O envio que textoDoEnvio escreveu; null = é outro pedido. */
export function envioDoTexto(texto: string): EnvioDeDocumentos | null {
  const [titulo = '', ...linhas] = String(texto || '').split('\n');
  const mes = TITULO.exec(titulo.trim())?.[1];
  if (!mes) return null;
  const documentos = linhas.flatMap(l => { const m = LINHA.exec(l.trim()); return m ? [{ documento: m[1], arquivos: Number(m[2]) }] : []; });
  return { mes, documentos, total: documentos.reduce((s, d) => s + d.arquivos, 0) };
}

export const ehEnvioDeDocumentos = (c: { tipo?: unknown; titulo?: unknown }): boolean => c.tipo === 'documento' && TITULO.test(String(c.titulo ?? '').trim());

/** Quantos arquivos do mês já foram registrados (o maior registro: cada um traz tudo o que o mês tinha). */
export function jaRegistrados(chamados: readonly Pick<ChamadoDoCliente, 'tipo' | 'mensagens'>[], competencia: string): number {
  const mes = competencia.slice(5, 7) + '/' + competencia.slice(0, 4);
  return Math.max(0, ...chamados.map(c => {
    const e = c.tipo === 'documento' ? envioDoTexto(c.mensagens.find(m => m.de === 'cliente')?.texto ?? '') : null;
    return e?.mes === mes ? e.total : 0;
  }));
}
