// A relação de documentos no caminho de verdade (29/12/2026: "toda integracao da area do cliente que fizemso hj com o nads").
// A relação de cada empresa mora no cadastro do nads (o segmento, os bancos, o que foi desmarcado e o visto da equipe). O robô
// da Área do Cliente leva ao espelho, em areasCliente/{token}/resumo/relacao, só o que o checklist precisa; a tela do cliente lê
// de lá. As duas pontas usam estas funções, para o cliente e a equipe nunca verem listas diferentes.
// Desde 30/12/2026 vale para todas ("cade o passo a passo do envio dos documentos area do cliente? publica na final"): só não chega
// à empresa que o escritório desligou (relacaoNaArea: false), que segue na janela de sempre. Sem os bancos gravados no cadastro,
// valem os que o nads já conhece (a planilha e o Entregas), os mesmos que as telas da equipe mostram.
import { SEGMENTOS_FISCAIS, type CadastroDaEmpresa, type ContaBancaria, type SegmentoFiscal } from '../empresas/cadastro/tipos';
import { bancosDoEntregasDoDocumento, juntarComEntregas } from '../empresas/cadastro/entregas';
import { cadastroDoDocumento, pontoDePartida, relacaoLigada } from '../empresas/cadastro/regras';
import { parametrosFiscaisQueValem } from '../empresas/fiscal';
import { ehExtraDaRelacao, nomeLimpoNaRelacao, type BancoDaRelacao, type NomeNaRelacao } from './relacaoDeDocumentos';

/** O que vai para o espelho (resumo/relacao): lista branca. Do banco só o nome, a marca, o tipo e desde quando vale; o número
 *  da conta só quando há duas contas no mesmo banco (é o que separa uma da outra no checklist). */
export interface RelacaoNoEspelho {
  segmentos: SegmentoFiscal[];
  prestaServico: boolean;
  bancos: BancoDaRelacao[];
  /** os ids que a empresa não precisa mandar */
  desmarcados: string[];
  /** os documentos a mais que ela manda (EXTRAS_DA_RELACAO); sem o campo, nenhum */
  extras?: string[];
  /** os que ela precisa mandar antes do "Enviar para a contabilidade"; sem o campo, nenhum */
  obrigatorios?: string[];
  /** os nomes que o escritório trocou; sem o campo, os de sempre */
  nomes?: NomeNaRelacao[];
  /** o visto da equipe, só dos meses que o cliente ainda escolhe: '2026-11:entradas' */
  conferidos: string[];
}

/** os meses que o "Enviar documentos" do cliente oferece (o atual e os 11 de antes) */
export const MESES_DA_RELACAO_NO_ESPELHO = 12;
const MAX_BANCOS = 60, MAX_ITENS = 200, MAX_VISTOS = 2000;

type DoCadastro = Pick<CadastroDaEmpresa, 'codigo' | 'bancos' | 'fiscal' | 'prestaServico' | 'relacaoNaArea' | 'relacaoDesmarcados' | 'relacaoExtras' | 'relacaoObrigatorios' | 'relacaoNomes' | 'relacaoConferidos'>;

/** Do cadastro do nads para o espelho; null = desligada no cadastro (o cliente segue na janela de sempre). `conhecidos`: os
 *  bancos de quem ainda não tem a lista gravada no cadastro. */
