// ViewModel do Arquivo físico novo (23/12/2026: "quero que refaça a tela, melhore como funciona, visual e afins"): abre nas
// prateleiras; a fileira, a resposta da busca e a lista completa são a mesma página, pelo endereço (?local=, ?q=, ?ver=lista),
// e a caixa e o envelope abrem por cima (?caixa=, ?envelope-lido=, os QR já colados). O que se faz com UMA caixa, o envelope
// lido, a retirada na janela e o formulário de edição continuam no useArquivoFisico de hoje (vm.hoje); aqui ficam a
// navegação, a busca, as marcadas, as janelas e as gravações em lote. As contas são do core.
import { arquivoFisico as af, empresas, formatos, tarefas as t } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { leCodigoPelaCamera } from '../../../../../comum/leitorDeCodigo';
import { useOperador } from '../../../casca/operador';
import type { MudancaNaCaixa } from '../../../dados/arquivoFisico';
import { devolverVarios, entregarVarias, gravarLote, guardarVarios, moverVarias, removerDaFila, type AndamentoDoLote, type OpcoesDoLote, type ResultadoDoLote } from '../../../dados/arquivoFisicoLote';
import { empresasNovas } from '../../../dados/fonte';
import { useArquivoFisico as useRepoDoArquivo, useTodosOsCadastros } from '../../../dados/repo';
import { imprimirEtiquetasDasCaixas } from '../imprimirEtiquetas';
import { useArquivoFisico, type VmDoArquivo } from '../useArquivoFisico';
import { lerEnderecoDoArquivo } from './enderecoLido';
import { useConferencia, type VmDaConferencia } from './useConferencia';
import { naOrdemDoLugar, useImpressao } from './useImpressao';
import { useCabeEstanteAoLado, useTelaEstreita, useTelaMedia } from './useTelaEstreita';

export type PaginaNova = 'caixas' | 'arquivar' | 'retirados' | 'devolucao';
/** o que a página das prateleiras mostra; um de cada vez ('soltas': as que estão fora das prateleiras) */
export type VistaDasCaixas = 'prateleiras' | 'fileira' | 'busca' | 'lista' | 'soltas';

/** A empresa já escolhida ao abrir o cadastro ("Outra caixa desta empresa", ou a que a busca não achou). */
export interface EmpresaDoCadastro { codigo: number; ano: number; departamento: af.Departamento }

export type JanelaAberta =
  | { tipo: 'cadastrar'; lugar: af.Lugar | null; empresa: EmpresaDoCadastro | null }
  /** as caixas já vêm como estão agora no arquivo (depois de mover, com o lugar novo) */
  | { tipo: 'mover'; caixas: af.Caixa[] }
  | { tipo: 'etiquetas'; caixas: af.Caixa[] }
  | { tipo: 'placas' };

type JanelaGuardada =
  | Extract<JanelaAberta, { tipo: 'cadastrar' | 'placas' }>
  | { tipo: 'mover' | 'etiquetas'; ids: readonly string[] };

/** A retirada preenchida embaixo da linha da busca. */
export interface RetiradaNaLinha {
  chave: string;
  caixa: string;
  alvo: af.Alvo;
  /** o que está sendo levado: 'Março', 'A caixa inteira' */
  rotulo: string;
  quem: string;
  motivo: string;
}

/** A linha que aparece depois de mover: '3 caixas foram para Prateleira 4 · Fileira 2.' */
export interface MovimentoFeito { frase: string; lugar: af.Lugar; /** alguma delas tinha lugar antes */ podeDesfazer: boolean }

/** Uma caixa movida e onde ela estava ('' = sem lugar). */
export interface CaixaMovida { id: string; localAntigo: string }

/** De onde a pessoa começou a buscar: os parâmetros do endereço. Vai no `state` da entrada do ?q= no histórico. */
interface OrigemDaBusca { local: string; ver: string }

/** Quantas linhas entram por vez nas listas. */
export const LINHAS_POR_VEZ = 50;

export interface ArquivoNovo {
  // ----- geral
  /** as ações e o estado da caixa aberta, do envelope lido, da retirada, da entrega de uma caixa e do formulário de edição */
  hoje: VmDoArquivo;
  pagina: PaginaNova;
  exemplos: boolean;
  /** a primeira leitura (ou outra tentativa depois da que falhou sem trazer nada) */
  carregando: boolean;
  erro: string;
  /** a leitura falhou e não há nada para mostrar: só o erro, com tentar de novo */
  semLista: boolean;
  /** está lendo de novo agora: desliga o botão */
  lendo: boolean;
  reler(): void;
  /** o nome de quem está usando (já vem preenchido em quem leva) */
  eu: string;
  admin: boolean;
  /** alguma gravação em andamento, de uma caixa ou do lote: desliga os botões */
  ocupado: boolean;
  /** tela de até 640px: cartões no lugar da tabela */
  estreita: boolean;
  /** janela de até 1279px (a estreita também): duas estantes por linha, e não três */
  media: boolean;
  /** janela de 1180px ou mais: a estante da prateleira aparece ao lado da fileira aberta */
  cabeEstanteAoLado: boolean;
  /** o relógio da página: um novo a cada desenho (não serve de dependência de useMemo) */
  agora: Date;
  /** aparelho de toque com câmera que lê QR */
  temCamera: boolean;
  caixas: readonly af.Caixa[];
  /** a lista única da busca, do cadastro e do envelope lido: as do escritório (ou as dos exemplos) e as que só existem nas caixas */
  empresas: readonly af.EmpresaDoArquivo[];
  /** os envelopes impressos que esperam quem arquive */
  impressos: readonly af.EnvelopeImpresso[];
  impressosCarregados: boolean;
  erroDosImpressos: string;

