// O certificado digital vencido (30/12/2026, o dono: "quando o certificado vença, notifique o cliente num popupzinho pedindo renovação, com a
// opção de cancelar ou mandar mensagem pra quem gere esses certificados"). Aparece ao abrir a Área, a partir do dia seguinte à validade. Quem
// cancela ou chama no WhatsApp volta a ver em 7 dias, se ainda estiver vencido; fica só neste aparelho. O certificado novo (outra validade)
// some com o aviso sozinho.
import type { CertificadoDigital } from './areaCliente';
import { dataBr, linkDoWhatsapp, situacaoDoCertificado } from './regras';

/** quem renova os certificados (não é o número do escritório) */
export const WHATSAPP_DOS_CERTIFICADOS = '+55 38 9912-0008';
const DE_NOVO_MS = 7 * 86_400_000;
const CHAVE = 'nads-area-cliente|certificado-vencido';

const idDo = (token: string, c: CertificadoDigital) => token + '|' + c.validoAte;
function adiados(): Record<string, number> {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(CHAVE) || '{}');
    return x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, number> : {};
  } catch { return {}; }
}

export function pedeRenovacao(token: string, c: CertificadoDigital | null, hoje: Date, agora = Date.now()): boolean {
  return !!c && situacaoDoCertificado(c, hoje).dias < 0 && !(Number(adiados()[idDo(token, c)]) > agora);
}

export function adiarRenovacao(token: string, c: CertificadoDigital, agora = Date.now()): void {
  // os que já passaram do prazo saem da lista
  const ficam = Object.entries(adiados()).filter(([, ate]) => Number(ate) > agora);
  try { localStorage.setItem(CHAVE, JSON.stringify({ ...Object.fromEntries(ficam), [idDo(token, c)]: agora + DE_NOVO_MS })); } catch { /* sem armazenamento: volta na próxima visita */ }
}

/** a conversa com quem renova, com a mensagem começada (a pessoa confere e envia) */
export function linkDaRenovacao(c: CertificadoDigital): string {
  return linkDoWhatsapp(WHATSAPP_DOS_CERTIFICADOS) + '?text='
    + encodeURIComponent('Olá! Vim pela Nilma Contabilidade. O certificado digital da empresa ' + c.titular + ' venceu em ' + dataBr(c.validoAte) + ' e quero renovar.');
}
