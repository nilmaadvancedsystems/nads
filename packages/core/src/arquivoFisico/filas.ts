// As filas do arquivo físico (23/12/2026, a tela refeita): o que falta arquivar (agrupado pela fileira de destino), o que está
// retirado (por pessoa), o que pode ser entregue ao cliente (por empresa), a grade e o histórico de uma caixa. Tudo sai da lista
// de caixas e dos impressos que o módulo já leu. Tudo puro.
import { diaEmBrasilia } from '../formatos';
import {
  adicionarEnvelopes, ANOS_NO_ESCRITORIO, codigoDaCaixa, devolucaoLiberadaEm, gradeDaCaixa, ordenarEnvelopes, paraDevolver, retiradaAberta, rotuloDaCompetencia, saiuDoEscritorio,
  type Alvo, type Caixa, type Envelope, type Retirada,
} from './caixas';
import { anoDoEnvelope, codigoDoEnvelope, type EnvelopeImpresso, type RefDoEnvelope } from './envelopeLido';
import type { Lugar } from './locais';
import { coisasFora, compararLugares, comQuem, DIAS_PARA_COBRAR, haQuantosDias, linhaDaCaixa, rotuloDeCaixas, type CoisaFora, type LinhaDaCaixa } from './prateleiras';
import { caixasPorEmpresa, dataBr, diasCorridos, impressosQueEsperam, listaEscrita, localEscrito, lugarDaCaixa, nomeDoEnvelope, simples } from './textos';

const SAIU = 'A caixa já saiu do escritório.';

/** O filtro das filas: cada palavra tem que bater. Um número sozinho é o código exato; junto de outra palavra, vale também no nome. */
function passaNoFiltro(texto: string, codigo: number, textos: readonly string[]): boolean {
  const palavras = simples(texto).split(' ').filter(Boolean);
  const onde = simples(textos.join(' '));
  return palavras.every(p => (/^\d+$/.test(p) ? Number(p) === codigo || (palavras.length > 1 && onde.includes(p)) : onde.includes(p)));
}

// ---------------------------------------------------------------------------------------------------------------------
// onde guardar um envelope (a fila, a busca e a janela do envelope lido)
// ---------------------------------------------------------------------------------------------------------------------

/** Uma caixa em que o envelope pode entrar. */
export interface OpcaoDeCaixa {
  /** o id da caixa */
  id: string;
  caixa: Caixa;
  /** '001' */
  numero: string;
  local: string;
  lugar: Lugar | null;
  /** a caixa não está retirada: dá para guardar agora */
  noLugar: boolean;
  /** 'A caixa está com Vitor desde 11/12' ou '' */
  aviso: string;
}

/** As caixas da empresa, do ano e do departamento do envelope, no escritório: as que estão no lugar antes, a mais nova primeiro. */
export function opcoesParaGuardar(caixas: readonly Caixa[], ref: RefDoEnvelope): OpcaoDeCaixa[] {
  const ano = anoDoEnvelope(ref);
  return caixas
    .filter(c => c.codigo === ref.codigo && c.ano === ano && c.departamento === ref.departamento && !saiuDoEscritorio(c))
    .map(c => {
      const fora = retiradaAberta(c.retiradas);
      return {
        id: c.id, caixa: c, numero: codigoDaCaixa(c.numero), local: localEscrito(c.local), lugar: lugarDaCaixa(c.local), noLugar: !fora,
        aviso: fora ? 'A caixa está com ' + (fora.quem || 'alguém') + ' desde ' + dataBr(fora.em).slice(0, 5) : '',
      };
    })
    .sort((a, b) => Number(b.noLugar) - Number(a.noLugar) || b.caixa.numero - a.caixa.numero);
}

/** Põe os envelopes na caixa. Recusa a que saiu do escritório e o envelope de outra empresa; os que já estão nela vêm em `jaEstavam`, sem problema. */
export function guardarEnvelopes(c: Caixa, refs: readonly RefDoEnvelope[], quem: string, agora: string): { caixa: Caixa; novos: number; jaEstavam: number; problema: string } {
  if (saiuDoEscritorio(c)) return { caixa: c, novos: 0, jaEstavam: 0, problema: SAIU };
  const deOutra = refs.find(r => r.codigo !== c.codigo);
  if (deOutra) return { caixa: c, novos: 0, jaEstavam: 0, problema: 'O envelope ' + rotuloDaCompetencia(deOutra.competencia) + ' é da empresa ' + deOutra.codigo + ', e a caixa é da ' + c.codigo + '.' };
  let caixa = c, novos = 0, jaEstavam = 0;
  for (const r of refs) {
    const feito = adicionarEnvelopes(caixa, [r.competencia], r.departamento, '', quem, agora);
    caixa = feito.caixa;
    novos += feito.novos;
    jaEstavam += feito.repetidos.length;
  }
  return { caixa, novos, jaEstavam, problema: '' };
}

