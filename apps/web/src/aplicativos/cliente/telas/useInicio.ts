// ViewModel do Início, o painel da empresa. 28/12/2026: "dashboard tem que ser lindo, procura exemplos na internet"; a referência
// que o dono aprovou é a tela inicial da Mercury. Cada quadro resume uma tela e abre ela; pagar é em Guias, achar arquivo, em
// Documentos. O que a empresa não tem (faturamento, limite, equipe) não aparece. As regras ficam em dados/painelDoInicio.ts.
import { useState } from 'react';
import { areaCliente as ac, formatos } from '@nads/core';
import { bibliotecaDoCliente } from '../dados/biblioteca';
import { curvaDoInicio, impostosDoInicio, mesesDoInicio, situacaoDosDocumentos, situacaoDosPedidos } from '../dados/painelDoInicio';
import { oculto } from '../dados/ocultos';
import { chaveDoMes, empresaDaMensagem } from '../dados/regras';
import type { DaCasca } from './useAreaCliente';
import { useDp } from './useDp';

/** o mês como competência, MM/AAAA (29/12/2026: "Coloca MM/YYYY") */
const competencia = (c: string) => c.slice(5, 7) + '/' + c.slice(0, 4);
const pct = (n: number, casas = 1) => n.toFixed(casas).replace('.', ',') + '%';

