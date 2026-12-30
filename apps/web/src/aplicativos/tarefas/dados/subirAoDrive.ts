// Manda um arquivo do navegador direto para o Drive, no endereço de envio retomável que o robô abriu (robo/envio-direto.js).
// Em pedaços de 8 MB: a rede que cai repete só o pedaço (o Google ignora o que já tinha recebido dele).
import type { entregas as e } from '@nads/core';

export const PEDACO = 8 * 1024 * 1024;   // múltiplo de 256 KB, como o Google exige
const TENTATIVAS = 10;
const PRAZO_DO_PEDACO_MS = 10 * 60 * 1000;

const dormir = (ms: number) => new Promise<void>(ok => { setTimeout(ok, ms); });

export async function subirAoDrive(endereco: string, arquivo: Pick<e.ArquivoDoNavegador, 'size' | 'slice'>, aoSubir: (porcento: number) => void,
  o: { buscar?: typeof fetch; esperar?: (ms: number) => Promise<void>; pedaco?: number } = {}): Promise<void> {
  const buscar = o.buscar || ((...a: Parameters<typeof fetch>) => fetch(...a));
  const esperar = o.esperar || dormir;
  const pedaco = o.pedaco || PEDACO;
  const total = arquivo.size;
  let chegouAlgum = false;
  let de = 0;
  while (de < total) {
    const ate = Math.min(de + pedaco, total);
    let proximo = ate;
    for (let t = 1; ; t++) {
      let status = 0;
      const corte = new AbortController();
      const prazo = setTimeout(() => corte.abort(), PRAZO_DO_PEDACO_MS);
      try {
        const r = await buscar(endereco, { method: 'PUT', headers: { 'Content-Range': `bytes ${de}-${ate - 1}/${total}` }, body: arquivo.slice(de, ate), signal: corte.signal });
        status = r.status;
        // até onde o Google guardou, quando o navegador deixa ler (senão, o pedaço inteiro)
        const m = /bytes=0-(\d+)/.exec(r.headers.get('range') || '');
        if (status === 308 && m) proximo = Number(m[1]) + 1;
      } catch { /* sem rede: tenta de novo */ } finally { clearTimeout(prazo); }
      if (status === 200 || status === 201) { aoSubir(100); return; }          // o Drive criou o arquivo
      if (status === 308 && proximo < total && proximo > de) break;                                // recebeu; o próximo
      if (status === 308) throw new Error('o Google ficou esperando um pedaço');
      if (status >= 400 && status < 500 && status !== 408 && status !== 429) throw new Error('o Google recusou (' + status + ')');
      // nada passou ainda (a rede da empresa barra o Google?): desiste logo e vai pelo outro caminho
      if (t >= (chegouAlgum ? TENTATIVAS : 3)) throw new Error('sem conexão com o Google');
      await esperar(Math.min(30000, 1000 * 2 ** t));
    }
    chegouAlgum = true;
    de = proximo;
    aoSubir(Math.min(99, Math.floor((de / total) * 100)));
  }
  throw new Error('o Google não confirmou o arquivo');
}
