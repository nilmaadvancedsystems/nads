// ViewModel do "Conferir papéis" do LCDPR (09/12/2026: "quero que suba para o nads e confronte as notas la"; "tem notas que
// nao tem nada e tem no boleto"). O PDF que a impressora digitalizou (ou as fotos) é desenhado aqui no navegador, página por
// página (o código de barras e o texto do PDF: desenharPaginas), lido e confrontado com as notas dos meses do LCDPR
// (lcdpr.confrontarPapeis). A nota que bate abre com a página ao lado e o banco e o dia para marcar (o mesmo do "Bipar
// notas", que grava); o papel sem nota no SIEG abre o lançamento à mão já com o valor, o número e o CNPJ lidos. Os papéis
// lidos ficam só nesta janela: o que vale é o que for gravado nos meses.
// O banco e o dia escritos à mão (10/12/2026: "ele nao ta lendo nem data nem o banco escrito"): o OCR do navegador não lê
// letra de caneta, então cada página lida também vai para o Claude do PC do escritório (repo.lerAMao), 3 por vez; a
// resposta preenche o banco e o dia (lcdpr.anotacaoDoDocumento, contaDaAnotacao, dataDaAnotacao). Na mesma resposta vêm os
// dados impressos (a chave, o CNPJ, o valor), que valem mais que os do OCR (lcdpr.completarPagina).
// (11/12/2026: "essa parte ta muito lenta") A página vai para o Claude assim que é desenhada, e entra na lista com o que
// chegar primeiro. O OCR do navegador (11 s por página) é a reserva: lê do fim para o começo, o que o Claude ainda não leu;
// várias ao mesmo tempo enquanto o Claude não responde, uma só depois que ele responde.
import { formatos, lcdpr } from '@nads/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { criarLeitoresDeOcr, desenharPaginas, maisLeitoresDeOcr, type LeitoresDeOcr, type PaginaDesenhada } from '../../../../../comum/ocr';
import { SEM_O_PC } from '../../../dados/lcdpr';
import { useLcdpr } from '../../../dados/repo';
import { useBiparNotas } from './useBiparNotas';
import { hojeIso } from './useFolhaDoLcdpr';
import { useRegrasDoLcdpr } from './useRegrasDoLcdpr';
import { lembrarContasDe, useSessaoDoLcdpr } from './useSessaoDoLcdpr';

/** quantos meses para trás as notas são procuradas (além dos abertos e dos meses lidos nas folhas): o ano (o papel do produtor chega com meses de atraso) */
const MESES_DA_BUSCA = 12;
/** quantas páginas esperam o Claude do PC ao mesmo tempo (ele lê 3: a quarta já está lá quando uma termina) */
const LEITURAS_JUNTAS = 4;
/** o intervalo entre dois pedidos: o disjuntor de gravação para a coleção com mais de 60 documentos novos num minuto */
const ENTRE_PEDIDOS_MS = 1100;
/** quantas páginas desenhadas esperam ser lidas, no máximo: o desenho anda junto com a leitura, sem ocupar a tela de uma vez */
const DESENHADAS_A_FRENTE = 6;
/** os papéis em que o Claude já diz tudo o que o confronto usa (do MDF-e, as chaves que ele leva só vêm do OCR) */
const claudeBasta = (i: lcdpr.ImpressoDoPapel | null | undefined) => !!i && i.tipo !== 'MDF-e' && i.tipo !== 'Outro' && !!(i.chave || i.cnpj || i.linha);

/** O que está escrito à mão em cada página: lendo, lida (a anotação, ou null sem nada), ou o erro. */
type LeituraAMao = { estado: 'esperando' } | { estado: 'lida'; anotacao: lcdpr.AnotacaoDoPapel | null; impresso: lcdpr.ImpressoDoPapel | null } | { estado: 'erro'; erro: string };
const chaveDaPagina = (p: { arquivo: string; pagina: number }) => p.arquivo + '#' + p.pagina;
const primeiraPagina = (d: lcdpr.DocumentoDoPapel) => chaveDaPagina(d.paginas[0] || d.boletos[0]);

export const ACEITA_PAPEIS = '.pdf,.jpg,.jpeg,.png';