// ---------------------------------------------------------------------------------------------------------------------
// A arquivar
// ---------------------------------------------------------------------------------------------------------------------

/** guardar: uma caixa só e no lugar (um clique) · escolher: mais de uma, ou a única está retirada · criar: nenhuma */
export type AcaoDaFila = 'guardar' | 'escolher' | 'criar';

export interface ItemDaFila {
  /** o código do envelope ('565-F-2026-11'), o mesmo de ?envelope-lido= */
  id: string;
  impresso: EnvelopeImpresso;
  ref: RefDoEnvelope;
  /** '11/2026' */
  envelope: string;
  acao: AcaoDaFila;
  /** 'Guardar na caixa 001', 'Escolher a caixa' ou 'Criar a caixa' */
  botao: string;
  opcoes: OpcaoDeCaixa[];
  /** a caixa do clique único (só na ação guardar) */
  destino: OpcaoDeCaixa | null;
  /** a coluna da caixa: 'Caixa 001', 'Caixas 001 e 002' ou '' */
  caixa: string;
  /** 'A caixa está com Vitor desde 11/12' (a única possível está retirada) ou '' */
  aviso: string;
  dias: number;
  /** 'Clara, há 3 dias' */
  impressoPor: string;
}

export interface GrupoDaFila {
  chave: string;
  /** 'Prateleira 1 · Fileira 3', 'Sem prateleira' ou 'Sem caixa ainda' */
  rotulo: string;
  lugar: Lugar | null;
  itens: ItemDaFila[];
}

export interface FilaParaArquivar {
  /** na ordem das prateleiras; depois 'Sem prateleira'; por fim 'Sem caixa ainda' */
  grupos: GrupoDaFila[];
  /** todos os que esperam, sem o filtro (o número da aba) */
  total: number;
  /** os que passaram no filtro */
  mostrados: number;
}

/** A fila dos impressos que esperam. `texto`: código exato, nome, mês ('11/2026') ou quem imprimiu; vazio, todos. */
export function filaParaArquivar(impressos: readonly EnvelopeImpresso[], caixas: readonly Caixa[], texto: string, agora: Date): FilaParaArquivar {
  const porEmpresa = caixasPorEmpresa(caixas);
  const esperam = impressosQueEsperam(impressos, porEmpresa);
  const grupos = new Map<string, GrupoDaFila & { ordem: number }>();
  let mostrados = 0;
  for (const x of esperam) {
    const envelope = rotuloDaCompetencia(x.competencia);
    if (!passaNoFiltro(texto, x.codigo, [x.nome, envelope, x.impressoPor])) continue;
    mostrados++;
    const item = itemDaFila(x, envelope, porEmpresa.get(x.codigo) || [], agora);
    const principal = item.opcoes[0];
    const lugar = principal?.lugar ?? null;
    const chave = lugar ? lugar.prateleira + '/' + lugar.fileira : principal ? 'fora' : 'sem-caixa';
    let g = grupos.get(chave);
    if (!g) grupos.set(chave, g = { chave, rotulo: lugar ? principal.local : principal ? 'Sem prateleira' : 'Sem caixa ainda', lugar, itens: [], ordem: principal ? 0 : 1 });
    g.itens.push(item);
  }
  return {
    grupos: [...grupos.values()].sort((a, b) => a.ordem - b.ordem || compararLugares(a.lugar, b.lugar)).map(({ chave, rotulo, lugar, itens }) => ({
      chave, rotulo, lugar,
      itens: itens.sort((a, b) => a.ref.codigo - b.ref.codigo || a.ref.competencia.localeCompare(b.ref.competencia) || a.id.localeCompare(b.id)),
    })),
    total: esperam.length, mostrados,
  };
}

