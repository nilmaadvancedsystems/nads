// ViewModel da Área do Cliente por setor (30/12/2026: "redesenha isso do zero… separe por setor isso / Nao quero nada inutil,
// tudo usual"). Uma tela para o DP e outra para o Fiscal e Contábil, com as mesmas abas: o que espera a equipe (a primeira
// coisa na tela), o que espera o cliente, os documentos do mês, o que foi enviado e os concluídos. Cada pessoa abre na do
// setor dela; o Diretor, o Dono e o desenvolvedor trocam. As regras ficam em regras.ts; de onde lê e onde grava, em fonte.ts.
import { areaCliente as ac } from '@nads/core';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useModoDesenvolvedor } from '../../../../../comum/modoDesenvolvedor';
import { podeVerOutrosSetores } from '../../../casca/navegacao';
import { useOperador } from '../../../casca/operador';
import type { RecebidoDoCliente } from '../../../dados/areaCliente';
import { rotuloDaArea } from '../../../dados/documentosDaArea';
import { bate, dataEHora, haQuanto } from '../base/comum';
import { CENARIOS_DE_TESTE } from './dadosDeTeste';
import { useFonteDoSetor } from './fonte';
import {
  FILTROS_DO_MES, SETORES, aFazer, dpDaEmpresa, filaDoSetor, mesAnterior, mesDaEmpresa, noFiltroDoMes, ordemDoMes, setorDaPessoa, setoresDoPedido, textoDaEspera,
  type FiltroDoMes, type RelacaoDaEmpresa, type Setor,
} from './regras';
import { useArquivoAberto } from './useArquivoAberto';
import { useEnviarDoSetor } from './useEnviarDoSetor';
import { usePedidoAberto } from './usePedidoAberto';

export type AbaDoSetor = 'fazer' | 'cliente' | 'mes' | 'enviados' | 'concluidos';
export type FiltroDoDp = 'todas' | 'sem' | 'com';

const GUARDADO = 'nads.areaCliente.setor';
const lerSetor = (): Setor | null => { try { const s = sessionStorage.getItem(GUARDADO); return s === 'dp' || s === 'fiscal' ? s : null; } catch { return null; } };
/** 'Notas de entrada, Extrato Sicoob e mais 2' */
const algumas = (nomes: readonly string[], n = 3) => nomes.slice(0, n).join(', ') + (nomes.length > n ? ' e mais ' + (nomes.length - n) : '');
/** os concluídos na tela: os mais novos; o resto se acha pela busca */
const CONCLUIDOS_NA_TELA = 50;

export function useAreaDoSetor() {
  const agora = useMemo(() => new Date(), []);
  const { operador } = useOperador();
  const [dev] = useModoDesenvolvedor();
  const { fonte, cenario, ligarTeste, desligarTeste } = useFonteDoSetor(agora);

  // cada um abre no setor dele; quem vê os outros setores (Diretor, Dono, admin) e o desenvolvedor trocam
  const trocaDeSetor = podeVerOutrosSetores(operador) || !!operador?.desenvolvedor;
  const [escolhido, setEscolhido] = useState<Setor | null>(lerSetor);
  const setor: Setor = (trocaDeSetor && escolhido) || setorDaPessoa(operador?.departamento);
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

  const fila = filaDoSetor({ setor, chamados: fonte.chamados, recebidos: fonte.recebidos, agora, banco, conferido });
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
  const mesesDasEmpresas = noMes && setor === 'fiscal' ? fonte.empresas.map(e => mesDaEmpresa(e, relacaoDe(e.codigo, e.nome), porEmpresa.get(e.codigo) ?? [], mes)) : [];
  const relacaoDoMes = mesesDasEmpresas.filter(m => noFiltroDoMes(m, filtroDoMes) && bate(busca, m.codigo, m.nome)).sort(ordemDoMes);
  // DP: o que o cliente recebe do DP no mês (a pasta DEPARTAMENTO PESSOAL de cada empresa)
  const pastas = noMes && setor === 'dp' ? fonte.dpDoMes(mes) : null;
  const dpDasEmpresas = pastas ? fonte.empresas.map(e => dpDaEmpresa(e, pastas.de(e.codigo))) : [];
  const dpDoMes = dpDasEmpresas.filter(d => (filtroDoDp === 'todas' || (filtroDoDp === 'sem') === (d.total === 0)) && bate(busca, d.codigo, d.nome, d.resumo))
    .sort((a, b) => Number(a.total > 0) - Number(b.total > 0) || a.codigo - b.codigo);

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
    setAba('fazer'); setBusca('');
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
      if (trocaDeSetor) setEscolhido('fiscal');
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

  const contaFazer = aFazer(fila);
  return {
    carregando: fonte.carregando,
    erro: fonte.erro,
    exemplos: fonte.exemplos,
    setor, setores: SETORES, trocaDeSetor, trocarSetor,
    aba, setAba: (a: AbaDoSetor) => { setAba(a); setBusca(''); },
    abas: ([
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
      ...meses.map(m => ({ ...m, oQue: 'Documentos do mês', titulo: m.mes, noCliente: '', cancelado: false,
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
