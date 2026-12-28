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
import { GRUPOS_A_PAGAR, grupoAPagar, guiasAPagar, quandoVence, tituloDasGuiasNovas, ultimasGuias, type GrupoAPagar, type GuiaEnviada } from '../dados/guiasDoMes';
import { assuntoDaGuia, chaveDoMes, empresaDaMensagem, mensagemParaSona } from '../dados/regras';
import { repoAreaCliente } from '../dados/repo';
import { tituloDaGuiaNova } from '../dados/visaoGeral';
import { useCelular } from '../partes/useCelular';
import { useJanelaDoComprovante } from './JanelaDeEnvio';
import type { DaCasca, PedidoDaTela } from './useAreaCliente';
import { useBaixarVarios } from './useBaixarVarios';
import { usePixDaGuia } from './usePixDaGuia';
import { useVisualizar } from './useVisualizar';

export type AbaDasGuias = 'apagar' | 'pagas' | 'todas';

/** Uma ação do que está aberto: a primeira é a principal; `leve` = as de menos uso, embaixo. */
export interface AcaoDaGuia { rotulo: string; icone: NomeIcone; fazer: () => void; ocupado?: boolean; leve?: boolean }
export interface ItemAPagar {
  id: string; /** null = o parcelamento (sem logo de órgão) */ tipo: TipoDoQuadradinho | null; nome: string; /** 'mm/aaaa' */ ref: string; sub: string; valor: string;
  quando: { texto: string; tom: '' | 'vencida' | 'hoje' }; grupo: GrupoAPagar; vence: number; /** uma frase embaixo do valor */ nota: string; acoes: AcaoDaGuia[];
}

const mesBr = (c: string) => c.slice(5, 7) + '/' + c.slice(0, 4);
/** as que saem com QR do Pix; a do município quase nunca tem */
const COM_PIX = new Set(['DAS', 'DARF', 'DAE', 'FGTS']);

