// ViewModel do Início, o painel da empresa. 28/12/2026: "dashboard tem que ser lindo, procura exemplos na internet"; a referência
// que o dono aprovou é a tela inicial da Mercury. Cada quadro resume uma tela e abre ela; pagar é em Guias, achar arquivo, em
// Documentos. O que a empresa não tem (faturamento, limite, equipe) não aparece. As regras ficam em dados/painelDoInicio.ts.
import { areaCliente as ac, formatos } from '@nads/core';
import { bibliotecaDoCliente } from '../dados/biblioteca';
import { grupoAPagar, guiasAPagar, quandoVence } from '../dados/guiasDoMes';
import { curvaDoInicio, impostosDoInicio, situacaoDosDocumentos, situacaoDosPedidos } from '../dados/painelDoInicio';
import { chaveDoMes } from '../dados/regras';
import type { DaCasca } from './useAreaCliente';
import { useDp } from './useDp';

const nomeDoMes = (c: string) => formatos.rot(c).toLowerCase().replace(/ de \d{4}$/, '');
const pct = (n: number, casas = 1) => n.toFixed(casas).replace('.', ',') + '%';

export function useInicio(casca: DaCasca & { naoVistos: readonly string[] }) {
  const { area, hoje, irPara, naoVistos } = casca;
  const dp = useDp(casca);

  // ---------- quanto vendeu: o último mês fechado com nota ----------
  const empresas = area.faturamento?.empresas ?? [], e = empresas[0];
  const painel = e ? ac.painelDoFaturamento(e.meses, e.regime, hoje) : null;
  const ultimo = painel?.ultimo ?? null;
  const anterior = ultimo ? ac.detalheDoMes(e.meses, ultimo.competencia, hoje)?.anterior : null;
  const vendas = !painel || ultimo?.total == null ? null : {
    titulo: 'Faturado em ' + nomeDoMes(ultimo.competencia) + (empresas.length > 1 ? ' · ' + e.nome : ''),
    valor: ultimo.total,
    variacao: anterior?.variacao ? { texto: pct(Math.abs(anterior.variacao)), subiu: anterior.variacao > 0, sobre: 'sobre ' + nomeDoMes(anterior.competencia) } : null,
    lado: [
      ...(painel.ano ? [{ rotulo: 'No ano', valor: 'R$ ' + formatos.valorCurto(painel.ano.total) }] : []),
      ...(painel.doze.mesesComDado > 2 ? [{ rotulo: 'Média por mês', valor: 'R$ ' + formatos.valorCurto(painel.doze.media) }] : []),
    ],
    curva: curvaDoInicio(e.meses, chaveDoMes(hoje)),
  };

  // ---------- quanto tem a pagar, pela pressa ----------
  const r = guiasAPagar(area.guias, hoje);
  const partes = ([['vencidas', 'Vencidas'], ['semana', 'Próximos 7 dias'], ['depois', 'Depois']] as const).map(([id, rotulo]) => {
    const gs = r.guias.filter(g => (g.situacao === 'vencida' ? 'vencidas' : grupoAPagar(g.vencimento, hoje, true)) === id);
    const v = gs.reduce((s, g) => s + g.valor, 0);
    return { id, rotulo, n: gs.length, valor: v, parte: r.total ? (v / r.total) * 100 : 0 };
  }).filter(p => p.n);
  const proxima = r.guias.find(g => g.situacao !== 'vencida');
  const aPagar = {
    valor: r.guias.length ? r.total : null, quantas: r.guias.length + (r.guias.length === 1 ? ' guia' : ' guias'), partes,
    proxima: proxima ? { nome: ac.rotuloDaGuia(proxima), quando: quandoVence(proxima.situacao, proxima.vencimento).texto, valor: proxima.valor, tipo: proxima.tipo } : null,
  };

  // ---------- os impostos do ano (as guias emitidas) ----------
  const ano = hoje.getFullYear();
  const q = ac.quadroDosImpostos({ ano, hoje, faturamento: empresas, folha: [], guias: area.emitidas });
  // a parte do faturado só vale nos meses que têm as duas coisas: com guia de um mês e nota de onze, sairia um número baixo demais
  const comOsDois = q.meses.filter(m => m.total > 0 && m.faturamento);
  const somaDe = (f: (m: ac.MesDoQuadro) => number) => comOsDois.reduce((s, m) => s + f(m), 0);
  const parteDoFaturado = comOsDois.length ? pct((somaDe(m => m.total) / somaDe(m => m.faturamento ?? 0)) * 100) : '';
  const impostos = q.totais.total > 0 ? {
    titulo: 'Impostos em ' + ano, valor: q.totais.total,
    sub: !parteDoFaturado ? 'em guias emitidas' : parteDoFaturado + ' do faturado' + (comOsDois.length === 1 ? ' em ' + nomeDoMes(comOsDois[0].competencia) : comOsDois.length < q.meses.filter(m => m.faturamento).length ? ' em ' + comOsDois.length + ' meses' : ''),
    itens: impostosDoInicio(q.colunas, q.totais.impostos),
  } : null;

  // ---------- o limite do regime ----------
  const l = painel?.limite;
  const limite = l ? {
    titulo: 'Limite do ' + l.nome, porcento: pct(l.fracao * 100, 0), largura: Math.min(100, Math.max(1, l.fracao * 100)), perto: l.situacao !== 'ok',
    usado: 'R$ ' + formatos.valorCurto(l.usado), teto: 'R$ ' + formatos.valorCurto(l.teto),
    sub: l.situacao === 'passou' ? 'Passou do limite do ano' : l.situacao === 'sublimite' ? 'Passou do sublimite' : 'Ainda cabem R$ ' + formatos.valorCurto(Math.max(0, l.teto - l.usado)) + ' neste ano',
  } : null;

  // ---------- a equipe ----------
  const [pessoas] = dp.resumo;
  const comFerias = (...tons: string[]) => dp.equipeDasFerias.filter(p => tons.includes(p.tom));
  const vencendo = comFerias('ruim', 'atencao');
  const equipe = area.secoes.dp && pessoas && pessoas.valor !== '0' ? {
    fatos: [
      { rotulo: 'Ativos', valor: pessoas.valor },
      { rotulo: 'Férias vencendo', valor: String(vencendo.length), ...(vencendo.length ? { tom: 'atencao' as const } : {}) },
      { rotulo: 'Podem tirar férias', valor: String(comFerias('bom').length) },
    ],
    // quem precisa das férias primeiro (a lista já vem na ordem da pressa)
    pe: vencendo.length ? { rotulo: vencendo[0].tom === 'ruim' ? 'Férias vencidas' : 'Férias para tirar logo', valor: vencendo[0].nome } : { rotulo: 'Férias', valor: 'Nenhuma vencendo' },
  } : null;

  // novo é o que a pessoa ainda não abriu, como o número do menu
  const documentos = bibliotecaDoCliente({ guias: [], documentosDp: area.documentosDp, danfes: area.danfes, documentos: area.secoes.documentos ? area.documentos : [], envios: [] })
    .map(i => ({ ...i, novo: i.novo && naoVistos.includes(i.origem.id) }));
  const pedidos = situacaoDosPedidos(area.chamados, area.atendimentosDoWhatsapp.filter(a => ac.atendimentoAberto(a.situacao)).length);
  const docs = situacaoDosDocumentos(documentos);

  // o que mais se pede, a um toque; a primeira (enviar) abre a janela de envio
  const pedir = (tipo: ac.TipoDeChamado) => () => irPara('chamados', { novoChamado: { tipo, titulo: '' } });
  const acoes = [
    { id: 'documento', rotulo: 'Pedir documento', icone: 'arquivo' as const, onClick: pedir('documento') },
    ...(area.secoes.dp ? [{ id: 'admissao', rotulo: 'Solicitar admissão', icone: 'usuario' as const, onClick: pedir('admissao') }] : []),
    ...(equipe ? [{ id: 'ferias', rotulo: 'Programar férias', icone: 'calendar' as const, onClick: pedir('ferias') }] : []),
    { id: 'duvida', rotulo: 'Tirar uma dúvida', icone: 'mensagem' as const, onClick: pedir('duvida') },
  ];
  return { vendas, aPagar, impostos, limite, equipe, pedidos, docs, acoes, abrir: irPara };
}
