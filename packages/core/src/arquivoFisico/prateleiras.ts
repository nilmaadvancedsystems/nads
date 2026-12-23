// O mapa do arquivo físico (23/12/2026: a tela refeita abre nas prateleiras): quantas caixas há em cada prateleira e fileira,
// o que está fora, as que não têm lugar nas prateleiras, as linhas de uma fileira e a mudança de lugar. O lugar da caixa é
// casado por lerLugar dos dois lados ("P4-F2" e "Prateleira 4 · Fileira 2" são o mesmo). Tudo puro.
import { diaEmBrasilia } from '../formatos';
import {
  buscar, codigoDaCaixa, devolucaoLiberadaEm, retiradaAberta, saiuDoEscritorio, situacaoDaCaixa,
  type Alvo, type Caixa, type Departamento, type FiltroDoArquivo, type Retirada, type SituacaoDaCaixa,
} from './caixas';
import { FILEIRAS_PADRAO, PRATELEIRAS_PADRAO, rotuloDoLugar, lerLugar, type Lugar } from './locais';
import { compararCaixas, dataBr, diasCorridos, listaEscrita, localEscrito, lugarDaCaixa, mesesDosEnvelopes, nomeDoEnvelope, resumoDosEnvelopes, simples } from './textos';

export { mesesDosEnvelopes };

/** A Fileira 1 é a de cima no desenho? É a ÚNICA chave: em false, o mapa vem com a Fileira 1 embaixo. */
export const FILEIRA_1_EM_CIMA = true;
/** Quantas etiquetas de caixa saem numa folha. */
export const ETIQUETAS_POR_FOLHA = 2;
/** Fora há mais dias que isto, fica em cor de perigo. */
export const DIAS_PARA_COBRAR = 7;
/** Quantos códigos de empresa cabem escritos numa célula do mapa; o resto vira '+N'. */
export const CODIGOS_NA_CELULA = 6;
/** Até aqui as etiquetas imprimem direto; acima, a tela pergunta antes (é quando o engano custa papel). */
export const FOLHAS_SEM_PERGUNTAR = 10;
/** Desfazer não imprime: as etiquetas que saíram ficam com o lugar para onde a caixa tinha ido. */
export const AVISO_DAS_ETIQUETAS_AO_DESFAZER = 'As etiquetas impressas trazem o outro lugar.';

// ---------------------------------------------------------------------------------------------------------------------
// a linha de uma caixa (a fileira, a lista de todas, a devolução)
// ---------------------------------------------------------------------------------------------------------------------

/** Uma coisa fora do lugar: a caixa inteira (alvo.envelope null) ou um envelope dela. */
export interface CoisaFora {
  /** única na lista toda: 'id da caixa' ou 'id da caixa/id do envelope' */
  chave: string;
  /** o id da caixa */
  caixa: string;
  alvo: Alvo;
  retirada: Retirada;
  dias: number;
  /** 'hoje', 'há 1 dia', 'há 4 dias' */
  haQuanto: string;
  /** passou de DIAS_PARA_COBRAR */
  atrasada: boolean;
  /** 'Envelope 03/2023 com Clara há 4 dias' ou 'Caixa inteira com Vitor há 12 dias' */
  texto: string;
}

/** A caixa pronta para uma linha de tabela ou um cartão. */
export interface LinhaDaCaixa {
  /** o id da caixa */
  id: string;
  caixa: Caixa;
  /** '001' */
  numero: string;
  /** o lugar já no jeito padrão ('Prateleira 4 · Fileira 2'), o texto livre como está, ou 'Sem prateleira' */
  local: string;
  /** null quando não é uma prateleira e fileira */
  lugar: Lugar | null;
  /** '12 · jan–dez', '3' (sem envelope de mês) ou 'nenhum' */
  envelopes: string;
  /** só os meses, os seguidos juntos: 'jan–jun, ago', 'dez/2025, jan–nov', 'jan–dez + 2 outros' ou 'nenhum' */
  meses: string;
  /** onde ir buscar: o lugar, 'Sem prateleira', 'Com o cliente' ou 'Descartada' (a que saiu não manda ninguém à prateleira) */
  ondeEsta: string;
  /** só da que saiu e tinha lugar: 'Ficava na Prateleira 2 · Fileira 1' ou 'Ficava em Sala dos fundos'; senão '' */
  localDeAntes: string;
  situacao: SituacaoDaCaixa;
  /** o que está fora, o mais antigo primeiro; vazio, a tela não mostra selo nem aviso */
  fora: CoisaFora[];
  /** já passou do prazo no escritório e ainda está aqui */
  podeVoltar: boolean;
  /** o texto fraco da linha: 'já pode voltar para o cliente', 'Com o cliente desde dd/mm/aaaa', 'Descartada em dd/mm/aaaa' ou '' */
  aviso: string;
}

