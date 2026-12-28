// O que tem dentro de um .rar, para a prévia (28/12/2026: "previzualizacao", num .rar que só dava para baixar). O navegador não
// abre .rar sozinho: usa o UnRAR oficial (node-unrar-js, uns 270 KB), baixado só quando a pessoa abre um .rar.
import type { ArquivoDoZip } from './zip';
import { mimeDoArquivo } from './regras';

type Leitor = typeof import('node-unrar-js');
/** a biblioteca e o miolo dela; o teste troca (no Node ela acha o miolo sozinha) */
export type PegarLeitor = () => Promise<{ leitor: Leitor; wasmBinary?: ArrayBuffer }>;

const doSite: PegarLeitor = async () => {
  const [leitor, miolo] = await Promise.all([import('node-unrar-js'), import('node-unrar-js/esm/js/unrar.wasm?url')]);
  const r = await fetch(miolo.default);
  if (!r.ok) throw new Error('O leitor de .rar não veio.');
  return { leitor, wasmBinary: await r.arrayBuffer() };
};

export const ehRarPorDentro = (b: Uint8Array) => b[0] === 0x52 && b[1] === 0x61 && b[2] === 0x72 && b[3] === 0x21 && b[4] === 0x1a && b[5] === 0x07;

/** Os arquivos do .rar, sem ordem e sem tirar o lixo (quem chama faz, como no .zip); null quando não dá para ler a lista. */
export async function listaDoRar(data: ArrayBuffer, maiorNaTela: number, pegar: PegarLeitor = doSite): Promise<(ArquivoDoZip & { caminho: string })[] | null> {
  const { leitor, wasmBinary } = await pegar();
  const novo = () => leitor.createExtractorFromData({ data, wasmBinary });
  let cabecalhos;
  try { cabecalhos = [...(await novo()).getFileList().fileHeaders]; } catch { return null; }
  // o estragado às vezes não dá erro, só vem sem nada
  if (!cabecalhos.length) return null;
  return cabecalhos.filter(c => !c.flags.directory).map((c, n) => {
    const caminho = c.name.replace(/\\/g, '/'), barra = caminho.lastIndexOf('/'), nome = caminho.slice(barra + 1);
    return {
      id: String(n), caminho, nome, pasta: caminho.slice(0, Math.max(0, barra)), tamanho: c.unpSize,
      abrir: async () => {
        if (c.flags.encrypted) throw new Error('Este arquivo tem senha. Baixe o .rar para abrir.');
        if (c.unpSize > maiorNaTela) throw new Error('Este arquivo é grande demais para abrir aqui. Baixe o .rar.');
        try {
          // um leitor novo por arquivo: ele guarda na memória tudo o que já abriu
          const achado = [...(await novo()).extract({ files: f => f.name === c.name }).files].find(f => f.extraction);
          if (!achado?.extraction) throw new Error('vazio');
          return new Blob([achado.extraction as BlobPart], { type: mimeDoArquivo(nome) });
        } catch { throw new Error('Não deu para abrir este arquivo. Baixe o .rar.'); }
      },
    };
  });
}
