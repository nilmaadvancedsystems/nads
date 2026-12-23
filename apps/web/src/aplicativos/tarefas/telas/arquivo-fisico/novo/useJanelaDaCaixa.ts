// O que as janelas da caixa e do envelope lido mostram e fazem (23/12/2026: "refaça a tela"). A gravação de um mês, a retirada
// e a devolução são do vm.hoje; aqui ficam a grade, o painel do mês tocado, o histórico, a entrega ao cliente, as perguntas
// antes de mexer em vários envelopes de uma vez e a caixa nova que nasce com o envelope lido.
import { arquivoFisico as af, formatos } from '@nads/core';
import { useRetorno, type ItemMenu } from '@nads/ui';
import { useMemo, useState } from 'react';
import { imprimirEtiquetasDasCaixas, imprimirEtiquetasDosEnvelopes } from '../imprimirEtiquetas';
import { imprimirRecibo } from './imprimirRecibo';
import type { ArquivoNovo } from './useArquivoNovo';
import { useImpressao } from './useImpressao';

/** O que está aberto embaixo da grade. */
export type PainelDaCaixa =
  | { tipo: 'falta'; mes: af.MesDaJanela }
  | { tipo: 'envelope'; envelope: af.Envelope; fora: af.CoisaFora | null }
  | { tipo: 'novo' };

/** o que o vm.hoje guarda como escolhido: o id do envelope ou 'mes:AAAA-MM' */
export const chaveDoMes = (m: af.MesDaJanela) => m.envelope?.id ?? 'mes:' + m.competencia;

/** Registra a retirada preenchida na janela (a da caixa ou a do envelope lido); se não gravou, o formulário continua aberto. */
export async function registrarNaJanela(vm: ArquivoNovo, caixa: string) {
  const r = vm.hoje.retirando;
  if (r && await vm.registrarRetirada(caixa, r.alvo, r.quem, r.motivo)) vm.hoje.cancelarRetirada();
}

