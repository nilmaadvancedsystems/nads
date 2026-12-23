// A conferência de uma fileira do arquivo físico: a pessoa vai até a fileira com o celular e vê se as caixas que o sistema
// diz estarem ali estão mesmo. Cada caixa é marcada lendo o QR dela ou tocando na linha (os dois chegam aqui como o id).
// A conferência não grava nada e não muda nenhuma caixa: trazer para a fileira e registrar a devolução são toques à parte
// da tela, com as funções de sempre. Como tudo é calculado das caixas, depois de um desses toques é só chamar de novo com
// as caixas atualizadas e os mesmos lidos.
import { retiradaAberta, saiuDoEscritorio, type Caixa } from './caixas';
import { lerLugar, rotuloDoLugar, type Lugar } from './locais';

/** Como a caixa saiu do escritório (já escrito para aparecer na tela). */
export type ComoSaiu = 'entregue ao cliente' | 'descartada';

/** Uma caixa que consta com a caixa inteira retirada. */
export interface CaixaRetirada {
  caixa: Caixa;
  /** o nome de quem levou */
  com: string;
  /** a data e hora da retirada, ISO, como está gravada (a tela formata) */
  desde: string;
}

/** O que significa UMA leitura durante a conferência (para a tela responder na hora, com vibração curta ou aviso). */
export type LeituraNaConferencia =
  /** é desta fileira e consta no escritório (um envelope fora não muda isso) */
  | { tipo: 'no-lugar'; caixa: Caixa }
  /** é desta fileira, mas consta a caixa inteira retirada: a tela oferece "Registrar a devolução". `com` e `desde` como em CaixaRetirada */
  | { tipo: 'consta-retirada'; caixa: Caixa; com: string; desde: string }
  /**
   * é de outra fileira, de um lugar em texto livre ou sem lugar: a tela oferece "Trazer para esta fileira". `lugar` é onde o
   * sistema diz que ela está, pronto para mostrar: 'Prateleira 2 · Fileira 1', o texto livre, ou 'sem prateleira'. Pode ser que
   * também conste retirada (retiradaAberta(caixa.retiradas)).
   */
  | { tipo: 'de-outro-lugar'; caixa: Caixa; lugar: string }
  /** consta entregue ao cliente ou descartada, e está ali (seja qual for o lugar gravado nela) */
  | { tipo: 'saiu'; caixa: Caixa; como: ComoSaiu }
  /** já tinha sido lida nesta conferência */
  | { tipo: 'repetida'; caixa: Caixa }
  /** o id não é de caixa nenhuma da lista (mesmo lido de novo, continua 'desconhecida') */
  | { tipo: 'desconhecida'; id: string };

/** O resultado da conferência até agora (a tela chama de novo a cada leitura). */
export interface Conferencia {
  /** a fileira conferida */
  lugar: Lugar;
  /**
   * As que deveriam estar ali: do lugar, no escritório e sem a caixa inteira retirada. É sempre achadas + faltando.
   * Na ordem da tela: empresa (código), ano (o mais novo primeiro), departamento, número.
   */
  esperadas: Caixa[];
  /** esperadas e já lidas (na ordem da tela) */
  achadas: Caixa[];
  /** esperadas e ainda não lidas (na ordem da tela); antes da primeira leitura, são todas */
  faltando: Caixa[];
  /** do lugar, com a caixa inteira retirada e NÃO lidas: já entram explicadas e não contam como faltando (na ordem da tela) */
  fora: CaixaRetirada[];
  /** do lugar, constam retiradas, mas foram lidas ali (na ordem da tela) */
  aquiMasRetiradas: CaixaRetirada[];
  /** lidas ali, mas o sistema diz outro lugar; `lugar` como em LeituraNaConferencia (na ordem da leitura) */
  deOutroLugar: { caixa: Caixa; lugar: string }[];
  /** lidas ali, mas constam entregues ao cliente ou descartadas (na ordem da leitura) */
  sairam: { caixa: Caixa; como: ComoSaiu }[];
  /** os ids lidos que não são de caixa nenhuma, cada um uma vez (na ordem da leitura) */
  desconhecidas: string[];
  /**
   * Uma frase por fato, prontas para a tela, na ordem de mostrar (sem frase para o que é zero). A primeira é a contagem das
   * esperadas. 'Faltam N.' e o 'não está aqui' das retiradas só aparecem depois de pelo menos uma leitura (qualquer uma):
   * antes disso ainda não se conferiu.
   */
  frases: string[];
  /**
   * Tudo o que se esperava foi lido e não apareceu nada a mais (nem retirada lida ali). As de `fora` não contam como
   * diferença. Numa fileira sem nada esperado e sem leitura também é true.
   */
  semDiferenca: boolean;
}

