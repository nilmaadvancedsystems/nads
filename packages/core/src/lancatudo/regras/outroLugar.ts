// O comprovante de outro mês ou banco (18/12/2026): o "sem linha" do mês e da conta abertos que casaria em outra conta bancária
// da empresa (no mesmo mês ou em outro) ou que é de outro mês. A tela mostra onde e oferece "levar": move só o REGISTRO do
// comprovante de um documento de mês (ou de uma conta) para outro; o arquivo fica onde está no Drive e o driveId é o mesmo.
// Decisões do dono (18/12/2026): leva todos de uma vez com uma confirmação; se o extrato de lá ainda não chegou, só avisa (não
// leva); o levado não volta na importação do Drive do mês de onde saiu. Tudo aqui é puro: quem lê e grava é a tela.
import type { LevadoDoMes, Lugar, MesDoLancatudo } from '../tipos';
import { casarComprovantes, podeCasarCom, type ComprovanteDoLancatudo, type LinhaParaCasar } from './comprovantes';
import { comprovantesDoMes, mesmoComprovante } from './mudancas';

/** os dias antes e depois do mês em que o comprovante ainda casa com o extrato dele (o casamento aceita até 3 dias) */
export const FOLGA_DO_MES_EM_DIAS = 3;
const DIA = 86_400_000;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** A data ('aaaa-mm-dd') está no mês ('aaaa-mm') ou na folga em volta dele? Sem data lida, está (não há o que dizer). */
export function dentroDaFolga(data: string, competencia: string): boolean {
  const [a, m] = competencia.split('-').map(Number);
  if (!a || !m || !DATA.test(data)) return true;
  const t = Date.parse(data + 'T00:00:00Z');
  return t >= Date.UTC(a, m - 1, 1) - FOLGA_DO_MES_EM_DIAS * DIA && t <= Date.UTC(a, m, 1) + (FOLGA_DO_MES_EM_DIAS - 1) * DIA;
}

const mesDe = (t: number) => new Date(t).toISOString().slice(0, 7);
/** Os meses em que o comprovante pode ter linha: os da data menos 3 dias e mais 3 dias; sem data, só o aberto. */
export function mesesParaProcurar(c: Pick<ComprovanteDoLancatudo, 'data'>, competencia: string): string[] {
  if (!DATA.test(c.data)) return [competencia];
  const t = Date.parse(c.data + 'T00:00:00Z');
  return [...new Set([mesDe(t - FOLGA_DO_MES_EM_DIAS * DIA), mesDe(t), mesDe(t + FOLGA_DO_MES_EM_DIAS * DIA)])];
}

/** O extrato de uma conta bancária num mês, como a tela já tem (o Extrator em memória). */
export interface ExtratoDeUmLugar extends Lugar {
  linhas: readonly LinhaParaCasar[];
  /** o número da conta no Cadastro (o comprovante de outra conta do mesmo banco não casa) */
  contaDoExtrato?: string;
  /** os comprovantes que já estão lá; só quando o documento daquele mês já está em memória (senão, nenhuma leitura a mais) */
  comprovantesLa?: readonly ComprovanteDoLancatudo[];
}

/** a linha de lá, para a tela dizer qual é */
export interface LinhaDeOutroLugar { data: string; historico: string; valor: number }

/**
 * Onde o comprovante casaria: numa linha de um lugar só ('linha', o que dá para levar), em mais de um ('varios', a pessoa
 * escolhe), ou só a data diz que é de outro mês ('data': só avisa; semExtrato = o extrato desta conta lá ainda não chegou).
 */
export type OutroLugar =
  | { por: 'linha'; destino: Lugar; linha: LinhaDeOutroLugar }
  | { por: 'varios'; destinos: { destino: Lugar; linha: LinhaDeOutroLugar }[] }
  | { por: 'data'; competencia: string; semExtrato: boolean };