export function useInicio(casca: DaCasca & { naoVistos: readonly string[]; onWhatsapp?: (mensagem: string) => void }) {
  const { area, hoje, irPara, naoVistos, onWhatsapp } = casca;
  const dp = useDp(casca);
  // o mês escolhido no alto; '' = a visão geral (o último mês faturado e os impostos do ano inteiro)
  const [mesPedido, setMes] = useState('');

  // ---------- quanto vendeu: o último mês fechado com nota ----------
  const empresas = area.faturamento?.empresas ?? [], e = empresas[0];
  const painel = e ? ac.painelDoFaturamento(e.meses, e.regime, hoje) : null;
  const ano = hoje.getFullYear();
  const quadroDe = (a: number) => ac.quadroDosImpostos({ ano: a, hoje, faturamento: empresas, folha: [], guias: area.emitidas });
  const q = quadroDe(ano), qAntes = quadroDe(ano - 1);
  const meses = mesesDoInicio(e?.meses ?? [], [...q.meses, ...qAntes.meses], chaveDoMes(hoje));
  const mes = meses.includes(mesPedido) ? mesPedido : '';
  // o ano só aparece quando não é o de hoje
  const mesEscrito = mes ? competencia(mes) : '';
  const ultimo = (mes ? e?.meses.find(m => m.competencia === mes) : painel?.ultimo) ?? null;
  const anterior = ultimo ? ac.detalheDoMes(e.meses, ultimo.competencia, hoje)?.anterior : null;
  const vendas = oculto('inicio.faturado') || !painel || (!mes && ultimo?.total == null) ? null : {
    titulo: 'Faturado em ' + competencia(mes || ultimo!.competencia) + (empresas.length > 1 ? ' · ' + e.nome : ''),
    valor: ultimo?.total ?? 'Sem notas',
    variacao: anterior?.variacao ? { texto: pct(Math.abs(anterior.variacao)), subiu: anterior.variacao > 0, sobre: 'sobre ' + competencia(anterior.competencia) } : null,
    // o total é do ano corrente: num mês do ano passado, não cabe
    noAno: painel.ano && (!mes || mes.startsWith(ano + '-')) ? 'R$ ' + formatos.valorCurto(painel.ano.total) : '',
    curva: curvaDoInicio(e.meses, chaveDoMes(hoje)),
  };

  // ---------- os impostos do ano (as guias emitidas) ----------
  // em janeiro ainda não há guia do ano novo (a de dezembro é do ano que passou): fica o ano anterior
  const doAno = q.totais.total > 0 ? q : qAntes;
  const quadroDoMes = mes.startsWith(ano - 1 + '-') ? qAntes : q, doMesEscolhido = quadroDoMes.meses.find(m => m.competencia === mes);
  const impostos = oculto('inicio.impostos') ? null : mes && q.totais.total + qAntes.totais.total > 0 ? {
    titulo: 'Impostos de ' + mesEscrito, valor: doMesEscolhido?.total || 'Sem guias',
    itens: impostosDoInicio(quadroDoMes.colunas, doMesEscolhido?.impostos ?? []),
  } : doAno.totais.total > 0 ? {
    titulo: 'Impostos em ' + doAno.ano, valor: doAno.totais.total,
    itens: impostosDoInicio(doAno.colunas, doAno.totais.impostos),
  } : null;

  // ---------- o limite do regime ----------
  const l = painel?.limite;
  const limite = l && !oculto('inicio.limite') ? {
    titulo: 'Limite do ' + l.nome, porcento: pct(l.fracao * 100, 0), largura: Math.min(100, Math.max(1, l.fracao * 100)), perto: l.situacao !== 'ok',
    sub: l.situacao === 'passou' ? 'Passou do limite do ano' : l.situacao === 'sublimite' ? 'Passou do sublimite' : 'Ainda cabem R$ ' + formatos.valorCurto(Math.max(0, l.teto - l.usado)),
  } : null;

  // ---------- a equipe ----------
  const [pessoas] = dp.resumo;
  const comFerias = (...tons: string[]) => dp.equipeDasFerias.filter(p => tons.includes(p.tom));
  const vencendo = comFerias('ruim', 'atencao');
  const equipe = area.secoes.dp && pessoas && pessoas.valor !== '0' ? {
    valor: pessoas.valor, unidade: pessoas.valor === '1' ? 'ativo' : 'ativos',
    sub: vencendo.length ? vencendo.length + ' com férias ' + (vencendo[0].tom === 'ruim' ? 'vencidas' : 'vencendo') : 'Férias em dia', tomDaSub: vencendo.length ? 'atencao' as const : undefined,
  } : null;

  // novo é o que a pessoa ainda não abriu, como o número do menu
  const documentos = bibliotecaDoCliente({ guias: [], documentosDp: area.documentosDp, danfes: area.danfes, documentos: area.secoes.documentos ? area.documentos : [], envios: [] })
    .map(i => ({ ...i, novo: i.novo && naoVistos.includes(i.origem.id) }));
  const pedidos = situacaoDosPedidos(area.chamados, area.atendimentosDoWhatsapp.filter(a => ac.atendimentoAberto(a.situacao)).length);
  const docs = situacaoDosDocumentos(documentos);

  // o que mais se pede, a um toque (admissão e férias moram no RH); a primeira (enviar) abre a janela de envio
  const pedir = (tipo: ac.TipoDeChamado) => () => irPara('chamados', { novoChamado: { tipo, titulo: '' } });
  const acoes = [{ id: 'documento', rotulo: 'Pedir documento', icone: 'arquivo' as const, onClick: pedir('documento') }].filter(a => !oculto('inicio.acao-' + a.id));
  // a dúvida vai direto para a Sona, pelo ícone do WhatsApp suspenso no canto (29/12/2026)
  const empresa = empresaDaMensagem(area.resumo?.empresas);
  const duvida = onWhatsapp && (() => onWhatsapp('Olá! Quero tirar uma dúvida' + (empresa ? ', da empresa ' + empresa : '') + '.'));
  // sem nada que mude com o mês, o botão do mês não aparece
  const escolha = { mes, mudar: setMes, opcoes: meses.length > 1 && (vendas || impostos) ? [{ valor: '', rotulo: 'Visão geral' }, ...meses.map(m => ({ valor: m, rotulo: competencia(m) }))] : [] };
  return { escolha, vendas, impostos, limite, equipe, pedidos, docs, acoes, duvida, abrir: irPara };
}
