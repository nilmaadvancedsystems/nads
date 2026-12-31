// ViewModel do Drive (a pasta do ano, pelo mapa do robô do Entregas), no jeito do Explorador de Arquivos do Windows:
// a árvore das pastas à esquerda (abre sob demanda), a barra de endereço (voltar, avançar, acima, a trilha), a lista em
// Detalhes (Nome, Data de modificação, Tipo, Tamanho; clicar no título ordena) ou em Ícones, a seleção (a caixinha de
// cada linha e a do título, Ctrl e Shift) e a barra de status. A pasta aberta fica na URL (?c=<pasta do cliente>&p=<pasta>), então o voltar do
// navegador funciona. O ano também (?a=2025; sem ele, o ano corrente): o seletor de ano lista o corrente e as outras pastas de
// ano que o robô achou no Drive; trocar de ano dentro de um cliente vai para a pasta do mesmo cliente no outro ano. Os pedidos ao robô (abrir, baixar, .zip) recomeçam o prazo a cada avanço que ele informa.
// A exibição, a árvore, a tela cheia e a ordem ficam guardadas neste navegador (localStorage; se ele recusar, vale o padrão).
import { entregas as e } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useDriveDoEntregas, useRepo } from '../../dados/repo';
import { useArquivoDoDrive } from './useArquivoDoDrive';
import { useEmpresasPermitidas } from '../empresas/andamento';

const PRAZO_MS = 90 * 1000;
const PRAZO_ZIP_MS = 3 * 60 * 1000;
const GUARDADO = 'nads.drive.explorador';

export interface PedidoNaTela { id: number; rotulo: string; texto: string; erro?: string }
export type Exibicao = 'detalhes' | 'icones';
interface Preferencias { exibicao: Exibicao; arvore: boolean; telaCheia: boolean; coluna: e.ColunaDoExplorador; desc: boolean; /** a lista separada por data */ grupos: boolean; /** o painel do arquivo ao lado da lista */ previa: boolean }

const PADRAO: Preferencias = { exibicao: 'detalhes', arvore: true, telaCheia: false, coluna: 'nome', desc: false, grupos: true, previa: true };

function lerPreferencias(): Preferencias {
  try {
    const p = JSON.parse(localStorage.getItem(GUARDADO) || '{}') as Partial<Preferencias>;
    return {
      exibicao: p.exibicao === 'icones' ? 'icones' : 'detalhes',
      arvore: p.arvore !== false,
      telaCheia: p.telaCheia === true,
      coluna: p.coluna === 'data' || p.coluna === 'tipo' || p.coluna === 'tamanho' ? p.coluna : 'nome',
      desc: p.desc === true,
      grupos: p.grupos !== false,
      previa: p.previa !== false,
    };
  } catch { return PADRAO; }
}

function guardarPreferencias(p: Preferencias) {
  try { localStorage.setItem(GUARDADO, JSON.stringify(p)); } catch { /* navegador sem armazenamento */ }
}

/** Só as pastas das empresas da pessoa (codigos: os códigos permitidos, separados por vírgula). */
function soAsPermitidas(m: e.MapaDoDrive, filtra: boolean, codigos: string): e.MapaDoDrive {
  if (!filtra) return m;
  const ok = new Set(codigos.split(','));
  return { ...m, clientes: m.clientes.filter(c => ok.has(c.codigo)) };
}

const quando = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).replace(',', '') : '');

/** naEmpresa: dentro da empresa aberta (27/10/2026: "o layout ta todo porco"), já na pasta dela: a árvore começa fechada
 * (a barra lateral da empresa já está ao lado) e abrir ou fechar ali não muda a escolha do Drive. */
