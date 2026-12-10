// O print marcado da chamada na mesa (Vitor, 10/12/2026: "Na solicitação ele pode colocar print ou alguma coisa, circulando algo,
// marcando comentário na imagem que ele colou"): a imagem colada com o círculo, a seta e o comentário por cima, em vermelho. As
// marcas ficam na medida da imagem (não da tela), e o "exportar" desenha tudo num JPEG para mandar.
import { Icone, type NomeIcone } from '@nads/ui';
import { useEffect, useImperativeHandle, useRef, useState, type PointerEvent as EventoDoPonteiro, type Ref } from 'react';
import { MAIOR_IMAGEM } from '../../dados/mesa';

type Ferramenta = 'circulo' | 'seta' | 'texto';
type Marca =
  | { tipo: 'circulo' | 'seta'; x1: number; y1: number; x2: number; y2: number }
  | { tipo: 'texto'; x: number; y: number; texto: string };

export interface ControleDoPrint {
  /** a imagem com as marcas, em JPEG (data URL), no tamanho que o banco aceita */
  exportar(): string;
}

const COR = '#e5252a';
const MAIOR_LADO = 1600;
const FERRAMENTAS: { id: Ferramenta; rotulo: string; icone: NomeIcone; dica: string }[] = [
  { id: 'circulo', rotulo: 'Círculo', icone: 'alvo', dica: 'Arraste para circular' },
  { id: 'seta', rotulo: 'Seta', icone: 'seta', dica: 'Arraste do começo até a ponta' },
  { id: 'texto', rotulo: 'Comentário', icone: 'mensagem', dica: 'Clique onde quer escrever' },
];

function desenhar(ctx: CanvasRenderingContext2D, img: HTMLImageElement, marcas: readonly Marca[], escala: number) {
  const w = img.naturalWidth * escala;
  const h = img.naturalHeight * escala;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  // a grossura acompanha o tamanho da imagem (um print grande pede traço mais grosso)
  const traco = Math.max(4, Math.round(img.naturalWidth / 260)) * escala;
  ctx.strokeStyle = COR;
  ctx.fillStyle = COR;
  ctx.lineWidth = traco;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const k of marcas) {
    if (k.tipo === 'circulo') {
      const cx = ((k.x1 + k.x2) / 2) * escala, cy = ((k.y1 + k.y2) / 2) * escala;
      const rx = Math.max(4, Math.abs(k.x2 - k.x1) / 2 * escala), ry = Math.max(4, Math.abs(k.y2 - k.y1) / 2 * escala);
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (k.tipo === 'seta') {
      const x1 = k.x1 * escala, y1 = k.y1 * escala, x2 = k.x2 * escala, y2 = k.y2 * escala;
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const ponta = traco * 4.5;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2 - Math.cos(ang) * ponta * 0.6, y2 - Math.sin(ang) * ponta * 0.6); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - ponta * Math.cos(ang - Math.PI / 7), y2 - ponta * Math.sin(ang - Math.PI / 7));
      ctx.lineTo(x2 - ponta * Math.cos(ang + Math.PI / 7), y2 - ponta * Math.sin(ang + Math.PI / 7));
      ctx.closePath(); ctx.fill();
    } else if (k.tipo === 'texto') {
      const tam = Math.max(18, Math.round(img.naturalWidth / 42)) * escala;
      ctx.font = '600 ' + tam + 'px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.textBaseline = 'top';
      const linhas = k.texto.split('\n');
      const larg = Math.max(...linhas.map(l => ctx.measureText(l).width));
      const pad = tam * 0.35;
      // a etiqueta branca com borda vermelha, para ler em cima de qualquer tela
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      ctx.fillRect(k.x * escala, k.y * escala, larg + pad * 2, linhas.length * tam * 1.25 + pad * 1.4);
      ctx.lineWidth = Math.max(2, traco / 2);
      ctx.strokeRect(k.x * escala, k.y * escala, larg + pad * 2, linhas.length * tam * 1.25 + pad * 1.4);
      ctx.fillStyle = COR;
      linhas.forEach((l, i) => ctx.fillText(l, k.x * escala + pad, k.y * escala + pad + i * tam * 1.25));
      ctx.lineWidth = traco;
    }
  }
}

