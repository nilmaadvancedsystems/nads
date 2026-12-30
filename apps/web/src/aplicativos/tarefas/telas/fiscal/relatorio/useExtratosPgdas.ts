// ViewModel do Fiscal › Relatório › Extratos do PGDAS-D (15/12/2026: "suba o extrato do PGDAS-D e crie um relatório bem
// bonito visualmente e dispare para o cliente"). Sobe os extratos (PDF), lê no navegador (pdf.js + tarefas.sieg.lerExtratoPgdas),
// confere (conferirExtrato), acha o cliente pelo CNPJ no Cadastro e desenha o PDF de uma página (relatorioPgdasPdf). Nada
// é gravado antes do envio: o PDF fica na memória até a pessoa abrir, baixar ou pedir o envio. O envio grava o lote com os PDFs
// prontos (lotesPgdas) e o robô manda o e-mail (robo/lote-pgdas.js): desde 18/12/2026, ao cliente (antes, modo teste: só o
// escritório). Com a regra do IBS/CBS não validada, o PDF sai RASCUNHO e nunca vai ao cliente.
import { formatos, tarefas as t } from '@nads/core';
import { baixarBytes, useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { EMAIL_DO_TESTE, periodoIso, type ItemParaEnviar, type LotePgdas, type ResultadoDoEnvio, type ResumoDoRelatorio } from '../../../dados/envioPgdas';
import { dadosDaEmpresaNoEntregas } from '../../../dados/fonte';
import { useEnvioPgdas, useRepo, useTodosOsCadastros } from '../../../dados/repo';
import { desenharRelatorioPgdas } from '../partes/relatorioPgdasPdf';
import { textoDoExtratoPgdas } from '../partes/textoDoExtratoPgdas';

const sieg = t.sieg;
const MAX_ARQUIVOS = 60;
const MAX_BYTES = 10 * 1024 * 1024;

export interface ExtratoLido {
  id: string;
  nome: string;
  /** o que deu errado na leitura (não é extrato, PDF ilegível, relatório que não coube em uma página) */
  erro: string;
  periodo: string;
  empresa: string;
  cnpj: string;
  /** o cliente do Cadastro pelo CNPJ (0 = não achei) */
  codigo: number;
  clienteNome: string;
  email: string;
  rbt12: number;
  das: number | null;
  vencimento: string;
  /** o número da apuração (a retificadora do mês tem outro) */
  apuracao: string;
  /** a conferência do extrato: erros travam o relatório; avisos e informações só mostram */
  conferencia: t.sieg.AvisoDoExtrato[];
  /** o PDF do relatório, pronto (null quando há erro) */
  pdf: Uint8Array | null;
  rascunho: boolean;
  /** os números do relatório (null quando não há relatório) */
  resumo: ResumoDoRelatorio | null;
}

/** o nome do arquivo do relatório: "Resumo do Simples 09-2026 - EMPRESA.pdf" */
export function nomeDoRelatorio(e: Pick<ExtratoLido, 'periodo' | 'empresa'>): string {
  const limpo = e.empresa.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  return 'Resumo do Simples ' + e.periodo.replace('/', '-') + ' - ' + limpo + '.pdf';
}

/** a chave do resultado no lote (a do robô): <código>_<AAAA-MM> */
export const chaveDoEnvio = (e: Pick<ExtratoLido, 'codigo' | 'periodo'>) => e.codigo + '_' + periodoIso(e.periodo);

/**
 * Dois extratos do mesmo cliente e mês na lista (30/12/2026: o cliente recebia dois e-mails). Com a mesma apuração, só um vai e
 * os outros são `repetidos`; com apurações diferentes (o original e a retificadora), nenhum vai: a pessoa tira um
 * (`emConflito`). O que já foi ao cliente não disputa com a retificadora que veio depois.
 */
export function separarExtratos<T extends Pick<ExtratoLido, 'id' | 'codigo' | 'periodo' | 'apuracao' | 'pdf'>>(lista: readonly T[], enviados: ReadonlySet<string>): { paraEnviar: T[]; repetidos: Set<string>; emConflito: Set<string> } {
  const paraEnviar: T[] = [], repetidos = new Set<string>(), emConflito = new Set<string>();
  const porChave = new Map<string, T[]>();
  for (const x of lista) if (x.codigo > 0 && x.periodo) porChave.set(chaveDoEnvio(x), [...(porChave.get(chaveDoEnvio(x)) ?? []), x]);
  for (const grupo of porChave.values()) {
    const jaForam = new Set(grupo.filter(x => enviados.has(x.id)).map(x => x.apuracao).filter(Boolean));
    const faltam = grupo.filter(x => !enviados.has(x.id) && !jaForam.has(x.apuracao));
    for (const x of grupo) if (!enviados.has(x.id) && jaForam.has(x.apuracao)) repetidos.add(x.id);
    // sem o número da apuração não dá para saber se são o mesmo
    const mesma = faltam.every(x => x.apuracao === faltam[0].apuracao) && (faltam.length < 2 || !!faltam[0].apuracao);
    if (!mesma) { for (const x of faltam) emConflito.add(x.id); continue; }
    const vai = faltam.find(x => x.pdf);
    if (!vai) continue;
    paraEnviar.push(vai);
    for (const x of faltam) if (x !== vai) repetidos.add(x.id);
  }
  return { paraEnviar, repetidos, emConflito };
}

/** os extratos do lote que já chegaram ao cliente; o que deu erro ou foi só ao escritório (teste) ainda pode ir */
export function idsQueForamAoCliente(resultados: readonly Pick<ResultadoDoEnvio, 'chave' | 'status' | 'teste'>[], idsDoLote: ReadonlyMap<string, readonly string[]>): string[] {
  return resultados.filter(r => r.status === 'enviado' && !r.teste).flatMap(r => idsDoLote.get(r.chave) ?? []);
}

export function useExtratosPgdas() {
  const tarefas = useRepo();
  const cadastros = useTodosOsCadastros();
  const { toast, modal } = useRetorno();
  const envio = useEnvioPgdas();
  const [lista, setLista] = useState<ExtratoLido[]>([]);
  const [lendo, setLendo] = useState<{ feitos: number; total: number } | null>(null);
  // o envio: o lote que o robô está disparando, ao vivo
  const [loteId, setLoteId] = useState('');
  // undefined = o pedido foi feito e o primeiro retrato do lote ainda não chegou; null = sem lote (ou não deu para ler)
  const [lote, setLote] = useState<LotePgdas | null | undefined>(null);
  // os extratos da lista que foram em cada chave do lote, e os que já chegaram ao cliente: não vão outra vez num lote novo
  const idsDoLote = useRef<ReadonlyMap<string, readonly string[]>>(new Map());
  const [enviados, setEnviados] = useState<ReadonlySet<string>>(new Set());
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    if (!loteId) return undefined;
    return envio.acompanhar(loteId, l => {
      setLote(l);
      const foram = l ? idsQueForamAoCliente(l.resultados, idsDoLote.current) : [];
      if (foram.length) setEnviados(antes => (foram.every(id => antes.has(id)) ? antes : new Set([...antes, ...foram])));
    });
  }, [loteId, envio]);

  // o CNPJ de cada cliente: o do cadastro do Entregas (todos os clientes têm; 16/12/2026, a DORNAS não era achada só pelo
  // Cadastro do nads, onde o CNPJ é opcional) e, como reserva, o do Cadastro do nads. Lido uma vez por sessão.
  const [documentos, setDocumentos] = useState<ReadonlyMap<number, string>>(new Map());
  useEffect(() => {
    let vale = true;
    void dadosDaEmpresaNoEntregas().then(m => {
      if (vale) setDocumentos(new Map([...m].map(([codigo, d]) => [codigo, formatos.limparDocumento(d.documento)] as const)));
    });
    return () => { vale = false; };
  }, []);

  // o CNPJ (14 posições, e o básico de 8 como segunda chance: o extrato traz o do estabelecimento) → o cliente do escritório
  const porCnpj = new Map<string, { codigo: number; nome: string; email: string }>();
  const porBasico = new Map<string, { codigo: number; nome: string; email: string }[]>();
  for (const emp of tarefas.listarEmpresas()) {
    if (emp.codigo == null) continue;
    const c = cadastros.porId.get(formatos.slug(emp.nome));
    const item = { codigo: emp.codigo, nome: emp.nome, email: (c?.contato?.email || '').trim().toLowerCase() };
    const cnpjs = new Set([documentos.get(emp.codigo) || '', formatos.limparDocumento(c?.cnpj)].filter(formatos.ehCnpj));
    for (const cnpj of cnpjs) {
      porCnpj.set(cnpj, item);
      const base = porBasico.get(cnpj.slice(0, 8)) || [];
      if (!base.some(x => x.codigo === item.codigo)) porBasico.set(cnpj.slice(0, 8), [...base, item]);
    }
  }
  const clienteDoCnpj = (cnpj: string) => {
    const d = formatos.limparDocumento(cnpj);
    const exato = porCnpj.get(d);
    if (exato) return exato;
    const mesmaBase = porBasico.get(d.slice(0, 8)) || [];
    return mesmaBase.length === 1 ? mesmaBase[0] : null;
  };

  async function lerUm(arquivo: File, k: number): Promise<ExtratoLido> {
    const vazio: ExtratoLido = { id: Date.now() + '-' + k, nome: arquivo.name, erro: '', periodo: '', empresa: '', cnpj: '', codigo: 0, clienteNome: '', email: '', rbt12: 0, das: null, vencimento: '', apuracao: '', conferencia: [], pdf: null, rascunho: true, resumo: null };
    try {
      const bytes = new Uint8Array(await arquivo.arrayBuffer());
      const extrato = sieg.lerExtratoPgdas(await textoDoExtratoPgdas(bytes));
      if (!extrato) return { ...vazio, erro: 'Não é um extrato do PGDAS-D (ou o PDF não tem texto).' };
      const conferencia = sieg.conferirExtrato(extrato);
      const relatorio = sieg.relatorioDoExtrato(extrato, sieg.REGRA_IBS_CBS_2026);
      const cliente = clienteDoCnpj(relatorio.empresa.cnpj);
      const base: ExtratoLido = {
        ...vazio, periodo: relatorio.periodo, empresa: relatorio.empresa.nome, cnpj: relatorio.empresa.cnpj,
        codigo: cliente?.codigo ?? 0, clienteNome: cliente?.nome ?? '', email: cliente?.email ?? '',
        rbt12: relatorio.faturamento.rbt12, das: relatorio.das?.valor ?? null, vencimento: relatorio.das?.vencimento ?? '', apuracao: extrato.apuracao, conferencia, rascunho: relatorio.rascunho,
      };
      // com erro na conferência, nada é desenhado: o relatório não pode ir com número que não fecha
      if (conferencia.some(a => a.nivel === 'erro')) return base;
      const f = relatorio.faturamento;
      const resumo: ResumoDoRelatorio = {
        rbt12: f.rbt12, media: f.media, mesesNaMedia: f.mesesNaMedia, faixa: f.faixa, faixaTexto: f.faixaTexto, percentualDoLimite: f.percentualDoLimite, limite: f.limite, rascunho: relatorio.rascunho,
        das: relatorio.das ? { valor: relatorio.das.valor, vencimento: relatorio.das.vencimento } : null,
        aliquotas: relatorio.aliquotas.map(a => ({ atividade: a.atividade, aliquotaEfetiva: a.aliquotaEfetiva })),
        meses: relatorio.meses.map(m => ({ rotulo: m.rotulo, valor: m.valor })),
      };
      return { ...base, pdf: await desenharRelatorioPgdas(relatorio), resumo };
    } catch (e) {
      return { ...vazio, erro: e instanceof Error ? e.message : String(e) };
    }
  }

  // o cliente é achado na hora de mostrar, não na leitura: o cadastro do Entregas pode chegar depois do extrato
  const comCliente = lista.map(x => {
    if (x.erro || !x.cnpj) return x;
    const c = clienteDoCnpj(x.cnpj);
    return { ...x, codigo: c?.codigo ?? 0, clienteNome: c?.nome ?? '', email: c?.email ?? '' };
  });
  /** os que podem ir: com o PDF pronto, o cliente achado pelo CNPJ (o robô precisa do código), um por cliente e mês e que ainda não foram */
  const { paraEnviar, repetidos, emConflito } = separarExtratos(comCliente, enviados);
  const rascunhos = paraEnviar.filter(x => x.rascunho).length;
  const andando = lote === undefined || (!!lote && ['enviando', 'disparar', 'disparando'].includes(lote.status));

  return {
    lista: comCliente,
    lendo,
    paraEnviar: paraEnviar.length,
    /** os extratos (pelo id) iguais a outro da lista: só um vai */
    repetidos,
    /** os extratos (pelo id) do mesmo cliente e mês com apurações diferentes: nenhum vai até a pessoa tirar um */
    emConflito,
    /** os extratos (pelo id) que já chegaram ao cliente */
    enviados,
    /** o lote em andamento ou terminado (null = nenhum) */
    lote: lote ?? null,
    enviando: enviando || andando,
    emailDoTeste: EMAIL_DO_TESTE,
    // liberado para os clientes em 18/12/2026 (robo/lote-pgdas.js, LIBERADO_PARA_CLIENTES)
    modoTeste: false,
    /** pede o envio ao robô, depois de confirmar: vai ao e-mail do cliente no Cadastro (sem e-mail, ao escritório) */
    async enviar() {
      if (!paraEnviar.length || enviando || andando) return;
      const ok = await modal({
        icone: 'envelope', titulo: 'Enviar ' + paraEnviar.length + (paraEnviar.length === 1 ? ' relatório?' : ' relatórios?'),
        texto: 'O robô envia cada relatório para o e-mail do cliente no Cadastro e grava o PDF no Drive dele. O cliente sem e-mail no Cadastro não recebe: o relatório vai para ' + EMAIL_DO_TESTE + '.'
          + (rascunhos ? ' ' + (rascunhos === 1 ? '1 é rascunho e vai' : rascunhos + ' são rascunhos e vão') + ' só para o escritório.' : ''),
        botoes: [{ rotulo: 'Enviar aos clientes', valor: true, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }],
      });
      if (!ok) return;
      setEnviando(true);
      try {
        const itens: ItemParaEnviar[] = paraEnviar.map(x => ({ codigo: x.codigo, empresa: x.clienteNome || x.empresa, cnpj: x.cnpj, periodo: periodoIso(x.periodo), nome: nomeDoRelatorio(x), rascunho: x.rascunho, pdf: x.pdf as Uint8Array, resumo: x.resumo as ResumoDoRelatorio }));
        const ids = new Map<string, string[]>();
        // o repetido vai junto na conta: chegando ao cliente, não é oferecido de novo
        for (const x of [...paraEnviar, ...comCliente.filter(y => repetidos.has(y.id))]) ids.set(chaveDoEnvio(x), [...(ids.get(chaveDoEnvio(x)) ?? []), x.id]);
        const id = await envio.enviar(itens, () => undefined);
        idsDoLote.current = ids;
        setLote(undefined);
        setLoteId(id);
        toast('Pedido enviado ao robô.');
      } catch (e) { toast('Não consegui enviar: ' + (e instanceof Error ? e.message : String(e))); } finally { setEnviando(false); }
    },
    /** tira o resultado da tela e apaga o lote (o robô apaga os PDFs) */
    async fecharLote() {
      if (!loteId) return;
      const id = loteId;
      setLoteId('');
      setLote(null);
      try { await envio.excluir(id); } catch { /* o robô apaga o lote esquecido em 3 dias */ }
    },
    /** lê os extratos escolhidos e põe na lista (os já lidos ficam) */
    async subir(escolhidos: FileList | File[]) {
      const pdfs = Array.from(escolhidos).filter(f => /\.pdf$/i.test(f.name));
      if (!pdfs.length || lendo) return;
      if (lista.length + pdfs.length > MAX_ARQUIVOS) { toast('No máximo ' + MAX_ARQUIVOS + ' extratos de uma vez.'); return; }
      const grande = pdfs.find(f => f.size > MAX_BYTES);
      if (grande) { toast(grande.name + ' passa de 10 MB.'); return; }
      setLendo({ feitos: 0, total: pdfs.length });
      const lidos: ExtratoLido[] = [];
      for (let k = 0; k < pdfs.length; k++) {
        lidos.push(await lerUm(pdfs[k], k));
        setLendo({ feitos: k + 1, total: pdfs.length });
      }
      setLista(antes => [...antes, ...lidos]);
      setLendo(null);
    },
    tirar(id: string) { setLista(antes => antes.filter(x => x.id !== id)); },
    limpar() { setLista([]); },
    /** abre o PDF do relatório numa aba nova */
    abrir(x: ExtratoLido) {
      if (!x.pdf) return;
      const url = URL.createObjectURL(new Blob([x.pdf as BlobPart], { type: 'application/pdf' }));
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
    },
    baixar(x: ExtratoLido) {
      if (x.pdf) baixarBytes(x.pdf, nomeDoRelatorio(x), 'application/pdf');
    },
  };
}

export type VmExtratosPgdas = ReturnType<typeof useExtratosPgdas>;
