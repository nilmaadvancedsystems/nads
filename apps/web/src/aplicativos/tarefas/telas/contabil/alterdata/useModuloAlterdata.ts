// ViewModel do módulo Alterdata (02/12/2026; só no modo desenvolvedor): a empresa (a busca da barra) e o mês, no endereço
// (?e=292&c=2026-09), para o link levar direto. Só aparecem as empresas que a pessoa pode abrir.
import { empresas } from '@nads/core';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { competenciasDaTela } from '../../../casca/navegacao';
import { useRepo } from '../../../dados/repo';
import { useEmpresasPermitidas } from '../../empresas/andamento';

/** `serve`: quais empresas a busca mostra (a DEFIS, só as do Simples); sem ele, todas as que a pessoa pode abrir */
export function useModuloAlterdata(serve: (e: { codigo: number | null; nome: string; regime: string }) => boolean = () => true) {
  const repo = useRepo();
  const permitidas = useEmpresasPermitidas();
  const [params, setParams] = useSearchParams();
  const [busca, setBusca] = useState('');
  const [ativo, setAtivo] = useState(0);

  const lista = permitidas.carregada ? repo.listarEmpresas().filter(e => e.codigo != null && permitidas.pode(e) && serve(e)) : [];
  const q = busca.trim();
  const achadas = q ? empresas.buscarEmpresas(lista, q).slice(0, 8) : [];
  const empresa = lista.find(e => String(e.codigo) === params.get('e')) || null;
  const competencia = /^\d{4}-\d{2}$/.test(params.get('c') || '') ? (params.get('c') as string) : competenciasDaTela(1)[0];

  const mudar = (chave: string, valor: string) => setParams(p => {
    const n = new URLSearchParams(p);
    if (valor) n.set(chave, valor); else n.delete(chave);
    return n;
  }, { replace: true });
  const escolher = (e: { codigo: number | string | null }) => { if (e.codigo == null) return; setBusca(''); setAtivo(0); mudar('e', String(e.codigo)); };

  return {
    carregando: !permitidas.carregada,
    codigo: empresa ? Number(empresa.codigo) : null,
    competencia,
    setCompetencia: (c: string) => { if (c) mudar('c', c); },
    // a empresa na barra (EmpresaDaBarra)
    empresa,
    busca,
    setBusca: (v: string) => { setBusca(v); setAtivo(0); },
    achadas,
    /** todas as que a pessoa pode abrir (a ListaDasEmpresas) */
    paraEscolher: lista,
    ativo,
    setAtivo,
    mover: (d: number) => setAtivo(i => Math.max(0, Math.min(achadas.length - 1, i + d))),
    escolher,
    escolherDestacado: () => { const e = achadas[ativo]; if (e) escolher(e); },
    trocarEmpresa: () => mudar('e', ''),
  };
}
