// O relatório de liquidação ("credliquidação") na pasta da empresa no Drive do escritório.
// Pedido do Vitor (2026-09-29): ao escolher a competência, o Creditor já puxa o arquivo de
//   2026 › <código> - <RAZÃO SOCIAL> › CONTÁBIL › RECEBIMENTO DE CLIENTES
// O Drive é o do app Pendências (projeto Entregas): um robô mantém o mapa das pastas no banco
// (driveIndice) e traz a cópia do arquivo quando alguém pede (aberturasDrive). Aqui só as regras de
// achar o arquivo no mapa; quem fala com o banco é o dados/drive.firestore.ts do Extratudo.
import { nomeNorm } from '../../../formatos';
import { MESES, partesDaCompetencia, type Competencia } from './competencia';

/** Um item do mapa do Drive, do jeito que o robô grava (driveIndice/{pasta}/partes/{n}.itens). */
export interface ItemDrive {
  /** id no Drive */
  i: string;
  /** nome */
  n: string;
  /** id da pasta de cima */
  p: string;
  /** d = pasta, f = arquivo, g = documento do Google */
  t: 'd' | 'f' | 'g';
  /** tamanho (bytes) */
  s?: number;
  /** modificado em (ISO) */
  m?: string;
  x?: string;
}

/** Pasta de cliente no mapa (driveIndice/raiz.clientes). */
export interface PastaDoCliente {
  id: string;
  nomePasta: string;
  codigo: string | number | null;
}

/** A pasta do cliente pelo código do ERP ("292 - FITO…" → 292). */
export function pastaDoCliente(clientes: readonly PastaDoCliente[], codigo: number | null): PastaDoCliente | null {
  if (codigo == null) return null;
  return clientes.find(c => String(c.codigo ?? '').trim() === String(codigo)) || null;
}

// ---------- a virada do ano (30/12/2026) ----------
// A empresa tem uma pasta em cada ano, e a tela trabalha com uma só: as dos anos dos meses procurados são juntadas.

export interface PastaDoDrive { raiz: string; nome: string; itens: ItemDrive[] }

/**
 * Em que anos do Drive procurar os meses ('aaaa-mm'), do mais novo ao mais velho: o de cada mês e o dos dois vizinhos (o extrato
 * de dezembro pode estar guardado na pasta de janeiro). Só o ano atual e o anterior, os que o robô acompanha.
 */
export function anosParaProcurar(meses: readonly string[] = [], hoje = new Date()): string[] {
  const atual = hoje.getFullYear();
  const anos = new Set<number>();
  for (const m of meses.length ? meses : [atual + '-' + String(hoje.getMonth() + 1).padStart(2, '0')]) {
    const n = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1;
    for (const d of [-2, 0, 2]) anos.add(Math.floor((n + d) / 12));
  }
  return [...anos].filter(a => a === atual || a === atual - 1).sort((a, b) => b - a).map(String);
}

/** As pastas da empresa numa árvore só: as subpastas de mesmo nome viram uma (a raiz e o nome são os da primeira). */
export function juntarPastas(pastas: readonly PastaDoDrive[]): PastaDoDrive | null {
  if (pastas.length < 2) return pastas[0] || null;
  const itens = [...pastas[0].itens];
  const vistos = new Set(itens.map(it => it.i));
  // a pasta de cima + o nome → a subpasta que já existe
  const chave = (p: string, n: string) => p + '|' + nomeNorm(n);
  const subpastas = new Map(itens.filter(ehPasta).map(it => [chave(it.p, it.n), it.i]));
  for (const outra of pastas.slice(1)) {
    const filhos = filhosDoMapa(outra.itens);
    const andar = (de: string, para: string) => {
      for (const it of filhos.get(de) || []) {
        if (!ehPasta(it)) { if (!vistos.has(it.i)) { vistos.add(it.i); itens.push({ ...it, p: para }); } continue; }
        const igual = subpastas.get(chave(para, it.n));
        if (igual) { andar(it.i, igual); continue; }
        if (vistos.has(it.i)) continue;
        vistos.add(it.i);
        itens.push({ ...it, p: para });
        subpastas.set(chave(para, it.n), it.i);
        andar(it.i, it.i);
      }
    };
    andar(outra.raiz, pastas[0].raiz);
  }
  return { ...pastas[0], itens };
}

