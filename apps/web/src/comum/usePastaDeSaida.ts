import { baixarBytes, useRetorno } from '@nads/ui';
import { useCallback, useEffect, useState } from 'react';
import { criarPastaDeSaida, type PastaDeSaida, type Salvo } from './pastaDeSaida';

// uma por chave na página toda: o handle lido do IndexedDB fica na memória (o clique de exportar não espera o banco)
const pastas = new Map<string, PastaDeSaida>();
const ouvintes = new Map<string, Set<(nome: string | null) => void>>();
function daChave(chave: string) {
  let p = pastas.get(chave);
  if (!p) { p = criarPastaDeSaida({ chave, baixar: baixarBytes }); pastas.set(chave, p); }
  return p;
}
function avisarTodos(chave: string, nome: string | null) { ouvintes.get(chave)?.forEach(f => f(nome)); }

/** A pasta de saída de uma tela (ver pastaDeSaida.ts): o nome da pasta escolhida, escolher, esquecer e salvar. */
export function usePastaDeSaida(chave: string) {
  const pasta = daChave(chave);
  const { aviso } = useRetorno();
  const [nome, setNome] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    void pasta.pasta().then(p => { if (vivo) setNome(p?.name ?? null); });
    const lista = ouvintes.get(chave) ?? new Set();
    ouvintes.set(chave, lista);
    lista.add(setNome);
    return () => { vivo = false; lista.delete(setNome); };
  }, [chave, pasta]);

  const escolher = useCallback(() => {
    pasta.escolher().then(p => {
      if (!p) return;
      avisarTodos(chave, p.name);
      aviso({ tom: 'ok', titulo: 'Pasta escolhida: ' + p.name, texto: 'Os arquivos exportados daqui vão direto para ela, sem perguntar onde salvar.' });
    }, (err: unknown) => aviso({ tom: 'erro', titulo: 'Não deu para escolher a pasta', texto: (err as Error).message }));
  }, [chave, pasta, aviso]);

  const esquecer = useCallback(() => {
    pasta.esquecer().then(() => {
      avisarTodos(chave, null);
      aviso({ tom: 'info', titulo: 'Volta a perguntar onde salvar', texto: 'Os arquivos exportados saem pelo download do navegador.' });
    }, (err: unknown) => aviso({ tom: 'erro', titulo: 'Não deu para esquecer a pasta', texto: (err as Error).message }));
  }, [chave, pasta, aviso]);

  const salvar = useCallback((nomeDoArquivo: string, bytes: Uint8Array, tipo: string): Promise<Salvo> => pasta.salvar(nomeDoArquivo, bytes, tipo), [pasta]);

  return { suportado: pasta.suportado, nome, escolher, esquecer, salvar };
}