export function useExploradorDoDrive({ naEmpresa = false }: { naEmpresa?: boolean } = {}) {
  const repo = useDriveDoEntregas();
  const { toast } = useRetorno();
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const [busca, setBusca] = useState('');
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [ancora, setAncora] = useState<string | null>(null);
  const [pedidos, setPedidos] = useState<PedidoNaTela[]>([]);
  // a planilha aberta no visualizador (só chega aqui depois de lida)
  const [planilha, setPlanilha] = useState<{ id: string; nome: string; dados: e.PlanilhaNoNavegador } | null>(null);
  const [pref, setPref] = useState<Preferencias>(lerPreferencias);
  const [arvoreNaEmpresa, setArvoreNaEmpresa] = useState(false);
  const comArvore = naEmpresa ? arvoreNaEmpresa : pref.arvore;
  // na árvore: o que a pessoa abriu e o que fechou (o caminho da pasta aberta já nasce aberto)
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [fechados, setFechados] = useState<Set<string>>(new Set());

  // só as pastas das empresas da pessoa (29/10/2026: "se eu não sou encarregado dela não tem porque eu ter acesso")
  const permitidas = useEmpresasPermitidas();
  const doEscritorio = useRepo().listarEmpresas();
  const codigos = permitidas.filtra ? permitidas.filtrar(doEscritorio).map(x => String(x.codigo)).join(',') : '';
  // o ano: o corrente (a raiz, sempre ouvida) ou um anterior, pelo endereço
  const raizToda = repo.mapa();
  const ano = e.anoEscolhido(params.get('a'), raizToda);
  const anos = useMemo(() => e.anosDoSeletor(raizToda), [raizToda]);
  const pastaDoAno = ano ? anos.find(x => x.nome === ano) || null : null;
  const mapaTodo = repo.mapa(ano || undefined);
  // os produtores sem cadastro não são de nenhuma empresa, então não há por quem filtrar: toda a equipe vê (o dono, 29/12/2026)
  const semCadastro = ano === e.PASTA_SEM_CADASTRO;
  const filtra = permitidas.filtra && !semCadastro;
  const mapa = useMemo(() => soAsPermitidas(mapaTodo, filtra, codigos), [mapaTodo, codigos, filtra]);
  const raiz = useMemo(() => soAsPermitidas(raizToda, permitidas.filtra, codigos), [raizToda, codigos, permitidas.filtra]);
  /** o ano escolhido ainda não tem mapa no banco (ninguém pediu ao robô) */
  const semMapa = !!ano && mapa.carregado && !mapa.mapeado && !mapa.erro;
  const nomeDoAno = e.rotuloDaPastaDoAno(ano || raiz.pastaAno?.nome || 'Drive');
  // a pasta de outra pessoa não abre nem pelo endereço (?c=)
  const pedido = params.get('c') || '';
  const cliente = pedido && (!filtra || mapa.clientes.some(x => x.id === pedido)) ? pedido : '';
  const pastaCliente = mapa.clientes.find(x => x.id === cliente) || null;
  const pasta = params.get('p') || cliente;
  const conteudo = cliente ? repo.itens(cliente) : { carregados: true, itens: [] as e.ItemDoDrive[] };
  const itens = conteudo.itens;
  const q = busca.trim();
  const buscando = cliente ? q.length >= 2 : !!q;
  // na tela inicial, "292 pdf" procura os arquivos daquele cliente (espera a pessoa parar de digitar para ler o índice dele)
  const [parada, setParada] = useState('');
  useEffect(() => { const t = setTimeout(() => setParada(q), 400); return () => clearTimeout(t); }, [q]);
  const comArquivo = useMemo(() => (cliente ? null : e.clienteEArquivo(mapa.clientes, q)), [cliente, mapa.clientes, q]);
  const cabem = !!comArquivo && comArquivo.clientes.length <= e.MAX_CLIENTES_NA_BUSCA;
  const lidos = comArquivo && cabem && parada === q ? comArquivo.clientes.map(c => ({ c, ...repo.itens(c.id) })) : [];
  const procurando = cabem && (!lidos.length || lidos.some(x => !x.carregados));
  // sempre do mesmo tamanho: entra nas dependências abaixo
  const achados = Array.from({ length: e.MAX_CLIENTES_NA_BUSCA }, (_, i) => lidos[i]?.itens);

  const caminho = useMemo(() => (cliente ? e.caminhoAte(itens, pasta, cliente) : []), [cliente, itens, pasta]);
  const pastaAtual = pasta === cliente ? (pastaCliente ? { i: cliente, n: pastaCliente.nomePasta } : null) : caminho[caminho.length - 1] || null;
  // o item de cada linha e, na busca da tela inicial, de qual cliente ele é
  const porId = useMemo(() => new Map([itens, ...achados].flatMap(l => l ?? []).map(x => [x.i, x])), [itens, ...achados]); // eslint-disable-line react-hooks/exhaustive-deps
  const donoDe = (id: string) => lidos.find(x => x.itens.some(i => i.i === id))?.c.id;

  // dentro da pasta, a lista vem separada por data, como no Explorador do Windows (31/12/2026); a dos clientes fica na ordem do código
  const agrupa = !!cliente && pref.grupos;
  const hoje = new Date().toDateString();
  const { entradas, grupos } = useMemo(() => {
    const lista = comArquivo
      ? lidos.flatMap(x => e.buscarNaPasta(x.itens, x.c.id, comArquivo.arquivo).map(a => e.entradaDoItem(a.item, [x.c.nomePasta || x.c.nome, a.onde].filter(Boolean).join(' › '))))
      : !cliente
      ? e.buscarClientes(mapa.clientes, q).map(c => ({ ...e.entradaDoCliente(c), ...(semCadastro ? { tipo: 'Pasta de produtor' } : {}) }))
      : buscando ? e.buscarNaPasta(itens, pasta, q).map(a => e.entradaDoItem(a.item, a.onde))
        : e.filhosDe(itens, pasta).map(x => e.entradaDoItem(x));
    // os clientes, sempre pelo código: a tela inicial não tem colunas para ordenar
    const ordenadas = !cliente && !comArquivo ? e.ordenarEntradas(lista, 'nome', false) : e.ordenarEntradas(lista, pref.coluna, pref.desc);
    if (!agrupa) return { entradas: ordenadas, grupos: null };
    const porData = e.agruparPorData(ordenadas, new Date(), pref.coluna === 'data' && !pref.desc);
    // a ordem da tela é a mesma da seleção com o Shift
    return { entradas: porData.flatMap(g => g.itens), grupos: porData };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lidos é refeito a cada render; os itens dele (achados) só mudam quando chegam
  }, [cliente, mapa.clientes, semCadastro, q, buscando, itens, pasta, pref.coluna, pref.desc, agrupa, hoje, comArquivo, ...achados]);

  // a árvore: o caminho da pasta aberta fica aberto (ela também, como no GitHub), a não ser que a pessoa feche
  const noCaminho = useMemo(() => new Set([cliente, ...caminho.map(x => x.i)].filter(Boolean)), [cliente, caminho]);
  const estaAberto = (id: string) => !fechados.has(id) && (abertos.has(id) || noCaminho.has(id));
  const arvore = comArvore ? e.linhasDaArvore(e.buscarClientes(mapa.clientes, ''), estaAberto, c => repo.itens(c), true) : [];

  function mudarPref(p: Partial<Preferencias>) {
    setPref(atual => { const nova = { ...atual, ...p }; guardarPreferencias(nova); return nova; });
  }

  // "Abrir a pasta" de um envio arquivado: vai para o cliente e, quando as pastas dele chegarem, desce pelo caminho
  const [destino, setDestino] = useState<{ cliente: string; subpasta: string } | null>(null);
  // trocou de ano dentro de um cliente: quando o mapa do outro ano chegar, entra na pasta do mesmo código
  const [trocaDeAno, setTrocaDeAno] = useState<{ ano: string; codigo: string } | null>(null);
  useEffect(() => {
    if (!trocaDeAno || trocaDeAno.ano !== ano || !mapa.carregado) return;
    setTrocaDeAno(null);
    const c = mapa.clientes.find(x => x.codigo === trocaDeAno.codigo);
    if (c) irAgora.current(c.id);
  }, [trocaDeAno, ano, mapa]);
  // "Atualizar o mapa": o robô relê na hora (a pasta do cliente aberta, ou a pasta do ano inteira)
  const [atualizandoMapa, setAtualizandoMapa] = useState('');
  useEffect(() => {
    if (!destino || destino.cliente !== cliente || !conteudo.carregados) return;
    const alvo = e.pastaPeloCaminho(itens, cliente, destino.subpasta);
    setDestino(null);
    if (alvo !== cliente) irAgora.current(cliente, alvo);
  }, [destino, cliente, conteudo.carregados, itens]);

  // o efeito acima usa sempre o ir mais novo (sem refazer o efeito a cada render)
  const irAgora = useRef(ir);
  irAgora.current = ir;

  function ir(c: string, p?: string, noAno = ano) {
    setBusca('');
    setMarcados(new Set());
    setAncora(null);
    const novo = new URLSearchParams();
    if (noAno) novo.set('a', noAno);
    if (c) novo.set('c', c);
    if (p && p !== c) novo.set('p', p);
    setParams(novo);
  }

  /** Entra na pasta da linha (na raiz, a pasta do cliente); o arquivo quem abre é a tela (a aba nasce no clique). */
  function entrar(id: string) {
    const dono = donoDe(id);
    if (dono) ir(dono, id);
    else if (!cliente) ir(id);
    else ir(cliente, id);
  }

  /** Clique numa linha: só ela; com Ctrl, junta/tira; com Shift, do último clicado até ela. */
  function selecionar(id: string, modo: { ctrl?: boolean; shift?: boolean } = {}) {
    if (modo.shift && ancora) {
      const ids = entradas.map(x => x.id);
      const [a, b] = [ids.indexOf(ancora), ids.indexOf(id)].sort((x, y) => x - y);
      if (a >= 0) { setMarcados(new Set(ids.slice(a, b + 1))); return; }
    }
    setAncora(id);
    if (modo.ctrl) setMarcados(m => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    else setMarcados(new Set([id]));
  }

  /** Pede ao robô e devolve o link quando ele terminar (ou o motivo de não ter dado). */
  function pedirLink(pedido: e.PedidoAoDrive, rotulo: string): Promise<string> {
    const id = Date.now() + Math.random();
    const zip = pedido.modo === 'zip';
    setPedidos(l => [...l, { id, rotulo, texto: (zip ? 'Preparando o .zip de ' : 'Buscando ') + rotulo + '…' }]);
    const tirar = () => setPedidos(l => l.filter(x => x.id !== id));
    return new Promise((resolver, recusar) => {
      let prazo: ReturnType<typeof setTimeout>;
      const relogio = () => {
        clearTimeout(prazo);
        prazo = setTimeout(() => { parar(); tirar(); recusar(new Error('o robô não respondeu a tempo. Confira se ele está online e tente de novo')); }, zip ? PRAZO_ZIP_MS : PRAZO_MS);
      };
      relogio();
      let ultimo = '';
      const parar = repo.pedir(pedido, a => {
        if (a.progresso && a.progresso !== ultimo) {
          ultimo = a.progresso;
          setPedidos(l => l.map(x => (x.id === id ? { ...x, texto: (zip ? 'Preparando o .zip de ' : 'Buscando ') + rotulo + ': ' + a.progresso } : x)));
          relogio();
        }
        if (a.status === 'pronto' && a.url) { clearTimeout(prazo); parar(); tirar(); resolver(a.url); }
        else if (a.status === 'erro') { clearTimeout(prazo); parar(); tirar(); recusar(new Error(a.erro || 'erro do robô')); }
      });
    });
  }

  // o arquivo aberto aqui dentro (31/12/2026)
  const visor = useArquivoDoDrive({ ler: it => repo.lerArquivo(it), link: it => pedirLink({ modo: 'abrir', fileId: it.i, nome: it.n }, '"' + it.n + '"') });

  // o que se clicou por último: a planilha e o arquivo dividem o painel (e a janela), e só um fica aberto
  const clicado = useRef('');
  const [abrindo, setAbrindo] = useState('');
  function fecharPrevia() { clicado.current = ''; setAbrindo(''); visor.fechar(); setPlanilha(null); }
  // trocou de pasta: o arquivo aberto era da outra
  const fecharAgora = useRef(fecharPrevia);
  fecharAgora.current = fecharPrevia;
  useEffect(() => { fecharAgora.current(); }, [cliente, pasta]);

  const falhou = (oque: string) => (err: Error): never => { toast('Não consegui ' + oque + ': ' + err.message + '.'); throw err; };

  const selecionadas = entradas.filter(x => marcados.has(x.id));
  const bytesMarcados = selecionadas.reduce((t, x) => t + (x.pasta ? 0 : x.bytes), 0);
  const acima = !cliente ? null : pasta === cliente ? { c: '', p: '' } : { c: cliente, p: caminho.length >= 2 ? caminho[caminho.length - 2].i : cliente };

  return {
    exemplos: repo.exemplos,
    carregando: !mapa.carregado || (!!cliente && !conteudo.carregados),
    erro: mapa.erro ? 'Não consegui ler o mapa do Drive (' + mapa.erro + '). Ele é do robô do Entregas; confira se sua conta é do contábil.' : '',
    ano: nomeDoAno,
    /** o seletor de ano: os anos (do mais novo ao mais velho) e qual está escolhido */
    anos: anos.map(x => ({ nome: x.nome, rotulo: e.rotuloDaPastaDoAno(x.nome), marcado: x.nome === (ano || raiz.pastaAno?.nome) })),
    /** a pasta aberta é a dos produtores que não estão no Cadastro */
    semCadastro,
    /** troca de ano (dentro de um cliente, vai para a pasta dele no outro ano, se houver) */
    escolherAno(nome: string) {
      const novo = nome === raiz.pastaAno?.nome ? '' : nome;
      if (novo === ano) { ir('', undefined, novo); return; }
      setTrocaDeAno(pastaCliente?.codigo ? { ano: novo, codigo: pastaCliente.codigo } : null);
      ir('', undefined, novo);
    },
    /** um ano anterior que ainda não tem mapa: a tela oferece pedir ao robô (atualizarMapa) */
    semMapa,
    naRaiz: !cliente,
    /** a trilha da barra de endereço, depois do ano */
    trilha: [
      ...(pastaCliente ? [{ c: cliente, p: '', nome: pastaCliente.nomePasta }] : []),
      ...caminho.map(x => ({ c: cliente, p: x.i, nome: x.n })),
    ],
    busca, setBusca,
    buscando,
    /** a lista vazia da busca: clientes demais ou como procurar um arquivo */
    procurando,
    avisoDaBusca: comArquivo && !cabem ? comArquivo.clientes.length + ' clientes com esse nome. Escreva mais do nome ou o código.'
      : !cliente && !comArquivo ? 'Para achar um arquivo, escreva o cliente e o tipo ou o nome: 292 pdf' : '',
    placeholderBusca: 'Pesquisar em ' + (pastaAtual?.n || nomeDoAno),

    // lista
    entradas,
    /** a lista separada por data; null = corrida */
    grupos,
    agrupado: pref.grupos,
    alternarGrupos: () => mudarPref({ grupos: !pref.grupos }),
    exibicao: pref.exibicao,
    mudarExibicao: (x: Exibicao) => mudarPref({ exibicao: x }),
    coluna: pref.coluna,
    desc: pref.desc,
    ordenarPor: (c: e.ColunaDoExplorador) => mudarPref(pref.coluna === c ? { desc: !pref.desc } : { coluna: c, desc: c === 'data' }),
    mudarSentido: (desc: boolean) => mudarPref({ desc }),
    quando,
    tamanho: e.tamanhoLegivel,

    /** a pasta de cliente aberta (o "Enviar para o Claudio Secretário" começa nela) */
    pastaCliente,
    /** botão direito numa linha: se ela não está na seleção, a seleção passa a ser só ela (como no Windows) */
    selecionarParaMenu(id: string) {
      if (marcados.has(id)) return;
      setMarcados(new Set([id]));
      setAncora(id);
    },

    // seleção
    marcados: selecionadas,
    estaMarcado: (id: string) => marcados.has(id),
    selecionar,
    selecionarTodos: () => setMarcados(new Set(entradas.map(x => x.id))),
    /** a caixinha do título: todos marcados, alguns (o traço) ou nenhum; o clique marca todos ou tira todos */
    todosMarcados: entradas.length > 0 && selecionadas.length === entradas.length,
    algunsMarcados: selecionadas.length > 0 && selecionadas.length < entradas.length,
    alternarTodos: () => { setMarcados(selecionadas.length === entradas.length ? new Set() : new Set(entradas.map(x => x.id))); setAncora(null); },
    limparSelecao: () => { setMarcados(new Set()); setAncora(null); },
    tamanhoMarcado: e.tamanhoLegivel(bytesMarcados),

    // navegação
    entrar,
    irPara: (c: string, p?: string) => ir(c, p),
    irParaRaiz: () => ir(''),
    atualizandoMapa,
    /** o que o botão ⟳ relê: a pasta do cliente aberta, ou tudo */
    dicaDoAtualizar: cliente ? 'Atualizar o mapa desta pasta (o robô relê agora, em segundos)' : 'Atualizar o mapa da pasta ' + nomeDoAno + ' inteira (o robô relê agora, cerca de 1 minuto)' + (mapa.atualizadoEm ? '. O de agora é de ' + quando(mapa.atualizadoEm) : ''),
    atualizarMapa() {
      if (atualizandoMapa) return;
      // num ano anterior, a pasta inteira é a pasta daquele ano (o robô reconhece pelo id dela)
      const alvo = cliente || (ano ? pastaDoAno?.id || '' : '');
      if (ano && !alvo) { toast('Não achei a pasta ' + nomeDoAno + ' no Drive.'); return; }
      const rotulo = pastaCliente ? 'a pasta ' + pastaCliente.nomePasta : 'a pasta ' + nomeDoAno + ' inteira';
      setAtualizandoMapa('Pedindo ao robô para reler ' + rotulo + '…');
      let parar = () => {};
      const prazo = setTimeout(() => {
        parar();
        setAtualizandoMapa('');
        toast('O robô não respondeu a tempo. Confira se ele está ligado (Cadastro › Configurações › Saúde do robô).');
      }, (cliente ? 3 : 8) * 60 * 1000);
      parar = repo.atualizarMapa(alvo, a => {
        if (a.status === 'atualizando') setAtualizandoMapa('O robô está relendo ' + rotulo + '…');
        else if (a.status === 'pronto' || a.status === 'erro') {
          clearTimeout(prazo);
          parar();
          setAtualizandoMapa('');
          toast(a.status === 'erro' ? 'Não consegui atualizar o mapa: ' + (a.erro || 'erro do robô') + '.'
            : 'Mapa atualizado: ' + (a.pastas === 1 ? '' : (a.pastas || 0) + ' pastas, ') + (a.arquivos || 0).toLocaleString('pt-BR') + ' arquivos.');
        }
      });
    },
    /** abre a pasta onde o arquivamento pôs o arquivo (pelo código do cliente e o caminho dentro dele) */
    abrirDestino(codigo: string, subpasta: string): boolean {
      // o arquivamento grava no ano corrente
      const c = raiz.clientes.find(x => x.codigo === codigo);
      if (!c) { toast('Não achei a pasta do cliente ' + codigo + ' no mapa do Drive.'); return false; }
      setDestino({ cliente: c.id, subpasta });
      setTrocaDeAno(null);
      ir(c.id, undefined, '');
      return true;
    },
    podeSubir: !!acima,
    subir: () => { if (acima) ir(acima.c, acima.p); },
    voltar: () => { void navegar(-1); },
    avancar: () => { void navegar(1); },

    // árvore
    mostrarArvore: comArvore,
    alternarArvore: () => (naEmpresa ? setArvoreNaEmpresa(a => !a) : mudarPref({ arvore: !pref.arvore })),
    /** o Explorador ocupando a tela inteira (sem o cabeçalho e as laterais do nads) */
    telaCheia: pref.telaCheia,
    alternarTelaCheia: () => mudarPref({ telaCheia: !pref.telaCheia }),
    arvore,
    naPasta: (id: string) => id === pasta,
    alternarNo(id: string) {
      const aberto = estaAberto(id);
      setAbertos(s => { const n = new Set(s); if (aberto) n.delete(id); else n.add(id); return n; });
      setFechados(s => { const n = new Set(s); if (aberto) n.add(id); else n.delete(id); return n; });
    },
    abrirNo: (no: e.NoDaArvore) => ir(no.cliente, no.id),

    // pedidos ao robô
    pedidos,
    planilha,
    /** o arquivo aberto (no painel ou na janela) e o que ainda está vindo */
    abertoId: planilha?.id ?? visor.aberto?.id ?? '',
    abrindo,
    fecharPrevia,
    mostrarPrevia: pref.previa,
    alternarPrevia: () => mudarPref({ previa: !pref.previa }),
    /** a planilha abre aqui, no visualizador (Vitor, 09/11/2026); maior que o robô entrega pelo banco, vai pelo link */
    podeVerPlanilha(id: string): boolean {
      const it = porId.get(id);
      return !!it && e.ehPlanilha(it.n) && (it.s ?? 0) <= e.MAIOR_PLANILHA_BYTES;
    },
    async verPlanilha(id: string): Promise<void> {
      const it = porId.get(id);
      if (!it) return;
      clicado.current = id;
      setAbrindo(id);
      try {
        const dados = await e.lerPlanilhaNoNavegador(it.n, await repo.lerArquivo(it));
        if (clicado.current !== id) return;
        if (!dados.abas.length) throw new Error('a planilha não tem nenhuma aba visível');
        visor.fechar();
        setPlanilha({ id: it.i, nome: it.n, dados });
      } catch (err) {
        if (clicado.current === id) toast('Não consegui abrir "' + it.n + '": ' + (err as Error).message + '.');
      } finally { setAbrindo(x => (x === id ? '' : x)); }
    },
    /** o arquivo aberto: o PDF, a imagem, o texto; o que não tem prévia, só com o Baixar */
    arquivo: visor.aberto,
    async verArquivo(id: string): Promise<void> {
      const it = porId.get(id);
      if (!it) return;
      clicado.current = id;
      setAbrindo(id);
      try {
        await visor.ver(it);
        if (clicado.current === id) setPlanilha(null);
      } catch (err) { if (clicado.current === id) toast('Não consegui abrir "' + it.n + '": ' + (err as Error).message + '.'); }
      finally { setAbrindo(x => (x === id ? '' : x)); }
    },
    /** o Baixar do visualizador */
    baixarArquivo(id: string): Promise<string> {
      const it = porId.get(id);
      if (!it) return Promise.reject(new Error('arquivo não encontrado'));
      return pedirLink({ modo: 'baixar', fileId: it.i, nome: it.n }, '"' + it.n + '"').catch(falhou('baixar "' + it.n + '"'));
    },
    /**
     * Os downloads da seleção, como no Explorador (30/10/2026: "podendo selecionar vários e baixar"): os arquivos num
     * só (um arquivo vem como é; vários, num .zip) e cada pasta marcada no .zip dela. aoChegar recebe cada link pronto.
     */
    baixarMarcados(aoChegar: (url: string) => void): Promise<void> {
      const pastas = selecionadas.filter(x => x.pasta);
      const arquivos = selecionadas.filter(x => !x.pasta).map(x => porId.get(x.id)).filter((x): x is e.ItemDoDrive => !!x);
      const links: Promise<string>[] = pastas.map(p => pedirLink(e.pedidoDaPasta({ i: p.id, n: p.nome }), 'a pasta "' + p.nome + '"').catch(falhou('juntar a pasta "' + p.nome + '"')));
      if (arquivos.length === 1) links.push(pedirLink({ modo: 'baixar', fileId: arquivos[0].i, nome: arquivos[0].n }, '"' + arquivos[0].n + '"').catch(falhou('baixar')));
      const pedido = arquivos.length > 1 ? e.pedidoDeZip(arquivos, (pastaAtual?.n || 'arquivos') + '.zip') : null;
      if (pedido) {
        if (arquivos.length > e.MAX_NO_ZIP) toast('Só os ' + e.MAX_NO_ZIP + ' primeiros vão no .zip.');
        links.push(pedirLink(pedido, arquivos.length + ' arquivos').catch(falhou('juntar os arquivos')));
      }
      return Promise.allSettled(links.map(l => l.then(aoChegar))).then(() => undefined);
    },
    /** o link do .zip da pasta aberta */
    podeBaixarPasta: !!cliente && !!pastaAtual,
    linkDaPasta(): Promise<string> {
      if (!pastaAtual) return Promise.reject(new Error('sem pasta'));
      return pedirLink(e.pedidoDaPasta(pastaAtual), 'a pasta "' + pastaAtual.n + '"').catch(falhou('juntar a pasta'));
    },
  };
}

export type VmDrive = ReturnType<typeof useExploradorDoDrive>;
