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
  function mudar(nota: ac.NotaDeEntrada, partes: ac.Destinacao[]) {
    setDoMes(m => (m ? { ...m, entradas: { ...m.entradas, destinos: { ...m.entradas.destinos, [nota.chave]: partes } } } : m));
    pendente.current = { ...pendente.current, [nota.chave]: partes };
    void salvar();
  }
  const comDestino = notas.filter(n => destinos[n.chave]?.length).length;
  const resumo = useMemo(() => ac.resumoDoMes({ notas, destinos }), [notas, destinos]);
  const prontas = notas.filter(n => ac.notaDestinada(n, destinos[n.chave])).length;

  return {
    carregando: !!codigo && doMes?.chave !== chave, notas, destinos, estado, comDestino, prontas, resumo,
    /** o mesmo destino duas vezes na nota é um só, somado */
    adicionar: (nota: ac.NotaDeEntrada, nova: ac.Destinacao) => mudar(nota, ac.porDestino(nota, [...(destinos[nota.chave] ?? []), nova])),
    fecharComOResto: (nota: ac.NotaDeEntrada, destino: ac.DestinoDaNota) => mudar(nota, ac.fecharComOResto(nota, destinos[nota.chave] ?? [], destino)),
    tirar: (nota: ac.NotaDeEntrada, destino: ac.DestinoDaNota) => mudar(nota, (destinos[nota.chave] ?? []).filter(p => p.destino !== destino)),
    tentarDeNovo: () => void salvar(),
  };
}
