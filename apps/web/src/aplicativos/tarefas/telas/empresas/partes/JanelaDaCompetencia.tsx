// Ao entrar em Minhas empresas (Vitor, 05/10/2026: "pergunte em uma popup qual competência ela quer seguir"). Volta do
// executor ou da página da empresa (a competência no endereço): não pergunta de novo.
// No jeito de um calendário (14/10/2026: "altere a seleção de competência para algo nesse estilo, só que com meses"): o ano
// no alto com ‹ ›, os 12 meses numa grade de 3 × 4 (o escolhido cheio na cor do app; o mês de hoje com um pontinho; os que
// ainda não começaram apagados) e o Abrir embaixo. Dois cliques (ou Enter) num mês também abrem; as setas andam pela grade.
// Só de 2026 para frente e só os meses que já começaram.
import { animacoesPedidas, classeDaJanela, Icone, useJanela } from '@nads/ui';
import type { JSAnimation } from 'animejs';
import { animate, cleanInlineStyles, spring, stagger, utils } from 'animejs';
import { useLayoutEffect, useRef, useState } from 'react';

// As animações desta janela são pedido do Vitor (05/10/2026: "use o animejs para animar a entrada dessa seleção e a parte
// de selecionar também"; 14/10/2026: "use o animejs para animar a entrada e seleção desse calendario"): valem mesmo no
// nível Normal de animações; quem pediu menos movimento no computador não vê nada, só o estado final. Todas partem do
// estado visível (o CSS já deixa tudo no lugar) e nenhuma segura o clique.
// as Animações › Nenhuma (Minha página, 14/10/2026) também tiram
const menosMovimento = () => !animacoesPedidas();
// 14/10/2026 ("melhora a animação"): molas no lugar das curvas fixas (chegam com um leve balanço e param macio), a cascata
// dos meses sai do mês escolhido como uma onda pela grade, a pílula estica para o lado em que anda, o mês clicado dá um
// toque, o ano troca deslizando e o Abrir fecha a janela antes de seguir.
// uma mola nova por animação (no animejs a mola guarda a animação dela: repartida, a segunda trava a primeira)
const MOLA = () => spring({ bounce: 0.28, duration: 340 });
const MOLA_FIRME = () => spring({ bounce: 0.18, duration: 280 });
const limpar = { onComplete: (a: JSAnimation) => { cleanInlineStyles(a); } };
/**
 * A garantia: aberta com a aba em segundo plano (ou o navegador sem desenhar quadros), a animação pode não andar e a
 * janela ficaria apagada. Passado o tempo dela com folga, o que não terminou vai direto ao fim e o estilo dela sai.
 */
const garantir = (a: JSAnimation, ainda: () => boolean = () => true) => {
  window.setTimeout(() => { if (!a.completed && ainda()) { a.complete(); cleanInlineStyles(a); } }, 1200);
  return a;
};
const meses = (g: HTMLElement | null) => [...(g?.querySelectorAll<HTMLButtonElement>('.comp-mes') ?? [])];

const CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const NOMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
/** antes disso, nada (o sistema começou em 2026) */
const PRIMEIRO_ANO = 2026;

const mesDeHoje = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };

