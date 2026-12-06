// O "Pedir ao robô" das notas na Importação (Vitor, 16/11/2026: "ensinar o robo do servidor a pegar entradas, saidas e
// tomados e prestados"): pede ao robô do servidor a planilha do Alterdata Fiscal do período da Tarefa, mostra a barra dele e,
// quando a planilha volta, entrega o arquivo para a mesma importação de quem sobe à mão. Só o pedido feito ou visto andando
// nesta tela é importado sozinho (abrir a tela outro dia não reimporta o pedido antigo).
// Entradas e saídas para todos (Vitor, 17/11/2026: "pode publicar, tanto entradas quanto saidas, ta funcionando"); tomados e
// prestados, enquanto o robô aprende a tela do ISS, só no modo desenvolvedor. O detalhe técnico (o que o robô viu, a tela, a
// foto) também só no modo desenvolvedor ("esse tanto de informacao apenas para o desenvolvedor").
import { conferencia as c } from '@nads/core';
import { useEffect, useRef, useState } from 'react';
import { useEsperaDoPc } from '../../../../dados/useEsperaDoPc';
import { useFilaDoPc } from '../../../../dados/filaDoPc';
import { marcarPedidoFeito, semConectar, useConexaoDoRobo } from '../../../../dados/useConexaoDoRobo';
import { modoDesenvolvedor } from '../../../../../../comum/modoDesenvolvedor';
import { cancelarPedidoDoFiscal, ouvirBalancetesDoPeriodo, ouvirPedidosDoFiscal, pedirBalancetePeriodo, pedirNotasDoFiscal, planilhaDoFiscal, roboDePcDoUsuario, type PedidoDoFiscal, type RelatorioDoFiscal } from '../../../../dados/notasDoFiscal.firestore';

const ANDANDO = ['pendente', 'pendentePc', 'trabalhando'];
// os pedidos que esta aba do navegador fez ou viu andando, e os já importados: fora do componente (17/11/2026: a pessoa trocou de
// aba da Importação no meio, a planilha chegou com a tela desmontada e não entrou; voltando à aba, entra)
const VISTOS = new Set<string>();
const IMPORTADOS = new Set<string>();