/** A linha de uma caixa. `agora` conta os dias (de calendário, em Brasília) e o prazo. */
export function linhaDaCaixa(c: Caixa, agora: Date): LinhaDaCaixa {
  return linha(c, agora, diaEmBrasilia(agora));
}

/** O que está fora de uma caixa, o mais antigo primeiro (nada, quando ela já saiu do escritório). */
export function coisasFora(c: Caixa, agora: Date): CoisaFora[] {
  if (saiuDoEscritorio(c)) return [];
  const fora: CoisaFora[] = [];
  const por = (envelope: string | null, retirada: Retirada | null, oQue: string) => {
    if (!retirada) return;
    const dias = diasCorridos(retirada.em, agora);
    fora.push({
      chave: envelope == null ? c.id : c.id + '/' + envelope, caixa: c.id, alvo: { envelope }, retirada, dias, haQuanto: haQuantosDias(dias),
      atrasada: dias > DIAS_PARA_COBRAR, texto: oQue + ' ' + comQuem(retirada, dias),
    });
  };
  por(null, retiradaAberta(c.retiradas), 'Caixa inteira');
  for (const e of c.envelopes) por(e.id, retiradaAberta(e.retiradas), 'Envelope ' + nomeDoEnvelope(e));
  return fora.sort((a, b) => a.retirada.em.localeCompare(b.retirada.em));
}

/** 'com Clara há 4 dias' ou 'com Clara desde hoje'. */
export const comQuem = (r: Pick<Retirada, 'quem'>, dias: number) => 'com ' + (r.quem || 'alguém') + ' ' + (dias === 0 ? 'desde hoje' : haQuantosDias(dias));

function linha(c: Caixa, agora: Date, hoje: string): LinhaDaCaixa {
  const podeVoltar = !saiuDoEscritorio(c) && devolucaoLiberadaEm(c) <= hoje;
  const escrito = localEscrito(c.local);
  return {
    ondeEsta: c.devolvidaEm ? 'Com o cliente' : c.descartadaEm ? 'Descartada' : escrito,
    localDeAntes: saiuDoEscritorio(c) && c.local.trim() ? (lerLugar(c.local) ? 'Ficava na ' : 'Ficava em ') + escrito : '',
    meses: mesesDosEnvelopes(c),
    id: c.id, caixa: c, numero: codigoDaCaixa(c.numero), local: escrito, lugar: lugarDaCaixa(c.local),
    envelopes: resumoDosEnvelopes(c), situacao: situacaoDaCaixa(c), fora: coisasFora(c, agora), podeVoltar,
    aviso: c.devolvidaEm ? 'Com o cliente desde ' + dataBr(c.devolvidaEm)
      : c.descartadaEm ? 'Descartada em ' + dataBr(c.descartadaEm)
        : podeVoltar ? 'já pode voltar para o cliente' : '',
  };
}

/** Todas as caixas do filtro (a página "Todas as caixas"), na ordem de `buscar`: código, ano mais novo, departamento, caixa. */
export function linhasDaLista(caixas: readonly Caixa[], filtro: FiltroDoArquivo, agora: Date): LinhaDaCaixa[] {
  const hoje = diaEmBrasilia(agora);
  // o lugar é casado aqui, por lerLugar dos dois lados
  const { local, ...resto } = filtro;
  const achadas = buscar(local ? caixas.filter(c => mesmoLocal(c.local, local)) : caixas, resto);
  return achadas.map(a => linha(a.caixa, agora, hoje));
}

/** As colunas que só aparecem quando dizem algo: o ano, se há mais de um; a caixa, se alguma não é a 001. */
export function colunasDaLista(linhas: readonly LinhaDaCaixa[]): { ano: boolean; caixa: boolean } {
  return { ano: new Set(linhas.map(l => l.caixa.ano)).size > 1, caixa: linhas.some(l => l.caixa.numero !== 1) };
}

/** 'hoje', 'há 1 dia', 'há 12 dias'. */
export function haQuantosDias(dias: number): string {
  return dias <= 0 ? 'hoje' : dias === 1 ? 'há 1 dia' : 'há ' + dias + ' dias';
}

