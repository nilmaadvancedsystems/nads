// ViewModel das compras Forestry (08/12/2026): o mês, a planilha do Aegro, a lista com a conta de cada nota (a escolhida ou a
// sugerida), o conferir (uma, as marcadas ou as seguras de uma vez) e a planilha de importação de cada empresa. Só a nota
// conferida sai na planilha; a que já saiu fica no Baixar de novo (08/12/2026: "quando exporto uma planilha nao tem como exportar
// dnv"), por empresa inteira ou por arquivo; a empresa da integração do Fiscal nunca sai.
import { creditor, empresas as emp, forestry as f } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useMemo, useState } from 'react';
import { mesesAnteriores, type MudancaDaNota } from '../../../dados/forestry';
import { useForestry } from '../../../dados/repo';

export type FiltroForestry = 'revisar' | 'segura' | 'conferida' | 'todas' | 'planilha';
const reais = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const diaMes = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
const diaHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const rotuloDoMes = (c: string) => c.slice(5) + '/' + c.slice(0, 4);
const soma = (cs: readonly f.CompraForestry[]) => cs.reduce((s, c) => s + c.nota.v, 0);
const procurar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const ROTULO_DA_SITUACAO: Readonly<Record<f.SituacaoDaCompra, string>> = { revisar: 'REVISAR', segura: 'Segura', conferida: 'Conferida', saiu: 'Na importação', lancada: 'Já lançada' };
const nomeDe = new Map(emp.EMPRESAS.map(e => [e.codigo, e.nome]));
export const nomeDaEmpresa = (codigo: number) => nomeDe.get(codigo) || 'Empresa ' + codigo;

