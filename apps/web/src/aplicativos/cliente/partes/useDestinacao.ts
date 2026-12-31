// As notas de entrada do mês com a destinação de cada uma (30/12/2026): carrega ao abrir a etapa das notas, guarda na hora cada
// mudança e diz se salvou. O que não salvou fica esperando o "Tentar de novo".
import { areaCliente as ac } from '@nads/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { repoAreaCliente } from '../dados/repo';

const VAZIO: ac.EntradasDoMes = { notas: [], destinos: {} };

export function useDestinacao(token: string, codigo: number | undefined, competencia: string) {
  const chave = codigo + ':' + competencia;
  const [doMes, setDoMes] = useState<{ chave: string; entradas: ac.EntradasDoMes } | null>(null);
  const [estado, setEstado] = useState<'' | 'salvando' | 'salvo' | 'erro'>('');
  /** o que ainda não foi aceito pelo banco */
  const pendente = useRef<ac.DestinosDoMes>({});
  useEffect(() => {
    let vale = true;
    pendente.current = {};
    if (!codigo) return;
    void repoAreaCliente.entradasDoMes(token, codigo, competencia).then(e => { if (vale) { setDoMes({ chave: codigo + ':' + competencia, entradas: e ?? VAZIO }); setEstado(''); } });
    return () => { vale = false; };
  }, [token, codigo, competencia]);
  const { notas, destinos } = doMes?.chave === chave ? doMes.entradas : VAZIO;

  async function salvar() {
    const vai = pendente.current;
    if (!codigo || !Object.keys(vai).length) return;
    pendente.current = {};
    setEstado('salvando');
    try {
      await repoAreaCliente.destinarNotas(token, codigo, competencia, vai);
      setEstado(Object.keys(pendente.current).length ? 'salvando' : 'salvo');
    } catch {
      pendente.current = { ...vai, ...pendente.current };
      setEstado('erro');
    }
  }
  function mudarVarias(quais: ac.DestinosDoMes) {
    setDoMes(m => (m ? { ...m, entradas: { ...m.entradas, destinos: { ...m.entradas.destinos, ...quais } } } : m));
    pendente.current = { ...pendente.current, ...quais };
    void salvar();
  }
  const mudar = (nota: ac.NotaDeEntrada, partes: ac.Destinacao[]) => mudarVarias({ [nota.chave]: partes });
  const comDestino = notas.filter(n => destinos[n.chave]?.length).length;
  const resumo = useMemo(() => ac.resumoDoMes({ notas, destinos }), [notas, destinos]);
  const prontas = notas.filter(n => ac.notaDestinada(n, destinos[n.chave])).length;

  return {
    carregando: !!codigo && doMes?.chave !== chave, notas, destinos, estado, comDestino, prontas, resumo,
    /** o mesmo destino duas vezes na nota é um só, somado */
    adicionar: (nota: ac.NotaDeEntrada, nova: ac.Destinacao) => mudar(nota, ac.porDestino(nota, [...(destinos[nota.chave] ?? []), nova])),
    fecharComOResto: (nota: ac.NotaDeEntrada, destino: ac.DestinoDaNota) => mudar(nota, ac.fecharComOResto(nota, destinos[nota.chave] ?? [], destino)),
    /** as notas inteiras para o mesmo destino, de uma vez, e o desfazer delas */
    todas: (quais: readonly ac.NotaDeEntrada[], destino: ac.DestinoDaNota) => mudarVarias(Object.fromEntries(quais.map(n => [n.chave, ac.fecharComOResto(n, [], destino)]))),
    limpar: (chaves: readonly string[]) => mudarVarias(Object.fromEntries(chaves.map(k => [k, []]))),
    tirar: (nota: ac.NotaDeEntrada, destino: ac.DestinoDaNota) => mudar(nota, (destinos[nota.chave] ?? []).filter(p => p.destino !== destino)),
    /** o PDF da nota (31/12/2026: "Coloca tbm para visualizar o pdf"), desenhado pelo robô a partir do XML */
    pdf: (nota: ac.NotaDeEntrada) => repoAreaCliente.pedirDanfe(token, nota.chave),
    tentarDeNovo: () => void salvar(),
  };
}
