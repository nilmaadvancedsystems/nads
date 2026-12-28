// As contas da Visão geral da Área do Cliente (Vitor, 17/10/2026: "melhora mais", "procura na net exemplos de portal de
// cliente"), no padrão dos portais de cliente das contabilidades (Assembly, TaxDome, a "Visão do Cliente" do Omie):
//   - as guias do momento: só as que vencem neste mês ou depois. O espelho traz 12 meses de FGTS e não sabe o que foi
//     pago; sem este corte, um cliente em dia veria "11 guias vencidas" (as dos meses passados, quase sempre pagas);
//   - o que precisamos de você: a lista curta do que está com o cliente (a guia que venceu, a que vence hoje, a resposta
//     do escritório, o certificado, o recado do escritório), cada uma com UMA ação;
//   - o veredito: a frase do topo ("Tudo em dia", "O DAS venceu em 12/10", "Você tem 2 pendências");
//   - a atividade recente: o que aconteceu, com a data (o arquivo que chegou, a resposta, o que o escritório concluiu).
// Funções puras, testadas em visaoGeral.test.ts.
import { areaCliente as ac, formatos } from '@nads/core';
import type { EstadoDaArea } from './areaCliente';
import { chaveDoMes, dataBr, situacaoDoCertificado } from './regras';

/** 'dd/mm/aaaa' → 'aaaa-mm' */
const mesDaData = (br: string) => br.slice(6, 10) + '-' + br.slice(3, 5);
/** "a, b e c" */
export const emFrase = (l: string[]) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l[0] ?? '');
const nomeDaGuia = (g: ac.GuiaDoCliente) => (g.tipo === 'outra' ? 'A guia' : g.tipo === 'DAS' ? 'O DAS' : g.tipo === 'DAE' ? 'O DAE' : 'O FGTS');
const nomeCurto = (g: Pick<ac.GuiaDoCliente, 'tipo'>) => (g.tipo === 'outra' ? 'Guia' : g.tipo);

/** O título do chamado que pede a guia nova de uma vencida: "Guia nova do DAS (competência 09/2026)". */
export const tituloDaGuiaNova = (g: Pick<ac.GuiaDoCliente, 'tipo' | 'competencia'>) =>
  'Guia nova do ' + nomeCurto(g) + ' (competência ' + g.competencia.slice(5, 7) + '/' + g.competencia.slice(0, 4) + ')';

/** As guias do momento (com a situação de hoje): as que vencem neste mês ou depois, a mais próxima primeiro. */
export function guiasDoMomento(guias: ac.GuiaDoCliente[], hoje: Date): ac.GuiaDoCliente[] {
  const mes = chaveDoMes(hoje);
  return ac.guiasDeHoje(guias, hoje).filter(g => mesDaData(g.vencimento) >= mes);
}

export type Tom = 'ok' | 'warn' | 'bad';

/** O que a ação do item faz (a tela escolhe o botão e o ícone pelo tipo). */
export type AcaoDaPendencia =
  | { tipo: 'baixar-guia'; guia: string }
  | { tipo: 'pedir-guia'; titulo: string }
  | { tipo: 'ver-chamado'; chamado: string }
  | { tipo: 'pedir-renovacao' }
  | { tipo: 'enviar' }
  | { tipo: 'abrir-ticket'; codigo: string }
  | { tipo: 'ir'; aba: 'documentos' | 'guias' | 'dp' | 'chamados' };

export interface Pendencia {
  id: string;
  /** de onde vem (o ícone sai daqui) */
  origem: 'guia' | 'chamado' | 'certificado' | 'aviso' | 'ticket';
  tom: Tom;
  titulo: string;
  texto: string;
  /**
   * (16/11/2026: o dono apresentou a área e ouviu "muita informação") o pedaço curto que vai na mesma linha do título, na
   * Visão geral: o valor da guia, o assunto da resposta, o prazo do pedido; vazio quando o título já diz tudo. O `texto`
   * longo fica para quem quiser a explicação (o título do item, ao passar o mouse).
   */
  detalhe: string;
  /** o rótulo do botão */
  rotulo: string;
  acao: AcaoDaPendencia;
}

