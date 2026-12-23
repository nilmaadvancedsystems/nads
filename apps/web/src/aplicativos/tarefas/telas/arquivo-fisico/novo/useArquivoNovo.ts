// ViewModel do Arquivo físico novo (23/12/2026: "quero que refaça a tela, melhore como funciona, visual e afins"): abre nas
// prateleiras; a fileira, a resposta da busca e a lista completa são a mesma página, pelo endereço (?local=, ?q=, ?ver=lista),
// e a caixa e o envelope abrem por cima (?caixa=, ?envelope-lido=, os QR já colados). O que se faz com UMA caixa, o envelope
// lido, a retirada na janela e o formulário de edição continuam no useArquivoFisico de hoje (vm.hoje); aqui ficam a
// navegação, a busca, as marcadas, as janelas e as gravações em lote. As contas são do core.
import { arquivoFisico as af, empresas, tarefas as t } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { leCodigoPelaCamera } from '../../../../../comum/leitorDeCodigo';
import { useOperador } from '../../../casca/operador';
import type { MudancaNaCaixa } from '../../../dados/arquivoFisico';
import { devolverVarios, entregarVarias, gravarLote, guardarVarios, moverVarias, removerDaFila, type AndamentoDoLote, type OpcoesDoLote, type ResultadoDoLote } from '../../../dados/arquivoFisicoLote';
import { empresasNovas } from '../../../dados/fonte';
import { useArquivoFisico as useRepoDoArquivo, useTodosOsCadastros } from '../../../dados/repo';
import { useArquivoFisico, type VmDoArquivo } from '../useArquivoFisico';
import { lerEnderecoDoArquivo } from './enderecoLido';
import { useTelaEstreita } from './useTelaEstreita';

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
  | { tipo: 'placas' }
  /** fica aberta por baixo da caixa e do envelope que ela abre: fechar um deles volta à câmera */
  | { tipo: 'ler-qr' };

type JanelaGuardada =
  | Extract<JanelaAberta, { tipo: 'cadastrar' | 'placas' | 'ler-qr' }>
  | { tipo: 'mover' | 'etiquetas'; ids: readonly string[] };

/** A retirada preenchida embaixo da linha da busca. */
export interface RetiradaNaLinha { chave: string; caixa: string; alvo: af.Alvo; quem: string; motivo: string }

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
  /** aparelho de toque com câmera que lê QR */
  temCamera: boolean;
  caixas: readonly af.Caixa[];
  /** as de todo o escritório, com o regime do Cadastro */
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
  /** abre a fileira (de qualquer página; fecha a caixa e o envelope). `trocando`: pelas setas, sem empilhar no histórico */
  verFileira(l: af.Lugar, trocando?: boolean): void;
  verPrateleiras(): void;
  verLista(): void;
  verSoltas(): void;

  // ----- a busca
  /** o texto do campo de cima: a busca geral ou, na lista, o filtro por texto dela */
  textoDaBusca: string;
  mudarBusca(texto: string): void;
  /** o Enter: quando o que foi escrito é um lugar, abre a fileira */
  enterNaBusca(): void;
  resposta: af.RespostaDaBusca | null;
  respostasMostradas: readonly af.LinhaDaBusca[];
  retirada: RetiradaNaLinha | null;
  comecarRetirada(l: af.LinhaDaBusca): void;
  mudarRetirada(campos: Partial<Pick<RetiradaNaLinha, 'quem' | 'motivo'>>): void;
  cancelarRetirada(): void;
  confirmarRetirada(): Promise<void>;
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

  // ----- as marcadas (valem só na lista em que foram marcadas, e só para o que continua nela)
  marcadas: readonly af.Caixa[];
  estaMarcada(id: string): boolean;
  /** as que saíram do escritório não se marcam */
  podeMarcar(l: af.LinhaDaCaixa): boolean;
  /** quantas dá para marcar, inclusive as que ainda não apareceram */
  marcaveis: number;
  marcar(id: string): void;
  marcarTodas(): void;
  desmarcar(): void;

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

  // ----- as outras janelas (uma de cada vez)
  janela: JanelaAberta | null;
  fecharJanela(): void;
  /** sem `lugar`, o da fileira aberta */
  abrirCadastro(o?: { lugar?: af.Lugar | null; empresa?: EmpresaDoCadastro | null }): void;
  /** sem `ids`, as marcadas */
  abrirMover(ids?: readonly string[]): void;
  abrirEtiquetas(ids?: readonly string[]): void;
  abrirPlacas(): void;
  abrirLeitor(): void;

  // ----- as outras páginas (null fora da página)
  /** o filtro de texto da página A arquivar ou Retirados */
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
    entregar(caixas: readonly string[], para: string): Promise<ResultadoDoLote>;
    removerDaFila(impressos: readonly string[]): Promise<ResultadoDoLote>;
  };
}