export function JanelaDaCompetencia({ competencias, competencia, onSeguir }: {
  competencias: { valor: string; rotulo: string }[];
  competencia: string;
  onSeguir: (c: string) => void;
}) {
  const pode = [...new Set(competencias.map(m => m.valor).filter(v => Number(v.slice(0, 4)) >= PRIMEIRO_ANO))].sort();
  const [c, setC] = useState(pode.includes(competencia) ? competencia : pode[pode.length - 1] || competencia);
  const [ano, setAno] = useState(c.slice(0, 4));
  const anos = [...new Set(pode.map(v => v.slice(0, 4)))];
  const hoje = mesDeHoje();

  const caixa = useRef<HTMLDivElement>(null);
  // o foco fica preso na janela, mas o Esc não fecha: a competência precisa ser escolhida (revisão da UI, 16/10/2026)
  useJanela(caixa, null);
  const grade = useRef<HTMLDivElement>(null);
  const pilula = useRef<HTMLSpanElement>(null);
  const rodape = useRef<HTMLSpanElement>(null);
  const numAno = useRef<HTMLElement>(null);
  // onde a pílula está (para deslizar só dentro do mesmo ano), a animação dela e para que lado o ano andou
  const ondePilula = useRef<string | null>(null);
  const andando = useRef<JSAnimation | null>(null);
  const sentido = useRef(0);
  const primeiraVez = useRef(true);

  // a entrada: a janela cresce de leve numa mola; os meses chegam numa onda que sai do mês escolhido (22 ms por passo)
  useLayoutEffect(() => {
    const el = caixa.current;
    if (!el || menosMovimento()) return;
    garantir(animate(el, { opacity: { to: [0, 1], duration: 160, ease: 'outQuad' }, scale: [0.94, 1], translateY: [12, 0], ease: MOLA(), ...limpar }));
    const bs = meses(grade.current);
    const daqui = Math.max(0, bs.findIndex(b => b.dataset.mes === c));
    if (bs.length) garantir(animate(bs, { opacity: { from: 0 } /* até a de repouso (a do CSS: o mês que ainda não começou fica apagado) */, scale: [0.82, 1], translateY: [6, 0], delay: stagger(22, { grid: [3, 4], from: daqui, start: 50 }), ease: MOLA(), ...limpar }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // a pílula azul: vai do mês de antes ao de agora (200 ms). Mudou de ano ou acabou de abrir: aparece no lugar, acendendo.
  // Até a pílula ser posta, o próprio mês escolhido já está cheio (o CSS); depois ela assume (.com-pilula na grade).
  useLayoutEffect(() => {
    const g = grade.current;
    const p = pilula.current;
    if (!g || !p) return;
    const b = g.querySelector<HTMLElement>('[data-mes="' + c + '"]');
    const antes = ondePilula.current;
    andando.current?.pause();
    if (!b) { p.style.display = 'none'; g.classList.remove('com-pilula'); ondePilula.current = null; return; }
    const x = b.offsetLeft;
    const y = b.offsetTop;
    p.style.display = 'block';
    p.style.width = b.offsetWidth + 'px';
    p.style.height = b.offsetHeight + 'px';
    g.classList.add('com-pilula');
    ondePilula.current = ano;
    if (menosMovimento()) { utils.set(p, { translateX: x, translateY: y, opacity: 1 }); return; }
    if (antes === ano) {
      // de onde ela está agora (pode ter sido apertado de novo no meio do caminho); estica para o lado em que anda e volta
      const m = new DOMMatrixReadOnly(getComputedStyle(p).transform);
      const dx = Math.abs(x - m.m41), dy = Math.abs(y - m.m42);
      if (!dx && !dy) return;
      const deitada = dx >= dy;
      andando.current = animate(p, {
        translateX: [m.m41, x], translateY: [m.m42, y], ease: MOLA(),
        scaleX: deitada ? [{ to: 1.14, duration: 110, ease: 'outQuad' }, { to: 1, duration: 260, ease: 'outBack(2)' }] : 1,
        scaleY: deitada ? 1 : [{ to: 1.1, duration: 110, ease: 'outQuad' }, { to: 1, duration: 260, ease: 'outBack(2)' }],
      });
      const esta = andando.current;
      garantir(esta, () => andando.current === esta);
    } else {
      utils.set(p, { translateX: x, translateY: y, scaleX: 1, scaleY: 1 });
      const esta = animate(p, { opacity: { to: [0, 1], duration: 160, ease: 'outQuad' }, scale: [0.6, 1], delay: antes === null && primeiraVez.current ? 90 + 22 * 2 : 40, ease: MOLA() });
      andando.current = garantir(esta, () => andando.current === esta);
    }
  }, [c, ano]);

  // outro ano: o número do ano desliza para o lado da seta e os meses chegam em onda, coluna por coluna, do mesmo lado
  useLayoutEffect(() => {
    const d = sentido.current;
    sentido.current = 0;
    if (!d || menosMovimento()) return;
    if (numAno.current) animate(numAno.current, { opacity: { to: [0, 1], duration: 140, ease: 'outQuad' }, translateX: [d * 14, 0], ease: MOLA_FIRME(), ...limpar });
    const bs = meses(grade.current);
    if (bs.length) garantir(animate(bs, { opacity: { from: 0 } /* até a de repouso (a do CSS: o mês que ainda não começou fica apagado) */, translateX: [d * 18, 0], delay: stagger(30, { grid: [3, 4], from: d > 0 ? 'first' : 'last', axis: 'x' }), ease: MOLA_FIRME(), ...limpar }));
  }, [ano]);

  // o texto do rodapé troca sem pulo: o novo chega de 3 px abaixo, acendendo (o Abrir fica parado à direita)
  useLayoutEffect(() => {
    if (primeiraVez.current) { primeiraVez.current = false; return; }
    const el = rodape.current;
    if (!el || menosMovimento()) return;
    animate(el, { opacity: { to: [0, 1], duration: 140, ease: 'outQuad' }, translateY: [6, 0], ease: MOLA_FIRME(), ...limpar });
  }, [c]);

  const escolher = (v: string) => {
    setC(v);
    // o toque no mês: o texto afunda um pouco e volta na mola
    const b = grade.current?.querySelector<HTMLElement>('[data-mes="' + v + '"]');
    if (b && !menosMovimento()) animate(b, { scale: [0.9, 1], ease: MOLA(), ...limpar });
  };
  // o Abrir: a janela encolhe e some (150 ms) e só então segue; o fundo some junto
  const saindo = useRef(false);
  const seguir = (v: string) => {
    if (saindo.current) return;
    saindo.current = true;
    const el = caixa.current;
    if (!el || menosMovimento()) { onSeguir(v); return; }
    const fundo = el.parentElement;
    if (fundo) animate(fundo, { opacity: 0, duration: 160, ease: 'inQuad' });
    let foi = false;
    const ir = () => { if (!foi) { foi = true; onSeguir(v); } };
    animate(el, { opacity: 0, scale: 0.96, translateY: 6, duration: 150, ease: 'inQuad', onComplete: ir });
    window.setTimeout(ir, 600); // a garantia: sem quadros, segue assim mesmo
  };
  // outro ano: os meses mudam no lugar (sem trocar o escolhido até clicar num mês)
  const iAno = anos.indexOf(ano);
  const irAoAno = (d: number) => {
    const a = anos[iAno + d];
    if (!a) return;
    sentido.current = d;
    setAno(a);
  };
  // as setas andam pela grade (3 colunas), só pelos meses que dá
  const teclas = (e: React.KeyboardEvent) => {
    const passos: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 };
    // nas setas de ano, o Enter é o clique do próprio botão
    if (e.key === 'Enter' && (e.target as HTMLElement).closest('.comp-ano')) return;
    if (e.key === 'Enter') { e.preventDefault(); seguir(c); return; }
    const p = passos[e.key];
    if (!p) return;
    e.preventDefault();
    const [a, m] = [Number(c.slice(0, 4)), Number(c.slice(5, 7)) - 1 + p];
    const alvo = new Date(a, m, 1);
    const v = alvo.getFullYear() + '-' + String(alvo.getMonth() + 1).padStart(2, '0');
    if (!pode.includes(v)) return;
    sentido.current = Math.sign(Number(v.slice(0, 4)) - Number(ano));
    setAno(v.slice(0, 4));
    // o foco vai junto (o mês de outro ano só existe depois de desenhar)
    requestAnimationFrame(() => {
      caixa.current?.querySelector<HTMLElement>('[data-mes="' + v + '"]')?.focus();
      escolher(v);
    });
  };

  return (
    // sem fechar (Vitor, 05/10/2026: "não pode ter a opção de fechar caso não tenha selecionado a competência"): nem ×, nem
    // clicar fora; só sai escolhendo um mês. data-entrada-propria: a janela se anima aqui (o animador só acende o fundo)
    <div className="modal-overlay" data-entrada-propria="">
      <div ref={caixa} className={classeDaJanela({}) + ' competencia-janela'} role="dialog" aria-modal="true" aria-label="Competência" onKeyDown={teclas}>
        <div className="comp-topo">
          <span className="comp-titulo">Competência</span>
          <div className="comp-ano">
            <button type="button" className="icon-btn icon-btn-sm" disabled={iAno <= 0} onClick={() => irAoAno(-1)} aria-label="Ano anterior" title="Ano anterior"><Icone nome="chevronLeft" /></button>
            <b ref={numAno} className="num">{ano}</b>
            <button type="button" className="icon-btn icon-btn-sm" disabled={iAno >= anos.length - 1} onClick={() => irAoAno(1)} aria-label="Próximo ano" title="Próximo ano"><Icone nome="chevronRight" /></button>
          </div>
        </div>
        <div ref={grade} className="comp-meses" role="listbox" aria-label={'Meses de ' + ano}>
          <span ref={pilula} className="comp-pilula" aria-hidden="true" />
          {CURTOS.map((curto, k) => {
            const v = ano + '-' + String(k + 1).padStart(2, '0');
            const da = pode.includes(v);
            return (
              <button key={v} type="button" data-mes={v} role="option" aria-selected={v === c} disabled={!da}
                autoFocus={v === c} title={da ? NOMES[k] + ' de ' + ano : NOMES[k] + ' ainda não começou'}
                className={'comp-mes' + (v === c ? ' on' : '') + (v === hoje ? ' hoje' : '')}
                onClick={() => escolher(v)} onDoubleClick={() => seguir(v)}>
                {curto}
              </button>
            );
          })}
        </div>
        <div className="comp-pe">
          <span ref={rodape} className="hint">{NOMES[Number(c.slice(5, 7)) - 1]} de {c.slice(0, 4)}</span>
          <button type="button" className="btn btn-primary" onClick={() => seguir(c)}>Abrir</button>
        </div>
      </div>
    </div>
  );
}