const PESO: Record<Tom, number> = { bad: 0, warn: 1, ok: 2 };

/**
 * O que está com o cliente, o mais urgente primeiro: a guia do mês que já venceu (se ainda não pagou, a guia vencida não
 * serve mais no banco: ele pede uma nova), a que vence hoje, a resposta do escritório a ler, o certificado perto de
 * vencer e os recados do escritório que pedem alguma coisa.
 */
export function pendenciasDoCliente(e: Pick<EstadoDaArea, 'guias' | 'chamados' | 'certificado' | 'avisos'> & Partial<Pick<EstadoDaArea, 'tickets'>>, hoje: Date): Pendencia[] {
  const lista: Pendencia[] = [];
  // o que o escritório pediu pelo Mandei (11/11/2026): o formulário com o prazo; vence hoje, em vermelho
  for (const t of e.tickets ?? []) {
    const ate = new Date(t.validoAte);
    const venceHoje = ate.toDateString() === hoje.toDateString();
    const falta = t.refazer ? 'O escritório pediu para rever ' + (t.refazer === 1 ? '1 resposta' : t.refazer + ' respostas')
      : t.faltam < t.total ? 'Faltam ' + t.faltam + ' de ' + t.total + ' respostas' : (t.total === 1 ? '1 pergunta' : t.total + ' perguntas');
    const prazo = venceHoje ? 'hoje' : String(ate.getDate()).padStart(2, '0') + '/' + String(ate.getMonth() + 1).padStart(2, '0');
    lista.push({
      id: 't-' + t.codigo, origem: 'ticket', tom: venceHoje ? 'bad' : 'warn', titulo: 'O escritório pediu: ' + t.assunto,
      texto: falta + '. Responda até ' + prazo + '.', detalhe: 'até ' + prazo,
      rotulo: t.faltam < t.total || t.refazer ? 'Continuar' : 'Responder', acao: { tipo: 'abrir-ticket', codigo: t.codigo },
    });
  }
  for (const g of guiasDoMomento(e.guias, hoje)) {
    const comp = g.competencia.slice(5, 7) + '/' + g.competencia.slice(0, 4);
    if (g.situacao === 'vencida') {
      lista.push({
        id: 'g-' + g.id, origem: 'guia', tom: 'bad', titulo: nomeDaGuia(g) + ' venceu em ' + g.vencimento.slice(0, 5),
        texto: formatos.reais(g.valor) + '. Se ainda não pagou, peça uma guia nova: a vencida não passa no banco.', detalhe: formatos.reais(g.valor),
        rotulo: 'Pedir guia nova', acao: { tipo: 'pedir-guia', titulo: tituloDaGuiaNova(g) },
      });
    } else if (g.situacao === 'vence hoje') {
      lista.push({
        id: 'g-' + g.id, origem: 'guia', tom: 'warn', titulo: nomeDaGuia(g) + ' vence hoje', texto: formatos.reais(g.valor) + ', competência ' + comp + '.', detalhe: formatos.reais(g.valor),
        rotulo: 'Baixar guia', acao: g.temPdf ? { tipo: 'baixar-guia', guia: g.id } : { tipo: 'ir', aba: 'guias' },
      });
    }
  }
  for (const c of e.chamados) {
    // o assunto por extenso (12/11/2026: o título sozinho, "12", não dizia nada)
    if (c.situacao === 'respondido') lista.push({ id: 'c-' + c.id, origem: 'chamado', tom: 'warn', titulo: 'O escritório respondeu', texto: 'Sua solicitação "' + c.titulo + '" tem resposta.', detalhe: c.titulo, rotulo: 'Ver resposta', acao: { tipo: 'ver-chamado', chamado: c.id } });
  }
  if (e.certificado) {
    const s = situacaoDoCertificado(e.certificado, hoje);
    // (16/11/2026, "muita informação") a data no título, numa linha só: "Certificado digital vence em 11/12"
    const quando = (s.tom === 'bad' ? 'venceu em ' : 'vence em ') + dataBr(e.certificado.validoAte).slice(0, 5);
    if (s.tom !== 'ok') lista.push({ id: 'cert', origem: 'certificado', tom: s.tom, titulo: 'Certificado digital ' + quando, texto: s.texto, detalhe: '', rotulo: 'Pedir renovação', acao: { tipo: 'pedir-renovacao' } });
  }
  for (const a of e.avisos) {
    if (!a.ir) continue;
    lista.push({ id: 'a-' + a.id, origem: 'aviso', tom: 'warn', titulo: a.titulo, texto: a.texto, detalhe: '', rotulo: a.ir === 'documentos' ? 'Enviar agora' : 'Abrir', acao: a.ir === 'documentos' ? { tipo: 'enviar' } : { tipo: 'ir', aba: a.ir } });
  }
  // estável: dentro do mesmo tom, a ordem acima (guias, respostas, certificado, recados)
  return lista.map((p, i) => [p, i] as const).sort(([a, i], [b, j]) => PESO[a.tom] - PESO[b.tom] || i - j).map(([p]) => p);
}

