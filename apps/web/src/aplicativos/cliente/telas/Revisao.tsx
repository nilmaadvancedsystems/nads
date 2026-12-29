// A revisão da UI (29/12/2026): "UI publicada" mostra a tela como está e um clique tira a parte; "Ocultos" mostra o que saiu, com o
// botão de trazer de volta. Só nos exemplos (rotas.tsx); não vai para o site. Só desenha: useRevisao.ts.
import '../cliente.css';
import './revisao.css';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { achar, ALTURA, chave, LARGURA, lugar, nomeDaTela, preparar, TELAS, useRevisao, type Item } from './useRevisao';

/** a parte recortada da própria tela, viva */
function Recorte({ item }: { item: Item }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [caixa, setCaixa] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useEffect(() => {
    let n = 0;
    const t = setInterval(() => {
      const d = ref.current?.contentDocument;
      if (++n > 80) clearInterval(t);
      if (!d?.querySelector('.cli-main')) return;
      preparar(d, item.parte);
      const r = achar(d, item)?.getBoundingClientRect();
      if (r?.width) setCaixa({ x: r.x, y: r.y + (d.defaultView?.scrollY ?? 0), w: r.width, h: r.height });
    }, 250);
    return () => clearInterval(t);
  }, [item]);
  const escala = caixa ? Math.min(1, 380 / caixa.w, 220 / caixa.h) : 1;
  return (
    <div className="rev-recorte">
      <div style={caixa ? { width: caixa.w * escala, height: caixa.h * escala } : undefined}>
        <iframe ref={ref} tabIndex={-1} aria-hidden="true" title={item.nome} src={'/cliente/exemplo/' + item.tela + (item.id ? '?mostrar=' + item.id : '')}
          style={{ width: LARGURA, height: 2400, opacity: caixa ? 1 : 0, transform: `scale(${escala}) translate(${-(caixa?.x ?? 0)}px,${-(caixa?.y ?? 0)}px)` }} />
      </div>
    </div>
  );
}

/** o ponto do mouse na prévia, de 0 a 1 */
const onde = (e: MouseEvent<HTMLElement>): [number, number] => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };

export function Revisao() {
  const vm = useRevisao();
  const palco = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(1);
  useEffect(() => {
    const el = palco.current;
    if (!el) return;
    const o = new ResizeObserver(() => setEscala(el.clientWidth / LARGURA));
    o.observe(el);
    return () => o.disconnect();
  }, [vm.lado]);
  const a = vm.alvo;
  return (
    <main className="rev">
      <header className="rev-topo">
        <h1>Revisão da UI</h1>
        <div className="rev-lados" role="tablist" aria-label="O que ver">
          <button type="button" role="tab" aria-selected={vm.lado === 'publicada'} onClick={() => vm.irPara('publicada')}>UI publicada</button>
          <button type="button" role="tab" aria-selected={vm.lado === 'ocultos'} onClick={() => vm.irPara('ocultos')}>Ocultos <span>{vm.ocultos.length}</span></button>
        </div>
        {vm.mudou > 0 && <button type="button" className="rev-copiar" onClick={vm.copiar}>{vm.copiado ? 'Copiado' : 'Copiar a lista'}</button>}
      </header>

      {vm.lado === 'publicada' ? <>
        <nav className="rev-telas" aria-label="Telas">
          {TELAS.map(t => <button key={t.id} type="button" aria-pressed={vm.tela === t.id} onClick={() => vm.abrirTela(t.id)}>{t.nome}</button>)}
          <label><input type="checkbox" checked={vm.mexer} onChange={vm.mudarMexer} />Usar a tela</label>
        </nav>
        <div className="rev-palco" ref={palco} style={{ height: ALTURA * escala }}>
          <iframe key={vm.tela} ref={vm.quadro} title={nomeDaTela(vm.tela)} src={vm.endereco} style={{ width: LARGURA, height: ALTURA, transform: `scale(${escala})` }} />
          {!vm.mexer && (
            <button type="button" className="rev-mira" aria-label={a ? 'Ocultar ' + a.item.nome : 'Passe o mouse numa parte da tela'} onClick={e => vm.ocultar(...onde(e))} onMouseLeave={vm.soltar} onWheel={e => vm.rolar(e.deltaY)}
              onMouseMove={e => vm.apontar(...onde(e))}>
              {a && <span className="rev-alvo" style={{ left: a.caixa.x * 100 + '%', top: a.caixa.y * 100 + '%', width: a.caixa.w * 100 + '%', height: a.caixa.h * 100 + '%' }}><b>Ocultar</b></span>}
            </button>
          )}
        </div>
      </> : (
        <ul className="rev-ocultos">
          {vm.ocultos.map(i => (
            <li key={(i.id ?? '') + chave(i)}>
              <Recorte item={i} />
              <div className="rev-pe">
                <span><b>{i.nome}</b><small>{lugar(i)} · {i.situacao}</small></span>
                <button type="button" onClick={() => vm.trocar(i)}>{i.situacao === 'Vai voltar' ? 'Deixar oculto' : 'Trazer de volta'}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