  // ----- a página das prateleiras
  vista: VistaDasCaixas;
  mapa: af.MapaDoArquivo;
  /** (celular) a prateleira escolhida nos chips */
  prateleira: number;
  escolherPrateleira(n: number): void;
  /** a fileira aberta (?local=); null fora dela */
  lugar: af.Lugar | null;
  /** a última fileira aberta: ao voltar, o foco cai nela */
  ultimoLugar: af.Lugar | null;
  anterior: af.Lugar | null;
  proxima: af.Lugar | null;
  /** a caixa que a pessoa clicou na estante ou na resposta (o id), na fileira aberta; some ao sair dela ou ao apontar outra */
  caixaApontada: string | null;
  /**
   * abre a fileira (de qualquer página; fecha a caixa, o envelope, a câmera e as outras janelas). `trocando`: pelas setas ou
   * pela estante ao lado, sem empilhar no histórico. `caixa`: a que fica apontada
   */
  verFileira(l: af.Lugar, trocando?: boolean, caixa?: string): void;
  verPrateleiras(): void;
  verLista(): void;
  verSoltas(): void;

  // ----- a busca
  /** o texto do campo de cima: a busca geral ou, na lista, o filtro por texto dela */
  textoDaBusca: string;
  /** vazio: volta para onde a pessoa estava quando começou a buscar */
  mudarBusca(texto: string): void;
  /** troca o código digitado ('90 03/2026' → '901 03/2026'), com o mesmo mês, ano e departamento */
  completarBusca(codigo: number): void;
  /** o cursor já nasce no campo: só ao abrir as prateleiras, no computador, sem nada por cima */
  focarNaBusca: boolean;
  /** o Enter: quando o que foi escrito é um lugar, abre a fileira */
  enterNaBusca(): void;
  resposta: af.RespostaDaBusca | null;
  /** as respostas (50 por vez), por empresa */
  gruposDaResposta: readonly af.GrupoDaResposta[];
  /** as caixas e as fileiras que a resposta aponta na estante; null fora da busca ou quando não aponta nada */
  acesas: af.OndeAcende | null;
  retirada: RetiradaNaLinha | null;
  /** sem `opcao`, leva o que a linha diz (l.retirar); com ela, o escolhido no menu (af.opcoesDeRetirada) */
  comecarRetirada(l: af.LinhaDaBusca, opcao?: af.OpcaoDeRetirada): void;
  mudarRetirada(campos: Partial<Pick<RetiradaNaLinha, 'quem' | 'motivo'>>): void;
  cancelarRetirada(): void;
  confirmarRetirada(): Promise<void>;
  /** registra a retirada de um envelope ou da caixa inteira (com `eu` como quem registrou), avisa no toast e devolve se deu certo */
  registrarRetirada(caixa: string, alvo: af.Alvo, quem: string, motivo: string): Promise<boolean>;
  /** guarda um envelope numa caixa e confirma o arquivamento (a busca e, com um clique, a fila) */
  guardarNaCaixa(ref: af.RefDoEnvelope, opcao: af.OpcaoDeCaixa): Promise<boolean>;
  devolver(c: Pick<af.CoisaFora, 'caixa' | 'alvo'>): Promise<void>;

  // ----- as linhas da fileira, das soltas e da lista
  linhas: readonly af.LinhaDaCaixa[];
  linhasMostradas: readonly af.LinhaDaCaixa[];
  /** quantas ainda não apareceram (das linhas ou das respostas da busca) */
  faltam: number;
  mostrarMais(): void;
  filtro: af.FiltroDoArquivo;
  filtrando: boolean;
  mudarFiltro(f: Partial<af.FiltroDoArquivo>): void;
  limparFiltro(): void;
  anos: readonly number[];

  // ----- as marcadas (só com `selecionando`, e só para o que continua na lista; trocar de vista ou de fileira termina)
  selecionando: boolean;
  comecarSelecao(): void;
  /** desmarca tudo e sai da seleção */
  terminarSelecao(): void;
  marcadas: readonly af.Caixa[];
  estaMarcada(id: string): boolean;
  /** as que saíram do escritório não se marcam */
  podeMarcar(l: af.LinhaDaCaixa): boolean;
  /** quantas dá para marcar, inclusive as que ainda não apareceram */
  marcaveis: number;
  /** marca ou desmarca (e começa a seleção, se ainda não começou) */
  marcar(id: string): void;
  marcarTodas(): void;
  /** desmarca tudo, mas continua selecionando */
  desmarcar(): void;

  // ----- a conferência da fileira aberta (null fora dela). Sair da fileira por dentro da página, com algo já conferido, pergunta antes
  conferencia: VmDaConferencia | null;
  comecarConferencia(): void;