export interface Veredito { tom: Tom; titulo: string; texto: string }

/** A frase do topo: tudo em dia, a pendência sozinha, ou quantas são e quais. */
export function vereditoDoMes(pendencias: Pendencia[], guias: ac.GuiaDoCliente[]): Veredito {
  if (!pendencias.length) {
    const proxima = guias.find(g => g.situacao === 'a vencer');
    return {
      tom: 'ok', titulo: 'Tudo em dia',
      texto: 'Nada pendente com você.' + (proxima ? ' A próxima guia, ' + (proxima.tipo === 'outra' ? 'do escritório' : 'do ' + proxima.tipo) + ', vence em ' + proxima.vencimento.slice(0, 5) + '.' : ''),
    };
  }
  if (pendencias.length === 1) return { tom: pendencias[0].tom, titulo: pendencias[0].titulo, texto: pendencias[0].texto };
  const conta = (n: number, um: string, varios: string) => (n ? [n === 1 ? um : n + ' ' + varios] : []);
  const de = (o: Pendencia['origem'], f?: (p: Pendencia) => boolean) => pendencias.filter(p => p.origem === o && (!f || f(p))).length;
  const partes = [
    ...conta(de('guia', p => p.tom === 'bad'), '1 guia vencida', 'guias vencidas'),
    ...conta(de('guia', p => p.tom !== 'bad'), '1 guia vence hoje', 'guias vencem hoje'),
    ...conta(de('chamado'), '1 resposta do escritório', 'respostas do escritório'),
    ...conta(de('certificado'), 'o certificado digital', ''),
    ...conta(de('aviso'), '1 recado do escritório', 'recados do escritório'),
    ...conta(de('ticket'), '1 pedido do escritório para responder', 'pedidos do escritório para responder'),
  ];
  return { tom: pendencias[0].tom, titulo: 'Você tem ' + pendencias.length + ' pendências', texto: formatos.capital(emFrase(partes)) + '.' };
}

export interface Atividade {
  id: string;
  origem: 'envio' | 'resposta' | 'chamado' | 'feito' | 'documento';
  titulo: string;
  texto: string;
  /** ISO */
  em: string;
  /** o chamado que abre ao clicar */
  chamado?: string;
}

/**
 * O que aconteceu por último, o mais novo primeiro: os arquivos que chegaram ao escritório, as mensagens dos chamados
 * (a resposta do escritório, o chamado aberto, a resposta do cliente), o que o escritório concluiu na agenda e os
 * documentos que ele deixou. Só o que já aconteceu (até agora), no máximo `limite`.
 */