// ---------------------------------------------------------------------------------------------------------------------
// o mapa
// ---------------------------------------------------------------------------------------------------------------------

export interface CelulaDoMapa {
  lugar: Lugar;
  /** 'Prateleira 4 · Fileira 2': o valor de ?local= */
  local: string;
  /** quantas caixas no escritório têm este lugar (a retirada conta: ele é dela) */
  caixas: number;
  /** '14 caixas', '1 caixa' ou 'vazia' */
  rotulo: string;
  /** quantas coisas estão fora (caixas inteiras + envelopes) */
  fora: number;
  /** '1 retirado', '2 retirados' ou '' */
  rotuloDeFora: string;
  /** os anos das caixas, do mais novo para o mais velho */
  anos: number[];
  /** o title do botão: 'Anos 2023 e 2022' ou '' */
  titulo: string;
  /** o aria-label do botão: 'Prateleira 4, Fileira 2: 2023, 14 caixas, 1 retirado' */
  nome: string;
  /** '2026', '2026 e 2025', '2022 a 2026' (três ou mais) ou '' */
  rotuloDosAnos: string;
  /** os códigos das empresas da fileira, sem repetir, em ordem */
  codigos: number[];
  /** '14 27 33 41 62 141 +6' ou '' */
  rotuloDosCodigos: string;
  /** '14 a 903', '14' ou '' */
  faixaDeCodigos: string;
  /** os tipos presentes ('PJ-F'…), sem repetir, em ordem alfabética */
  tipos: string[];
  /** há algo retirado há mais de DIAS_PARA_COBRAR dias (só com `agora` em mapaDoArquivo) */
  atrasada: boolean;
}

export interface ResumoDaPrateleira {
  prateleira: number;
  caixas: number;
  /** do mais novo para o mais velho */
  anos: number[];
  /** a mesma regra da célula */
  rotuloDosAnos: string;
  /** o ano com mais caixas (no empate, o mais novo); null sem caixa */
  anoMaisComum: number | null;
}

export interface MapaDoArquivo {
  /** 1 a 6, ou mais se houver caixa depois */
  prateleiras: number[];
  /** na ordem de desenhar, de cima para baixo (FILEIRA_1_EM_CIMA) */
  fileiras: number[];
  /** as linhas da grade, na ordem de `fileiras`; dentro de cada uma, uma célula por prateleira */
  linhas: CelulaDoMapa[][];
  /** as caixas no escritório sem lugar, com o lugar escrito à mão ou com um número absurdo de prateleira ou fileira */
  foraDasPrateleiras: Caixa[];
  /** '4 caixas sem prateleira', '1 caixa sem prateleira' ou '' */
  rotuloForaDasPrateleiras: string;
  /** na ordem de `prateleiras` */
  resumoDasPrateleiras: ResumoDaPrateleira[];
  /** o link para a página "Todas as caixas": 'Ver todas as 74 caixas', 'Ver a caixa' ou '' */
  rotuloDeTodas: string;
  /** quantas caixas estão no escritório */
  total: number;
}

/** Os primeiros códigos separados por espaço e o resto contado: '14 27 33 41 62 141 +6'. O celular pode pedir outro limite. */
export function rotuloDosCodigos(codigos: readonly number[], limite: number = CODIGOS_NA_CELULA): string {
  const resto = codigos.length - limite;
  return codigos.slice(0, limite).join(' ') + (resto > 0 ? ' +' + resto : '');
}

/** Os anos, já do mais novo para o mais velho: um ou dois por extenso; com mais, o intervalo, do menor ao maior. */
function intervaloDeAnos(anos: readonly number[]): string {
  return anos.length < 3 ? listaEscrita(anos) : anos[anos.length - 1] + ' a ' + anos[0];
}