export function MarcarPrint({ src, ref, tirar }: { src: string; ref?: Ref<ControleDoPrint>; tirar: () => void }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const [ferramenta, setFerramenta] = useState<Ferramenta>('circulo');
  const [arrastando, setArrastando] = useState<Marca | null>(null);
  const [escrevendo, setEscrevendo] = useState<{ x: number; y: number; texto: string } | null>(null);
  const [largura, setLargura] = useState(560);

  useEffect(() => {
    const i = new Image();
    i.onload = () => setImg(i);
    i.src = src;
  }, [src]);

  // a largura da caixa (a janela muda de tamanho)
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setLargura(el.clientWidth || 560));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const escala = img ? Math.min(1, largura / img.naturalWidth) : 1;

  useEffect(() => {
    const c = tela.current;
    if (!c || !img) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(img.naturalWidth * escala * dpr);
    c.height = Math.round(img.naturalHeight * escala * dpr);
    c.style.width = Math.round(img.naturalWidth * escala) + 'px';
    c.style.height = Math.round(img.naturalHeight * escala) + 'px';
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    desenhar(ctx, img, arrastando ? [...marcas, arrastando] : marcas, escala);
  }, [img, marcas, arrastando, escala]);

  useImperativeHandle(ref, () => ({
    exportar() {
      if (!img) return '';
      const reduz = Math.min(1, MAIOR_LADO / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * reduz);
      c.height = Math.round(img.naturalHeight * reduz);
      const ctx = c.getContext('2d');
      if (!ctx) return '';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      desenhar(ctx, img, marcas, reduz);
      // a qualidade cai até caber no banco
      for (const q of [0.85, 0.72, 0.6, 0.48, 0.36]) {
        const url = c.toDataURL('image/jpeg', q);
        if (url.length <= MAIOR_IMAGEM) return url;
      }
      return c.toDataURL('image/jpeg', 0.25);
    },
  }), [img, marcas]);

  const ponto = (e: EventoDoPonteiro<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - r.left) / escala, y: (e.clientY - r.top) / escala };
  };
  const comecar = (e: EventoDoPonteiro<HTMLCanvasElement>) => {
    if (!img) return;
    const p = ponto(e);
    if (ferramenta === 'texto') { confirmarTexto(); setEscrevendo({ x: p.x, y: p.y, texto: '' }); return; }
    e.currentTarget.setPointerCapture(e.pointerId);
    setArrastando({ tipo: ferramenta, x1: p.x, y1: p.y, x2: p.x, y2: p.y });
  };
  const mover = (e: EventoDoPonteiro<HTMLCanvasElement>) => {
    if (!arrastando || arrastando.tipo === 'texto') return;
    const p = ponto(e);
    setArrastando({ ...arrastando, x2: p.x, y2: p.y });
  };
  const soltar = () => {
    if (!arrastando || arrastando.tipo === 'texto') return;
    // um clique sem arrastar não vira marca
    if (Math.hypot(arrastando.x2 - arrastando.x1, arrastando.y2 - arrastando.y1) * escala > 6) setMarcas(x => [...x, arrastando]);
    setArrastando(null);
  };
  function confirmarTexto() {
    setEscrevendo(atual => {
      if (atual && atual.texto.trim()) setMarcas(x => [...x, { tipo: 'texto', x: atual.x, y: atual.y, texto: atual.texto.trim().slice(0, 200) }]);
      return null;
    });
  }

  return (
    <div className="mesa-print">
      <div className="mesa-print-ferramentas" role="toolbar" aria-label="Marcar o print">
        {FERRAMENTAS.map(f => (
          <button key={f.id} type="button" className={'btn btn-sm ' + (ferramenta === f.id ? 'btn-primary' : 'btn-outline')} aria-pressed={ferramenta === f.id} title={f.dica}
            onClick={() => { confirmarTexto(); setFerramenta(f.id); }}>
            <Icone nome={f.icone} />{f.rotulo}
          </button>
        ))}
        <span className="tarefas-barra-espaco" />
        <button type="button" className="btn btn-sm btn-ghost" disabled={!marcas.length} onClick={() => setMarcas(x => x.slice(0, -1))} title="Desfazer a última marca"><Icone nome="repeat" />Desfazer</button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={tirar} title="Tirar o print"><Icone nome="lixeira" />Tirar</button>
      </div>
      <div ref={caixa} className={'mesa-print-tela ferramenta-' + ferramenta}>
        {/* o mousedown não tira o foco (senão o campo do comentário, recém-aberto, perde o foco e some) */}
        <canvas ref={tela} aria-label="O print colado; arraste para marcar" onMouseDown={e => e.preventDefault()} onPointerDown={comecar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={() => setArrastando(null)} />
        {escrevendo && (
          <input className="mesa-print-texto" autoFocus value={escrevendo.texto} maxLength={200} placeholder="Comentário e Enter"
            style={{ left: escrevendo.x * escala, top: escrevendo.y * escala }}
            onChange={e => setEscrevendo({ ...escrevendo, texto: e.target.value })}
            onKeyDown={e => {
              if (e.key === 'Enter') { e.preventDefault(); confirmarTexto(); }
              if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setEscrevendo(null); }
            }}
            onBlur={confirmarTexto} />
        )}
      </div>
      <p className="hint mesa-print-dica">{FERRAMENTAS.find(f => f.id === ferramenta)?.dica}. As marcas vão junto na chamada.</p>
    </div>
  );
}