function itemDaFila(x: EnvelopeImpresso, envelope: string, daEmpresa: readonly Caixa[], agora: Date): ItemDaFila {
  const ref: RefDoEnvelope = { codigo: x.codigo, departamento: x.departamento, competencia: x.competencia };
  const opcoes = opcoesParaGuardar(daEmpresa, ref);
  const acao: AcaoDaFila = !opcoes.length ? 'criar' : opcoes.length === 1 && opcoes[0].noLugar ? 'guardar' : 'escolher';
  const dias = diasCorridos(x.impressoEm, agora);
  const numeros = opcoes.map(o => o.numero).sort();
  return {
    id: x.id, impresso: x, ref, envelope, acao, opcoes, dias,
    botao: acao === 'guardar' ? 'Guardar na caixa ' + opcoes[0].numero : acao === 'escolher' ? 'Escolher a caixa' : 'Criar a caixa',
    destino: acao === 'guardar' ? opcoes[0] : null,
    caixa: numeros.length ? (numeros.length === 1 ? 'Caixa ' : 'Caixas ') + listaEscrita(numeros) : '',
    aviso: opcoes.length && !opcoes[0].noLugar ? opcoes[0].aviso : '',
    impressoPor: [x.impressoPor, haQuantosDias(dias)].filter(Boolean).join(', '),
  };
}

/** Os itens da fila em sequência, na ordem dos grupos. */
export function itensDaFila(fila: FilaParaArquivar): ItemDaFila[] {
  return fila.grupos.flatMap(g => g.itens);
}

/** "Próximo da fila": o que vem depois deste pela ordem do lugar (ou o primeiro, se este já saiu da fila); null quando acabou. */
export function proximoDaFila(fila: FilaParaArquivar, atual: { id: string; lugar: Lugar | null }): ItemDaFila | null {
  const itens = itensDaFila(fila);
  const i = itens.findIndex(x => x.id === atual.id);
  // ainda na fila: o seguinte (do último, volta ao primeiro)
  if (i >= 0) return itens.length > 1 ? itens[(i + 1) % itens.length] : null;
  // já saiu dela: o primeiro daquele lugar em diante; não havendo, o primeiro da fila
  return itens.find(x => compararLugares(x.opcoes[0]?.lugar ?? null, atual.lugar) >= 0) || itens[0] || null;
}

/** O que guardar numa caixa, de uma vez. */
export interface GuardarNaCaixa {
  /** o id da caixa */
  caixa: string;
  /** '565 · Caixa 001' */
  rotulo: string;
  envelopes: RefDoEnvelope[];
}

/** Os marcados, uma gravação por caixa. `escolhas`: id do item → id da caixa, para os que têm mais de uma; sem escolha, vão em `semDestino`. */
export function agruparPorCaixa(itens: readonly ItemDaFila[], escolhas: Readonly<Record<string, string>>): { grupos: GuardarNaCaixa[]; envelopes: number; semDestino: ItemDaFila[] } {
  const grupos = new Map<string, GuardarNaCaixa>();
  const semDestino: ItemDaFila[] = [];
  for (const x of itens) {
    // a escolha que não vale mais (a caixa saiu do escritório, por exemplo) não manda o envelope para outra sem a pessoa ver
    const destino = escolhas[x.id] ? x.opcoes.find(o => o.id === escolhas[x.id]) : x.destino;
    if (!destino) { semDestino.push(x); continue; }
    let g = grupos.get(destino.id);
    if (!g) grupos.set(destino.id, g = { caixa: destino.id, rotulo: destino.caixa.codigo + ' · Caixa ' + destino.numero, envelopes: [] });
    g.envelopes.push(x.ref);
  }
  return { grupos: [...grupos.values()], envelopes: itens.length - semDestino.length, semDestino };
}

// ---------------------------------------------------------------------------------------------------------------------
// Retirados
// ---------------------------------------------------------------------------------------------------------------------

export interface ItemRetirado extends CoisaFora {
  daCaixa: Caixa;
  /** null: a caixa inteira */
  envelope: Envelope | null;
  /** 'Envelope 03/2025' ou 'Caixa inteira' */
  oQue: string;
  /** para onde volta: 'Prateleira 1 · Fileira 2' */
  paraOnde: string;
  /** 'Caixa 001 · 2025 · PJ-F': o número se repete por departamento, e é o tipo que está na etiqueta */
  rotuloDaCaixa: string;
  /** para quê ('' quando não disseram) */
  motivo: string;
}

