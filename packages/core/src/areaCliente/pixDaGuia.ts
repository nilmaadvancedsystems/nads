// O Pix da guia (28/12/2026), a regra: o "copia e cola" só vale íntegro (o CRC do fim confere), em reais e, quando o código diz o
// valor, o mesmo valor da guia. Usada no site (o QR lido no aparelho do cliente) e no robô (a Sona manda o código com a guia).
import { pixValido } from './guias';

/** o CRC do fim do copia e cola (CRC-16/CCITT-FALSE sobre tudo até o "6304") */
export function crcDoPix(texto: string): string {
  let crc = 0xffff;
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** os campos do copia e cola (dois dígitos do campo, dois do tamanho, o conteúdo); null se não fecha certinho */
function camposDoPix(texto: string): Map<string, string> | null {
  const campos = new Map<string, string>();
  let i = 0;
  while (i < texto.length) {
    const m = /^(\d{2})(\d{2})$/.exec(texto.slice(i, i + 4));
    if (!m) return null;
    const fim = i + 4 + Number(m[2]);
    if (fim > texto.length) return null;
    campos.set(m[1], texto.slice(i + 4, fim));
    i = fim;
  }
  return campos;
}

/** o Pix da guia; sem ele, o porquê: não há (ou não deu para ler) ou o valor do QR não é o da guia */
export interface PixLido { pix: string; falta?: 'sem' | 'valor' }
export const SEM_PIX: PixLido = { pix: '', falta: 'sem' };

/** O copia e cola lido do QR, se é mesmo um Pix e não contradiz o valor da guia. */
export function pixQueVale(lido: unknown, valorDaGuia: number): PixLido {
  const pix = pixValido(lido);
  if (!pix) return SEM_PIX;
  const campos = camposDoPix(pix);
  if (!campos || !/6304[0-9A-Fa-f]{4}$/.test(pix) || campos.get('63')?.toUpperCase() !== crcDoPix(pix.slice(0, -4))) return SEM_PIX;
  if (campos.get('53') !== '986' || ![...campos].some(([n, v]) => Number(n) >= 26 && Number(n) <= 51 && /br\.gov\.bcb\.pix/i.test(v))) return SEM_PIX;
  // muitas guias não dizem o valor no QR (o banco busca na hora); quando dizem, tem de ser o da guia
  const valor = campos.get('54');
  if (valor !== undefined && valorDaGuia > 0 && Math.round(Number(valor) * 100) !== Math.round(valorDaGuia * 100)) return { pix: '', falta: 'valor' };
  return { pix };
}

/**
 * O copia e cola escrito no texto do PDF. O PDF quebra o código em linhas e às vezes põe espaços: tenta cru, sem as quebras e
 * sem espaço nenhum, sempre as três formas (um pode estar inteiro e o outro quebrado). Dois códigos diferentes no mesmo texto: nenhum (não dá para saber qual é o desta guia).
 */
export function pixDoTexto(texto: string, valorDaGuia: number): string {
  const achados = new Set<string>();
  for (const t of [texto, texto.replace(/[\r\n]+/g, ''), texto.replace(/\s+/g, '')]) {
    for (let i = t.indexOf('000201'); i >= 0; i = t.indexOf('000201', i + 1)) {
      // anda campo a campo até o 63 (o CRC), que é o último
      let fim = i;
      for (let n = 0; n < 40; n++) {
        const m = /^(\d{2})(\d{2})$/.exec(t.slice(fim, fim + 4));
        if (!m) break;
        fim += 4 + Number(m[2]);
        if (m[1] !== '63') continue;
        const { pix } = pixQueVale(t.slice(i, fim), valorDaGuia);
        if (pix) achados.add(pix);
        break;
      }
    }
  }
  return achados.size === 1 ? [...achados][0] : '';
}

/** Pode oferecer o Pix desta guia? Só com o valor e o vencimento lidos, e sem ter vencido (o dia de Brasília). */
export function podeMandarPix(g: { valor: number; vencimento: string }, agora: number): boolean {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(g.vencimento);
  if (!m || !(g.valor > 0)) return false;
  return m[3] + '-' + m[2] + '-' + m[1] >= new Date(agora - 3 * 3600000).toISOString().slice(0, 10);
}
