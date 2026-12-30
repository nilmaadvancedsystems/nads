// O andamento de cada arquivo que sobe no Enviar documentos (30/12/2026: "Preciso de um feedback tbm da upagem dos arquivos"): esperando,
// enviando, enviado ou o erro com o "Tentar de novo". Um arquivo com problema não segura os outros. A linha sai quando o recibo do
// escritório chega (a lista de arquivos passa a mostrar "Recebido").
import { areaCliente as ac } from '@nads/core';
import { useState, useSyncExternalStore } from 'react';
import { emPacotes, entradasDosArquivos } from '../dados/pacotesDeEnvio';
import { repoAreaCliente } from '../dados/repo';
import { comMime } from '../telas/useEnviar';

export interface LinhaSubindo {
  id: string;
  /** '2026-11:entradas' */
  onde: string;
  nome: string;
  estado: 'esperando' | 'enviando' | 'enviado' | 'erro';
  erro?: string;
  /** o envio em massa: quanto já foi, de 0 a 1, e o que está fazendo */
  parte?: number; passo?: string;
  /** os nomes no banco: quando os recibos deles chegam, a linha sai */
  nomes: string[];
  tentar?: () => void;
}

const milhar = (n: number) => n.toLocaleString('pt-BR');
const mensagem = (e: unknown) => (e instanceof Error ? e.message : 'Não deu para enviar agora.');
let proxima = 0;

const semInternet = (mudou: () => void) => { addEventListener('online', mudou); addEventListener('offline', mudou); return () => { removeEventListener('online', mudou); removeEventListener('offline', mudou); }; };
export const useSemInternet = () => useSyncExternalStore(semInternet, () => !navigator.onLine, () => false);