/** O mapa inteiro, numa passada (as caixas que saíram do escritório não contam). Mínimo de 6 × 6. Sem `agora`, nada é `atrasada`. */
export function mapaDoArquivo(caixas: readonly Caixa[], agora?: Date): MapaDoArquivo {
  interface Fileira { caixas: number; fora: number; atrasada: boolean; anos: Map<number, number>; codigos: Set<number>; tipos: Set<string> }
  const porLugar = new Map<string, Fileira>();
  const chave = (prateleira: number, fileira: number) => prateleira + '/' + fileira;
  const foraDasPrateleiras: Caixa[] = [];
  let prateleiras = PRATELEIRAS_PADRAO, fileiras = FILEIRAS_PADRAO, total = 0;
  for (const c of caixas) {
    if (saiuDoEscritorio(c)) continue;
    total++;
    const l = lugarDaCaixa(c.local);
    if (!l) { foraDasPrateleiras.push(c); continue; }
    prateleiras = Math.max(prateleiras, l.prateleira);
    fileiras = Math.max(fileiras, l.fileira);
    const k = chave(l.prateleira, l.fileira);
    let x = porLugar.get(k);
    if (!x) porLugar.set(k, x = { caixas: 0, fora: 0, atrasada: false, anos: new Map(), codigos: new Set(), tipos: new Set() });
    x.caixas++;
    x.anos.set(c.ano, (x.anos.get(c.ano) ?? 0) + 1);
    x.codigos.add(c.codigo);
    if (c.tipo) x.tipos.add(c.tipo);
    for (const retiradas of [c.retiradas, ...c.envelopes.map(e => e.retiradas)]) {
      const r = retiradaAberta(retiradas);
      if (!r) continue;
      x.fora++;
      if (agora && diasCorridos(r.em, agora) > DIAS_PARA_COBRAR) x.atrasada = true;
    }
  }
  const ate = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
  const celula = (prateleira: number, fileira: number): CelulaDoMapa => {
    const x = porLugar.get(chave(prateleira, fileira));
    const quantas = x?.caixas ?? 0, fora = x?.fora ?? 0;
    const anos = x ? [...x.anos.keys()].sort((a, b) => b - a) : [];
    const codigos = x ? [...x.codigos].sort((a, b) => a - b) : [];
    const rotuloDosAnos = intervaloDeAnos(anos);
    const rotulo = quantas ? rotuloDeCaixas(quantas) : 'vazia';
    const rotuloDeFora = fora ? fora + (fora === 1 ? ' retirado' : ' retirados') : '';
    return {
      lugar: { prateleira, fileira }, local: rotuloDoLugar({ prateleira, fileira }), caixas: quantas, rotulo, fora, rotuloDeFora, anos,
      titulo: anos.length ? (anos.length === 1 ? 'Ano ' : 'Anos ') + listaEscrita(anos) : '',
      nome: 'Prateleira ' + prateleira + ', Fileira ' + fileira + ': ' + (rotuloDosAnos ? rotuloDosAnos + ', ' : '') + rotulo + (rotuloDeFora ? ', ' + rotuloDeFora : ''),
      rotuloDosAnos, codigos, rotuloDosCodigos: rotuloDosCodigos(codigos),
      faixaDeCodigos: codigos.length > 1 ? codigos[0] + ' a ' + codigos[codigos.length - 1] : codigos.join(''),
      tipos: x ? [...x.tipos].sort() : [], atrasada: x?.atrasada ?? false,
    };
  };
  const resumo = (prateleira: number): ResumoDaPrateleira => {
    const porAno = new Map<number, number>();
    for (let f = 1; f <= fileiras; f++) for (const [ano, n] of porLugar.get(chave(prateleira, f))?.anos ?? []) porAno.set(ano, (porAno.get(ano) ?? 0) + n);
    const anos = [...porAno.keys()].sort((a, b) => b - a);
    let anoMaisComum: number | null = null, maior = 0, quantas = 0;
    // do mais novo para o mais velho, e só troca quem tiver MAIS: no empate fica o mais novo
    for (const ano of anos) {
      const n = porAno.get(ano) ?? 0;
      quantas += n;
      if (n > maior) { maior = n; anoMaisComum = ano; }
    }
    return { prateleira, caixas: quantas, anos, rotuloDosAnos: intervaloDeAnos(anos), anoMaisComum };
  };
  const ps = ate(prateleiras);
  const fs = FILEIRA_1_EM_CIMA ? ate(fileiras) : ate(fileiras).reverse();
  return {
    prateleiras: ps, fileiras: fs, linhas: fs.map(f => ps.map(p => celula(p, f))), foraDasPrateleiras: foraDasPrateleiras.sort(compararCaixas),
    rotuloForaDasPrateleiras: foraDasPrateleiras.length ? rotuloDeCaixas(foraDasPrateleiras.length) + ' sem prateleira' : '', total,
    // o mesmo número que "Todas as caixas" lista sem filtro ('ativas' deixa de fora as que saíram, como o total)
    resumoDasPrateleiras: ps.map(resumo), rotuloDeTodas: total > 1 ? 'Ver todas as ' + total + ' caixas' : total ? 'Ver a caixa' : '',
  };
}

