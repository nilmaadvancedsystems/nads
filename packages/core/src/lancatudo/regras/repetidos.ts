// Os comprovantes repetidos do mês (17/12/2026). O mesmo pagamento chega duas vezes: o "entre contas" e o "Pix efetivação" da
// mesma transferência, ou a versão digital e a cópia escaneada. O segundo ficava "sem linha" sem aviso, e às vezes o que casou
// era o com menos dados. Aqui só se acha quem é o mesmo e qual é o principal (o com mais dados); o casamento não muda.
import { normalizarTexto } from '../../formatos';
import type { ComprovanteDoLancatudo } from './comprovantes';

type Dados = Pick<ComprovanteDoLancatudo, 'id' | 'data' | 'valor' | 'favorecido' | 'documento' | 'recebido'>;

/** o que não diz quem é no nome (o mesmo do casamento) */
const NOME_VAZIO = new Set(['ltda', 'eireli', 'epp', 'me', 'sa', 'de', 'da', 'do', 'das', 'dos', 'e', 'cia']);
const palavras = (nome: string) => normalizarTexto(nome).split(' ').filter(p => p.length >= 2 && !NOME_VAZIO.has(p));
const dias = (a: string, b: string) => Math.abs((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000);
/** a palavra igual, ou cortada no fim (4+ letras): um comprovante corta o nome e o outro não */
const mesmaPalavra = (a: string, b: string) => a === b || (a.length >= 4 && b.startsWith(a)) || (b.length >= 4 && a.startsWith(b));

/**
 * Os nomes e os documentos não se contradizem: o mesmo CPF/CNPJ; ou, sem os dois documentos, as palavras do nome mais curto
 * estão todas no outro (cortadas valem); ou um deles não tem nome (o "Pix efetivação" às vezes não traz quem recebeu).
 */
function mesmaPessoa(a: Dados, b: Dados): boolean {
  if (a.documento && b.documento) return a.documento === b.documento;
  const pa = palavras(a.favorecido), pb = palavras(b.favorecido);
  if (!pa.length || !pb.length) return true;
  const [curto, longo] = pa.length <= pb.length ? [pa, pb] : [pb, pa];
  return curto.every(p => longo.some(q => mesmaPalavra(p, q)));
}

/** O mesmo pagamento: o mesmo valor e sentido, a data igual ou a 1 dia (o agendado e o efetivado), e a mesma pessoa. */
export function mesmoPagamento(a: Dados, b: Dados): boolean {
  if (a.id === b.id || !a.valor || a.valor !== b.valor || !!a.recebido !== !!b.recebido) return false;
  if (!a.data || !b.data || dias(a.data, b.data) > 1) return false;
  return mesmaPessoa(a, b);
}

/** quanto o comprovante diz de quem é: o favorecido e o CPF/CNPJ */
const pontos = (c: Dados) => (c.favorecido.trim() ? 1 : 0) + (c.documento ? 1 : 0);

/**
 * Os repetidos do mês: o id do repetido → o id do principal (o principal não entra). O principal é o com mais dados
 * (favorecido + documento); no empate, o que já casou com uma linha do extrato; depois, o nome mais comprido (o completo
 * ganha do cortado); depois, a ordem da lista. Dois que casaram com linhas diferentes não são repetidos um do outro: o
 * extrato tem as duas saídas (dois Pix iguais no mesmo dia para a mesma pessoa existem).
 */
export function comprovantesRepetidos(comprovantes: readonly Dados[], casou: (id: string) => boolean): Map<string, string> {
  const ordem = comprovantes.map((c, i) => ({ c, i, casou: casou(c.id) }))
    .sort((x, y) => pontos(y.c) - pontos(x.c) || Number(y.casou) - Number(x.casou) || y.c.favorecido.trim().length - x.c.favorecido.trim().length || x.i - y.i);
  const grupos: { principal: Dados; temCasado: boolean }[] = [];
  const out = new Map<string, string>();
  for (const x of ordem) {
    const g = grupos.find(g => !(x.casou && g.temCasado) && mesmoPagamento(g.principal, x.c));
    if (g) { out.set(x.c.id, g.principal.id); g.temCasado ||= x.casou; }
    else grupos.push({ principal: x.c, temCasado: x.casou });
  }
  return out;
}
