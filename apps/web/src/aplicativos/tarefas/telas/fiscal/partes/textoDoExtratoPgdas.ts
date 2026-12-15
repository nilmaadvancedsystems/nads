// O texto do extrato do PGDAS-D (PDF nascido digital) para o leitor de packages/core (tarefas.sieg.lerExtratoPgdas), lido
// no navegador com o pdf.js (15/12/2026). Os pedaços saem na ordem do PDF, um por linha; o leitor junta os espaços e
// tolera rótulo quebrado, então a ordem do conteúdo basta. O arquivo é lido na memória e descartado.
import { extrator } from '@nads/core';
import workerDoPdf from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

extrator.definirWorkerDoPdf(workerDoPdf);

export async function textoDoExtratoPgdas(bytes: Uint8Array): Promise<string> {
  const paginas = await extrator.itensDoPdf(bytes);
  return paginas.map(p => p.map(i => i.texto).join('\n')).join('\n');
}