const MAXIMO_DE_DESTINOS = 3;
/** sem a linha e as recusadas: as chaves eram de linhas de onde ele estava */
const semLugar = (c: ComprovanteDoLancatudo): ComprovanteDoLancatudo => {
  const resto = { ...c };
  delete resto.linha;
  delete resto.recusadas;
  return resto;
};

/**
 * O outro lugar de cada comprovante sem linha (id → onde), só com o que a tela já tem. Fica de fora o que tem linha AQUI que
 * poderia ser dele (é disputa de linha: o seletor resolve), salvo os de `deOutraConta` (a conta impressa não é a daqui). Cada
 * lugar é simulado com o próprio casamento, com os comprovantes que já estão lá: dois de R$ 100 para uma linha só de lá dão um
 * só; a linha de lá já casada com um de lá não é oferecida.
 */
export function outrosLugares(semLinha: readonly ComprovanteDoLancatudo[], extratos: readonly ExtratoDeUmLugar[], aqui: Lugar & { contaDoExtrato?: string },
  linhasDaqui: readonly LinhaParaCasar[], deOutraConta: ReadonlySet<string> = new Set()): Map<string, OutroLugar> {
  const out = new Map<string, OutroLugar>();
  const candidatos = semLinha.filter(c => c.valor > 0 && (deOutraConta.has(c.id)
    || !linhasDaqui.some(l => !c.recusadas?.includes(l.chave) && podeCasarCom(c, l, aqui.contaDoExtrato))));
  if (!candidatos.length) return out;
  const achados = new Map<string, { destino: Lugar; linha: LinhaDeOutroLugar; dias: number }[]>();
  for (const x of extratos) {
    if (x.competencia === aqui.competencia && x.banco === aqui.banco) continue;
    const la = x.comprovantesLa || [];
    // o mesmo arquivo já está lá: não é outro lugar, é repetido
    const cs = candidatos.filter(c => !la.some(o => mesmoComprovante(o, c)) && x.linhas.some(l => podeCasarCom(c, l, x.contaDoExtrato)));
    if (!cs.length) continue;
    const casados = casarComprovantes(x.linhas, [...la, ...cs.map(semLugar)], x.contaDoExtrato);
    const linhaDe = new Map<string, LinhaParaCasar>();
    const porChave = new Map(x.linhas.map(l => [l.chave, l]));
    for (const [chave, c] of casados) linhaDe.set(c.id, porChave.get(chave)!);
    for (const [chave, g] of casados.lotes) for (const c of g) linhaDe.set(c.id, porChave.get(chave)!);
    for (const c of cs) {
      const l = linhaDe.get(c.id);
      if (!l) continue;
      const dias = c.data ? Math.abs(Date.parse(c.data) - Date.parse(l.data)) / DIA : 0;
      const g = achados.get(c.id) ?? [];
      g.push({ destino: { competencia: x.competencia, banco: x.banco }, linha: { data: l.data, historico: l.historico || '', valor: l.valor }, dias });
      achados.set(c.id, g);
    }
  }
  for (const c of candidatos) {
    const g = achados.get(c.id);
    if (g?.length === 1) out.set(c.id, { por: 'linha', destino: g[0].destino, linha: g[0].linha });
    else if (g?.length) out.set(c.id, { por: 'varios', destinos: [...g].sort((a, b) => a.dias - b.dias).slice(0, MAXIMO_DE_DESTINOS).map(({ destino, linha }) => ({ destino, linha })) });
    else if (!dentroDaFolga(c.data, aqui.competencia)) {
      const competencia = c.data.slice(0, 7);
      const semExtrato = !extratos.some(x => x.competencia === competencia && x.banco === aqui.banco && x.linhas.length);
      out.set(c.id, { por: 'data', competencia, semExtrato });
    }
  }
  return out;
}

/** O resultado do levar: os dois meses (o mesmo objeto quando o mês é o mesmo), os ids que foram e os que já estavam lá. */
export interface ComprovantesLevados { origem: MesDoLancatudo; destino: MesDoLancatudo; levados: string[]; jaEstavam: string[] }