/** A caixa está gravada nesta prateleira e fileira, escrita de um jeito ou de outro. */
function eDoLugar(c: Caixa, lugar: Lugar): boolean {
  const l = lerLugar(c.local);
  return !!l && l.prateleira === lugar.prateleira && l.fileira === lugar.fileira;
}

/** A mesma ordem da lista de caixas (buscar). */
const naOrdemDaTela = (a: Caixa, b: Caixa) => a.codigo - b.codigo || b.ano - a.ano || a.departamento.localeCompare(b.departamento) || a.numero - b.numero;

/**
 * As caixas que o sistema diz estarem num lugar, no escritório (sem as entregues ao cliente e as descartadas), na ordem da
 * tela. As com a caixa inteira retirada VÊM na lista: quem mostra marca pela retiradaAberta(caixa.retiradas).
 */
export function caixasDoLugar(caixas: readonly Caixa[], lugar: Lugar): Caixa[] {
  return caixas.filter(c => !saiuDoEscritorio(c) && eDoLugar(c, lugar)).sort(naOrdemDaTela);
}

/** O que é uma caixa lida ali (sem olhar se é repetida). */
function classificar(caixa: Caixa, lugar: Lugar): Exclude<LeituraNaConferencia, { tipo: 'repetida' | 'desconhecida' }> {
  if (saiuDoEscritorio(caixa)) return { tipo: 'saiu', caixa, como: caixa.devolvidaEm ? 'entregue ao cliente' : 'descartada' };
  if (!eDoLugar(caixa, lugar)) {
    const l = lerLugar(caixa.local);
    return { tipo: 'de-outro-lugar', caixa, lugar: l ? rotuloDoLugar(l) : caixa.local.trim() || 'sem prateleira' };
  }
  const r = retiradaAberta(caixa.retiradas);
  return r ? { tipo: 'consta-retirada', caixa, com: r.quem, desde: r.em } : { tipo: 'no-lugar', caixa };
}

/**
 * O que significa ler `id` agora. `jaLidos` são os ids lidos ANTES desta leitura (sem o `id` de agora; com ele, a resposta é
 * 'repetida'). `caixas` é o arquivo inteiro, não só o da fileira.
 */
export function leituraNaConferencia(caixas: readonly Caixa[], lugar: Lugar, jaLidos: readonly string[], id: string): LeituraNaConferencia {
  const caixa = caixas.find(c => c.id === id);
  if (!caixa) return { tipo: 'desconhecida', id };
  return jaLidos.includes(id) ? { tipo: 'repetida', caixa } : classificar(caixa, lugar);
}

const plural = (n: number, um: string, varios: string) => n + ' ' + (n === 1 ? um : varios);

/** O resumo do 'Terminar', em cima das que faltaram: 'Faltaram 2 caixas.'; '' quando não faltou nenhuma. */
export function fraseDoFimDaConferencia(c: Pick<Conferencia, 'faltando'>): string {
  const n = c.faltando.length;
  return n ? (n === 1 ? 'Faltou 1 caixa.' : 'Faltaram ' + n + ' caixas.') : '';
}

