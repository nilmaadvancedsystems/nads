// ViewModel do Rateio de frete (Fiscal › Rateio de frete; Heverton, 22/10/2026: a planilha "RATEIO - FRETE"). O frete vem
// do CT-e (23/10/2026: "preciso que o rateio seja da CTE não da nota dos produtos que vão ser transportados"), de cima para
// baixo: (1) a empresa e o mês; (2) os CT-e recebidos no mês numa tabela com busca (número, data, transportadora, valor,
// ICMS e quantas notas leva); clicar escolhe; (3) o valor do CT-e (editável na linha), as NF-e que ele transporta (as
// chaves do próprio CT-e; o CT-e baixado antes do resumo 5 não as tem, e a pessoa marca as notas) e o valor do CT-e pelas
// notas e pelas tributações dos itens; clicar numa tributação abre o frete dela pelos NCMs. Sem XML, "digite os valores"
// faz a planilha à mão. As contas: core tarefas.sieg.rateioDoCte e ratear (em centavos, a soma bate com o CT-e).
// Os NCMs do ST (24/11/2026, a planilha do COMPL. ST): pelo CT-e, o ICMS-ST e o Monofásico e ST ficam sempre abertos pelos
// NCMs; à mão, a segunda parte "NCMs do ST" reparte o frete do ST pelos NCMs digitados; nos dois, a alíquota de cada NCM
// (4% sem escolha, editável) e o ICMS = base × alíquota (core icmsDosNcms). A base é valor + IPI + frete em todos.
// Exportar planilha e Imprimir (25/11/2026): o que está na tela, pelo CT-e ou digitado (core relatorioDoRateio; a planilha
// pelo planilhaDoRateio e baixarBytes, a folha A4 pelo htmlDoRateio e imprimirHtml).
import { empresas as emp, formatos, tarefas as t } from '@nads/core';
import { baixarBytes, logoNilmaParaImprimir, useRetorno } from '@nads/ui';
import { imprimirHtml } from '../../dp/imprimirHtml';
import { useEmpresasPermitidas } from '../../empresas/andamento';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { competenciasDaTela } from '../../../casca/navegacao';
import { useRepo, useSieg } from '../../../dados/repo';

const r = t.sieg;
export type Fonte = 'cte' | 'manual';
type Campo = 'total' | 'frete' | 'desconto';

/** "1.234,56", "1234.56", "1234,5" ou "1.500" (o ponto de milhar: R$ 1.500, não 1,50; 31/10/2026) → número (vazio = 0). */
export function numero(texto: string): number {
  return formatos.numeroDigitado(texto) ?? 0;
}
/** dd/mm/aaaa → aaaammdd (para ordenar) */
const ordemDaData = (d: string) => d.split('/').reverse().join('');
/** quantas linhas as tabelas de escolher mostram de cada vez (o resto pela busca) */
const NA_TABELA = 12;

interface LinhaDigitada { rotulo: string; valor: string; ipi: string }
const LINHAS_INICIAIS: LinhaDigitada[] = [{ rotulo: '', valor: '', ipi: '' }, { rotulo: '', valor: '', ipi: '' }];