const comLista = <T>(r: Record<string, T[]> | undefined, banco: string, lista: T[]): Record<string, T[]> => {
  const n = { ...(r || {}) };
  if (lista.length) n[banco] = lista; else delete n[banco];
  return n;
};

/**
 * Leva os comprovantes `ids` da conta `bancoDe` do mês `origem` para a conta `bancoPara` do mês `destino` (o mesmo mês: o mesmo
 * objeto). Chegam lá sem a linha e sem as recusadas (as chaves eram daqui), com o veioDe; o mesmo arquivo que já estava lá não
 * entra de novo (jaEstava). Todos saem daqui, e o levado fica inteiro em origem.levados, para o devolver.
 */
export function levarComprovantes(origem: MesDoLancatudo, bancoDe: string, destino: MesDoLancatudo, bancoPara: string, ids: readonly string[], quem: string, agora: Date): ComprovantesLevados {
  const mesmo = origem.competencia === destino.competencia;
  const de = comprovantesDoMes(origem, bancoDe);
  const vao = de.filter(c => ids.includes(c.id));
  if (!vao.length || (mesmo && bancoDe === bancoPara)) return { origem, destino: mesmo ? origem : destino, levados: [], jaEstavam: [] };
  const em = agora.toISOString();
  const alvo = mesmo ? origem : destino;
  const la = [...comprovantesDoMes(alvo, bancoPara)];
  const levados: string[] = [], jaEstavam: string[] = [];
  const registros: LevadoDoMes[] = [];
  for (const c of vao) {
    const jaEstava = la.some(x => mesmoComprovante(x, c));
    if (jaEstava) jaEstavam.push(c.id);
    else { la.push({ ...semLugar(c), veioDe: { competencia: origem.competencia, banco: bancoDe, em, por: quem } }); levados.push(c.id); }
    registros.push({ ...c, para: { competencia: destino.competencia, banco: bancoPara }, jaEstava, levadoEm: em, levadoPor: quem });
  }
  // 18/12/2026: levado de volta (lá→aqui e agora aqui→lá): o registro de lá que dizia "levado para cá" fica velho e barraria a importação
  const voltaParaLa = (x: LevadoDoMes) => x.para.competencia === origem.competencia && x.para.banco === bancoDe && vao.some(c => mesmoComprovante(x, c));
  const novoAlvo: MesDoLancatudo = { ...alvo, comprovantes: comLista(alvo.comprovantes, bancoPara, la), levados: comLista(alvo.levados, bancoPara, (alvo.levados?.[bancoPara] || []).filter(x => !voltaParaLa(x))) };
  const base = mesmo ? novoAlvo : origem;
  const ficam = comprovantesDoMes(base, bancoDe).filter(c => !ids.includes(c.id));
  const antes = (base.levados?.[bancoDe] || []).filter(x => !ids.includes(x.id));
  const novaOrigem: MesDoLancatudo = { ...base, comprovantes: comLista(base.comprovantes, bancoDe, ficam), levados: comLista(base.levados, bancoDe, [...antes, ...registros]) };
  return { origem: novaOrigem, destino: mesmo ? novaOrigem : novoAlvo, levados, jaEstavam };
}

/**
 * Desfaz o levar (18/12/2026): recria na origem o comprovante como era (com a linha e as recusadas de antes) e tira do destino
 * só o que o levar pôs lá (o que já estava fica). Sem o registro em levados (apagado à mão), volta a cópia do destino. Devolve
 * os dois meses (o mesmo objeto quando o mês é o mesmo) e quantos voltaram.
 */