  // ----- a caixa e o envelope por cima
  abrirCaixa(id: string, envelope?: string): void;
  /** o endereço pede uma caixa que a lista não tem */
  caixaNaoAchada: boolean;
  /** pelo código do envelope (ItemDaFila.id, codigoDoEnvelope) */
  abrirEnvelope(codigo: string): void;
  /** o que o QR lido abre, sem recarregar; false quando não é deste módulo */
  abrirPeloQr(texto: string): boolean;
  /** uma mudança que o `hoje` não tem (tirar todos os envelopes): grava, avisa no toast e devolve se deu certo */
  mudarCaixa(id: string, mudanca: MudancaNaCaixa, feito: string): Promise<boolean>;
  /** exclui a caixa vazia (quem chama já confirmou), avisa no toast e devolve se deu certo */
  excluirCaixa(id: string): Promise<boolean>;

  // ----- as outras janelas (uma de cada vez)
  janela: JanelaAberta | null;
  fecharJanela(): void;
  /** sem `lugar`, o da fileira aberta */
  abrirCadastro(o?: { lugar?: af.Lugar | null; empresa?: EmpresaDoCadastro | null }): void;
  /** sem `ids`, as marcadas */
  abrirMover(ids?: readonly string[]): void;
  abrirPlacas(): void;

  // ----- a câmera: a camada de baixo. A caixa, o envelope e as janelas abrem por cima dela, e fechar volta a ela
  cameraAberta: boolean;
  abrirLeitor(): void;
  fecharLeitor(): void;

  // ----- as etiquetas das caixas
  /** sem `ids`, as marcadas. Até af.FOLHAS_SEM_PERGUNTAR folhas imprime direto, na ordem do lugar; acima, abre a janela que pergunta */
  imprimirEtiquetas(ids?: readonly string[]): void;
  /** gerando as etiquetas: desliga os botões de imprimir */
  imprimindo: boolean;

  // ----- depois de mover: a linha com o Desfazer. Some ao mudar de vista ou de fileira
  movimento: MovimentoFeito | null;
  /** quem move chama depois de gravar, só com as que foram mesmo */
  registrarMovimento(movidas: readonly CaixaMovida[], para: af.Lugar): void;
  /** devolve cada uma ao lugar de antes; as que não gravaram continuam na linha, para tentar de novo */
  desfazerMovimento(): Promise<void>;
  fecharMovimento(): void;

  // ----- as outras páginas (null fora da página)
  /** o filtro de texto da página A arquivar, Retirados ou Entrega ao cliente */
  textoDaPagina: string;
  mudarTextoDaPagina(texto: string): void;
  fila: af.FilaParaArquivar | null;
  retirados: af.Retirados | null;
  devolucao: af.Devolucao | null;
  /** o que vem depois na fila toda, em qualquer página */
  proximoDaFila(atual: { id: string; lugar: af.Lugar | null }): af.ItemDaFila | null;

  // ----- em lote: nunca lançam erro; `problema` e `aviso` já saem no toast, o resto quem chamou mostra
  andamento: AndamentoDoLote | null;
  lote: {
    cadastrar(itens: readonly af.ItemDoLote[]): Promise<ResultadoDoLote>;
    mover(caixas: readonly string[], lugar: af.Lugar): Promise<ResultadoDoLote>;
    guardar(grupos: readonly af.GuardarNaCaixa[]): Promise<ResultadoDoLote>;
    devolver(alvos: readonly af.AlvoNaCaixa[]): Promise<ResultadoDoLote>;
    /** só o admin; quem chama já confirmou */
    entregar(caixas: readonly string[], para: string, /** AAAA-MM-DD, o dia em que o cliente levou; sem ela, hoje */ data?: string): Promise<ResultadoDoLote>;
    removerDaFila(impressos: readonly string[]): Promise<ResultadoDoLote>;
  };
}

const ENDERECO_DAS_PRATELEIRAS = '/tarefas/arquivo-fisico/caixas';
const ESPERA_DO_ENDERECO = 300;
const naoRodou = (problema: string): ResultadoDoLote => ({ itens: [], feitos: 0, falhas: 0, problema, aviso: '' });
const SEM_LINHAS: readonly never[] = [];
const doisDigitos = (n: number) => String(n).padStart(2, '0');

function useEmpresasDoEscritorio(): readonly af.EmpresaDoArquivo[] {
  const cadastros = useTodosOsCadastros();
  return useMemo(() => af.empresasDoArquivo([...empresas.EMPRESAS_COM_DP, ...empresasNovas()], c => t.regimeDaEmpresa(c) || ''),
    // as novas e o regime vêm do cadastro: refaz quando ele muda
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cadastros]);
}

