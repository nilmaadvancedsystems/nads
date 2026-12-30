// ViewModel da Área do Cliente por setor (30/12/2026: "redesenha isso do zero… separe por setor isso / Nao quero nada inutil,
// tudo usual"). Uma tela para o DP e outra para o Fiscal e Contábil, com as mesmas abas: o que espera a equipe (a primeira
// coisa na tela), o que espera o cliente, os documentos do mês, o que foi enviado e os concluídos. Cada pessoa abre na do
// setor dela; o Diretor, o Dono e o desenvolvedor trocam. As regras ficam em regras.ts; de onde lê e onde grava, em fonte.ts.
import { areaCliente as ac } from '@nads/core';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useModoDesenvolvedor } from '../../../../../comum/modoDesenvolvedor';
import { useNovidade } from '../../../../../comum/novidades';
import { podeVerOutrosSetores } from '../../../casca/navegacao';
import { useOperador } from '../../../casca/operador';
import type { RecebidoDoCliente } from '../../../dados/areaCliente';
import { rotuloDaArea } from '../../../dados/documentosDaArea';
import { bate, dataEHora, haQuanto } from '../base/comum';
import { CENARIOS_DE_TESTE } from './dadosDeTeste';
import { useFonteDoSetor } from './fonte';
import {
  COLUNAS_DO_DP, FILTROS_DO_MES, SETORES, TRES_SETORES, aFazer, dpDaEmpresa, filaDoSetor, linhaNoFiltro, mesAnterior, mesDaEmpresa, noFiltroDoMes, ordemDoMes, ordemDoPlanilhao, planilhao, setorDaPessoa,
  setorDoRecebido, setoresDoPedido, textoDaEspera, type CasaDoPlanilhao, type FiltroDoMes, type RelacaoDaEmpresa, type Setor,
} from './regras';
import { useArquivoAberto } from './useArquivoAberto';
import { useEnviarDoSetor } from './useEnviarDoSetor';
import { usePedidoAberto } from './usePedidoAberto';

export type AbaDoSetor = 'fazer' | 'cliente' | 'mes' | 'enviados' | 'concluidos';
export type FiltroDoDp = 'todas' | 'sem' | 'com';

const GUARDADO = 'nads.areaCliente.setor';
const lerSetor = (): Setor | null => { try { const s = sessionStorage.getItem(GUARDADO); return s === 'dp' || s === 'fiscal' || s === 'contabil' ? s : null; } catch { return null; } };
/** 'Notas de entrada, Extrato Sicoob e mais 2' */
const algumas = (nomes: readonly string[], n = 3) => nomes.slice(0, n).join(', ') + (nomes.length > n ? ' e mais ' + (nomes.length - n) : '');
/** os concluídos na tela: os mais novos; o resto se acha pela busca */
const CONCLUIDOS_NA_TELA = 50;

