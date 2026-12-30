// ViewModel de Guias. Repensada em 28/12/2026 ("precisamos refazer as 3, repensa-las"; "o que aparece em guias nao aparece em
// documentos"): a tela responde "o que eu tenho para pagar?". Uma lista só, por urgência (vencidas, próximos 7 dias, depois), com
// os honorários e os parcelamentos juntos; a guia escolhida abre embaixo da linha com as ações dela (ao lado, a lista ficava "esmirrada"). Saíram o mês e o calendário. As que já
// passaram ficam em Todas, a mesma lista de arquivos de Documentos. As regras estão em dados/guiasDoMes.ts.
import { areaCliente as ac, formatos } from '@nads/core';
import { useRetorno, type NomeIcone } from '@nads/ui';
import { useState } from 'react';
import { useLocation } from 'react-router';
import type { TipoDoQuadradinho } from '../dados/areaCliente';
import { baixarArquivo } from '../dados/baixar';
import { nomeDoZip } from '../dados/biblioteca';
import { doisUltimosMeses, guiasAPagar, QUADROS_DA_LISTA, quandoVence, ultimasGuias, type GuiaEnviada, type QuadroDaLista } from '../dados/guiasDoMes';
import { assuntoDaGuia, chaveDoMes, empresaDaMensagem, mensagemParaSona } from '../dados/regras';
import { repoAreaCliente } from '../dados/repo';
import { textoDoRecalculo, type ItemDoRecalculo } from '../dados/recalculo';
import { carimbarGuia } from '../partes/movimentosDaTela';
import type { DaCasca, PedidoDaTela } from './useAreaCliente';
import { useBaixarVarios } from './useBaixarVarios';
import { usePixDaGuia } from './usePixDaGuia';
import { useVisualizar } from './useVisualizar';

export type AbaDasGuias = 'apagar' | 'pagas' | 'todas';

/** Uma ação do que está aberto: a primeira é a principal; `leve` = as de menos uso, embaixo. */
export interface AcaoDaGuia {
  rotulo: string; icone: NomeIcone; fazer: () => void; ocupado?: boolean; leve?: boolean;
}
export interface ItemAPagar {
  id: string; /** null = o parcelamento (sem logo de órgão) */ tipo: TipoDoQuadradinho | null; nome: string; /** 'mm/aaaa' */ ref: string; /** a segunda linha do parcelamento */ sub: string; valor: number;
  quando: { texto: string; tom: '' | 'vencida' | 'hoje' }; grupo: QuadroDaLista; vence: number; /** uma frase embaixo do valor */ nota: string; acoes: AcaoDaGuia[];
}

const mesBr = (c: string) => c.slice(5, 7) + '/' + c.slice(0, 4);
/** as que saem com QR do Pix; a do município quase nunca tem */
const COM_PIX = new Set(['DAS', 'DARF', 'DAE', 'FGTS']);

/** o id da janela quando o que está aberto é um comprovante: só para ver */
const DO_COMPROVANTE = 'comprovante:';
const diaIso = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

