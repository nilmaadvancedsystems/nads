// O "Copiar Pix" das guias (28/12/2026): lê o Pix do PDF quando o cliente pede, ou quando ele abre a guia na janela. Nunca em
// segundo plano: buscar o PDF conta para o escritório como "o cliente abriu a guia".
import { areaCliente as ac, formatos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { repoAreaCliente } from '../dados/repo';
import { pixDoPdf, type PixLido } from '../dados/pixDaGuia';

/** a guia que ainda se paga com o próprio PDF: a vencida precisa de outra e a paga não precisa de nada */
const pagavel = (g: ac.GuiaDoCliente, hoje: Date) => !g.pagoEm && ac.situacaoDaGuia(g.vencimento, hoje) !== 'vencida';
const chaveDe = (g: ac.GuiaDoCliente) => [g.id, g.numero ?? '', g.vencimento, g.valor].join('|');
/** de qual guia é: quem copia dois seguidos não confunde */
const copiado = (g: ac.GuiaDoCliente) => 'Pix copiado: ' + (g.tipo === 'HON' ? 'honorários' : ac.rotuloDaGuia(g)) + (g.valor > 0 ? ', ' + formatos.reais(g.valor) : '') + '.';
const NAO_COPIOU = 'Não deu para copiar. Baixe a guia e use o QR Code dela.';
const DEMORA_MS = 700;

export function usePixDaGuia({ token, hoje, aberta, arquivo }: {
  token: string; hoje: Date;
  /** a guia aberta na janela e o PDF dela */
  aberta?: ac.GuiaDoCliente; arquivo?: Blob;
}) {
  const { toast, modal } = useRetorno();
  const [lendo, setLendo] = useState('');
  // o que já foi lido, pela guia (outra emissão muda o número, o vencimento ou o valor, e é lida de novo)
  const lidos = useRef(new Map<string, PixLido>());
  // de qual emissão é o PDF da janela: a guia refeita com a janela aberta não fica com o Pix do PDF antigo
  const emissao = useRef(new WeakMap<Blob, string>());
  const [doAberto, setDoAberto] = useState({ chave: '', pix: '' });

  const guia = aberta && pagavel(aberta, hoje) ? aberta : undefined;
  const chave = guia ? chaveDe(guia) : '', valor = guia?.valor ?? 0, pronto = guia?.pix ?? '';
  useEffect(() => {
    if (!chave || !arquivo || pronto) return;
    if (!emissao.current.has(arquivo)) emissao.current.set(arquivo, chave);
    if (emissao.current.get(arquivo) !== chave) return;
    let vivo = true;
    void (async () => {
      const lido = lidos.current.get(chave) ?? await pixDoPdf(arquivo, valor, () => !vivo).catch(() => null);
      if (!lido || !vivo) return;
      lidos.current.set(chave, lido);
      setDoAberto({ chave, pix: lido.pix });
    })();
    return () => { vivo = false; };
  }, [chave, arquivo, valor, pronto]);

  async function buscar(g: ac.GuiaDoCliente): Promise<PixLido> {
    const k = chaveDe(g);
    const ja = g.pix ? { pix: g.pix } : lidos.current.get(k);
    if (ja) return ja;
    const pdf = await repoAreaCliente.baixarGuia(token, g.id);
    if (!pdf) throw new Error('Não achamos o arquivo desta guia. Fale com o escritório.');
    const lido = await pixDoPdf(pdf.arquivo, g.valor).catch(() => { throw new Error('Não deu para ler o Pix desta guia. Baixe a guia e use o QR Code dela.'); });
    lidos.current.set(k, lido);
    return lido;
  }

  async function copiar(g: ac.GuiaDoCliente) {
    if (lendo) return;
    setLendo(g.id);
    const demora = setTimeout(() => toast('Lendo o Pix da guia…'), DEMORA_MS);
    try {
      const busca = buscar(g);
      // o iPhone só deixa copiar dentro do toque: a cópia começa já, com o texto prometido
      const copia = copiarPrometido(busca.then(l => l.pix));
      const { pix, falta } = await busca.finally(() => clearTimeout(demora));
      if (falta === 'valor') { toast('O valor do Pix não confere com o desta guia. Fale com o escritório antes de pagar.'); return; }
      if (!pix) { toast('Não achamos o Pix nesta guia. Abra a guia para ver como pagar.'); return; }
      if (await copia || await copiarAgora(pix)) { toast(copiado(g)); return; }
      // demorou e o navegador não deixou: mais um toque copia, no próprio toque
      let feito: Promise<boolean> | undefined;
      await modal<boolean>({ titulo: 'O Pix está pronto', corpo: ac.rotuloDaGuia(g) + ', ' + formatos.reais(g.valor) + '. Toque em Copiar e cole no aplicativo do banco, em Pix copia e cola.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Copiar', valor: true, variante: 'btn-primary', aoClicar: () => { feito = copiarAgora(pix); } }] });
      if (feito) toast(await feito ? copiado(g) : NAO_COPIOU);
    } catch (e) { toast((e as Error).message); } finally { setLendo(''); }
  }

  const pixDaAberta = pronto || (chave && doAberto.chave === chave ? doAberto.pix : '');
  return {
    lendo,
    podeCopiar: (g: ac.GuiaDoCliente) => (!!g.pix || g.temPdf) && pagavel(g, hoje),
    copiar: (g: ac.GuiaDoCliente) => { void copiar(g); },
    /** na janela, só quando a guia aberta tem mesmo o Pix */
    copiarDaAberta: guia && pixDaAberta ? () => { void copiarAgora(pixDaAberta).then(ok => toast(ok ? copiado(guia) : NAO_COPIOU)); } : undefined,
  };
}

// sem o then no começo: a cópia sai no próprio toque
async function copiarAgora(texto: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(texto); return true; } catch { return false; }
}

async function copiarPrometido(texto: Promise<string>): Promise<boolean> {
  const conteudo = texto.then(t => { if (!t) throw new Error('sem Pix'); return new Blob([t], { type: 'text/plain' }); });
  // sem Pix ou com erro, quem avisa é quem pediu
  conteudo.catch(() => undefined);
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': conteudo })]);
    return true;
  } catch { return false; }
}
