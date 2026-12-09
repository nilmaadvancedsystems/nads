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
import { useSessaoDoLcdpr } from './useSessaoDoLcdpr';

/** quantos meses para trás as notas são procuradas (além dos abertos e dos meses das chaves lidas) */
const MESES_DA_BUSCA = 6;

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
  const meses = [...new Set([...s.meses, ...lcdpr.mesesAte(hojeIso().slice(0, 7), MESES_DA_BUSCA), ...dasChaves])].sort();
  let carregando = false;
  const doMes = meses.map(c => {
    const m = empresa != null ? repo.mes(empresa, c) : null;
    if (m && !m.carregado) carregando = true;
    return { c, m };
  });
  const lancs = doMes.flatMap(x => x.m?.mes.lancamentos || []);
  // o mês "aberto" para o confronto é o que já foi puxado do SIEG (tem nota ou importação)
  const puxados = doMes.filter(x => x.m && (x.m.mes.lancamentos.length || x.m.mes.importacoes.length)).map(x => x.c);
  const todos = lcdpr.confrontarPapeis(paginas, lancs, puxados);
  const confronto = { ...todos, documentos: todos.documentos.filter(d => !fora.has(d.id)) };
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

  const nomeDoDoc = (d: lcdpr.DocumentoDoPapel) => d.lancamento?.fornecedor || (d.documento ? lcdpr.cpfCnpjFormatado(d.documento) : d.tipo === 'Outro' ? 'Página sem leitura' : d.tipo);
  const linha = (d: lcdpr.DocumentoDoPapel) => ({
    id: d.id,
    nome: nomeDoDoc(d),
    tipo: d.tipo,
    numero: d.chave ? lcdpr.partesDaChave(d.chave).documento : lcdpr.numeroCurto(d.numero),
    valor: d.valor ? formatos.reais(d.valor) : '',
    data: lcdpr.dataBr(d.emissao),
    paginas: [...d.paginas, ...d.boletos].map(p => p.pagina).join(', '),
    temBoleto: d.boletos.length > 0,
    pago: d.situacao === 'marcada' && d.lancamento ? lcdpr.dataBr(d.lancamento.data) : '',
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
      mesDaNota: doc.chave ? formatos.rot(lcdpr.partesDaChave(doc.chave).mes) : '',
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
    lancarAMao() {
      if (!doc) return;
      setManual({
        data: lcdpr.dataBr(doc.vencimento || doc.emissao),
        valor: valorEmTexto(doc.valor),
        documento: doc.chave ? lcdpr.partesDaChave(doc.chave).documento : lcdpr.numeroCurto(doc.numero),
        cnpj: doc.documento,
      });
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
  };
}
export type VmDosPapeis = ReturnType<typeof useConferirPapeis>;
