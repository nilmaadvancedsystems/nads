// ViewModel dos Honorários no app (01/12/2026, a aba Honorários do entregas.html, para o admin e o office boy): o mês (‹ ›),
// "Pendentes | Na rota | Entregues | Todos", a busca, e cada cliente com a forma, o dia e a situação (a regra é a do core,
// honorariosDoMes). Só lê: tocar abre a página do cliente; o mapa e a ligação num toque. As entregas confirmadas do mês vêm
// numa busca só (repo.doPeriodo), quando a tela abre ou o mês muda.
import { entregas } from '@nads/core';
import { useEffect, useMemo, useState } from 'react';
import { useEntregasDeDocumentos } from '../../tarefas/dados/repo';
import { useJanelasDasEntregas } from '../../tarefas/telas/entregas/contextoDasJanelas';
import { textoDoErro } from '../../tarefas/telas/entregas/useJanelaDaParada';
import { abrirFora, vibrar } from '../dados/aparelho';

type Filtro = 'pendente' | 'na-rota' | 'entregue' | 'todos';
type Entrega = ReturnType<typeof entregas.entregaDoDocumento>;

const mesDe = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
function somarMes(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number);
  return mesDe(new Date(a, m - 1 + n, 1));
}
function ultimoDia(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  return mes + '-' + String(new Date(a, m, 0).getDate()).padStart(2, '0');
}

export function useHonorariosNoCelular() {
  const repo = useEntregasDeDocumentos();
  const janelas = useJanelasDasEntregas();
  const clientes = repo.clientes();
  const naRota = repo.naRota().lista;
  const [mes, setMes] = useState(() => mesDe(new Date()));
  const [filtro, setFiltro] = useState<Filtro>('pendente');
  const [busca, setBusca] = useState('');
  const [doMes, setDoMes] = useState<{ mes: string; lista: Entrega[]; erro: string } | null>(null);

  useEffect(() => {
    let vivo = true;
    const j = entregas.janelaDoPeriodo(mes + '-01', ultimoDia(mes));
    // a entrega da última noite do mês (depois das 21h em Brasília) cai no dia seguinte em UTC: um dia a mais de folga
    const fim = new Date(new Date(j.fim).getTime() + 86400000).toISOString();
    repo.doPeriodo(j.inicio, fim).then(l => { if (vivo) setDoMes({ mes, lista: l, erro: '' }); },
      err => { if (vivo) setDoMes({ mes, lista: [], erro: textoDoErro(err, 'Não foi possível buscar as entregas do mês.') }); });
    return () => { vivo = false; };
  }, [mes, repo]);

  const pronto = doMes?.mes === mes;
  const confirmadas = pronto && doMes ? doMes.lista : null;
  const todas = useMemo(() => entregas.honorariosDoMes(clientes.lista, confirmadas || [], naRota, mes), [clientes.lista, confirmadas, naRota, mes]);
  const porId = useMemo(() => new Map(clientes.lista.map(c => [c.id, c])), [clientes.lista]);
  const q = busca.trim();
  const visiveis = todas.filter(h => (filtro === 'todos' || h.situacao === filtro) && (!q || entregas.clienteCombina(porId.get(h.clienteId) || { nome: h.nome, codigoOrigem: '', documento: '' }, q)));
  const conta = (s: entregas.SituacaoDoHonorario) => todas.filter(h => h.situacao === s).length;

  return {
    carregando: !clientes.carregada || !pronto,
    erro: (pronto && doMes ? doMes.erro : '') || clientes.erro,
    mes: entregas.rotuloDaCompetencia(mes),
    anterior: () => { vibrar('leve'); setMes(m => somarMes(m, -1)); },
    proximo: () => { vibrar('leve'); setMes(m => somarMes(m, 1)); },
    filtros: ([['pendente', 'Pendentes'], ['na-rota', 'Na rota'], ['entregue', 'Entregues'], ['todos', 'Todos']] as [Filtro, string][]).map(([id, rotulo]) => ({
      id, rotulo, conta: id === 'todos' ? todas.length : conta(id), ativo: filtro === id, escolher: () => { vibrar('leve'); setFiltro(id); },
    })),
    busca, setBusca,
    linhas: visiveis.map(h => {
      const c = porId.get(h.clienteId);
      const mapa = entregas.linkDoMapa(c);
      const ligar = entregas.linkDaLigacao(c?.telefone);
      return {
        ...h,
        rotulo: entregas.rotuloDoHonorario(h.situacao),
        sub: [h.forma, h.dia ? 'dia ' + h.dia : '', h.situacao === 'entregue' && h.em ? 'entregue ' + entregas.dataBr(h.em.slice(0, 10)).slice(0, 5) : ''].filter(Boolean).join(' · '),
        abrir: () => janelas.abrir({ tipo: 'cliente', clienteId: h.clienteId, consulta: false }),
        irAteLa: mapa ? () => { vibrar('leve'); abrirFora(mapa); } : null,
        ligar: ligar ? () => { vibrar('leve'); abrirFora(ligar); } : null,
      };
    }),
  };
}
