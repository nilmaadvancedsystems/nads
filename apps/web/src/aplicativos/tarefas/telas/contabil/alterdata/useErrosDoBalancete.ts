// ViewModel dos Erros do balancete (07/12/2026): o mês (no endereço, ?c=2026-11) e o responsável do Contábil. Lê o mês uma vez,
// ao abrir ou trocar o mês (o robô só grava de madrugada). Só as empresas que a pessoa pode abrir.
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { competenciasDaTela } from '../../../casca/navegacao';
import { empresasComErro, naoFecha, type EmpresaConferida } from '../../../dados/errosDoBalancete';
import { useAlterdata, useRepo } from '../../../dados/repo';
import { useEmpresasDaPessoa, useEmpresasPermitidas } from '../../empresas/andamento';

export const TODOS = 'todos', SEM_RESPONSAVEL = 'sem';
type Lido = { chave: string; lista: readonly EmpresaConferida[]; erro: string };

export function useErrosDoBalancete() {
  const alterdata = useAlterdata();
  const repo = useRepo();
  const permitidas = useEmpresasPermitidas();
  const daPessoa = useEmpresasDaPessoa();
  const [params, setParams] = useSearchParams();
  const [responsavel, setResponsavel] = useState<string>(TODOS);
  const [vez, setVez] = useState(0);
  const [lido, setLido] = useState<Lido | null>(null);
  const competencia = /^\d{4}-\d{2}$/.test(params.get('c') || '') ? (params.get('c') as string) : competenciasDaTela(1)[0];
  const chave = competencia + '|' + vez;

  useEffect(() => {
    let vale = true;
    alterdata.errosDoMes(competencia).then(
      lista => { if (vale) setLido({ chave, lista, erro: '' }); },
      (e: unknown) => { if (vale) setLido({ chave, lista: [], erro: (e as { code?: string })?.code === 'permission-denied' ? 'Você não tem acesso a esses dados no banco.' : e instanceof Error ? e.message : String(e) }); },
    );
    return () => { vale = false; };
  }, [alterdata, competencia, chave]);

  const pronto = lido?.chave === chave && permitidas.carregada ? lido : null;
  const doNads = new Map(repo.listarEmpresas().filter(e => e.codigo != null).map(e => [Number(e.codigo), e]));
  const todas = (pronto?.lista || []).map(c => {
    const e = doNads.get(c.codigo) || { nome: c.empresa, codigo: c.codigo };
    const emp = { nome: e.nome, codigo: c.codigo };
    return { ...c, empresa: e.nome, pode: permitidas.pode(emp), responsavel: daPessoa.responsavel(emp, 'contabil') };
  }).filter(c => c.pode);
  const dados = new Map(todas.map(c => [c.codigo, c]));
  const comErro = empresasComErro(todas).map(c => ({ ...c, responsavel: dados.get(c.codigo)?.responsavel || '', naoFecha: naoFecha(c) }));
  const responsaveis = [...new Set(comErro.map(c => c.responsavel).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  // trocou o mês e o responsável não está mais na lista: volta para todos
  const escolhido = responsavel === SEM_RESPONSAVEL || responsaveis.includes(responsavel) ? responsavel : TODOS;

  return {
    carregando: !pronto,
    erro: pronto?.erro || '',
    tentarDeNovo: () => setVez(v => v + 1),
    competencia,
    setCompetencia: (c: string) => { if (c) setParams(p => { const n = new URLSearchParams(p); n.set('c', c); return n; }, { replace: true }); },
    responsavel: escolhido,
    setResponsavel,
    opcoes: [{ valor: TODOS, rotulo: 'Todos os responsáveis' }, ...responsaveis.map(r => ({ valor: r, rotulo: r })),
      ...(comErro.some(c => !c.responsavel) ? [{ valor: SEM_RESPONSAVEL, rotulo: 'Sem responsável' }] : [])],
    lista: comErro.filter(c => escolhido === TODOS || (escolhido === SEM_RESPONSAVEL ? !c.responsavel : c.responsavel === escolhido)),
    comErro: comErro.length,
    noMes: todas.length,
    naoConferidas: todas.filter(c => !c.erros).length,
  };
}
