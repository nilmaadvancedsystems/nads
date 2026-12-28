// ViewModel do Arquivo físico (19/11/2026: "os documentos ficam em caixas, e dentro de cada caixa há envelopes … quero saber
// o que tem em cada caixa e encontrar um documento de forma mais fácil"). As páginas: Caixas (a lista com os filtros),
// Encontrar (empresa, departamento, ano e mês → a caixa, o local e o envelope), Retirados (o que está fora, com a
// devolução) e Descarte (o que passou do prazo de guarda; descartar é só do admin). A caixa abre numa janela, também pelo
// endereço (?caixa=…&envelope=…), que é o que o QR da etiqueta abre no celular. As regras ficam no core (arquivoFisico).
import { arquivoFisico as af, empresas, formatos, tarefas as t } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useOperador } from '../../casca/operador';
import type { MudancaNaCaixa } from '../../dados/arquivoFisico';
import { empresasNovas } from '../../dados/fonte';
import { useArquivoFisico as useRepoDoArquivo, useTodosOsCadastros } from '../../dados/repo';

export type PaginaDoArquivo = 'caixas' | 'arquivar' | 'encontrar' | 'retirados' | 'devolucao';

export interface EmpresaDoArquivo { codigo: number; nome: string; regime: string }

/**
 * As empresas com código (a caixa sempre leva o código): as da lista, as do DP e as cadastradas pelo nads (23/12/2026: a
 * cadastrada pelo nads não aparecia em Nova caixa, e o QR dela criava a caixa como "Empresa 999"), com o regime do
 * Cadastro. As desativadas ficam: o papel antigo delas também se arquiva.
 */
function useEmpresasDoArquivo(): readonly EmpresaDoArquivo[] {
  const cadastros = useTodosOsCadastros();
  return useMemo(() => {
    const porCodigo = new Map<number, EmpresaDoArquivo>();
    for (const e of [...empresas.EMPRESAS_COM_DP, ...empresasNovas()]) {
      if (e.codigo != null && !porCodigo.has(e.codigo)) porCodigo.set(e.codigo, { codigo: e.codigo, nome: e.nome, regime: t.regimeDaEmpresa(e.codigo) || e.regime });
    }
    return [...porCodigo.values()];
    // as novas e o regime vêm do cadastro: refaz quando ele muda
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cadastros]);
}

export const MESES_DO_ANO = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** O formulário da caixa: a nova (com os meses já marcados para virar envelopes) ou a que está sendo mudada. */
export interface FormDaCaixa extends af.RascunhoDaCaixa {
  /** a busca da empresa no campo (o código ou o nome) */
  empresaTexto: string;
  /** a nova já com os envelopes de janeiro a dezembro */
  comOsMeses: boolean;
  /** quem marcou ou desmarcou os meses foi a pessoa (aí não segue o número da caixa) */
  mesesManual: boolean;
  /** só uma das duas foi escolhida; com as duas, elas viram o local */
  prateleira: number | null;
  fileira: number | null;
  /** o tipo foi digitado (aí não segue o departamento) */
  tipoManual: boolean;
  /** a data do arquivamento como se digita no campo do nads ('19/11/2026'); vira arquivadaEm quando está completa */
  arquivadaTexto: string;
}

/** A retirada sendo preenchida: de quem (a caixa ou um envelope), quem leva e para quê. */
export interface RetiradaEmAndamento { alvo: af.Alvo; quem: string; motivo: string }

const anoDeHoje = () => Number(formatos.diaEmBrasilia().slice(0, 4));
const tipoDa = (regime: string, d: af.Departamento) => t.tipoNaEtiqueta(regime, d);
/** a 1ª caixa já vem com os meses; a 2ª em diante, não (23/12/2026: os mesmos 12 meses ficavam em duas caixas) */
const vemComOsMeses = (numero: number | null) => numero === 1;
const SAIU = 'A caixa já saiu do escritório.';
/** a lista de quem mexe pode estar velha: a caixa que já saiu, como está no banco, não muda mais (23/12/2026) */
const noEscritorio = (mudanca: MudancaNaCaixa): MudancaNaCaixa => atual => (af.saiuDoEscritorio(atual) ? { caixa: atual, problema: SAIU } : mudanca(atual));
/** a prateleira sem a fileira (ou o contrário): '' quando há as duas ou nenhuma (23/12/2026: a outra virava 1 sozinha) */
const faltaNoLugar = (prateleira: boolean, fileira: boolean) => (prateleira === fileira ? '' : prateleira ? 'Escolha também a fileira.' : 'Escolha também a prateleira.');
/** o que a pessoa preenche no formulário: o que conta para perguntar antes de descartar */
const PREENCHIDOS = ['empresaTexto', 'tipo', 'departamento', 'ano', 'numero', 'arquivadaTexto', 'local', 'prateleira', 'fileira', 'observacoes', 'comOsMeses'] as const;
const dataBr = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('/') : '');