/** Uma página lida, com a imagem para mostrar. */
/** lida: o OCR (ou o texto do PDF) já passou por ela; sem isso, ela só aparece quando o Claude ler. */
export type PaginaComImagem = lcdpr.PaginaLida & { imagem: string; lida: boolean };

/** Uma página esperando o OCR. */
interface ParaOcr { chave: string; arquivo: string; pagina: number; codigos: string[]; imagem: string; desenho: NonNullable<PaginaDesenhada['paraOcr']> }

const ROTULO: Record<lcdpr.SituacaoDoPapel, string> = {
  bate: 'Falta marcar o pagamento',
  foraDoSieg: 'O mês não foi puxado do SIEG',
  soNoPapel: 'Só no papel: lançar à mão',
  semLeitura: 'Não deu para ler: passe de novo',
  marcada: 'Já marcadas',
};
const ORDEM: readonly lcdpr.SituacaoDoPapel[] = ['bate', 'foraDoSieg', 'soNoPapel', 'semLeitura', 'marcada'];

const valorEmTexto = (v: number) => (v > 0 ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');

export function useConferirPapeis() {
  const s = useSessaoDoLcdpr();
  const repo = useLcdpr();
  const r = useRegrasDoLcdpr();
  const regras = r;
  const video = useRef<HTMLVideoElement>(null);
  const bipar = useBiparNotas(video, true, true);
  /** as páginas como o OCR do navegador leu; `paginas` (abaixo) tem o que o Claude leu na frente */
  const [paginasDoOcr, setPaginas] = useState<PaginaComImagem[]>([]);
  const [lendo, setLendo] = useState<{ arquivo: string; feitas: number; total: number } | null>(null);
  const [erro, setErro] = useState('');
  const [escolhido, setEscolhido] = useState<{ id: string; pagina: string } | null>(null);
  const [manual, setManual] = useState<Partial<lcdpr.RascunhoDoLancamento> | null>(null);
  /** os documentos que não são do LCDPR (o aluguel, a conta de casa): saem da lista desta janela */
  const [fora, setFora] = useState<ReadonlySet<string>>(() => new Set());
  const fechado = useRef(false);
  const imagens = useRef<string[]>([]);
  const [aMao, setAMao] = useState<ReadonlyMap<string, LeituraAMao>>(() => new Map());
  /** as páginas que ainda vão para o Claude do PC (a imagem e de onde é) */
  const filaAMao = useRef<{ chave: string; arquivo: string; pagina: number; imagem: Blob }[]>([]);
  const lendoAMao = useRef(0);
  /** as imagens grandes das páginas, para o "Tentar de novo" mandar a mesma */
  const grandes = useRef(new Map<string, Blob>());
  /** o PC não respondeu: para de mandar (o "Tentar de novo" manda de novo) */
  const semPc = useRef(false);
  const [avisoAMao, setAvisoAMao] = useState('');
  /** o que o Claude leu impresso em cada página (o OCR pula a que ele já resolveu) */
  const doClaude = useRef(new Map<string, lcdpr.ImpressoDoPapel>());
  const ultimoPedido = useRef(0);
  const esperaDoPedido = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** as páginas esperando o OCR, e os leitores dele */
  const filaDoOcr = useRef<ParaOcr[]>([]);
  const noOcr = useRef(0);
  const leitores = useRef<LeitoresDeOcr | null>(null);
  /** as páginas que alguém já leu (o Claude respondeu, ou deu erro, ou o OCR passou) e quem espera para desenhar a próxima */
  const resolvidas = useRef(new Set<string>());
  const desenhadas = useRef(new Set<string>());
  const esperandoLeitura = useRef<(() => void)[]>([]);
  const resolveu = (chave: string) => {
    resolvidas.current.add(chave);
    const quem = esperandoLeitura.current;
    esperandoLeitura.current = [];
    quem.forEach(f => f());
  };
  /** espera até haver menos de DESENHADAS_A_FRENTE páginas desenhadas que ninguém leu */
  const vezDeDesenhar = async () => {
    const faltam = () => [...desenhadas.current].filter(c => !resolvidas.current.has(c)).length;
    while (!fechado.current && faltam() >= DESENHADAS_A_FRENTE) await new Promise<void>(ok => esperandoLeitura.current.push(ok));
  };
  useEffect(() => {
    // (o React monta duas vezes no desenvolvimento: a volta liga de novo)
    fechado.current = false;
    return () => {
      fechado.current = true;
      imagens.current.forEach(u => URL.revokeObjectURL(u));
      imagens.current = [];
      filaDoOcr.current = [];
      leitores.current?.fechar();
      leitores.current = null;
      if (esperaDoPedido.current) { clearTimeout(esperaDoPedido.current); esperaDoPedido.current = null; }
      // quem esperava para desenhar sai (o desenho vê o fechado e para)
      esperandoLeitura.current.forEach(f => f());
      esperandoLeitura.current = [];
    };
  }, []);

  // ---------- o que está escrito à mão (o Claude do PC) ----------
  function andarAMao() {
    if (empresa == null) return;
    while (!semPc.current && lendoAMao.current < LEITURAS_JUNTAS && filaAMao.current.length) {
      const falta = ultimoPedido.current + ENTRE_PEDIDOS_MS - Date.now();
      if (falta > 0) {
        esperaDoPedido.current ??= setTimeout(() => { esperaDoPedido.current = null; if (!fechado.current) andarAMao(); }, falta);
        return;
      }
      ultimoPedido.current = Date.now();
      const p = filaAMao.current.shift()!;
      lendoAMao.current++;
      repo.lerAMao(empresa, p)
        .then(saida => {
          if (fechado.current) return;
          const impresso = lcdpr.impressoDaResposta(saida);
          // (foi lida de novo enquanto esta esperava: a imagem guardada já é a da nova)
          if (grandes.current.get(p.chave) === p.imagem) grandes.current.delete(p.chave);
          if (impresso) doClaude.current.set(p.chave, impresso);
          resolveu(p.chave);
          setAMao(m => new Map(m).set(p.chave, { estado: 'lida', anotacao: lcdpr.anotacaoDaResposta(saida), impresso }));
        })
        .catch((e: unknown) => {
          const erro = e instanceof Error ? e.message : String(e);
          if (erro === SEM_O_PC) {
            // o PC está desligado: as outras também iam esperar à toa; voltam para a fila
            semPc.current = true;
            filaAMao.current.unshift(p);
            setAvisoAMao(erro);
            // sem ele, o OCR do navegador lê tudo, várias ao mesmo tempo
            if (!fechado.current) andarNoOcr();
          }
          if (!fechado.current) setAMao(m => new Map(m).set(p.chave, { estado: 'erro', erro }));
          // o PC desligado não conta como lida: quem lê é o OCR
          if (erro !== SEM_O_PC) resolveu(p.chave);
        })
        .finally(() => { lendoAMao.current--; if (!fechado.current) andarAMao(); });
    }
  }
  function mandarAMao(arquivo: string, pagina: number, imagem: Blob) {
    const chave = chaveDaPagina({ arquivo, pagina });
    grandes.current.set(chave, imagem);
    doClaude.current.delete(chave);
    filaAMao.current = filaAMao.current.filter(x => x.chave !== chave);
    filaAMao.current.push({ chave, arquivo, pagina, imagem });
    setAMao(m => new Map(m).set(chave, { estado: 'esperando' }));
    andarAMao();
  }

  // ---------- o OCR do navegador (a reserva) ----------
  function andarNoOcr() {
    // o Claude respondendo, um leitor só: o que o OCR lê quase sempre é trocado pelo que o Claude lê
    const juntas = semPc.current || !doClaude.current.size ? maisLeitoresDeOcr() : 1;
    while (noOcr.current < juntas && filaDoOcr.current.length) {
      // do fim para o começo: o Claude vem do começo
      const p = filaDoOcr.current.pop()!;
      if (claudeBasta(doClaude.current.get(p.chave))) { resolveu(p.chave); continue; }
      noOcr.current++;
      leitores.current ??= criarLeitoresDeOcr();
      leitores.current.ler(p.desenho)
        .catch(() => '')
        .then(texto => {
          if (fechado.current) return;
          const lida = lcdpr.lerPagina(texto, { arquivo: p.arquivo, pagina: p.pagina, produtor: r.config.config.cpfProdutor, codigos: p.codigos });
          setPaginas(x => x.map(y => (y.imagem === p.imagem ? { ...lida, imagem: p.imagem, lida: true } : y)));
          resolveu(p.chave);
        })
        .finally(() => { noOcr.current--; if (!fechado.current) andarNoOcr(); });
    }
  }
  // na lista, só a página que alguém já leu (o OCR, ou o Claude); as outras ainda estão sendo lidas
  const produtor = r.config.config.cpfProdutor;
  const paginas = useMemo(() => paginasDoOcr.flatMap(p => {
    const l = aMao.get(chaveDaPagina(p));
    const impresso = l?.estado === 'lida' ? l.impresso : null;
    return p.lida || impresso ? [lcdpr.completarPagina(p, impresso, produtor)] : [];
  }), [paginasDoOcr, aMao, produtor]);
  /** a anotação do documento (a da nota, ou a do boleto dela) e se ainda está lendo */
  function aMaoDo(d: lcdpr.DocumentoDoPapel) {
    const leituras = [...d.paginas, ...d.boletos].map(p => aMao.get(chaveDaPagina(p)));
    const anotacao = lcdpr.anotacaoDoDocumento(leituras.map(l => (l?.estado === 'lida' ? l.anotacao : null)));
    // a emissão do SIEG na frente da lida no papel (o OCR erra)
    const emissao = (d.lancamento ? lcdpr.dataDaNota(d.lancamento) : '') || d.emissao;
    const certa = anotacao?.certa ? anotacao : null;
    const data = certa ? lcdpr.dataDaAnotacao(certa.dia, emissao, hojeIso()) : '';
    return {
      anotacao,
      lendo: !anotacao && leituras.some(l => l?.estado === 'esperando'),
      erro: anotacao ? '' : leituras.map(l => (l?.estado === 'erro' ? l.erro : '')).find(Boolean) || '',
      // só o que o Claude leu com certeza preenche
      conta: certa ? lcdpr.contaDaAnotacao(certa.banco, bipar.contas) : '',
      data,
      /** pagou antes da emissão: acontece (a nota sai no dia seguinte), mas a pessoa confere */
      antesDaNota: !!data && !!emissao && data < emissao,
    };
  }
  /** a anotação de uma página só (o boleto de uma parcela) */
  function aMaoDaPagina(p: lcdpr.PaginaLida, emissao: string) {
    const l = aMao.get(chaveDaPagina(p));
    const a = l?.estado === 'lida' && l.anotacao?.certa ? l.anotacao : null;
    return { conta: a ? lcdpr.contaDaAnotacao(a.banco, bipar.contas) : '', data: a ? lcdpr.dataDaAnotacao(a.dia, emissao, hojeIso()) : '' };
  }

  // ---------- as notas dos meses ----------
  const empresa = s.empresa;
  const dasChaves = paginas.map(p => (p.chave ? lcdpr.partesDaChave(p.chave).mes : '')).filter(Boolean);
  // o mês de referência das contas de consumo: é onde o lançamento delas vai
  const dasContas = paginas.map(p => p.referencia).filter(Boolean);
  // o mês de emissão lido em cada folha (a nota sem a chave lida também acha o mês dela)
  const dasEmissoes = paginas.map(p => (p.emissao || '').slice(0, 7)).filter(m => /^20\d\d-\d\d$/.test(m));
  const meses = [...new Set([...s.meses, ...lcdpr.mesesAte(hojeIso().slice(0, 7), MESES_DA_BUSCA), ...dasChaves, ...dasContas, ...dasEmissoes])].sort();
  const chaveDosMeses = meses.join();
  const versao = repo.versao();
  // (o confronto com o ano inteiro só se refaz quando chega página ou muda algum mês, não a cada clique)
  const { carregando, erroDosMeses, todos } = useMemo(() => {
    const doMes = chaveDosMeses.split(',').map(c => ({ c, m: empresa != null ? repo.mes(empresa, c) : null }));
    const lancs = doMes.flatMap(x => x.m?.mes.lancamentos || []);
    // o mês "aberto" para o confronto é o que já foi puxado do SIEG (tem nota ou importação)
    const puxados = doMes.filter(x => x.m && (x.m.mes.lancamentos.length || x.m.mes.importacoes.length)).map(x => x.c);
    const semAbrir = doMes.filter(x => x.m && !x.m.carregado);
    return { carregando: semAbrir.some(x => !x.m?.erro), erroDosMeses: semAbrir.map(x => x.m?.erro).find(Boolean) || '', todos: lcdpr.confrontarPapeis(paginas, lancs, puxados) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a versão muda quando qualquer mês muda
  }, [paginas, chaveDosMeses, versao, empresa, repo]);
  const confronto = { ...todos, documentos: todos.documentos.filter(d => !fora.has(primeiraPagina(d))) };
  const deFora = todos.documentos.filter(d => fora.has(primeiraPagina(d)));
  // o id do documento muda quando o Claude lê a chave que o OCR não leu: o escolhido é o da mesma página
  const doc = (escolhido && (todos.documentos.find(d => d.id === escolhido.id) || todos.documentos.find(d => [...d.paginas, ...d.boletos].some(p => chaveDaPagina(p) === escolhido.pagina)))) || null;

  // gravou o pagamento da nota escolhida: vai para a próxima que falta
  const antes = useRef<{ id: string; situacao: lcdpr.SituacaoDoPapel; escolhido: typeof escolhido } | null>(null);
  useEffect(() => {
    const era = antes.current;
    antes.current = doc && { id: doc.id, situacao: doc.situacao, escolhido };
    // o Claude leu a chave e a nota apareceu no SIEG: abre o pagamento dela
    if (doc?.lancamento && era && doc.situacao === 'bate' && era.situacao !== 'bate' && era.situacao !== 'marcada' && era.escolhido === escolhido) { bipar.abrir(doc.lancamento.id); return; }
    if (!doc || !era || era.id !== doc.id || era.situacao !== 'bate' || doc.situacao !== 'marcada') return;
    const proxima = confronto.documentos.find(d => d.situacao === 'bate' && d.id !== doc.id);
    if (proxima) escolher(proxima.id);
  });

  function escolher(id: string | null) {
    const d = confronto.documentos.find(x => x.id === id);
    setEscolhido(d ? { id: d.id, pagina: primeiraPagina(d) } : null);
    if (d?.lancamento && d.situacao === 'bate') bipar.abrir(d.lancamento.id);
    else bipar.pular();
  }

  async function ler(arquivos: File[]) {
    setErro('');
    for (const f of arquivos) {
      if (fechado.current) return;
      const tipo = /\.pdf$/i.test(f.name) || f.type === 'application/pdf' ? 'pdf' : 'imagem';
      setLendo({ arquivo: f.name, feitas: 0, total: 0 });
      // o mesmo arquivo lido de novo substitui o de antes
      setPaginas(x => x.filter(p => p.arquivo !== f.name));
      filaDoOcr.current = filaDoOcr.current.filter(p => p.arquivo !== f.name);
      for (const c of [...desenhadas.current]) if (c.startsWith(f.name + '#')) desenhadas.current.delete(c);
      try {
        // cada página vai para o Claude assim que é desenhada: dá para ir marcando enquanto o resto lê
        await desenharPaginas(new Uint8Array(await f.arrayBuffer()), tipo, {
          aoAndar: (feitas, total) => { if (!fechado.current) setLendo({ arquivo: f.name, feitas, total }); },
          parar: () => fechado.current,
          antesDaPagina: vezDeDesenhar,
          aoDesenhar(p, i) {
            if (fechado.current) return;
            const imagem = URL.createObjectURL(p.imagem);
            imagens.current.push(imagem);
            const pagina = i + 1;
            const chave = chaveDaPagina({ arquivo: f.name, pagina });
            desenhadas.current.add(chave);
            resolvidas.current.delete(chave);
            const nova: PaginaComImagem = { ...lcdpr.lerPagina(p.texto, { arquivo: f.name, pagina, produtor, codigos: p.codigos }), imagem, lida: !p.paraOcr };
            // o PDF com texto já está lido
            if (!p.paraOcr) resolveu(chave);
            setPaginas(x => [...x, nova]);
            mandarAMao(f.name, pagina, p.imagemParaLer);
            if (p.paraOcr) {
              filaDoOcr.current.push({ chave, arquivo: f.name, pagina, codigos: p.codigos, imagem, desenho: p.paraOcr });
              andarNoOcr();
            }
          },
        });
      } catch (e) {
        setErro('Não consegui ler ' + f.name + ': ' + (e instanceof Error ? e.message : String(e)));
      }
    }
    if (!fechado.current) setLendo(null);
  }

  // ---------- o lançamento à mão do que só está no papel ----------
  const referenciaDe = (d: lcdpr.DocumentoDoPapel) => d.paginas.map(p => p.referencia).find(Boolean) || '';
  const emitenteDe = (d: lcdpr.DocumentoDoPapel) => d.paginas.map(p => p.emitente).find(Boolean) || '';
  /** a data da conta de consumo: o último dia do mês de referência (sem ele, o vencimento) */
  const dataDaConta = (d: lcdpr.DocumentoDoPapel) => lcdpr.ultimoDiaDoMes(referenciaDe(d)) || d.vencimento || d.emissao;
  /** a categoria da conta de luz (a que tem "energia" no nome, na Configuração do LCDPR) */
  const categoriaDeEnergia = r.config.categorias.find(c => /energia/i.test(c.nome))?.nome || '';
  function rascunhoDo(d: lcdpr.DocumentoDoPapel, contaCred = ''): lcdpr.RascunhoDoLancamento {
    const base: lcdpr.RascunhoDoLancamento = {
      ...lcdpr.rascunhoNovo(r.config),
      data: lcdpr.dataBr(d.tipo === 'Conta' ? dataDaConta(d) : d.vencimento || d.emissao),
      valor: valorEmTexto(d.valor),
      documento: d.chave ? lcdpr.partesDaChave(d.chave).documento : lcdpr.numeroCurto(d.numero),
      cnpj: d.documento,
      fornecedor: emitenteDe(d),
      ...(contaCred ? { contaCred } : {}),
    };
    return d.tipo === 'Conta' && categoriaDeEnergia ? lcdpr.aplicarAutomatico(base, categoriaDeEnergia, r.config) : base;
  }

  const nomeDoDoc = (d: lcdpr.DocumentoDoPapel) => d.lancamento?.fornecedor || emitenteDe(d) || (d.documento ? lcdpr.cpfCnpjFormatado(d.documento) : d.tipo === 'Outro' ? 'Página sem leitura' : d.tipo);
  const linha = (d: lcdpr.DocumentoDoPapel) => ({
    id: d.id,
    nome: nomeDoDoc(d),
    tipo: d.tipo,
    numero: d.chave ? lcdpr.partesDaChave(d.chave).documento : lcdpr.numeroCurto(d.numero),
    // (a nota dividida: o valor é o da parcela achada, não o da nota)
    valor: d.valor && !d.lancamento?.parcela ? formatos.reais(d.valor) : '',
    data: lcdpr.dataBr(d.emissao),
    paginas: [...d.paginas, ...d.boletos].map(p => p.pagina).join(', '),
    temBoleto: d.boletos.length > 0,
    pago: d.situacao === 'marcada' && d.lancamento ? (d.lancamento.parcela ? 'em parcelas, a 1ª em ' : '') + lcdpr.dataBr(d.lancamento.data) : '',
  });

  const errosAMao = paginasDoOcr.filter(p => aMao.get(chaveDaPagina(p))?.estado === 'erro').length;
  return {
    carregando,
    lendo: lendo && { ...lendo, texto: lendo.total ? 'Abrindo ' + lendo.arquivo + ': página ' + Math.min(lendo.feitas + 1, lendo.total) + ' de ' + lendo.total : 'Abrindo ' + lendo.arquivo + '…' },
    erro: erro || erroDosMeses,
    ler,
    temPaginas: paginasDoOcr.length > 0,
    /** quantas páginas ninguém leu ainda (entram na lista quando o Claude ou o OCR ler) */
    naEspera: paginasDoOcr.length - paginas.length,
    arquivos: [...new Set(paginasDoOcr.map(p => p.arquivo))],
    /** os grupos da lista, na ordem do que falta fazer */
    grupos: ORDEM.map(sit => ({ situacao: sit, titulo: ROTULO[sit], itens: confronto.documentos.filter(d => d.situacao === sit).map(linha) })).filter(g => g.itens.length),
    resumo: {
      documentos: confronto.documentos.length,
      paginas: paginasDoOcr.length,
      faltam: confronto.documentos.filter(d => d.situacao === 'bate').length,
    },
    /** os que a pessoa tirou ("Não é do LCDPR"), para pôr de volta */
    deFora: deFora.map(linha),
    soNoSieg: confronto.soNoSieg.map(l => ({ id: l.id, fornecedor: l.fornecedor, documento: l.documento, valor: formatos.reais(l.valor), data: lcdpr.dataBr(l.data) })),
    mesesParaPuxar: confronto.mesesParaPuxar.map(formatos.rot),
    /** o Claude do PC não respondeu (o PC desligado): o aviso e o tentar de novo */
    avisoAMao: avisoAMao || (errosAMao ? 'O Claude não leu ' + (errosAMao === 1 ? '1 página' : errosAMao + ' páginas') + '.' : ''),
    /** quantas páginas ainda esperam o Claude (enquanto isso, a lista é a do OCR do navegador) */
    lendoNoClaude: avisoAMao ? 0 : [...aMao.values()].filter(l => l.estado === 'esperando').length,
    tentarAMaoDeNovo() {
      semPc.current = false;
      setAvisoAMao('');
      // as que deram erro voltam para a fila (as que ainda estão nela seguem)
      const comErro = paginasDoOcr.filter(p => aMao.get(chaveDaPagina(p))?.estado === 'erro' && !filaAMao.current.some(x => x.chave === chaveDaPagina(p)));
      for (const p of comErro) { const g = grandes.current.get(chaveDaPagina(p)); if (g) mandarAMao(p.arquivo, p.pagina, g); }
      andarAMao();
    },
    escolhido: doc && {
      ...linha(doc),
      situacao: doc.situacao,
      rotulo: ROTULO[doc.situacao],
      imagens: [...doc.paginas, ...doc.boletos].map(p => ({ src: (p as PaginaComImagem).imagem, titulo: p.tipo + ' · ' + p.arquivo + ', página ' + p.pagina })),
      vencimento: doc.vencimento,
      lancamento: doc.lancamento,
      mesDaNota: doc.chave && doc.tipo !== 'Conta' ? formatos.rot(lcdpr.partesDaChave(doc.chave).mes) : '',
      /** a conta de consumo: lança com um toque, no último dia do mês de referência */
      ehConta: doc.tipo === 'Conta',
      /** as parcelas que os boletos sugerem (dois ou mais): o valor e o vencimento (o dia sugerido) */
      parcelas: doc.parcelas.map(p => ({ valor: p.valor, vencimento: p.vencimento, pagina: p.pagina.pagina, aMao: aMaoDaPagina(p.pagina, (doc.lancamento ? lcdpr.dataDaNota(doc.lancamento) : '') || doc.emissao) })),
      /** o que está escrito à mão (o Claude do PC): o texto, o banco (a conta) e o dia */
      aMao: aMaoDo(doc),
      referencia: referenciaDe(doc) ? formatos.rot(referenciaDe(doc)) : '',
      diaDaConta: dataDaConta(doc),
    },
    escolher,
    proxima() {
      const i = confronto.documentos.findIndex(d => d.id === doc?.id);
      const d = confronto.documentos.slice(i + 1).find(x => x.situacao !== 'marcada') || confronto.documentos.find(x => x.situacao !== 'marcada' && x.id !== doc?.id);
      escolher(d ? d.id : null);
    },
    bipar,
    /** o lançamento à mão já preenchido com o que foi lido */
    manual,
    lancarAMao() {
      if (!doc) return;
      // o banco e o dia escritos no papel já vão no lançamento (na conta de consumo, só o banco: o dia é o do mês dela)
      const escrito = aMaoDo(doc);
      const rasc = rascunhoDo(doc, escrito.conta);
      setManual(escrito.data && doc.tipo !== 'Conta' ? { ...rasc, data: lcdpr.dataBr(escrito.data) } : rasc);
    },
    /**
     * A conta de consumo (a luz da Cemig) lançada com um toque (o dono, 09/12/2026: o banco é o escrito na conta; a data, o
     * mês de referência): a categoria de energia, o valor, o número e o CNPJ lidos. Faltando alguma coisa (a categoria
     * não existe), abre o lançamento à mão já preenchido. Devolve o problema ('' = lançou ou abriu a janela).
     */
    lancarConta(conta: string, dataIso: string): string {
      if (!doc || empresa == null) return 'Escolha a conta.';
      const rasc = { ...rascunhoDo(doc, conta), data: lcdpr.dataBr(dataIso) };
      if (lcdpr.problemasDoRascunho(rasc, []).length) { setManual(rasc); return ''; }
      const mes = dataIso.slice(0, 7);
      const m = repo.mes(empresa, mes);
      if (!m.carregado) return m.erro || 'Ainda carregando ' + formatos.rot(mes) + '. Tente de novo em um instante.';
      const novo = lcdpr.lancamentoDoRascunho(rasc, r.config, { id: lcdpr.proximoIdDoMes(m.mes.lancamentos, mes) });
      repo.salvarMes({ ...m.mes, lancamentos: [...m.mes.lancamentos, novo], baixadaEm: '', baixadaPor: '' }, msg => setErro('Não salvou o lançamento da conta: ' + msg));
      return '';
    },
    fecharManual: () => setManual(null),
    /** tira o escolhido da lista (não é do LCDPR) e vai para o próximo */
    naoEDoLcdpr() {
      if (!doc) return;
      const i = confronto.documentos.findIndex(d => d.id === doc.id);
      const proximo = confronto.documentos.slice(i + 1).find(x => x.situacao !== 'marcada');
      setFora(x => new Set([...x, primeiraPagina(doc)]));
      escolher(proximo ? proximo.id : null);
    },
    /** põe de volta na lista */
    voltarParaALista(id: string) { const d = todos.documentos.find(x => x.id === id); if (d) setFora(x => { const n = new Set(x); n.delete(primeiraPagina(d)); return n; }); },
    foraDaLista: !!doc && fora.has(primeiraPagina(doc)),
    /** abre o pagamento da nota já marcada, para corrigir */
    corrigir() { if (doc?.lancamento) bipar.abrir(doc.lancamento.id); },
    /**
     * A nota paga em parcelas (um boleto por parcela, cada um com o seu dia e o seu banco): a nota sai do mês dela e cada
     * parcela vai para o mês em que foi paga (lcdpr.dividirEmParcelas). Devolve o problema ('' = gravou).
     */
    gravarParcelas(parcelas: readonly lcdpr.ParcelaPaga[]): string {
      const l = doc?.lancamento;
      if (!l || empresa == null) return 'Escolha a nota.';
      const competencias = [...new Set([lcdpr.mesDoId(l.id), ...parcelas.map(p => p.data.slice(0, 7))])];
      const lidos = competencias.map(c => repo.mes(empresa, c));
      const faltando = competencias.filter((_, i) => !lidos[i].carregado);
      const naoAbriu = lidos.find(m => !m.carregado && m.erro);
      if (naoAbriu) return naoAbriu.erro;
      if (faltando.length) return 'Carregando ' + faltando.map(formatos.rot).join(' e ') + '. Toque de novo em um instante.';
      const r = lcdpr.dividirEmParcelas(lidos.map(m => m.mes), l.id, parcelas, hojeIso());
      if ('erro' in r) return r.erro;
      for (const m of r.meses) repo.salvarMes(m, msg => setErro('Não salvou as parcelas: ' + msg));
      // a conta lembrada do fornecedor é só uma ajuda para a próxima nota
      lembrarContasDe(r.parcelas, regras.atual().config.contaCredoraPadrao).catch(() => undefined);
      bipar.pular();
      return '';
    },
  };
}
export type VmDosPapeis = ReturnType<typeof useConferirPapeis>;