export function useArquivoNovo(pagina: PaginaNova): ArquivoNovo {
  const hoje = useArquivoFisico(pagina);
  const repo = useRepoDoArquivo();
  const { toast, modal } = useRetorno();
  const { gerando: imprimindo, imprimir } = useImpressao();
  const operador = useOperador().operador;
  const eu = operador?.nome || '';
  const admin = !!operador?.admin;
  const estreita = useTelaEstreita();
  const media = useTelaMedia();
  const cabeEstanteAoLado = useCabeEstanteAoLado();
  const deToque = !!window.matchMedia?.('(pointer: coarse)').matches;
  const agora = new Date();
  const navegar = useNavigate();
  const entrada = useLocation();
  const [params, setParams] = useSearchParams();
  const caixas = repo.caixas().lista;
  // nos exemplos e nos testes a lista vem do repositório: a do escritório, com clientes de verdade, não aparece neles
  const doEscritorio = useEmpresasDoEscritorio();
  const doRepositorio = repo.empresasDeExemplo ?? doEscritorio;
  const lista = useMemo(() => af.empresasComAsDasCaixas(doRepositorio, caixas), [doRepositorio, caixas]);
  const carregada = hoje.carregada;
  const semLista = !!hoje.erro && !caixas.length;
  // o "lendo" só existe no repositório consertado
  const lendo = 'lendo' in hoje && !!hoje.lendo;

  const mudarParams = (f: (p: URLSearchParams) => void, replace = false, state?: unknown) => setParams(p => { const n = new URLSearchParams(p); f(n); return n; }, { replace, state });

  // ------------------------------------------------------------------------------------------------- a busca e o endereço
  // o campo responde na hora; o ?q= vem um pouco depois. Se o endereço muda por fora (o voltar), o campo acompanha.
  const q = pagina === 'caixas' ? params.get('q') || '' : '';
  const [texto, setTexto] = useState(q);
  const [qVisto, setQVisto] = useState(q);
  const [escrito, setEscrito] = useState(q);
  if (q !== qVisto) {
    setQVisto(q);
    if (q !== escrito) { setTexto(q); setEscrito(q); }
  }
  // saindo da busca, o campo esvazia na hora e o endereço muda um desenho depois: até lá a página continua na resposta, senão a
  // sala inteira piscava no meio do caminho (23/12/2026)
  const [saindo, setSaindo] = useState<{ entrada: string; buscado: string } | null>(null);
  if (saindo && saindo.entrada !== entrada.key) setSaindo(null);
  const estaSaindo = saindo?.entrada === entrada.key;
  const buscado = estaSaindo ? saindo.buscado : texto.trim();
  const esvaziarBusca = () => {
    if (pagina === 'caixas' && buscado) setSaindo({ entrada: entrada.key, buscado });
    setTexto(''); setEscrito('');
  };

  const ver = params.get('ver');
  const localNoEndereco = params.get('local') || '';
  /** só a entrada do ?q= que esta página empilhou tem: a de antes dela é a de onde a pessoa começou */
  const empilhada = q ? (entrada.state as { origem?: OrigemDaBusca } | null)?.origem : undefined;
  // a caixa que abre e fecha por cima da resposta deixa uma entrada sem o state: ela herda a origem da busca de onde veio
  const origens = useRef(new Map<string, OrigemDaBusca>());
  const origemAnterior = useRef<OrigemDaBusca | undefined>(undefined);
  useEffect(() => {
    const origem = q ? empilhada ?? origens.current.get(entrada.key) ?? origemAnterior.current : undefined;
    if (origem) origens.current.set(entrada.key, origem);
    origemAnterior.current = origem;
  }, [entrada.key, empilhada, q]);
  const escreverBusca = (novo: string) => {
    setEscrito(novo);
    // a primeira letra empilha no histórico (o voltar sai da busca); as outras trocam
    const origem: OrigemDaBusca = { local: localNoEndereco, ver: ver || '' };
    mudarParams(p => { p.set('q', novo); p.delete('local'); p.delete('ver'); }, !!q, q ? entrada.state : { origem });
  };
  useEffect(() => {
    if (pagina !== 'caixas' || estaSaindo || buscado === q.trim()) return;
    const id = window.setTimeout(() => { if (buscado) escreverBusca(buscado); else limparBusca(); }, ESPERA_DO_ENDERECO);
    return () => window.clearTimeout(id);
  });

  const lugar = useMemo(() => af.lerLugar(localNoEndereco), [localNoEndereco]);
  const vista: VistaDasCaixas = pagina !== 'caixas' ? 'prateleiras' : buscado ? 'busca' : ver === 'lista' ? 'lista' : ver === 'soltas' || (localNoEndereco && !lugar) ? 'soltas' : lugar ? 'fileira' : 'prateleiras';
  const naFileira = vista === 'fileira' ? lugar : null;

  // o atraso muda com o dia, não a cada desenho
  const dia = formatos.diaEmBrasilia(agora);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mapa = useMemo(() => af.mapaDoArquivo(caixas, new Date()), [caixas, dia]);

  // ------------------------------------------------------------------------------------------------- o que vale só na vista aberta
  const localAberto = naFileira ? af.rotuloDoLugar(naFileira) : '';
  const escopo = pagina + '|' + vista + '|' + localAberto;
  const [ultimoLugar, setUltimoLugar] = useState<af.Lugar | null>(naFileira);
  const [prateleiraEscolhida, setPrateleiraEscolhida] = useState(naFileira?.prateleira ?? 1);
  const [apontada, setApontada] = useState<{ local: string; id: string } | null>(null);
  /** null: não está selecionando */
  const [selecao, setSelecao] = useState<ReadonlySet<string> | null>(null);
  const [conferindo, setConferindo] = useState(false);
  const [movido, setMovido] = useState<{ movidas: readonly CaixaMovida[]; lugar: af.Lugar } | null>(null);
  const [retirada, setRetirada] = useState<RetiradaNaLinha | null>(null);
  const [visto, setVisto] = useState({ escopo, localAberto });
  if (escopo !== visto.escopo) {
    setVisto({ escopo, localAberto });
    setSelecao(null); setConferindo(false); setMovido(null); setRetirada(null);
    // só a da fileira de onde se saiu: a apontada pode ser já a da fileira que está abrindo
    setApontada(a => (a?.local === visto.localAberto ? null : a));
    if (naFileira) { setUltimoLugar(naFileira); setPrateleiraEscolhida(naFileira.prateleira); }
  }

  // ------------------------------------------------------------------------------------------------- as janelas e a conferência
  const [guardada, setGuardada] = useState<JanelaGuardada | null>(null);
  const [cameraAberta, setCameraAberta] = useState(false);
  const janela = useMemo<JanelaAberta | null>(() => {
    if (!guardada || !('ids' in guardada)) return guardada;
    const quais = new Set(guardada.ids);
    return { tipo: guardada.tipo, caixas: caixas.filter(c => quais.has(c.id)) };
  }, [guardada, caixas]);
  const conferencia = useConferencia({ lugar: conferindo ? naFileira : null, caixas, fechar: () => setConferindo(false) });

  const perguntando = useRef(false);
  /** toda saída da fileira por dentro da página passa aqui: o que foi conferido só existe na memória */
  async function sairDaFileira(seguir: () => void) {
    if (conferencia?.temMarcas && !conferencia.terminada) {
      if (perguntando.current) return;
      perguntando.current = true;
      try {
        const sim = await modal<boolean>({
          icone: 'alert', titulo: 'Sair da conferência?', texto: 'O que foi conferido não fica guardado.',
          botoes: [{ rotulo: 'Continuar conferindo', valor: false, variante: 'btn-outline' }, { rotulo: 'Sair', valor: true, variante: 'btn-primary' }],
        });
        if (!sim) return;
      } finally { perguntando.current = false; }
    }
    conferencia?.fechar();
    seguir();
  }

  /** troca o que a página mostra (e sai da busca) */
  const irPara = (f: (p: URLSearchParams) => void, replace = false) => {
    esvaziarBusca();
    if (pagina === 'caixas') { mudarParams(p => { for (const k of ['q', 'ver', 'local', 'caixa', 'envelope', 'envelope-lido']) p.delete(k); f(p); }, replace); return; }
    const p = new URLSearchParams();
    f(p);
    void navegar(ENDERECO_DAS_PRATELEIRAS + (p.size ? '?' + p.toString() : ''));
  };
  const verFileira = (l: af.Lugar, trocando = false, caixa?: string) => {
    const local = af.rotuloDoLugar(l);
    const abrir = () => {
      setGuardada(null); setCameraAberta(false);
      setApontada(caixa ? { local, id: caixa } : null);
      irPara(p => p.set('local', local), trocando || local === localAberto);
    };
    // a que já está aberta não é saída: a conferência continua
    if (local === localAberto) abrir(); else void sairDaFileira(abrir);
  };
  /** limpar volta para onde se começou a buscar */
  function limparBusca() {
    // o q ainda não entrou no endereço, ou a volta já está a caminho: basta esvaziar o campo
    if (!q || estaSaindo) { setTexto(''); return; }
    // a busca empilhou uma entrada: voltar por ela não deixa outra repetida no histórico
    if (empilhada) { esvaziarBusca(); void navegar(-1); return; }
    const origem = origens.current.get(entrada.key);
    irPara(p => { if (origem?.local) p.set('local', origem.local); if (origem?.ver) p.set('ver', origem.ver); }, true);
  }
  const mudarBusca = (novo: string) => {
    if (vista === 'lista') { hoje.mudarFiltro({ texto: novo }); return; }
    if (!novo.trim()) { setRetirada(null); limparBusca(); return; }
    if (vista === 'busca') { setRetirada(null); setTexto(novo); return; }
    void sairDaFileira(() => setTexto(novo));
  };

  // ------------------------------------------------------------------------------------------------- o que cada vista mostra
  const textoCalmo = useDeferredValue(buscado);
  const indice = useMemo(() => (vista === 'busca' ? af.montarIndice(caixas, lista, hoje.aguardando) : null), [vista, caixas, lista, hoje.aguardando]);
  const resposta = useMemo(() => (indice && textoCalmo ? af.responderBusca(textoCalmo, indice, new Date()) : null), [indice, textoCalmo]);
  const filtro = hoje.filtro;
  const filtroCalmo = useDeferredValue(filtro);
  const linhas = useMemo<readonly af.LinhaDaCaixa[]>(() => {
    if (vista === 'fileira' && lugar) return af.linhasDoLugar(caixas, lugar, new Date());
    if (vista === 'lista') return af.linhasDaLista(caixas, filtroCalmo, new Date());
    if (vista === 'soltas') return af.linhasForaDasPrateleiras(mapa, new Date());
    return SEM_LINHAS;
  }, [vista, lugar, caixas, filtroCalmo, mapa]);

  // 50 por vez: conta de novo quando a lista passa a ser outra
  const chaveDaLista = vista + '|' + (vista === 'busca' ? textoCalmo : vista === 'lista' ? JSON.stringify(filtroCalmo) : localNoEndereco);
  const [abertas, setAbertas] = useState({ chave: '', quantas: LINHAS_POR_VEZ });
  const quantas = abertas.chave === chaveDaLista ? abertas.quantas : LINHAS_POR_VEZ;
  const linhasMostradas = useMemo(() => linhas.slice(0, quantas), [linhas, quantas]);
  const respostasMostradas = useMemo(() => resposta?.linhas.slice(0, quantas) ?? SEM_LINHAS, [resposta, quantas]);
  const gruposDaResposta = useMemo(() => af.gruposDaResposta(respostasMostradas), [respostasMostradas]);
  const acesas = useMemo(() => (resposta ? af.ondeAcende(resposta) : null), [resposta]);

  // ------------------------------------------------------------------------------------------------- as marcadas
  const podeMarcar = (l: af.LinhaDaCaixa) => !af.saiuDoEscritorio(l.caixa);
  const marcaveis = useMemo(() => linhas.filter(l => !af.saiuDoEscritorio(l.caixa)).map(l => l.caixa), [linhas]);
  const marcadas = useMemo(() => (selecao?.size ? marcaveis.filter(c => selecao.has(c.id)) : []), [selecao, marcaveis]);

  // ------------------------------------------------------------------------------------------------- as outras páginas
  const [filtroDaPagina, setFiltroDaPagina] = useState<{ pagina: PaginaNova; texto: string }>({ pagina, texto: '' });
  const textoDaPagina = filtroDaPagina.pagina === pagina ? filtroDaPagina.texto : '';
  const textoDaPaginaCalmo = useDeferredValue(textoDaPagina);
  const fila = useMemo(() => (pagina === 'arquivar' ? af.filaParaArquivar(hoje.aguardando, caixas, textoDaPaginaCalmo, new Date()) : null), [pagina, hoje.aguardando, caixas, textoDaPaginaCalmo]);
  const retirados = useMemo(() => (pagina === 'retirados' ? af.retiradosPorPessoa(caixas, textoDaPaginaCalmo, new Date()) : null), [pagina, caixas, textoDaPaginaCalmo]);
  const devolucao = useMemo(() => (pagina === 'devolucao' ? af.devolucaoPorEmpresa(caixas, new Date(), textoDaPaginaCalmo) : null), [pagina, caixas, textoDaPaginaCalmo]);

  // ------------------------------------------------------------------------------------------------- gravar
  const gravando = useRef(false);
  const [andamento, setAndamento] = useState<AndamentoDoLote | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function emLote(gravar: (o: OpcoesDoLote) => Promise<ResultadoDoLote>): Promise<ResultadoDoLote> {
    if (gravando.current) {
      const espere = 'Espere terminar a gravação em andamento.';
      toast(espere);
      return naoRodou(espere);
    }
    gravando.current = true;
    setOcupado(true);
    try {
      const r = await gravar({ quem: eu, aoAndar: setAndamento });
      if (r.problema || r.aviso) toast(r.problema || r.aviso);
      return r;
    } finally { gravando.current = false; setOcupado(false); setAndamento(null); }
  }

  async function gravarUma(acao: () => Promise<string>, feito: string): Promise<boolean> {
    if (gravando.current) return false;
    gravando.current = true;
    setOcupado(true);
    try {
      const problema = await acao();
      toast(problema || feito);
      return !problema;
    } catch (e) {
      toast('Não deu: ' + (e instanceof Error ? e.message : String(e)));
      return false;
    } finally { gravando.current = false; setOcupado(false); }
  }
  const mudarCaixa = (id: string, mudanca: MudancaNaCaixa, feito: string) => gravarUma(() => repo.mudar(id, mudanca), feito);

  const registrarRetirada = (caixa: string, alvo: af.Alvo, quem: string, motivo: string) => mudarCaixa(
    caixa,
    // o af.retirar é também da tela de hoje e diz que a caixa "voltou"; aqui, para o cliente, é sempre "entregue"
    atual => (atual.devolvidaEm ? { caixa: atual, problema: 'A caixa já foi entregue ao cliente.' } : af.retirar(atual, alvo, quem, motivo, new Date().toISOString(), eu)),
    alvo.envelope ? 'Retirada do envelope registrada.' : 'Retirada da caixa registrada.',
  );

  const planoDeVolta = useMemo(() => (movido ? af.planoParaDesfazer(movido.movidas) : null), [movido]);
  async function desfazerMovimento() {
    const feito = movido, plano = planoDeVolta;
    if (!feito || !plano?.grupos.length) return;
    // um grupo por lugar antigo, um depois do outro, com o resultado somado
    const r = await emLote(async o => {
      const itens: ResultadoDoLote['itens'] = [];
      for (const g of plano.grupos) {
        const x = await moverVarias(repo, g.ids, g.local, o);
        if (x.problema) return { ...x, itens };
        itens.push(...x.itens);
      }
      const feitos = itens.filter(i => i.feito).length;
      return { itens, feitos, falhas: itens.length - feitos, problema: '', aviso: '' };
    });
    if (r.problema) return;
    const naoDeu = new Map(r.itens.filter(i => !i.feito).map(i => [i.chave, i.motivo]));
    const motivo = naoDeu.size ? [...naoDeu.values()][0] || 'Não deu para gravar.' : '';
    const frase = af.fraseDoDesfeito(r.feitos, plano.semLugarAntes, naoDeu.size);
    toast(!frase ? motivo : [frase, motivo && (naoDeu.size === 1 ? '1 não voltou: ' : naoDeu.size + ' não voltaram: ') + motivo, af.AVISO_DAS_ETIQUETAS_AO_DESFAZER].filter(Boolean).join(' '));
    // a pessoa pode ter mudado de vista ou movido outras no meio
    setMovido(m => (m !== feito ? m : naoDeu.size ? { ...feito, movidas: feito.movidas.filter(c => naoDeu.has(c.id)) } : null));
  }

  const abrirEtiquetas = (quais?: readonly string[]) => setGuardada({ tipo: 'etiquetas', ids: quais ?? marcadas.map(c => c.id) });

  /** a câmera aberta já empilhou um envelope no histórico */
  const empilhouNaCamera = useRef(false);
  const abrirEnvelope = (codigo: string) => {
    hoje.cancelarRetirada();
    // um envelope no lugar do outro (ou da caixa): o voltar sai de uma vez, sem passar por todos os que foram lidos
    const trocar = params.has('envelope-lido') || params.has('caixa') || (cameraAberta && empilhouNaCamera.current);
    if (cameraAberta) empilhouNaCamera.current = true;
    mudarParams(p => { p.delete('caixa'); p.delete('envelope'); p.set('envelope-lido', codigo); }, trocar, trocar ? entrada.state : undefined);
  };

  return {
    hoje, pagina, eu, admin, estreita, media, cabeEstanteAoLado, agora, caixas,
    exemplos: hoje.exemplos,
    carregando: !carregada || (semLista && lendo),
    erro: hoje.erro, semLista, lendo,
    reler: hoje.recarregar,
    ocupado: ocupado || hoje.ocupado,
    temCamera: leCodigoPelaCamera() && (estreita || deToque),
    empresas: lista,
    impressos: hoje.aguardando, impressosCarregados: hoje.impressosCarregados, erroDosImpressos: hoje.erroDosImpressos,

    vista, mapa,
    prateleira: mapa.prateleiras.includes(prateleiraEscolhida) ? prateleiraEscolhida : 1,
    escolherPrateleira: setPrateleiraEscolhida,
    lugar: naFileira, ultimoLugar,
    caixaApontada: apontada && apontada.local === localAberto ? apontada.id : null,
    anterior: naFileira ? af.fileiraVizinha(mapa, naFileira, -1) : null,
    proxima: naFileira ? af.fileiraVizinha(mapa, naFileira, 1) : null,
    verFileira,
    verPrateleiras() { void sairDaFileira(() => irPara(() => undefined)); },
    verLista() { void sairDaFileira(() => irPara(p => p.set('ver', 'lista'))); },
    verSoltas() { void sairDaFileira(() => irPara(p => p.set('ver', 'soltas'))); },

    textoDaBusca: vista === 'lista' ? filtro.texto : texto,
    mudarBusca,
    completarBusca(codigo) {
      const p = resposta?.pedido;
      if (p?.tipo !== 'empresa') return;
      const quando = p.mes == null ? p.ano ?? '' : doisDigitos(p.mes) + (p.ano == null ? '' : '/' + p.ano);
      mudarBusca([codigo, quando, p.departamento].filter(Boolean).join(' '));
    },
    focarNaBusca: pagina === 'caixas' && vista === 'prateleiras' && !estreita && !deToque && !ultimoLugar && !janela && !cameraAberta && !params.get('caixa') && !params.get('envelope-lido'),
    enterNaBusca() {
      if (vista !== 'busca' || !indice) return;
      // o Enter pode vir antes da resposta do último pedaço digitado
      const { pedido } = resposta && textoCalmo === buscado ? resposta : af.responderBusca(buscado, indice, new Date());
      if (pedido.tipo === 'lugar') verFileira(pedido.lugar);
    },
    resposta, gruposDaResposta, acesas,
    retirada,
    comecarRetirada(l, opcao) {
      const alvo = opcao?.alvo ?? l.retirar;
      if (!l.caixa || !alvo || opcao?.desligada) return;
      const escolhida = opcao ?? af.opcoesDeRetirada(l.caixa, new Date()).find(o => o.alvo.envelope === alvo.envelope);
      setRetirada({ chave: l.chave, caixa: l.caixa.id, alvo, rotulo: escolhida?.rotulo ?? '', quem: eu, motivo: '' });
    },
    mudarRetirada(campos) { setRetirada(r => (r ? { ...r, ...campos } : r)); },
    cancelarRetirada() { setRetirada(null); },
    async confirmarRetirada() {
      const r = retirada;
      if (!r || !r.quem.trim()) return;
      if (await registrarRetirada(r.caixa, r.alvo, r.quem, r.motivo)) setRetirada(null);
    },
    registrarRetirada,
    async guardarNaCaixa(ref, opcao) {
      const r = await emLote(o => guardarVarios(repo, [{ caixa: opcao.id, rotulo: ref.codigo + ' · Caixa ' + opcao.numero, envelopes: [ref] }], o));
      if (r.problema) return false;
      if (r.falhas) { toast(r.itens.find(i => !i.feito)?.motivo || 'Não deu para guardar.'); return false; }
      if (!r.aviso) toast('Envelope ' + af.rotuloDaCompetencia(ref.competencia) + ' guardado na caixa ' + opcao.numero + '.');
      return true;
    },
    devolver: c => hoje.devolver(c.caixa, c.alvo.envelope),

    linhas, linhasMostradas,
    faltam: Math.max(0, (vista === 'busca' ? resposta?.linhas.length ?? 0 : linhas.length) - quantas),
    mostrarMais() { setAbertas({ chave: chaveDaLista, quantas: quantas + LINHAS_POR_VEZ }); },
    filtro,
    filtrando: !!(filtro.texto.trim() || filtro.departamento || filtro.anos?.length || filtro.mes != null || filtro.situacao !== af.FILTRO_VAZIO.situacao),
    mudarFiltro: hoje.mudarFiltro, limparFiltro: hoje.limparFiltro,
    anos: hoje.anos,

    selecionando: !!selecao,
    comecarSelecao() { setSelecao(new Set()); },
    terminarSelecao() { setSelecao(null); },
    marcadas, podeMarcar,
    estaMarcada: id => !!selecao?.has(id),
    marcaveis: marcaveis.length,
    marcar(id) { setSelecao(antes => { const n = new Set(antes); if (!n.delete(id)) n.add(id); return n; }); },
    marcarTodas() { setSelecao(new Set(marcaveis.map(c => c.id))); },
    desmarcar() { setSelecao(antes => antes && new Set()); },

    conferencia,
    comecarConferencia() { if (naFileira) { setSelecao(null); setConferindo(true); } },

    abrirCaixa: hoje.abrir,
    caixaNaoAchada: !!params.get('caixa') && carregada && !semLista && !hoje.aberta,
    abrirEnvelope, mudarCaixa,
    excluirCaixa: id => gravarUma(() => repo.excluir(id), 'Caixa excluída.'),
    abrirPeloQr(lido) {
      const e = lerEnderecoDoArquivo(lido);
      if (!e) return false;
      if (e.tipo === 'envelope') abrirEnvelope(e.codigo);
      else if (e.tipo === 'caixa') hoje.abrir(e.id, e.envelope || undefined);
      else verFileira(e.lugar);
      return true;
    },

    janela,
    fecharJanela() { setGuardada(null); },
    abrirCadastro(o) { setGuardada({ tipo: 'cadastrar', lugar: o?.lugar === undefined ? naFileira : o.lugar, empresa: o?.empresa ?? null }); },
    abrirMover(quais) { setGuardada({ tipo: 'mover', ids: quais ?? marcadas.map(c => c.id) }); },
    abrirPlacas() { setGuardada({ tipo: 'placas' }); },

    cameraAberta,
    abrirLeitor() { empilhouNaCamera.current = false; setCameraAberta(true); },
    fecharLeitor() { empilhouNaCamera.current = false; setCameraAberta(false); },

    imprimindo,
    imprimirEtiquetas(quais) {
      const ids = new Set(quais ?? marcadas.map(c => c.id));
      // como estão agora no repositório: quem acabou de mover imprime o lugar novo
      const pedidas = repo.caixas().lista.filter(c => ids.has(c.id));
      if (!pedidas.length) return;
      if (af.folhasDeEtiquetas(pedidas.length) > af.FOLHAS_SEM_PERGUNTAR) abrirEtiquetas([...ids]);
      else void imprimir(() => imprimirEtiquetasDasCaixas(naOrdemDoLugar(pedidas)));
    },

    movimento: movido && planoDeVolta ? { frase: af.fraseDoMovimento(movido.movidas.length, af.rotuloDoLugar(movido.lugar)), lugar: movido.lugar, podeDesfazer: planoDeVolta.grupos.length > 0 } : null,
    registrarMovimento(movidas, para) { if (movidas.length) setMovido({ movidas, lugar: para }); },
    desfazerMovimento,
    fecharMovimento() { setMovido(null); },

    textoDaPagina,
    mudarTextoDaPagina(novo) { setFiltroDaPagina({ pagina, texto: novo }); },
    fila, retirados, devolucao,
    proximoDaFila: atual => af.proximoDaFila(af.filaParaArquivar(hoje.aguardando, caixas, '', new Date()), atual),

    andamento,
    lote: {
      cadastrar: itens => emLote(o => gravarLote(repo, itens, o)),
      mover: (quais, para) => emLote(o => moverVarias(repo, quais, af.rotuloDoLugar(para), o)),
      guardar: grupos => emLote(o => guardarVarios(repo, grupos, o)),
      devolver: alvos => emLote(o => devolverVarios(repo, alvos, o)),
      entregar: (quais, para, data) => emLote(async o => (admin ? entregarVarias(repo, quais, para, o, data) : naoRodou('Só o admin registra a entrega.'))),
      removerDaFila: quais => emLote(o => removerDaFila(repo, quais, o)),
    },
  };
}
