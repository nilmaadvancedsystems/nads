// O print da chamada na mesa (Vitor, 10/12/2026: "deixa parecido com o do Claude, ele ja le o que ta na tela ... ele identifica
// quadrado, fonte, valor"; "deixa o anexo, a pessoa clicando em comentar, ela comenta a imagem"): colado, vira um anexo com a
// miniatura; no Comentar, o print abre grande, o nads lê a imagem (os textos, os valores e os quadros da tela: core/tarefas/mesa/
// regioes.ts) e a parte sob o mouse acende. Clicou, a parte ganha o quadro numerado e o comentário; arrastando, marca um pedaço
// à mão. Uma forma só (o quadro). O "exportar" desenha tudo num JPEG para mandar.
import { tarefas } from '@nads/core';
import { BotaoFechar, Icone, useJanela } from '@nads/ui';
import { useEffect, useMemo, useRef, useState, type PointerEvent as EventoDoPonteiro } from 'react';
import { createPortal } from 'react-dom';
import { MAIOR_IMAGEM } from '../../dados/mesa';

/** Uma marca no print, na medida da imagem: o quadro e o comentário (pode ficar sem). */
export interface MarcaDoPrint { x: number; y: number; w: number; h: number; texto: string }

const COR = '#e5252a';
const MAIOR_LADO = 1600;

/** A imagem carregada (para medir, ler e desenhar). */
function useImagem(src: string): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    const i = new Image();
    i.onload = () => setImg(i);
    i.src = src;
    return () => { i.onload = null; };
  }, [src]);
  return img;
}

/** Desenha o print com as marcas: o quadro vermelho, o número na quina e o comentário logo abaixo. */
function desenhar(ctx: CanvasRenderingContext2D, img: HTMLImageElement, marcas: readonly MarcaDoPrint[], escala: number) {
  const w = img.naturalWidth * escala, h = img.naturalHeight * escala;
  ctx.drawImage(img, 0, 0, w, h);
  const traco = Math.max(3, Math.round(img.naturalWidth / 320)) * escala;
  const tam = Math.max(15, Math.round(img.naturalWidth / 55)) * escala;
  ctx.lineJoin = 'round';
  marcas.forEach((k, i) => {
    const x = k.x * escala, y = k.y * escala, kw = k.w * escala, kh = k.h * escala;
    ctx.strokeStyle = COR;
    ctx.lineWidth = traco;
    ctx.strokeRect(x, y, kw, kh);
    // o número na quina de cima
    const r = tam * 0.72;
    ctx.fillStyle = COR;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 ' + Math.round(tam * 0.85) + 'px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), x, y + 1);
    ctx.textAlign = 'left';
    if (!k.texto) return;
    // o comentário numa etiqueta branca, embaixo do quadro (em cima, se não couber)
    ctx.font = '600 ' + tam + 'px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.textBaseline = 'top';
    const pad = tam * 0.4;
    const larg = Math.min(w - 8, ctx.measureText(k.texto).width + pad * 2);
    const alt = tam * 1.3 + pad;
    const ex = Math.min(Math.max(4, x), w - larg - 4);
    const ey = y + kh + traco + alt < h ? y + kh + traco : Math.max(4, y - alt - traco);
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.fillRect(ex, ey, larg, alt);
    ctx.lineWidth = Math.max(1.5, traco / 2);
    ctx.strokeStyle = COR;
    ctx.strokeRect(ex, ey, larg, alt);
    ctx.fillStyle = COR;
    ctx.save(); ctx.beginPath(); ctx.rect(ex, ey, larg, alt); ctx.clip();
    ctx.fillText(k.texto, ex + pad, ey + pad * 0.6);
    ctx.restore();
  });
}

