// ViewModel do executor (a tela cheia das etapas): a etapa da vez, a ferramenta dela, as objeções,
// o "Próximo" (check automático → marca feita e passa para a próxima), o "Interromper" (com o motivo)
// e o "Não se aplica". Cada coisa vira evento com hora e pessoa.
// Etapa com vários meses: a rota pode ser um período ('2026-06..2026-08'). Continua uma execução por mês; a
// etapa da vez é a primeira que falta em algum mês. Se a ferramenta trabalha o período (ferramenta.periodo, o
// Extrator), o Próximo confere e marca todos os meses que faltam de uma vez; senão, vai mês a mês.
// O período fica prometido: gravado em cada mês (execucao.periodo); abrir a empresa num desses meses leva de
// volta ao período, e só dá para encerrar quando todos os meses dele estiverem concluídos.
import { clientes as cl, empresas, extrator, formatos, tarefas as t, usuarios } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { extratorDaEmpresa, repoDoCadastro } from '../../dados/fonte';
import { useAlterdata, useCadastro, useCartaoEmpresarial, useCredLiquidacao, useVendeNoCartao, useExecucoesDoPeriodo, usePrestaServico, useRegimesDoEntregas, useRepo, useTarefasDelegadas } from '../../dados/repo';
import * as conf from '../../dados/conferenciaPorBalancete';
import { useConcluirComPergunta } from '../delegador/useConcluirComPergunta';
import { caminhoDaEmpresa, caminhoDoExecutor, BASE } from '../../casca/navegacao';
import { useOperador, type Operador } from '../../casca/operador';
import { CANCELAR_LOTE_A_QUALQUER_HORA } from '../../../../comum/desenvolvimento';
import { useDepartamentoDaTela } from '../../casca/departamento';
import { useModoDesenvolvedor } from '../../../../comum/modoDesenvolvedor';
import { apagarTiques, copiarTiques } from './useChecklistDaFolha';
import { useEscopoDoGuardado, useGuardado, useVersaoDoGuardado } from '../../../../comum/guardado';
import { dinamicoDaEmpresa } from '../../../../comum/contabilDaEmpresa';
import { criarTravaDeRepeticao } from '../../../../comum/travaDeRepeticao';
import { useEmpresasDoOperador, useEmpresasPermitidas } from '../empresas/andamento';

/**
 * A conferência automática do "Próximo" (extrato e razão importados…). DESLIGADA por enquanto (Vitor, 30/09/2026:
 * "libera pra mim, depois bloqueio de novo"): o Próximo marca a etapa como feita sem conferir. Para bloquear de
 * novo, volte para true.
 */
const CONFERIR_NO_PROXIMO = false;