export function useJanelaDaCaixa(vm: ArquivoNovo, caixa: af.Caixa) {
  const { hoje } = vm;
  const { toast, modal } = useRetorno();
  const { gerando, imprimir } = useImpressao();
  const linha = useMemo(() => af.linhaDaCaixa(caixa, new Date()), [caixa]);
  const grade = useMemo(() => af.gradeDaJanela(caixa, vm.impressos, new Date(), vm.caixas), [caixa, vm.impressos, vm.caixas]);
  const historico = useMemo(() => af.historicoDaCaixa(caixa), [caixa]);
  const saiu = af.saiuDoEscritorio(caixa);
  /** quem recebe a caixa, enquanto a entrega é preenchida */
  const [entrega, setEntrega] = useState<string | null>(null);

  function acharPainel(): PainelDaCaixa | null {
    const x = hoje.escolhido;
    if (!x) return null;
    if (x === 'novo') return saiu ? null : { tipo: 'novo' };
    const mes = grade.meses.find(m => m.competencia === x.slice(4) && x.startsWith('mes:'));
    if (mes && !mes.envelope) return { tipo: 'falta', mes };
    const envelope = mes?.envelope ?? caixa.envelopes.find(e => e.id === x);
    return envelope ? { tipo: 'envelope', envelope, fora: linha.fora.find(f => f.alvo.envelope === envelope.id) ?? null } : null;
  }

  async function guardarOsQueFaltam() {
    const quantos = grade.faltam.length;
    if (quantos > 1) {
      const sim = await modal<boolean>({
        icone: 'arquivo', titulo: 'Guardar os ' + quantos + ' envelopes que faltam?', texto: 'De ' + caixa.ano + ': ' + grade.mesesQueFaltam + '.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Guardar os ' + quantos, valor: true, variante: 'btn-primary' }],
      });
      if (!sim) return;
    }
    // só os meses que já fecharam (grade.faltam): o hoje.completarOAno poria os 12
    const r = await vm.lote.guardar([{
      caixa: caixa.id, rotulo: caixa.codigo + ' · Caixa ' + linha.numero,
      envelopes: grade.faltam.map(competencia => ({ codigo: caixa.codigo, departamento: caixa.departamento, competencia })),
    }]);
    // o problema geral e o aviso já saíram no toast
    if (r.problema) return;
    if (r.falhas) toast(r.itens.find(i => !i.feito)?.motivo || 'Não deu para guardar.');
    else if (!r.aviso) toast(quantos === 1 ? 'Envelope ' + af.rotuloDaCompetencia(grade.faltam[0]) + ' guardado.' : quantos + ' envelopes guardados.');
  }

  async function tirarTodos() {
    const quantos = caixa.envelopes.length;
    const todos = quantos === 1 ? '1 envelope' : quantos + ' envelopes';
    const sim = await modal<boolean>({
      icone: 'alert', titulo: quantos === 1 ? 'Tirar o envelope da caixa?' : 'Tirar os ' + todos + ' da caixa?', texto: 'Eles saem do controle desta caixa. O papel continua onde estiver.',
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: quantos === 1 ? 'Tirar' : 'Tirar os ' + quantos, valor: true, variante: 'btn-danger' }],
    });
    if (sim) await vm.mudarCaixa(caixa.id, atual => af.tirarTodosOsEnvelopes(atual, vm.eu, new Date().toISOString()), quantos === 1 ? '1 envelope tirado da caixa.' : todos + ' tirados da caixa.');
  }

  async function tirarEnvelope(e: af.Envelope) {
    const sim = await modal<boolean>({
      icone: 'alert', titulo: 'Tirar o envelope ' + af.rotuloDaCompetencia(e.competencia) + ' da caixa?', texto: 'Ele sai do controle desta caixa. O papel continua onde estiver.',
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Tirar', valor: true, variante: 'btn-danger' }],
    });
    if (!sim) return;
    const tirou = await vm.mudarCaixa(caixa.id, atual => (af.saiuDoEscritorio(atual)
      ? { caixa: atual, problema: 'A caixa já saiu do escritório.' }
      : af.removerEnvelope(atual, e.id, vm.eu, new Date().toISOString())), 'Envelope tirado da caixa.');
    // escolher de novo o que está aberto fecha o painel
    if (tirou && hoje.escolhido) hoje.escolher(hoje.escolhido);
  }

  /** de quem é a caixa, no texto das perguntas: '14 ALFA COMERCIO LTDA · 2022 · PJ-F' */
  const qual = caixa.codigo + ' ' + [caixa.nome, caixa.ano, caixa.tipo || caixa.departamento].join(' · ');

  async function excluir() {
    const sim = await modal<boolean>({
      icone: 'alert', titulo: 'Excluir a caixa ' + linha.numero + '?', texto: qual + '. Só a caixa vazia (criada por engano) pode ser excluída.',
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }],
    });
    if (sim && await vm.excluirCaixa(caixa.id)) hoje.fechar();
  }

  async function entregar() {
    const para = entrega?.trim();
    if (!para) return;
    const sim = await modal<boolean>({
      icone: 'alert', titulo: 'Entregar a caixa ' + linha.numero + ' ao cliente?',
      texto: qual + '. Quem recebeu: ' + para + '. Depois de registrar a entrega, não dá mais para mexer na caixa.',
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Entregar', valor: true, variante: 'btn-danger' }],
    });
    if (!sim) return;
    const r = await vm.lote.entregar([caixa.id], para);
    // o problema geral já saiu no toast
    if (r.problema) return;
    if (r.falhas) { toast(r.itens.find(i => !i.feito)?.motivo || 'Não deu para registrar a entrega.'); return; }
    setEntrega(null);
    toast('Caixa registrada como entregue ao cliente.');
  }

  const envelopes = caixa.envelopes.length;
  const naoTira = af.problemaParaTirarTodos(caixa);
  const naoEntrega = af.impedimentoDaEntrega(caixa, new Date());
  const acoes: ItemMenu[] = [
    // a segunda via sai do que ficou gravado na entrega, com as outras caixas que foram junto
    ...(!caixa.devolvidaEm ? [] : [{
      rotulo: 'Imprimir o recibo de novo', icone: 'impressora' as const, desabilitado: gerando,
      onClick: () => void imprimir(() => imprimirRecibo({ caixas: af.caixasDaMesmaEntrega(vm.caixas, caixa), recebidoPor: caixa.devolvidaPara, entreguePor: caixa.devolvidaPor, data: caixa.devolvidaEm }), 'o recibo'),
    }]),
    { rotulo: 'Etiqueta da caixa', icone: 'qrCode', desabilitado: gerando, onClick: () => void imprimir(() => imprimirEtiquetasDasCaixas([caixa])) },
    { rotulo: 'Etiquetas dos envelopes' + (envelopes ? ' (' + af.rotuloDeFolhas(envelopes) + ')' : ''), icone: 'impressora', desabilitado: !envelopes || gerando, onClick: () => void imprimir(() => imprimirEtiquetasDosEnvelopes(caixa, caixa.envelopes)) },
    'separador',
    ...(saiu ? [] : [{ rotulo: 'Editar a caixa', icone: 'lapis' as const, onClick: () => hoje.editarCaixa(caixa) }]),
    { rotulo: 'Outra caixa desta empresa', icone: 'plus', onClick: () => vm.abrirCadastro({ lugar: af.lerLugar(caixa.local), empresa: { codigo: caixa.codigo, ano: caixa.ano, departamento: caixa.departamento } }) },
    ...(saiu || !vm.admin ? [] : [{
      rotulo: 'Entregar ao cliente', icone: 'caminhao' as const, desabilitado: !!naoEntrega, dica: naoEntrega || undefined,
      onClick: () => { hoje.cancelarRetirada(); setEntrega(''); },
    }]),
    ...(saiu ? [] : envelopes
      ? ['separador' as const, { rotulo: 'Tirar todos os envelopes', icone: 'arquivo' as const, perigo: true, desabilitado: !!naoTira || vm.ocupado, dica: naoTira || undefined, onClick: () => void tirarTodos() }]
      : linha.fora.length ? [] : ['separador' as const, { rotulo: 'Excluir a caixa vazia', icone: 'lixeira' as const, perigo: true, desabilitado: vm.ocupado, onClick: () => void excluir() }]),
  ];

  return {
    linha, grade, historico, saiu, acoes, gerando, painel: acharPainel(),
    /** a caixa inteira fora */
    foraACaixa: linha.fora.find(f => f.alvo.envelope == null) ?? null,
    retirandoACaixa: hoje.retirando != null && hoje.retirando.alvo.envelope == null,
    retirandoOEnvelope: (id: string) => hoje.retirando?.alvo.envelope === id,
    // uma coisa de cada vez: retirar fecha a entrega que estava sendo preenchida
    retirarACaixa() { setEntrega(null); hoje.comecarRetirada(null); },
    retirarOEnvelope(id: string) { setEntrega(null); hoje.comecarRetirada(id); },
    /** devolve se gravou: o hoje.mudarObservacao não diz, e o texto digitado se perderia */
    mudarObservacao: (id: string, observacao: string) => vm.mudarCaixa(caixa.id, atual => {
      if (af.saiuDoEscritorio(atual)) return { caixa: atual, problema: 'A caixa já saiu do escritório.' };
      if (!atual.envelopes.some(e => e.id === id)) return { caixa: atual, problema: 'Esse envelope não está nesta caixa.' };
      return { caixa: af.mudarEnvelope(atual, id, { observacao }, vm.eu, new Date().toISOString()), problema: '' };
    }, 'Observação salva.'),
    guardarOsQueFaltam, tirarEnvelope,
    prazo: af.textoDoPrazo(caixa, new Date()),
    entrega, mudarEntrega: setEntrega, entregar,
    avisoDaEntrega: af.avisoAntesDoPrazo(caixa, new Date()),
    etiquetaDoEnvelope(e: af.Envelope) { void imprimir(() => imprimirEtiquetasDosEnvelopes(caixa, [e])); },
    /** a etiqueta de um mês que falta: o envelope fica na fila de A arquivar */
    etiquetaDoMes(competencia: string) {
      void hoje.registrarImpressao(caixa, competencia);
      void imprimir(() => imprimirEtiquetasDosEnvelopes(caixa, [{ id: '', competencia, departamento: caixa.departamento, observacao: '', retiradas: [], arquivadoEm: '', arquivadoPor: '' }]));
    },
  };
}