/** O caminho dentro da pasta do cliente até o recebimento de clientes. */
export const CAMINHO_RECEBIMENTO = ['CONTÁBIL', 'RECEBIMENTO DE CLIENTES'];

const ehPasta = (it: ItemDrive) => it.t === 'd';
const EXTENSOES = /\.(pdf|xlsx?|csv|txt)$/i;

/** A pasta "RECEBIMENTO DE CLIENTES" do cliente (null = não existe no mapa). */
export function pastaDoRecebimento(itens: readonly ItemDrive[], raizDoCliente: string): ItemDrive | null {
  const filhos = (p: string) => itens.filter(it => it.p === p && ehPasta(it));
  const contabil = filhos(raizDoCliente).find(it => nomeNorm(it.n) === 'contabil');
  if (!contabil) return null;
  return filhos(contabil.i).find(it => /\brecebimentos? (de )?clientes?\b/.test(nomeNorm(it.n))) || null;
}

/** O nome (ou o caminho) fala da competência? "08-2026", "2026/08", "082026", "AGOSTO 2026", "AGO26"… */
export function falaDaCompetencia(texto: string, c: Competencia): boolean {
  const { ano, mes } = partesDaCompetencia(c);
  const t = nomeNorm(texto);
  const aa = String(ano).slice(2);
  const mm = '0?' + mes;
  const nome = nomeNorm(MESES[mes - 1]);
  const anos = '(' + ano + '|' + aa + ')';
  return new RegExp('\\b' + mm + ' ?' + anos + '\\b').test(t)
    || new RegExp('\\b' + ano + ' ?' + mm + '\\b').test(t)
    || new RegExp('\\b(' + nome + '|' + nome.slice(0, 3) + ') ?' + anos + '\\b').test(t)
    || (new RegExp('\\b' + ano + '\\b').test(t) && new RegExp('(^| )(' + mm + '|' + nome + ')( |$)').test(t));
}

export interface ArquivoAchado {
  id: string;
  nome: string;
  /** o caminho a partir de RECEBIMENTO DE CLIENTES ("2026 › 08 › CREDLIQUIDAÇÃO 08-2026.pdf") */
  caminho: string;
  modificado?: string;
  /** o nome tem "credliquid" */
  credliquidacao: boolean;
  /** o nome ou as pastas falam da competência */
  daCompetencia: boolean;
}

export interface BuscaNoDrive {
  /** o que deu (para a tela) */
  situacao: 'sem-cliente' | 'sem-pasta' | 'nada' | 'achou' | 'varios';
  /** o arquivo escolhido (situação "achou") */
  arquivo: ArquivoAchado | null;
  /** os candidatos, do melhor para o pior (para a pessoa escolher quando não dá para decidir) */
  candidatos: ArquivoAchado[];
}

/**
 * Procura o relatório da competência na pasta RECEBIMENTO DE CLIENTES (e nas pastas dentro dela):
 * 1. arquivo com "credliquid" no nome e a competência no nome ou nas pastas;
 * 2. sem "credliquid", qualquer arquivo lido pelo Creditor com a competência.
 * Um só → achou. Mais de um → o mais novo vai na frente, mas a pessoa escolhe.
 */
/**
 * Os itens de cada pasta do mapa do Drive (o id da pasta → os que estão nela), montado uma vez por mapa e guardado enquanto ele
 * existir (Vitor, 16/11/2026: "nessa parte o sistema fica todo travado"; "ta travando muito"): antes cada busca remontava isso
 * copiando a lista inteira da pasta a cada arquivo — com os milhares de arquivos de um cliente, milhões de cópias por busca, e o
 * Pedir documentos fazia dezenas de buscas ao abrir.
 */