export function useSubida(token: string, envios: readonly ac.ReciboDeEnvio[], subiu: (itemId: string, competencia: string, quantos: number) => void) {
  const [linhas, setLinhas] = useState<(LinhaSubindo & { antes: ReadonlySet<string> })[]>([]);
  const [ocupado, setOcupado] = useState('');
  const mudar = (id: string, m: Partial<LinhaSubindo>) => setLinhas(ls => ls.map(l => (l.id === id ? { ...l, ...m } : l)));
  const tirar = (id: string) => setLinhas(ls => ls.filter(l => l.id !== id));
  const chegou = (l: (typeof linhas)[number]) => l.estado === 'enviado' && l.nomes.every(n => envios.some(e => e.nome === n && !l.antes.has(e.id)));

  async function mandar(item: ac.ItemDaRelacao, competencia: string, arquivos: readonly File[]) {
    if (ocupado || !arquivos.length) return;
    const onde = competencia + ':' + item.id, prefixo = ac.prefixoDaRelacao(item.id, competencia);
    const antes = new Set(envios.map(e => e.id));
    const nova = (nome: string, m: Partial<LinhaSubindo>): (typeof linhas)[number] => ({ id: 'l' + proxima++, onde, nome, estado: 'esperando', nomes: [], antes, ...m });
    setOcupado(item.id);
    try {
      // poucos e pequenos: cada um vai solto, com o nome dele
      if (arquivos.length <= ac.SOLTOS_NA_RELACAO && arquivos.every(a => a.size <= ac.MAIOR_ENVIO)) {
        const fila = arquivos.map(a => {
          const problema = ac.foraDaRelacao(a.name) || ac.erroDoEnvio({ nome: a.name, tamanho: a.size });
          return { a, l: nova(a.name, problema ? { estado: 'erro', erro: problema.replace(a.name + ': ', '').replace(/^./, c => c.toUpperCase()) } : { nomes: [ac.nomeComPrefixo(prefixo, a.name)] }) };
        });
        setLinhas(ls => [...ls.filter(l => l.onde !== onde || l.estado !== 'erro'), ...fila.map(x => x.l)]);
        for (const { a, l } of fila) {
          if (l.estado === 'erro') continue;
          mudar(l.id, { estado: 'enviando' });
          try {
            await repoAreaCliente.enviar(token, item.envio, [comMime(new File([a], l.nomes[0], { type: a.type, lastModified: a.lastModified }))]);
            mudar(l.id, { estado: 'enviado' });
            subiu(item.id, competencia, 1);
          } catch (e) { mudar(l.id, { estado: 'erro', erro: mensagem(e), tentar: () => { tirar(l.id); void mandar(item, competencia, [a]); } }); }
        }
        return;
      }
      // muitos, ou um que passa do limite (29/12/2026: "se o cliente tiver 10k de xmls? o programa tem que suportar isso"):
      // tudo junto em pacotes .zip que cabem no envio
      const l = nova(arquivos.length === 1 ? arquivos[0].name : milhar(arquivos.length) + ' arquivos', { estado: 'enviando', passo: 'Lendo os arquivos', parte: 0 });
      setLinhas(ls => [...ls.filter(x => x.onde !== onde || x.estado !== 'erro'), l]);
      const falhou = (erro: string, tentar?: () => void) => mudar(l.id, { estado: 'erro', erro, tentar, parte: undefined });
      try {
        const { entradas, fora } = await entradasDosArquivos(arquivos, n => !ac.foraDaRelacao(n));
        if (!entradas.length) { falhou('Só aceitamos PDF, XML e ZIP.'); return; }
        const total = milhar(entradas.length) + (entradas.length === 1 ? ' arquivo' : ' arquivos');
        if (arquivos.length > 1 || entradas.length > 1) mudar(l.id, { nome: total + (fora ? ', ' + milhar(fora) + ' de outro tipo ' + (fora === 1 ? 'ficou' : 'ficaram') + ' de fora' : '') });
        // juntar é a primeira metade da barra; mandar os pacotes, a segunda
        const { pacotes, grandes } = await emPacotes(entradas, ac.MAIOR_ENVIO, (feitos, todos) => mudar(l.id, { passo: 'Juntando ' + milhar(feitos) + ' de ' + milhar(todos), parte: feitos / todos / 2 }));
        if (grandes.length) { falhou(grandes[0] + (grandes.length > 1 ? ' e mais ' + (grandes.length - 1) : '') + ' passa de ' + ac.LIMITE_DO_ENVIO + ' mesmo compactado. Mande um arquivo menor.'); return; }
        const nomes = pacotes.map((_, n) => ac.nomeComPrefixo(prefixo, entradas.length === 1 ? entradas[0].nome.replace(/^.*\//, '') + '.zip' : ac.nomeDoPacote(entradas.length, n + 1, pacotes.length)));
        // caiu no meio: o "Tentar de novo" segue do pacote que faltou, sem mandar os outros duas vezes
        const daqui = async (de: number) => {
          setOcupado(item.id);
          let n = de;
          try {
            for (; n < pacotes.length; n++) {
              mudar(l.id, { estado: 'enviando', passo: pacotes.length > 1 ? 'Enviando ' + (n + 1) + ' de ' + pacotes.length : 'Enviando', parte: 0.5 + n / pacotes.length / 2 });
              await repoAreaCliente.enviar(token, item.envio, [new File([pacotes[n].bytes as BlobPart], nomes[n], { type: 'application/zip' })]);
            }
            mudar(l.id, { estado: 'enviado', nomes, parte: undefined });
            subiu(item.id, competencia, entradas.length);
          } catch (e) { falhou(mensagem(e), () => void daqui(n)); }
          finally { setOcupado(''); }
        };
        await daqui(0);
      } catch (e) { falhou(mensagem(e)); }
    } finally { setOcupado(''); }
  }

  return { ocupado, mandar, tirar, linhasDe: (onde: string): LinhaSubindo[] => linhas.filter(l => l.onde === onde && !chegou(l)) };
}