function frasesDaConferencia(c: Omit<Conferencia, 'frases' | 'semDiferenca'>, temLeitura: boolean): string[] {
  const frases: string[] = [];
  const total = c.esperadas.length;
  const faltam = c.faltando.length;
  if (total) {
    if (faltam) frases.push(c.achadas.length + ' de ' + total + (total === 1 ? ' conferida.' : ' conferidas.'));
    else frases.push(total === 1 ? 'A caixa está no lugar.' : 'As ' + total + ' caixas estão no lugar.');
    if (faltam && temLeitura) frases.push((faltam === 1 ? 'Falta ' : 'Faltam ') + faltam + '.');
  } else if (!c.fora.length && !c.aquiMasRetiradas.length) {
    // só com caixa retirada a fileira não está vazia no sistema: as frases delas já explicam
    frases.push('O sistema não tem caixa nesta fileira.');
  }
  const outras = c.deOutroLugar.length;
  if (outras) frases.push(plural(outras, 'é de outro lugar.', 'são de outro lugar.'));
  const aqui = c.aquiMasRetiradas.length;
  if (aqui) frases.push(plural(aqui, 'consta retirada, mas está aqui.', 'constam retiradas, mas estão aqui.'));
  const fora = c.fora.length;
  if (fora) {
    const com = '(com ' + c.fora[0].com + ').';
    frases.push(temLeitura ? plural(fora, 'consta retirada e não está aqui ' + com, 'constam retiradas e não estão aqui.') : plural(fora, 'consta retirada ' + com, 'constam retiradas.'));
  }
  const entregues = c.sairam.filter(s => s.como === 'entregue ao cliente').length;
  if (entregues) frases.push(plural(entregues, 'consta como entregue ao cliente, mas está aqui.', 'constam como entregues ao cliente, mas estão aqui.'));
  const descartadas = c.sairam.length - entregues;
  if (descartadas) frases.push(plural(descartadas, 'consta como descartada, mas está aqui.', 'constam como descartadas, mas estão aqui.'));
  const estranhas = c.desconhecidas.length;
  if (estranhas) frases.push(plural(estranhas, 'código não é de caixa do arquivo.', 'códigos não são de caixa do arquivo.'));
  return frases;
}

/**
 * A conferência da fileira com tudo o que já foi lido. `caixas` é o arquivo inteiro; `lidos` são os ids na ordem da leitura
 * (repetição conta uma vez). Item a mais não impede nada: é só informação.
 */
export function conferirFileira(caixas: readonly Caixa[], lugar: Lugar, lidos: readonly string[]): Conferencia {
  const porId = new Map(caixas.map(c => [c.id, c]));
  const unicos = new Set(lidos);
  const r: Omit<Conferencia, 'frases' | 'semDiferenca'> = { lugar, esperadas: [], achadas: [], faltando: [], fora: [], aquiMasRetiradas: [], deOutroLugar: [], sairam: [], desconhecidas: [] };

  // as da fileira: pela ordem da tela
  for (const caixa of caixasDoLugar(caixas, lugar)) {
    const retirada = retiradaAberta(caixa.retiradas);
    const lida = unicos.has(caixa.id);
    if (retirada) (lida ? r.aquiMasRetiradas : r.fora).push({ caixa, com: retirada.quem, desde: retirada.em });
    else {
      r.esperadas.push(caixa);
      (lida ? r.achadas : r.faltando).push(caixa);
    }
  }

  // o que apareceu e não é da fileira: pela ordem da leitura
  for (const id of unicos) {
    const caixa = porId.get(id);
    if (!caixa) { r.desconhecidas.push(id); continue; }
    const l = classificar(caixa, lugar);
    if (l.tipo === 'de-outro-lugar') r.deOutroLugar.push({ caixa, lugar: l.lugar });
    else if (l.tipo === 'saiu') r.sairam.push({ caixa, como: l.como });
  }

  return {
    ...r,
    frases: frasesDaConferencia(r, unicos.size > 0),
    semDiferenca: !r.faltando.length && !r.aquiMasRetiradas.length && !r.deOutroLugar.length && !r.sairam.length && !r.desconhecidas.length,
  };
}