export interface GrupoDeRetirados { chave: string; quem: string; /** 'Clara · 3' */ rotulo: string; itens: ItemRetirado[] }
export interface Retirados { grupos: GrupoDeRetirados[]; total: number; mostrados: number }

/** O que está retirado, por pessoa (o nome sem diferença de maiúscula e acento). O mais antigo primeiro, nos grupos e dentro deles. `texto`: pessoa, código ou nome da empresa. */
export function retiradosPorPessoa(caixas: readonly Caixa[], texto: string, agora: Date): Retirados {
  const itens: ItemRetirado[] = [];
  let total = 0;
  for (const c of caixas) {
    for (const f of coisasFora(c, agora)) {
      total++;
      if (!passaNoFiltro(texto, c.codigo, [f.retirada.quem, c.nome])) continue;
      const envelope = f.alvo.envelope == null ? null : c.envelopes.find(e => e.id === f.alvo.envelope) || null;
      itens.push({
        ...f, daCaixa: c, envelope, oQue: envelope ? 'Envelope ' + nomeDoEnvelope(envelope) : 'Caixa inteira', paraOnde: localEscrito(c.local),
        rotuloDaCaixa: ['Caixa ' + codigoDaCaixa(c.numero), c.ano, c.tipo].filter(Boolean).join(' · '), motivo: f.retirada.motivo,
      });
    }
  }
  itens.sort((a, b) => a.retirada.em.localeCompare(b.retirada.em));
  // na ordem do mais antigo: o primeiro que aparece de cada pessoa já põe o grupo dela no lugar certo
  const grupos = new Map<string, GrupoDeRetirados>();
  for (const x of itens) {
    const chave = simples(x.retirada.quem);
    let g = grupos.get(chave);
    if (!g) grupos.set(chave, g = { chave, quem: x.retirada.quem.trim() || 'Sem nome', rotulo: '', itens: [] });
    g.itens.push(x);
  }
  for (const g of grupos.values()) g.rotulo = g.quem + ' · ' + g.itens.length;
  return { grupos: [...grupos.values()], total, mostrados: itens.length };
}

// ---------------------------------------------------------------------------------------------------------------------
// Entrega ao cliente
// ---------------------------------------------------------------------------------------------------------------------

export interface CaixaADevolver extends LinhaDaCaixa {
  /** por que ainda não dá para entregar: 'Falta voltar o envelope 08/2025, com Marina.', 'A caixa está com Marina.' ou '' */
  impedimento: string;
}

export interface GrupoDaDevolucao { codigo: number; nome: string; /** '565 COMÉRCIO EXEMPLO LTDA · 3 caixas' */ rotulo: string; caixas: CaixaADevolver[] }

export interface Devolucao {
  /** por código da empresa; dentro, a mais velha primeiro */
  grupos: GrupoDaDevolucao[];
  /** todas as que já podem ser entregues, sem o filtro */
  total: number;
  /** '6 caixas para entregar ao cliente' (todas, sem o filtro); '' sem nenhuma */
  rotulo: string;
  /** as que passaram no filtro */
  mostrados: number;
  /** a .hint do topo: a regra dos 3 anos e, se houver, 'Em 01/01/2030 mais 14 caixas podem ser entregues' */
  dica: string;
  /** a próxima data depois de hoje, com quantas caixas; null quando não há */
  proxima: { data: string; caixas: number } | null;
}

/** Por que a caixa não pode ser entregue ao cliente: o que falta voltar e com quem está, ou que ela já saiu; '' quando pode. O prazo não entra: antes dele é só aviso (avisoAntesDoPrazo). */
export function impedimentoDaEntrega(c: Caixa, agora: Date): string {
  if (saiuDoEscritorio(c)) return SAIU;
  const fora = coisasFora(c, agora);
  if (!fora.length) return '';
  const inteira = fora.find(f => f.alvo.envelope == null);
  if (inteira) return 'A caixa está com ' + nomeDeQuem(inteira.retirada) + '.';
  // na ordem dos meses, e não na de quem saiu antes
  const envelopes = c.envelopes.filter(e => fora.some(f => f.alvo.envelope === e.id)).map(nomeDoEnvelope);
  return envelopes.length === 1 ? 'Falta voltar o envelope ' + envelopes[0] + ', com ' + nomeDeQuem(fora[0].retirada) + '.'
    : 'Faltam voltar ' + envelopes.length + ' envelopes (' + listaEscrita(envelopes) + ').';
}

