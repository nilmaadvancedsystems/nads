// As notas fiscais lidas do XML (16/12/2026: "as notas tinham que ter opção de upar, mas era para puxar sozinho"). A NF-e e a NFC-e
// (modelo 55 e 65): o número, a emissão, o emitente e o destinatário, o total e as duplicatas da cobrança (as parcelas). Sem
// duplicatas, uma parcela só, no valor da nota, vencendo na emissão. As lidas ficam na memória da aba, por empresa e mês, e
// entram na lista das Notas fiscais e nas sugestões da janela do lançamento, junto das de teste.
import type { NotaDeTeste } from './SecoesDoExtratudo';

const importadas = new Map<string, NotaDeTeste[]>();
const ouvintes = new Set<() => void>();
let versao = 0;
const chave = (empresa: number, competencia: string) => empresa + '|' + competencia;

export const notasImportadas = {
  de: (empresa: number, competencia: string): NotaDeTeste[] => importadas.get(chave(empresa, competencia)) || [],
  juntar(empresa: number, competencia: string, novas: readonly NotaDeTeste[]): number {
    const atuais = notasImportadas.de(empresa, competencia);
    const fora = novas.filter(n => !atuais.some(a => a.numero === n.numero && a.cnpj === n.cnpj));
    importadas.set(chave(empresa, competencia), [...atuais, ...fora]);
    versao++; ouvintes.forEach(o => o());
    return fora.length;
  },
  assinar: (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
  versao: () => versao,
};

const centavos = (v: string | null | undefined) => Math.round(Number((v || '0').replace(',', '.')) * 100);

/** Uma NF-e/NFC-e do XML, do ponto de vista da empresa (o emitente com o nome dela é venda; senão, compra); null se não for nota. */
export function notaDoXml(xml: string, nomeDaEmpresa: string): NotaDeTeste | null {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const um = (tag: string, dentro: ParentNode = doc) => (dentro as Element | Document).getElementsByTagName(tag)[0] || null;
  const texto = (tag: string, dentro?: ParentNode) => um(tag, dentro)?.textContent?.trim() || '';
  const ide = um('ide');
  if (!ide) return null;
  const emit = um('emit'), dest = um('dest');
  const cnpjEmit = (emit && (texto('CNPJ', emit) || texto('CPF', emit))) || '';
  const cnpjDest = (dest && (texto('CNPJ', dest) || texto('CPF', dest))) || '';
  const so = (s: string) => s.replace(/\D/g, '');
  const base = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2).slice(0, 3).join(' ');
  const venda = !!nomeDaEmpresa && !!emit && base(texto('xNome', emit)) === base(nomeDaEmpresa);
  const outro = venda ? dest : emit;
  const emissao = (texto('dhEmi', ide) || texto('dEmi', ide)).slice(0, 10);
  const total = centavos(texto('vNF'));
  const dups = [...doc.getElementsByTagName('dup')];
  const parcelas = dups.length
    ? dups.map((d, i) => ({ n: i + 1, vencimento: texto('dVenc', d) || emissao, valor: centavos(texto('vDup', d)), casa: null }))
    : [{ n: 1, vencimento: emissao, valor: total, casa: null }];
  const modelo = texto('mod', ide) === '65' ? 'NFC-e 65' : 'NF-e 55';
  return {
    numero: texto('nNF', ide), tipo: venda ? 'Venda' : 'Compra', modelo, empresa: (outro && texto('xNome', outro)) || '—',
    cnpj: so(venda ? cnpjDest : cnpjEmit), emissao, total, parcelas,
  };
}
