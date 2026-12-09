// ViewModel do "Conferir papéis" do LCDPR (09/12/2026: "quero que suba para o nads e confronte as notas la"; "tem notas que
// nao tem nada e tem no boleto"). O PDF que a impressora digitalizou (ou as fotos) é lido aqui no navegador, página por
// página (o código de barras, o texto do PDF ou o OCR: lerPaginas), e confrontado com as notas dos meses do LCDPR
// (lcdpr.confrontarPapeis). A nota que bate abre com a página ao lado e o banco e o dia para marcar (o mesmo do "Bipar
// notas", que grava); o papel sem nota no SIEG abre o lançamento à mão já com o valor, o número e o CNPJ lidos. Os papéis
// lidos ficam só nesta janela: o que vale é o que for gravado nos meses.
import { formatos, lcdpr } from '@nads/core';
import { useEffect, useRef, useState } from 'react';
import { lerPaginas } from '../../../../../comum/ocr';
import { useLcdpr } from '../../../dados/repo';
import { useBiparNotas } from './useBiparNotas';
import { hojeIso } from './useFolhaDoLcdpr';
import { useRegrasDoLcdpr } from './useRegrasDoLcdpr';
import { lembrarContasDe, useSessaoDoLcdpr } from './useSessaoDoLcdpr';

/** quantos meses para trás as notas são procuradas (além dos abertos e dos meses lidos nas folhas): o ano (o papel do produtor chega com meses de atraso) */
const MESES_DA_BUSCA = 12;

export const ACEITA_PAPEIS = '.pdf,.jpg,.jpeg,.png';