export function useComprasForestry() {
  const { toast, aviso, modal } = useRetorno();
  const repo = useForestry();
  const hoje = new Date().toISOString().slice(0, 7);
  const meses = useMemo(() => [hoje, ...mesesAnteriores(hoje, 5)], [hoje]);
  // o mês que se fecha é o anterior
  const [competencia, setCompetencia] = useState(meses[1]);
  const [filtro, setFiltro] = useState<FiltroForestry>('revisar');
  const [empresa, setEmpresa] = useState('');
  const [busca, setBusca] = useState('');
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set());
  const [aberta, setAberta] = useState('');
  const [lendo, setLendo] = useState(false);
  const dados = repo.doMes(competencia);
  const mes = useMemo(() => (dados.carregada && dados.base ? f.montarMes({ notas: dados.notas, anteriores: dados.anteriores, base: dados.base, planilha: dados.planilha?.linhas || [], decisoes: dados.decisoes }) : null), [dados]);
  const compras = useMemo(() => mes?.compras || [], [mes]);

  const daEmpresa = compras.filter(c => !empresa || String(c.nota.e) === empresa);
  const termo = procurar(busca.trim());
  const acha = (...t: string[]) => !termo || procurar(t.join(' ')).includes(termo);
  const contaPor = (s: f.SituacaoDaCompra) => daEmpresa.filter(c => c.situacao === s).length;
  const noFiltro = (c: f.CompraForestry) => filtro === 'todas' || (filtro === 'conferida' ? c.situacao === 'conferida' || c.situacao === 'saiu' : c.situacao === filtro);
  const visiveis = daEmpresa.filter(c => noFiltro(c) && acha(c.fornecedor, c.documento, c.debito, mes!.memoria.descricao(c.nota.e, c.debito), c.categorias.map(x => x.nome).join(' ')))
    .sort((a, b) => a.nota.e - b.nota.e || b.nota.v - a.nota.v);
  const mexivel = (c: f.CompraForestry) => c.situacao !== 'lancada' && c.situacao !== 'saiu';
  const escolhidas = visiveis.filter(c => marcadas.has(c.id) && mexivel(c));

  async function decidir(ms: Record<string, MudancaDaNota>): Promise<boolean> {
    if (!Object.keys(ms).length) return true;
    try { await repo.decidir(competencia, ms); return true; } catch (e) { aviso({ tom: 'erro', titulo: 'Não gravou', texto: (e as Error).message }); return false; }
  }
  const todasCom = (cs: readonly f.CompraForestry[], m: (c: f.CompraForestry) => MudancaDaNota) => Object.fromEntries(cs.map(c => [c.id, m(c)]));
  // conferir guarda as contas da hora: a sugestão de amanhã não troca o que ele conferiu hoje
  const conferida = (c: f.CompraForestry): MudancaDaNota => ({ d: c.debito, c: c.credito, ok: true });
  async function conferir(cs: readonly f.CompraForestry[]) {
    const com = cs.filter(c => c.debito && c.credito);
    const sem = cs.length - com.length;
    if (await decidir(todasCom(com, conferida)) && (com.length > 1 || sem)) toast(com.length + ' conferida(s)' + (sem ? '; ' + sem + ' sem conta ficaram para revisar' : ''));
    setMarcadas(new Set());
  }
  const contasDoPlano = (e: number) => (dados.base?.contas || []).filter(c => c[0] === dados.base!.planos[e]);

  // a planilha de importação: por empresa, só as conferidas que ainda não saíram
  const jaSairam = f.jaExportadas(compras);
  const arquivo = (e: number, cs: readonly f.CompraForestry[], fim = '') => ({ bytes: creditor.planilhaDeImportacao(f.lancamentosDe(cs)), nome: 'Forestry ' + e + ' ' + competencia + fim + '.xls' });
  const importacoes = [...new Set(compras.map(c => c.nota.e))].sort((a, b) => a - b).map(e => ({ empresa: e, nome: nomeDaEmpresa(e), compras: f.paraImportar(compras, e) })).filter(x => x.compras.length);

  return {
    exemplos: repo.exemplos, carregando: !dados.carregada, falhou: dados.falhou, semBase: dados.carregada && !dados.falhou && !dados.base, lendo,
    competencia: rotuloDoMes(competencia), meses: meses.map(m => ({ rotulo: rotuloDoMes(m), marcado: m === competencia, escolher: () => { setCompetencia(m); setMarcadas(new Set()); setAberta(''); } })),
    planilha: dados.planilha && { arquivo: dados.planilha.arquivo, quando: new Date(dados.planilha.lidaEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), compras: dados.planilha.linhas.length },
    async escolherPlanilha(arquivos: readonly File[]) {
      const a = arquivos[0];
      if (!a) return;
      setLendo(true);
      try {
        const p = f.lerPlanilhaDoAegro(await a.arrayBuffer());
        if (!p.linhas.length) throw new Error('Nenhuma compra nesta planilha.');
        if (p.competencia !== competencia && !await modal<boolean>({
          icone: 'alert', titulo: 'A planilha é de ' + rotuloDoMes(p.competencia), texto: 'O mês aberto é ' + rotuloDoMes(competencia) + '. Guardar a planilha neste mês mesmo assim?',
          botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Guardar em ' + rotuloDoMes(competencia), valor: true, variante: 'btn-primary' }],
        })) return;
        await repo.guardarPlanilha(competencia, a.name, p.linhas);
        toast('Planilha lida: ' + p.linhas.length + ' linhas de compra');
      } catch (e) { aviso({ tom: 'erro', titulo: 'Não li a planilha', texto: (e as Error).message }); } finally { setLendo(false); }
    },
    total: compras.length, valor: reais(soma(compras)),
    feitas: compras.filter(c => ['conferida', 'saiu', 'lancada'].includes(c.situacao)).length,
    quantas: { revisar: contaPor('revisar'), segura: contaPor('segura'), conferida: contaPor('conferida') + contaPor('saiu'), todas: daEmpresa.length, planilha: (mes?.soNaPlanilha || []).length },
    filtro, setFiltro: (v: FiltroForestry) => { setFiltro(v); setMarcadas(new Set()); },
    empresa, setEmpresa: (v: string) => { setEmpresa(v); setMarcadas(new Set()); },
    empresas: [...new Set(compras.map(c => c.nota.e))].sort((a, b) => a - b).map(e => ({ valor: String(e), rotulo: e + ' · ' + nomeDaEmpresa(e) })),
    busca, setBusca,
    linhas: visiveis.map(c => {
      const doFornecedor = mes!.memoria.historico(c.nota.e, c.nota.f, c.nota.t).map(h => h.conta);
      const opcoes = [...new Set([c.debito, c.sugestao.conta, ...doFornecedor, ...mes!.memoria.contasDaEmpresa(c.nota.e, c.nota.t).slice(0, 25)])].filter(Boolean);
      return {
        id: c.id, empresa: c.nota.e, nomeDaEmpresa: nomeDaEmpresa(c.nota.e), data: diaMes(c.nota.en), fornecedor: c.fornecedor, documento: c.documento, valor: reais(c.nota.v),
        destino: c.categorias[0]?.nome || (dados.planilha ? 'Não está na planilha' : ''), detalhe: [...new Set(c.linhas.map(l => l.item).filter(Boolean))].join('; '),
        situacao: c.situacao, rotulo: ROTULO_DA_SITUACAO[c.situacao], integracao: c.integracao, motivos: c.motivos.join(' · '), porque: c.alterada ? 'Conta trocada à mão' : c.sugestao.porque,
        debito: c.debito, fixa: !mexivel(c), marcada: marcadas.has(c.id), conferida: c.situacao === 'conferida', podeConferir: !!c.debito && !!c.credito,
        opcoes: opcoes.map(o => ({ valor: o, rotulo: o + ' · ' + (mes!.memoria.descricao(c.nota.e, o) || 'conta fora da lista') })),
      };
    }),
    soNaPlanilha: filtro === 'planilha' ? (mes?.soNaPlanilha || []).filter(s => acha(s.linha.fornecedor, s.linha.documento, s.linha.empresa, s.situacao)).map(s => ({
      id: s.linha.id, empresa: s.linha.empresa || 'Sem empresa', fornecedor: s.linha.fornecedor, documento: s.linha.documento || '—', data: diaMes(s.linha.data), valor: reais(s.linha.valor), destino: s.linha.categorias[0].nome, situacao: s.situacao,
    })) : [],
    selecionadas: escolhidas.length,
    todasMarcadas: visiveis.some(mexivel) && visiveis.filter(mexivel).every(c => marcadas.has(c.id)),
    marcar: (id: string) => setMarcadas(m => { const n = new Set(m); if (!n.delete(id)) n.add(id); return n; }),
    marcarTodas: (sim: boolean) => setMarcadas(new Set(sim ? visiveis.filter(mexivel).map(c => c.id) : [])),
    conferirMarcadas: () => void conferir(escolhidas),
    desmarcarMarcadas: () => void decidir(todasCom(escolhidas.filter(c => c.situacao === 'conferida'), () => ({ ok: null }))).then(() => setMarcadas(new Set())),
    conferidasMarcadas: escolhidas.filter(c => c.situacao === 'conferida').length,
    conferirSeguras: () => void conferir(daEmpresa.filter(c => c.situacao === 'segura')),
    alternarConferida: (id: string) => { const c = compras.find(x => x.id === id); if (c) void (c.situacao === 'conferida' ? decidir({ [id]: { ok: null } }) : conferir([c])); },
    /** escolher a conta na própria linha já confere a nota, como a categoria do LCDPR (sem a conta do fornecedor, fica para revisar) */
    mudarConta: (id: string, conta: string) => { const c = compras.find(x => x.id === id); if (c) void decidir({ [id]: c.credito ? { d: conta, c: c.credito, ok: true } : { d: conta, ok: null } }); },
    aberta: compras.find(c => c.id === aberta) || null, abrir: setAberta, fechar: () => setAberta(''),
    contasDoPlano, descricao: (e: number, conta: string) => mes?.memoria.descricao(e, conta) || '',
    daEmpresa: (c: f.CompraForestry) => [...(mes?.memoria.contasDaEmpresa(c.nota.e, 'NF') || []), ...(mes?.memoria.contasDaEmpresa(c.nota.e, 'SERV') || [])],
    historico: (c: f.CompraForestry) => mes?.memoria.historico(c.nota.e, c.nota.f, c.nota.t) || [],
    /** as outras do mesmo fornecedor na empresa que ainda não foram conferidas */
    irmas: (c: f.CompraForestry) => compras.filter(x => x.id !== c.id && x.nota.e === c.nota.e && x.nota.f === c.nota.f && x.nota.t === c.nota.t && c.nota.f !== 'PF' && (x.situacao === 'revisar' || x.situacao === 'segura')),
    /** grava a nota da janela e, se pedido, as mesmas contas nas outras do fornecedor (o histórico, a data e o documento são só dela) */
    gravar: (compra: f.CompraForestry, m: MudancaDaNota & { d: string; c: string }, outras: readonly f.CompraForestry[]) =>
      decidir({ ...todasCom(outras, () => ({ d: m.d, c: m.c, ok: true })), [compra.id]: { ...m, ok: true } }),
    historicos: (e: number) => mes?.memoria.historicos(e) || [],
    historicoDe: (c: f.CompraForestry, conta: string) => mes?.memoria.historicoDe(c.nota.e, c.nota.f, c.nota.t, conta) || '',
    textoDoHistorico: (codigo: string) => mes?.memoria.textoDoHistorico(codigo) || '',
    /** a nota volta para as conferidas (a planilha se perdeu ou não foi importada) */
    devolver: (id: string) => decidir({ [id]: { saiu: null } }),
    importacoes: importacoes.map(x => ({ empresa: x.empresa, rotulo: x.empresa + ' · ' + x.nome, quantas: x.compras.length, valor: reais(soma(x.compras)) })),
    async baixar(e: number): Promise<{ bytes: Uint8Array; nome: string } | null> {
      const x = importacoes.find(i => i.empresa === e);
      if (!x || !await modal<boolean>({
        icone: 'download', titulo: 'Baixar a importação da ' + e + '?',
        texto: x.compras.length + ' nota(s), R$ ' + reais(soma(x.compras)) + '. Depois de importar no Contábil, não rode a integração do Fiscal de ' + rotuloDoMes(competencia) + ' nesta empresa: as notas entrariam em dobro.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Baixar .xls', valor: true, variante: 'btn-primary' }],
      })) return null;
      const saiu = new Date().toISOString();
      // primeiro a marca: sem ela gravada, a mesma nota poderia sair em duas planilhas
      if (!await decidir(todasCom(x.compras, () => ({ saiu })))) return null;
      return arquivo(e, x.compras);
    },
    /** o que já saiu: a empresa inteira e, com mais de um arquivo, cada um pela hora */
    deNovo: jaSairam.flatMap(x => [{ chave: String(x.empresa), empresa: x.empresa, saiu: '', rotulo: x.empresa + ' · ' + nomeDaEmpresa(x.empresa) + ' (' + x.compras.length + ' · R$ ' + reais(soma(x.compras)) + ')' },
      ...(x.lotes.length > 1 ? x.lotes.map(l => ({ chave: x.empresa + l.saiu, empresa: x.empresa, saiu: l.saiu, rotulo: x.empresa + ' · só o arquivo de ' + diaHora(l.saiu) + ' (' + l.compras.length + ')' })) : [])]),
    async baixarDeNovo(e: number, saiu: string): Promise<{ bytes: Uint8Array; nome: string } | null> {
      const x = jaSairam.find(i => i.empresa === e);
      const cs = saiu ? x?.lotes.find(l => l.saiu === saiu)?.compras : x?.compras;
      if (!cs?.length || !await modal<boolean>({
        icone: 'alert', titulo: 'Baixar de novo a ' + e + '?',
        texto: cs.length + ' nota(s), R$ ' + reais(soma(cs)) + ', que já saíram em ' + (saiu ? diaHora(saiu) : x!.lotes.map(l => diaHora(l.saiu)).join(' e ')) + '. Se algum desses arquivos já foi importado no Alterdata, importar este lança as notas em dobro.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Baixar de novo', valor: true, variante: 'btn-primary' }],
      })) return null;
      return arquivo(e, cs, ' (de novo)');
    },
  };
}
export type VmComprasForestry = ReturnType<typeof useComprasForestry>;
