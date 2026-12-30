// As regras do cofre que não são criptografia: a situação do certificado (vencido, vencendo, em dia) e o que fica às
// claras no documento de uma empresa.
import { cifrar, decifrar } from './cripto';
import type { AcessoTirado, ChaveDaPessoa, DocDoCofre, SegredosDaEmpresa } from './tipos';

export type SituacaoDoCertificado = 'sem' | 'vencido' | 'vence' | 'ok';

/** Quantos dias antes do vencimento o certificado já aparece como "vence". */
export const AVISO_DE_VENCIMENTO_DIAS = 30;

/** A situação do certificado pela validade (aaaa-mm-dd) e os dias que faltam (negativo = vencido há). */
export function situacaoDoCertificado(validade: string | undefined, hoje: Date): { situacao: SituacaoDoCertificado; dias: number | null } {
  if (!validade || !/^\d{4}-\d{2}-\d{2}$/.test(validade)) return { situacao: 'sem', dias: null };
  const [a, m, d] = validade.split('-').map(Number);
  const fim = Date.UTC(a, m - 1, d);
  const hj = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const dias = Math.round((fim - hj) / 86_400_000);
  return { situacao: dias < 0 ? 'vencido' : dias <= AVISO_DE_VENCIMENTO_DIAS ? 'vence' : 'ok', dias };
}

/** O que fica às claras no documento da empresa (não é segredo): se tem senha gov.br, certificado e a validade. */
export function metaDosSegredos(s: SegredosDaEmpresa): { temGov: boolean; temCertificado: boolean; validade?: string } {
  const temGov = !!(s.gov && (s.gov.login || s.gov.senha));
  const temCertificado = !!(s.certificado && s.certificado.arquivo);
  return { temGov, temCertificado, ...(temCertificado && s.certificado?.validade ? { validade: s.certificado.validade } : {}) };
}

/** o uid de quem é o login: o id da chave é o uid + '-' + o aparelho */
export const uidDoLogin = (id: string): string => (id.lastIndexOf('-') > 0 ? id.slice(0, id.lastIndexOf('-')) : id);

/** o documento da marca de acesso tirado, na mesma coleção das chaves (30/12/2026) */
export const idDoTirado = (alvo: string): string => 'tirado_' + alvo;

/** a marca que fecha este login: a da pessoa ou a dele; null = não foi tirado */
export function acessoTirado(login: string, tirados: readonly AcessoTirado[]): AcessoTirado | null {
  const uid = uidDoLogin(login);
  return tirados.find(t => (t.tirado === 'pessoa' ? t.alvo === uid : t.alvo === login)) || null;
}

/** cofreChaves traz as chaves e as marcas de acesso tirado; o que não é nenhum dos dois (sem a chave pública) fica de fora */
export function separarChaves(docs: readonly { id: string; dados: object }[]): { pessoas: ChaveDaPessoa[]; tirados: AcessoTirado[] } {
  const pessoas: ChaveDaPessoa[] = [], tirados: AcessoTirado[] = [];
  for (const { id, dados } of docs) {
    const d = dados as Partial<AcessoTirado & ChaveDaPessoa>;
    if (d.tirado && d.alvo && id === idDoTirado(d.alvo)) tirados.push(d as AcessoTirado);
    else if (d.publica) pessoas.push({ ...(d as ChaveDaPessoa), id });
  }
  return { pessoas, tirados };
}

/** "07/10/2026" de "2026-10-07". */
/**
 * O navegador e o sistema, do userAgent, em palavras: "Chrome no Windows", "Edge no Windows", "Safari no iPhone". O que
 * não reconhece fica de fora ("Windows", "Navegador desconhecido").
 */
export function navegadorDoUserAgent(ua: string): string {
  const u = String(ua || '');
  // a ordem importa: o Edge e o Opera também dizem "Chrome"; o Chrome também diz "Safari"
  const navegador = /Edg(e|A|iOS)?\//.test(u) ? 'Edge' : /OPR\/|Opera/.test(u) ? 'Opera' : /Firefox\/|FxiOS\//.test(u) ? 'Firefox'
    : /SamsungBrowser\//.test(u) ? 'Samsung Internet' : /Chrome\/|CriOS\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : '';
  const sistema = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows'
    : /Mac OS X|Macintosh/.test(u) ? 'Mac' : /CrOS/.test(u) ? 'Chromebook' : /Linux/.test(u) ? 'Linux' : '';
  return navegador && sistema ? navegador + ' no ' + sistema : navegador || sistema || 'Navegador desconhecido';
}

/** A cidade do IP para mostrar: "Montes Claros/MG" no Brasil, "Lisboa (PT)" fora; '' sem cidade. */
export function cidadeDoIp(d: { cidade?: unknown; uf?: unknown; pais?: unknown }): string {
  const cidade = String(d.cidade || '').trim();
  if (!cidade) return '';
  const pais = String(d.pais || '').trim().toUpperCase();
  const uf = String(d.uf || '').trim().toUpperCase();
  if (pais && pais !== 'BR') return cidade + ' (' + pais + ')';
  return uf ? cidade + '/' + uf : cidade;
}

export const dataBr = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '');

/**
 * O documento da empresa com só a parte editada mudada (30/10/2026, revisão dos dados: cada Salvar gravava os segredos que
 * a tela tinha lido ao abrir, e quem salvava por último voltava a senha que o outro tinha trocado). Desembaralha o
 * documento como está no banco agora (null = ainda não existe), aplica `parte` e embaralha de novo, com o que fica às
 * claras. A chave que não abre o documento erra (e nada é gravado por cima).
 */
export async function docComSegredosMudados(chave: CryptoKey, atual: DocDoCofre | null, parte: (atuais: SegredosDaEmpresa) => SegredosDaEmpresa,
  o: { empresa: string; codigo: number | null; versao: number; atualizadoEm: string; atualizadoPor: string }): Promise<{ doc: DocDoCofre; segredos: SegredosDaEmpresa }> {
  const atuais = atual ? await decifrar<SegredosDaEmpresa>(chave, atual) : {};
  const segredos = parte(atuais || {});
  return { segredos, doc: { ...o, ...(await cifrar(chave, segredos)), ...metaDosSegredos(segredos) } };
}