/** Uma página lida, com a imagem para mostrar. */
export type PaginaComImagem = lcdpr.PaginaLida & { imagem: string };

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
  const [paginas, setPaginas] = useState<PaginaComImagem[]>([]);
  const [lendo, setLendo] = useState<{ arquivo: string; feitas: number; total: number } | null>(null);
  const [erro, setErro] = useState('');
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [manual, setManual] = useState<Partial<lcdpr.RascunhoDoLancamento> | null>(null);
  /** os documentos que não são do LCDPR (o aluguel, a conta de casa): saem da lista desta janela */
  const [fora, setFora] = useState<ReadonlySet<string>>(() => new Set());
  const fechado = useRef(false);
  const imagens = useRef<string[]>([]);
  useEffect(() => {
    // (o React monta duas vezes no desenvolvimento: a volta liga de novo)
    fechado.current = false;
    return () => { fechado.current = true; imagens.current.forEach(u => URL.revokeObjectURL(u)); imagens.current = []; };
  }, []);

  // ---------- as notas dos meses ----------
  const empresa = s.empresa;
  const dasChaves = paginas.map(p => (p.chave ? lcdpr.partesDaChave(p.chave).mes : '')).filter(Boolean);
  // o mês de referência das contas de consumo: é onde o lançamento delas vai
  const dasContas = paginas.map(p => p.referencia).filter(Boolean);
  // o mês de emissão lido em cada folha (a nota sem a chave lida também acha o mês dela)
  const dasEmissoes = paginas.map(p => (p.emissao || '').slice(0, 7)).filter(m => /^20\d\d-\d\d$/.test(m));
  const meses = [...new Set([...s.meses, ...lcdpr.mesesAte(hojeIso().slice(0, 7), MESES_DA_BUSCA), ...dasChaves, ...dasContas, ...dasEmissoes])].sort();
  let carregando = false;
  const doMes = meses.map(c => {
    const m = empresa != null ? repo.mes(empresa, c) : null;
    if (m && !m.carregado) carregando = true;
    return { c, m };
  });
  const lancs = doMes.flatMap(x => x.m?.mes.lancamentos || []);
  // o mês "aberto" para o confronto é o que já foi puxado do SIEG (tem nota ou importação)
  const puxados = doMes.filter(x => x.m && (x.m.mes.lancamentos.length || x.m.mes.importacoes.length)).map(x => x.c);
  const todos = lcdpr.confrontarPapeis(paginas, lancs, puxados);  const confronto = { ...todos, documentos: todos.documentos.filter(d => !fora.has(d.id)) };
  const deFora = todos.documentos.filter(d => fora.has(d.id));
  const doc = todos.documentos.find(d => d.id === escolhido) || null;

  // gravou o pagamento da nota escolhida: vai para a próxima que falta
  const antes = useRef<{ id: string; situacao: lcdpr.SituacaoDoPapel } | null>(null);
  useEffect(() => {
    const era = antes.current;
    antes.current = doc && { id: doc.id, situacao: doc.situacao };
    if (!doc || !era || era.id !== doc.id || era.situacao !== 'bate' || doc.situacao !== 'marcada') return;
    const proxima = confronto.documentos.find(d => d.situacao === 'bate' && d.id !== doc.id);
    if (proxima) escolher(proxima.id);
  });

  function escolher(id: string | null) {
    setEscolhido(id);
    const d = confronto.documentos.find(x => x.id === id);
    if (d?.lancamento && d.situacao === 'bate') bipar.abrir(d.lancamento.id);
    else bipar.pular();
  }

  async function ler(arquivos: File[]) {
    setErro('');
    const produtor = r.config.config.cpfProdutor;
    for (const f of arquivos) {
      if (fechado.current) return;
      const tipo = /\.pdf$/i.test(f.name) || f.type === 'application/pdf' ? 'pdf' : 'imagem';
      setLendo({ arquivo: f.name, feitas: 0, total: 0 });
      // o mesmo arquivo lido de novo substitui o de antes
      setPaginas(x => x.filter(p => p.arquivo !== f.name));
      try {
        // cada página entra na lista assim que é lida: dá para ir marcando enquanto o resto lê
        await lerPaginas(new Uint8Array(await f.arrayBuffer()), tipo, (feitas, total) => { if (!fechado.current) setLendo({ arquivo: f.name, feitas, total }); }, () => fechado.current, (p, i) => {
          if (fechado.current) return;
          const imagem = URL.createObjectURL(p.imagem);
          imagens.current.push(imagem);
          const nova: PaginaComImagem = { ...lcdpr.lerPagina(p.texto, { arquivo: f.name, pagina: i + 1, produtor, codigos: p.codigos }), imagem };
          setPaginas(x => [...x, nova]);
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

  return {
    carregando,
    lendo: lendo && { ...lendo, texto: lendo.total ? 'Lendo ' + lendo.arquivo + ': página ' + Math.min(lendo.feitas + 1, lendo.total) + ' de ' + lendo.total : 'Abrindo ' + lendo.arquivo + '…' },
    erro,
    ler,
    temPaginas: paginas.length > 0,
    arquivos: [...new Set(paginas.map(p => p.arquivo))],
    /** os grupos da lista, na ordem do que falta fazer */
    grupos: ORDEM.map(sit => ({ situacao: sit, titulo: ROTULO[sit], itens: confronto.documentos.filter(d => d.situacao === sit).map(linha) })).filter(g => g.itens.length),
    resumo: {
      documentos: confronto.documentos.length,
      paginas: paginas.length,
      faltam: confronto.documentos.filter(d => d.situacao === 'bate').length,
    },
    /** os que a pessoa tirou ("Não é do LCDPR"), para pôr de volta */
    deFora: deFora.map(linha),
    soNoSieg: confronto.soNoSieg.map(l => ({ id: l.id, fornecedor: l.fornecedor, documento: l.documento, valor: formatos.reais(l.valor), data: lcdpr.dataBr(l.data) })),
    mesesParaPuxar: confronto.mesesParaPuxar.map(formatos.rot),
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
      parcelas: doc.parcelas.map(p => ({ valor: p.valor, vencimento: p.vencimento, pagina: p.pagina.pagina })),
      referencia: referenciaDe(doc) ? formatos.rot(referenciaDe(doc)) : '',
      diaDaConta: dataDaConta(doc),
    },
    escolher,
    proxima() {
      const i = confronto.documentos.findIndex(d => d.id === escolhido);
      const d = confronto.documentos.slice(i + 1).find(x => x.situacao !== 'marcada') || confronto.documentos.find(x => x.situacao !== 'marcada' && x.id !== escolhido);
      escolher(d ? d.id : null);
    },
    bipar,
    /** o lançamento à mão já preenchido com o que foi lido */
    manual,
    lancarAMao() { if (doc) setManual(rascunhoDo(doc)); },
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
      if (!m.carregado) return 'Ainda carregando ' + formatos.rot(mes) + '. Tente de novo em um instante.';
      const novo = lcdpr.lancamentoDoRascunho(rasc, r.config, { id: lcdpr.proximoIdDoMes(m.mes.lancamentos, mes) });
      repo.salvarMes({ ...m.mes, lancamentos: [...m.mes.lancamentos, novo], baixadaEm: '', baixadaPor: '' }, msg => setErro('Não gravou o lançamento da conta: ' + msg));
      return '';
    },
    fecharManual: () => setManual(null),
    /** tira o escolhido da lista (não é do LCDPR) e vai para o próximo */
    naoEDoLcdpr() {
      if (!doc) return;
      const i = confronto.documentos.findIndex(d => d.id === doc.id);
      const proximo = confronto.documentos.slice(i + 1).find(x => x.situacao !== 'marcada');
      setFora(x => new Set([...x, doc.id]));
      escolher(proximo ? proximo.id : null);
    },
    /** põe de volta na lista */
    voltarParaALista(id: string) { setFora(x => { const n = new Set(x); n.delete(id); return n; }); },
    foraDaLista: !!doc && fora.has(doc.id),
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
      if (faltando.length) return 'Carregando ' + faltando.map(formatos.rot).join(' e ') + '. Toque de novo em um instante.';
      const r = lcdpr.dividirEmParcelas(lidos.map(m => m.mes), l.id, parcelas);
      if ('erro' in r) return r.erro;
      for (const m of r.meses) repo.salvarMes(m, msg => setErro('Não gravou as parcelas: ' + msg));
      // a conta lembrada do fornecedor é só uma ajuda para a próxima nota
      lembrarContasDe(r.parcelas, regras.atual().config.contaCredoraPadrao).catch(() => undefined);
      bipar.pular();
      return '';
    },
  };
}
export type VmDosPapeis = ReturnType<typeof useConferirPapeis>;
