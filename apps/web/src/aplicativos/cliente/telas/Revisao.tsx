// A revisão da UI (29/12/2026): "UI publicada" mostra a tela como está e um clique tira a parte; "Ocultos" mostra o que saiu, com o
// botão de trazer de volta. Só nos exemplos (rotas.tsx); não vai para o site. Só desenha: useRevisao.ts.
import '../cliente.css';
import './revisao.css';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { achar, ALTURA, chave, LARGURA, nomeDaTela, preparar, TELAS, useRevisao, type Item } from './useRevisao';

/** a parte recortada da própria tela, viva e quase do tamanho dela */
function Recorte({ item }: { item: Item }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [caixa, setCaixa] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const { id, tela, parte, nome, menu } = item;
  useEffect(() => {
    let n = 0;
    const t = setInterval(() => {
      const d = ref.current?.contentDocument;
      if (++n > 80) clearInterval(t);
      if (!d?.querySelector('.cli-main')) return;
      preparar(d, parte);
      d.getAnimations().forEach(x => { try { x.finish(); } catch { /* a que não tem fim */ } });
      const r = achar(d, { tela, parte, nome, menu })?.getBoundingClientRect();
      if (r?.width) setCaixa(c => (c && c.x === r.x && c.w === r.width && c.h === r.height ? c : { x: r.x, y: r.y + (d.defaultView?.scrollY ?? 0), w: r.width, h: r.height }));
    }, 250);
    return () => clearInterval(t);
  }, [tela, parte, nome, menu]);
  const escala = caixa ? Math.min(1, (caixa.w > caixa.h * 6 ? 900 : 360) / caixa.w, 260 / caixa.h) : 1;
  return (
    <span className={'rev-recorte' + (caixa ? ' pronto' : '')} style={caixa ? { width: caixa.w * escala, height: caixa.h * escala } : undefined}>
      <iframe ref={ref} tabIndex={-1} aria-hidden="true" title={nome} src={'/cliente/exemplo/' + tela + (id ? '?mostrar=' + id : '')}
        style={{ width: LARGURA, height: 2400, transform: `scale(${escala}) translate(${-(caixa?.x ?? 0)}px,${-(caixa?.y ?? 0)}px)` }} />
    </span>
  );
}

/** o ponto do mouse na prévia, de 0 a 1 */
const onde = (e: MouseEvent<HTMLElement>): [number, number] => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };

const caixa = (c: { x: number; y: number; w: number; h: number }) => ({ left: c.x * 100 + '%', top: c.y * 100 + '%', width: c.w * 100 + '%', height: c.h * 100 + '%' });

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
          <button type="button" role="tab" aria-selected={vm.lado === 'ocultos'} onClick={() => vm.irPara('ocultos')}>Ocultos <span>{vm.quantos}</span></button>
        </div>
        {vm.mudou > 0 && <button type="button" className="rev-copiar" onClick={vm.copiar}>{vm.copiado ? 'Copiado' : 'Copiar a lista'}</button>}
      </header>

      {vm.lado === 'publicada' ? <>
        <nav className="rev-telas" aria-label="Telas">
          {TELAS.map(t => <button key={t.id} type="button" aria-pressed={vm.tela === t.id} onClick={() => vm.abrirTela(t.id)}>{t.nome}</button>)}
          {vm.foco ? <span className="rev-foco"><b>{vm.foco.nome}</b>
            <button type="button" onClick={() => { vm.trocar(vm.foco!); vm.irPara('ocultos'); }}>{vm.volta(vm.foco) ? 'Deixar oculto' : 'Trazer de volta'}</button>
            <button type="button" onClick={() => vm.irPara('ocultos')}>Voltar aos ocultos</button></span> : <label><input type="checkbox" checked={vm.mexer} onChange={vm.mudarMexer} />Usar a tela</label>}
        </nav>
        <div className="rev-palco" ref={palco} style={{ height: ALTURA * escala }}>
          <iframe key={vm.tela} ref={vm.quadro} title={nomeDaTela(vm.tela)} src={vm.endereco} style={{ width: LARGURA, height: ALTURA, transform: `scale(${escala})` }} />
          {vm.foco && a && <div className="rev-mira"><span className="rev-alvo" style={caixa(a.caixa)} /></div>}
          {!vm.mexer && !vm.foco && (
            <button type="button" className="rev-mira" aria-label={a ? 'Ocultar ' + a.item.nome : 'Passe o mouse numa parte da tela'} onClick={e => vm.ocultar(...onde(e))} onMouseLeave={vm.soltar} onWheel={e => vm.rolar(e.deltaY)}
              onMouseMove={e => vm.apontar(...onde(e))}>
              {a && <span className={'rev-alvo' + (a.caixa.h * ALTURA * escala > 90 ? '' : a.caixa.y + a.caixa.h > 0.9 ? ' pequeno acima' : ' pequeno')} style={caixa(a.caixa)}><b>Ocultar</b></span>}
            </button>
          )}
        </div>
      </> : (
        vm.quantos ? vm.grupos.map(g => (
          <section key={g.nome} className="rev-grupo">
            <h2>{g.nome}</h2>
            <ul>
              {g.itens.map(i => (
                <li key={(i.id ?? '') + chave(i)} className={vm.volta(i) ? 'volta' : ''}>
                  <button type="button" className="rev-peca" onClick={() => vm.verNoLugar(i)} aria-label={'Ver ' + i.nome + ' no lugar'} title="Ver no lugar"><Recorte item={i} /></button>
                  <button type="button" className="rev-voltar" onClick={() => vm.trocar(i)} aria-label={(vm.volta(i) ? 'Deixar oculto: ' : 'Trazer de volta: ') + i.nome}>{vm.volta(i) ? 'Vai voltar. Desfazer' : 'Trazer de volta'}</button>
                </li>
              ))}
            </ul>
          </section>
        )) : <p className="rev-nada">Nada oculto. Na UI publicada, clique numa parte da tela para ocultar.</p>
      )}
    </main>
  );
}