const nomeDeQuem = (r: Pick<Retirada, 'quem'>) => r.quem.trim() || 'alguém';

/** A ordem das caixas de uma empresa na entrega: a mais velha primeiro. */
const ordemDaEntrega = (a: Caixa, b: Caixa) => a.ano - b.ano || a.departamento.localeCompare(b.departamento) || a.numero - b.numero;

/** As caixas que completaram o prazo no escritório, por empresa. `texto`: código exato ou nome da empresa; vazio, todas. */
export function devolucaoPorEmpresa(caixas: readonly Caixa[], agora: Date, texto = ''): Devolucao {
  const hoje = diaEmBrasilia(agora);
  const vencidas = paraDevolver(caixas, hoje);
  // a empresa entra inteira: o nome pode ser outro nas caixas mais velhas, e vale achar por qualquer um deles
  const achadas = [...caixasPorEmpresa(vencidas)].filter(([codigo, dela]) => passaNoFiltro(texto, codigo, [...new Set(dela.map(c => c.nome))]));
  const grupos = achadas.sort((a, b) => a[0] - b[0]).map(([codigo, dela]): GrupoDaDevolucao => ({
    // o nome é o da caixa mais nova: a razão social pode ter mudado
    codigo, nome: dela[0].nome, rotulo: codigo + ' ' + dela[0].nome + ' · ' + rotuloDeCaixas(dela.length),
    caixas: [...dela].sort(ordemDaEntrega).map(c => ({ ...linhaDaCaixa(c, agora), impedimento: impedimentoDaEntrega(c, agora) })),
  }));
  let proxima: Devolucao['proxima'] = null;
  for (const c of caixas) {
    const data = devolucaoLiberadaEm(c);
    if (saiuDoEscritorio(c) || data <= hoje) continue;
    if (!proxima || data < proxima.data) proxima = { data, caixas: 1 };
    else if (data === proxima.data) proxima.caixas++;
  }
  const regra = 'A caixa fica ' + ANOS_NO_ESCRITORIO + ' anos no escritório, contados do fim do ano dela, e depois pode ser entregue ao cliente.';
  return {
    grupos, total: vencidas.length, rotulo: vencidas.length ? rotuloDeCaixas(vencidas.length) + ' para entregar ao cliente' : '', mostrados: grupos.reduce((n, g) => n + g.caixas.length, 0), proxima,
    dica: regra + (proxima ? ' Em ' + dataBr(proxima.data) + ' mais ' + rotuloDeCaixas(proxima.caixas) + (proxima.caixas === 1 ? ' pode ser entregue.' : ' podem ser entregues.') : ''),
  };
}

/** As caixas por escrito, para a pergunta antes de entregar: 'Caixas 001 de 2021 (PJ-F) e 001 de 2021 (PJ-C).'; acima de `maximo`, termina em 'e mais 3.'. */
export function caixasEscritas(caixas: readonly Pick<Caixa, 'numero' | 'ano' | 'tipo'>[], maximo = 5): string {
  if (!caixas.length) return '';
  const nomes = caixas.slice(0, maximo).map(c => codigoDaCaixa(c.numero) + ' de ' + c.ano + (c.tipo ? ' (' + c.tipo + ')' : ''));
  const resto = caixas.length - nomes.length;
  return (caixas.length === 1 ? 'Caixa ' : 'Caixas ') + (resto ? nomes.join(', ') + ' e mais ' + resto : listaEscrita(nomes)) + '.';
}

/** As caixas da empresa entregues no mesmo dia à mesma pessoa que `c`, com ela (a segunda via do recibo); [] se ela não foi entregue. */
export function caixasDaMesmaEntrega(caixas: readonly Caixa[], c: Caixa): Caixa[] {
  if (!c.devolvidaEm) return [];
  const para = simples(c.devolvidaPara);
  const outras = caixas.filter(x => x.id !== c.id && x.codigo === c.codigo && x.devolvidaEm === c.devolvidaEm && simples(x.devolvidaPara) === para);
  return [c, ...outras].sort(ordemDaEntrega);
}