const FILHOS_DO_MAPA = new WeakMap<readonly ItemDrive[], Map<string, ItemDrive[]>>();
export function filhosDoMapa(itens: readonly ItemDrive[]): Map<string, ItemDrive[]> {
  let filhos = FILHOS_DO_MAPA.get(itens);
  if (!filhos) {
    filhos = new Map<string, ItemDrive[]>();
    for (const it of itens) {
      const lista = filhos.get(it.p);
      if (lista) lista.push(it); else filhos.set(it.p, [it]);
    }
    FILHOS_DO_MAPA.set(itens, filhos);
  }
  return filhos;
}

export function acharRelatorioNoDrive(itens: readonly ItemDrive[], raizDoCliente: string | null, c: Competencia): BuscaNoDrive {
  if (!raizDoCliente) return { situacao: 'sem-cliente', arquivo: null, candidatos: [] };
  const rec = pastaDoRecebimento(itens, raizDoCliente);
  if (!rec) return { situacao: 'sem-pasta', arquivo: null, candidatos: [] };
  const filhos = filhosDoMapa(itens);
  const achados: ArquivoAchado[] = [];
  const andar = (pasta: string, caminho: string[]) => {
    for (const it of filhos.get(pasta) || []) {
      if (ehPasta(it)) { andar(it.i, [...caminho, it.n]); continue; }
      if (it.t !== 'f' || !EXTENSOES.test(it.n)) continue;
      const texto = [...caminho, it.n].join(' ');
      achados.push({
        id: it.i, nome: it.n, caminho: [...caminho, it.n].join(' › '), modificado: it.m,
        credliquidacao: /cred ?liquid/.test(nomeNorm(it.n)), daCompetencia: falaDaCompetencia(texto, c),
      });
    }
  };
  andar(rec.i, []);
  const maisNovo = (a: ArquivoAchado, b: ArquivoAchado) => (b.modificado || '').localeCompare(a.modificado || '');
  const cred = achados.filter(a => a.credliquidacao && a.daCompetencia).sort(maisNovo);
  const outros = achados.filter(a => !a.credliquidacao && a.daCompetencia).sort(maisNovo);
  const escolha = cred.length ? cred : outros;
  // os de outras competências ficam no fim da lista, para quem quiser escolher à mão
  const resto = achados.filter(a => !a.daCompetencia).sort((a, b) => Number(b.credliquidacao) - Number(a.credliquidacao) || maisNovo(a, b));
  const candidatos = [...escolha, ...(cred.length ? outros : []), ...resto];
  if (escolha.length === 1) return { situacao: 'achou', arquivo: escolha[0], candidatos };
  if (escolha.length > 1) return { situacao: 'varios', arquivo: null, candidatos };
  return { situacao: 'nada', arquivo: null, candidatos };
}

/** A frase da tela para cada situação. */
export function mensagemDaBusca(b: BuscaNoDrive, competencia: string): string {
  switch (b.situacao) {
    case 'sem-cliente': return 'A empresa não tem pasta no Drive (a pasta do ano precisa de "<código> - <nome>").';
    case 'sem-pasta': return 'A pasta da empresa no Drive não tem CONTÁBIL › RECEBIMENTO DE CLIENTES.';
    case 'nada': return 'Não achei o relatório de ' + competencia + ' em RECEBIMENTO DE CLIENTES' + (b.candidatos.length ? ': escolha um dos arquivos abaixo ou anexe à mão.' : '. Anexe à mão.');
    case 'varios': return 'Achei mais de um arquivo de ' + competencia + ': escolha qual usar.';
    case 'achou': return 'Achei ' + (b.arquivo?.caminho || '') + '.';
  }
}
