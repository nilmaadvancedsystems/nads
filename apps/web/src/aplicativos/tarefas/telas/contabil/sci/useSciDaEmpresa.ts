// ViewModel da página SCI da empresa aberta (02/12/2026, Vitor: "ler o SCI direto do banco"; só no modo desenvolvedor, para
// testar com uma empresa de verdade antes de liberar). O mês na barra e o Pedir ao robô; a tabela dos pedidos (o mais novo em
// cima) com a situação ao vivo; e, do pedido pronto do mês escolhido, o balancete e o razão lidos do Firebird do SCI.
import { tarefas as t } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { empresas } from '@nads/core';
import { competenciasDaTela } from '../../../casca/navegacao';
import { useRepo, useSci } from '../../../dados/repo';
import { cnpjNoCadastro } from '../../../dados/cadastro.firestore';
import { pedidoDoSciAndando, type ContaDoBalancete, type LancamentoDoRazao, type PedidoDoSci } from '../../../dados/sci';

export type SituacaoDoPedidoSci = 'fila' | 'trabalhando' | 'pronto' | 'parcial' | 'erro' | 'cancelado';

/** O leitor do SCI de uma máquina vale se deu sinal há menos de 12 min (o robô grava a cada 5 min). */
const VALE_MS = 12 * 60 * 1000;

export function situacaoDoSci(p: PedidoDoSci): SituacaoDoPedidoSci {
  if (p.status === 'pendente') return 'fila';
  if (p.status === 'trabalhando') return 'trabalhando';
  if (p.status === 'cancelado') return 'cancelado';
  if (p.status === 'pronto') return Object.values(p.arquivos).some(a => a?.status === 'erro') ? 'parcial' : 'pronto';
  return 'erro';
}

export function useSciDaEmpresa() {
  const repo = useRepo();
  const sci = useSci();
  const { toast } = useRetorno();
  const { empresa: rota = '' } = useParams();
  const empresa = empresas.empresaPelaRota(repo.listarEmpresas(), rota);
  const codigo = empresa?.codigo != null ? Number(empresa.codigo) : null;
  const [competencia, setCompetencia] = useState(() => competenciasDaTela(1)[0]);
  const [fazendo, setFazendo] = useState('');

  const daEmpresa = codigo != null ? sci.pedidos(codigo) : { carregados: true, lista: [] };
  const robo = sci.robo();
  const lista = daEmpresa.lista;
  const andandoNoMes = pedidoDoSciAndando(lista, competencia);
  const agora = Date.now();
  const vistas = robo.maquinas.filter(m => agora - Date.parse(m.em || '') < VALE_MS);

  // o pedido pronto a mostrar: o do mês escolhido, senão o pronto mais novo
  const prontoDoMes = lista.find(p => p.competencia === competencia && situacaoDoSci(p) !== 'erro' && situacaoDoSci(p) !== 'cancelado' && situacaoDoSci(p) !== 'fila' && situacaoDoSci(p) !== 'trabalhando' && p.arquivos.balancete?.status === 'pronto');
  const prontoAtual = prontoDoMes || lista.find(p => p.arquivos.balancete?.status === 'pronto') || null;

  const [resultado, setResultado] = useState<{ pedidoId: string; carregando: boolean; erro: string; contas: readonly ContaDoBalancete[]; lancamentos: readonly LancamentoDoRazao[] }>({ pedidoId: '', carregando: false, erro: '', contas: [], lancamentos: [] });
  useEffect(() => {
    if (!prontoAtual) { setResultado(r => (r.pedidoId ? { pedidoId: '', carregando: false, erro: '', contas: [], lancamentos: [] } : r)); return; }
    let vivo = true;
    setResultado({ pedidoId: prontoAtual.id, carregando: true, erro: '', contas: [], lancamentos: [] });
    Promise.all([sci.balancete(prontoAtual), sci.razao(prontoAtual)])
      .then(([contas, lancamentos]) => { if (vivo) setResultado({ pedidoId: prontoAtual.id, carregando: false, erro: '', contas: contas || [], lancamentos: lancamentos || [] }); })
      .catch(e => { if (vivo) setResultado({ pedidoId: prontoAtual.id, carregando: false, erro: e instanceof Error ? e.message : String(e), contas: [], lancamentos: [] }); });
    return () => { vivo = false; };
  }, [prontoAtual, sci]);

  const comFazendo = async (chave: string, f: () => Promise<void>) => { setFazendo(chave); try { await f(); } finally { setFazendo(''); } };

  return {
    empresa,
    carregando: !daEmpresa.carregados,
    competencia,
    setCompetencia,
    rotuloCompetencia: t.rotuloCompetencia(competencia),
    lista,
    andandoNoMes,
    fazendo,
    /** o pedido pronto cujo balancete/razão está na tela */
    prontoAtual,
    resultado,
    /** o leitor do SCI do robô: pronto (alguma máquina lendo o banco) ou o motivo de não estar */
    robo: {
      carregado: robo.carregado,
      pronto: vistas.some(m => m.firebird === 'ok' && m.banco === 'ok'),
      motivo: !vistas.length ? 'O robô do servidor não deu sinal nos últimos minutos.'
        : vistas.some(m => m.firebird !== 'ok') ? 'O Firebird do SCI não foi encontrado no servidor.'
          : 'A cópia do banco do SCI não foi encontrada no servidor.',
    },
    async pedir() {
      if (codigo == null || !empresa) return;
      if (andandoNoMes) { toast(t.rotuloCompetencia(competencia) + ' já está na fila do robô.'); return; }
      await comFazendo('pedir', async () => {
        try {
          const cnpj = sci.exemplos ? '' : await cnpjNoCadastro(empresa.nome).catch(() => '');
          await sci.pedir({ codigo, empresa: empresa.nome, cnpj, competencia });
        } catch (e) { toast('Não consegui pedir: ' + (e instanceof Error ? e.message : String(e))); }
      });
    },
    async cancelar(p: PedidoDoSci) {
      await comFazendo('cancelar:' + p.id, async () => {
        try { await sci.cancelar(p.id); }
        catch (e) { toast('Não consegui cancelar: ' + (e instanceof Error ? e.message : String(e))); }
      });
    },
  };
}

export type VmSciDaEmpresa = ReturnType<typeof useSciDaEmpresa>;
