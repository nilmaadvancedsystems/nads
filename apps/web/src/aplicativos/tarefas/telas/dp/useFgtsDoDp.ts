// ViewModel de DP › FGTS Digital (07/10/2026: "tenho que baixar FGTS toda vez pelo site do governo manualmente… daria
// pra mandar a vm fazer isso?"): os clientes do DP com folha no mês (o movimento Folha), o CNPJ (do cadastro do Entregas), o último pedido
// de cada um ao robô e o estado do robô (o certificado do escritório). Pedir: um cliente (Ensaio ou Emitir) ou todos os
// que faltam. A guia pronta baixa o PDF; os passos do robô (o que ele viu em cada tela) abrem numa janela.
import { tarefas as t } from '@nads/core';
import { baixarBytes, useRetorno } from '@nads/ui';
import { useState } from 'react';
import { competenciasDoDp, guardarCompetenciaDoDp } from '../../casca/navegacao';
import { useFgts, useGmailDoEntregas } from '../../dados/repo';
import type { ModoFgts, PedidoFgts } from '../../dados/fgts';
import { useClientesDoDp } from './useClientesDoDp';
import { documentoCombina } from '../../../../comum/documentoNaBusca';

export type SituacaoFgts = 'sem-cnpj' | 'nada' | 'fila' | 'trabalhando' | 'verificacao' | 'emitida' | 'ensaio-ok' | 'erro' | 'captcha' | 'cancelada';
export type FiltroFgts = 'todos' | 'faltam' | 'emitidas' | 'problemas';

export function situacaoDoPedido(p: PedidoFgts | undefined, temCnpj: boolean): SituacaoFgts {
  if (!temCnpj) return 'sem-cnpj';
  if (!p) return 'nada';
  if (p.status === 'pendente') return 'fila';
  if (p.status === 'trabalhando') return 'trabalhando';
  if (p.status === 'verificacao') return 'verificacao';
  if (p.status === 'captcha') return 'captcha';
  if (p.status === 'erro') return 'erro';
  if (p.status === 'cancelado') return 'cancelada';
  if (p.status === 'pronto') return p.modo === 'emitir' ? 'emitida' : 'ensaio-ok';
  return 'nada';
}

/** o responsável como nas Obrigações (Vitor, 08/10/2026: "igual às Obrigações"): HEVERTON → Heverton, GUSTAVO.P → Gustavo.P */
const nomeDe = (r: string) => (r ? r.split('.').map(p => p.charAt(0) + p.slice(1).toLowerCase()).join('.') : '');
/** marcar para o lote: tem CNPJ e não está com o robô */
const podeMarcar = (situacao: SituacaoFgts, cnpj: string) => !!cnpj && !['fila', 'trabalhando', 'verificacao'].includes(situacao);