export function useGuias(props: DaCasca & { onWhatsapp?: (mensagem: string) => void }) {
  const { token, area, hoje, irPara, copiar, marcarGuiaPaga, onWhatsapp } = props;
  const { toast, modal } = useRetorno();
  const abrirComprovante = useJanelaDoComprovante(props);
  const larga = !useCelular();
  const { state } = useLocation();
  const pedido = (state ?? {}) as PedidoDaTela;
  const [abaBruta, setAba] = useState<AbaDasGuias>(pedido.busca || pedido.todas ? 'todas' : 'apagar');
  // no computador a tela já abre com a próxima a pagar aberta; null = a pessoa ainda não escolheu, '' = fechou
  const [escolhida, setEscolhida] = useState<string | null>(null);
  // cada arquivo com o seu andamento: baixar o segundo não solta o botão do primeiro (28/12/2026)
  const [baixando, setBaixando] = useState<ReadonlySet<string>>(new Set());
  const aba: AbaDasGuias = abaBruta === 'pagas' && !area.secoes.pagas ? 'apagar' : abaBruta;

  const vista = useVisualizar();
  const verGuia = (id: string) => vista.ver(id, () => repoAreaCliente.baixarGuia(token, id));
  const verEnviada = (g: GuiaEnviada) => vista.ver(g.id, () => (g.origem === 'documento' ? repoAreaCliente.baixarDocumento(token, g.id) : repoAreaCliente.baixarGuia(token, g.id)));
  const zip = useBaixarVarios();

  async function salvar(id: string, pegar: typeof repoAreaCliente.baixarGuia, semArquivo: string) {
    setBaixando(s => new Set(s).add(id));
    try {
      const pdf = await pegar(token, id);
      if (pdf) baixarArquivo(pdf.nome, pdf.arquivo); else toast(semArquivo);
    } finally { setBaixando(s => { const n = new Set(s); n.delete(id); return n; }); }
  }
  const baixar = (id: string) => { void salvar(id, repoAreaCliente.baixarGuia, 'Não achamos o arquivo desta guia. Fale com o escritório.'); };

  const pedirNova = (titulo: string) => irPara('chamados', { novoChamado: { tipo: 'documento', titulo } });
  /** "Já paguei" (26/11/2026): confirma e a guia sai do "A pagar" neste aparelho */
  const jaPaguei = (g: ac.GuiaDoCliente) => {
    const nome = ac.rotuloDaGuia(g);
    void modal<boolean>({ titulo: 'Já pagou esta guia?', corpo: nome + ' de ' + formatos.reais(g.valor) + ' sai da lista de guias a pagar neste aparelho e continua em Todas. O escritório não é avisado: se quiser, envie o comprovante.',
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Já paguei', valor: true, variante: 'btn-primary' }] })
      .then(sim => { if (sim) { marcarGuiaPaga?.(g.id); toast(nome + ' saiu das guias a pagar.'); } });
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
    const doPix: AcaoDaGuia[] = pix.podeCopiar(g) ? [{ rotulo: 'Copiar Pix', icone: 'copiar', fazer: () => pix.copiar(g), ocupado: !!pix.lendo }] : [];
    const doPdf: AcaoDaGuia[] = g.temPdf ? [{ rotulo: vencida ? 'Baixar a vencida' : 'Baixar', icone: 'download', fazer: () => baixar(g.id), ocupado: baixando.has(g.id) }] : [];
    const onde = empresaDaMensagem(area.resumo?.empresas, g.id);
    return {
      id: g.id, tipo: g.tipo, nome: ac.rotuloDaGuia(g), ref: mesBr(g.competencia), sub: 'Competência ' + mesBr(g.competencia), valor: formatos.reais(g.valor),
      quando: quandoVence(g.situacao, g.vencimento), grupo: vencida ? 'vencidas' : grupoAPagar(g.vencimento, hoje, true), vence: venceEm(g.vencimento),
      nota: dia ? 'Comprovante enviado em ' + dia.slice(8, 10) + '/' + dia.slice(5, 7) : vencida ? 'A vencida não passa no banco.' : '',
      acoes: [
        ...(vencida ? [{ rotulo: 'Pedir guia nova', icone: 'repeat' as const, fazer: () => pedirNova(tituloDaGuiaNova(g)) }] : []),
        ...(COM_PIX.has(g.tipo) ? [...doPix, ...doPdf] : [...doPdf, ...doPix]),
        ...(codigo ? [{ rotulo: 'Copiar o código de barras', icone: 'copiar' as const, fazer: () => copiar(codigo, 'Código'), leve: true }] : []),
        ...(g.temPdf ? [ver(g.id)] : []),
        ...(marcarGuiaPaga ? [{ rotulo: 'Já paguei', icone: 'check' as const, fazer: () => jaPaguei(g), leve: true }] : []),
        { rotulo: 'Enviar o comprovante', icone: 'upload', fazer: () => abrirComprovante(g), leve: true },
        ...(onWhatsapp ? [{ rotulo: 'Falar com a Sona', icone: 'mensagem' as const, fazer: () => onWhatsapp(mensagemParaSona(assuntoDaGuia(g), onde)), leve: true }] : []),
      ],
    };
  };
  // os boletos dos honorários (24/11/2026: "Só o boleto, sem 'pago'"): os três mais novos, sem situação
  const doHonorario = (h: ac.GuiaDoCliente): ItemAPagar => ({
    id: h.id, tipo: 'HON', nome: 'Honorários do escritório', ref: mesBr(h.competencia), sub: 'Competência ' + mesBr(h.competencia), valor: formatos.reais(h.valor),
    quando: { texto: 'Vencimento ' + h.vencimento.slice(0, 5), tom: '' }, grupo: grupoAPagar(h.vencimento, hoje, false), vence: venceEm(h.vencimento), nota: '',
    acoes: [
      ...(h.pix ? [{ rotulo: 'Copiar Pix', icone: 'copiar' as const, fazer: () => copiar(h.pix!, 'Pix copia e cola') }] : []),
      ...(h.temPdf ? [{ rotulo: 'Baixar o boleto', icone: 'download' as const, fazer: () => baixar(h.id), ocupado: baixando.has(h.id) }] : []),
      ...(h.linha ? [{ rotulo: 'Copiar o código de barras', icone: 'copiar' as const, fazer: () => copiar(h.linha!, 'Código'), leve: true }] : []),
      ...(h.temPdf ? [{ ...ver(h.id), rotulo: 'Ver o boleto' }] : []),
    ],
  });
  const itens: ItemAPagar[] = [
    ...r.guias.map(daGuia), ...area.honorarios.slice(0, 3).map(doHonorario),
    // os parcelamentos ativos (nunca "atrasado"): a Área só tem os números, sem a guia
    ...area.parcelamentos.map((x): ItemAPagar => ({
      id: x.id, tipo: null, nome: 'Parcelamento ' + x.orgao, ref: '', sub: (x.modalidade ? x.modalidade + ' · ' : '') + 'parcela ' + x.parcela + ' de ' + x.parcelas, valor: formatos.reais(x.valorParcela),
      quando: { texto: 'Vencimento ' + x.vencimento.slice(0, 5), tom: '' }, grupo: grupoAPagar(x.vencimento, hoje, false), vence: venceEm(x.vencimento), nota: '', acoes: [],
    })),
  ];
  const grupos = GRUPOS_A_PAGAR.map(g => ({ ...g, itens: itens.filter(i => i.grupo === g.id).sort((a, b) => a.vence - b.vence) })).filter(g => g.itens.length);
  const naOrdem = grupos.flatMap(g => g.itens);
  const aberto = escolhida ?? (larga ? naOrdem.find(i => i.grupo !== 'vencidas' && i.grupo !== 'outros' && i.acoes.length)?.id ?? '' : '');
  const vencidas = r.guias.filter(g => g.situacao === 'vencida');
  const comPdf = r.guias.filter(g => g.temPdf).map(g => g.id);

  const honorarioAberto = area.honorarios.find(h => h.id === aberta);
  const codigoDaAberta = honorarioAberto?.linha || (r.guias.some(g => g.id === aberta && g.situacao !== 'vencida') ? area.codigos[aberta] : '') || '';
  const guiaNaJanela = area.guias.find(g => g.id === aberta);

  return {
    aba, escolherAba: setAba,
    abas: [{ id: 'apagar' as const, rotulo: 'A pagar', icone: 'recibo' as const }, ...(area.secoes.pagas ? [{ id: 'pagas' as const, rotulo: 'Pagas', icone: 'check' as const }] : []), { id: 'todas' as const, rotulo: 'Todas', icone: 'pastaAberta' as const }],
    // ---------- a pagar ----------
    /** só as guias: o honorário e o parcelamento não têm o "pago", somar diria um total errado */
    total: formatos.reais(r.total), temGuia: r.guias.length > 0,
    totalSub: r.guias.length + (r.guias.length === 1 ? ' guia a pagar' : ' guias a pagar'), vencidas: vencidas.length ? vencidas.length + (vencidas.length === 1 ? ' vencida' : ' vencidas') : '',
    grupos, larga, aberto,
    escolher: (id: string) => setEscolhida(aberto === id ? '' : id),
    pedirTodasNovas: vencidas.length > 1 ? { rotulo: 'Pedir as ' + vencidas.length + ' novas', fazer: () => pedirNova(tituloDasGuiasNovas(vencidas)) } : null,
    comPdf: comPdf.length, juntando: zip.juntando, separados: zip.separados,
    baixarTodas: () => { void zip.baixarVarios(comPdf, id => repoAreaCliente.baixarGuia(token, id), nomeDoZip(area.resumo?.empresas?.[0]?.nome ?? '', chaveDoMes(hoje), 'Guias a pagar')); },
    // sem nada a pagar, as últimas guias enviadas (28/12/2026: "melhora isso", o cartão ficava oco)
    enviadas: r.guias.length ? [] : ultimasGuias(area.emitidas, chaveDoMes(hoje), 5), verEnviada,
    // ---------- as pagas ----------
    pagas: [...area.pagas].sort((a, b) => venceEm(b.pagoEm) - venceEm(a.pagoEm)).map(p => ({
      id: p.id, tipo: p.tipo ?? null, nome: p.nome, ref: mesBr(p.competencia), sub: 'Paga em ' + p.pagoEm.slice(0, 5), valor: formatos.reais(p.valor), ocupado: baixando.has(p.id),
      comprovante: p.temComprovante ? () => { void salvar(p.id, repoAreaCliente.baixarComprovante, 'O comprovante ainda não chegou. Fale com o escritório.'); } : null,
    })),
    // ---------- a janela ----------
    vista, setas: vista.setas(comPdf, id => repoAreaCliente.baixarGuia(token, id)),
    copiarPixDaAberta: pix.copiarDaAberta, copiarDaAberta: codigoDaAberta ? () => copiar(codigoDaAberta, 'Código') : undefined,
    mensagemDaAberta: guiaNaJanela ? mensagemParaSona(assuntoDaGuia(guiaNaJanela), empresaDaMensagem(area.resumo?.empresas, guiaNaJanela.id)) : '',
  };
}