export function devolverComprovantes(destino: MesDoLancatudo, bancoPara: string, origem: MesDoLancatudo, bancoDe: string, ids: readonly string[]): { origem: MesDoLancatudo; destino: MesDoLancatudo; voltaram: number } {
  const mesmo = origem.competencia === destino.competencia;
  const ehDaqui = (x: { para: Lugar }) => x.para.competencia === destino.competencia && x.para.banco === bancoPara;
  const registros = (origem.levados?.[bancoDe] || []).filter(x => ids.includes(x.id) && ehDaqui(x));
  const daOrigem = (c: ComprovanteDoLancatudo) => !!c.veioDe && c.veioDe.competencia === origem.competencia && c.veioDe.banco === bancoDe;
  const la = comprovantesDoMes(destino, bancoPara);
  const tirar = new Set([...registros.filter(x => !x.jaEstava).map(x => x.id), ...la.filter(c => ids.includes(c.id) && daOrigem(c)).map(c => c.id)]);
  const voltam: ComprovanteDoLancatudo[] = registros.map(({ para: _p, jaEstava: _j, levadoEm: _e, levadoPor: _q, ...c }) => c);
  // sem o registro, a cópia de lá (sem o veioDe)
  for (const c of la) if (tirar.has(c.id) && !voltam.some(x => x.id === c.id)) { const resto = { ...c }; delete resto.veioDe; voltam.push(resto); }
  if (!voltam.length) return { origem, destino: mesmo ? origem : destino, voltaram: 0 };
  // 18/12/2026: o que volta com o veioDe de lá tinha sido levado de lá para cá: lá volta a ter o registro (o levar o tirou)
  const deLa = (c: ComprovanteDoLancatudo) => !!c.veioDe && c.veioDe.competencia === destino.competencia && c.veioDe.banco === bancoPara;
  const recriados: LevadoDoMes[] = voltam.filter(c => deLa(c) && tirar.has(c.id)).map(c => {
    const resto = { ...c };
    delete resto.veioDe;
    return { ...resto, para: { competencia: origem.competencia, banco: bancoDe }, jaEstava: false, levadoEm: c.veioDe!.em, levadoPor: c.veioDe!.por };
  });
  const levadosLa = (destino.levados?.[bancoPara] || []).filter(x => !recriados.some(r => mesmoComprovante(x, r)));
  const novoDestino: MesDoLancatudo = {
    ...destino, comprovantes: comLista(destino.comprovantes, bancoPara, la.filter(c => !tirar.has(c.id))),
    ...(recriados.length ? { levados: comLista(destino.levados, bancoPara, [...levadosLa, ...recriados]) } : {}),
  };
  const base = mesmo ? novoDestino : origem;
  const aqui = comprovantesDoMes(base, bancoDe);
  const novaOrigem: MesDoLancatudo = {
    ...base,
    comprovantes: comLista(base.comprovantes, bancoDe, [...aqui, ...voltam.filter(c => !aqui.some(x => x.id === c.id || mesmoComprovante(x, c)))]),
    levados: comLista(base.levados, bancoDe, (base.levados?.[bancoDe] || []).filter(x => !(ids.includes(x.id) && ehDaqui(x)))),
  };
  return { origem: novaOrigem, destino: mesmo ? novaOrigem : novoDestino, voltaram: voltam.length };
}

/** O comprovante (ou o arquivo) já foi levado desta conta para outro lugar? O mesmo critério do adicionarComprovantes. */
export function jaLevado(m: MesDoLancatudo, banco: string, c: Pick<ComprovanteDoLancatudo, 'pagina' | 'parte' | 'driveId' | 'nome' | 'valor' | 'data'>): LevadoDoMes | undefined {
  return (m.levados?.[banco] || []).find(x => mesmoComprovante(x, c));
}

/**
 * O arquivo do Drive levado inteiro desta conta (a lista do Drive o mostra desabilitado, "levado para …"). 18/12/2026: só o
 * arquivo de um comprovante só (sem página nem parte); do PDF com vários não se sabe quantos havia, então cada página levada é
 * barrada na importação (jaLevado) e as outras ainda entram.
 */
export function arquivoLevado(m: MesDoLancatudo, banco: string, driveId: string): LevadoDoMes | undefined {
  if (!driveId) return undefined;
  const doArquivo = (m.levados?.[banco] || []).filter(x => x.driveId === driveId);
  return doArquivo.length && doArquivo.every(x => x.pagina === undefined && x.parte === undefined) ? doArquivo[0] : undefined;
}
