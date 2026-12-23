// O que a janela da caixa mostra e faz (23/12/2026: "refaça a tela"). A gravação de um mês, a retirada e a devolução são do
// vm.hoje; aqui ficam a grade, o painel do mês tocado, o histórico, a entrega ao cliente e as perguntas antes de mexer em
// vários envelopes de uma vez.
import { arquivoFisico as af } from '@nads/core';
import { useRetorno, type ItemMenu } from '@nads/ui';
import { useMemo, useState } from 'react';
import { imprimirEtiquetasDasCaixas, imprimirEtiquetasDosEnvelopes } from '../imprimirEtiquetas';
import type { ArquivoNovo } from './useArquivoNovo';
import { useImpressao } from './useImpressao';

/** O que está aberto embaixo da grade. */
export type PainelDaCaixa =
  | { tipo: 'falta'; mes: af.MesDaJanela }
  | { tipo: 'envelope'; envelope: af.Envelope; fora: af.CoisaFora | null }
  | { tipo: 'novo' };

/** o que o vm.hoje guarda como escolhido: o id do envelope ou 'mes:AAAA-MM' */
export const chaveDoMes = (m: af.MesDaJanela) => m.envelope?.id ?? 'mes:' + m.competencia;

export function useJanelaDaCaixa(vm: ArquivoNovo, caixa: af.Caixa) {
  const { hoje } = vm;
  const { toast, modal } = useRetorno();
  const { imprimir } = useImpressao();
  const linha = useMemo(() => af.linhaDaCaixa(caixa, new Date()), [caixa]);
  const grade = useMemo(() => af.gradeDaJanela(caixa, vm.impressos, new Date()), [caixa, vm.impressos]);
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
        botoes: [{ rotulo: 'Voltar', valor: false, variante: 'btn-outline' }, { rotulo: 'Guardar os ' + quantos, valor: true, variante: 'btn-primary' }],
      });
      if (!sim) return;
    }
    await hoje.completarOAno();
  }

  async function tirarTodos() {
    const quantos = caixa.envelopes.length;
    const todos = quantos === 1 ? '1 envelope' : quantos + ' envelopes';
    const sim = await modal<boolean>({
      icone: 'alert', titulo: quantos === 1 ? 'Tirar o envelope da caixa?' : 'Tirar os ' + todos + ' da caixa?', texto: 'Eles saem do controle desta caixa. O papel continua onde estiver.',
      botoes: [{ rotulo: 'Voltar', valor: false, variante: 'btn-outline' }, { rotulo: quantos === 1 ? 'Tirar' : 'Tirar os ' + quantos, valor: true, variante: 'btn-danger' }],
    });
    if (sim) await vm.mudarCaixa(caixa.id, atual => af.tirarTodosOsEnvelopes(atual, vm.eu, new Date().toISOString()), quantos === 1 ? '1 envelope tirado da caixa.' : todos + ' tirados da caixa.');
  }

  async function entregar() {
    const para = entrega?.trim();
    if (!para) return;
    const sim = await modal<boolean>({
      icone: 'alert', titulo: 'Entregar ao cliente a caixa ' + af.rotuloDaCaixa(caixa) + '?',
      texto: caixa.nome + '. Quem recebeu: ' + para + '. Depois de registrar a entrega, não dá mais para mexer na caixa.',
      botoes: [{ rotulo: 'Voltar', valor: false, variante: 'btn-outline' }, { rotulo: 'Entregue', valor: true, variante: 'btn-danger' }],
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
  const acoes: ItemMenu[] = [
    { rotulo: 'Etiqueta da caixa', icone: 'qrCode', onClick: () => void imprimir(() => imprimirEtiquetasDasCaixas([caixa])) },
    { rotulo: 'Etiquetas dos envelopes' + (envelopes ? ' (' + af.rotuloDeFolhas(envelopes) + ')' : ''), icone: 'impressora', desabilitado: !envelopes, onClick: () => void imprimir(() => imprimirEtiquetasDosEnvelopes(caixa, caixa.envelopes)) },
    'separador',
    ...(saiu ? [] : [{ rotulo: 'Editar a caixa', icone: 'lapis' as const, onClick: () => hoje.editarCaixa(caixa) }]),
    { rotulo: 'Outra caixa desta empresa', icone: 'plus', onClick: () => vm.abrirCadastro({ lugar: af.lerLugar(caixa.local), empresa: { codigo: caixa.codigo, ano: caixa.ano, departamento: caixa.departamento } }) },
    ...(saiu || !vm.admin ? [] : [{
      rotulo: 'Entregar ao cliente', icone: 'caminhao' as const, desabilitado: linha.fora.length > 0,
      dica: linha.fora.length ? 'Há coisa retirada: registre a devolução antes.' : undefined,
      onClick: () => { hoje.cancelarRetirada(); setEntrega(''); },
    }]),
    ...(saiu ? [] : envelopes
      ? ['separador' as const, { rotulo: 'Tirar todos os envelopes', icone: 'arquivo' as const, perigo: true, desabilitado: !!naoTira || vm.ocupado, dica: naoTira || undefined, onClick: () => void tirarTodos() }]
      : linha.fora.length ? [] : ['separador' as const, { rotulo: 'Excluir a caixa vazia', icone: 'lixeira' as const, perigo: true, desabilitado: vm.ocupado, onClick: () => void hoje.apagar(caixa) }]),
  ];

  return {
    linha, grade, historico, saiu, acoes, painel: acharPainel(),
    /** a caixa inteira fora */
    foraACaixa: linha.fora.find(f => f.alvo.envelope == null) ?? null,
    retirandoACaixa: hoje.retirando != null && hoje.retirando.alvo.envelope == null,
    retirandoOEnvelope: (id: string) => hoje.retirando?.alvo.envelope === id,
    retirarACaixa() { setEntrega(null); hoje.comecarRetirada(null); },
    guardarOsQueFaltam,
    /** fecha a câmera, se ela está por baixo, e mostra a fileira */
    verAFileira(l: af.Lugar) { vm.fecharJanela(); vm.fecharLeitor(); vm.verFileira(l); },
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