export function relacaoDoCadastro(c: DoCadastro | null | undefined, hoje: Date, conhecidos?: readonly ContaBancaria[]): RelacaoNoEspelho | null {
  if (!c || !relacaoLigada(c)) return null;
  const todos = c.bancos ?? conhecidos ?? pontoDePartida(c.codigo);
  const bancos = todos.slice(0, MAX_BANCOS).map((b): BancoDaRelacao => ({
    id: b.id, nome: b.nome, marca: b.marca || b.id,
    ...(b.tipo ? { tipo: b.tipo } : {}), ...(b.desde ? { desde: b.desde } : {}), ...(b.ate ? { ate: b.ate } : {}),
    ...(b.conta && todos.filter(x => x.nome === b.nome).length > 1 ? { conta: b.conta } : {}),
  }));
  const d = new Date(hoje.getFullYear(), hoje.getMonth() - (MESES_DA_RELACAO_NO_ESPELHO - 1), 1);
  const desde = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  return {
    segmentos: [...(parametrosFiscaisQueValem(c.codigo, c.fiscal).valores.segmentos || [])],
    prestaServico: c.prestaServico === true,
    bancos,
    desmarcados: (c.relacaoDesmarcados || []).slice(0, MAX_ITENS),
    ...(c.relacaoExtras?.length ? { extras: c.relacaoExtras.filter(ehExtraDaRelacao) } : {}),
    ...(c.relacaoObrigatorios?.length ? { obrigatorios: c.relacaoObrigatorios.slice(0, MAX_ITENS) } : {}),
    ...(c.relacaoNomes?.length ? { nomes: c.relacaoNomes.slice(0, MAX_ITENS).map(n => ({ id: n.id, nome: n.nome })) } : {}),
    conferidos: (c.relacaoConferidos || []).filter(v => /^\d{4}-\d{2}:./.test(v) && v.slice(0, 7) >= desde).slice(-MAX_VISTOS),
  };
}

/** O mesmo, a partir dos documentos crus do banco (cadastro/{slug}, se houver, e clientes/{id} do Entregas): é o que o robô da
 *  Área do Cliente chama. */
export function relacaoDoDocumentoDoCadastro(codigo: number, doc: Record<string, unknown> | null | undefined, hoje: Date, doEntregas?: Record<string, unknown> | null): RelacaoNoEspelho | null {
  if (!Number.isInteger(codigo)) return null;
  const c = cadastroDoDocumento(typeof doc?.nome === 'string' ? doc.nome : '', codigo, doc ?? {});
  return relacaoDoCadastro(c, hoje, juntarComEntregas(pontoDePartida(codigo), bancosDoEntregasDoDocumento(doEntregas)));
}

const texto = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;

/** O que a tela do cliente lê do espelho (resumo/relacao); o torto fica de fora, e sem a lista dos bancos não há relação. */
export function lerRelacaoDoEspelho(x: unknown): RelacaoNoEspelho | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  if (!Array.isArray(o.bancos) || !Array.isArray(o.segmentos)) return null;
  const bancos: BancoDaRelacao[] = [];
  for (const v of o.bancos.slice(0, MAX_BANCOS)) {
    const b = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
    const id = texto(b.id, 80), nome = texto(b.nome, 80);
    if (!id || !nome || bancos.some(z => z.id === id)) continue;
    const tipo = texto(b.tipo, 20), desde = texto(b.desde, 7), ate = texto(b.ate, 7), conta = texto(b.conta, 30);
    bancos.push({
      id, nome, marca: texto(b.marca, 80) || id,
      ...(tipo ? { tipo } : {}), ...(COMPETENCIA.test(desde) ? { desde } : {}), ...(COMPETENCIA.test(ate) ? { ate } : {}), ...(conta ? { conta } : {}),
    });
  }
  const lista = (v: unknown, max: number, vale: (s: string) => boolean): string[] =>
    (Array.isArray(v) ? [...new Set(v.map(s => texto(s, 120)).filter(vale))].slice(0, max) : []);
  const nomes = (Array.isArray(o.nomes) ? o.nomes.slice(0, MAX_ITENS) : []).flatMap((v): NomeNaRelacao[] => {
    const n = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
    const id = texto(n.id, 120), nome = nomeLimpoNaRelacao(texto(n.nome, 120));
    return id && nome ? [{ id, nome }] : [];
  });
  return {
    segmentos: SEGMENTOS_FISCAIS.map(s => s.id).filter(s => (o.segmentos as unknown[]).includes(s)),
    prestaServico: o.prestaServico === true,
    bancos,
    desmarcados: lista(o.desmarcados, MAX_ITENS, s => !!s),
    ...(Array.isArray(o.extras) && o.extras.length ? { extras: lista(o.extras, MAX_ITENS, ehExtraDaRelacao) } : {}),
    ...(Array.isArray(o.obrigatorios) && o.obrigatorios.length ? { obrigatorios: lista(o.obrigatorios, MAX_ITENS, s => !!s) } : {}),
    ...(nomes.length ? { nomes } : {}),
    conferidos: lista(o.conferidos, MAX_VISTOS, s => /^\d{4}-(0[1-9]|1[0-2]):./.test(s)),
  };
}
