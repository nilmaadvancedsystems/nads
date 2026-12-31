// O arquivo do Drive aberto dentro do nads (31/12/2026: "abre a pré-visualização no próprio Drive, que nem nos outros negócios";
// era outra aba do navegador). A janela é a dos Recebidos da Área do Cliente (JanelaDoArquivo): o PDF em páginas, a imagem e o
// texto (a nota em XML). O robô traz os bytes pelo banco até 4 MB; o maior vem pelo link, no leitor do navegador, na mesma janela.
import { entregas as e } from '@nads/core';
import { useEffect, useRef, useState } from 'react';
import { desenharPaginas } from '../../../cliente/dados/paginasDoPdf';
import type { ArquivoAberto } from '../../../cliente/partes/JanelaDoArquivo';

/** o que o robô entrega pelo banco (LER_MAX do robo/abrir-do-drive.js) */
const PELO_BANCO = 4 * 1024 * 1024;
/** mais páginas que isto: o leitor do navegador, que mostra todas sem pesar */
const PAGINAS_DESENHADAS = 10;

/** O tipo do arquivo para a prévia; '' = só o Baixar. O documento do Google o robô entrega em PDF. */
export function tipoDaPrevia(it: Pick<e.ItemDoDrive, 'n' | 't'>): string {
  if (it.t === 'g') return 'application/pdf';
  const fim = (/\.(\w+)$/.exec(it.n)?.[1] ?? '').toLowerCase();
  if (fim === 'pdf') return 'application/pdf';
  if (/^(jpe?g|png|gif|webp|bmp)$/.test(fim)) return 'image/' + fim.replace('jpg', 'jpeg');
  return /^(xml|txt|ofx|ret|rem)$/.test(fim) ? 'text/plain' : '';
}

/** O texto do arquivo: em UTF-8 ou, quando não é, no do Windows (os arquivos antigos dos sistemas). */
export function textoDosBytes(bytes: Uint8Array): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

/** As páginas desenhadas; undefined = páginas demais (ou não abriu): fica o leitor do navegador, com todas. */
async function paginasInteiras(blob: Blob): Promise<string[] | undefined> {
  const paginas: string[] = [];
  try { await desenharPaginas(blob, { escala: 3, maximo: PAGINAS_DESENHADAS + 1 }, c => { paginas.push(c.toDataURL('image/jpeg', 0.85)); }); } catch { return undefined; }
  return paginas.length && paginas.length <= PAGINAS_DESENHADAS ? paginas : undefined;
}

export function useArquivoDoDrive({ ler, link }: { ler: (it: e.ItemDoDrive) => Promise<Uint8Array>; link: (it: e.ItemDoDrive) => Promise<string> }) {
  const [aberto, setAberto] = useState<{ id: string; arquivo: ArquivoAberto } | null>(null);
  const vez = useRef(0);
  const url = useRef('');
  const soltar = () => { if (url.current) URL.revokeObjectURL(url.current); url.current = ''; };
  useEffect(() => () => { vez.current++; soltar(); }, []);
  return {
    aberto,
    /** abre a janela quando o arquivo chega; o que se clicou por último é o que abre */
    async ver(it: e.ItemDoDrive): Promise<void> {
      const n = ++vez.current;
      const tipo = tipoDaPrevia(it);
      const mostrar = (arquivo: Omit<ArquivoAberto, 'nome' | 'tipo'>) => { if (vez.current === n) setAberto({ id: it.i, arquivo: { nome: it.n, tipo, ...arquivo } }); };
      if (!tipo) { mostrar({ url: '' }); return; }
      let bytes: Uint8Array | null = null;
      if ((it.s ?? 0) <= PELO_BANCO) {
        // o documento do Google não diz o tamanho: o que passar do limite vai pelo link
        try { bytes = await ler(it); } catch (err) { if (!/grande demais/.test((err as Error).message)) throw err; }
      }
      if (vez.current !== n) return;
      if (!bytes) { if (tipo === 'text/plain') mostrar({ url: '', texto: 'Arquivo grande demais para ver aqui. Use o Baixar.' }); else mostrar({ url: await link(it) }); return; }
      if (tipo === 'text/plain') { mostrar({ url: '', texto: textoDosBytes(bytes) }); return; }
      const blob = new Blob([bytes as BlobPart], { type: tipo });
      const paginas = tipo === 'application/pdf' ? await paginasInteiras(blob) : undefined;
      if (vez.current !== n) return;
      soltar();
      url.current = URL.createObjectURL(blob);
      mostrar({ url: url.current, ...(paginas ? { paginas } : {}) });
    },
    fechar() { vez.current++; soltar(); setAberto(null); },
  };
}