export function atividadeRecente(e: Pick<EstadoDaArea, 'envios' | 'chamados' | 'agenda' | 'documentos'>, agora: Date, limite = 6): Atividade[] {
  const lista: Atividade[] = [];
  for (const r of e.envios) if (r.recebidoEm) lista.push({ id: 'e-' + r.id, origem: 'envio', titulo: 'Recebemos seu arquivo', texto: r.nome, em: r.recebidoEm });
  for (const c of e.chamados) {
    c.mensagens.forEach((m, i) => {
      if (!m.em) return;
      const titulo = m.de === 'escritorio' ? 'O escritório respondeu' : i === 0 ? 'Você abriu um chamado' : 'Você respondeu';
      lista.push({ id: 'c-' + c.id + '-' + i, origem: m.de === 'escritorio' ? 'resposta' : 'chamado', titulo, texto: c.titulo, em: m.em, chamado: c.id });
    });
  }
  for (const a of e.agenda) for (const i of a.itens) if (i.situacao === 'feito' && i.feitoEm) lista.push({ id: 'f-' + a.mes + '-' + i.id, origem: 'feito', titulo: i.nome, texto: 'Concluído pelo escritório', em: i.feitoEm });
  for (const d of e.documentos) if (d.pasta !== 'enviados') lista.push({ id: 'd-' + d.id, origem: 'documento', titulo: 'Documento novo: ' + d.nome, texto: d.descricao, em: d.enviadoEm });
  const ate = agora.toISOString();
  return lista.filter(a => a.em <= ate).sort((a, b) => b.em.localeCompare(a.em)).slice(0, limite);
}