export function useGuias(props: DaCasca) {
  const { token, area, hoje, copiar, marcarGuiaPaga } = props;
  const { toast, modal } = useRetorno();
  const { state } = useLocation();
  const pedido = (state ?? {}) as PedidoDaTela;
  const [abaBruta, setAba] = useState<AbaDasGuias>(pedido.busca || pedido.todas ? 'todas' : 'apagar');
  const [aberto, setAberto] = useState('');
  // cada arquivo com o seu andamento: baixar o segundo não solta o botão do primeiro (28/12/2026)
  const [baixando, setBaixando] = useState<ReadonlySet<string>>(new Set());
  const aba: AbaDasGuias = abaBruta === 'pagas' && !area.secoes.pagas ? 'apagar' : abaBruta;

  const vista = useVisualizar();
  const verGuia = (id: string) => vista.ver(id, () => repoAreaCliente.baixarGuia(token, id));
  const verEnviada = (g: GuiaEnviada) => vista.ver(g.id, () => (g.origem === 'documento' ? repoAreaCliente.baixarDocumento(token, g.id) : repoAreaCliente.baixarGuia(token, g.id)));
  const zip = useBaixarVarios({ emZip: true });

  async function salvar(id: string, pegar: typeof repoAreaCliente.baixarGuia, semArquivo: string): Promise<boolean> {
    setBaixando(s => new Set(s).add(id));
    try {
      const pdf = await pegar(token, id);
      if (pdf) baixarArquivo(pdf.nome, pdf.arquivo); else toast(semArquivo);
      return !!pdf;
    } finally { setBaixando(s => { const n = new Set(s); n.delete(id); return n; }); }
  }
  const baixar = (id: string) => salvar(id, repoAreaCliente.baixarGuia, 'Não achamos o arquivo desta guia. Fale com o escritório.');

  /** a janela Recalcular aberta, com os ids já marcados (29/12/2026) */
  const [recalculando, setRecalculando] = useState<{ ids: readonly string[]; umaSo?: boolean } | null>(null);
  async function pedirRecalculo(itens: ItemDoRecalculo[]) {
    try {
      if (await repoAreaCliente.abrirChamado(token, { tipo: 'documento', texto: textoDoRecalculo(itens) })) {
        setRecalculando(null);
        toast('Pedido enviado. A guia nova aparece aqui quando o escritório mandar.');
      } else toast('Não deu para enviar o pedido. Fale com o escritório.');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não deu para enviar o pedido. Tente de novo.');
    }
  }
  /** "Já paguei" (26/11/2026): confirma e a guia sai do "A pagar" neste aparelho */
  const jaPaguei = (g: ac.GuiaDoCliente) => {
    const nome = ac.rotuloDaGuia(g);
    void modal<boolean>({ titulo: 'Já pagou esta guia?', corpo: nome + ' de ' + formatos.reais(g.valor) + ' sai da lista de guias a pagar neste aparelho e continua em Todas. O escritório não é avisado: se quiser, mande o comprovante em Documentos.',
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Já paguei', valor: true, variante: 'btn-primary' }] })
      .then(sim => {
        if (!sim) return;
        const carimbou = carimbarGuia(g.id);
        marcarGuiaPaga?.(g.id, carimbou);
        void carimbou.then(() => toast(nome + ' saiu das guias a pagar.'));
      });
  };

  // a guia aberta na janela: o Pix e o código para pagar, sem voltar à lista
  const aberta = vista.aberto?.id ?? '';
  const pix = usePixDaGuia({ token, hoje, aberta: [...area.guias, ...area.honorarios].find(g => g.id === aberta), arquivo: vista.aberto?.arquivo });

  // ---------- a lista ----------
  const r = guiasAPagar(area.guias, hoje);
  const venceEm = (br: string) => ac.dataDoVencimento(br)?.getTime() ?? Infinity;
  const ver = (id: string): AcaoDaGuia => ({ rotulo: 'Ver a guia', icone: 'olho', fazer: () => verGuia(id), ocupado: vista.abrindo === id });

  const daGuia = (g: ac.GuiaDoCliente): ItemAPagar => {
    const vencida = g.situacao === 'vencida', codigo = vencida ? '' : area.codigos[g.id] ?? '';
    const enviado = ac.comprovanteDaGuia(g, area.envios), dia = enviado ? formatos.diaEmBrasilia(enviado.recebidoEm) : '';
    const doPix: AcaoDaGuia[] = pix.podeCopiar(g) ? [{ rotulo: 'Copiar Pix', icone: 'pix', fazer: () => pix.copiar(g), ocupado: !!pix.lendo }] : [];
    const doPdf: AcaoDaGuia[] = g.temPdf ? [{ rotulo: vencida ? 'Baixar a vencida' : 'Baixar', icone: 'download', fazer: () => baixar(g.id), ocupado: baixando.has(g.id) }] : [];
    return {
      id: g.id, tipo: g.tipo, nome: ac.rotuloDaGuia(g), ref: mesBr(g.competencia), sub: '', valor: g.valor,
      quando: quandoVence(g.situacao, g.vencimento), grupo: vencida ? 'vencidas' : 'avencer', vence: venceEm(g.vencimento),
      nota: dia ? 'Comprovante enviado em ' + dia.slice(8, 10) + '/' + dia.slice(5, 7) : vencida ? 'A vencida não passa no banco.' : '',
      acoes: [
        ...(vencida ? [{ rotulo: 'Recalcular', icone: 'repeat' as const, fazer: () => setRecalculando({ ids: [g.id], umaSo: true }), leve: true }] : []),
        ...(COM_PIX.has(g.tipo) ? [...doPix, ...doPdf] : [...doPdf, ...doPix]),
        ...(codigo ? [{ rotulo: 'Copiar o código de barras', icone: 'barras' as const, fazer: () => copiar(codigo, 'Código'), leve: true }] : []),
        ...(g.temPdf ? [ver(g.id)] : []),
        ...(marcarGuiaPaga ? [{ rotulo: 'Já paguei', icone: 'check' as const, fazer: () => jaPaguei(g), leve: true }] : []),
      ],
    };
  };
  // os boletos dos honorários (24/11/2026: "Só o boleto, sem 'pago'"): os três mais novos, sem situação
  const semSituacao = (br: string) => ({ texto: (venceEm(br) >= new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime() ? 'Vence ' : 'Vencimento ') + br.slice(0, 5), tom: '' as const });
  const doHonorario = (h: ac.GuiaDoCliente): ItemAPagar => ({
    id: h.id, tipo: 'HON', nome: 'Honorários do escritório', ref: mesBr(h.competencia), sub: '', valor: h.valor,
    quando: semSituacao(h.vencimento), grupo: 'outros', vence: venceEm(h.vencimento), nota: '',
    acoes: [
      ...(h.pix ? [{ rotulo: 'Copiar Pix', icone: 'pix' as const, fazer: () => copiar(h.pix!, 'Pix copia e cola') }] : []),
      ...(h.temPdf ? [{ rotulo: 'Baixar o boleto', icone: 'download' as const, fazer: () => baixar(h.id), ocupado: baixando.has(h.id) }] : []),
      ...(h.linha ? [{ rotulo: 'Copiar o código de barras', icone: 'barras' as const, fazer: () => copiar(h.linha!, 'Código'), leve: true }] : []),
      ...(h.temPdf ? [{ ...ver(h.id), rotulo: 'Ver o boleto' }] : []),
    ],
  });
  const itens: ItemAPagar[] = [
    ...r.guias.map(daGuia), ...area.honorarios.slice(0, 3).map(doHonorario),
    // os parcelamentos ativos (nunca "atrasado"): a Área só tem os números, sem a guia
    ...area.parcelamentos.map((x): ItemAPagar => ({
      id: x.id, tipo: null, nome: 'Parcelamento ' + x.orgao, ref: '', sub: (x.modalidade ? x.modalidade + ' · ' : '') + 'parcela ' + x.parcela + ' de ' + x.parcelas, valor: x.valorParcela,
      quando: semSituacao(x.vencimento), grupo: 'outros', vence: venceEm(x.vencimento), nota: '', acoes: [],
    })),
  ];
  const vencidas = r.guias.filter(g => g.situacao === 'vencida');
  // um botão só para todas as vencidas; abre a janela com todas marcadas
  const pedirTodasNovas = vencidas.length ? { rotulo: 'Recalcular', fazer: () => setRecalculando({ ids: vencidas.map(g => g.id) }) } : null;
  // o botão da linha é a primeira ação; com mais de uma vencida, o pedido é um só, no alto do quadro
  const grupos = QUADROS_DA_LISTA.map(g => {
    const doQuadro = itens.filter(i => i.grupo === g.id).sort((a, b) => a.vence - b.vence);
    return { ...g, soma: doQuadro.reduce((s, i) => s + i.valor, 0), pedir: g.id === 'vencidas' ? pedirTodasNovas : null,
      itens: doQuadro.map(i => ({ ...i, botao: g.id === 'vencidas' && pedirTodasNovas ? null : i.acoes[0] ?? null })) };
  }).filter(g => g.itens.length);
  const comPdf = r.guias.filter(g => g.temPdf).map(g => g.id);

  const honorarioAberto = area.honorarios.find(h => h.id === aberta);
  const codigoDaAberta = honorarioAberto?.linha || (r.guias.some(g => g.id === aberta && g.situacao !== 'vencida') ? area.codigos[aberta] : '') || '';
  const guiaNaJanela = area.guias.find(g => g.id === aberta);

  const ultimas = r.guias.length ? [] : doisUltimosMeses(ultimasGuias(area.emitidas, chaveDoMes(hoje), 40));
  const vencimentoDe = (g: { id: string }) => area.guias.find(x => x.id === g.id)?.vencimento.slice(0, 5) ?? '';
  return {
    aba, escolherAba: setAba,
    abas: [{ id: 'apagar' as const, rotulo: 'A pagar', icone: 'recibo' as const }, ...(area.secoes.pagas ? [{ id: 'pagas' as const, rotulo: 'Pagas', icone: 'check' as const }] : []), { id: 'todas' as const, rotulo: 'Todas', icone: 'pastaAberta' as const }],
    // ---------- a pagar ----------
    /** só as guias: o honorário e o parcelamento não têm o "pago", somar diria um total errado */
    total: formatos.reais(r.total), temGuia: r.guias.length > 0,
    totalSub: r.guias.length + (r.guias.length === 1 ? ' guia a pagar' : ' guias a pagar'), vencidas: vencidas.length ? vencidas.length + (vencidas.length === 1 ? ' vencida' : ' vencidas') : '',
    grupos, aberto,
    escolher: (id: string) => setAberto(aberto === id ? '' : id),
    juntando: zip.juntando,
    baixarVarias: (ids: readonly string[]) => { void zip.baixarVarios(ids, id => repoAreaCliente.baixarGuia(token, id), nomeDoZip(area.resumo?.empresas?.[0]?.nome ?? '', chaveDoMes(hoje), 'Guias a pagar')); },
    // sem nada a pagar, as últimas guias enviadas (28/12/2026: "melhora isso", o cartão ficava oco)
    // nas mesmas colunas das guias a pagar; o vencimento só quando a Área tem o de todas (uma data solta deixava a coluna quase vazia), sem dizer se foi paga (29/12/2026)
    // só os dois últimos meses, um bloco por mês com o total, como as guias a pagar ("aqui tá separado", "não deixa tantas guias ali")
    enviadas: [...new Set(ultimas.map(g => g.ref))].map(ref => ({ ref, rotulo: 'Guias de ' + formatos.rot(ref.slice(3) + '-' + ref.slice(0, 2)).split(' ')[0], soma: formatos.reais(ultimas.reduce((s, g) => g.ref === ref ? s + g.valor : s, 0)), itens: ultimas.filter(g => g.ref === ref).map(g => ({
      ...g, vencimento: ultimas.every(vencimentoDe) ? vencimentoDe(g) : '', ocupado: baixando.has(g.id), ver: () => verEnviada(g),
      baixar: () => salvar(g.id, g.origem === 'documento' ? repoAreaCliente.baixarDocumento : repoAreaCliente.baixarGuia, 'Não achamos o arquivo desta guia. Fale com o escritório.'),
    })) })),
    // ---------- as pagas ----------
    pagas: [...area.pagas].sort((a, b) => venceEm(b.pagoEm) - venceEm(a.pagoEm)).map(p => ({
      id: p.id, tipo: p.tipo ?? null, nome: p.nome, ref: mesBr(p.competencia), sub: 'Paga em ' + p.pagoEm.slice(0, 5), pagaEm: p.pagoEm, valor: formatos.reais(p.valor), ocupado: vista.abrindo === DO_COMPROVANTE + p.id,
      // o comprovante é só para ver (29/12/2026: "O comprovante nao tem como baixar, ele vai mandar pra sona arquivar")
      comprovante: p.temComprovante ? () => { void vista.ver(DO_COMPROVANTE + p.id, () => repoAreaCliente.baixarComprovante(token, p.id)); } : null,
    })),
    recalculo: recalculando && vencidas.length ? {
      marcadas: recalculando.ids, umaSo: recalculando.umaSo, hoje: diaIso(hoje), fechar: () => setRecalculando(null), pedir: pedirRecalculo,
      guias: vencidas.map(g => ({ id: g.id, tipo: g.tipo, nome: ac.rotuloDaGuia(g), ref: mesBr(g.competencia), valor: formatos.reais(g.valor) })),
    } : null,
    // ---------- a janela ----------
    soVer: !!vista.aberto?.id.startsWith(DO_COMPROVANTE),
    vista, setas: vista.setas(comPdf, id => repoAreaCliente.baixarGuia(token, id)),
    copiarPixDaAberta: pix.copiarDaAberta, copiarDaAberta: codigoDaAberta ? () => copiar(codigoDaAberta, 'Código') : undefined,
    mensagemDaAberta: guiaNaJanela ? mensagemParaSona(assuntoDaGuia(guiaNaJanela), empresaDaMensagem(area.resumo?.empresas, guiaNaJanela.id)) : '',
  };
}
