// O movimento da senha na entrada (29/12/2026; o dono, com o vídeo da senha que vira código: "Quero na entrada"). Nada some
// nem aparece do nada: o campo afina até virar um fio que liga as bolinhas, e o fio incha nas caixinhas, uma depois da outra.
// Na senha errada elas murcham de volta para o fio e o fio volta a ser o campo; na certa, as bolinhas correm para o meio e
// viram o sinal de certo. Já voltaram atrás: caixas dentro do campo, e fases em CSS que cortavam a anterior ("na volta fica
// feio, a animacao fica toda dura"; "ainda sim ta meio duro"). Cada peça parte sempre de onde está.
import { semMovimento, type FaseDaSenha } from './movimento';

/** a mola de verdade, em pontos: `solta` 0 para seca, perto de 1 passa mais do ponto antes de assentar */
function mola(solta: number): string {
  const z = 1 - solta;
  const w = 9 / z;   // assenta no fim do tempo
  const wd = w * Math.sqrt(1 - z * z);
  const pontos = Array.from({ length: 41 }, (_, k) => {
    const t = k / 40;
    return k === 40 ? 1 : 1 - Math.exp(-z * w * t * .72) * (Math.cos(wd * t * .72) + (z * w / wd) * Math.sin(wd * t * .72));
  });
  return 'linear(' + pontos.map(p => p.toFixed(4)).join(',') + ')';
}
const MOLA = mola(.38);
const MOLA_CALMA = mola(.22);
const SUAVE = 'cubic-bezier(.5, 0, .2, 1)';
const COR = { tinta: '#1D1C1F', fio: '#C98A90', rosa: '#FBF0F1', linha: '#D9A3A8', vermelho: '#B0262D', rubor: '#F9E4E6', verde: '#1A7F37', folha: '#DAFBE1', campoVerde: '#EFFAF1' };

type Estado = Record<string, string>;
const borda = (cor: string): Estado => ({ borderTopColor: cor, borderRightColor: cor, borderBottomColor: cor, borderLeftColor: cor });
/** a peça encolhida ou aberta: quanto falta de cada lado até a beira */
const folga = (y: number, x: number): Estado => ({ top: y + 'px', bottom: y + 'px', left: x + 'px', right: x + 'px' });

/** leva a peça de onde ela está agora até `ate` */
function levar(peca: Element, ate: Estado, tempo: number, atraso = 0, ritmo = SUAVE): void {
  const agora = getComputedStyle(peca) as unknown as Estado;
  const de = Object.fromEntries(Object.keys(ate).map(k => [k, agora[k]]));
  for (const a of peca.getAnimations()) if (a.effect instanceof KeyframeEffect && a.effect.getKeyframes().some(q => Object.keys(ate).some(k => k in q))) a.cancel();
  peca.animate([de, ate], { duration: tempo, delay: atraso, easing: ritmo, fill: 'both' });
}

/** o lugar das bolinhas que o navegador escreve: a primeira a 22,5 px da borda, uma a cada 7,4, com 5 de largura */
const naSenha = (i: number, meio: number) => 'translateX(' + (22.5 + i * 7.4 - meio) + 'px) scale(.56)';

