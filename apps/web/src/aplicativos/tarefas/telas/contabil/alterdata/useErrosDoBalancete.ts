// ViewModel da lista da Correção geral, no módulo Alterdata (07/12/2026): o mês e a empresa aberta ficam no endereço (?c=2026-11&e=292). Lê o mês uma vez,
// ao abrir ou trocar o mês (o robô só grava de madrugada), e a empresa quando ela é aberta. Só as empresas que a pessoa pode abrir.
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { competenciasDaTela } from '../../../casca/navegacao';
import { empresasComErro, naoFecha, problemasDe, resumoDaEmpresa, type EmpresaConferida } from '../../../dados/errosDoBalancete';
import { useAlterdata, useRepo } from '../../../dados/repo';
import { useEmpresasDaPessoa, useEmpresasPermitidas } from '../../empresas/andamento';

export const TODOS = 'todos', SEM_RESPONSAVEL = 'sem';
export type Filtro = 'erro' | 'nao-fecha' | 'dinheiro' | 'certo' | 'sem-conferir';
export type EmpresaNaTela = EmpresaConferida & { responsavel: string };
type Lido = { chave: string; lista: readonly EmpresaConferida[]; erro: string };

const semAcento = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const NO_FILTRO: Record<Filtro, (e: EmpresaConferida) => boolean> = {
  erro: e => e.total > 0,
  'nao-fecha': naoFecha,
  dinheiro: e => !!e.erros?.some(x => x.tipo === 'caixa' || x.tipo === 'bancos'),
  certo: e => !!e.erros && e.total === 0,
  'sem-conferir': e => !e.erros,
};

export function useErrosDoBalancete() {
  const alterdata = useAlterdata();
  const repo = useRepo();
  const permitidas = useEmpresasPermitidas();
  const daPessoa = useEmpresasDaPessoa();
  const [params, setParams] = useSearchParams();
  const [responsavel, setResponsavel] = useState<string>(TODOS);
  const [filtro, setFiltro] = useState<Filtro>('erro');
  const [busca, setBusca] = useState('');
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

  const mudar = (novos: Record<string, string>) => setParams(p => {
    const n = new URLSearchParams(p);
    for (const [k, v] of Object.entries(novos)) if (v) n.set(k, v); else n.delete(k);
    return n;
  }, { replace: true });

  const pronto = lido?.chave === chave && permitidas.carregada ? lido : null;
  const doNads = new Map(repo.listarEmpresas().filter(e => e.codigo != null).map(e => [Number(e.codigo), e]));
  const todas: EmpresaNaTela[] = (pronto?.lista || []).flatMap(c => {
    const emp = { nome: doNads.get(c.codigo)?.nome || c.empresa, codigo: c.codigo };
    return permitidas.pode(emp) ? [{ ...c, empresa: emp.nome, responsavel: daPessoa.responsavel(emp, 'contabil') || '' }] : [];
  });
  const responsaveis = [...new Set(todas.map(c => c.responsavel).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  // trocou o mês e o responsável não está mais na lista: volta para todos
  const escolhido = responsavel === SEM_RESPONSAVEL || responsaveis.includes(responsavel) ? responsavel : TODOS;
  const daCarteira = todas.filter(c => escolhido === TODOS || (escolhido === SEM_RESPONSAVEL ? !c.responsavel : c.responsavel === escolhido));

  // as com erro, as que não fecham na frente; as outras, pelo código
  const emOrdem = [...empresasComErro(daCarteira), ...daCarteira.filter(c => !c.total).sort((a, b) => a.codigo - b.codigo)] as EmpresaNaTela[];
  const q = semAcento(busca.trim());
  const lista = emOrdem.filter(c => NO_FILTRO[filtro](c) && (!q || semAcento(c.codigo + ' ' + c.empresa).includes(q)));
  return {
    carregando: !pronto,
    erro: pronto?.erro || '',
    tentarDeNovo: () => setVez(v => v + 1),
    competencia,
    setCompetencia: (c: string) => { if (c) mudar({ c }); },
    responsavel: escolhido,
    setResponsavel,
    opcoes: [{ valor: TODOS, rotulo: 'Todos os responsáveis' }, ...responsaveis.map(r => ({ valor: r, rotulo: r })),
      ...(todas.some(c => !c.responsavel) ? [{ valor: SEM_RESPONSAVEL, rotulo: 'Sem responsável' }] : [])],
    busca,
    setBusca,
    filtro,
    setFiltro: (f: Filtro) => setFiltro(f === filtro ? 'erro' : f),
    quantas: (f: Filtro) => daCarteira.filter(NO_FILTRO[f]).length,
    noMes: todas.length,
    lista: lista.map(c => ({ ...c, resumo: c.erros ? resumoDaEmpresa(c.erros) || 'Nenhum erro' : 'Ainda não conferida', naoFecha: naoFecha(c), problemas: problemasDe(c.erros || []).length })),
    /** a empresa aberta, mesmo fora do filtro */
    empresa: emOrdem.find(c => String(c.codigo) === params.get('e')) || null,
    abrir: (codigo: number) => mudar({ e: String(codigo) }),
    fechar: () => mudar({ e: '' }),
  };
}