export function useArquivoFisico(pagina: PaginaDoArquivo) {
  const repo = useRepoDoArquivo();
  const { toast, modal } = useRetorno();
  const op = useOperador().operador;
  const eu = op?.nome || '';
  const [params, setParams] = useSearchParams();
  const estado = repo.caixas();
  const caixas = estado.lista;
  const lista = useEmpresasDoArquivo();

  // ------------------------------------------------------------------------------------------------- a lista (Caixas)
  const [filtro, setFiltro] = useState<af.FiltroDoArquivo>(af.FILTRO_VAZIO);
  const filtrando = !!(filtro.texto.trim() || filtro.departamento || filtro.anos?.length || filtro.situacao !== af.FILTRO_VAZIO.situacao);
  // ---------------------------------------------------------------------------------------- a busca rápida (Encontrar): em
  // todos os anos e também o que já voltou para o cliente (23/12/2026: vinha presa no ano atual e dizia "nenhuma caixa")
  const [procura, setProcura] = useState<af.FiltroDoArquivo>({ ...af.FILTRO_VAZIO, situacao: '' });
  // o lugar vem do endereço (o QR da etiqueta da fileira abre a lista das caixas dela)
  const localNoEndereco = params.get('local') || '';
  const achados = useMemo(() => af.buscar(caixas, pagina === 'encontrar' ? procura : { ...filtro, local: localNoEndereco }), [caixas, pagina, procura, filtro, localNoEndereco]);
  /** a Encontrar só mostra resultado depois de dizer alguma coisa */
  const procurou = !!(procura.texto.trim() || procura.mes != null || procura.ano != null || procura.departamento);
  const anos = useMemo(() => {
    const a = new Set(af.anosDasCaixas(caixas));
    a.add(anoDeHoje());
    return [...a].sort((x, y) => y - x);
  }, [caixas]);

  // ---------------------------------------------------------------------------------------- Retirados e Descarte
  const fora = useMemo(() => af.emprestados(caixas, new Date()), [caixas]);
  // os envelopes impressos que aguardam quem arquive (19/11/2026: "o responsável imprime, coloca o envelope, e outra pessoa
  // arquiva"): a fila da página A arquivar, o mês "Impresso" na grade e a confirmação ao guardar pelo QR
  const imp = repo.impressos();
  const aguardando = useMemo(() => af.aguardandoArquivamento(imp.lista, caixas), [imp.lista, caixas]);
  const aguardandoPorCodigo = useMemo(() => new Map(aguardando.map(x => [x.id, x])), [aguardando]);
  const hoje = formatos.diaEmBrasilia();
  // as caixas que já completaram o prazo no escritório e podem voltar para o cliente (19/11/2026)
  const vencidas = useMemo(() => af.paraDevolver(caixas, hoje), [caixas, hoje]);
  /** a volta para o cliente sendo registrada: a caixa e quem recebe */
  const [devolvendo, setDevolvendo] = useState<{ caixa: string; para: string } | null>(null);

  // ------------------------------------------------------------------------------------------- a caixa aberta
  const idAberta = params.get('caixa');
  const envelopeEmDestaque = params.get('envelope');
  const aberta = idAberta ? caixas.find(c => c.id === idAberta) || null : null;
  /** o QR abriu uma caixa que a lista não tem (apagada, ou de outro banco; com erro na leitura, pode só não ter vindo) */
  const naoAchada = !!idAberta && estado.carregada && !aberta;
  /** a leitura falhou e não há nada para mostrar: só o erro, com tentar de novo (23/12/2026: dizia que o arquivo estava vazio) */
  const semLista = !!estado.erro && !caixas.length;
  // abrir empilha no histórico (o voltar do celular fecha); fechar troca o endereço, senão o voltar reabriria o que foi
  // fechado (23/12/2026)
  const mudarParams = (f: (p: URLSearchParams) => void, replace = false) => setParams(p => { const n = new URLSearchParams(p); f(n); return n; }, { replace });
  // o que está escolhido na grade da caixa: o id de um envelope, 'mes:AAAA-MM' (um mês que não está na caixa) ou 'novo'
  // (outro envelope: o ano todo, uma observação); sem escolha, o envelope do QR
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [obsNova, setObsNova] = useState('');
  const [compNova, setCompNova] = useState('');
  const [retirando, setRetirando] = useState<RetiradaEmAndamento | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // a impressão das prateleiras e das fileiras
  const [prateleiras, setPrateleiras] = useState<{ prateleiras: string; fileiras: string } | null>(null);

  // ------------------------------------------------------------------------------------------- o envelope lido pelo QR
  // (19/11/2026: o QR do envelope abre o ENVELOPE — onde está, retirar, devolver — e, se ainda não está em caixa nenhuma,
  // guarda ele com um toque: "facilitando a pessoa que vai fazer isso")
  const refLida = useMemo(() => af.lerCodigoDoEnvelope(params.get('envelope-lido') || ''), [params]);
  const achadoLido = useMemo(() => (refLida && estado.carregada ? af.procurarEnvelope(caixas, refLida) : null), [refLida, caixas, estado.carregada]);
  const empresaLida = refLida ? lista.find(e => e.codigo === refLida.codigo) || null : null;
  /** o lugar da caixa nova, quando o envelope não tem caixa onde entrar */
  const [lugarNovo, setLugarNovo] = useState<{ prateleira: string; fileira: string }>({ prateleira: '', fileira: '' });

  // ------------------------------------------------------------------------------------------- o formulário
  const [form, setForm] = useState<FormDaCaixa | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  /** o formulário como abriu: para saber o que a pessoa mudou */
  const [formAoAbrir, setFormAoAbrir] = useState<FormDaCaixa | null>(null);
  const perguntando = useRef(false);
  const abrirForm = (f: FormDaCaixa, id: string | null) => { setEditando(id); setForm(f); setFormAoAbrir(f); };
  const fecharForm = () => { setForm(null); setEditando(null); setFormAoAbrir(null); };
  const empresasAchadas = useMemo(() => {
    if (!form || editando) return [];
    const q = form.empresaTexto.trim();
    if (!q || (form.codigo != null && q === form.codigo + ' — ' + form.nome)) return [];
    return empresas.buscarEmpresas(lista, q).slice(0, 8) as EmpresaDoArquivo[];
  }, [form, editando, lista]);
  const problemaDoForm = form ? af.problemaDaCaixa(form, caixas, editando, anoDeHoje()) || faltaNoLugar(form.prateleira != null, form.fileira != null) : '';

  /** grava pelo repositório; mostra o problema, se houver (devolve se deu certo) */
  async function fazer(acao: () => Promise<string>, feito: string): Promise<boolean> {
    if (ocupado) return false;
    setOcupado(true);
    try {
      const problema = await acao();
      if (problema) { toast(problema); return false; }
      if (feito) toast(feito);
      return true;
    } catch (e) {
      toast('Não deu: ' + (e instanceof Error ? e.message : String(e)));
      return false;
    } finally { setOcupado(false); }
  }
  const agora = () => new Date().toISOString();
  /** os envelopes que estavam impressos, esperando quem arquive: guardar é a confirmação (só os que estão na fila) */
  async function confirmarImpressos(c: af.Caixa, competencias: readonly string[], quando: string) {
    for (const competencia of competencias) {
      const cod = af.codigoDoEnvelope({ codigo: c.codigo, departamento: c.departamento, competencia });
      if (aguardandoPorCodigo.has(cod)) await repo.confirmarArquivamento(cod, c.id, eu, quando);
    }
  }
  /** a empresa do formulário: o tipo segue o regime, e o número (com os meses) vai para o próximo livre */
  const comEmpresa = (f: FormDaCaixa, e: EmpresaDoArquivo): FormDaCaixa => comNumeroLivre({
    ...f, codigo: e.codigo, nome: e.nome, empresaTexto: e.codigo + ' — ' + e.nome, tipo: f.tipoManual ? f.tipo : tipoDa(e.regime, f.departamento),
  });
  const comNumeroLivre = (f: FormDaCaixa): FormDaCaixa => {
    if (f.codigo == null || f.ano == null) return f;
    const numero = af.proximoNumero(caixas, f.codigo, f.ano, f.departamento);
    return { ...f, numero, comOsMeses: f.mesesManual ? f.comOsMeses : vemComOsMeses(numero) };
  };

  return {
    exemplos: repo.exemplos, carregada: estado.carregada, erro: estado.erro, total: caixas.length, eu, ocupado, semLista,
    /** a primeira leitura, ou outra tentativa depois da que falhou sem trazer nada */
    esperando: !estado.carregada || (semLista && estado.lendo),
    lendo: estado.lendo || imp.lendo,
    recarregar: () => repo.recarregar(),
    anos, departamentos: af.DEPARTAMENTOS,

    // Caixas
    filtro, filtrando, achados,
    mudarFiltro(f: Partial<af.FiltroDoArquivo>) { setFiltro(x => ({ ...x, ...f })); },
    /** o lugar do QR da fileira continua */
    limparFiltro() { setFiltro(af.FILTRO_VAZIO); },
    /** o lugar escolhido pelo QR da fileira (vazio: todos) */
    local: localNoEndereco,
    tirarLocal() { mudarParams(p => p.delete('local'), true); },

    // a impressão das prateleiras (6 prateleiras de 6 fileiras, 19/11/2026)
    prateleiras,
    abrirPrateleiras() { setPrateleiras({ prateleiras: String(af.PRATELEIRAS_PADRAO), fileiras: String(af.FILEIRAS_PADRAO) }); },
    fecharPrateleiras() { setPrateleiras(null); },
    mudarPrateleiras(campos: Partial<{ prateleiras: string; fileiras: string }>) { setPrateleiras(x => (x ? { ...x, ...campos } : x)); },
    /** as quantidades valendo (de 1 ao teto) */
    contasDasPrateleiras() {
      return { prateleiras: af.quantidadeDeLugares(prateleiras?.prateleiras, af.PRATELEIRAS_PADRAO, af.MAXIMO_DE_PRATELEIRAS), fileiras: af.quantidadeDeLugares(prateleiras?.fileiras, af.FILEIRAS_PADRAO, af.MAXIMO_DE_FILEIRAS) };
    },

    // Encontrar
    procura, procurou,
    mudarProcura(f: Partial<af.FiltroDoArquivo>) { setProcura(x => ({ ...x, ...f })); },

    // A arquivar
    aguardando, impressosCarregados: imp.carregada, erroDosImpressos: imp.erro,
    /** o envelope impresso que aguarda, pelo mês da caixa (o mês "Impresso" na grade) */
    impressoDoMes: (c: af.Caixa, competencia: string) => aguardandoPorCodigo.get(af.codigoDoEnvelope({ codigo: c.codigo, departamento: c.departamento, competencia })) || null,
    /** abre o envelope da fila como se o QR tivesse sido lido */
    arquivar(x: af.EnvelopeImpresso) { setRetirando(null); mudarParams(p => { p.delete('caixa'); p.delete('envelope'); p.set('envelope-lido', x.id); }); },
    /** a etiqueta de um mês que ainda não está na caixa: imprime e põe o envelope na fila de quem arquiva */
    async registrarImpressao(c: af.Caixa, competencia: string) {
      const novos = af.novosImpressos([{ ref: { codigo: c.codigo, departamento: c.departamento, competencia }, nome: c.nome }], caixas, eu, agora());
      if (novos.length) await fazer(() => repo.registrarImpressos(novos), '');
    },

    // Retirados e Descarte
    fora, vencidas, anosNoEscritorio: af.ANOS_NO_ESCRITORIO,
    /** desde quando a caixa pode voltar para o cliente ('01/01/2030') */
    liberadaEm: (c: af.Caixa) => dataBr(af.devolucaoLiberadaEm(c)),
    devolvendo,
    comecarDevolucao(c: af.Caixa) { setDevolvendo({ caixa: c.id, para: '' }); },
    mudarDevolucao(para: string) { setDevolvendo(d => (d ? { ...d, para } : d)); },
    cancelarDevolucao() { setDevolvendo(null); },

    // a caixa aberta
    aberta, naoAchada, envelopeEmDestaque,
    // o formulário de editar é da caixa em que se clicou: abrir ou fechar outra não o leva junto (23/12/2026: com o voltar do
    // celular, o da caixa A surgia por cima da B, e o Salvar gravava na A)
    abrir(id: string, envelope?: string) { fecharForm(); setEscolhido(null); setObsNova(''); setRetirando(null); mudarParams(p => { p.set('caixa', id); if (envelope) p.set('envelope', envelope); else p.delete('envelope'); }); },
    fechar() { fecharForm(); setRetirando(null); setEscolhido(null); mudarParams(p => { p.delete('caixa'); p.delete('envelope'); }, true); },
    /** a grade da caixa: os 12 meses e os outros envelopes */
    grade: aberta ? af.gradeDaCaixa(aberta) : null,
    /** o escolhido na grade (sem escolha, o envelope do QR) */
    escolhido: escolhido ?? envelopeEmDestaque,
    /** toca num mês ou envelope; tocar de novo fecha */
    escolher(x: string) {
      setRetirando(null); setObsNova('');
      const atual = escolhido ?? envelopeEmDestaque;
      if (x === 'novo') setCompNova(aberta ? String(aberta.ano) : '');
      setEscolhido(atual === x ? '' : x);
    },
    obsNova, setObsNova, compNova, setCompNova,
    /** as competências que dá para escolher no "outro envelope": o ano todo e os 12 meses */
    competenciasDaCaixa: aberta ? [String(aberta.ano), ...MESES_DO_ANO.map((_, i) => aberta.ano + '-' + String(i + 1).padStart(2, '0'))] : [],
    /** guarda um envelope (o mês tocado, ou o "outro envelope") */
    async guardar(competencia: string) {
      const c = aberta;
      if (!c || !competencia) return;
      const obs = obsNova;
      const quando = agora();
      let novo = '';
      const ok = await fazer(() => repo.mudar(c.id, noEscritorio(atual => {
        const r = af.adicionarEnvelopes(atual, [competencia], atual.departamento, obs, eu, quando);
        novo = r.caixa.envelopes.find(e => e.competencia === competencia && e.observacao === obs.trim())?.id || '';
        return { caixa: r.caixa, problema: r.novos ? '' : 'Esse envelope já está na caixa.' };
      })), 'Envelope ' + af.rotuloDaCompetencia(competencia) + ' guardado.');
      if (ok) {
        setObsNova(''); setEscolhido(novo || '');
        await confirmarImpressos(c, [competencia], quando);
      }
    },
    /** os meses que faltam, de uma vez */
    async completarOAno() {
      const c = aberta;
      if (!c) return;
      const faltam = af.gradeDaCaixa(c).meses.filter(m => !m.envelope).map(m => m.competencia);
      if (!faltam.length) return;
      const quando = agora();
      // só os que entraram agora: o que outra pessoa já tinha guardado continua com o nome dela (23/12/2026)
      let entraram: string[] = [];
      const ok = await fazer(() => repo.mudar(c.id, noEscritorio(atual => {
        const r = af.adicionarEnvelopes(atual, faltam, atual.departamento, '', eu, quando);
        entraram = faltam.filter(m => !r.repetidos.includes(m));
        return { caixa: r.caixa, problema: r.novos ? '' : 'Os meses já estão na caixa.' };
      })), faltam.length === 1 ? '1 envelope guardado.' : faltam.length + ' envelopes guardados.');
      if (ok) await confirmarImpressos(c, entraram, quando);
    },
    async mudarObservacao(envelope: string, observacao: string) {
      const c = aberta;
      if (!c) return;
      await fazer(() => repo.mudar(c.id, noEscritorio(atual => (atual.envelopes.some(e => e.id === envelope)
        ? { caixa: af.mudarEnvelope(atual, envelope, { observacao }, eu, agora()), problema: '' }
        : { caixa: atual, problema: 'Esse envelope não está nesta caixa.' }))), 'Observação salva.');
    },
    async removerEnvelope(envelope: af.Envelope) {
      const c = aberta;
      if (!c) return;
      const sim = await modal<boolean>({ icone: 'alert', titulo: 'Tirar o envelope ' + af.rotuloDaCompetencia(envelope.competencia) + ' da caixa?', texto: 'Ele sai do controle desta caixa (o papel continua onde estiver).',
        botoes: [{ rotulo: 'Voltar', valor: false, variante: 'btn-outline' }, { rotulo: 'Tirar', valor: true, variante: 'btn-danger' }] });
      if (!sim) return;
      if (await fazer(() => repo.mudar(c.id, noEscritorio(atual => af.removerEnvelope(atual, envelope.id, eu, agora()))), 'Envelope tirado da caixa.')) setEscolhido('');
    },

    // retirar e devolver
    retirando,
    comecarRetirada(envelope: string | null) { setRetirando({ alvo: { envelope }, quem: eu, motivo: '' }); },
    mudarRetirada(campos: Partial<Pick<RetiradaEmAndamento, 'quem' | 'motivo'>>) { setRetirando(r => (r ? { ...r, ...campos } : r)); },
    cancelarRetirada() { setRetirando(null); },
    async confirmarRetirada() {
      const c = aberta, r = retirando;
      if (!c || !r) return;
      if (await fazer(() => repo.mudar(c.id, atual => af.retirar(atual, r.alvo, r.quem, r.motivo, agora(), eu)), r.alvo.envelope ? 'Retirada do envelope registrada.' : 'Retirada da caixa registrada.')) setRetirando(null);
    },
    async devolver(caixa: string, envelope: string | null) {
      await fazer(() => repo.mudar(caixa, atual => af.devolver(atual, { envelope }, eu, agora())), envelope ? 'Envelope de volta na caixa.' : 'Caixa de volta no lugar.');
    },

    // a volta para o cliente e apagar
    /** registra que a caixa voltou para o cliente, com quem recebeu */
    async confirmarDevolucao() {
      const d = devolvendo;
      const c = d ? caixas.find(x => x.id === d.caixa) : null;
      if (!d || !c || !d.para.trim()) return;
      // sem volta: nenhuma tela desfaz a entrega; em vermelho, o foco nasce no × e o Enter repetido não confirma (23/12/2026)
      const sim = await modal<boolean>({ icone: 'alert', titulo: 'Entregar ao cliente a caixa ' + af.rotuloDaCaixa(c) + '?', texto: c.nome + '. Quem recebeu: ' + d.para.trim() + '. Depois de registrar a entrega, não dá mais para mexer na caixa.',
        botoes: [{ rotulo: 'Voltar', valor: false, variante: 'btn-outline' }, { rotulo: 'Entregue', valor: true, variante: 'btn-danger' }] });
      if (!sim) return;
      if (await fazer(() => repo.mudar(d.caixa, atual => af.devolverAoCliente(atual, eu, d.para, formatos.diaEmBrasilia(), agora())), 'Caixa registrada como entregue ao cliente.')) setDevolvendo(null);
    },
    async apagar(c: af.Caixa) {
      const sim = await modal<boolean>({ icone: 'alert', titulo: 'Excluir a caixa ' + af.rotuloDaCaixa(c) + '?', texto: 'Só a caixa vazia (criada por engano) pode ser excluída.',
        botoes: [{ rotulo: 'Voltar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }] });
      if (!sim) return;
      if (await fazer(() => repo.excluir(c.id), 'Caixa excluída.')) mudarParams(p => { p.delete('caixa'); p.delete('envelope'); }, true);
    },

    // o formulário da caixa
    form, editando, empresasAchadas, problemaDoForm,
    /** a prateleira e a fileira do local do formulário (null: texto livre) */
    lugarDoForm: form ? (form.prateleira != null || form.fileira != null ? { prateleira: form.prateleira, fileira: form.fileira } : af.lerLugar(form.local)) : null,
    lugaresPossiveis: { prateleiras: Array.from({ length: af.PRATELEIRAS_PADRAO }, (_, i) => i + 1), fileiras: Array.from({ length: af.FILEIRAS_PADRAO }, (_, i) => i + 1) },
    /** escolheu a prateleira ou a fileira: com as duas, o local vira 'Prateleira 3 · Fileira 2'; com uma só, espera a outra */
    escolherLugar(l: Partial<af.Lugar>) {
      setForm(f => {
        if (!f) return f;
        const { prateleira, fileira } = { ...(af.lerLugar(f.local) || { prateleira: f.prateleira, fileira: f.fileira }), ...l };
        return prateleira != null && fileira != null ? { ...f, local: af.rotuloDoLugar({ prateleira, fileira }), prateleira: null, fileira: null } : { ...f, prateleira, fileira };
      });
    },
    /** a caixa nova, já no lugar da fileira que está na tela (o QR dela); com uma empresa já escolhida (o botão dentro de outra caixa), o próximo código dela */
    novaCaixa(base?: Pick<af.Caixa, 'codigo' | 'nome' | 'tipo' | 'departamento' | 'ano' | 'local'>) {
      const ano = base?.ano ?? anoDeHoje();
      const departamento = base?.departamento ?? 'Fiscal';
      const numero = base ? af.proximoNumero(caixas, base.codigo, ano, departamento) : 1;
      const lugar = af.lerLugar(localNoEndereco);
      abrirForm({
        codigo: base?.codigo ?? null, nome: base?.nome ?? '', empresaTexto: base ? base.codigo + ' — ' + base.nome : '', tipo: base?.tipo ?? '', tipoManual: false,
        departamento, ano, numero,
        arquivadaEm: formatos.diaEmBrasilia(), arquivadaTexto: dataBr(formatos.diaEmBrasilia()), local: base?.local ?? (lugar ? af.rotuloDoLugar(lugar) : localNoEndereco), observacoes: '',
        comOsMeses: vemComOsMeses(numero), mesesManual: false, prateleira: null, fileira: null,
      }, null);
    },
    editarCaixa(c: af.Caixa) {
      abrirForm({ codigo: c.codigo, nome: c.nome, empresaTexto: c.codigo + ' — ' + c.nome, tipo: c.tipo, tipoManual: true, departamento: c.departamento, ano: c.ano, numero: c.numero, arquivadaEm: c.arquivadaEm, arquivadaTexto: dataBr(c.arquivadaEm), local: c.local, observacoes: c.observacoes, comOsMeses: false, mesesManual: true, prateleira: null, fileira: null }, c.id);
    },
    fecharForm,
    /** o Esc e o clique fora: com alguma coisa mudada, pergunta antes (23/12/2026: apagavam o que foi digitado) */
    async tentarFecharForm() {
      if (perguntando.current) return;
      if (form && formAoAbrir && PREENCHIDOS.some(k => form[k] !== formAoAbrir[k])) {
        perguntando.current = true;
        try {
          const ok = await modal<boolean>({ icone: 'alert', titulo: 'Descartar as mudanças?', texto: editando ? 'O que você mudou nesta caixa não foi salvo.' : 'A caixa nova ainda não foi criada.',
            botoes: [{ rotulo: 'Continuar editando', valor: false, variante: 'btn-outline' }, { rotulo: 'Descartar', valor: true, variante: 'btn-primary' }] });
          if (!ok) return;
        } finally { perguntando.current = false; }
      }
      fecharForm();
    },
    mudarForm(campos: Partial<FormDaCaixa>) {
      setForm(f => {
        if (!f) return f;
        let n = { ...f, ...campos };
        if ('empresaTexto' in campos) { n.codigo = null; n.nome = ''; if (!n.tipoManual) n.tipo = ''; }
        if ('tipo' in campos) n.tipoManual = true;
        if ('comOsMeses' in campos) n.mesesManual = true;
        // o lugar escrito à mão vale no lugar da prateleira escolhida pela metade
        if ('local' in campos) { n.prateleira = null; n.fileira = null; }
        // a data digitada: completa ('dd/mm/aaaa') vira 'aaaa-mm-dd'; pela metade, fica sem data (o formulário avisa)
        if ('arquivadaTexto' in campos) { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(n.arquivadaTexto); n.arquivadaEm = m ? m[3] + '-' + m[2] + '-' + m[1] : ''; }
        // a empresa, o ano ou o departamento mudaram: o tipo segue o departamento e o código vai para o próximo livre
        if (!editando && ('departamento' in campos || 'ano' in campos)) n = comNumeroLivre(n);
        if (!n.tipoManual && n.codigo != null) n.tipo = tipoDa(lista.find(e => e.codigo === n.codigo)?.regime || '', n.departamento);
        return n;
      });
    },
    escolherEmpresa(e: EmpresaDoArquivo) {
      setForm(f => (f ? comEmpresa(f, e) : f));
    },
    /** o Enter no campo da empresa: escolhe quando o texto aponta uma só */
    empresaPeloEnter() {
      const alvo = form ? empresas.empresaDoEnter(lista, form.empresaTexto) : null;
      if (alvo === null) return;
      if (alvo === 'varias') { toast('Mais de uma empresa com isso — escolha na lista.'); return; }
      if (alvo === 'nenhuma') { toast('Nenhuma empresa com esse código ou nome.'); return; }
      setForm(f => (f ? comEmpresa(f, alvo) : f));
    },
    async salvarForm() {
      const f = form;
      if (!f || problemaDoForm) { if (problemaDoForm) toast(problemaDoForm); return; }
      const quando = agora();
      if (editando) {
        const id = editando;
        // só o que a pessoa mudou aqui: o resto fica como está no banco (outra pessoa pode ter trocado o lugar)
        const antes = formAoAbrir || f;
        if (await fazer(() => repo.mudar(id, noEscritorio(atual => ({ caixa: af.montarCaixa({ ...f, ...af.camposDaEdicao(antes, f, atual) }, eu, quando, atual), problema: '' }))), 'Caixa salva.')) fecharForm();
        return;
      }
      let c = af.montarCaixa(f, eu, quando);
      const meses = f.comOsMeses && f.ano != null ? MESES_DO_ANO.map((_, i) => f.ano + '-' + String(i + 1).padStart(2, '0')) : [];
      if (meses.length) c = af.adicionarEnvelopes(c, meses, c.departamento, '', eu, quando).caixa;
      if (await fazer(() => repo.criar(c), 'Caixa ' + af.codigoDaCaixa(c.numero) + ' criada.')) {
        fecharForm();
        // o que estava tocado ou sendo retirado era da caixa de antes
        setEscolhido(null); setObsNova(''); setRetirando(null);
        // criada de dentro de outra caixa, toma o lugar dela no histórico: o voltar não reabre a de antes
        mudarParams(p => { p.set('caixa', c.id); p.delete('envelope'); }, !!idAberta);
        await confirmarImpressos(c, meses, quando);
      }
    },

    // o envelope lido pelo QR
    // com erro na leitura só vale o que foi achado: "não está no arquivo" pode ser só a lista incompleta (23/12/2026)
    lido: refLida && achadoLido && (!estado.erro || achadoLido.situacao === 'guardado') ? {
      ref: refLida, achado: achadoLido, codigo: af.codigoDoEnvelope(refLida),
      // o nome da caixa (o mesmo da etiqueta); sem caixa, o do Cadastro
      empresa: achadoLido.situacao === 'guardado' ? achadoLido.caixa.nome : achadoLido.caixas[0]?.nome || (empresaLida ? empresaLida.nome : 'Empresa ' + refLida.codigo),
      /** a caixa nova que seria criada (quando não há caixa da empresa, do ano e do departamento) */
      numeroNovo: af.proximoNumero(caixas, refLida.codigo, af.anoDoEnvelope(refLida), refLida.departamento),
    } : null,
    /** o envelope lido não está na lista, mas a leitura falhou: não dá para dizer se está no arquivo */
    lidoSemResposta: refLida && !semLista && estado.erro && achadoLido?.situacao === 'solto' ? refLida : null,
    /** o QR de um envelope que não é do nads (o código não vale) */
    lidoInvalido: !!params.get('envelope-lido') && !refLida,
    /** quem imprimiu o envelope lido e quando (se ele está na fila de arquivamento) */
    impressoLido: refLida ? aguardandoPorCodigo.get(af.codigoDoEnvelope(refLida)) || null : null,
    fecharLido() { setRetirando(null); mudarParams(p => p.delete('envelope-lido'), true); },
    lugarNovo, mudarLugarNovo(campos: Partial<{ prateleira: string; fileira: string }>) { setLugarNovo(l => ({ ...l, ...campos })); },
    /** guarda o envelope lido numa caixa que já existe */
    async guardarLido(caixaId: string) {
      const ref = refLida;
      if (!ref) return;
      const quando = agora();
      const ok = await fazer(() => repo.mudar(caixaId, noEscritorio(atual => {
        const res = af.adicionarEnvelopes(atual, [ref.competencia], ref.departamento, '', eu, quando);
        return { caixa: res.caixa, problema: res.novos ? '' : 'Esse envelope já está nessa caixa.' };
      })), 'Arquivamento confirmado: envelope ' + af.rotuloDaCompetencia(ref.competencia) + ' guardado na caixa.');
      // a confirmação do arquivamento: o envelope sai da fila, com quem arquivou e quando
      if (ok) await repo.confirmarArquivamento(af.codigoDoEnvelope(ref), caixaId, eu, quando);
    },
    /** cria a caixa da empresa, do ano e do departamento do envelope lido, já com ele dentro */
    async criarCaixaDoLido() {
      const ref = refLida;
      if (!ref) return;
      const ano = af.anoDoEnvelope(ref);
      const numero = af.proximoNumero(caixas, ref.codigo, ano, ref.departamento);
      const p = Number(lugarNovo.prateleira), fi = Number(lugarNovo.fileira);
      const falta = faltaNoLugar(p > 0, fi > 0);
      if (falta) { toast(falta); return; }
      const local = p > 0 && fi > 0 ? af.rotuloDoLugar({ prateleira: p, fileira: fi }) : '';
      const quando = agora();
      const rascunho: af.RascunhoDaCaixa = {
        codigo: ref.codigo, nome: empresaLida ? empresaLida.nome : 'Empresa ' + ref.codigo, tipo: tipoDa(empresaLida?.regime || '', ref.departamento),
        departamento: ref.departamento, ano, numero, arquivadaEm: formatos.diaEmBrasilia(), local, observacoes: '',
      };
      const problema = af.problemaDaCaixa(rascunho, caixas, null, anoDeHoje());
      if (problema) { toast(problema); return; }
      const c = af.adicionarEnvelopes(af.montarCaixa(rascunho, eu, quando), [ref.competencia], ref.departamento, '', eu, quando).caixa;
      if (await fazer(() => repo.criar(c), 'Arquivamento confirmado: caixa ' + af.codigoDaCaixa(numero) + ' criada, com o envelope ' + af.rotuloDaCompetencia(ref.competencia) + ' dentro.')) {
        await repo.confirmarArquivamento(af.codigoDoEnvelope(ref), c.id, eu, quando);
      }
    },
    /** retira o envelope lido (quem leva e para quê, no mesmo formulário da caixa) */
    async confirmarRetiradaDoLido() {
      const r = retirando, a = achadoLido;
      if (!r || !a || a.situacao !== 'guardado') return;
      if (await fazer(() => repo.mudar(a.caixa.id, atual => af.retirar(atual, { envelope: a.envelope.id }, r.quem, r.motivo, agora(), eu)), 'Retirada do envelope registrada.')) setRetirando(null);
    },
    /** da janela do envelope para a caixa dele (uma no lugar da outra: o voltar não reabre o envelope já resolvido) */
    abrirCaixaDoLido(caixaId: string, envelopeId: string) { fecharForm(); setEscolhido(null); setObsNova(''); setRetirando(null); mudarParams(p => { p.delete('envelope-lido'); p.set('caixa', caixaId); p.set('envelope', envelopeId); }, true); },

    // textos prontos
    rotulo: af.rotuloDaCaixa,
    codigo: af.codigoDaCaixa,
    competencia: af.rotuloDaCompetencia,
    meses: af.mesesDaCaixa,
    situacao: af.situacaoDaCaixa,
    rotuloDaSituacao: (s: af.SituacaoDaCaixa) => af.ROTULO_DA_SITUACAO[s],
    retiradaAberta: af.retiradaAberta,
    dataBr,
    /** 'ISO' → '19/11', o dia de Brasília */
    diaCurto: (iso: string) => dataBr(formatos.diaEmBrasilia(iso)).slice(0, 5),
    diasDesde: (iso: string) => af.diasDesde(iso, new Date()),
    /** 'ISO' → '19/11/2026 14:05'; só a data quando é só ela (a entrega registrada antes de 23/12/2026) */
    quando: (iso: string) => { if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return dataBr(iso); const d = new Date(iso); return isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); },
  };
}

export type VmDoArquivo = ReturnType<typeof useArquivoFisico>;