/** O rodapé da caixa: 'Pode ser entregue ao cliente desde 01/01/2026', '… a partir de 01/01/2030' ou, se já foi, 'Entregue a Fulano em dd/mm/aaaa por Beltrano'. */
export function textoDoPrazo(c: Caixa, agora: Date): string {
  if (c.devolvidaEm) return 'Entregue' + (c.devolvidaPara ? ' a ' + c.devolvidaPara : '') + ' em ' + dataBr(c.devolvidaEm) + (c.devolvidaPor ? ' por ' + c.devolvidaPor : '');
  if (c.descartadaEm) return 'Descartada em ' + dataBr(c.descartadaEm) + (c.descartadaPor ? ' por ' + c.descartadaPor : '');
  const data = devolucaoLiberadaEm(c);
  return 'Pode ser entregue ao cliente ' + (data <= diaEmBrasilia(agora) ? 'desde ' : 'a partir de ') + dataBr(data);
}

/** O aviso na entrega antes do prazo: 'O prazo desta caixa só termina em 01/01/2030.'; '' quando já passou. */
export function avisoAntesDoPrazo(c: Pick<Caixa, 'ano'>, agora: Date): string {
  const data = devolucaoLiberadaEm(c);
  return data <= diaEmBrasilia(agora) ? '' : 'O prazo desta caixa só termina em ' + dataBr(data) + '.';
}

// ---------------------------------------------------------------------------------------------------------------------
// o que há para fazer
// ---------------------------------------------------------------------------------------------------------------------

export interface Pendencia {
  /** a página que resolve */
  pagina: 'arquivar' | 'retirados' | 'devolucao';
  /** '7 envelopes para arquivar', '3 retirados, 1 há mais de 7 dias', '12 caixas para entregar ao cliente' */
  texto: string;
  /** há retirado atrasado */
  perigo: boolean;
}

/** O que está pendente, uma frase por página e só o que existe. São as contas das próprias filas: o número bate com o da página. */
export function pendenciasDoArquivo(caixas: readonly Caixa[], impressos: readonly EnvelopeImpresso[], agora: Date): { frases: Pendencia[] } {
  const frases: Pendencia[] = [];
  const arquivar = filaParaArquivar(impressos, caixas, '', agora).total;
  if (arquivar) frases.push({ pagina: 'arquivar', texto: arquivar + (arquivar === 1 ? ' envelope' : ' envelopes') + ' para arquivar', perigo: false });
  const retirados = retiradosPorPessoa(caixas, '', agora);
  if (retirados.total) {
    const atrasados = retirados.grupos.reduce((n, g) => n + g.itens.filter(x => x.atrasada).length, 0);
    // todos atrasados: uma conta só ('1 retirado há mais de 7 dias')
    const prazo = !atrasados ? '' : (atrasados === retirados.total ? '' : ', ' + atrasados) + ' há mais de ' + DIAS_PARA_COBRAR + ' dias';
    frases.push({ pagina: 'retirados', texto: retirados.total + (retirados.total === 1 ? ' retirado' : ' retirados') + prazo, perigo: atrasados > 0 });
  }
  const entrega = devolucaoPorEmpresa(caixas, agora).rotulo;
  if (entrega) frases.push({ pagina: 'devolucao', texto: entrega, perigo: false });
  return { frases };
}

// ---------------------------------------------------------------------------------------------------------------------
// a janela da caixa: a grade, o histórico e tirar todos
// ---------------------------------------------------------------------------------------------------------------------

/** impresso: não está na caixa, mas a etiqueta já saiu e espera ser arquivada */
export type SituacaoDoMes = 'na-caixa' | 'falta' | 'fora' | 'impresso';

export interface MesDaJanela {
  /** 'AAAA-MM' */
  competencia: string;
  /** 'Jan' */
  rotulo: string;
  situacao: SituacaoDoMes;
  /** 'na caixa', 'falta', 'com Clara' ou 'impresso' */
  texto: string;
  /** 'Março de 2026: com Clara há 4 dias' */
  nome: string;
  /** embaixo do nome do mês, só o que foge do normal: '' (na caixa), 'Marina' (só o primeiro nome de quem levou), 'falta' ou 'impresso' */
  curto: string;
  /** por extenso, para o leitor de tela: 'Janeiro, na caixa', 'Janeiro, com Marina', 'Janeiro, falta' ou 'Janeiro, impresso, falta arquivar' */
  nomeAcessivel: string;
  envelope: Envelope | null;
  impresso: EnvelopeImpresso | null;
  fora: CoisaFora | null;
}