export function useAreaDoSetor() {
  const agora = useMemo(() => new Date(), []);
  const { operador } = useOperador();
  const [dev] = useModoDesenvolvedor();
  // os três setores, o planilhão e a tela mais limpa (30/12/2026): só no dev até o Vitor autorizar
  const tres = useNovidade('area-cliente-tres-setores');
  const { fonte, cenario, ligarTeste, desligarTeste } = useFonteDoSetor(agora, tres);

  // cada um abre no setor dele; quem vê os outros setores (Diretor, Dono, admin) e o desenvolvedor trocam
  const trocaDeSetor = podeVerOutrosSetores(operador) || !!operador?.desenvolvedor;
  const [escolhido, setEscolhido] = useState<Setor | null>(lerSetor);
  const daPessoa = (trocaDeSetor && escolhido) || setorDaPessoa(operador?.departamento, tres);
  const setor: Setor = daPessoa === 'contabil' && !tres ? 'fiscal' : daPessoa;
  // "Vista pelo DP" só vale quando quem abre é do DP; no teste, a visão do DP faz esse papel
  const doDp = fonte.teste ? setor === 'dp' : operador?.departamento === 'dp';

  const [aba, setAba] = useState<AbaDoSetor>('fazer');
  const [busca, setBusca] = useState('');
  const [mes, setMes] = useState(() => mesAnterior(agora));
  const [filtroDoMes, setFiltroDoMes] = useState<FiltroDoMes>('todas');
  const [filtroDoDp, setFiltroDoDp] = useState<FiltroDoDp>('todas');

  // a relação de cada empresa, lida do cadastro uma vez por desenho da tela
  const relacoes = new Map<number, RelacaoDaEmpresa>();
  const relacaoDe = (codigo: number, nome = ''): RelacaoDaEmpresa => {
    let r = relacoes.get(codigo);
    if (!r) { r = fonte.relacaoDe({ codigo, nome: nome || fonte.empresas.find(e => e.codigo === codigo)?.nome || '' }); relacoes.set(codigo, r); }
    return r;
  };
  const banco = (codigo: number, id: string) => relacaoDe(codigo).empresa.bancos.find(b => b.id === id)?.nome ?? '';
  const conferido = (codigo: number, competencia: string, item: string) => relacaoDe(codigo).conferidos.includes(competencia + ':' + item);

  const fila = filaDoSetor({ setor, chamados: fonte.chamados, recebidos: fonte.recebidos, agora, banco, conferido, tres });
  const responsavelDe = (codigo: number | null) => (codigo == null ? '' : fonte.empresas.find(e => e.codigo === codigo)?.responsavel ?? '');
  // o responsável só aparece para quem vê empresas de mais de uma pessoa, e só no Fiscal e Contábil (o DP atende todas)
  const mostraResponsavel = setor === 'fiscal' && new Set(fonte.empresas.map(e => e.responsavel).filter(Boolean)).size > 1;

  const comEspera = <T extends { dias: number; desde: string; codigo: number | null }>(l: T) =>
    ({ ...l, espera: textoDaEspera(l.dias), desdeCompleto: dataEHora(l.desde), responsavel: mostraResponsavel ? responsavelDe(l.codigo) : '' });
  const naBusca = (l: { codigo: number | null; empresa: string; titulo?: string; oQue?: string; detalhe?: string; nome?: string }) => bate(busca, l.codigo, l.empresa, l.titulo, l.oQue, l.detalhe, l.nome);
  const mmAaaa = (competencia: string) => competencia.slice(5, 7) + '/' + competencia.slice(0, 4);

  const pedidos = fila.pedidos.filter(naBusca).map(comEspera);
  const meses = fila.meses.filter(naBusca).map(m => ({ ...comEspera(m), mes: mmAaaa(m.competencia) }));
  const arquivos = fila.arquivos.filter(naBusca).map(comEspera);
  const comOCliente = fila.comOCliente.filter(naBusca).map(comEspera);
  const concluidosTodos = fila.concluidos.filter(naBusca);
  const concluidos = concluidosTodos.slice(0, CONCLUIDOS_NA_TELA).map(l => ({ ...l, quando: haQuanto(l.desde, agora), quandoCompleto: dataEHora(l.desde) }));

  // ---------- os documentos do mês ----------
  const noMes = aba === 'mes';
  const porEmpresa = useMemo(() => {
    const m = new Map<number, RecebidoDoCliente[]>();
    for (const r of fonte.recebidos) { const l = m.get(r.codigo); if (l) l.push(r); else m.set(r.codigo, [r]); }
    return m;
  }, [fonte.recebidos]);
  // Fiscal e Contábil: o que cada empresa mandou no mês, o que falta e o que foi conferido
  const mesesDasEmpresas = noMes && (tres || setor === 'fiscal') ? fonte.empresas.map(e => mesDaEmpresa(e, relacaoDe(e.codigo, e.nome), porEmpresa.get(e.codigo) ?? [], mes)) : [];
  const relacaoDoMes = tres ? [] : mesesDasEmpresas.filter(m => noFiltroDoMes(m, filtroDoMes) && bate(busca, m.codigo, m.nome)).sort(ordemDoMes);
  // DP: o que o cliente recebe do DP no mês (a pasta DEPARTAMENTO PESSOAL de cada empresa)
  const pastas = noMes && (tres || setor === 'dp') ? fonte.dpDoMes(mes) : null;
  const dpDasEmpresas = pastas ? fonte.empresas.map(e => dpDaEmpresa(e, pastas.de(e.codigo))) : [];
  const dpDoMes = dpDasEmpresas.filter(d => (filtroDoDp === 'todas' || (filtroDoDp === 'sem') === (d.total === 0)) && bate(busca, d.codigo, d.nome, d.resumo))
    .sort((a, b) => Number(a.total > 0) - Number(b.total > 0) || a.codigo - b.codigo);

  // o planilhão (30/12/2026: "um planilhao com o check de cada um que foi conferido e aceito, para que todos os setores tenham
  // acesso a suas empresas"): os três setores lado a lado, o de quem está vendo primeiro
  const folha = planilhao(tres ? mesesDasEmpresas : []);
  const dpPorCodigo = new Map(dpDasEmpresas.map(d => [d.codigo, d]));
  const doDpNaCasa = (codigo: number, coluna: string) => dpPorCodigo.get(codigo)?.grupos.filter(g => COLUNAS_DO_DP.find(c => c.id === coluna)!.tem(g.categoria)).flatMap(g => g.arquivos) ?? [];
  const noFiltro = (l: (typeof folha.linhas)[number], f: FiltroDoMes) => setor !== 'dp' ? linhaNoFiltro(l, folha.colunas, setor, f)
    : f === 'todas' || (f === 'completas') === !!dpPorCodigo.get(l.codigo)?.total;
  const linhasDaFolha = folha.linhas.filter(l => noFiltro(l, filtroDoMes) && bate(busca, l.codigo, l.nome))
    .sort(setor === 'dp' ? (a, b) => a.codigo - b.codigo : ordemDoPlanilhao(folha.colunas, setor));
  // cada setor confere o que é dele; quem troca de setor (Diretor, Dono) confere todos
  const podeConferir = (s: Setor) => trocaDeSetor || s === setor;
  const [casa, setCasa] = useState<{ codigo: number; coluna: string } | null>(null);
  const linhaDaCasa = casa ? folha.linhas.find(l => l.codigo === casa.codigo) : undefined;
  const casaAberta = linhaDaCasa?.casas.find(c => c.coluna === casa!.coluna);
  const colunaDaCasa = folha.colunas.find(c => c.id === casa?.coluna);
  const colunaDoDp = COLUNAS_DO_DP.find(c => c.id === casa?.coluna);

  // ---------- os enviados ----------
  const nomeDaEmpresa = (codigo: string | number) => (fonte.empresas.find(e => String(e.codigo) === String(codigo)) ?? fonte.empresasDosImpostos.find(e => String(e.codigo) === String(codigo)))?.nome ?? '';
  const enviados = fonte.enviados.filter(x => bate(busca, x.nome, x.codigo, nomeDaEmpresa(x.codigo)))
    .map(x => ({ ...x, empresa: nomeDaEmpresa(x.codigo), areaRotulo: rotuloDaArea(x.area), quando: haQuanto(x.criadoEm, agora), quandoCompleto: dataEHora(x.criadoEm) }));

  // ---------- as janelas ----------
  const pedido = usePedidoAberto(fonte, setor, doDp, agora);
  const arquivo = useArquivoAberto(fonte, banco);
  const enviar = useEnviarDoSetor(fonte, setor, () => setAba('enviados'));

  function trocarSetor(s: Setor) {
    setEscolhido(s);
    try { sessionStorage.setItem(GUARDADO, s); } catch { /* sem sessionStorage, vale só nesta tela */ }
    if (!tres) setAba('fazer');
    setBusca(''); setFiltroDoMes('todas'); setCasa(null);
  }
  function irParaOMes(competencia: string, empresa: string) { setAba('mes'); setMes(competencia); setFiltroDoMes('todas'); setBusca(empresa); }

  // as notificações e os links antigos chegam com ?abrir=<id> (pedido ou arquivo) ou ?relacao=AAAA-MM&empresa=<código>: abre uma
  // vez, no setor certo, e tira o parâmetro do endereço
  const [params, setParams] = useSearchParams();
  const paraAbrir = params.get('abrir'), paraARelacao = params.get('relacao');
  useEffect(() => {
    if ((!paraAbrir && !paraARelacao) || fonte.carregando) return;
    const codigo = params.get('empresa') || '';
    setParams(p => { const n = new URLSearchParams(p); n.delete('abrir'); n.delete('relacao'); n.delete('empresa'); return n; }, { replace: true });
    if (paraARelacao) {
      if (!/^\d{4}-\d{2}$/.test(paraARelacao)) return;
      if (trocaDeSetor && (!tres || setor === 'dp')) setEscolhido('fiscal');
      irParaOMes(paraARelacao, fonte.empresas.find(e => String(e.codigo) === codigo)?.nome || codigo);
      return;
    }
    const c = fonte.chamados.find(x => x.id === paraAbrir);
    if (c) {
      const setores = setoresDoPedido(c);
      if (trocaDeSetor && !setores.includes(setor)) setEscolhido(setores[0]);
      pedido.abrir(c.id);
    } else if (paraAbrir && fonte.recebidos.some(r => r.id === paraAbrir)) arquivo.abrir(paraAbrir, [paraAbrir]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paraAbrir, paraARelacao, fonte.carregando]);

  /** Os arquivos que esperam o visto na linha, do setor da casa: as setas da janela passam por eles. */
  const esperando = (casas: readonly CasaDoPlanilhao[]) => casas.flatMap(c => c.itens.filter(i => i.situacao === 'enviado').flatMap(i => i.arquivos.map(a => a.r.id)));
  function abrirCasa(codigo: number, c: CasaDoPlanilhao) {
    const linha = folha.linhas.find(l => l.codigo === codigo);
    const doSetorDaCasa = folha.colunas.find(x => x.id === c.coluna)?.setor;
    // um documento só esperando o visto: abre direto nele
    if (linha && c.situacao === 'conferir' && c.itens.length === 1 && c.itens[0].arquivos.length) {
      arquivo.abrir(c.itens[0].arquivos[0].r.id, esperando(linha.casas.filter((_, i) => folha.colunas[i].setor === doSetorDaCasa)));
    } else setCasa({ codigo, coluna: c.coluna });
  }
  const setorDoArquivo = arquivo.aberto ? setorDoRecebido(arquivo.aberto) : null;
  const nomeDoSetor = (s: Setor) => TRES_SETORES.find(x => x.valor === s)!.rotulo;

  const contaFazer = aFazer(fila);
  return {
    carregando: fonte.carregando,
    erro: fonte.erro,
    exemplos: fonte.exemplos,
    tres,
    setor, setores: tres ? TRES_SETORES : SETORES, trocaDeSetor, trocarSetor,
    aba, setAba: (a: AbaDoSetor) => { setAba(a); setBusca(''); setCasa(null); },
    abas: tres ? ([
      { id: 'fazer', rotulo: 'A fazer', icone: 'checklist', conta: contaFazer },
      { id: 'mes', rotulo: 'Planilhão', icone: 'pasta', conta: 0 },
      { id: 'cliente', rotulo: 'Com o cliente', icone: 'clock', conta: fila.comOCliente.length },
      { id: 'enviados', rotulo: 'Enviados', icone: 'upload', conta: 0 },
      { id: 'concluidos', rotulo: 'Concluídos', icone: 'checkCircle', conta: 0 },
    ] as const) : ([
      { id: 'fazer', rotulo: 'A fazer', icone: 'checklist', conta: contaFazer },
      { id: 'cliente', rotulo: 'Com o cliente', icone: 'clock', conta: fila.comOCliente.length },
      { id: 'mes', rotulo: 'Documentos do mês', icone: 'pasta', conta: 0 },
      { id: 'enviados', rotulo: 'Enviados ao cliente', icone: 'upload', conta: 0 },
      { id: 'concluidos', rotulo: 'Concluídos', icone: 'checkCircle', conta: 0 },
    ] as const),
    busca, setBusca,
    mostraResponsavel,

    // A fazer: os pedidos, os meses com documento para conferir e os arquivos soltos numa fila só, o mais antigo primeiro
    fazer: [
      ...pedidos.map(l => ({ ...l, abrir: () => pedido.abrir(l.id) })),
      ...meses.map(m => ({ ...m, oQue: tres ? 'Documentos' : 'Documentos do mês', titulo: m.mes, noCliente: '', cancelado: false,
        detalhe: [m.paraConferir ? m.paraConferir + ' para conferir' : m.avisoIds.length > 1 ? 'O cliente avisou ' + m.avisoIds.length + ' vezes que enviou' : 'O cliente avisou que enviou', algumas(m.documentos)].filter(Boolean).join(' · '),
        proximo: 'Conferir os documentos', abrir: () => irParaOMes(m.competencia, m.empresa) })),
      ...arquivos.map(a => ({ ...a, titulo: a.oQue, oQue: 'Arquivo', detalhe: a.nome, noCliente: '', cancelado: false, proximo: 'Ver e aprovar', abrir: () => arquivo.abrir(a.id, arquivos.map(x => x.id)) })),
    ].sort((x, y) => x.desde.localeCompare(y.desde)),
    /** tem coisa esperando a equipe, mas a busca escondeu */
    fazerSemBusca: contaFazer,
    atrasados: [...fila.pedidos, ...fila.meses, ...fila.arquivos].filter(l => l.tom === 'atrasado').length,
    comOCliente, totalComOCliente: fila.comOCliente.length,
    concluidos, totalConcluidos: fila.concluidos.length, concluidosEscondidos: concluidosTodos.length - concluidos.length,
    abrirPedido: (id: string) => pedido.abrir(id),

    // Documentos do mês
    mes, setMes,
    carregandoMes: !!pastas && !pastas.carregado,
    relacaoDoMes, totalDeEmpresas: fonte.empresas.length,
    filtroDoMes, setFiltroDoMes,
    filtrosDoMes: FILTROS_DO_MES.map(f => ({ valor: f.valor, rotulo: f.rotulo + ' (' + mesesDasEmpresas.filter(m => noFiltroDoMes(m, f.valor)).length + ')' })),
    conferir: (e: { codigo: number; nome: string }, item: { id: string; rotulo: string }, feito: boolean) => fonte.conferir(e, mes, item, feito),
    /** o aviso "Enviar para a contabilidade" que ainda está aberto para a empresa neste mês */
    avisoDoMes: (codigo: number) => fila.meses.find(m => m.codigo === codigo && m.competencia === mes && m.avisoId)?.avisoId ?? '',
    dpDoMes, filtroDoDp, setFiltroDoDp,
    filtrosDoDp: [
      { valor: 'sem', rotulo: 'Sem documento (' + dpDasEmpresas.filter(d => !d.total).length + ')' },
      { valor: 'com', rotulo: 'Com documento (' + dpDasEmpresas.filter(d => d.total).length + ')' },
    ],
    tamanho: (bytes: number) => ac.tamanhoLegivel(bytes),

    // o planilhão
    planilhao: {
      // o setor de quem está vendo vem primeiro, colado no nome da empresa
      grupos: [...TRES_SETORES].sort((a, b) => Number(b.valor === setor) - Number(a.valor === setor) || ['fiscal', 'contabil', 'dp'].indexOf(a.valor) - ['fiscal', 'contabil', 'dp'].indexOf(b.valor)).map(s => ({
        setor: s.valor, rotulo: s.rotulo, meu: s.valor === setor,
        colunas: s.valor === 'dp' ? COLUNAS_DO_DP.filter(c => !['pro-labore', 'outros-dp'].includes(c.id) || dpDasEmpresas.some(d => doDpNaCasa(d.codigo, c.id).length)).map(c => ({ id: c.id, rotulo: c.rotulo })) : folha.colunas.filter(c => c.setor === s.valor).map(c => ({ id: c.id, rotulo: c.rotulo })),
      })).filter(g => g.colunas.length),
      linhas: linhasDaFolha.map(l => ({ codigo: l.codigo, nome: l.nome, aviso: fila.meses.find(m => m.codigo === l.codigo && m.competencia === mes && m.avisoId)?.avisoId ?? '',
        casa: (coluna: string) => l.casas.find(c => c.coluna === coluna) ?? null, doDp: (coluna: string) => doDpNaCasa(l.codigo, coluna).length })),
      vazio: !folha.linhas.length,
      filtros: setor === 'dp'
        ? [{ valor: 'faltando', rotulo: 'Sem documento do DP (' + folha.linhas.filter(l => noFiltro(l, 'faltando')).length + ')' }, { valor: 'completas', rotulo: 'Com documento do DP (' + folha.linhas.filter(l => noFiltro(l, 'completas')).length + ')' }]
        : FILTROS_DO_MES.map(f => ({ valor: f.valor, rotulo: f.rotulo + ' (' + folha.linhas.filter(l => noFiltro(l, f.valor)).length + ')' })),
      carregandoDp: !!pastas && !pastas.carregado,
      abrirCasa,
      abrirDoDp: (codigo: number, coluna: string) => setCasa({ codigo, coluna }),
    },
    /** a casa clicada: os documentos dela, com o arquivo e o visto */
    casa: linhaDaCasa && (casaAberta || colunaDoDp) ? {
      codigo: linhaDaCasa.codigo, nome: linhaDaCasa.nome, mes: mmAaaa(mes),
      titulo: colunaDaCasa?.rotulo ?? colunaDoDp!.rotulo,
      itens: casaAberta?.itens ?? [],
      doDp: colunaDoDp ? doDpNaCasa(linhaDaCasa.codigo, colunaDoDp.id) : [],
      podeConferir: !!colunaDaCasa && podeConferir(colunaDaCasa.setor),
      setor: colunaDaCasa ? nomeDoSetor(colunaDaCasa.setor) : 'DP',
      conferir: (item: { id: string; rotulo: string }, feito: boolean) => fonte.conferir(linhaDaCasa, mes, item, feito),
      abrirArquivo: (id: string) => { setCasa(null); arquivo.abrir(id, (casaAberta?.itens ?? []).flatMap(i => i.arquivos.map(a => a.r.id))); },
      enviar: () => { setCasa(null); enviar.abrir({ codigo: linhaDaCasa.codigo, nome: linhaDaCasa.nome }, colunaDoDp ? 'dp' : setor === 'contabil' ? 'contabil' : setor === 'dp' ? 'dp' : undefined); },
      fechar: () => setCasa(null),
    } : null,
    /** o arquivo aberto é de outro setor: só olhar */
    soVer: tres && setorDoArquivo && !podeConferir(setorDoArquivo) ? 'Quem confere é o ' + nomeDoSetor(setorDoArquivo) : '',

    enviados, totalEnviados: fonte.enviados.length,
    pedido, arquivo, enviar,

    // os dados de teste (só no modo desenvolvedor)
    dev,
    teste: fonte.teste,
    cenario,
    cenarios: CENARIOS_DE_TESTE,
    ligarTeste(c: (typeof CENARIOS_DE_TESTE)[number]['valor']) { pedido.fechar(); arquivo.fechar(); enviar.fechar(); setBusca(''); setAba('fazer'); setMes(mesAnterior(agora)); ligarTeste(c); },
    desligarTeste() { pedido.fechar(); arquivo.fechar(); enviar.fechar(); setBusca(''); setAba('fazer'); desligarTeste(); },
  };
}