/** As fileiras de uma prateleira, na ordem de desenhar (os chips do celular). */
export function fileirasDaPrateleira(mapa: MapaDoArquivo, prateleira: number): CelulaDoMapa[] {
  return mapa.linhas.flatMap(l => l.filter(c => c.lugar.prateleira === prateleira));
}

/** As linhas das caixas de um lugar, por código, ano mais novo e caixa (as que saíram do escritório não entram). */
export function linhasDoLugar(caixas: readonly Caixa[], lugar: Lugar, agora: Date): LinhaDaCaixa[] {
  const hoje = diaEmBrasilia(agora);
  return caixas.filter(c => !saiuDoEscritorio(c) && mesmoLugar(lerLugar(c.local), lugar)).sort(compararCaixas).map(c => linha(c, agora, hoje));
}

/** As linhas das que estão fora das prateleiras, na mesma ordem. */
export function linhasForaDasPrateleiras(mapa: MapaDoArquivo, agora: Date): LinhaDaCaixa[] {
  const hoje = diaEmBrasilia(agora);
  return mapa.foraDasPrateleiras.map(c => linha(c, agora, hoje));
}

/** A fileira anterior (-1) ou a próxima (1); da última de uma prateleira passa para a primeira da seguinte. null nas pontas. */
export function fileiraVizinha(mapa: Pick<MapaDoArquivo, 'prateleiras' | 'fileiras'>, lugar: Lugar, passo: -1 | 1): Lugar | null {
  // pelos números, não pela ordem do desenho: a próxima é a próxima mesmo com a Fileira 1 embaixo
  const ultimaFileira = Math.max(...mapa.fileiras), ultimaPrateleira = Math.max(...mapa.prateleiras);
  let { prateleira, fileira } = lugar;
  fileira += passo;
  if (fileira < 1) { prateleira--; fileira = ultimaFileira; }
  else if (fileira > ultimaFileira) { prateleira++; fileira = 1; }
  return prateleira < 1 || prateleira > ultimaPrateleira ? null : { prateleira, fileira };
}

/** Ordena lugares: prateleira, depois fileira; sem lugar (null) no fim. */
export function compararLugares(a: Lugar | null, b: Lugar | null): number {
  if (!a || !b) return a ? -1 : b ? 1 : 0;
  return a.prateleira - b.prateleira || a.fileira - b.fileira;
}

/** O mesmo lugar, escrito de um jeito ou de outro; textos livres comparam sem acento nem maiúscula. */
export function mesmoLocal(a: string, b: string): boolean {
  const la = lerLugar(a), lb = lerLugar(b);
  return la || lb ? mesmoLugar(la, lb) : simples(a) === simples(b);
}

function mesmoLugar(a: Lugar | null, b: Lugar | null): boolean {
  return !!a && !!b && a.prateleira === b.prateleira && a.fileira === b.fileira;
}

// ---------------------------------------------------------------------------------------------------------------------
// mudar de lugar e as etiquetas
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Muda só o lugar (e quem atualizou). Recusa a caixa que já saiu do escritório e o local vazio. Se ela já está lá, volta a
 * mesma caixa, sem problema, com `jaEstava`.
 */
export function mudarDeLugar(c: Caixa, local: string, quem: string, agora: string): { caixa: Caixa; problema: string; jaEstava: boolean } {
  const novo = local.trim();
  if (saiuDoEscritorio(c)) return { caixa: c, problema: 'A caixa já saiu do escritório.', jaEstava: false };
  if (!novo) return { caixa: c, problema: 'Escolha a prateleira e a fileira.', jaEstava: false };
  if (mesmoLocal(c.local, novo)) return { caixa: c, problema: '', jaEstava: true };
  return { caixa: { ...c, local: novo, atualizadaEm: agora, atualizadaPor: quem }, problema: '', jaEstava: false };
}

/** O que a janela de mover diz em cima dos campos, para ninguém precisar lembrar de onde as caixas estão saindo. */
export function ondeEstaoHoje(caixas: readonly Pick<Caixa, 'local'>[]): string {
  const locais: string[] = [];
  let semLugar = 0;
  for (const c of caixas) {
    // sem prateleira não é um lugar: não entra na conta dos lugares, é dito à parte
    if (!c.local.trim()) semLugar++;
    else if (!locais.some(l => mesmoLocal(l, c.local))) locais.push(c.local);
  }
  if (!locais.length) return semLugar ? 'Hoje sem prateleira.' : '';
  const onde = locais.length > 1 ? 'Hoje em ' + locais.length + ' lugares diferentes' : (lerLugar(locais[0]) ? 'Hoje na ' : 'Hoje em ') + localEscrito(locais[0]);
  return onde + (semLugar ? '; ' + semLugar + ' sem prateleira' : '') + '.';
}