/** Um envelope fora da grade (o ano todo, os com observação, os de outro ano). */
export interface OutroEnvelope { envelope: Envelope; /** '2026 (ano todo) · Notas de entrada' */ rotulo: string; fora: CoisaFora | null }

export interface GradeDaJanela {
  meses: MesDaJanela[];
  outros: OutroEnvelope[];
  /** as competências que faltam e já fecharam, na ordem: o que dá para guardar de uma vez (o mês de hoje e os seguintes ainda não têm envelope) */
  faltam: string[];
  /** 'Guardar os 3 que faltam', 'Guardar o que falta' ou '' */
  botaoDosQueFaltam: string;
  /** 'out, nov, dez': os meses da confirmação */
  mesesQueFaltam: string;
}

/** A grade dos 12 meses com o texto de cada um e os outros envelopes. */
export function gradeDaJanela(c: Caixa, impressos: readonly EnvelopeImpresso[], agora: Date): GradeDaJanela {
  const fora = new Map(coisasFora(c, agora).map(f => [f.alvo.envelope, f]));
  const esperam = new Map(impressos.filter(x => !x.arquivadoEm).map(x => [x.id, x]));
  const grade = gradeDaCaixa(c);
  const mesDeHoje = diaEmBrasilia(agora).slice(0, 7);
  const meses = grade.meses.map(({ competencia, mes, envelope }): MesDaJanela => {
    const f = envelope ? fora.get(envelope.id) || null : null;
    const impresso = envelope ? null : esperam.get(codigoDoEnvelope({ codigo: c.codigo, departamento: c.departamento, competencia })) || null;
    const situacao: SituacaoDoMes = f ? 'fora' : envelope ? 'na-caixa' : impresso ? 'impresso' : 'falta';
    const nomeDoMes = NOMES_DOS_MESES[mes - 1];
    const texto = f ? 'com ' + (f.retirada.quem || 'alguém') : { 'na-caixa': 'na caixa', impresso: 'impresso', falta: 'falta', fora: '' }[situacao];
    return {
      competencia, rotulo: nomeDoMes.slice(0, 3), situacao, texto, envelope, impresso, fora: f,
      nome: nomeDoMes + ' de ' + c.ano + ': ' + (f ? comQuem(f.retirada, f.dias) : impresso ? 'impresso, falta arquivar' : texto),
      curto: f ? nomeDeQuem(f.retirada).split(/\s+/)[0] : envelope ? '' : texto,
      nomeAcessivel: nomeDoMes + ', ' + (f ? 'com ' + nomeDeQuem(f.retirada) : impresso ? 'impresso, falta arquivar' : texto),
    };
  });
  const faltam = saiuDoEscritorio(c) ? [] : meses.filter(m => !m.envelope && m.competencia < mesDeHoje);
  return {
    meses, outros: grade.outros.map(e => ({ envelope: e, rotulo: rotuloDoOutro(e), fora: fora.get(e.id) || null })),
    faltam: faltam.map(m => m.competencia),
    botaoDosQueFaltam: !faltam.length ? '' : faltam.length === 1 ? 'Guardar o que falta' : 'Guardar os ' + faltam.length + ' que faltam',
    mesesQueFaltam: faltam.map(m => m.rotulo.toLowerCase()).join(', '),
  };
}

/** '2026 (ano todo) · Notas de entrada' */
const rotuloDoOutro = (e: Envelope) => [rotuloDaCompetencia(e.competencia), e.observacao].filter(Boolean).join(' · ');

const NOMES_DOS_MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

/** Uma linha do menu Retirar. */
export interface OpcaoDeRetirada {
  /** a mesma de CoisaFora: 'id da caixa/id do envelope' ou, na caixa inteira, 'id da caixa' */
  chave: string;
  /** 'Março', 'Março (Notas)', 'Março, com Clara', 'A caixa inteira' ou 'A caixa inteira, com Vitor' */
  rotulo: string;
  alvo: Alvo;
  desligada: boolean;
}