export function useExecutor(rotaEmpresa: string, periodo: string) {
  useRegimesDoEntregas(); // o regime do Entregas, quando chega
  const repo = useRepo();
  // o balancete do Alterdata já gravado (balancetesAlterdata), ao vivo: a auto-conferência de saldos (só no modo desenvolvedor)
  const alt = useAlterdata();
  const navegar = useNavigate();
  const { toast, modal, aviso: avisar } = useRetorno();
  const op = useOperador().operador as Operador;
  // o modo desenvolvedor (Vitor, 06/10/2026): navega por todas as etapas, sem marcar nem desmarcar nada
  const [dev] = useModoDesenvolvedor();
  // a rotina do departamento de quem está trabalhando (Contábil ou Fiscal)
  const { dep, comDep, lista } = useDepartamentoDaTela();
  // a empresa de outra pessoa não abre nem pelo endereço (29/10/2026: "se não é encarregado não deve nem ver"); até o
  // Cadastro chegar (de onde vem o responsável), nenhuma: a tela espera, sem mostrar
  const permitidas = useEmpresasPermitidas();
  const achada = empresas.empresaPelaRota(repo.listarEmpresas(), rotaEmpresa);
  const mesesAbertos = t.competenciasDoPeriodo(periodo);
  // as tarefas delegadas: a etapa aberta pela tarefa (?delegada=) e a tarefa em conjunto
  const [paramsDaUrl] = useSearchParams();
  const idDelegada = paramsDaUrl.get('delegada');
  const repoDelegadas = useTarefasDelegadas();
  const listaDelegadas = repoDelegadas.lista();
  const euNaDelegacao = repoDelegadas.eu()?.uid || '';
  // quem recebeu uma etapa desta empresa entra nela mesmo sem ser a responsável no Cadastro (30/11/2026: a Clara, com a Contabilização
  // da Folha da 292, voltava para o início: "ela nao tem acesso a empresa"; "Deixa so aquela etapa disponivel"): pela tarefa
  // (?delegada=, só aquela etapa, o resto bloqueado) ou pelas etapas dela numa tarefa em conjunto deste período (só as dela)
  const recebeuAqui = !!euNaDelegacao && listaDelegadas.tarefas.some(x => !!x.etapaDelegada && x.etapaDelegada.rota === rotaEmpresa
    && x.responsavel.uid === euNaDelegacao && x.status !== 'cancelada' && (x.id === idDelegada || (!!x.etapaDelegada.conjunto && t.mesmoPeriodoDaTarefa(x.etapaDelegada.periodo, periodo))));
  const pelaDelegacao = !!achada && permitidas.carregada && !permitidas.pode(achada, mesesAbertos) && recebeuAqui;
  const empresa = achada && permitidas.carregada && (permitidas.pode(achada, mesesAbertos) || recebeuAqui) ? achada : null;
  // o diretor na empresa de outra pessoa navega por todas as etapas, livre (30/11/2026: "Libera pro diretor, navegar entre as
  // etapas livremente de outra pessoa que nao seja ele"): só para ver; a da frente aberta fica sem os botões de concluir.
  // Na dele, a ordem de sempre. O modo desenvolvedor, como antes, em todas.
  const daPessoa = useEmpresasDoOperador(op);
  const diretorDeFora = !dev && !!empresa && usuarios.nivelDeDiretor(op.nivel)
    && !((dep === 'fiscal' || dep === 'contabil') && (mesesAbertos.length ? mesesAbertos : [undefined]).every(m => daPessoa.minha(empresa, dep, m)));
  const navegaLivre = dev || diretorDeFora;
  // a da empresa (16/10/2026): no Contábil, a 62 (com o LCDPR) tem só a etapa LCDPR
  // e só as etapas do regime dela no período (08/12/2026): a Presumido e a Real não têm o Simples Nacional a recolher
  const rotina = t.rotinaPeloRegime(t.rotinaDaEmpresa(dep, empresa?.codigo) || t.ROTINA_CONTABIL, empresa?.codigo, mesesAbertos);
  // as seções da rotina, na ordem (Preparação, Ativo, Passivo, Resultado, Fechamento)
  const secoes = [...new Set(rotina.etapas.map(e => e.secao || ''))];
  // só mexe nas etapas que a rotina tem (a do LCDPR não tem Cartões, Creditor nem os adiantamentos)
  const temEtapa = (id: string) => rotina.etapas.some(e => e.id === id);
  // o "onde parou" desta empresa também no banco (16/10/2026): o que for dela vai e, ao abrir, o mais novo volta
  useEscopoDoGuardado(empresa ? formatos.slug(empresa.nome) : null, [empresa?.codigo, empresa?.nome]);
  const versaoDoGuardado = useVersaoDoGuardado();
  // a regra do Cadastro da empresa (presta serviços?): vai para a Conferência fiscal (?servicos=)
  const prestaServico = usePrestaServico(empresa?.nome ?? null, empresa?.codigo ?? null);
  // o Cadastro diz se a empresa tem cartão empresarial: a etapa Cartões entra (ou sai) nos meses do período
  const cartaoEmpresarial = useCartaoEmpresarial(empresa?.nome ?? null, empresa?.codigo ?? null);
  // e se recebe liquidação de cobrança no caixa: Sim põe o Creditor em todos os meses (Vitor, 08/10/2026)
  const credLiquidacao = useCredLiquidacao(empresa?.nome ?? null, empresa?.codigo ?? null);
  // e se vende no cartão: a etapa Vendas no cartão (o Conciliadorzinho) entra ou sai (Vitor, 16/10/2026)
  const vendeNoCartao = useVendeNoCartao(empresa?.nome ?? null, empresa?.codigo ?? null);
  const meses = mesesAbertos;
  // os bancos da empresa, do Cadastro (o nome de cada conta): para o balão do suporte perguntar "Qual banco?" (20/10/2026)
  const cadastroDaEmpresa = useCadastro(empresa?.nome || '', empresa?.codigo ?? null).cadastro;
  const bancosDaEmpresa = (cadastroDaEmpresa?.bancos || []).map(b => b.nome).filter((n, i, l) => !!n && l.indexOf(n) === i);
  const varios = meses.length > 1;
  const { porMes, carregada } = useExecucoesDoPeriodo(meses, rotina.departamento);
  // a execução de cada mês (a que já existe ou uma nova)
  const exDe: Record<string, t.Execucao> = {};
  if (empresa) for (const m of porMes) exDe[m.competencia] = m.execucoes.find(e => e.empresa === empresa.nome) || t.execucaoNova(empresa.nome, empresa.codigo, m.competencia, rotina.departamento);
  const concluidaEm = (id: string, c: string) => t.concluida(t.situacaoDa(exDe[c] || null, id));
  const concluirComPergunta = useConcluirComPergunta();
  // a tarefa em conjunto (Vitor, 12/11/2026: "mais de uma pessoa delegada, aí você coloca todas as boxes, quando o usuário
  // entrar na empresa, vai ter apenas os processos que ele vai fazer"): quem recebeu etapas desta empresa e período vê só
  // elas e as conclui na rotina; quem delegou (e quem não recebeu nada) continua com a empresa inteira
  const emConjunto = t.delegadas.tarefasEmConjunto(listaDelegadas.tarefas, rotaEmpresa, periodo);
  const minhas = dev ? [] : t.delegadas.etapasDaPessoaEmConjunto(listaDelegadas.tarefas, rotaEmpresa, periodo, euNaDelegacao).filter(id => rotina.etapas.some(e => e.id === id));
  const soAsMinhas = minhas.length > 0;
  const minhaPendente = (id: string) => (soAsMinhas && minhas.includes(id) && meses.some(c => !concluidaEm(id, c)) ? rotina.etapas.find(e => e.id === id) || null : null);
  // as etapas delegadas a outra pessoa, em aberto: quem delegou segue para as próximas enquanto ela faz (Vitor, 18/11/2026: "deleguei
  // a tarefa pra clara, tenho que fazer as outras coisas"; publicado para todos)
  const comOutros = new Set(listaDelegadas.tarefas.filter(x => !!x.etapaDelegada && x.etapaDelegada.rota === rotaEmpresa && t.mesmoPeriodoDaTarefa(x.etapaDelegada.periodo, periodo)
    && x.status !== 'cancelada' && x.status !== 'concluida' && x.responsavel.uid !== euNaDelegacao).map(x => x.etapaDelegada!.etapa));
  const falta = (e: t.Etapa) => meses.some(c => !concluidaEm(e.id, c));
  // a primeira que falta em algum mês do período (a delegada a outra pessoa fica para depois)
  const primeira = empresa && meses.length ? rotina.etapas.find(e => !comOutros.has(e.id) && falta(e)) || rotina.etapas.find(falta) || null : null;
  // a rotina concluída em todos os meses (o "Tudo pronto"): dá para rever as etapas e reabrir a empresa (11/11/2026)
  const tudoPronto = !!empresa && carregada && meses.length > 0 && !primeira;
  // a pendente do grupo que dá para abrir fora da ordem (t.etapaLivre)
  // (na tarefa em conjunto, qualquer uma das da pessoa que falte, fora da ordem)
  const pendenteLivre = (id: string) => { if (soAsMinhas) return minhaPendente(id); const e = t.etapaLivre(rotina, primeira, id); return e && meses.some(c => !concluidaEm(e.id, c)) ? e : null; };
  // a que a pessoa abriu no grupo fica guardada, como o resto do "onde parou"; concluída, volta a primeira que falta
  const [escolhida, setEscolhida] = useGuardado<string | null>(empresa ? 'etapa-escolhida|' + dep + '|' + formatos.slug(empresa.nome) + '|' + periodo : null, null);
  // a etapa da vez: a que a pessoa abriu no grupo ou a primeira que falta
  const etapa = (escolhida ? pendenteLivre(escolhida) : null) || (soAsMinhas ? rotina.etapas.find(e => minhaPendente(e.id)) || null : primeira);
  // a pessoa da tarefa em conjunto já fez todas as dela
  const minhasFeitas = soAsMinhas && carregada && !etapa;
  const pendentes = etapa ? meses.filter(c => !concluidaEm(etapa.id, c)) : [];
  // em lote (vários meses: o período escolhido na Importação), toda etapa trabalha o período inteiro, do começo ao fim
  // (Vitor, 02/10/2026): as ações valem para todos os meses que faltam. Num mês só, a ferramenta de período também.
  const juntos = varios || !!etapa?.tela?.periodo;
  const alvos = juntos ? pendentes : pendentes.slice(0, 1);
  const competencia = pendentes[0] || meses[meses.length - 1] || '';
  const ex = exDe[competencia] || null;
  // a etapa delegada (Vitor, 10/11/2026: "o resto da empresa fica bloqueada"): aberta pela tarefa, só ela e sem concluir a rotina
  // (a tarefa em conjunto aberta pela tarefa não: vale o de cima, as etapas da pessoa)
  const recebida = idDelegada ? listaDelegadas.tarefas.find(x => x.id === idDelegada && !!x.etapaDelegada && !x.etapaDelegada.conjunto && x.responsavel.uid === euNaDelegacao && x.status !== 'cancelada') : undefined;
  const etapaDelegada = recebida ? rotina.etapas.find(e => e.id === recebida.etapaDelegada?.etapa) || null : null;
  const carregando = !carregada || ((!!idDelegada || soAsMinhas) && !listaDelegadas.carregadas);
  // o Em lote da empresa (Vitor, 17/11/2026: "Em lote, definido uma vez, fica permanente, o usuario pode cancelar clicando em
  // cancelar funcao, mas ao atualizar continua la"): o período fica guardado na empresa (no banco, pelo código) até o Cancelar
  // função; abrir a empresa em qualquer mês fora dele leva de volta ao lote
  const [loteAtivo, setLoteAtivo] = useGuardado<string | null>(empresa?.codigo != null ? 'lote-ativo|' + dep + '|' + empresa.codigo : null, null);
  // o período foi estendido (Vitor, 14/12/2026: a 309 de até 09 para até 10): o link antigo (a tarefa delegada, o Em lote
  // guardado de outra pessoa) leva ao período novo, e esta tela não grava o antigo por cima
  const estendido = carregada && !dev ? [...meses.map(c => exDe[c]?.periodo), loteAtivo].find((p): p is string => !!p && t.periodoEstendido(periodo, p)) || null : null;
  useEffect(() => {
    if (!dev && varios && carregada && empresa && !estendido && loteAtivo !== periodo) setLoteAtivo(periodo);
  });
  // um mês só, mas que faz parte de um período prometido: o executor leva para o período
  const periodoDoMes = !varios && carregada && ex?.periodo && ex.periodo !== periodo && t.competenciasDoPeriodo(ex.periodo).length > 1 ? ex.periodo
    : !varios && carregada && loteAtivo && loteAtivo !== periodo && t.competenciasDoPeriodo(loteAtivo).length > 1 ? loteAtivo : null;
  const concluido = varios && carregada && t.periodoConcluido(meses.map(c => exDe[c] || null), rotina);

  // abriu o período: grava a promessa em cada mês dele (uma vez)
  const gravouPeriodo = useRef('');
  useEffect(() => {
    if (dev || !varios || !carregada || !empresa || estendido || gravouPeriodo.current === periodo) return;
    gravouPeriodo.current = periodo;
    for (const c of meses) {
      if (exDe[c] && exDe[c].periodo !== periodo) {
        const p = t.definirPeriodo(exDe[c], periodo, op.nome, new Date());
        repo.gravar(p.execucao, p.evento, exDe[c]);
      }
    }
  });
  // as gravações que esta tela faz sozinha (Cartões, Vendas no cartão, Creditor e o balancete): a mesma mudança (mês,
  // etapa, entra ou sai) espera 1 min antes de ser pedida de novo, e o dobro a cada vez, até 1 h (06-07/11/2026: com a
  // gravação da tarefa negada pelo banco, a execução voltava sem a mudança e a conta gravava de novo sem parar; foram 2,6
  // milhões de eventos "retirada" na Dornas Havana, 3,5 GB no banco). Estes efeitos rodam a cada desenho.
  const [podePedir] = useState(() => criarTravaDeRepeticao());
  // a etapa Cartões segue o Cadastro (Vitor, 07/10/2026): "Cartão empresarial: Sim" põe ela nos meses do período; "Não"
  // tira a que ainda não foi feita; não informado, não mexe. Só grava o que mudou (a próxima volta já vê igual).
  useEffect(() => {
    if (dev || !carregada || !empresa || cartaoEmpresarial == null || !temEtapa('cartoes')) return;
    for (const c of meses) {
      const exc = exDe[c];
      if (!exc) continue;
      const esta = !!exc.adicionadas?.includes('cartoes');
      if (cartaoEmpresarial && !esta) {
        if (!podePedir(c + '|cartoes|true')) continue;
        const a = t.adicionarEtapa(exc, 'cartoes', 'Cadastro: cartão empresarial', op.nome, new Date());
        repo.gravar(a.execucao, a.evento, exc);
      } else if (!cartaoEmpresarial && esta && !t.estadoDa(exc, 'cartoes')) {
        if (!podePedir(c + '|cartoes|false')) continue;
        const r = t.retirarEtapa(exc, 'cartoes', 'Cadastro: sem cartão empresarial', op.nome, new Date());
        repo.gravar(r.execucao, r.evento, exc);
      }
    }
  });
  // a etapa Vendas no cartão segue o Cadastro, como a Cartões: "Vende no cartão: Sim" põe nos meses; "Não" tira a não feita
  useEffect(() => {
    if (dev || !carregada || !empresa || vendeNoCartao == null || !temEtapa('vendas-cartao')) return;
    for (const c of meses) {
      const exc = exDe[c];
      if (!exc) continue;
      const esta = !!exc.adicionadas?.includes('vendas-cartao');
      if (vendeNoCartao && !esta) {
        if (!podePedir(c + '|vendas-cartao|true')) continue;
        const a = t.adicionarEtapa(exc, 'vendas-cartao', 'Cadastro: vende no cartão', op.nome, new Date());
        repo.gravar(a.execucao, a.evento, exc);
      } else if (!vendeNoCartao && esta && !t.estadoDa(exc, 'vendas-cartao')) {
        if (!podePedir(c + '|vendas-cartao|false')) continue;
        const r = t.retirarEtapa(exc, 'vendas-cartao', 'Cadastro: não vende no cartão', op.nome, new Date());
        repo.gravar(r.execucao, r.evento, exc);
      }
    }
  });
  // o Creditor segue o Cadastro (Vitor, 08/10/2026): "Liquidação de cobrança: Sim" põe ele em todos os meses do período.
  // Não ou sem resposta, não mexe aqui: ele entra pelo razão do caixa (ajustarCreditor).
  useEffect(() => {
    if (dev || !carregada || !empresa || credLiquidacao !== true || !temEtapa('creditor')) return;
    for (const c of meses) {
      const exc = exDe[c];
      if (!exc || exc.adicionadas?.includes('creditor') || !podePedir(c + '|creditor|true')) continue;
      const a = t.adicionarEtapa(exc, 'creditor', 'Cadastro: liquidação de cobrança', op.nome, new Date());
      repo.gravar(a.execucao, a.evento, exc);
    }
  });
  // o Creditor segue o lote (Vitor, 18/11/2026: "cade o creditor seguindo a regra do lote?"; "quero fazer o 09 do creditor"): no
  // Em lote, entrou num mês (CRÉD.LIQ.COBRANÇA no caixa ou o Cadastro), entra também nos meses seguintes do período; os de antes
  // ficam de fora (na 292: agosto feito, setembro para fazer)
  useEffect(() => {
    if (dev || !carregada || !empresa || !varios || !temEtapa('creditor')) return;
    const primeiro = meses.findIndex(c => t.etapaNoMes(exDe[c] || null, 'creditor'));
    if (primeiro < 0) return;
    for (const c of meses.slice(primeiro + 1)) {
      const exc = exDe[c];
      if (!exc || t.etapaNoMes(exc, 'creditor') || !podePedir(c + '|creditor|lote')) continue;
      const a = t.adicionarEtapa(exc, 'creditor', 'Em lote: o Creditor segue o período', op.nome, new Date());
      repo.gravar(a.execucao, a.evento, exc);
    }
  });
  /**
   * O balancete diz em quais meses uma etapa entra (Vitor, 15/10/2026: os adiantamentos só com saldo no dinâmico). Só
   * os meses que ele cobre; a etapa já feita no mês não sai.
   */
  // a mesma mudança (mês, etapa, entra ou sai) pela trava de cima: 1 min, depois o dobro a cada vez (06/11/2026: era só
  // 1 min, sem teto; com o banco negando o dia todo, ainda dava 60 eventos por hora por mudança)
  function ajustarPeloBalancete(b: { etapa: string; cobertos: readonly string[]; com: readonly string[]; motivo: string }) {
    if (!carregada || dev || !temEtapa(b.etapa)) return;
    for (const c of meses) {
      const exc = exDe[c];
      if (!exc || !b.cobertos.includes(c)) continue;
      const entra = b.com.includes(c) || !!t.estadoDa(exc, b.etapa);
      const pedida = c + '|' + b.etapa + '|' + entra;
      // a etapa que só existe quando o balancete pede (o Adiantamento salarial): entra e sai pelas adicionadas
      if (rotina.etapas.find(e => e.id === b.etapa)?.soQuandoAdicionada) {
        const esta = !!exc.adicionadas?.includes(b.etapa);
        const m = entra && !esta ? t.adicionarEtapa(exc, b.etapa, b.motivo, op.nome, new Date())
          : !entra && esta ? t.retirarEtapa(exc, b.etapa, b.motivo, op.nome, new Date()) : null;
        if (m && podePedir(pedida)) repo.gravar(m.execucao, m.evento, exc);
        continue;
      }
      const m = t.etapaPeloBalancete(exc, b.etapa, entra, b.motivo, op.nome, new Date());
      if (m && podePedir(pedida)) repo.gravar(m.execucao, m.evento, exc);
    }
  }
  const chaveDasExecucoes = meses.map(c => (exDe[c] ? JSON.stringify(exDe[c]) : '')).join('|');
  // os adiantamentos pelo balancete dinâmico já importado em Clientes (o guardado neste navegador), sem precisar abrir o
  // Clientes de novo (Vitor, 15/10/2026: "a 58 não tem adiantamento de clientes e você me pedindo")
  useEffect(() => {
    if (dev || !carregada || !empresa) return;
    // o da Importação (o primeiro passo; 16/10/2026) ou, antes dele, o que o Clientes importou
    const din = dinamicoDaEmpresa(empresa.nome, empresa.codigo);
    if (!din?.d) return;
    for (const [etapa, de, nome] of [['adiantamento-fornecedores', 'fornecedores', 'Adiantamento a fornecedores'], ['adiantamento-clientes', 'clientes', 'Adiantamento de clientes']] as const) {
      const a = cl.adiantamentoNoDinamico(din.d, meses, de);
      ajustarPeloBalancete({ etapa, ...a, motivo: (a.com.length ? nome + ' com saldo' : 'Sem ' + nome.toLowerCase()) + ' no balancete dinâmico' });
    }
    // o Empréstimos também (Vitor, 15/10/2026: "da mesma forma de empréstimo, tire ele daqui")
    const e = cl.emprestimosNoDinamico(din.d, meses);
    ajustarPeloBalancete({ etapa: 'emprestimos', ...e, motivo: (e.com.length ? 'Empréstimo ou financiamento com saldo' : 'Sem empréstimo nem financiamento') + ' no balancete dinâmico' });
    // e o Adiantamento salarial: só no mês com saldo (o certo é zerar; Vitor, 16/10/2026)
    const s = cl.adiantamentoSalarialNoDinamico(din.d, meses);
    ajustarPeloBalancete({ etapa: 'adiantamento-salarial', ...s, motivo: (s.com.length ? 'Adiantamento salarial com saldo' : 'Adiantamento salarial zerado') + ' no balancete dinâmico' });
  // só quando muda o que importa: o dinâmico é grande para ler a cada desenho (o guardado avisa quando muda)
  // (Vitor, 19/10/2026: "o nads está lerdo em outras máquinas") o porMes é uma lista nova a cada desenho: com ele aqui, o
  // dinâmico inteiro (às vezes vários MB) era lido e desfeito a cada desenho do Executor; vale o conteúdo das execuções
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dev, carregada, empresa?.nome, periodo, versaoDoGuardado, chaveDasExecucoes]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [conferindo, setConferindo] = useState(false);
  // rever uma etapa já concluída (Vitor, 05/10/2026): ela abre como estava, com os checks, tudo ofuscado; só o Editar
  // (na barra de cima) desmarca e a faz voltar a ser a da vez
  const [vendo, setVendo] = useState<string | null>(null);
  const revista = etapaDelegada || (vendo && vendo !== etapa?.id && (navegaLivre || meses.some(c => concluidaEm(vendo, c))) ? rotina.etapas.find(e => e.id === vendo) || null : null);
  const vista = revista || etapa;
  // a etapa "só quando adicionada" (o Creditor) trabalha os meses em que entrou: os do caixa com CRÉD.LIQ.COBRANÇA
  // (Vitor, 05/10/2026: "já deixa configurado, de acordo com os meses de cred liq do caixa")
  // (só os que faltam concluir; revendo a etapa já feita, todos em que ela entrou)
  const entrouEm = vista?.soQuandoAdicionada ? meses.filter(c => t.etapaNoMes(exDe[c] || null, vista.id)) : [];
  // no Em lote, o Creditor que entra num mês entra também nos seguintes do lote (o efeito "o Creditor segue o lote", acima)
  const mesesDaEtapa = revista ? entrouEm : entrouEm.filter(c => !concluidaEm(vista!.id, c));
  const compV = mesesDaEtapa[0] || (revista ? meses[meses.length - 1] || competencia : competencia);
  const juntosV = varios || !!vista?.tela?.periodo;

  // a auto-conferência de saldos pelo balancete do Alterdata já gravado (Vitor, 03/12/2026: "transforme a conferência manual
  // em auto-conferência"): SÓ no modo desenvolvedor, como a tela nova. Para as etapas de saldo (Clientes, Fornecedores,
  // Adiantamentos, Despesas e receitas), lê o balancete da empresa+competência e mostra ✅ ou ⚠️ com as contas fora do lugar.
  // É só auxílio (não marca a etapa): quem conclui continua sendo o operador. Os meses são os que a etapa trabalha.
  const conferindoBalancete = dev && !!empresa && empresa.codigo != null && !!vista && conf.ehEtapaConferida(vista.id);
  const mesesDaConferencia = conferindoBalancete ? (mesesDaEtapa.length ? mesesDaEtapa : juntosV && varios ? [...meses] : [compV]).filter(Boolean) : [];
  const balancetesDaConferencia = conferindoBalancete ? mesesDaConferencia.map(c => ({ competencia: c, b: alt.balancete(empresa!.codigo as number, c) })) : [];
  const autoConferencia = !conferindoBalancete || !vista || !conf.ehEtapaConferida(vista.id) ? null : (() => {
    const etapaId = vista.id;
    const carregando = balancetesDaConferencia.some(x => !x.b.carregado);
    const erro = balancetesDaConferencia.map(x => x.b.erro).find(Boolean) || '';
    const comDados = balancetesDaConferencia.filter(x => !!x.b.dados);
    const semDados = !carregando && !erro && comDados.length === 0;
    const varia = mesesDaConferencia.length > 1;
    const fora = comDados.flatMap(x => conf.conferirMes(x.b.dados!, etapaId).foraDoLugar.map(f => (varia ? { ...f, competencia: x.competencia } : f)));
    return { etapa: etapaId, ...conf.REGRA_DA_ETAPA[etapaId], carregando, erro, semDados, varios: varia, meses: mesesDaConferencia, foraDoLugar: fora, ok: !carregando && !erro && !semDados && fora.length === 0 };
  })();

  // a etapa em conjunto concluída em todos os meses: a tarefa de quem recebeu conclui junto (uma vez por tarefa nesta tela;
  // se o banco negar, não pede de novo sem parar)
  const concluiuTarefa = useRef(new Set<string>());
  useEffect(() => {
    if (dev || !carregada || !soAsMinhas || !meses.length) return;
    for (const x of emConjunto) {
      const id = x.etapaDelegada?.etapa || '';
      if (x.responsavel.uid !== euNaDelegacao || x.status === 'concluida' || concluiuTarefa.current.has(x.id) || !meses.every(c => concluidaEm(id, c))) continue;
      concluiuTarefa.current.add(x.id);
      repoDelegadas.salvar(x.id, { status: 'concluida' }).catch((e: unknown) => toast('Não concluí a tarefa: ' + (e instanceof Error ? e.message : String(e))));
    }
  });

  // começou (ou voltou a) uma etapa: um evento por etapa aberta (conta o tempo de cada uma)
  const iniciadas = useRef(new Set<string>());
  const chaveDosAlvos = alvos.join(',');
  useEffect(() => {
    if (!carregada || !etapa || dev) return;
    for (const c of chaveDosAlvos.split(',').filter(Boolean)) {
      const k = etapa.id + '|' + c;
      if (iniciadas.current.has(k) || !exDe[c]) continue;
      iniciadas.current.add(k);
      repo.registrar(exDe[c], t.eventoDeInicio(etapa.id, op.nome, new Date()));
    }
  });

  /**
   * Editar uma etapa concluída (o botão da barra de cima, ao rever): o check dela sai e ela vira a da vez (as outras
   * ficam como estão). Uma da frente pergunta antes. Etapa da vez: não faz nada.
   */
  async function voltarPara(id: string, confirmado = false) {
    // a rotina concluída (sem etapa da vez) também volta: é reabrir a empresa (11/11/2026)
    if ((!etapa && !tudoPronto) || carregando || conferindo) return;
    const alvo = rotina.etapas.findIndex(e => e.id === id);
    const daVez = etapa ? rotina.etapas.findIndex(e => e.id === etapa.id) : rotina.etapas.length;
    if (alvo < 0 || alvo === daVez) return;
    // uma etapa da frente já marcada (Vitor, 01/10/2026: "desmarque esses"): pergunta e desmarca só ela
    if (alvo > daVez) {
      if (!meses.some(m => concluidaEm(id, m))) return;
      // o Editar já perguntou
      if (!confirmado) {
        const nome = rotina.etapas[alvo].nome;
        const ok = await modal({ icone: 'checkCircle', titulo: 'Desmarcar ' + nome + '?', texto: 'A etapa volta a ficar pendente' + (varios ? ' em todos os meses do período' : '') + '.',
          botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Desmarcar', valor: true, variante: 'btn-primary' }] });
        if (!ok) return;
      }
    }
    // no período: volta em todos os meses em que ela estava feita
    // (30/10/2026: a cópia é a do clique, de antes da janela; com ela junto, o banco tira só o check desta etapa, sem
    // apagar o que chegou com a janela aberta)
    // a empresa concluída no mês: é reabrir a rotina (guarda quem reabriu e quando); senão, só a etapa volta
    for (const c of meses.filter(m => concluidaEm(id, m))) {
      const v = t.reabrirRotina(exDe[c], rotina, id, op.nome, new Date()) || t.voltarPara(exDe[c], id, op.nome, new Date());
      iniciadas.current.delete(id + '|' + c);
      repo.gravar(v.execucao, v.evento, exDe[c]);
    }
    setAviso(null);
    setVendo(null);
    setEscolhida(id);
  }

  /** Clique numa etapa do checklist: a concluída abre para rever (sem desmarcar); a da vez volta para ela; a pendente do grupo abre. */
  function abrirEtapa(id: string) {
    // desenvolvedor (e o diretor na empresa de outra pessoa): abre qualquer uma, só para ver
    if (navegaLivre) { setVendo(id === etapa?.id ? null : id); setAviso(null); return; }
    // tudo pronto: a etapa clicada abre para rever (antes o clique não fazia nada e a empresa ficava presa no "Tudo pronto")
    if (tudoPronto) { if (meses.some(c => concluidaEm(id, c))) { setVendo(id); setAviso(null); } return; }
    // a tarefa em conjunto com todas as da pessoa feitas: abre a clicada para rever
    if (minhasFeitas) { if (minhas.includes(id) && meses.some(c => concluidaEm(id, c))) { setVendo(id); setAviso(null); } return; }
    if (!etapa || carregando || conferindo) return;
    if (id === etapa.id) { setVendo(null); return; }
    if (pendenteLivre(id)) { setEscolhida(id); setVendo(null); setAviso(null); return; }
    if (meses.some(c => concluidaEm(id, c))) { setVendo(id); setAviso(null); }
  }

  // o link que abre numa etapa (16/11/2026: "generate a new link with the cheque especial app" → "Etapa de uma empresa"):
  // ?etapa=cheque-especial abre a etapa quando a empresa carrega, com as mesmas regras do clique no checklist (a etapa que
  // ainda não pode, porque falta a de antes, fica na da vez)
  const etapaDaUrl = paramsDaUrl.get('etapa');
  const abriuDaUrl = useRef(false);
  useEffect(() => {
    if (abriuDaUrl.current || !etapaDaUrl || carregando || !etapa) return;
    abriuDaUrl.current = true;
    if (etapaDaUrl !== etapa.id && rotina.etapas.some(e => e.id === etapaDaUrl)) abrirEtapa(etapaDaUrl);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etapaDaUrl, carregando, etapa?.id]);

  const ultimo = meses[meses.length - 1] || competencia;
  const voltar = () => navegar(lista + 'competencia=' + ultimo);
  const rotuloCurto = (c: string) => t.rotuloCurtoCompetencia(c);

  /** Confere e marca a etapa em cada mês que falta (no período, todos de uma vez); o que não passou vira aviso. */
  /**
   * semCheque: a Importação disse que nenhum banco fecha negativo — o Cheque especial nem aparece: fica dispensado
   * junto (Vitor, 02/10/2026: "se não tiver saldo negativo, nem coloque essa tarefa").
   */
  async function proximo(semCheque = false, laranja: string | null = null) {
    if (!ex || !etapa || conferindo) return;
    const pulaCheque = semCheque && etapa.id === 'extratos';
    // pelo check laranja: marca sem conferir, com o que faltava (a caixinha fica laranja)
    const marcar = (exc: t.Execucao) => laranja !== null
      ? t.fazerComPendencia(exc, etapa.id, laranja, op.nome, new Date())
      : t.fazer(exc, etapa.id, op.nome, new Date());
    /** grava a etapa feita e, sem dia negativo, o Cheque especial dispensado em cima dela (a mesma execução) */
    const gravarFeita = (ev: ReturnType<typeof t.fazer>, antes: t.Execucao) => {
      repo.gravar(ev.execucao, ev.evento, antes);
      if (!pulaCheque) return;
      const d = t.dispensar(ev.execucao, 'cheque-especial', 'sem-saldo-negativo', '', op.nome, new Date());
      repo.gravar(d.execucao, d.evento, ev.execucao);
    };
    setConferindo(true);
    try {
      if (!CONFERIR_NO_PROXIMO || laranja !== null) {
        // liberado: marca feita em cada mês que falta, sem conferir
        for (const c of alvos) gravarFeita(marcar(exDe[c]), exDe[c]);
        setAviso(null);
        toast(etapa.nome + ': feita' + (varios ? ' em ' + alvos.map(rotuloCurto).join(', ') : '') + '.');
        return;
      }
      const ext = t.precisaDoExtrator(etapa) ? await extratorDaEmpresa(ex.empresa) : null;
      // os bancos da empresa na competência: os do Cadastro, quando ela tem; senão, os de antes
      const cad = ext ? await repoDoCadastro().obter(ex.empresa, ex.codigo) : null;
      const falhas: string[] = [];
      const feitos: string[] = [];
      let semMov = 0;
      for (const c of alvos) {
        const exc = exDe[c];
        const { bancos, primeiro } = ext ? extrator.bancosDaEmpresaNa(ext, cad, exc.codigo, c) : { bancos: [], primeiro: undefined };
        if (ext && t.todosSemMovimento(exc, bancos)) {
          // nenhum banco teve movimento: a etapa não se aplica nesta competência
          const d = t.dispensar(exc, etapa.id, 'sem-movimento', '', op.nome, new Date());
          repo.gravar(d.execucao, d.evento, exc);
          feitos.push(c); semMov++;
          continue;
        }
        const r = t.verificar(etapa, c, ext?.arquivos || [], ext ? { bancos, primeiro, semMovimento: exc.semMovimento || [] } : undefined);
        if (!r.ok) {
          falhas.push((varios ? rotuloCurto(c) + ': ' : '') + r.motivo);
          repo.registrar(exc, t.eventoDeVerificacaoFalhou(etapa.id, op.nome, new Date(), r.motivo));
          continue;
        }
        const fz = t.fazer(exc, etapa.id, op.nome, new Date());
        gravarFeita(fz, exc);
        feitos.push(c);
      }
      setAviso(falhas.length ? falhas.join(' · ') : null);
      if (feitos.length) toast(etapa.nome + (semMov === feitos.length ? ': sem movimento' : ': feita') + (varios ? ' em ' + feitos.map(rotuloCurto).join(', ') : '') + '.');
    } catch (e) {
      setAviso('Não consegui conferir agora: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setConferindo(false);
    }
  }

  /**
   * O check laranja ao lado do sino (Vitor, 11/11/2026: "está ocorrendo muitos bugs e está travando a equipe"): segue sem
   * o que a tela diz que falta; o que faltava fica no histórico da etapa, para olhar depois.
   */
  function seguirMesmoAssim(faltava: string[], semCheque = false) {
    return proximo(semCheque, faltava.join(' · '));
  }

  /**
   * O diretor na empresa de outra pessoa, com todas as etapas que faltam já verdes na tela (Vitor, 08/12/2026, na 237: "ta tudo
   * verde e concluido e vc nao colocou como 100%"): o verde de ver não gravava nada. Marca todas feitas, em cada mês, no nome dele.
   */
  function concluirVerdes(ids: readonly string[]) {
    if (!diretorDeFora || conferindo) return;
    for (const c of meses) {
      let exc = exDe[c];
      if (!exc) continue;
      for (const id of ids) {
        if (t.concluida(t.situacaoDa(exc, id))) continue;
        const ev = t.fazer(exc, id, op.nome, new Date());
        repo.gravar(ev.execucao, ev.evento, exc);
        exc = ev.execucao;
      }
    }
    setVendo(null);
    setAviso(null);
    toast((empresa?.nome || 'Empresa') + ' concluída.');
  }

  async function naoSeAplica(objecao: t.Objecao) {
    if (!ex || !etapa) return;
    const ok = await modal<boolean>({
      icone: 'checkCircle', titulo: 'Não se aplica?', texto: etapa.nome + ': "' + objecao.texto + '". A etapa conta como concluída nesta competência.',
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Não se aplica', valor: true, variante: 'btn-primary' }],
    });
    if (!ok) return;
    // (30/10/2026: a cópia é a do clique, de antes da janela; com ela junto, o banco grava só esta etapa, sem apagar o que
    // chegou com a janela aberta)
    for (const c of alvos) {
      const d = t.dispensar(exDe[c], etapa.id, objecao.id, '', op.nome, new Date());
      repo.gravar(d.execucao, d.evento, exDe[c]);
    }
    setAviso(null);
  }

  /** Solução de uma objeção (os botões embaixo): as que dependem de Drive/Contato ainda estão em desenvolvimento. */
  function resolver(o: t.Objecao) {
    if (o.solucao.tipo === 'orientacao') { avisar({ tom: 'info', titulo: o.texto, texto: o.solucao.texto }); return; }
    if (o.solucao.tipo === 'nao-se-aplica') { void naoSeAplica(o); return; }
    if (o.solucao.tipo === 'contato') { toast('Contato (e-mail ao cliente): em desenvolvimento.'); return; }
    if (o.solucao.tipo === 'drive') { toast('Drive: em desenvolvimento.'); return; }
  }

  // os grupos da rotina (os botões no canto do cabeçalho): quantas etapas feitas, o da vez e os da frente (travados)
  const concluidaNoPeriodo = (id: string) => meses.length > 0 && meses.every(c => concluidaEm(id, c));
  const iDaVez = etapa ? secoes.indexOf(etapa.secao || '') : secoes.length;
  const iVisto = vista ? secoes.indexOf(vista.secao || '') : iDaVez;
  // feito: os de trás (tudo concluído); atual: o da vez; travado: os da frente; visto: o que está na tela
  const grupos = secoes.map((nome, i) => {
    const es = rotina.etapas.filter(e => (e.secao || '') === nome);
    return { nome, feitas: es.filter(e => concluidaNoPeriodo(e.id)).length, total: es.length, feito: i < iDaVez, atual: i === iDaVez, travado: !navegaLivre && i > iDaVez, visto: i === iVisto };
  });
  /** Abrir um grupo de trás: revê a primeira etapa dele (sem desmarcar nada); o da vez: volta para a etapa da vez. */
  function abrirGrupo(nome: string) {
    if (navegaLivre) { const p = rotina.etapas.find(e => (e.secao || '') === nome); if (p) setVendo(p.id === etapa?.id ? null : p.id); return; }
    const i = secoes.indexOf(nome);
    if (i < 0 || i > iDaVez) return;
    if (i === iDaVez) { setVendo(null); return; }
    const primeira = rotina.etapas.find(e => (e.secao || '') === nome && meses.some(c => concluidaEm(e.id, c)));
    if (primeira) { setVendo(primeira.id); setAviso(null); }
  }

  return {
    /** o Cadastro ainda não chegou: não dá para saber se a empresa é da pessoa */
    // e, sem ser a responsável, as tarefas delegadas ainda não chegaram (a etapa delegada a ela abre quando chegarem)
    esperandoEmpresa: !permitidas.carregada || (!!achada && !permitidas.pode(achada, mesesAbertos) && !listaDelegadas.carregadas),
    /** entrou só pela delegação, mas a etapa dela não está na rotina: não abre a empresa inteira */
    semEtapaLiberada: pelaDelegacao && !carregando && !etapaDelegada && !soAsMinhas,
    bancosDaEmpresa,
    departamento: rotina.departamento,
    grupos, abrirGrupo,
    /** o nome para mostrar: a razão social trocada no Cadastro › Empresa (13/11/2026), ou o nome */
    nomeNaTela: empresa ? empresas.nomeParaMostrar(empresa) : '',
    empresa, competencia, periodo, meses, varios, rotuloCompetencia: t.rotuloDoPeriodo(meses.length ? meses : [competencia]),
    carregando: !carregada,
    etapas: rotina.etapas.map((e, i) => {
      const feitos = meses.filter(c => concluidaEm(e.id, c)).length;
      const parada = meses.some(c => t.situacaoDa(exDe[c] || null, e.id) === 'interrompida');
      // feita pelo check laranja em algum mês: a caixinha fica laranja
      const laranja = meses.some(c => exDe[c]?.etapas[e.id]?.objecao === t.CHECK_LARANJA);
      // o grupo na barra lateral (Preparação, Ativo, Passivo…): a mesma seção, o mesmo número
      const grupo = secoes.indexOf(e.secao || '');
      // o Cheque especial dispensado por não ter dia negativo: some da lista
      // a etapa "só quando adicionada" (o Creditor) que não entrou em nenhum mês: também some
      // e a etapa de outro mês do ano (o Estoque só em dezembro; Vitor, 07/10/2026): fora dele, nem aparece
      // o Pró-labore dispensado por a empresa não ter a conta (01/12/2026): também some
      const oculta = (e.id === 'cheque-especial' && meses.length > 0 && meses.every(c => exDe[c]?.etapas[e.id]?.objecao === 'sem-saldo-negativo'))
        || (e.id === 'pro-labore' && meses.length > 0 && meses.every(c => exDe[c]?.etapas[e.id]?.objecao === 'sem-pro-labore'))
        || (!!e.soQuandoAdicionada && !meses.some(c => t.etapaNoMes(exDe[c] || null, e.id)))
        || (!!e.meses && meses.length > 0 && !meses.some(c => t.etapaNoMesDoAno(e, c)));
      // a que a pessoa desmarcou (o Editar › Desmarcar) e ainda não concluiu de novo em algum mês: a caixinha fica vazia, sem o
      // check automático (Vitor, 29/12/2026: "eu clico em editar e desmarcar e ele fica bugado, nao deixa")
      const desfeita = meses.some(c => t.desfeitaPelaPessoa(exDe[c] || null, e.id));
      return { id: e.id, n: i + 1, nome: e.nome, secao: e.secao, grupo, oculta, situacao: feitos === meses.length && meses.length ? 'feita' as const : parada ? 'interrompida' as const : 'pendente' as const, laranja, desfeita, feitos, atual: e.id === vista?.id, daVez: e.id === etapa?.id };
    }),
    // a etapa na tela: a da vez ou, revendo, a concluída que a pessoa abriu
    etapa: vista, n: vista ? rotina.etapas.findIndex(e => e.id === vista.id) + 1 : 0, total: rotina.etapas.length,
    /** revendo uma etapa concluída: tudo ofuscado, só o Editar */
    // (no modo desenvolvedor, a etapa da frente aberta para ver não é "concluída": fica livre, sem a barra do Editar)
    revendo: !etapaDelegada && !!revista && meses.some(c => concluidaEm(revista.id, c)),
    /** o diretor na empresa de outra pessoa (navega livre por todas) */
    diretorDeFora,
    /** o diretor olhando uma etapa da frente, que ainda não é a da vez: só ver, sem concluir */
    soOlhando: diretorDeFora && !!revista && !meses.some(c => concluidaEm(revista.id, c)),
    /** aberta pela tarefa delegada: só esta etapa */
    delegada: !!etapaDelegada,
    /** a tarefa em conjunto: a pessoa recebeu etapas desta empresa e vê só elas */
    soAsMinhas, minhasFeitas,
    ehMinha: (id: string) => minhas.includes(id),
    /** com quem está a etapa na tarefa em conjunto (o nome; '' = com ninguém) */
    comQuem: (id: string) => emConjunto.find(x => x.etapaDelegada?.etapa === id)?.responsavel.nome || '',
    /** as tarefas em conjunto desta empresa e período (a janela de quem delega) */
    emConjunto,
    // o Editar pergunta antes de desmarcar (Vitor, 05/10/2026)
    // a empresa concluída: o Editar reabre a rotina nesta etapa (as outras continuam feitas; fica guardado quem reabriu)
    editar: async () => {
      if (!revista) return;
      const ok = tudoPronto
        ? await modal<boolean>({ icone: 'repeat', titulo: 'Reabrir ' + (empresa?.nome || 'a empresa') + '?', texto: revista.nome + ' volta a ficar pendente' + (varios ? ' em todos os meses do período' : '')
            + ' e a empresa sai de Concluída. As outras etapas continuam feitas, como estão. Fica registrado que ' + op.nome + ' reabriu agora.',
          botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Reabrir', valor: true, variante: 'btn-primary' }] })
        : await modal<boolean>({ titulo: 'Desmarcar ' + revista.nome + '?', texto: 'A etapa volta a ficar pendente' + (varios ? ' em todos os meses do período' : '') + ' e vira a etapa da vez.',
          botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Desmarcar', valor: true, variante: 'btn-primary' }] });
      if (!ok) return;
      await voltarPara(revista.id, true);
      if (tudoPronto) toast((empresa?.nome || 'Empresa') + ' reaberta em ' + revista.nome + '.');
    },
    voltarAEtapaDaVez: () => setVendo(null),
    /** a rotina concluída em todos os meses: sem etapa da vez (o "Tudo pronto"); as etapas abrem para rever e reabrir */
    tudoPronto,
    /** Tudo pronto › Revisar: abre a primeira etapa feita, para rever (sem desmarcar nada) */
    revisar: () => {
      const p = rotina.etapas.find(e => meses.some(c => !!t.estadoDa(exDe[c] || null, e.id) && t.etapaNoMes(exDe[c] || null, e.id)));
      if (p) { setVendo(p.id); setAviso(null); }
    },
    /**
     * a última reabertura da empresa (quem, quando, em qual etapa): emAberto enquanto não foi concluída de novo (a faixa
     * acima do cabeçalho); depois, só a lembrança no "Tudo pronto"
     */
    reabertura: (() => {
      const r = meses.map(c => exDe[c]?.rotinaReaberta).filter((x): x is t.ReaberturaDaRotina => !!x).sort((a, b) => b.em.localeCompare(a.em))[0];
      if (!r) return null;
      const nome = rotina.etapas.find(e => e.id === r.etapa)?.nome || r.etapa;
      const quando = new Date(r.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
      return { texto: 'Reaberta por ' + r.por + ' em ' + quando + ', na etapa ' + nome, emAberto: meses.some(c => !!t.reaberturaEmAberto(exDe[c] || null, rotina)) };
    })(),
    /** o modo desenvolvedor: só ver (o Avançar azul vai para a próxima etapa sem marcar nada) */
    dev,
    /**
     * a auto-conferência de saldos pelo balancete do Alterdata já gravado (só no modo desenvolvedor; null nas outras etapas):
     * a regra da etapa, se está carregando/sem dados/erro, e as contas fora do lugar. É auxílio: não marca a etapa.
     */
    autoConferencia,
    /** o relatório (início e fim): o regime e as etapas que entram no mês, cada uma com a situação, quem e quando */
    relatorio: {
      regime: t.regimeDaEmpresa(empresa?.codigo ?? null, competencia || undefined),
      etapas: rotina.etapas.filter(e => t.etapaNoMes(ex, e.id) && e.secao !== 'Relatório inicial' && e.secao !== 'Relatório final').map(e => {
        const est = t.estadoDa(ex, e.id);
        return { id: e.id, nome: e.nome, secao: e.secao || '', situacao: est?.situacao || ('pendente' as const), por: est?.por || '', em: est?.em || '' };
      }),
    },
    /** os valores que as etapas informaram neste mês (o total da folha do DP) */
    valores: ex?.valores || {},
    /**
     * a etapa informa um valor (o DP, o total da folha): fica na execução do mês. Vários seguidos partem da mesma cópia
     * (os números da conferência, 30/10/2026: só o último ficava); com a cópia junto, cada um grava só o seu valor
     */
    informarValor: (chave: string, valor: number) => {
      if (!ex || !etapa) return;
      const v = t.informarValor(ex, etapa.id, chave, valor, op.nome, new Date());
      repo.gravar(v.execucao, v.evento, ex);
    },
    /**
     * O ⚡ › Apagar início (Vitor, 06/10/2026): a rotina volta ao começo — toda etapa pendente, em todos os meses do
     * período, e os tiques dos checklists apagados. Só no modo desenvolvedor: nada vai para o banco (fica só nesta tela).
     */
    apagarInicio: async () => {
      if (!dev || !empresa) return;
      const ok = await modal<boolean>({ icone: 'alert', titulo: 'Excluir o início?', texto: 'Todas as etapas de ' + empresa.nome + ' voltam a ficar pendentes' + (varios ? ' em todos os meses do período' : '') + ' e os checklists ficam sem tiques. Modo desenvolvedor: só nesta tela, nada muda no banco.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir o início', valor: true, variante: 'btn-primary' }] });
      if (!ok) return;
      const agora = new Date();
      for (const c of meses) {
        let atual = exDe[c];
        if (!atual) continue;
        for (const id of Object.keys(atual.etapas || {})) {
          const v = t.voltarPara(atual, id, op.nome, agora);
          repo.gravar(v.execucao, v.evento, atual);
          atual = v.execucao;
        }
      }
      apagarTiques(empresa.nome);
      iniciadas.current.clear();
      setAviso(null);
      setVendo(null);
    },
    temAvancar: dev && !!vista && rotina.etapas.findIndex(e => e.id === vista.id) < rotina.etapas.length - 1,
    avancar: () => {
      const i = vista ? rotina.etapas.findIndex(e => e.id === vista.id) : -1;
      const p = rotina.etapas[i + 1];
      if (p) setVendo(p.id === etapa?.id ? null : p.id);
    },
    interrompidaAntes: etapa && ex ? t.estadoDa(ex, etapa.id)?.situacao === 'interrompida' ? t.estadoDa(ex, etapa.id) : null : null,
    /** a tela própria da etapa (no lugar da ferramenta em iframe): a empresa e os meses que ela trabalha */
    tela: vista?.tela && empresa ? {
      id: vista.tela.id,
      etapa: { nome: empresa.nome, codigo: empresa.codigo, competencia: compV, meses: mesesDaEtapa.length ? mesesDaEtapa : juntosV && varios ? [...meses] : [compV], dev, prestaServico,
        // os meses que iam no ?meses= do iframe: os da etapa (o Creditor, o Cartões…) ou os do Em lote; num mês só, nenhum
        mesesDaTarefa: mesesDaEtapa.length > 0 || (juntosV && varios),
        /** o período lá em cima (o botão Vitor puxa o razão dele inteiro, não só os meses que faltam na etapa) */
        periodo: meses.length ? [...meses] : [compV] },
    } : null,
    /** os meses que a etapa ainda precisa (no período) */
    pendentes: pendentes.map(rotuloCurto),
    aviso, conferindo, proximo, seguirMesmoAssim, concluirVerdes,
    abrirEtapa,
    /** a etapa pendente do grupo que abre fora da ordem */
    livre: (id: string) => !dev && !!pendenteLivre(id),
    resolver,
    /** o Cheque especial aberto, mas sem nenhum dia negativo: dispensa e segue (Vitor, 02/10/2026) */
    dispensarSemCheque: () => {
      if (!etapa || etapa.id !== 'cheque-especial') return;
      for (const c of alvos) {
        const d = t.dispensar(exDe[c], etapa.id, 'sem-saldo-negativo', '', op.nome, new Date());
        repo.gravar(d.execucao, d.evento, exDe[c]);
      }
    },
    /** o Pró-labore da empresa sem conta de pró-labore: dispensa e segue (01/12/2026, Vitor: "Sim, dispensa") */
    dispensarSemProlabore: () => {
      if (!etapa || etapa.id !== 'pro-labore') return;
      for (const c of alvos) {
        const d = t.dispensar(exDe[c], etapa.id, 'sem-pro-labore', '', op.nome, new Date());
        repo.gravar(d.execucao, d.evento, exDe[c]);
      }
    },
    sair: etapaDelegada ? () => navegar(BASE + '/inicio?aba=minhas') : voltar,
    /** a etapa delegada em aberto: quem recebeu conclui a tarefa daqui mesmo (12/11/2026: a Clara não achava o Concluir) */
    podeConcluirDelegada: !!etapaDelegada && !!recebida && recebida.status !== 'concluida',
    concluirDelegada: async () => {
      if (!recebida) return;
      try {
        // "Mais algo que eu deva saber?" (18/11/2026)
        if (!(await concluirComPergunta(recebida, () => repoDelegadas.salvar(recebida.id, { status: 'concluida' })))) return;
        toast('Tarefa concluída.');
        navegar(BASE + '/inicio?aba=minhas');
      } catch (e) { toast('Não concluí a tarefa: ' + (e instanceof Error ? e.message : String(e))); }
    },
    /** Os bancos sem movimento de cada mês (a ferramenta da etapa mostra a linha marcada no mês que estiver aberto). */
    semMovimentoPorMes: Object.fromEntries(meses.map(c => [c, exDe[c]?.semMovimento || []])) as Record<string, string[]>,
    marcarSemMovimento: (banco: string, marcado: boolean, mes?: string) => {
      const c = mes && exDe[mes] ? mes : competencia;
      if (!exDe[c] || !etapa || carregando) return;
      const m = t.marcarSemMovimento(exDe[c], etapa.id, banco, marcado, op.nome, new Date());
      repo.gravar(m.execucao, m.evento, exDe[c]);
    },
    /** o mês aberto faz parte de um período prometido: para onde levar */
    irParaPeriodo: estendido && empresa ? comDep(caminhoDoExecutor(empresas.rotaDaEmpresa(empresa), estendido) + (idDelegada ? '?delegada=' + encodeURIComponent(idDelegada) : ''))
      // quem entrou pela tarefa delegada de um mês (a etapa dela ou a tarefa em conjunto) fica no mês: o período prometido
      // (o Em lote de outra pessoa) não vale para a tarefa dela, e levava para fora (15/12/2026, a Clara na 54 de 10/2026: o
      // 10 ia para 08 a 10, a tarefa em conjunto de 10/2026 não valia lá e ela voltava para o início)
      : !etapaDelegada && !idDelegada && listaDelegadas.carregadas && !soAsMinhas && periodoDoMes && empresa ? comDep(caminhoDoExecutor(empresas.rotaDaEmpresa(empresa), periodoDoMes)) : null,
    /** os meses para estender a Tarefa: depois do último, até o mês passado, sem passar de 24 meses no período */
    mesesParaEstender: meses.length ? t.competenciasRecentes(new Date(), 24).filter(c => !!t.estenderPeriodo(periodo, c)).reverse() : [],
    /**
     * Estender até (Vitor, 14/12/2026: "atualizei a 309 até o 09, pela metade, agora quero atualizar até o 10, aproveitando dados
     * do 09… deixe pelo menos os extratos e as importações sem mexer? só colocar o mês 10 junto"). Cada mês tem a própria
     * execução: os de antes ficam como estão (etapas concluídas, extratos, importações, conciliações); só entram os meses novos,
     * com as etapas pendentes só neles. Os tiques dos checklists (deste navegador) passam para o período novo.
     */
    estenderAte: async (ate: string) => {
      const novo = t.estenderPeriodo(periodo, ate);
      if (!empresa || !novo || carregando) return;
      const novos = t.competenciasDoPeriodo(novo).filter(c => !meses.includes(c));
      const mm = t.rotuloNumericoCompetencia;
      const ok = await modal<boolean>({ icone: 'calendar', titulo: 'Estender até ' + mm(ate) + '?',
        texto: 'O que já foi feito de ' + t.rotuloDoPeriodo(meses) + ' fica como está: extratos, importações, conciliações, checks e etapas concluídas. '
          + 'Entra ' + novos.map(mm).join(', ') + ': cada etapa fica pendente só ' + (novos.length > 1 ? 'nesses meses' : 'nele') + '. '
          + 'O razão e o balancete precisam vir até ' + mm(ate) + '.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Estender', valor: true, variante: 'btn-primary' }] });
      if (!ok) return;
      if (!dev) {
        for (const c of meses) {
          if (!exDe[c] || exDe[c].periodo === novo) continue;
          const p = t.definirPeriodo(exDe[c], novo, op.nome, new Date());
          repo.gravar(p.execucao, p.evento, exDe[c]);
        }
        setLoteAtivo(novo);
      }
      copiarTiques(empresa.nome, meses, t.competenciasDoPeriodo(novo));
      toast('Tarefa estendida até ' + mm(ate) + (dev ? ' (modo desenvolvedor: só nesta tela, nada muda no banco)' : '') + '.');
      navegar(comDep(caminhoDoExecutor(empresas.rotaDaEmpresa(empresa), novo)));
    },
    /** todos os meses do período estão concluídos (só aí dá para encerrar) */
    periodoConcluido: concluido,
    /** a etapa na tela já foi concluída em todos os meses (a Importação: as empresas que já saíram dela seguem com os razões) */
    vistaConcluida: !!vista && concluidaNoPeriodo(vista.id),
    /** Encerra os vários meses (só com todos concluídos): tira a promessa de cada mês e volta ao último mês. */
    encerrarPeriodo: () => {
      if (!varios || !empresa) return;
      // proibido cancelar depois de passar da Importação (Vitor, 02/10/2026); com tudo concluído, o lote só se encerra
      if (!concluido && etapa && etapa.id !== 'extratos') { toast('O Em lote só pode ser cancelado na Importação.'); return; }
      if (!concluido && !CANCELAR_LOTE_A_QUALQUER_HORA) { toast('Para cancelar a função, os ' + meses.length + ' meses precisam estar 100% concluídos.'); return; }
      for (const c of meses) {
        if (!exDe[c]?.periodo) continue;
        const p = t.definirPeriodo(exDe[c], null, op.nome, new Date());
        repo.gravar(p.execucao, p.evento, exDe[c]);
      }
      setLoteAtivo(null);
      toast('Em lote cancelado: ' + t.rotuloDoPeriodo(meses) + '.');
      navegar(comDep(caminhoDoExecutor(empresas.rotaDaEmpresa(empresa), ultimo)));
    },
    /** A ferramenta trocou a competência ou o período (o seletor dela): a mesma empresa, no outro período. */
    trocarCompetencia: (c: string) => {
      if (!empresa || c === periodo || !t.competenciasDoPeriodo(c).length) return;
      // o período só se escolhe na primeira etapa (a Importação); nas outras, as ferramentas seguem o período à risca
      // (Vitor, 05/10/2026: "essa seleção de mês é só na primeira etapa")
      if (etapa && etapa.id !== rotina.etapas[0].id) { toast('O período só se escolhe na Importação.'); return; }
      // alterou o período do Em lote (a engrenagem): os meses que saíram dele deixam de estar prometidos
      if (varios) {
        const novos = new Set(t.competenciasDoPeriodo(c));
        for (const m of meses) {
          // um mês só: ele também sai do Em lote (senão o executor voltaria para o período antigo)
          if (!exDe[m]?.periodo) continue;
          // o que fica no Em lote novo já leva o período novo (senão o "período estendido" levaria de volta ao antigo)
          const fica = novos.has(m) && novos.size > 1;
          if (fica && exDe[m].periodo === c) continue;
          const p = t.definirPeriodo(exDe[m], fica ? c : null, op.nome, new Date());
          repo.gravar(p.execucao, p.evento, exDe[m]);
        }
      }
      // o Em lote da empresa segue o período novo (um mês só: sai do Em lote)
      setLoteAtivo(t.competenciasDoPeriodo(c).length > 1 ? c : null);
      navegar(comDep(caminhoDoExecutor(empresas.rotaDaEmpresa(empresa), c)));
    },
    /**
     * O razão do caixa importado: o Creditor entra nos meses do período com liquidação de cobrança no caixa
     * (CRÉD.LIQ.COBRANÇA) e sai dos outros, se ainda não foi feito (Vitor, 05/10/2026). Devolve os meses em que entrou.
     */
    ajustarPeloBalancete,
    ajustarCreditor: (comLiquidacao: readonly string[]): string[] => {
      if (carregando) return [];
      const entrou: string[] = [];
      // no Em lote, o Creditor fica nos meses depois do primeiro com liquidação (ele segue o lote)
      const primeiroDoCreditor = [...meses].find(c => comLiquidacao.includes(c) || t.etapaNoMes(exDe[c] || null, 'creditor')) || '9999-99';
      for (const c of meses) {
        const exc = exDe[c];
        if (!exc) continue;
        const tem = comLiquidacao.includes(c);
        const esta = !!exc.adicionadas?.includes('creditor');
        if (tem && !esta) {
          const a = t.adicionarEtapa(exc, 'creditor', 'CRÉD.LIQ.COBRANÇA no razão do caixa', op.nome, new Date());
          repo.gravar(a.execucao, a.evento, exc);
          entrou.push(c);
        } else if (!tem && esta && !t.estadoDa(exc, 'creditor') && credLiquidacao !== true && !(varios && c > primeiroDoCreditor)) {
          const r = t.retirarEtapa(exc, 'creditor', 'o razão do caixa não tem CRÉD.LIQ.COBRANÇA', op.nome, new Date());
          repo.gravar(r.execucao, r.evento, exc);
        }
      }
      return entrou;
    },
    // com o ?dep= (a rotina de outro setor), como as outras saídas do executor (31/10/2026: abria a página na rotina da pessoa)
    abrirEmpresa: () => { if (empresa) navegar(comDep(caminhoDaEmpresa(empresas.rotaDaEmpresa(empresa), ultimo))); },
  };
}