const ENDERECO_DAS_PRATELEIRAS = '/tarefas/arquivo-fisico/caixas';
const ESPERA_DO_ENDERECO = 300;
const naoRodou = (problema: string): ResultadoDoLote => ({ itens: [], feitos: 0, falhas: 0, problema, aviso: '' });
const SEM_LINHAS: readonly never[] = [];

function useEmpresasDoArquivo(): readonly af.EmpresaDoArquivo[] {
  const cadastros = useTodosOsCadastros();
  return useMemo(() => af.empresasDoArquivo([...empresas.EMPRESAS_COM_DP, ...empresasNovas()], c => t.regimeDaEmpresa(c) || ''),
    // as novas e o regime vêm do cadastro: refaz quando ele muda
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cadastros]);
}

export function useArquivoNovo(pagina: PaginaNova): ArquivoNovo {
  const hoje = useArquivoFisico(pagina);
  const repo = useRepoDoArquivo();
  const { toast } = useRetorno();
  const operador = useOperador().operador;
  const eu = operador?.nome || '';
  const admin = !!operador?.admin;
  const estreita = useTelaEstreita();
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const caixas = repo.caixas().lista;
  const lista = useEmpresasDoArquivo();
  const carregada = hoje.carregada;
  const semLista = !!hoje.erro && !caixas.length;
  // o "lendo" só existe no repositório consertado
  const lendo = 'lendo' in hoje && !!hoje.lendo;

  const mudarParams = (f: (p: URLSearchParams) => void, replace = false) => setParams(p => { const n = new URLSearchParams(p); f(n); return n; }, { replace });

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
  const buscado = texto.trim();
  const escreverBusca = (novo: string) => {
    setEscrito(novo);
    // a primeira letra empilha no histórico (o voltar sai da busca); as outras trocam
    mudarParams(p => { if (novo) { p.set('q', novo); p.delete('local'); p.delete('ver'); } else p.delete('q'); }, !!q || !novo);
  };
  useEffect(() => {
    if (pagina !== 'caixas' || buscado === q.trim()) return;
    const id = window.setTimeout(() => escreverBusca(buscado), ESPERA_DO_ENDERECO);
    return () => window.clearTimeout(id);
  });

  const ver = params.get('ver');
  const localNoEndereco = params.get('local') || '';
  const lugar = useMemo(() => af.lerLugar(localNoEndereco), [localNoEndereco]);
  const vista: VistaDasCaixas = pagina !== 'caixas' ? 'prateleiras' : buscado ? 'busca' : ver === 'lista' ? 'lista' : ver === 'soltas' || (localNoEndereco && !lugar) ? 'soltas' : lugar ? 'fileira' : 'prateleiras';
  const naFileira = vista === 'fileira' ? lugar : null;

  const mapa = useMemo(() => af.mapaDoArquivo(caixas), [caixas]);
  const [ultimoLugar, setUltimoLugar] = useState<af.Lugar | null>(null);
  const [prateleiraEscolhida, setPrateleiraEscolhida] = useState(1);

  /** troca o que a página mostra (e sai da busca) */
  const irPara = (f: (p: URLSearchParams) => void, replace = false) => {
    setTexto(''); setEscrito('');
    if (pagina === 'caixas') { mudarParams(p => { for (const k of ['q', 'ver', 'local', 'caixa', 'envelope', 'envelope-lido']) p.delete(k); f(p); }, replace); return; }
    const p = new URLSearchParams();
    f(p);
    void navegar(ENDERECO_DAS_PRATELEIRAS + (p.size ? '?' + p.toString() : ''));
  };
  const verFileira = (l: af.Lugar, trocando = false) => {
    setUltimoLugar(l); setPrateleiraEscolhida(l.prateleira);
    irPara(p => p.set('local', af.rotuloDoLugar(l)), trocando);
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

  // ------------------------------------------------------------------------------------------------- as marcadas
  const escopo = vista + '|' + localNoEndereco;
  const [marcacao, setMarcacao] = useState<{ escopo: string; ids: ReadonlySet<string> }>({ escopo: '', ids: new Set() });
  const ids = marcacao.escopo === escopo ? marcacao.ids : null;
  const podeMarcar = (l: af.LinhaDaCaixa) => !af.saiuDoEscritorio(l.caixa);
  const marcaveis = useMemo(() => linhas.filter(l => !af.saiuDoEscritorio(l.caixa)).map(l => l.caixa), [linhas]);
  const marcadas = useMemo(() => (ids?.size ? marcaveis.filter(c => ids.has(c.id)) : []), [ids, marcaveis]);

  // ------------------------------------------------------------------------------------------------- as outras páginas
  const [filtroDaPagina, setFiltroDaPagina] = useState<{ pagina: PaginaNova; texto: string }>({ pagina, texto: '' });
  const textoDaPagina = filtroDaPagina.pagina === pagina ? filtroDaPagina.texto : '';
  const textoDaPaginaCalmo = useDeferredValue(textoDaPagina);
  const fila = useMemo(() => (pagina === 'arquivar' ? af.filaParaArquivar(hoje.aguardando, caixas, textoDaPaginaCalmo, new Date()) : null), [pagina, hoje.aguardando, caixas, textoDaPaginaCalmo]);
  const retirados = useMemo(() => (pagina === 'retirados' ? af.retiradosPorPessoa(caixas, textoDaPaginaCalmo, new Date()) : null), [pagina, caixas, textoDaPaginaCalmo]);
  const devolucao = useMemo(() => (pagina === 'devolucao' ? af.devolucaoPorEmpresa(caixas, new Date()) : null), [pagina, caixas]);

  // ------------------------------------------------------------------------------------------------- as janelas
  const [guardada, setGuardada] = useState<JanelaGuardada | null>(null);
  const janela = useMemo<JanelaAberta | null>(() => {
    if (!guardada || !('ids' in guardada)) return guardada;
    const quais = new Set(guardada.ids);
    return { tipo: guardada.tipo, caixas: caixas.filter(c => quais.has(c.id)) };
  }, [guardada, caixas]);

  // ------------------------------------------------------------------------------------------------- gravar
  const gravando = useRef(false);
  const [andamento, setAndamento] = useState<AndamentoDoLote | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [retirada, setRetirada] = useState<RetiradaNaLinha | null>(null);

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

  async function mudarCaixa(id: string, mudanca: MudancaNaCaixa, feito: string): Promise<boolean> {
    if (gravando.current) return false;
    gravando.current = true;
    setOcupado(true);
    try {
      const problema = await repo.mudar(id, mudanca);
      toast(problema || feito);
      return !problema;
    } catch (e) {
      toast('Não deu: ' + (e instanceof Error ? e.message : String(e)));
      return false;
    } finally { gravando.current = false; setOcupado(false); }
  }

  const abrirEnvelope = (codigo: string) => {
    hoje.cancelarRetirada();
    mudarParams(p => { p.delete('caixa'); p.delete('envelope'); p.set('envelope-lido', codigo); });
  };

  return {
    hoje, pagina, eu, admin, estreita, caixas,
    exemplos: hoje.exemplos,
    carregando: !carregada || (semLista && lendo),
    erro: hoje.erro, semLista, lendo,
    reler: hoje.recarregar,
    ocupado: ocupado || hoje.ocupado,
    temCamera: leCodigoPelaCamera() && (estreita || !!window.matchMedia?.('(pointer: coarse)').matches),
    empresas: lista,
    impressos: hoje.aguardando, impressosCarregados: hoje.impressosCarregados, erroDosImpressos: hoje.erroDosImpressos,

    vista, mapa,
    prateleira: mapa.prateleiras.includes(prateleiraEscolhida) ? prateleiraEscolhida : 1,
    escolherPrateleira: setPrateleiraEscolhida,
    lugar: naFileira, ultimoLugar,
    anterior: naFileira ? af.fileiraVizinha(mapa, naFileira, -1) : null,
    proxima: naFileira ? af.fileiraVizinha(mapa, naFileira, 1) : null,
    verFileira,
    // a fileira aberta pelo QR também é onde o foco volta
    verPrateleiras() { if (naFileira) { setUltimoLugar(naFileira); setPrateleiraEscolhida(naFileira.prateleira); } irPara(() => undefined); },
    verLista() { irPara(p => p.set('ver', 'lista')); },
    verSoltas() { irPara(p => p.set('ver', 'soltas')); },

    textoDaBusca: vista === 'lista' ? filtro.texto : texto,
    mudarBusca(novo) {
      if (vista === 'lista') { hoje.mudarFiltro({ texto: novo }); return; }
      setRetirada(null);
      // limpar volta às prateleiras na hora, sem passar pela fileira de onde se começou a buscar
      if (!novo.trim() && buscado) { irPara(() => undefined, true); return; }
      setTexto(novo);
    },
    enterNaBusca() {
      if (vista !== 'busca') return;
      const pedido = af.lerBusca(buscado);
      if (pedido.tipo === 'lugar') verFileira(pedido.lugar);
    },
    resposta, respostasMostradas,
    retirada,
    comecarRetirada(l) { if (l.caixa && l.retirar) setRetirada({ chave: l.chave, caixa: l.caixa.id, alvo: l.retirar, quem: eu, motivo: '' }); },
    mudarRetirada(campos) { setRetirada(r => (r ? { ...r, ...campos } : r)); },
    cancelarRetirada() { setRetirada(null); },
    async confirmarRetirada() {
      const r = retirada;
      if (!r || !r.quem.trim()) return;
      const ok = await mudarCaixa(r.caixa, atual => af.retirar(atual, r.alvo, r.quem, r.motivo, new Date().toISOString()), r.alvo.envelope ? 'Retirada do envelope registrada.' : 'Retirada da caixa registrada.');
      if (ok) setRetirada(null);
    },
    async guardarNaCaixa(ref, opcao) {
      const r = await emLote(o => guardarVarios(repo, [{ caixa: opcao.id, rotulo: ref.codigo + ' · Caixa ' + opcao.numero, envelopes: [ref] }], o));
      if (r.problema) return false;
      if (r.falhas) { toast(r.itens.find(i => !i.feito)?.motivo || 'Não deu para guardar.'); return false; }
      if (!r.aviso) toast('Envelope ' + af.rotuloDaCompetencia(ref.competencia) + ' guardado na Caixa ' + opcao.numero + '.');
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

    marcadas, podeMarcar,
    estaMarcada: id => !!ids?.has(id),
    marcaveis: marcaveis.length,
    marcar(id) { const n = new Set(ids); if (!n.delete(id)) n.add(id); setMarcacao({ escopo, ids: n }); },
    marcarTodas() { setMarcacao({ escopo, ids: new Set(marcaveis.map(c => c.id)) }); },
    desmarcar() { setMarcacao({ escopo: '', ids: new Set() }); },

    abrirCaixa: hoje.abrir,
    caixaNaoAchada: !!params.get('caixa') && carregada && !semLista && !hoje.aberta,
    abrirEnvelope, mudarCaixa,
    abrirPeloQr(lido) {
      const e = lerEnderecoDoArquivo(lido);
      if (!e) return false;
      if (e.tipo === 'envelope') abrirEnvelope(e.codigo);
      else if (e.tipo === 'caixa') hoje.abrir(e.id, e.envelope || undefined);
      else { setGuardada(null); verFileira(e.lugar); }
      return true;
    },

    janela,
    fecharJanela() { setGuardada(null); },
    abrirCadastro(o) { setGuardada({ tipo: 'cadastrar', lugar: o?.lugar === undefined ? naFileira : o.lugar, empresa: o?.empresa ?? null }); },
    abrirMover(quais) { setGuardada({ tipo: 'mover', ids: quais ?? marcadas.map(c => c.id) }); },
    abrirEtiquetas(quais) { setGuardada({ tipo: 'etiquetas', ids: quais ?? marcadas.map(c => c.id) }); },
    abrirPlacas() { setGuardada({ tipo: 'placas' }); },
    abrirLeitor() { setGuardada({ tipo: 'ler-qr' }); },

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
      entregar: (quais, para) => emLote(async o => (admin ? entregarVarias(repo, quais, para, o) : naoRodou('Só o admin registra a entrega.'))),
      removerDaFila: quais => emLote(o => removerDaFila(repo, quais, o)),
    },
  };
}