/** O print com as marcas num JPEG (data URL) que cabe no banco. */
export function exportarPrint(src: string, marcas: readonly MarcaDoPrint[]): Promise<string> {
  return new Promise(ok => {
    const img = new Image();
    img.onload = () => {
      const reduz = Math.min(1, MAIOR_LADO / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * reduz);
      c.height = Math.round(img.naturalHeight * reduz);
      const ctx = c.getContext('2d');
      if (!ctx) { ok(''); return; }
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      desenhar(ctx, img, marcas, reduz);
      // a qualidade cai até caber
      for (const q of [0.85, 0.72, 0.6, 0.48, 0.36]) {
        const url = c.toDataURL('image/jpeg', q);
        if (url.length <= MAIOR_IMAGEM) { ok(url); return; }
      }
      ok(c.toDataURL('image/jpeg', 0.25));
    };
    img.onerror = () => ok('');
    img.src = src;
  });
}

/** Os comentários do print em texto, para irem junto da dúvida ("1. ..."). */
export function comentariosDoPrint(marcas: readonly MarcaDoPrint[]): string {
  const ditos = marcas.map((k, i) => (k.texto ? i + 1 + '. ' + k.texto : '')).filter(Boolean);
  return ditos.length ? 'No print:\n' + ditos.join('\n') : '';
}

/** O print com as marcas desenhado num canvas da largura pedida (a miniatura). */
function Miniatura({ src, marcas, largura }: { src: string; marcas: readonly MarcaDoPrint[]; largura: number }) {
  const img = useImagem(src);
  const tela = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = tela.current;
    if (!c || !img) return;
    const escala = largura / img.naturalWidth;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(largura * dpr);
    c.height = Math.round(img.naturalHeight * escala * dpr);
    c.style.width = largura + 'px';
    c.style.height = Math.round(img.naturalHeight * escala) + 'px';
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    desenhar(ctx, img, marcas, escala);
  }, [img, marcas, largura]);
  return <canvas ref={tela} aria-hidden="true" />;
}

/** O anexo na janela de chamar: a miniatura, quantas marcas tem, o Comentar e o Tirar. */
export function AnexoDoPrint({ src, marcas, comentar, tirar }: { src: string; marcas: readonly MarcaDoPrint[]; comentar: () => void; tirar: () => void }) {
  const ditos = marcas.filter(k => k.texto).length;
  return (
    <div className="mesa-anexo">
      <button type="button" className="mesa-anexo-miniatura" onClick={comentar} title="Comentar o print">
        <Miniatura src={src} marcas={marcas} largura={112} />
      </button>
      <div className="mesa-anexo-info">
        <b>Print da tela</b>
        <span className="hint">{marcas.length ? marcas.length + (marcas.length > 1 ? ' marcas' : ' marca') + (ditos ? ' · ' + ditos + (ditos > 1 ? ' comentários' : ' comentário') : '') : 'Clique em Comentar para apontar o que está errado.'}</span>
        <div className="mesa-anexo-acoes">
          <button type="button" className="btn btn-sm btn-primary" onClick={comentar}><Icone nome="mensagem" />{marcas.length ? 'Ver e comentar' : 'Comentar'}</button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={tirar}><Icone nome="lixeira" />Tirar</button>
        </div>
      </div>
    </div>
  );
}

type Retangulo = { x: number; y: number; w: number; h: number };

/** Lê o print (reduzido) e devolve as partes que dá para apontar, na medida original. */
function lerPartes(img: HTMLImageElement): tarefas.mesa.Regiao[] {
  try {
    const fator = Math.min(1, tarefas.mesa.LADO_DA_LEITURA / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * fator)), h = Math.max(1, Math.round(img.naturalHeight * fator));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];
    ctx.drawImage(img, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h);
    return tarefas.mesa.acharRegioes({ width: w, height: h, data: px.data })
      .map(r => tarefas.mesa.naMedidaOriginal(r, w / img.naturalWidth, img.naturalWidth, img.naturalHeight));
  } catch { return []; }
}

/**
 * O print aberto para comentar: grande, com as partes lidas acendendo sob o mouse. Clique numa parte (ou arraste) para marcar;
 * o campo do comentário abre colado na marca. Pronto volta para a janela de chamar.
 */
