/**
 * A pasta de saída (17/12/2026, o dono: "não tem como gravar direto na pasta? pra eu não precisar ficar apertando em salvar"):
 * a pessoa escolhe UMA VEZ uma pasta do computador e, daí em diante, os arquivos exportados são gravados direto nela, sem a
 * janela de salvar. Usa a File System Access API (Chrome/Edge): o "handle" da pasta fica no IndexedDB deste navegador (não
 * cabe no localStorage). Mesmo nome = substitui (reexportar o mesmo mês troca o arquivo). Sem pasta, sem suporte do navegador,
 * sem permissão ou com erro, cai no download de sempre e diz por quê.
 *
 * Gravar arquivo no computador vale também no modo desenvolvedor: é o mesmo que o download, nada vai ao banco.
 */

// ---- o mínimo da File System Access API (nem todo lib do TypeScript traz) ----
export type EstadoDaPermissao = 'granted' | 'denied' | 'prompt';
export interface OpcoesDaPermissao { mode: 'readwrite' }
export interface GravadorDoArquivo { write(dados: Blob): Promise<void>; close(): Promise<void>; abort?(): Promise<void> }
export interface ArquivoDaPasta { createWritable(): Promise<GravadorDoArquivo> }
export interface PastaDoComputador {
  readonly kind: 'directory';
  readonly name: string;
  queryPermission(o: OpcoesDaPermissao): Promise<EstadoDaPermissao>;
  requestPermission(o: OpcoesDaPermissao): Promise<EstadoDaPermissao>;
  getFileHandle(nome: string, o: { create: boolean }): Promise<ArquivoDaPasta>;
}
export type EscolherPasta = (o: { id?: string; mode: 'readwrite' }) => Promise<PastaDoComputador>;

/** onde o handle fica guardado (o IndexedDB; nos testes, um Map) */
export interface ArmazemDePastas {
  ler(chave: string): Promise<PastaDoComputador | null>;
  gravar(chave: string, pasta: PastaDoComputador): Promise<void>;
  apagar(chave: string): Promise<void>;
}

export type BaixarBytes = (bytes: Uint8Array, nome: string, tipo: string) => void;

/** o resultado do salvar: gravou na pasta (com o caminho) ou baixou (com o motivo, quando havia pasta e não deu) */
export type Salvo = { onde: 'pasta'; caminho: string } | { onde: 'download'; motivo?: string };

const PERMISSAO: OpcoesDaPermissao = { mode: 'readwrite' };

/** o seletor de pasta do navegador, quando há (Chrome/Edge no computador) */
export function seletorDoNavegador(): EscolherPasta | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { showDirectoryPicker?: EscolherPasta };
  return typeof w.showDirectoryPicker === 'function' ? w.showDirectoryPicker.bind(window) : null;
}

// ---- o IndexedDB ----
const BANCO = 'nads-pastas-de-saida';
const LOJA = 'pastas';

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((ok, falha) => {
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(LOJA)) r.result.createObjectStore(LOJA); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => falha(r.error ?? new Error('IndexedDB indisponível'));
  });
}
function naLoja<T>(modo: IDBTransactionMode, fazer: (loja: IDBObjectStore) => IDBRequest): Promise<T> {
  return abrirBanco().then(db => new Promise<T>((ok, falha) => {
    const t = db.transaction(LOJA, modo);
    const r = fazer(t.objectStore(LOJA));
    t.oncomplete = () => { db.close(); ok(r.result as T); };
    t.onerror = () => { db.close(); falha(t.error ?? new Error('IndexedDB: a gravação falhou')); };
  }));
}

export const armazemNoIndexedDB: ArmazemDePastas = {
  async ler(chave) {
    if (typeof indexedDB === 'undefined') return null;
    const p = await naLoja<PastaDoComputador | undefined>('readonly', l => l.get(chave));
    return p ?? null;
  },
  async gravar(chave, pasta) { await naLoja('readwrite', l => l.put(pasta, chave)); },
  async apagar(chave) { if (typeof indexedDB !== 'undefined') await naLoja('readwrite', l => l.delete(chave)); },
};