/** O menu Retirar: os envelopes dos meses da caixa (os do mesmo mês juntos), depois o ano todo e os de outro ano e, por último, a caixa inteira. Vazio se ela saiu do escritório. */
export function opcoesDeRetirada(c: Caixa, agora: Date): OpcaoDeRetirada[] {
  if (saiuDoEscritorio(c)) return [];
  const retiradas = new Map(coisasFora(c, agora).map(f => [f.alvo.envelope, f.retirada]));
  const inteira = retiradas.has(null);
  const opcao = (envelope: string | null, nome: string, r = retiradas.get(envelope)): OpcaoDeRetirada => ({
    chave: envelope == null ? c.id : c.id + '/' + envelope, rotulo: nome + (r ? ', com ' + nomeDeQuem(r) : ''), alvo: { envelope },
    // com a caixa inteira retirada, os envelopes foram junto
    desligada: !!r || inteira,
  });
  const envelopes = ordenarEnvelopes(c.envelopes);
  const doMes = (e: Envelope) => e.competencia.startsWith(c.ano + '-');
  return [
    // a observação é o que separa dois envelopes do mesmo mês
    ...envelopes.filter(doMes).map(e => opcao(e.id, NOMES_DOS_MESES[Number(e.competencia.slice(5)) - 1] + (e.observacao ? ' (' + e.observacao + ')' : ''))),
    ...envelopes.filter(e => !doMes(e)).map(e => opcao(e.id, rotuloDoOutro(e))),
    opcao(null, 'A caixa inteira'),
  ];
}

export interface ItemDoHistorico {
  chave: string;
  /** 'Caixa inteira' ou 'Envelope 03/2025' */
  oQue: string;
  quem: string;
  motivo: string;
  /** 'de 03/04/2026 a 05/04/2026', 'em 03/04/2026' (foi e voltou no dia) ou 'desde 03/04/2026' */
  periodo: string;
  /** quem registrou a volta; '' enquanto está retirado */
  devolvidaPor: string;
  aberta: boolean;
}

/** "Quem já levou": as retiradas da caixa e dos envelopes que ainda estão nela, as últimas primeiro. */
export function historicoDaCaixa(c: Caixa): ItemDoHistorico[] {
  const itens: (ItemDoHistorico & { em: string })[] = [];
  const por = (chave: string, oQue: string, rs: readonly Retirada[]) => {
    for (const r of rs) {
      const de = dataBr(r.em), ate = r.devolvidaEm ? dataBr(r.devolvidaEm) : '';
      itens.push({
        chave: chave + '/' + r.id, oQue, quem: r.quem, motivo: r.motivo, devolvidaPor: r.devolvidaPor, aberta: !r.devolvidaEm, em: r.em,
        periodo: !r.devolvidaEm ? 'desde ' + de : de === ate ? 'em ' + de : 'de ' + de + ' a ' + ate,
      });
    }
  };
  por('caixa', 'Caixa inteira', c.retiradas);
  for (const e of c.envelopes) por(e.id, 'Envelope ' + nomeDoEnvelope(e), e.retiradas);
  return itens.sort((a, b) => b.em.localeCompare(a.em)).map(({ chave, oQue, quem, motivo, periodo, devolvidaPor, aberta }) => ({ chave, oQue, quem, motivo, periodo, devolvidaPor, aberta }));
}

/** Por que não dá para tirar todos os envelopes ('' quando dá): caixa vazia, que saiu do escritório, algo retirado ou retirada registrada num envelope. */
export function problemaParaTirarTodos(c: Caixa): string {
  if (saiuDoEscritorio(c)) return SAIU;
  if (!c.envelopes.length) return 'A caixa já está vazia.';
  if (retiradaAberta(c.retiradas)) return 'A caixa está retirada: registre a devolução antes.';
  if (c.envelopes.some(e => retiradaAberta(e.retiradas))) return 'Há envelope retirado: registre a devolução antes.';
  // o histórico fica dentro do envelope: tirar apagaria quem já levou
  if (c.envelopes.some(e => e.retiradas.length)) return 'Há envelope com retirada registrada, e o histórico se perderia: tire os envelopes um por um.';
  return '';
}

/** Tira todos os envelopes da caixa, com as recusas acima. */
export function tirarTodosOsEnvelopes(c: Caixa, quem: string, agora: string): { caixa: Caixa; tirados: number; problema: string } {
  const problema = problemaParaTirarTodos(c);
  if (problema) return { caixa: c, tirados: 0, problema };
  return { caixa: { ...c, envelopes: [], atualizadaEm: agora, atualizadaPor: quem }, tirados: c.envelopes.length, problema: '' };
}

/** O alvo de uma retirada ou devolução, com a caixa (o que a gravação em lote recebe). */
export interface AlvoNaCaixa { chave: string; caixa: string; alvo: Alvo }