export type VmDaCaixa = ReturnType<typeof useJanelaDaCaixa>;

/**
 * A caixa que nasce com o envelope lido dentro. O nome, o tipo e o número saem das regras do cadastro em lote, com as empresas
 * do vm (o hoje.criarCaixaDoLido usa a lista do escritório). Sem lugar escolhido, ela fica sem prateleira.
 */
export function useCaixaDoEnvelope(vm: ArquivoNovo, ref: af.RefDoEnvelope) {
  const { toast } = useRetorno();
  const { caixas, empresas } = vm;
  // o lugar é deste envelope: o do vm.hoje não se limpa e passaria para o próximo da fila
  const [lugarNovo, setLugarNovo] = useState({ prateleira: '', fileira: '' });
  const nova = useMemo(() => {
    const ano = af.anoDoEnvelope(ref);
    // o QR pode ser de uma empresa que ainda não está em lista nenhuma
    const empresa = empresas.find(e => e.codigo === ref.codigo) ?? { codigo: ref.codigo, nome: 'Empresa ' + ref.codigo, regime: '' };
    const linha: af.LinhaDigitada = { chave: af.codigoDoEnvelope(ref), codigo: ref.codigo, ano, outraCaixa: true, tipo: null, numero: null, local: null, observacoes: '' };
    const agora = new Date();
    return af.montarLote({ ...af.cabecalhoDoLote(caixas, null, agora), ano, departamento: ref.departamento, envelopes: 'nenhum' }, [linha], caixas, [empresa], agora).linhas[0];
  }, [ref, caixas, empresas]);
  const { prateleira, fileira } = lugarNovo;
  return {
    /** '002' */
    numero: nova.numero,
    lugarNovo,
    mudarLugarNovo(campos: Partial<typeof lugarNovo>) { setLugarNovo(l => ({ ...l, ...campos })); },
    /** só uma das duas escolhida */
    falta: !prateleira === !fileira ? '' : prateleira ? 'Escolha também a fileira.' : 'Escolha também a prateleira.',
    /** devolve se a caixa foi criada */
    async criar(): Promise<boolean> {
      if (nova.situacao !== 'nova') { toast(nova.texto); return false; }
      const { chave, codigo, nome, tipo, ano, numero } = nova;
      const local = prateleira && fileira ? af.rotuloDoLugar({ prateleira: Number(prateleira), fileira: Number(fileira) }) : '';
      const r = await vm.lote.cadastrar([{
        chave, tipo: 'criar', rotulo: codigo + ' · Caixa ' + numero + ' · ' + ano, competencias: [ref.competencia],
        rascunho: { codigo, nome, tipo, departamento: ref.departamento, ano, numero: Number(numero), arquivadaEm: formatos.diaEmBrasilia(), local, observacoes: '' },
      }]);
      if (r.problema) return false;
      if (r.falhas) { toast(r.itens.find(i => !i.feito)?.motivo || 'Não deu para criar a caixa.'); return false; }
      if (!r.aviso) toast('Caixa ' + numero + ' criada, com o envelope ' + af.rotuloDaCompetencia(ref.competencia) + ' dentro.');
      return true;
    },
  };
}