export function mexerASenha(raiz: HTMLElement, fase: FaseDaSenha): void {
  if (semMovimento()) return;
  const campo = raiz.querySelector('input');
  const palco = raiz.querySelector<HTMLElement>('.porta-pontos');
  const fio = palco?.querySelector('s');
  if (!campo) return;
  if (fase === 'parada' || !palco || !fio) { campo.getAnimations().forEach(a => { a.cancel(); }); return; }
  const caixas = [...palco.querySelectorAll('b')];
  const pontos = [...palco.querySelectorAll('u')];
  const n = pontos.length;
  const L = palco.offsetWidth;
  const meia = palco.offsetHeight / 2;
  const passo = (L + 8) / n;
  const meioDe = (i: number) => passo * (i + .5) - 4;
  const murcha: Estado = { ...folga(meia - 2, (passo - 8) / 2 - 6), borderTopLeftRadius: '4px', borderTopRightRadius: '4px', borderBottomLeftRadius: '4px', borderBottomRightRadius: '4px' };
  const aberta: Estado = { ...folga(0, 0), borderTopLeftRadius: '16px', borderTopRightRadius: '16px', borderBottomLeftRadius: '16px', borderBottomRightRadius: '16px' };
  const esticado = folga(meia - 1.5, passo / 2 - 4);

  if (fase === 'conferindo') {
    // o campo afina no fio
    fio.animate([folga(0, 0), esticado], { duration: 380, easing: 'cubic-bezier(.6, 0, .25, 1)', fill: 'both' });
    // a cor só muda quando ele já está fino: largo, virava uma tarja escura
    fio.animate([{ backgroundColor: COR.rosa, ...borda('#EBD7D9') }, { backgroundColor: COR.fio, ...borda(COR.fio) }], { duration: 160, delay: 190, fill: 'both' });
    levar(fio, { opacity: '0' }, 320, 640 + n * 20);
    pontos.forEach((p, i) => {
      p.animate([{ transform: naSenha(i, meioDe(i)) }, { transform: 'none' }], { duration: 780, delay: i * 12, easing: MOLA_CALMA, fill: 'both' });
      // a onda soma por cima do lugar: quando a fase muda, o próximo movimento sai de onde ela estiver
      p.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-5px)', offset: .25 }, { transform: 'translateY(0)', offset: .55 }, { transform: 'translateY(0)' }], { duration: 1300, delay: 820 + i * 80, easing: 'ease-in-out', iterations: Infinity, composite: 'add' });
    });
    // e o fio incha nas caixinhas, da esquerda para a direita
    caixas.forEach((c, i) => {
      const quando = 240 + i * 42;
      c.animate([{ ...murcha, backgroundColor: COR.fio, ...borda(COR.fio) }, { ...aberta, backgroundColor: COR.rosa, ...borda(COR.linha) }], { duration: 820, delay: quando, easing: MOLA, fill: 'both' });
      c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 90, delay: quando - 30, fill: 'both' });
    });
    return;
  }

  if (fase === 'entrou') {
    const centro = L / 2;
    caixas.forEach((c, i) => {
      levar(c, { ...murcha, backgroundColor: COR.verde, ...borda(COR.verde) }, 380, 60 + i * 18, 'cubic-bezier(.6, 0, .2, 1)');
      levar(c, { opacity: '0' }, 90, 370 + i * 18);
    });
    pontos.forEach((p, i) => {
      // as de fora saem primeiro, e todas chegam juntas no meio
      const longe = Math.abs(meioDe(i) - centro) / centro;
      levar(p, { backgroundColor: COR.verde }, 200, i * 18);
      levar(p, { transform: 'translateX(' + (centro - meioDe(i)) + 'px) scale(1.15)' }, 340 + longe * 110, 420 - longe * 110, 'cubic-bezier(.7, 0, .5, 1)');
      levar(p, { opacity: '0' }, 60, 780);
    });
    fio.animate([{ ...folga(meia - 1.5, L / 2 - 20), opacity: 0, backgroundColor: COR.folha, ...borda(COR.folha) }, { opacity: 1, offset: .15 }, { ...folga(0, 0), opacity: 1, backgroundColor: COR.campoVerde, ...borda('#9FD3AC') }], { duration: 720, delay: 610, easing: MOLA_CALMA, fill: 'both' });
    palco.querySelector('circle')?.animate([{ transform: 'scale(.2)', opacity: 0 }, { opacity: 1, offset: .1 }, { transform: 'none', opacity: 1 }], { duration: 760, delay: 690, easing: MOLA, fill: 'both' });
    palco.querySelector('path')?.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 280, delay: 860, easing: 'cubic-bezier(.3, 0, .2, 1)', fill: 'both' });
    return;
  }

  // recusada: um "não" que perde a força, as caixinhas murcham de volta no fio e o fio volta a ser o campo
  const nao = Array.from({ length: 25 }, (_, k) => ({ transform: 'translateX(' + (k === 24 ? 0 : -9 * Math.exp(-3.4 * k / 24) * Math.sin(k / 24 * Math.PI * 5)).toFixed(2) + 'px)' }));
  palco.animate(nao, { duration: 620 });
  caixas.forEach((c, i) => {
    levar(c, { backgroundColor: COR.rubor, ...borda(COR.vermelho) }, 200, i * 8);
    levar(c, murcha, 360, 440 + (n - 1 - i) * 20, 'cubic-bezier(.6, 0, .2, 1)');
    levar(c, { opacity: '0' }, 100, 740 + (n - 1 - i) * 20);
  });
  fio.getAnimations().forEach(a => { a.cancel(); });
  fio.animate([{ ...esticado, opacity: 0 }, { ...esticado, opacity: 1, offset: .24, easing: MOLA_CALMA }, { ...folga(0, 0), opacity: 1 }], { duration: 900, delay: 560, fill: 'both' });
  fio.animate([{ backgroundColor: COR.vermelho, ...borda(COR.vermelho) }, { backgroundColor: '#fff', ...borda(COR.vermelho) }], { duration: 90, delay: 770, fill: 'both' });
  pontos.forEach((p, i) => {
    levar(p, { backgroundColor: COR.vermelho }, 200, i * 8);
    levar(p, { transform: naSenha(i, meioDe(i)) }, 560, 700 + i * 12, 'cubic-bezier(.5, 0, .1, 1)');
    p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, delay: 1290, fill: 'both' });
  });
  campo.animate([{ color: 'transparent', webkitTextFillColor: 'transparent' }, { color: COR.tinta, webkitTextFillColor: COR.tinta }], { duration: 160, delay: 1280, fill: 'both' });
}