/** As opções do campo Fileira, com o que já há em cada uma: 'Fileira 3 · vazia', 'Fileira 4 · 5 caixas'. */
export function opcoesDeFileira(mapa: MapaDoArquivo, prateleira: number): { fileira: number; rotulo: string }[] {
  // pelo número, mesmo com a Fileira 1 desenhada embaixo
  return fileirasDaPrateleira(mapa, prateleira).sort((a, b) => a.lugar.fileira - b.lugar.fileira)
    .map(c => ({ fileira: c.lugar.fileira, rotulo: 'Fileira ' + c.lugar.fileira + ' · ' + c.rotulo }));
}

/** '3 caixas foram para Prateleira 4 · Fileira 2.' */
export function fraseDoMovimento(quantas: number, local: string): string {
  return rotuloDeCaixas(quantas) + (quantas === 1 ? ' foi para ' : ' foram para ') + localEscrito(local) + '.';
}

/**
 * Como desfazer uma mudança de lugar: um grupo por lugar antigo (uma gravação em lote para cada). As que não tinham lugar não
 * voltam, porque mudarDeLugar recusa o lugar vazio: são só contadas.
 */
export function planoParaDesfazer(movidas: readonly { id: string; localAntigo: string }[]): { grupos: { local: string; ids: string[] }[]; semLugarAntes: number } {
  const grupos: { local: string; ids: string[] }[] = [];
  let semLugarAntes = 0;
  for (const m of movidas) {
    const local = m.localAntigo.trim();
    if (!local) { semLugarAntes++; continue; }
    const grupo = grupos.find(g => mesmoLocal(g.local, local));
    if (grupo) grupo.ids.push(m.id); else grupos.push({ local, ids: [m.id] });
  }
  return { grupos, semLugarAntes };
}

/**
 * O que dizer depois de desfazer. `falharam`: quantas tinham para onde voltar e a gravação não deu. Com nada de volta e alguma
 * falha, '' (quem explica é o erro: dizer que não tinham lugar seria mentira).
 */
export function fraseDoDesfeito(voltaram: number, semLugarAntes: number, falharam = 0): string {
  if (!voltaram) return semLugarAntes && !falharam ? 'Nenhuma tinha lugar antes: nada a desfazer.' : '';
  if (!semLugarAntes) return rotuloDeCaixas(voltaram) + (voltaram === 1 ? ' voltou' : ' voltaram') + ' para o lugar de antes.';
  return voltaram + (voltaram === 1 ? ' voltou; ' : ' voltaram; ') + semLugarAntes + (semLugarAntes === 1 ? ' não tinha' : ' não tinham') + ' lugar antes.';
}

/** O botão que já diz quanto papel vai sair: 'Imprimir 3 etiquetas (2 folhas)'. */
export function rotuloDeImprimirEtiquetas(quantas: number): string {
  return 'Imprimir ' + quantas + (quantas === 1 ? ' etiqueta' : ' etiquetas') + ' (' + rotuloDeFolhas(folhasDeEtiquetas(quantas)) + ')';
}

/** Quantas folhas gastam N etiquetas de caixa (duas por folha): 5 → 3. */
export function folhasDeEtiquetas(quantas: number): number {
  return Math.ceil(Math.max(0, quantas) / ETIQUETAS_POR_FOLHA);
}

/** '1 folha', '3 folhas'. */
export function rotuloDeFolhas(folhas: number): string {
  return folhas + (folhas === 1 ? ' folha' : ' folhas');
}

/** '1 caixa', '14 caixas'. */
export function rotuloDeCaixas(quantas: number): string {
  return quantas + (quantas === 1 ? ' caixa' : ' caixas');
}

/** Quem é a caixa no cabeçalho da janela: 'Caixa 001 · 2026 · PJ-F · Fiscal'. */
export function subtituloDaCaixa(c: Pick<Caixa, 'numero' | 'ano' | 'tipo'> & { departamento: Departamento }): string {
  return ['Caixa ' + codigoDaCaixa(c.numero), c.ano, c.tipo, c.departamento].filter(Boolean).join(' · ');
}