const mensagem = (err: unknown) => (err instanceof Error ? err.message : String(err));
const cancelou = (err: unknown) => err instanceof Error && err.name === 'AbortError';

export interface PastaDeSaida {
  /** o navegador sabe gravar numa pasta (Chrome/Edge) */
  readonly suportado: boolean;
  /** a pasta guardada (lê do armazém só na primeira vez) */
  pasta(): Promise<PastaDoComputador | null>;
  /** abre o seletor; devolve a pasta escolhida, ou null se a pessoa cancelou */
  escolher(): Promise<PastaDoComputador | null>;
  /** volta a perguntar onde salvar (o download de sempre) */
  esquecer(): Promise<void>;
  /** grava na pasta (substitui o de mesmo nome) ou, sem pasta/sem permissão/com erro, baixa */
  salvar(nome: string, bytes: Uint8Array, tipo: string): Promise<Salvo>;
}

/**
 * chave: a pasta de cada tela (ex.: 'infinitus'). escolher/armazem/baixar vêm de fora nos testes; na tela, o seletor do
 * navegador, o IndexedDB e o baixarBytes de @nads/ui.
 */
export function criarPastaDeSaida(o: { chave: string; baixar: BaixarBytes; escolher?: EscolherPasta | null; armazem?: ArmazemDePastas }): PastaDeSaida {
  const escolherNoNavegador = o.escolher === undefined ? seletorDoNavegador() : o.escolher;
  const armazem = o.armazem ?? armazemNoIndexedDB;
  // undefined = ainda não leu; null = sem pasta
  let atual: PastaDoComputador | null | undefined;

  async function pasta() {
    if (atual !== undefined) return atual;
    try { atual = escolherNoNavegador ? await armazem.ler(o.chave) : null; } catch { atual = null; }
    return atual;
  }

  async function escolher() {
    if (!escolherNoNavegador) throw new Error('Este navegador não salva direto numa pasta: use o Chrome ou o Edge no computador.');
    let p: PastaDoComputador;
    try { p = await escolherNoNavegador({ id: 'nads-' + o.chave, mode: 'readwrite' }); } catch (err) {
      if (cancelou(err)) return null;
      throw err;
    }
    // guarda antes de usar: se o banco do navegador recusar, a tela não fica dizendo uma pasta e gravando noutra
    await armazem.gravar(o.chave, p);
    atual = p;
    return p;
  }

  async function esquecer() {
    atual = null;
    await armazem.apagar(o.chave);
  }

  async function salvar(nome: string, bytes: Uint8Array, tipo: string): Promise<Salvo> {
    const baixar = (motivo?: string): Salvo => { o.baixar(bytes, nome, tipo); return motivo ? { onde: 'download', motivo } : { onde: 'download' }; };
    if (!escolherNoNavegador) return baixar();
    const p = await pasta();
    if (!p) return baixar();
    try {
      let permissao = await p.queryPermission(PERMISSAO);
      // o clique de exportar é o gesto da pessoa: o navegador pode perguntar aqui
      if (permissao === 'prompt') permissao = await p.requestPermission(PERMISSAO);
      if (permissao !== 'granted') return baixar('O navegador não deu permissão para salvar na pasta ' + p.name + ': o arquivo foi baixado.');
      const arquivo = await p.getFileHandle(nome, { create: true });
      const gravador = await arquivo.createWritable();
      try {
        await gravador.write(new Blob([bytes as BlobPart], { type: tipo }));
        await gravador.close();
      } catch (err) {
        await gravador.abort?.().catch(() => undefined);
        throw err;
      }
      return { onde: 'pasta', caminho: p.name + '/' + nome };
    } catch (err) {
      return baixar('Não deu para salvar na pasta ' + p.name + ' (' + mensagem(err) + '): o arquivo foi baixado.');
    }
  }

  return { suportado: !!escolherNoNavegador, pasta, escolher, esquecer, salvar };
}