export function ComentarPrint({ src, marcas, mudar, fechar }: { src: string; marcas: readonly MarcaDoPrint[]; mudar: (m: MarcaDoPrint[]) => void; fechar: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useJanela(ref, fechar);
  const img = useImagem(src);
  const caixa = useRef<HTMLDivElement>(null);
  const [tamanho, setTamanho] = useState({ w: 900, h: 560 });
  const [sob, setSob] = useState<Retangulo | null>(null);
  const [arrasto, setArrasto] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [editando, setEditando] = useState<number | null>(null);
  const [rascunho, setRascunho] = useState('');
  const partes = useMemo(() => (img ? lerPartes(img) : []), [img]);

  // o espaço que o print tem (a janela muda de tamanho)
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    // sem o espaço de dentro (16 px de cada lado), senão o print passa da área
    const ro = new ResizeObserver(() => setTamanho({ w: Math.max(100, el.clientWidth - 32) || 900, h: Math.max(100, el.clientHeight - 32) || 560 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const escala = img ? Math.min(1, tamanho.w / img.naturalWidth, tamanho.h / img.naturalHeight) : 1;

  const ponto = (e: EventoDoPonteiro<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - r.left) / escala, y: (e.clientY - r.top) / escala };
  };
  // grava o comentário da marca aberta (devolve a lista nova, para quem ainda vai mexer nela)
  const comRascunho = (): MarcaDoPrint[] => (editando == null ? [...marcas] : marcas.map((k, i) => (i === editando ? { ...k, texto: rascunho.trim().slice(0, 200) } : k)));
  const salvarRascunho = () => { if (editando == null) return; mudar(comRascunho()); setEditando(null); };
  const nova = (r: Retangulo) => {
    const lista = comRascunho();
    mudar([...lista, { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h), texto: '' }]);
    setEditando(lista.length);
    setRascunho('');
  };
  const tirarMarca = (i: number) => { mudar(marcas.filter((_, j) => j !== i)); setEditando(null); };

  const aoApertar = (e: EventoDoPonteiro<HTMLDivElement>) => {
    if (!img || (e.target as HTMLElement).closest('.mesa-comentar-marca, .mesa-comentar-balao')) return;
    const p = ponto(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    setArrasto({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
  };
  const aoMover = (e: EventoDoPonteiro<HTMLDivElement>) => {
    const p = ponto(e);
    if (arrasto) { setArrasto({ ...arrasto, x1: p.x, y1: p.y }); return; }
    if ((e.target as HTMLElement).closest('.mesa-comentar-balao')) { setSob(null); return; }
    setSob(tarefas.mesa.regiaoNoPonto(partes, p.x, p.y));
  };
  const aoSoltar = () => {
    if (!arrasto) return;
    const r = { x: Math.min(arrasto.x0, arrasto.x1), y: Math.min(arrasto.y0, arrasto.y1), w: Math.abs(arrasto.x1 - arrasto.x0), h: Math.abs(arrasto.y1 - arrasto.y0) };
    setArrasto(null);
    // arrastou: o pedaço marcado à mão; só clicou: a parte lida sob o mouse (ou um quadrinho em volta do ponto)
    if (r.w * escala > 8 && r.h * escala > 8) { nova(r); return; }
    const lado = 60 / escala;
    nova(sob || { x: Math.max(0, r.x - lado / 2), y: Math.max(0, r.y - lado / 3), w: lado, h: (lado * 2) / 3 });
  };

  const px = (v: number) => v * escala + 'px';
  const caixaDoArrasto = arrasto && { x: Math.min(arrasto.x0, arrasto.x1), y: Math.min(arrasto.y0, arrasto.y1), w: Math.abs(arrasto.x1 - arrasto.x0), h: Math.abs(arrasto.y1 - arrasto.y0) };
  const aberta = editando != null ? marcas[editando] : undefined;

  return createPortal(
    <div className="modal-overlay mesa-comentar-fundo">
      <div ref={ref} className="mesa-comentar" role="dialog" aria-modal="true" aria-label="Comentar o print">
        <header className="mesa-comentar-topo">
          <div>
            <h3>Comentar o print</h3>
            <p className="hint">{partes.length ? 'Clique na parte da tela (um valor, um campo, um texto) ou arraste para marcar um pedaço.' : 'Arraste para marcar um pedaço da tela.'}</p>
          </div>
          <button type="button" className="btn btn-sm btn-ghost" disabled={!marcas.length} onClick={() => { setEditando(null); mudar(marcas.slice(0, -1)); }}><Icone nome="repeat" />Desfazer</button>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => { salvarRascunho(); fechar(); }}><Icone nome="check" />Pronto</button>
          <BotaoFechar onClick={() => { salvarRascunho(); fechar(); }} />
        </header>
        <div ref={caixa} className="mesa-comentar-area">
          {img && (
            <div className="mesa-comentar-imagem" style={{ width: px(img.naturalWidth), height: px(img.naturalHeight) }}
              onPointerDown={aoApertar} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerLeave={() => setSob(null)} onPointerCancel={() => setArrasto(null)}>
              <img src={src} alt="O print colado" draggable={false} />
              {sob && !arrasto && <div className="mesa-comentar-sob" style={{ left: px(sob.x), top: px(sob.y), width: px(sob.w), height: px(sob.h) }} />}
              {caixaDoArrasto && <div className="mesa-comentar-sob arrastando" style={{ left: px(caixaDoArrasto.x), top: px(caixaDoArrasto.y), width: px(caixaDoArrasto.w), height: px(caixaDoArrasto.h) }} />}
              {marcas.map((k, i) => (
                <div key={i} className={'mesa-comentar-marca' + (editando === i ? ' ativa' : '')} style={{ left: px(k.x), top: px(k.y), width: px(k.w), height: px(k.h) }}
                  onClick={() => { const lista = comRascunho(); if (editando != null) mudar(lista); setEditando(i); setRascunho(lista[i]?.texto || ''); }} title={k.texto || 'Clique para comentar'}>
                  <span className="mesa-comentar-numero">{i + 1}</span>
                  {editando !== i && k.texto && <span className="mesa-comentar-dito">{k.texto}</span>}
                </div>
              ))}
              {aberta && editando != null && (
                <div className="mesa-comentar-balao" style={{
                  left: Math.max(0, Math.min(aberta.x * escala, img.naturalWidth * escala - 290)) + 'px',
                  ...((aberta.y + aberta.h) * escala + 140 < img.naturalHeight * escala ? { top: (aberta.y + aberta.h) * escala + 8 + 'px' } : { bottom: (img.naturalHeight - aberta.y) * escala + 8 + 'px' }),
                }}>
                  <textarea autoFocus rows={2} maxLength={200} value={rascunho} placeholder={'Comente o ' + (editando + 1) + ' (Enter salva)'}
                    onChange={e => setRascunho(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); salvarRascunho(); }
                      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!aberta.texto && !rascunho.trim()) tirarMarca(editando); else setEditando(null); }
                    }} />
                  <div className="mesa-comentar-balao-pe">
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => tirarMarca(editando)}><Icone nome="lixeira" />Tirar</button>
                    <span className="tarefas-barra-espaco" />
                    <button type="button" className="btn btn-sm btn-primary" onClick={salvarRascunho}>Comentar</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        {/* a faixa fica sempre (vazia, com a dica), para o print não pular de tamanho quando chega o primeiro comentário */}
        <ol className="mesa-comentar-lista">
          {marcas.some(k => k.texto)
            ? marcas.map((k, i) => k.texto && <li key={i}><span className="mesa-comentar-numero">{i + 1}</span>{k.texto}</li>)
            : <li className="hint">Os comentários aparecem aqui e vão junto na chamada.</li>}
        </ol>
      </div>
    </div>,
    document.body,
  );
}