/** "hoje, 09:12", "ontem, 16:40" ou "11/10", no fuso de quem olha. */
export function quandoFoi(iso: string, hoje: Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dias = Math.round((dia(hoje) - dia(d)) / 86_400_000);
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (dias === 0) return 'hoje, ' + hora;
  if (dias === 1) return 'ontem, ' + hora;
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

// ---------- a Visão geral refeita (13/11/2026: "refaça esses 3"): a linha do resumo e as próximas guias ----------

/**
 * A linha embaixo da saudação, como nas Solicitações: "4 pendências · atualizado hoje, 07:30".
 * (13/11/2026, revisão: sem pendência a linha não diz "nada pendente": o cartão logo embaixo já diz "Tudo em dia".)
 * (16/11/2026: "muita informação": no máximo dois fatos; saiu o mês, que não muda nada para o cliente.)
 */
export function linhaDoResumo(pendencias: number, atualizado: string): string {
  const conta = pendencias === 0 ? [] : [pendencias === 1 ? '1 pendência' : pendencias + ' pendências'];
  return formatos.capital([...conta, ...(atualizado ? ['atualizado ' + (/^\d/.test(atualizado) ? 'em ' : '') + atualizado] : [])].join(' · '));
}

/**
 * O rótulo do total das próximas guias. (13/11/2026, revisão: a lista mostra só as primeiras; quando há mais, o rótulo
 * diz quantas ficaram fora, para a soma não parecer errada.)
 */
export function rotuloDoTotal(quantas: number, mostradas: number): string {
  if (quantas <= 1) return 'Total a pagar';
  const fora = quantas - mostradas;
  return 'Total das ' + quantas + ' guias' + (fora > 0 ? ' (mais ' + fora + ' em Ver todas)' : '');
}

/** (16/11/2026, "muita informação") só a frase curta da data, como nas Guias: sem o dia da semana e sem o "em 3 dias". */
export interface ProximaGuia { guia: ac.GuiaDoCliente; /** 'Vence 19/11' */ quando: string }

/**
 * As próximas guias a pagar da Visão geral: só as "a vencer" (a vencida e a que vence hoje já estão no "Precisa de você";
 * 13/11/2026: a lista repetia a agenda e fazia a página rolar), da mais próxima à mais distante, até `limite`; com quantas
 * são e o total de todas.
 */
export function proximasGuias(guias: readonly ac.GuiaDoCliente[], hoje: Date, limite = 4): { itens: ProximaGuia[]; quantas: number; total: number } {
  const todas = guiasDoMomento([...guias], hoje).filter(g => g.situacao === 'a vencer')
    .map(g => ({ g, v: ac.dataDoVencimento(g.vencimento) }))
    .filter((x): x is { g: ac.GuiaDoCliente; v: Date } => !!x.v)
    .sort((a, b) => a.v.getTime() - b.v.getTime());
  const itens = todas.slice(0, limite).map(({ g }) => ({ guia: g, quando: 'Vence ' + g.vencimento.slice(0, 5) }));
  return { itens, quantas: todas.length, total: todas.reduce((s, x) => s + x.g.valor, 0) };
}

// ---------- os próximos vencimentos da Visão geral (12/11/2026, o painel do mês: o mesmo extrato das Guias) ----------

export interface ItemDoProximo { chave: string; tipo: 'guia' | 'entrega'; tom: 'vencida' | 'hoje' | 'aberta'; nome: string; situacao: string; valor: number | null; guia?: string }
export interface DiaDoProximo { data: string; dia: number; semana: string; hoje: boolean; atrasado: boolean; itens: ItemDoProximo[] }

const SEMANA = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const isoDe = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

/**
 * Os próximos vencimentos: as guias do momento (a vencida no dia dela, marcada como atrasada) e as entregas do escritório
 * ainda a fazer nos próximos `dias`, agrupadas por data, da mais antiga à mais nova; até `limite` datas.
 */
export function proximosDoCliente(guias: readonly ac.GuiaDoCliente[], agenda: readonly ac.AgendaDoMes[], hoje: Date, rotulo: (g: ac.GuiaDoCliente) => string, dias = 30, limite = 5): DiaDoProximo[] {
  const hojeIso = isoDe(hoje);
  const ate = isoDe(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + dias));
  const porData = new Map<string, ItemDoProximo[]>();
  const por = (data: string, item: ItemDoProximo) => porData.set(data, [...(porData.get(data) ?? []), item]);
  for (const g of guiasDoMomento([...guias], hoje)) {
    const v = ac.dataDoVencimento(g.vencimento);
    if (!v) continue;
    por(isoDe(v), {
      chave: 'g-' + g.id, tipo: 'guia', guia: g.id, nome: rotulo(g), valor: g.valor,
      tom: g.situacao === 'vencida' ? 'vencida' : g.situacao === 'vence hoje' ? 'hoje' : 'aberta',
      situacao: g.situacao === 'vencida' ? 'Vencida' : g.situacao === 'vence hoje' ? 'Vence hoje' : 'A pagar',
    });
  }
  for (const m of agenda) for (const i of m.itens) {
    if (i.situacao !== 'a fazer' || i.vence < hojeIso || i.vence > ate) continue;
    por(i.vence, { chave: 'e-' + m.mes + '-' + i.id, tipo: 'entrega', tom: i.vence === hojeIso ? 'hoje' : 'aberta', nome: i.nome, situacao: 'O escritório entrega', valor: null });
  }
  return [...porData.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(0, limite).map(([data, itens]) => {
    const d = new Date(Number(data.slice(0, 4)), Number(data.slice(5, 7)) - 1, Number(data.slice(8, 10)));
    return { data, dia: d.getDate(), semana: SEMANA[d.getDay()], hoje: data === hojeIso, atrasado: data < hojeIso,
      itens: [...itens.filter(x => x.tipo === 'guia'), ...itens.filter(x => x.tipo === 'entrega')] };
  });
}