export function useNotasDoRobo(o: { tipo: c.PaginaImportacao; codigo: number | null; empresa: string; meses?: readonly string[]; importar: (f: File) => Promise<void> }) {
  const relatorio = o.tipo === 'balancete' ? null : (o.tipo as RelatorioDoFiscal);
  const ordenados = [...(o.meses || [])].sort();
  const competencia = ordenados[0] || '';
  const ate = ordenados[ordenados.length - 1] || '';
  const dev = modoDesenvolvedor();
  // só quem tem o robô no próprio PC (o servidor ainda não tem o Fiscal): o botão leva o nome; o robô do PC só atende o dono
  const doPc = roboDePcDoUsuario();
  // o balancete do período (17/11/2026: testado no modo desenvolvedor, "pode publicar pra todos"; o botão Vitor só na conta dele)
  const balancete = o.tipo === 'balancete';
  const disponivel = !!doPc && (balancete || !!relatorio) && !!o.codigo && !!competencia;
  const [pedidos, setPedidos] = useState<PedidoDoFiscal[] | null>(null);
  const [falha, setFalha] = useState('');
  const [pedindo, setPedindo] = useState(false);
  const [lendo, setLendo] = useState(false);
  // os pedidos que esta tela fez ou viu andando: só eles são importados quando ficam prontos (uma vez cada)
  const importar = useRef(o.importar);
  importar.current = o.importar;

  useEffect(() => {
    if (!disponivel || !o.codigo || (!balancete && !relatorio)) return;
    setPedidos(null);
    const chegou = (l: PedidoDoFiscal[]) => { setPedidos(l); setFalha(''); };
    if (balancete) return ouvirBalancetesDoPeriodo(o.codigo, chegou, e => setFalha(e.message));
    return ouvirPedidosDoFiscal(o.codigo, relatorio!, chegou, e => setFalha(e.message));
  }, [disponivel, relatorio, balancete, o.codigo]);

  // o pedido deste período (o mais novo)
  const doPeriodo = (pedidos || []).filter(p => p.competencia === competencia && p.ate === ate && p.status !== 'cancelado');
  const atual = doPeriodo[0] || null;

  useEffect(() => {
    if (!atual) return;
    if (ANDANDO.includes(atual.status)) { VISTOS.add(atual.id); return; }
    if (atual.status !== 'pronto' || !atual.arquivo || !VISTOS.has(atual.id) || IMPORTADOS.has(atual.id)) return;
    IMPORTADOS.add(atual.id);
    setLendo(true);
    planilhaDoFiscal(atual).then(f => importar.current(f), e => setFalha('Não consegui baixar a planilha do robô: ' + (e instanceof Error ? e.message : String(e))))
      .finally(() => setLendo(false));
  }, [atual]);

  async function pedir() {
    if (!disponivel || !o.codigo || pedindo || (!balancete && !relatorio)) return;
    setPedindo(true); setFalha(''); conexao.limpar();
    try {
      const id = balancete ? await pedirBalancetePeriodo({ codigo: o.codigo, empresa: o.empresa, competencia, ate })
        : await pedirNotasDoFiscal({ codigo: o.codigo, empresa: o.empresa, relatorio: relatorio!, competencia, ate });
      VISTOS.add(id);
      marcarPedidoFeito(id);
    } catch (e) {
      setFalha(e instanceof Error ? e.message : String(e));
    } finally { setPedindo(false); }
  }

  async function cancelar() {
    if (!atual || !ANDANDO.includes(atual.status)) return;
    try { await cancelarPedidoDoFiscal(atual.id); } catch (e) { setFalha(e instanceof Error ? e.message : String(e)); }
  }

  const andando = !!atual && ANDANDO.includes(atual.status);
  // parado na fila do PC: o porquê (o Contábil aberto duas vezes, fechado, na tela de login; o robô desligado)
  const espera = useEsperaDoPc(atual, !balancete);
  // a fila dos dois sistemas (02/12/2026): os pedidos da Tarefa e do minimum (SCI) que o robô do PC faz antes deste
  const fila = useFilaDoPc(atual);
  // 3 s sem o robô do PC conectar: cancela e o botão volta, com o erro (19/11/2026)
  const conexao = useConexaoDoRobo(atual, espera);
  // a tela travada enquanto o robô está no Alterdata ou a planilha está entrando (Vitor, 17/11/2026: "so bloqueia toda a acao
  // da tela"); na fila (sem máquina pronta pode demorar) só o botão fica carregando
  // só enquanto o robô mexe no Alterdata; a importação que vem depois tem a pergunta dela (17/11/2026: a camada ficava por cima
  // do "Como importar?" e a tela travava)
  const bloqueia = !!atual && atual.status === 'trabalhando';
  // fora do modo desenvolvedor, o erro sem o detalhe da tela (o tamanho, as janelas, o caminho da foto)
  const erroLimpo = (t: string) => (dev ? t : t.replace(/\s*\(tela \d+x\d+;[\s\S]*$/, '').trim());
  const situacao = !atual ? '' : atual.status === 'pendente' || atual.status === 'pendentePc' ? (espera || 'Na fila do robô' + (fila > 0 ? ' · ' + fila + ' na frente' : '')) : atual.status === 'trabalhando' ? (atual.etapa || (balancete ? 'O robô está no Alterdata Contábil' : 'O robô está no Alterdata Fiscal'))
    : atual.status === 'erro' ? 'O robô não conseguiu puxar do Alterdata: ' + (erroLimpo(atual.erro) || 'sem detalhe') : '';
  return {
    disponivel, pedindo, andando, lendo, conectando: pedindo || semConectar(atual), bloqueia, dev, espera, rotulo: doPc?.rotulo || '', pct: atual?.pct || 0, situacao, clique: andando && dev ? atual?.clique || '' : '',
    erro: atual?.status === 'erro' && !andando, falha: falha || conexao.erro, pedir, cancelar,
    /** o que o robô viu nas telas do Fiscal (o modo desenvolvedor mostra embaixo) */
    diag: !andando && dev ? atual?.diag || [] : [],
  };
}

export type NotasDoRobo = ReturnType<typeof useNotasDoRobo>;
