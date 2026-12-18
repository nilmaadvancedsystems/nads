// Os comprovantes repetidos do mês (17/12/2026). O mesmo pagamento chega duas vezes: o "entre contas" e o "Pix efetivação" da
// mesma transferência, ou a versão digital e a cópia escaneada. O segundo ficava "sem linha" sem aviso, e às vezes o que casou
// era o com menos dados. Aqui só se acha quem é o mesmo e qual é o principal (o com mais dados); o casamento não muda.
import { normalizarTexto } from '../../formatos';
import { boletoQueNaoFecha, distancia, type ComprovanteDoLancatudo } from './comprovantes';

type Dados = Pick<ComprovanteDoLancatudo, 'id' | 'data' | 'valor' | 'favorecido' | 'documento' | 'recebido' | 'identificador'>;

/** o que não diz quem é no nome (o mesmo do casamento) */
const NOME_VAZIO = new Set(['ltda', 'eireli', 'epp', 'me', 'sa', 'de', 'da', 'do', 'das', 'dos', 'e', 'cia']);
const palavras = (nome: string) => normalizarTexto(nome).split(' ').filter(p => p.length >= 2 && !NOME_VAZIO.has(p));
const dias = (a: string, b: string) => Math.abs((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000);
/** a palavra igual, ou cortada no fim (4+ letras): um comprovante corta o nome e o outro não */
// 18/12/2026 (a 237): também a letra trocada pelo OCR na cópia escaneada ("COMRBUSTIVEIS" e "COMBUSTIVEIS"), na palavra de 6+ letras
const mesmaPalavra = (a: string, b: string) => a === b || (a.length >= 4 && b.startsWith(a)) || (b.length >= 4 && a.startsWith(b))
  || (Math.min(a.length, b.length) >= 6 && distancia(a, b) <= 1);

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

/**
 * O identificador dos dois (17/12/2026, o laboratório): true = o mesmo pagamento, false = outro, null = não dá para saber (falta
 * em um, ou são de tipos diferentes: o NSU de um e a autenticação do outro). O código de barras, o ID do Pix e a autenticação do
 * escaneado podem ter até dois caracteres trocados pelo OCR ou vir cortados (o começo do outro, 8+); os de dois pagamentos
 * diferentes mudam mais que isso (são aleatórios, e no código de barras os dígitos verificadores mudam junto). O NSU e o número
 * da operação são sequenciais (dois pagamentos seguidos diferem num dígito): só iguais.
 */
function mesmoIdentificador(a: string | undefined, b: string | undefined): boolean | null {
  if (!a || !b) return null;
  const [ta, va] = [a.slice(0, a.indexOf(':')), a.slice(a.indexOf(':') + 1)];
  const [tb, vb] = [b.slice(0, b.indexOf(':')), b.slice(b.indexOf(':') + 1)];
  if (ta !== tb) return null;
  if (ta === 'nsu' || ta === 'operacao') return va === vb;
  const [curto, longo] = va.length <= vb.length ? [va, vb] : [vb, va];
  if (curto.length >= 8 && longo.startsWith(curto)) return true;
  // o boleto que não fecha (o OCR da cópia escaneada pôs ou trocou dígitos, 18/12/2026): não diz que é outro
  if (ta === 'barras' && (boletoQueNaoFecha(va) || boletoQueNaoFecha(vb))) return null;
  if (va.length !== vb.length) return false;
  let dif = 0;
  for (let i = 0; i < va.length; i++) if (va[i] !== vb[i]) dif++;
  return dif <= 2;
}

/**
 * O mesmo pagamento: o mesmo valor e sentido, a data igual ou a 1 dia (o agendado e o efetivado), e a mesma pessoa.
 * 17/12/2026 (o laboratório): o identificador (o código de barras, o NSU…) manda quando os dois têm o do mesmo tipo: duas guias
 * sem favorecido, de mesmo valor e dia, com códigos diferentes, são dois pagamentos; o mesmo código é o mesmo pagamento,
 * mesmo com o nome estragado pelo OCR num deles.
 */
export function mesmoPagamento(a: Dados, b: Dados): boolean {
  if (a.id === b.id || !a.valor || a.valor !== b.valor || !!a.recebido !== !!b.recebido) return false;
  if (!a.data || !b.data || dias(a.data, b.data) > 1) return false;
  const id = mesmoIdentificador(a.identificador, b.identificador);
  if (id !== null) return id;
  return mesmaPessoa(a, b);
}

/**
 * A cópia escaneada com o nome ilegível (18/12/2026: "RSS" do OCR no lugar de "AGROPECUARIA FICTICIA LTDA"): o mesmo
 * valor e sentido, no MESMO dia, sem CPF/CNPJ e sem nenhuma palavra de 4+ letras no nome, e o identificador não diz que é outro.
 * Só vale contra o principal que casou com a linha (comprovantesRepetidos): os dois disputavam a mesma linha.
 */
function copiaIlegivel(principal: Dados, b: Dados): boolean {
  // 18/12/2026: só o nome que o OCR estragou; o sem nome nenhum é o caso do mesmoPagamento (mesmaPessoa), não deste
  if (!b.favorecido.trim()) return false;
  if (principal.id === b.id || !b.valor || principal.valor !== b.valor || !!principal.recebido !== !!b.recebido) return false;
  if (!b.data || b.data !== principal.data || b.documento || palavras(b.favorecido).some(p => p.length >= 4)) return false;
  return mesmoIdentificador(principal.identificador, b.identificador) !== false;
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
  const grupos: { principal: Dados; principalCasou: boolean; temCasado: boolean }[] = [];
  const out = new Map<string, string>();
  for (const x of ordem) {
    const g = grupos.find(g => !(x.casou && g.temCasado) && (mesmoPagamento(g.principal, x.c) || (g.principalCasou && !x.casou && copiaIlegivel(g.principal, x.c))));
    if (g) { out.set(x.c.id, g.principal.id); g.temCasado ||= x.casou; }
    else grupos.push({ principal: x.c, principalCasou: x.casou, temCasado: x.casou });
  }
  return out;
}