export function useFgtsDoDp() {
  const repo = useFgts();
  const gmail = useGmailDoEntregas();
  const { toast, modal } = useRetorno();
  const { lista: competencias, padrao } = competenciasDoDp(12);
  const [competencia, setCompetencia] = useState(padrao);
  const [filtro, setFiltro] = useState<FiltroFgts>('todos');
  const [busca, setBusca] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [aberto, setAberto] = useState<string | null>(null);
  const [pedindo, setPedindo] = useState(false);
  // o que cada linha está fazendo ("cancelar:<id>", "baixar:<id>", "pedir:<código>"): o botão dela mostra que trabalha e trava (revisão da UI, 18/10/2026)
  const [fazendo, setFazendo] = useState<ReadonlySet<string>>(new Set());
  const comLinha = async (chave: string, f: () => Promise<void>) => {
    if (fazendo.has(chave)) return;
    setFazendo(s => new Set(s).add(chave));
    try { await f(); } finally { setFazendo(s => { const n = new Set(s); n.delete(chave); return n; }); }
  };
  // as marcadas para o lote (Vitor, 08/10/2026: "marcar várias e emitir")
  const [marcadas, setMarcadas] = useState<ReadonlySet<number>>(new Set());
  const doDp = useClientesDoDp(competencia);
  const robo = repo.robo();
  const { carregados, porCnpj } = repo.pedidos(competencia);
  const clientesDoEntregas = gmail.clientes();
  // o do Entregas pelo código, também dos clientes inativos lá (21/10/2026)
  const cnpjDoCodigo = gmail.documentos();

  const todas = doDp.clientes
    // só quem tem folha no mês (Vitor, 07/10/2026: "só apareça na emissão do FGTS empresas que tem folha"): o movimento do DP
    .filter(c => c.movimento === 'Folha')
    .map(c => {
      // nos exemplos não há cadastro do Entregas: um CNPJ inventado pelo código, para a tela andar
      // primeiro o do Cadastro (o nads vale; cadastrado nas Configurações do DP, 20/10/2026), depois o do Entregas
      const cnpj = c.cadastro?.cnpj || cnpjDoCodigo.get(c.codigo) || (repo.exemplos ? String(c.codigo).padStart(8, '0') + '000100' : '');
      const pedido = cnpj ? porCnpj.get(cnpj) : undefined;
      const situacao = situacaoDoPedido(pedido, !!cnpj);
      return { codigo: c.codigo, nome: c.nomeNaTela, cnpj, responsavel: nomeDe(c.responsavel), pedido, situacao, podeMarcar: podeMarcar(situacao, cnpj) };
    })
    .sort((a, b) => a.codigo - b.codigo);
  const q = busca.trim().toLowerCase();
  const doResponsavel = responsavel ? todas.filter(l => l.responsavel === responsavel) : todas;
  const linhas = doResponsavel.filter(l => (!q || l.nome.toLowerCase().includes(q) || String(l.codigo).includes(q) || documentoCombina(l.cnpj, q, 1))
    && (filtro === 'todos' || (filtro === 'emitidas' ? l.situacao === 'emitida' : filtro === 'problemas' ? ['erro', 'captcha', 'sem-cnpj'].includes(l.situacao) : !['emitida', 'sem-cnpj'].includes(l.situacao))));
  const faltam = doResponsavel.filter(l => l.cnpj && ['nada', 'erro', 'ensaio-ok', 'cancelada'].includes(l.situacao));

  const marcadasValidas = todas.filter(l => l.podeMarcar && marcadas.has(l.codigo));
  // o lote marcado em duas partes (Vitor, 09/10/2026: "baixar em lote"): as que faltam emitir e as já emitidas (para baixar)
  const marcadasParaEmitir = marcadasValidas.filter(l => l.situacao !== 'emitida');
  const marcadasEmitidas = marcadasValidas.filter(l => l.situacao === 'emitida' && l.pedido);
  const emitidasNaTela = linhas.filter(l => l.situacao === 'emitida' && l.pedido);
  const [baixando, setBaixando] = useState(false);
  const reais = (v: string) => Number(String(v || '').replace(/\./g, '').replace(',', '.')) || 0;
  const totalEmitido = todas.filter(l => l.situacao === 'emitida').reduce((s, l) => s + reais(l.pedido?.valor || ''), 0);
  // o robô agora (Vitor, 08/10/2026: "acompanhar o robô"): a empresa com ele, o último passo e a fila do lote
  const comORobo = todas.find(l => l.situacao === 'trabalhando' || l.situacao === 'verificacao') || null;
  const ultimoPasso = comORobo?.pedido?.passos[comORobo.pedido.passos.length - 1];
  const naFila = todas.filter(l => l.situacao === 'fila').sort((a, b) => (a.pedido?.criadoEm || '').localeCompare(b.pedido?.criadoEm || ''));

  async function pedir(l: (typeof todas)[number], modo: ModoFgts) {
    if (!l.cnpj) return;
    await repo.pedir({ cnpj: l.cnpj, codigo: l.codigo, empresa: l.nome, competencia, modo });
  }

  return {
    exemplos: repo.exemplos,
    robo,
    carregando: !carregados || !clientesDoEntregas.carregados,
    competencia,
    competencias: competencias.map(c => ({ valor: c, rotulo: t.rotuloCompetencia(c) })),
    /** a competência do DP é a mesma em todas as páginas (21/10/2026) */
    setCompetencia: (c: string) => { guardarCompetenciaDoDp(c); setCompetencia(c); setMarcadas(new Set()); },
    filtro, setFiltro, busca, setBusca,
    responsavel, setResponsavel,
    responsaveis: [...new Set(todas.map(l => l.responsavel).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    contagem: {
      todos: doResponsavel.length,
      faltam: doResponsavel.filter(l => !['emitida', 'sem-cnpj'].includes(l.situacao)).length,
      emitidas: doResponsavel.filter(l => l.situacao === 'emitida').length,
      problemas: doResponsavel.filter(l => ['erro', 'captcha', 'sem-cnpj'].includes(l.situacao)).length,
      andando: doResponsavel.filter(l => l.situacao === 'fila' || l.situacao === 'trabalhando' || l.situacao === 'verificacao').length,
    },
    linhas,
    faltam: faltam.length,
    pedindo,
    /** a linha está trabalhando (o botão dela mostra a rodinha e trava) */
    fazendo: (chave: string) => fazendo.has(chave),
    async pedir(codigo: number, modo: ModoFgts) {
      const l = todas.find(x => x.codigo === codigo);
      if (!l) return;
      await comLinha('pedir:' + codigo, async () => { try { await pedir(l, modo); } catch (e) { toast('Não consegui pedir: ' + (e instanceof Error ? e.message : String(e))); } });
    },
    /** pede a guia de todos os que ainda não têm (nem estão na fila) */
    async emitirTodas() {
      if (pedindo || !faltam.length) return;
      const ok = await modal({ icone: 'fileDown', titulo: 'Emitir ' + faltam.length + (faltam.length === 1 ? ' guia?' : ' guias?'),
        texto: 'O robô emite o FGTS de ' + t.rotuloCompetencia(competencia) + ' de cada cliente que falta' + (responsavel ? ' de ' + responsavel : '') + '.',
        botoes: [{ rotulo: 'Emitir', valor: true, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }] });
      if (!ok) return;
      setPedindo(true);
      try {
        for (const l of faltam) await pedir(l, 'emitir');
        toast(faltam.length + (faltam.length === 1 ? ' guia pedida' : ' guias pedidas') + ' ao robô.');
      } catch (e) { toast('Parou no meio: ' + (e instanceof Error ? e.message : String(e))); } finally { setPedindo(false); }
    },
    /** cancela o pedido na fila ou com o robô (Vitor, 09/10/2026: "botão de cancelar requisição") */
    async cancelar(id: string) {
      await comLinha('cancelar:' + id, async () => { try { await repo.cancelar(id); toast('Pedido cancelado.'); } catch (e) { toast('Não consegui cancelar: ' + (e instanceof Error ? e.message : String(e))); } });
    },
    async baixar(p: PedidoFgts) {
      await comLinha('baixar:' + p.id, async () => {
        try {
          const a = await repo.pdf(p.id);
          if (!a) { toast('O PDF não está no pedido.'); return; }
          baixarBytes(Uint8Array.from(atob(a.base64), ch => ch.charCodeAt(0)), a.nome, 'application/pdf');
        } catch (e) { toast('Não consegui baixar o PDF: ' + (e instanceof Error ? e.message : String(e))); }
      });
    },
    /** o lote marcado */
    marcadas: marcadasValidas.length,
    marcadasParaEmitir: marcadasParaEmitir.length,
    /** o lote para baixar: as emitidas marcadas, ou todas as emitidas da tela */
    paraBaixar: (marcadasValidas.length ? marcadasEmitidas : emitidasNaTela).length,
    baixando,
    totalEmitido: totalEmitido ? totalEmitido.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '',
    /** as guias do lote num .zip (um PDF por cliente) */
    async baixarLote() {
      const lista = marcadasValidas.length ? marcadasEmitidas : emitidasNaTela;
      if (baixando || !lista.length) return;
      setBaixando(true);
      try {
        const arquivos: { nome: string; bytes: Uint8Array }[] = [];
        for (const l of lista) {
          const a = await repo.pdf(l.pedido!.id);
          if (a) arquivos.push({ nome: l.codigo + ' - ' + (a.nome || 'FGTS.pdf'), bytes: Uint8Array.from(atob(a.base64), ch => ch.charCodeAt(0)) });
        }
        if (!arquivos.length) { toast('Nenhum PDF encontrado nessas guias.'); return; }
        baixarBytes(t.zipSemCompressao(arquivos), 'FGTS ' + competencia.slice(5, 7) + '-' + competencia.slice(0, 4) + ' (' + arquivos.length + ' guias).zip', 'application/zip');
        if (arquivos.length < lista.length) toast((lista.length - arquivos.length) + ' guia(s) sem PDF ficaram de fora.');
      } catch (e) { toast('Não deu para baixar: ' + (e instanceof Error ? e.message : String(e))); } finally { setBaixando(false); }
    },
    marcada: (codigo: number) => marcadas.has(codigo),
    alternarMarca: (codigo: number) => setMarcadas(m => { const n = new Set(m); if (n.has(codigo)) n.delete(codigo); else n.add(codigo); return n; }),
    /** todas as que dá para marcar, na tela (com os filtros), ou nenhuma */
    marcarTodas: (sim: boolean) => setMarcadas(sim ? new Set(linhas.filter(l => l.podeMarcar).map(l => l.codigo)) : new Set()),
    todasMarcadas: linhas.some(l => l.podeMarcar) && linhas.filter(l => l.podeMarcar).every(l => marcadas.has(l.codigo)),
    async emitirMarcadas() {
      if (pedindo || !marcadasParaEmitir.length) return;
      setPedindo(true);
      try {
        for (const l of marcadasParaEmitir) await pedir(l, 'emitir');
        toast(marcadasParaEmitir.length + (marcadasParaEmitir.length === 1 ? ' guia pedida' : ' guias pedidas') + ' ao robô.');
        setMarcadas(new Set());
      } catch (e) { toast('Parou no meio: ' + (e instanceof Error ? e.message : String(e))); } finally { setPedindo(false); }
    },
    /** o robô agora: a empresa com ele e o último passo; a fila do lote */
    roboAgora: comORobo && comORobo.pedido ? {
      codigo: comORobo.codigo, nome: comORobo.nome, situacao: comORobo.situacao, pedidoId: comORobo.pedido.id,
      modo: comORobo.pedido.modo, passo: ultimoPasso?.nome || 'começando', quando: ultimoPasso?.quando || comORobo.pedido.criadoEm,
    } : null,
    fila: naFila.map(l => ({ codigo: l.codigo, nome: l.nome })),
    aberto: aberto ? todas.find(l => l.pedido?.id === aberto) || null : null,
    abrir: (id: string) => setAberto(id),
    fechar: () => setAberto(null),
    telas: repo.telas,
    /** os pedidos esperando a pessoa na verificação do gov.br (a faixa no alto abre a tela ao vivo) */
    verificando: todas.filter(l => l.situacao === 'verificacao'),
    aoVivo: repo.aoVivo,
    clicarNaTela: (id: string, x: number, y: number) => { void repo.clicar(id, x, y).catch(e => toast('O clique não foi: ' + (e instanceof Error ? e.message : String(e)))); },
  };
}
