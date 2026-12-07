// ViewModel dos Erros do balancete (07/12/2026): o mês e a empresa aberta ficam no endereço (?c=2026-11&e=292). Lê o mês uma vez,
// ao abrir ou trocar o mês (o robô só grava de madrugada), e a empresa quando ela é aberta. Só as empresas que a pessoa pode abrir.
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { competenciasDaTela } from '../../../casca/navegacao';
import { caminhoDaConta, empresasComErro, linhaDoTempo, naoFecha, problemasDe, resumoDaEmpresa, textoParaMandar, type EmpresaConferida } from '../../../dados/errosDoBalancete';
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
  const naLista = lista.findIndex(c => String(c.codigo) === params.get('e'));
  const posicao = Math.max(0, naLista);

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
    /** o mês trocado dentro da empresa: ela continua aberta mesmo se lá não tiver erro */
    verNoMes: (c: string, e: EmpresaNaTela) => { setFiltro('erro'); setBusca(''); mudar({ c, e: String(e.codigo) }); },
    quantas: (f: Filtro) => daCarteira.filter(NO_FILTRO[f]).length,
    noMes: todas.length,
    lista: lista.map(c => ({ ...c, resumo: c.erros ? resumoDaEmpresa(c.erros) || 'Nenhum erro' : 'Ainda não conferida', naoFecha: naoFecha(c), problemas: problemasDe(c.erros || []).length })),
    // a do endereço abre mesmo fora do filtro (o mês sem erro, aberto pela linha do tempo)
    empresa: (naLista < 0 && !q && filtro === 'erro' && emOrdem.find(c => String(c.codigo) === params.get('e'))) || lista[posicao] || null,
    /** aberta pela pessoa (no celular, a lista dá lugar à empresa) */
    aberta: !!params.get('e') && emOrdem.some(c => String(c.codigo) === params.get('e')),
    posicao: naLista,
    abrir: (codigo: number) => mudar({ e: String(codigo) }),
    fechar: () => mudar({ e: '' }),
    ir: (passo: number) => { const c = lista[naLista < 0 ? (passo > 0 ? Math.min(1, lista.length - 1) : 0) : naLista + passo]; if (c) mudar({ e: String(c.codigo) }); },
  };
}

/** A empresa aberta: o balancete do mês (o caminho de cada conta) e os meses de antes (desde quando). */
export function useEmpresaComErro(empresa: EmpresaNaTela, competencia: string) {
  const alterdata = useAlterdata();
  const { toast } = useRetorno();
  const { codigo } = empresa;
  const [aberto, setAberto] = useState<string | null>(null);
  const [historico, setHistorico] = useState<readonly EmpresaConferida[] | null>(null);
  const temErro = empresa.total > 0;

  useEffect(() => {
    if (!temErro) return;
    let vale = true;
    // sem o histórico, a tela só não diz desde quando
    alterdata.historicoDosErros(codigo, competencia).then(h => { if (vale) setHistorico(h); }, () => undefined);
    return () => { vale = false; };
  }, [alterdata, codigo, competencia, temErro]);

  const balancete = temErro ? alterdata.balancete(codigo, competencia) : null;
  const problemas = problemasDe(empresa.erros || []).map(p => ({
    ...p,
    tempo: historico && linhaDoTempo(p, historico, competencia),
    caminho: balancete?.dados && p.erro.conta != null ? caminhoDaConta(p.erro, balancete.dados) : null,
  }));
  // o primeiro já vem aberto
  const atual = aberto ?? problemas[0]?.id ?? '';
  return {
    problemas,
    lendoBalancete: !!balancete && !balancete.carregado,
    aberto: atual,
    alternar: (id: string) => setAberto(atual === id ? '' : id),
    copiar: () => { void navigator.clipboard.writeText(textoParaMandar(empresa)).then(() => toast('Correções copiadas.'), () => toast('Não consegui copiar.')); },
  };
}
export type ProblemaNaTela = ReturnType<typeof useEmpresaComErro>['problemas'][number];