export function useRateioDeFrete() {
  const repo = useRepo();
  const sieg = useSieg();
  const { toast } = useRetorno();
  const [fonte, setFonte] = useState<Fonte>('cte');
  // a empresa aberta em Minhas empresas (27/10/2026) chega já escolhida, pelo endereço (?empresa=código)
  const [params] = useSearchParams();
  const [codigo, setCodigo] = useState<number | null>(() => Number(params.get('empresa')) || null);
  const [busca, setBusca] = useState('');
  const [ativo, setAtivo] = useState(0);
  const [competencia, setCompetencia] = useState(() => competenciasDaTela(1)[0]);
  const [buscaDoCte, setBuscaDoCte] = useState('');
  const [chave, setChave] = useState('');
  // as NF-e marcadas à mão (de qual CT-e; sem marcar, as que o CT-e referencia)
  const [marcadas, setMarcadas] = useState<{ de: string; chaves: string[] } | null>(null);
  const [escolhendoNotas, setEscolhendoNotas] = useState(false);
  const [buscaDaNota, setBuscaDaNota] = useState('');
  const [agrupar, setAgrupar] = useState<t.sieg.AgruparPor>('tributacao');
  const [aberto, setAberto] = useState('');
  // a nota aberta no Ver (23/10/2026: "conferir as danfe direto pelo app"; a NF-e na DANFE, o CT-e no espelho: VerANota)
  const [vendo, setVendo] = useState('');
  // o que a pessoa mudou nos valores (de qual CT-e; outro CT-e volta aos dele)
  const [mudados, setMudados] = useState<{ de: string } & Partial<Record<Campo, number>>>({ de: '' });
  const [digitadas, setDigitadas] = useState<LinhaDigitada[]>(LINHAS_INICIAIS);
  // a alíquota escolhida por NCM (vale em todos os cartões; sem escolha, ALIQUOTA_PADRAO_DO_NCM)
  const [aliquotas, setAliquotas] = useState<Record<string, number>>({});
  // à mão: os NCMs do ST e o frete do ST (sem mudar, o da linha digitada que é ST; sem ela, o frete todo)
  const [ncmsDigitados, setNcmsDigitados] = useState<LinhaDigitada[]>(LINHAS_INICIAIS);
  const [freteDoStMudado, setFreteDoStMudado] = useState<number | null>(null);

  // (1) a empresa
  const empresas = useEmpresasPermitidas().filtrar(repo.listarEmpresas()).filter(e => e.codigo != null);
  const empresa = codigo != null ? empresas.find(e => e.codigo === codigo) || null : null;
  const q = busca.trim();
  const achadas = q ? emp.buscarEmpresas(empresas, q).slice(0, 8) : [];
  const recomecar = () => { setChave(''); setAberto(''); setBuscaDoCte(''); setEscolhendoNotas(false); setBuscaDaNota(''); };

  // (2) os CT-e recebidos no mês, sem os cancelados, os mais novos primeiro
  const doSieg = empresa ? sieg.notas(String(empresa.codigo), competencia) : null;
  const recebidas = doSieg?.dados?.recebidas || [];
  const nfes = recebidas.filter(n => (n.tipo === 'NF-e' || n.tipo === 'NFC-e') && !n.cancelada && (n.itens || []).length);
  const porChave = new Map(nfes.map(n => [n.chave, n]));
  const ctes = recebidas.filter(n => n.tipo === 'CT-e' && !n.cancelada).sort((a, b) => ordemDaData(b.data).localeCompare(ordemDaData(a.data)));
  const qc = buscaDoCte.trim().toLowerCase();
  const achadosCtes = ctes.filter(n => !qc || [n.numero, n.data, n.emitente.nome, n.emitente.doc].join(' ').toLowerCase().includes(qc));

  // (3) o CT-e escolhido, as notas que ele leva e o rateio
  const cte = fonte === 'cte' ? ctes.find(n => n.chave === chave) || null : null;
  const referenciadas = cte?.nfes || [];
  const faltam = referenciadas.filter(k => !porChave.has(k));
  const chavesDasNotas = cte ? (marcadas?.de === cte.chave ? marcadas.chaves : referenciadas.filter(k => porChave.has(k))) : [];
  const notasDoCte = chavesDasNotas.map(k => porChave.get(k)).filter((n): n is t.sieg.NotaDoSieg => !!n);

  const deAgora = fonte === 'cte' ? chave : 'manual';
  const mudado = mudados.de === deAgora ? mudados : { de: deAgora };
  const valor = (k: Campo) => mudado[k] ?? (k === 'frete' && cte ? cte.valor : 0);
  const doCte = cte ? r.rateioDoCte(cte, notasDoCte, agrupar, valor('frete')) : null;
  const linhas: (t.sieg.LinhaParaRatear & { id: string; detalhe: string })[] = fonte === 'cte'
    ? (doCte?.grupos || []).map(g => ({ id: g.id, rotulo: g.rotulo, detalhe: g.detalhe, valor: g.valor, ipi: g.ipi }))
    : digitadas.map((l, i) => ({ id: String(i), rotulo: l.rotulo.trim() || 'Linha ' + (i + 1), detalhe: '', valor: numero(l.valor), ipi: numero(l.ipi) })).filter(l => l.valor > 0);
  const rateio = doCte ? doCte.rateio : r.ratear({ total: valor('total') || null, frete: valor('frete'), desconto: valor('desconto'), linhas });

  // o detalhe pelos NCMs, pelo CT-e: os grupos com ST sempre (24/11/2026: "ST já aberto por NCM"), mais o aberto pelo clique
  const cartaoDoGrupo = (i: number, fixo: boolean) => {
    const g = doCte!.grupos[i];
    return { id: g.id, titulo: g.rotulo, fixo, ...r.icmsDosNcms(r.rateioDosNcms(g, rateio.linhas[i].frete, 0), aliquotas) };
  };
  const comSt = doCte && agrupar === 'tributacao' ? doCte.grupos.map((g, i) => (r.temSt(g.id) ? i : -1)).filter(i => i >= 0) : [];
  const iAberto = linhas.findIndex(l => l.id === aberto);
  const cartoesDeNcm = doCte ? [...comSt.map(i => cartaoDoGrupo(i, true)), ...(iAberto >= 0 && !comSt.includes(iAberto) ? [cartaoDoGrupo(iAberto, false)] : [])] : [];

  // à mão: o frete do ST (a linha digitada com "ST" no nome; sem ela, o frete todo) pelos NCMs digitados
  const iSt = fonte === 'manual' ? rateio.linhas.findIndex(l => /\bst\b|substitui/i.test(l.rotulo)) : -1;
  const freteDoStPadrao = iSt >= 0 ? rateio.linhas[iSt].frete : rateio.frete;
  const freteDoSt = freteDoStMudado ?? freteDoStPadrao;
  const linhasDosNcms = ncmsDigitados.map((l, i) => ({ rotulo: l.rotulo.trim() || 'NCM ' + (i + 1), valor: numero(l.valor), ipi: numero(l.ipi) })).filter(l => l.valor > 0);
  const ncmsDoSt = fonte === 'manual' && linhasDosNcms.length ? r.icmsDosNcms(r.ratear({ frete: freteDoSt, linhas: linhasDosNcms }), aliquotas) : null;

  // o que vai para a planilha e para a folha: o que a tela mostra (pelo CT-e, só depois de ter notas; à mão, com uma linha)
  const temRelatorio = rateio.linhas.length > 0 && (fonte === 'manual' || !!doCte?.notas.length);
  const relatorio = () => r.relatorioDoRateio({
    empresa: empresa ? { codigo: empresa.codigo as number, nome: empresa.nome } : null,
    competencia,
    cte: cte ? { numero: cte.numero + (cte.serie ? '/' + cte.serie : ''), transportadora: cte.emitente.nome, data: cte.data, valor: cte.valor } : null,
    agrupar, rateio,
    detalhes: linhas.map(l => l.detalhe),
    notas: doCte?.notas,
    ncms: fonte === 'cte'
      ? cartoesDeNcm.map(c => ({ titulo: c.titulo, linhas: c.linhas, icms: c.icms }))
      : ncmsDoSt ? [{ titulo: 'ICMS-ST', ...ncmsDoSt }] : [],
  });

  // a lista para marcar as notas (todas as NF-e de entrada do mês, as marcadas primeiro)
  const marcada = new Set(chavesDasNotas);
  const qn = buscaDaNota.trim().toLowerCase();
  const paraMarcar = nfes
    .filter(n => !qn || [n.numero, n.data, n.emitente.nome, n.emitente.doc].join(' ').toLowerCase().includes(qn))
    .sort((a, b) => Number(marcada.has(b.chave)) - Number(marcada.has(a.chave)) || ordemDaData(b.data).localeCompare(ordemDaData(a.data)));

  return {
    exemplos: sieg.exemplos,
    fonte,
    digitar: () => { setFonte('manual'); setAberto(''); },
    voltarAsNotas: () => { setFonte('cte'); setAberto(''); },
    // a empresa
    empresa: empresa ? { codigo: empresa.codigo as number, nome: empresa.nome } : null,
    busca, setBusca: (v: string) => { setBusca(v); setAtivo(0); }, achadas, ativo, setAtivo,
    /** todas as que a pessoa pode abrir (a ListaDasEmpresas) */
    paraEscolher: empresas,
    mover(d: number) { setAtivo(i => Math.max(0, Math.min(achadas.length - 1, i + d))); },
    escolher(e: { codigo: number | null }) { setCodigo(e.codigo); setBusca(''); recomecar(); },
    escolherDestacado() { const e = achadas[ativo]; if (e) { setCodigo(e.codigo); setBusca(''); recomecar(); } },
    trocarEmpresa() { setCodigo(null); recomecar(); },
    competencia, setCompetencia: (c: string) => { setCompetencia(c); recomecar(); },
    rotuloCompetencia: t.rotuloCompetencia(competencia),
    // os CT-e
    carregando: !!empresa && !!doSieg && !doSieg.carregadas,
    semXml: !!empresa && !!doSieg?.carregadas && !doSieg.dados,
    quantosCtes: ctes.length,
    buscaDoCte, setBuscaDoCte,
    ctes: achadosCtes.slice(0, NA_TABELA).map(n => ({
      chave: n.chave, numero: n.numero + (n.serie ? '/' + n.serie : ''), data: n.data, transportadora: n.emitente.nome,
      valor: n.valor, icms: n.icms || 0, notas: n.nfes ? n.nfes.length : null,
    })),
    ctesFora: Math.max(0, achadosCtes.length - NA_TABELA),
    escolherCte: (c: string) => { setChave(c); setAberto(''); setEscolhendoNotas(false); setBuscaDaNota(''); },
    trocarCte: () => { setChave(''); setAberto(''); setEscolhendoNotas(false); },
    cte: cte ? {
      chave: cte.chave, titulo: 'CT-e ' + cte.numero, data: cte.data, transportadora: cte.emitente.nome, valor: cte.valor, icms: cte.icms || 0,
      /** o CT-e não diz as notas (baixado antes do resumo 5): a pessoa marca */
      semNotas: !cte.nfes,
      /** as chaves que o CT-e cita e não estão nas NF-e de entrada do mês no SIEG */
      faltam: faltam.length,
    } : null,
    /** o espelho da nota (a chave, as partes, os itens e os totais) */
    vendo: vendo ? recebidas.find(n => n.chave === vendo) || null : null,
    verNota: (c: string) => setVendo(c),
    fecharNota: () => setVendo(''),
    // as notas do CT-e
    notasDoCte: doCte ? doCte.notas : [],
    escolhendoNotas: escolhendoNotas || (!!cte && !notasDoCte.length),
    alternarEscolherNotas: () => setEscolhendoNotas(v => !v),
    buscaDaNota, setBuscaDaNota,
    paraMarcar: paraMarcar.slice(0, NA_TABELA).map(n => ({ chave: n.chave, numero: n.numero, data: n.data, emitente: n.emitente.nome, valor: n.valor, marcada: marcada.has(n.chave), doCte: referenciadas.includes(n.chave) })),
    paraMarcarFora: Math.max(0, paraMarcar.length - NA_TABELA),
    marcar: (k: string) => {
      if (!cte) return;
      const atual = new Set(chavesDasNotas);
      if (atual.has(k)) atual.delete(k); else atual.add(k);
      setMarcadas({ de: cte.chave, chaves: [...atual] });
      setAberto('');
    },
    mudouNotas: !!cte && marcadas?.de === cte.chave,
    voltarNotas: () => { setMarcadas(null); setAberto(''); },
    // o resultado
    agrupar, setAgrupar: (a: t.sieg.AgruparPor) => { setAgrupar(a); setAberto(''); },
    total: valor('total'), frete: valor('frete'), desconto: valor('desconto'),
    mudar: (k: Campo, texto: string) => setMudados({ ...mudado, [k]: numero(texto) }),
    mudouValores: mudado.total !== undefined || mudado.frete !== undefined || mudado.desconto !== undefined,
    voltarValores: () => setMudados({ de: deAgora }),
    linhas: rateio.linhas.map((l, i) => ({ ...l, id: linhas[i].id, detalhe: linhas[i].detalhe })),
    rateio,
    aberto, abrir: (id: string) => setAberto(a => (a === id ? '' : id)),
    /** os cartões "pelos NCMs" (os de ST fixos; o aberto pelo clique fecha), com a alíquota e o ICMS de cada NCM */
    cartoesDeNcm,
    aliquotaPadrao: r.ALIQUOTA_PADRAO_DO_NCM,
    mudarAliquota: (ncm: string, texto: string) => setAliquotas(a => ({ ...a, [ncm]: numero(texto) })),
    // Exportar planilha e Imprimir (25/11/2026)
    temRelatorio,
    exportar() {
      if (!temRelatorio) return;
      const rel = relatorio();
      baixarBytes(r.planilhaDoRateio(rel), rel.nome + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    },
    imprimir() {
      if (!temRelatorio) return;
      imprimirHtml(r.htmlDoRateio(relatorio(), { logo: logoNilmaParaImprimir('colorida'), emitidoEm: new Date() }));
      toast('Rateio pronto: escolha a impressora');
    },
    // à mão
    digitadas,
    mudarDigitada: (i: number, k: keyof LinhaDigitada, v: string) => setDigitadas(ls => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l))),
    novaLinha: () => setDigitadas(ls => [...ls, { rotulo: '', valor: '', ipi: '' }]),
    tirarLinha: (i: number) => setDigitadas(ls => (ls.length > 1 ? ls.filter((_, j) => j !== i) : LINHAS_INICIAIS)),
    // à mão: os NCMs do ST
    ncmsDigitados, ncmsDoSt, freteDoSt,
    /** o frete do ST veio da linha digitada com "ST" (o nome dela) ou é o frete todo */
    origemDoFreteDoSt: freteDoStMudado !== null ? 'digitado' : iSt >= 0 ? 'da linha ' + rateio.linhas[iSt].rotulo : 'o frete todo',
    mudarFreteDoSt: (texto: string) => setFreteDoStMudado(numero(texto)),
    voltarFreteDoSt: () => setFreteDoStMudado(null),
    mudarNcmDigitado: (i: number, k: keyof LinhaDigitada, v: string) => setNcmsDigitados(ls => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l))),
    novoNcm: () => setNcmsDigitados(ls => [...ls, { rotulo: '', valor: '', ipi: '' }]),
    tirarNcm: (i: number) => setNcmsDigitados(ls => (ls.length > 1 ? ls.filter((_, j) => j !== i) : LINHAS_INICIAIS)),
  };
}

export type VmRateioDeFrete = ReturnType<typeof useRateioDeFrete>;
