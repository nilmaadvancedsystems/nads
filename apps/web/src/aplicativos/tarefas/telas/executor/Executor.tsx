// O executor: dentro do cabeçalho padrão (☰, "Tarefas / 292 · EMPRESA / Agosto/2026"), com as etapas em
// checklist na barra lateral, com o nome de cada grupo em cima (Preparação, Ativo, Passivo, Resultado, Fechamento;
// caixinha marcada = feita; clicar numa anterior volta para ela e tira o check). A página é só a ferramenta da
// etapa, com a altura toda. No canto direito do cabeçalho, como os botões do GitHub (Vitor, 01/10/2026: os botões do pé
// atrapalhavam a ferramenta): os grupos da rotina num menu só (como o "+ ▾"), as saídas da etapa (⚠ ▾), ✕ Interromper,
// ? (o que falta) e o perfil. Sem a seta do Próximo (Vitor, 28/10/2026: "remova essa seta e dê um check"): tudo ok, a etapa
// ganha o check na lateral e a próxima aparece liberada; o clique nela marca esta feita e segue.
import { AberturaN, Alerta, Casca, destacarNaTela, Icone, MenuSuspenso, useCarregando, type NomeIcone } from '@nads/ui';
import { AutoConferenciaDoBalancete } from './AutoConferencia';
import { demo } from '@nads/core';
import { useEffect, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { useAvisoDeBloqueio } from '../../../../comum/modoDesenvolvedor';
import { useGuardado } from '../../../../comum/guardado';
import { implantarNotasFiscaisDeTeste } from '../../etapas/conferencia/importadosNaEtapa';
import { BASE } from '../../casca/navegacao';
import { useCascaTarefas } from '../../casca/useCascaTarefas';
import { abrirFeedbacks, fecharFeedbacks, useFeedbacksAbertos } from '../../casca/mesa/estadoDoPopup';
import { peDaGaveta } from '../../casca/PeDaGaveta';
import { JanelaDosFeedbacks } from '../feedback/FeedbacksDoNads';
import { useDepartamentoDaTela } from '../../casca/departamento';
import { useGuiaUnica } from '../../casca/guiaUnica';
import { useSinalDeOnde } from './ondeEstou';
import { useOperador } from '../../casca/operador';
import { useChecklistDaFolha } from './useChecklistDaFolha';
import { FaixaDelegado } from './etapas/delegacao/FaixaDelegado';
import { JanelaDelegar } from './etapas/delegacao/JanelaDelegar';
import { JanelaEmConjunto } from './etapas/delegacao/JanelaEmConjunto';
import { useDelegarEmConjunto } from './etapas/delegacao/useDelegarEmConjunto';
import { useDelegacao } from './etapas/delegacao/useDelegacaoDaEtapa';
import { useExecutor } from './useExecutor';
import { ListaDoQueFalta, type ItemQueFalta } from './partes/OQueFalta';
import { MenuDaRotina, type GrupoDoMenu } from './partes/MenuDaRotina';
import { InssDaEtapa } from './partes/InssDaEtapa';
import { InssPorFuncionarioDoDp } from './partes/InssPorFuncionarioDoDp';
import { PagamentosDoProLabore } from './partes/PagamentosDoProLabore';
import { RazaoDaEtapa } from './partes/RazaoDaEtapa';
import { ChecklistDisfarcado } from './partes/ChecklistDisfarcado';
import { animarPronto } from './partes/animarPainel';
import { useInssDaEtapa } from './useInssDaEtapa';
import { useRazaoDaEtapa } from './useRazaoDaEtapa';
import type { ItemDeTeste } from '../../../../comum/BotaoDeTeste';
import { EtapaProvider, type AbasDaEtapa, type RequisitosDaEtapa } from './etapas/contexto';
import { PonteDaEtapaProvider, useDestaqueDaEtapa } from './etapas/ponte';
import { preCarregarEtapas, TelaDaEtapa } from './etapas/TelaDaEtapa';
import { PeriodoDaTarefa } from './partes/PeriodoDaTarefa';
import { SeletorDoPeriodo } from './partes/SeletorDoPeriodo';
import { publicarOndeEsta } from '../suporte/contextoDoSuporte';
import { useNomeDaAba } from '../../casca/abasAbertas';
import { JanelaDaCobranca } from '../../casca/JanelaDaCobranca';
import { JanelaDoEmailPrincipal } from '../../casca/JanelaDoEmailPrincipal';
import { abrirSuporte } from '../suporte/estadoDoSuporte';

// as etapas cuja ferramenta (o Extrator) já tem a linha do período: a Importação, com o seletor que troca, e o Cheque especial
const COM_A_LINHA_DO_PERIODO = new Set(['cheque-especial']);

/** O ícone de cada grupo da rotina, no canto do cabeçalho. */

const ICONE_DO_GRUPO: Record<string, NomeIcone> = {
  'Preparação': 'fileUp', Ativo: 'landmark', Passivo: 'relatorio', Resultado: 'barChart', Fechamento: 'checkCircle',
};

export function Executor() {
  // a competência da rota pode ser um período ('2026-06..2026-08'): a Etapa com vários meses
  const { empresa: rota = '', competencia: periodo = '' } = useParams();
  const vm = useExecutor(rota, periodo);
  // a tarefa em conjunto (Vitor, 12/11/2026): quem delega marca as etapas e escolhe quem faz cada uma
  const conjunto = useDelegarEmConjunto({ codigo: vm.empresa?.codigo ?? null, nome: vm.empresa?.nome || '', meses: vm.meses, etapas: vm.etapas, emConjunto: vm.emConjunto });
  const casca = useCascaTarefas('minhas-empresas', 'empresas');
  // os Feedbacks do pé da gaveta, também dentro da Tarefa (Vitor, 11/11/2026)
  const feedbacks = useFeedbacksAbertos();
  // o modo desenvolvedor: o aviso quando uma gravação é barrada
  useAvisoDeBloqueio();
  // as telas das outras etapas, baixadas em segundo plano (só quando a etapa aberta tem tela própria)
  const temTela = !!vm.tela;
  useEffect(() => (temTela ? preCarregarEtapas() : undefined), [temTela]);
  // uma guia só por pessoa, departamento e empresa: a nova pergunta e a anterior volta para a tela inicial (Vitor, 05/10/2026)
  const operador = useOperador().operador;
  const { dep } = useDepartamentoDaTela();
  useGuiaUnica(vm.empresa && operador ? operador.nome + '|' + dep + '|' + rota : null);
  // onde a pessoa está, para Usuários: só no Contábil, por enquanto (Vitor, 09/11/2026)
  useSinalDeOnde(dep === 'contabil' && vm.empresa && vm.etapa ? { codigo: vm.empresa.codigo, empresa: vm.empresa.nome, etapa: vm.etapa.nome, competencia: vm.rotuloCompetencia } : null);
  // o razão da etapa (o Caixa): importado do computador, vale para a empresa, a etapa e o período abertos; a liquidação
  // de cobrança no caixa põe o Creditor nos meses dela
  const razao = useRazaoDaEtapa(rota + '|' + (vm.etapa?.id || '') + '|' + periodo, vm.meses.length ? vm.meses : [vm.competencia], vm.ajustarCreditor,
    vm.empresa ? { nome: vm.empresa.nome, codigo: vm.empresa.codigo, caixa: vm.etapa?.razao?.conta === 'caixa' } : null);
  // a conferência do INSS (a etapa da folha): o razão do INSS a recolher × o PDF das guias pagas
  const inss = useInssDaEtapa(rota + '|' + (vm.etapa?.id || '') + '|' + periodo, vm.meses.length ? vm.meses : [vm.competencia], [], vm.empresa?.nome || '', vm.empresa?.codigo ?? null);
  // a tela da etapa (as ferramentas viraram telas da Tarefa, sem iframe): diz o que falta e oferece os dados de teste pelo
  // contexto (etapas/contexto.tsx); a ponte (etapas/ponte.tsx) leva os bancos sem movimento, o período e o Resolver
  const chaveDaTela = vm.tela ? rota + '|' + vm.tela.id + '|' + vm.tela.etapa.meses.join(',') : '';
  const [requisitosDaTela, setRequisitosDaTela] = useState<({ chave: string } & RequisitosDaEtapa) | null>(null);
  const requisitos = requisitosDaTela && requisitosDaTela.chave === chaveDaTela ? requisitosDaTela : null;
  const [testeDaTela, setTesteDaTela] = useState<ItemDeTeste[]>([]);
  // as telas da etapa (a tela própria) nas abas embaixo do cabeçalho, no lugar do Segmentado (Vitor, 07/10/2026)
  const [abasDaTela, setAbasDaTela] = useState<AbasDaEtapa | null>(null);
  // o lugar dos avisos da tela da etapa, na faixa acima do cabeçalho
  const [alvoDosAvisos, setAlvoDosAvisos] = useState<HTMLDivElement | null>(null);
  const destaque = useDestaqueDaEtapa();
  // o ⚡: as opções da tela aberta, ou as do que a própria etapa importa (o razão do Caixa, o INSS)
  const opcoesDeTeste = vm.tela
    ? testeDaTela.map(o => ({ rotulo: o.rotulo, icone: 'zap' as NomeIcone, onClick: o.onClick }))
    : vm.etapa?.conferenciaDoInss
      ? [{ rotulo: 'Razão e guias do INSS de teste', icone: 'zap' as NomeIcone, onClick: inss.implantarTeste }]
      : vm.etapa?.razao
        ? [
          { rotulo: 'Razão do caixa de teste', icone: 'zap' as NomeIcone, onClick: () => razao.implantarTeste(false) },
          { rotulo: 'Razão do caixa de teste (com CRÉD.LIQ.COBRANÇA)', icone: 'zap' as NomeIcone, onClick: () => razao.implantarTeste(true) },
        ]
        : vm.etapa?.checklist && vm.empresa && vm.departamento !== 'contabil'
          // o checklist do Fiscal: as notas de teste do mês na Conferência (as tabelinhas e os gráficos das tarefas usam)
          ? demo.OPCOES_FISCAIS_DE_TESTE.map(o => ({ rotulo: o.rotulo, icone: 'zap' as NomeIcone,
            onClick: () => { implantarNotasFiscaisDeTeste(vm.empresa!.nome, vm.meses.length ? vm.meses : [vm.competencia], o.id); } }))
          : [];
  // os requisitos valem só para a ferramenta que mandou (trocou de etapa: some)
  // a etapa da folha: o checklist montado pelo balancete (o avançar só com tudo marcado)
  // o checklist da etapa: o da folha (pelo balancete) ou as tarefas fixas da etapa (o Fiscal)
  const fixo = vm.etapa?.checklist ? { etapa: vm.etapa.id, itens: vm.etapa.checklist.map(i => ({ id: i.id, nome: i.texto, contas: i.sub || [], link: i.link, aviso: i.aviso })) } : null;
  const temChecklist = !!(vm.etapa?.checklistDaFolha || vm.etapa?.checklist);
  // o "Tudo pronto" do fim: anima ao aparecer (Vitor, 06/10/2026: "animação disso aqui")
  const fim = useRef<HTMLDivElement>(null);
  const terminou = !vm.carregando && !vm.etapa;
  useEffect(() => { if (terminou) animarPronto(fim.current); }, [terminou]);
  const folha = useChecklistDaFolha(temChecklist, vm.empresa?.nome || '', vm.meses.length ? vm.meses : [vm.competencia], fixo);
  // delegar itens da Contabilização da Folha (Vitor, 11/11/2026: "coloca um botão de delegar aqui, e adicionar o que eu quero
  // delegar da página com as observações"): como em Clientes e Fornecedores, cada item é uma "conta" da delegação
  const naFolha = !!vm.etapa?.checklistDaFolha;
  const itensDaFolha = naFolha && folha.itens ? folha.itens.map(i => ({ codigo: i.id, nome: i.nome })) : [];
  const delegacao = useDelegacao('dp', itensDaFolha, { codigo: vm.empresa?.codigo ?? null, nome: vm.empresa?.nome || '', meses: vm.meses.length ? vm.meses : [vm.competencia] });
  const itensDoChecklist = folha.itens && naFolha ? folha.itens.filter(i => delegacao.visivel(i.id)) : folha.itens;
  // o item que a pessoa fez na delegação fica marcado na Folha de quem delegou (Vitor, 18/11/2026: "se ela deu concluida, tem que ficar
  // concluida pra mim aqui na minha empresa! tem que ta com o check"): marca em ordem, um por vez, só se ainda não está (publicado
  // para todos)
  const feitoNaDelegacao = folha.itens && naFolha && !delegacao.recebida ? folha.itens.find(i => !i.marcado && i.liberado && delegacao.ofuscada(i.id)) || null : null;
  const marcouDaDelegacao = useRef(new Set<string>());
  useEffect(() => {
    if (!feitoNaDelegacao || marcouDaDelegacao.current.has(feitoNaDelegacao.id)) return;
    marcouDaDelegacao.current.add(feitoNaDelegacao.id);
    folha.alternar(feitoNaDelegacao.id);
  }, [feitoNaDelegacao?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // o item delegado fica travado para quem delegou (Vitor, 18/11/2026: "da check la e bloqueia pra mim, so clara pode desmarcar,
  // porque foi ela que fez"): o check segue o da pessoa; ela desmarcou na delegação, desmarca aqui também. Para todos.
  const travadoNaDelegacao = (id: string) => (naFolha && !delegacao.recebida ? delegacao.com(id) : '');
  const desfeitoNaDelegacao = folha.itens && naFolha && !delegacao.recebida
    ? folha.itens.find(i => i.marcado && i.liberado && !!delegacao.com(i.id) && !delegacao.ofuscada(i.id)) || null : null;
  useEffect(() => {
    if (!desfeitoNaDelegacao) return;
    marcouDaDelegacao.current.delete(desfeitoNaDelegacao.id);
    folha.alternar(desfeitoNaDelegacao.id);
  }, [desfeitoNaDelegacao?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const faltamFerramenta = vm.tela && requisitos && !requisitos.pronto ? requisitos.faltam : null;
  // o Caixa: sem o razão importado não dá para saber se o Creditor entra (Vitor, 05/10/2026)
  const faltaRazao = vm.etapa?.razao && !razao.carregado ? ['Importar o razão do ' + vm.etapa.razao.conta] : null;
  const faltam = temChecklist ? (folha.faltam && folha.faltam.length ? folha.faltam : null) : faltaRazao || faltamFerramenta;
  // o "?": cada item com o lugar dele (o Resolver leva até lá): na folha, o item da lista; na ferramenta, o que ela mandou
  const itensQueFaltam: ItemQueFalta[] = (faltam || []).map((texto, i) => ({
    texto, alvo: temChecklist ? 'folha:' + texto : requisitos?.alvos?.[i] ?? null,
  }));
  const resolver = (alvo: string) => {
    if (alvo.startsWith('folha:')) void destacarNaTela('[data-folha="' + CSS.escape(alvo.slice(6)) + '"]');
    else destaque.destacar(alvo);
  };
  // a etapa da folha esperando o balancete: a mesma barra do topo
  const folhaCarregando = temChecklist && folha.itens === null;
  useCarregando(vm.carregando || vm.conferindo || folhaCarregando);
  // onde a pessoa está, para o balão do suporte (Vitor, 20/10/2026): a empresa, os meses, a etapa, a aba aberta e os bancos
  const abaAberta = (vm.tela && abasDaTela ? abasDaTela.paginas : []).find(p => p.ativa)?.rotulo || '';
  useEffect(() => {
    publicarOndeEsta(vm.empresa ? { empresa: vm.empresa.nome, codigo: vm.empresa.codigo ?? null, meses: vm.meses.length ? vm.meses : [vm.competencia], etapa: vm.etapa?.nome || '', aba: abaAberta, bancos: vm.bancosDaEmpresa } : null);
  });
  useEffect(() => () => publicarOndeEsta(null), []);
  // o nome da aba do navegador (Vitor, 26/10/2026: "o número da empresa e a etapa"): "289 · Caixa — NADS"; saiu, volta
  const tituloDaAba = vm.empresa ? String(vm.empresa.codigo ?? vm.empresa.nome) + (vm.etapa?.nome ? ' · ' + vm.etapa.nome : '') + ' — NADS' : '';
  useEffect(() => {
    if (!tituloDaAba) return;
    const antes = document.title;
    document.title = tituloDaAba;
    return () => { document.title = antes; };
  }, [tituloDaAba]);
  // e o da aba dentro do nads (08/12/2026)
  useNomeDaAba(tituloDaAba.replace(' — NADS', ''), tituloDaAba && vm.empresa ? tituloDaAba.replace(' — NADS', '') + ' · ' + vm.nomeNaTela + ' · ' + vm.rotuloCompetencia : '');
  // os botões da etapa só com a tela pronta; o avançar, se a tela tem requisitos, só depois que ela disser o que falta
  const telaPronta = !vm.carregando;
  // o Cheque especial já aberto sem nenhum dia negativo (a ferramenta conferiu todos os bancos): dispensa e segue
  const dispensou = useRef('');
  const chequeDesnecessario = vm.etapa?.id === 'cheque-especial' && requisitos?.precisaChequeEspecial === false;
  useEffect(() => {
    if (!chequeDesnecessario || dispensou.current === chaveDaTela) return;
    dispensou.current = chaveDaTela;
    vm.dispensarSemCheque();
  }, [chequeDesnecessario, chaveDaTela, vm]);
  // o Pró-labore da empresa sem conta de pró-labore (01/12/2026, Vitor: "Sim, dispensa"): na etapa da vez, dispensa e segue, como o cheque
  const dispensouProlabore = useRef('');
  const prolaboreDesnecessario = vm.etapa?.id === 'pro-labore' && requisitos?.semProlabore === true && !vm.soOlhando && !vm.revendo && !vm.delegada;
  useEffect(() => {
    if (!prolaboreDesnecessario || dispensouProlabore.current === chaveDaTela) return;
    dispensouProlabore.current = chaveDaTela;
    vm.dispensarSemProlabore();
  }, [prolaboreDesnecessario, chaveDaTela, vm]);
  const requisitosConhecidos = temChecklist ? folha.faltam !== null : vm.tela ? !!requisitos : true;
  // a etapa da frente vista com tudo ok fica com o check (Vitor, 04/12/2026: "zerou fica check, não?"; "deleguei… tbm fica check"):
  // antes o check só valia com ela aberta, e ao abrir outra a caixinha voltava vazia. Guardado pela empresa e o período; aberta
  // de novo com algo faltando, sai
  // e a concluída em algum mês, aberta para rever (04/12/2026, na 237: "Adiantamento a fornecedores já foi concluída" e a caixinha vazia,
  // porque a feita conta só com todos os meses do período)
  // (o diretor na empresa de outra pessoa: a da vez também, para o Concluir saber que está tudo verde; 08/12/2026)
  const vistaComTela = !!vm.etapa && telaPronta && (vm.soOlhando || vm.revendo || vm.diretorDeFora) && requisitosConhecidos && !vm.conferindo;
  const semCheckAoVer = !!requisitos?.semCheckAoVer;
  const idDaVista = vm.etapa?.id || '';
  const [vistasOk, setVistasOk] = useGuardado<string[]>(vm.empresa ? 'etapas-vistas-ok|' + String(vm.empresa.codigo ?? vm.empresa.nome) + '|' + (vm.meses.length ? vm.meses : [vm.competencia]).join(',') : null, []);
  // só grava quando muda (gravar de novo o mesmo desenharia a tela outra vez)
  const vistaOkAgora = vistaComTela && !faltam && !semCheckAoVer;
  const precisaMudar = !!idDaVista && vistaComTela && vistaOkAgora !== vistasOk.includes(idDaVista);
  useEffect(() => {
    if (!precisaMudar) return;
    setVistasOk(l => (vistaOkAgora ? (l.includes(idDaVista) ? l : [...l, idDaVista]) : l.filter(x => x !== idDaVista)));
  }, [precisaMudar, vistaOkAgora, idDaVista, setVistasOk]);
  // sair da etapa por qualquer lugar do app só sai: o "Por que interromper?" saiu (Vitor, 12/11/2026: "Remove isso aqui, não quero mais")
  if (vm.esperandoEmpresa) return null;
  if (!vm.empresa || vm.semEtapaLiberada) return <Navigate to={BASE} replace />;
  // o mês faz parte de um período prometido (vários meses): abre o período
  if (vm.irParaPeriodo) return <Navigate to={vm.irParaPeriodo} replace />;

  // o checklist da esquerda: só as etapas do grupo da vez (os outros grupos ficam nos botões do canto); tudo pronto, todas
  // sem dia negativo (a Importação disse), o Cheque especial nem aparece; ao seguir, ele fica dispensado (Vitor, 02/10/2026)
  const semCheque = vm.etapa?.id === 'extratos' && requisitos?.precisaChequeEspecial === false;
  // tudo ok na etapa da vez (Vitor, 28/10/2026): o check automático e a próxima etapa revelada, para a pessoa clicar
  const botoesDaEtapa = vm.etapa && telaPronta && !vm.revendo && !vm.delegada && !vm.soOlhando;
  const liberada = !!botoesDaEtapa && !faltam && requisitosConhecidos && !vm.conferindo;
  // a etapa da frente aberta só para ver, com tudo ok (01/12/2026, Vitor, no Honorários: "se honorário tá zerando, tá certo uai, pode
  // dar check"): o mesmo check automático da da vez; quando ela chegar, segue como sempre
  const vistaOk = !!vm.etapa && telaPronta && (vm.soOlhando || vm.revendo) && !faltam && !semCheckAoVer && requisitosConhecidos && !vm.conferindo;
  // a etapa delegada: só ela na lateral, o resto da empresa fica bloqueado
  // a tarefa em conjunto: quem recebeu vê só as etapas dele (Vitor, 12/11/2026)
  const visiveis = vm.delegada ? vm.etapas.filter(e => e.atual)
    : vm.etapas.filter(e => !e.oculta && !(semCheque && e.id === 'cheque-especial') && (!vm.soAsMinhas || vm.ehMinha(e.id)));
  const daVez = vm.etapas.find(x => x.daVez);
  // o diretor na empresa de outra pessoa, com tudo o que falta verde (08/12/2026): a faixa com o Concluir a empresa
  const queFaltam = vm.etapas.filter(e => !e.oculta && e.situacao !== 'feita');
  const tudoVerde = vm.diretorDeFora && !vm.delegada && !vm.soAsMinhas && !vm.conferindo && queFaltam.length > 0
    && queFaltam.every(e => (e.atual ? vistaOkAgora : vistasOk.includes(e.id)));
  const nDaVez = daVez?.n ?? 0;
  // a que falta no grupo vem antes do grupo seguinte (com as etapas do grupo livres, ela pode estar antes da da vez)
  const proxima = liberada ? visiveis.find(e => !e.daVez && e.situacao !== 'feita' && e.secao === daVez?.secao) || visiveis.find(e => e.n > nDaVez && e.situacao !== 'feita') || null : null;
  /** o clique na próxima etapa liberada: marca a da vez feita (ela vira a da vez); em outra pendente do grupo, marca e abre ela; nas outras, o de sempre */
  const abrirEtapa = (id: string) => {
    if (vm.delegada) return;
    if (proxima && id === proxima.id) { void vm.proximo(semCheque); return; }
    if (liberada && vm.livre(id)) void vm.proximo(semCheque);
    vm.abrirEtapa(id);
  };
  // a lista do grupo da vez e, se a próxima é de outro grupo, ela embaixo (com o nome do grupo dela)
  // (na tarefa em conjunto, as da pessoa de todos os grupos; para os outros, com quem está a etapa delegada)
  // com uma etapa só (o LCDPR da 62; 12/11/2026: "remove essa sidebar"), a barra lateral não serve para nada: a tela ganha a largura
  const semLateral = visiveis.length <= 1;
  const checklist = visiveis.filter(e => vm.soAsMinhas || !vm.etapa || e.secao === vm.etapa.secao || e.id === proxima?.id).map(e => ({
    // em lote é tudo de uma vez (Vitor, 02/10/2026: "não fica 8/9, são os 9"): só o nome da etapa, sem a contagem de meses
    id: e.id, rotulo: e.nome + (!vm.soAsMinhas && vm.comQuem(e.id) ? ' · ' + vm.comQuem(e.id).split(' ')[0] : ''), icone: 'check' as const, grupo: e.grupo, titulo: e.secao, ativa: e.atual,
    // a etapa delegada, ainda não feita: o aviãozinho de papel no lugar da caixinha (Vitor, 19/11/2026: "troca o icone do check para o
    // icone do aviaozinho de papel, para mostrar que aquela etapa esta delegada"); feita, o check de sempre. Na final desde 19/11/2026.
    caixa: e.situacao === 'feita' && e.laranja ? 'laranja' as const : e.situacao === 'feita' ? 'marcada' as const
      : !vm.soAsMinhas && !vm.delegada && vm.comQuem(e.id) ? 'delegada' as const
      // a que a pessoa desmarcou (o Editar › Desmarcar) fica vazia até ser concluída de novo (Vitor, 29/12/2026: "eu clico em editar e
      // desmarcar e ele fica bugado, nao deixa"): com tudo ok, o check automático (e o "vista ok" guardado) pintava a caixinha de novo
      // na hora, e parecia que não tinha desmarcado. A próxima continua revelada: o clique nela conclui esta, como sempre
      : !e.desfeita && ((e.daVez && liberada) || (e.atual && vistaOk) || ((!e.daVez || vm.diretorDeFora) && !e.atual && vistasOk.includes(e.id))) ? 'marcada' as const : e.situacao === 'interrompida' ? 'parada' as const : 'vazia' as const,
    // as da frente que ainda não foram feitas: mais apagadas; a próxima, liberada, revelada
    apagada: !vm.diretorDeFora && !vm.delegada && !vm.soAsMinhas && !!vm.etapa && e.n > nDaVez && e.situacao !== 'feita' && e.id !== proxima?.id && !vm.livre(e.id),
  }));

  // os grupos da rotina num menu só (como o "+ ▾" do GitHub): o ícone do grupo da vez e, aberto, todos (os da frente travados)
  const grupoDaVez = vm.grupos.find(g => g.visto) || vm.grupos.find(g => g.atual);
  const itensDosGrupos: (GrupoDoMenu | 'separador')[] = [];
  vm.grupos.forEach((g, i) => {
    // separa a Preparação e o Fechamento do meio (Ativo, Passivo, Resultado)
    if (i > 0 && (i === 1 || i === vm.grupos.length - 1)) itensDosGrupos.push('separador');
    // feito: check verde; o da vez: o check de sempre; os da frente: apagados (Vitor, 05/10/2026)
    // o grupo da próxima etapa liberada: destravado, o clique segue para ela
    const daProxima = !!proxima && g.travado && proxima.secao === g.nome;
    itensDosGrupos.push({ rotulo: g.nome, icone: ICONE_DO_GRUPO[g.nome] || 'list', marcado: g.atual, feito: g.feito, aberto: g.visto, desabilitado: g.travado && !daProxima,
      onClick: () => (daProxima ? void vm.proximo(semCheque) : vm.abrirGrupo(g.nome)) });
  });
  // o Em lote voltou para a tela da Importação (Vitor, 05/10/2026): o menu é só o dos grupos
  const emLote = null;

  // o Estender até (14/12/2026): quem trabalha a empresa inteira e o diretor (não quem recebeu só uma etapa)
  const estender = vm.varios && !vm.delegada && !vm.soAsMinhas && !vm.carregando && vm.mesesParaEstender.length
    ? { opcoes: vm.mesesParaEstender, ate: vm.estenderAte } : null;
  const topo = (
    <>
      <nav className="gh-topo-acoes" aria-label="Etapa">
        {/* o período no cabeçalho, no canto direito, em todas as etapas do Contábil (Vitor, 07/10/2026); só a Importação troca */}
        {/* na Importação, o seletor que troca (o Em lote no cabeçalho, Vitor, 04/11/2026); nas outras, o período só mostra */}
        {vm.departamento === 'contabil' && vm.empresa && vm.etapa && !COM_A_LINHA_DO_PERIODO.has(vm.etapa.id) && (vm.etapa.id === 'extratos'
          ? <SeletorDoPeriodo meses={vm.meses} competencia={vm.competencia} concluido={vm.periodoConcluido} trocar={vm.trocarCompetencia} encerrar={vm.encerrarPeriodo} estender={estender} />
          : <PeriodoDaTarefa nome={vm.empresa.nome} codigo={vm.empresa.codigo} meses={vm.meses.length ? vm.meses : [vm.competencia]} estender={estender} />
        )}
        {/* um grupo só (a rotina do LCDPR, 16/10/2026): sem o menu dos grupos */}
        {/* a tarefa em conjunto: quem não recebeu nada na empresa delega as etapas (Vitor, 12/11/2026) */}
        {vm.departamento === 'contabil' && !vm.delegada && !vm.soAsMinhas && !vm.dev && !vm.carregando && (
          <button type="button" className="gh-topo-btn" onClick={conjunto.abrir} title="Tarefa em conjunto: delegar etapas" aria-label="Tarefa em conjunto">
            <Icone nome="aviao" />
          </button>
        )}
        {vm.grupos.length > 1 && !vm.delegada && !vm.soAsMinhas && (
          <MenuSuspenso rotulo="" icone={grupoDaVez ? ICONE_DO_GRUPO[grupoDaVez.nome] || 'list' : 'checkCircle'} className="gh-topo-btn gh-topo-menu"
            dica={grupoDaVez ? grupoDaVez.nome + ' · ' + grupoDaVez.feitas + '/' + grupoDaVez.total : 'Grupos da rotina'} direita largura={300} conteudo={fechar => <MenuDaRotina grupos={itensDosGrupos} emLote={emLote} fechar={fechar} />} />
        )}
        {botoesDaEtapa && faltam && (
          // o sino com o número de pendências: abre a lista suspensa (como o Code ▾ do GitHub), cada uma com o Resolver
          <MenuSuspenso rotulo={<span className="falta-qtd">{itensQueFaltam.length}</span>} icone="sino" className="gh-topo-btn gh-topo-menu falta-btn"
            dica={'Para seguir, falta: ' + itensQueFaltam.length} titulo="Para seguir, falta" direita largura={380}
            conteudo={fechar => <ListaDoQueFalta itens={itensQueFaltam} onResolver={resolver} fechar={fechar} />} />
        )}
        {/* o check laranja (Vitor, 11/11/2026): com pendência, ou a tela sem dizer o que falta, a pessoa marca e segue */}
        {botoesDaEtapa && (faltam || !requisitosConhecidos) && (
          <button type="button" className="gh-topo-btn gh-topo-proximo seguir-assim" disabled={vm.conferindo}
            onClick={() => { void vm.seguirMesmoAssim(faltam || [], semCheque); }}
            title={vm.conferindo ? 'Conferindo…' : 'Marcar a etapa e seguir mesmo assim'} aria-label="Seguir mesmo assim">
            {vm.conferindo ? <span className="btn-spinner" /> : <Icone nome="check" />}
          </button>
        )}
        {/* a última etapa da rotina, tudo ok: sem próxima para clicar, o check conclui */}
        {botoesDaEtapa && !faltam && requisitosConhecidos && !proxima && (
          <button type="button" className="gh-topo-btn gh-topo-proximo" disabled={vm.conferindo} onClick={() => { void vm.proximo(semCheque); }}
            title={vm.conferindo ? 'Conferindo…' : 'Concluir a rotina'} aria-label="Concluir">
            {vm.conferindo ? <span className="btn-spinner" /> : <Icone nome="check" />}
          </button>
        )}
        {/* modo desenvolvedor (Vitor, 06/10/2026): o ⚡ dos dados de teste e o Avançar azul (vai para a próxima etapa sem marcar nada) */}
        {vm.dev && (
          // as opções vêm da ferramenta aberta (Vitor, 06/10/2026: "o raiozinho em tudo que é para importar")
          <MenuSuspenso rotulo="" icone="zap" className="gh-topo-btn gh-topo-menu" direita dica="Dados de teste"
            itens={[
              ...(opcoesDeTeste.length ? opcoesDeTeste : [{ rotulo: 'Nada para importar nesta tela', icone: 'zap' as NomeIcone, desabilitado: true, onClick: () => {} }]),
              'separador' as const,
              // recomeçar a rotina do zero (Vitor, 06/10/2026: "uma função de apagar início no raio")
              { rotulo: 'Excluir início (recomeçar a rotina)', icone: 'repeat' as NomeIcone, perigo: true, onClick: () => { void vm.apagarInicio(); } },
            ]} />
        )}
      </nav>
      <span className="gh-topo-sep" aria-hidden="true" />
      <MenuSuspenso rotulo={casca.perfil.foto ? <img className="gh-avatar-foto" src={casca.perfil.foto} alt="" /> : casca.perfil.iniciais} className="gh-avatar" dica={casca.perfil.nome} titulo={casca.perfil.nome} direita
        // o mesmo menu do avatar das outras telas (a Minha página) e, aqui, o Voltar às empresas; sair da etapa por
        // qualquer um deles só sai, como o X
        itens={[
          { rotulo: 'Voltar às empresas', icone: 'home', onClick: vm.sair },
          'separador',
          { rotulo: 'Minha conta', icone: 'usuario', onClick: () => casca.abrirPessoal('conta') },
          // o Suporte saiu do canto para o menu da foto (21/12/2026)
          { rotulo: 'Suporte', icone: 'mensagem', onClick: abrirSuporte },
          ...(casca.podeDev ? [{ rotulo: 'Modo desenvolvedor', icone: 'settings' as const, marcado: casca.dev, onClick: () => casca.setDev(!casca.dev) }] : []),
          'separador',
          { rotulo: casca.perfil.sair, icone: 'logOut', onClick: casca.trocarPessoa },
        ]} />
      {/* o X: o último, em vermelho (Vitor, 02/10/2026) */}
      {vm.podeConcluirDelegada && (
        <button type="button" className="gh-topo-btn gh-topo-proximo" onClick={() => { void vm.concluirDelegada(); }} title="Concluir a tarefa" aria-label="Concluir a tarefa">
          <Icone nome="check" />
        </button>
      )}
      {vm.delegada && <button type="button" className="gh-topo-btn gh-topo-fechar" onClick={vm.sair} title="Voltar às tarefas" aria-label="Voltar às tarefas"><Icone nome="x" /></button>}
      {botoesDaEtapa && (
        // o X só sai, sem o "Por que interromper?" (Vitor, 12/11/2026: "Remove isso aqui, não quero mais")
        <button type="button" className="gh-topo-btn gh-topo-fechar" onClick={vm.sair} title="Sair da etapa" aria-label="Sair">
          <Icone nome="x" />
        </button>
      )}
    </>
  );

  // os avisos acima do cabeçalho (Vitor, 07/10/2026: "essas notificações, deixe acima do cabeçalho"): o modo
  // desenvolvedor e, revendo uma etapa concluída, o aviso com o Editar (só ele mexe; Vitor, 05/10/2026), numa linha só
  const avisosDoExecutor = vm.carregando || !vm.etapa ? null : vm.dev && !vm.revendo ? (
    <div className="alerta-linha faixa-dev">
      <Alerta naLinha titulo="Modo desenvolvedor" texto="Os dados de verdade, mas o que você fizer fica só nesta tela: nada vai para o banco." />
    </div>
  ) : tudoVerde ? (
    <div className="alerta-linha">
      <Alerta naLinha tom="ok" titulo={'Tudo verde em ' + vm.rotuloCompetencia}>
        <div className="btn-row"><button type="button" className="btn btn-primary" onClick={() => vm.concluirVerdes(queFaltam.map(e => e.id))}>Concluir a empresa</button></div>
      </Alerta>
    </div>
  ) : vm.soOlhando ? (
    // o diretor numa etapa da frente da empresa de outra pessoa: só ver (o Próximo concluiria a da vez, não esta)
    <div className="alerta-linha">
      <Alerta naLinha titulo={vm.etapa.nome + ': ainda não é a etapa da vez'}>
        <div className="btn-row"><button type="button" className="btn" onClick={vm.voltarAEtapaDaVez}>Ir para a etapa da vez</button></div>
      </Alerta>
    </div>
  ) : vm.revendo ? (
    <div className="alerta-linha">
      {/* a empresa toda concluída: o Editar é reabrir a empresa nesta etapa (11/11/2026) */}
      <Alerta naLinha tom="ok" titulo={vm.etapa.nome + ' já foi concluída' + (vm.tudoPronto ? ' · a empresa está concluída' : '')}>
        <div className="btn-row">
          <button type="button" className="btn btn-primary" onClick={() => { void vm.editar(); }}>{vm.tudoPronto ? 'Reabrir nesta etapa' : 'Editar'}</button>
          <button type="button" className="btn" onClick={vm.voltarAEtapaDaVez}>{vm.tudoPronto ? 'Ver o resumo' : 'Ir para a etapa da vez'}</button>
        </div>
      </Alerta>
    </div>
  ) : vm.reabertura?.emAberto ? (
    // reaberta e ainda não concluída de novo: quem reabriu e quando, à vista de quem está trabalhando
    <div className="alerta-linha">
      <Alerta naLinha titulo={vm.reabertura.texto} />
    </div>
  ) : null;
  // e embaixo deles, os da tela da etapa (AvisoAcimaDoCabecalho)
  const avisos = vm.tela && !vm.carregando ? <>{avisosDoExecutor}<div ref={setAlvoDosAvisos} className="avisos-da-etapa" /></> : avisosDoExecutor;

  return (
    <Casca sistema="NADS" temaNaGaveta={false} larga rotuloLateral="Etapas" lateral={semLateral ? 'nenhuma' : undefined} topoDireita={topo} acimaDoCabecalho={avisos}
      empresa={{ codigo: (vm.empresa.codigo != null ? vm.empresa.codigo + ' · ' : '') + vm.nomeNaTela, nome: '' }}

      versao={casca.versao} secoes={checklist} paginas={vm.tela && abasDaTela ? abasDaTela.paginas : []} titulo=""
      onSecao={abrirEtapa} onPagina={vm.tela && abasDaTela ? abasDaTela.abrir : () => {}} onInicio={vm.sair} onAplicativos={casca.inicio}
      onEmpresa={vm.abrirEmpresa} aplicativos={casca.aplicacoes} onAplicativo={casca.onAplicacao}
      peDaGaveta={peDaGaveta(casca, abrirFeedbacks)}>
      {feedbacks && <JanelaDosFeedbacks fechar={fecharFeedbacks} />}
      {conjunto.aberta && <JanelaEmConjunto vm={conjunto} />}
      {/* a cobrança de quem delegou, por cima de tudo até responder (16/11/2026; só no modo desenvolvedor) */}
      <JanelaDaCobranca />
      {/* o e-mail principal de quem ainda entra pelo nome (16/11/2026; só no modo desenvolvedor) */}
      <JanelaDoEmailPrincipal />
      {/* o fim: o Voltar às empresas no canto superior esquerdo (Vitor, 13/11/2026: "Voltar sempre lado esquerdo superior, sempre! na aplicacao toda") */}
      {!vm.carregando && (vm.minhasFeitas || !vm.etapa) && (
        <button type="button" className="btn btn-ghost executor-fim-voltar" onClick={vm.sair}><Icone nome="chevronLeft" />Voltar às empresas</button>
      )}
      {vm.carregando ? null : vm.minhasFeitas ? (
        <div className="executor-fim" ref={fim}>
          <Icone nome="checkCircle" />
          <h2>Suas etapas em {vm.rotuloCompetencia} estão feitas</h2>
          <p className="hint">As outras etapas desta empresa estão com quem delegou. Para revisar, abra uma das suas ao lado.</p>
        </div>
      ) : !vm.etapa ? (
        <div className="executor-fim" ref={fim}>
          <span className="executor-fim-onda" aria-hidden="true" />
          <Icone nome="checkCircle" />
          <h2>Tudo pronto em {vm.rotuloCompetencia}</h2>
          {/* voltar numa empresa concluída (11/11/2026): rever as etapas e, se faltou algo, reabrir numa delas */}
          <p className="hint">Para revisar ou reabrir, abra uma etapa ao lado ou clique em Revisar; nada do que foi feito se perde.</p>
          {vm.reabertura && <p className="hint">{vm.reabertura.texto}, e concluída de novo.</p>}
          <div className="executor-fim-botoes">
            {vm.varios && <button type="button" className="btn btn-outline" onClick={vm.encerrarPeriodo}>Cancelar função</button>}
            <button type="button" className="btn btn-outline" onClick={vm.revisar}><Icone nome="repeat" />Revisar</button>
          </div>
        </div>
      ) : (
        <div className="executor-area">
          {/* a auto-conferência de saldos pelo balancete do Alterdata (só no modo desenvolvedor): ✅ ou ⚠️ acima da ferramenta */}
          {vm.autoConferencia && <AutoConferenciaDoBalancete c={vm.autoConferencia} />}
          {/* revendo uma etapa concluída, a tela fica livre: navegar entre as telas dela e editar, como voltando à etapa (Vitor,
              16/10/2026: "deixe o usuário, quando ver, ter a opção de navegar entre as telas e editar as coisas"); ela continua concluída */}
          <div className="executor-ferramenta">
            {vm.tela ? (
              <EtapaProvider etapa={vm.tela.etapa} onRequisitos={r => setRequisitosDaTela({ chave: chaveDaTela, ...r })} onTeste={setTesteDaTela} onAbas={setAbasDaTela} onBalancete={vm.ajustarPeloBalancete} alvoDosAvisos={alvoDosAvisos}>
                <PonteDaEtapaProvider valor={{ porMes: vm.semMovimentoPorMes, periodo: vm.varios ? { meses: vm.meses, concluido: vm.periodoConcluido } : null, etapaConcluida: vm.vistaConcluida,
                  marcarSemMovimento: vm.marcarSemMovimento, trocarCompetencia: vm.trocarCompetencia, encerrarPeriodo: vm.encerrarPeriodo, assinarDestaque: destaque.assinar }}>
                  <TelaDaEtapa id={vm.tela.id} />
                </PonteDaEtapaProvider>
              </EtapaProvider>
            ) : temChecklist && !folha.itens ? (
              // o balancete ainda carregando: o N sobre o vidro (nada de texto no lugar)
              <AberturaN vidro />
            ) : vm.etapa.checklist && folha.itens && vm.departamento !== 'contabil' ? (
              // o Fiscal: a checklist disfarçada (Vitor, 06/10/2026) — um cartão por tarefa, com o painel e o Importar
              <ChecklistDisfarcado titulo={vm.etapa.nome} itens={folha.itens} definicao={vm.etapa.checklist} alternar={folha.alternar}
                empresa={vm.empresa.nome} codigo={vm.empresa.codigo != null ? String(vm.empresa.codigo) : ''} competencia={vm.competencia} meses={vm.meses}
                valores={vm.valores} informar={vm.informarValor} relatorio={vm.relatorio} />
            ) : temChecklist && folha.itens && itensDoChecklist ? (
              // o checklist da etapa: a Contabilização da Folha (pelo balancete) ou as tarefas fixas do Contábil (o Estoque de
              // dezembro: enviado e lançado), marcando em ordem. Quem recebeu a folha delegada vê só os itens pedidos e marca
              // cada um, sem ordem (o check fica na tarefa); quem pediu vê com quem está e os feitos ofuscados
              <div className="card folha-check">
                <div className="folha-check-topo">
                  <h3>{vm.etapa.checklistDaFolha ? 'Contabilização da Folha' : vm.etapa.nome}</h3>
                  <span className="btn-row" style={{ alignItems: 'center' }}>
                    {itensDoChecklist.length > 0 && <span className="folha-check-qtd">{(delegacao.recebida ? itensDoChecklist.filter(i => delegacao.feita(i.id)) : itensDoChecklist.filter(i => i.marcado)).length}/{itensDoChecklist.length}</span>}
                    {naFolha && delegacao.podeDelegar && <button type="button" className="btn" onClick={delegacao.abrir}><Icone nome="aviao" />Delegar</button>}
                  </span>
                </div>
                {delegacao.recebida && <p className="hint">Delegado por {delegacao.recebida.criadaPor.nome}{delegacao.recebida.descricao ? ': ' + delegacao.recebida.descricao : ''}</p>}
                {naFolha && <FaixaDelegado vm={delegacao} />}
                {itensDoChecklist.length ? (
                  <ul className="folha-check-lista">
                    {itensDoChecklist.map(i => (
                      <li key={i.id} data-folha={i.nome} className={(i.marcado ? 'feito' : '') + (i.liberado || delegacao.recebida ? '' : ' travado')}
                        style={naFolha && delegacao.ofuscada(i.id) ? { opacity: 0.45 } : undefined}>
                        <label>
                          {delegacao.recebida
                            ? <input type="checkbox" checked={delegacao.feita(i.id)} onChange={() => delegacao.alternar({ codigo: i.id, nome: i.nome })} title="Feito" />
                            : travadoNaDelegacao(i.id)
                              ? <input type="checkbox" checked={i.marcado} disabled onChange={() => undefined}
                                title={delegacao.ofuscada(i.id) ? 'Feito por ' + travadoNaDelegacao(i.id) + ': só ' + travadoNaDelegacao(i.id) + ' desmarca' : 'Com ' + travadoNaDelegacao(i.id) + ': marca quando ' + travadoNaDelegacao(i.id) + ' fizer'} />
                              : <input type="checkbox" checked={i.marcado} disabled={!i.liberado} onChange={() => folha.alternar(i.id)}
                                title={i.liberado ? undefined : i.marcado ? 'Desmarque antes os de baixo' : 'Conclua o item de cima primeiro'} />}
                          <span className="folha-check-texto">
                            <b>{i.nome}{naFolha && delegacao.para(i.id) && <> <span className="badge badge-neutral">{delegacao.para(i.id)}</span></>}</b>
                            {i.contas.length > 0 && <span className="hint">{i.contas.join(' · ')}</span>}
                            {i.aviso && <span className="folha-check-aviso"><Icone nome="alert" />{i.aviso}</span>}
                          </span>
                        </label>
                        {i.link && <a className="btn folha-check-link" href={i.link.url} target="_blank" rel="noreferrer"><Icone nome="link" />{i.link.rotulo}</a>}
                        {/* o Pró-labore: os pagamentos que faltam para o razão zerar (Vitor, 14/10/2026) */}
                        {vm.etapa?.checklistDaFolha && i.id === 'pro-labore' && vm.empresa && <PagamentosDoProLabore empresa={vm.empresa.nome} codigo={vm.empresa.codigo ?? null} contaDoItem={i.contas[0] || ''} travado={i.marcado} meses={vm.meses.length ? vm.meses : [vm.competencia]}
                          aoFicarTudoPago={i.liberado && !i.marcado && !delegacao.recebida ? () => folha.alternar(i.id) : undefined} />}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="hint">Pelo balancete importado, a empresa não tem folha (nenhuma conta da folha no Passivo: salários, pró-labore, férias, rescisão).</p>
                )}
                {naFolha && delegacao.aberta && <JanelaDelegar vm={delegacao} />}
              </div>
            ) : vm.etapa.conferenciaDoInss ? (
              <>
                <InssDaEtapa inss={inss} conferir={vm.etapa.conferir} teste={vm.dev ? opcoesDeTeste : []} />
                {/* o INSS por funcionário do DP (10/12/2026, a gravação do Vitor) */}
                {vm.empresa && <InssPorFuncionarioDoDp codigo={vm.empresa.codigo ?? null} empresa={vm.empresa.nome} meses={vm.meses.length ? vm.meses : [vm.competencia]} />}
              </>
            ) : vm.etapa.razao ? (
              <RazaoDaEtapa conta={vm.etapa.razao.conta} razao={razao} conferir={vm.etapa.conferir} teste={vm.dev ? opcoesDeTeste : []} />
            ) : (
              <div className="gh-blank">
                <Icone nome="checklist" />
                <h4>{vm.etapa.conferir ? 'O que conferir' : 'Feito no sistema'}</h4>
                {vm.etapa.conferir ? (
                  <ul className="executor-conferir">{vm.etapa.conferir.map(c => <li key={c}>{c}</li>)}</ul>
                ) : <p>Faça esta etapa no Alterdata e clique na próxima etapa, ao lado.</p>}
              </div>
            )}
          </div>
          {vm.aviso && <Alerta titulo="Ainda não dá para seguir" texto={vm.aviso} />}
        </div>
      )}
    </Casca>
  );
}
