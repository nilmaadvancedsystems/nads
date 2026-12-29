// O botão que responde nele mesmo (29/12/2026; o dono: "faz todas as animacoes"): copiar e baixar. O botão afina num fio, o
// fio corre enquanto a coisa acontece e incha de volta já com o sinal de certo. Não deu: ele só volta, e quem pediu explica.
import { useEffect, useRef, useState, type ButtonHTMLAttributes } from 'react';
import { Icone, type NomeIcone } from '@nads/ui';
import { MOLA, semMovimento } from './movimento';
import './botaoVivo.css';

const AFINA_MS = 240;
const FEITO_MS = 1500;
const esperar = (ms: number) => new Promise<void>(pronto => setTimeout(pronto, ms));

const canto = (el: HTMLElement) => parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
const FIO = 'inset(calc(50% - 2px) 14% round 2px)';
const inteiro = (el: HTMLElement) => 'inset(0px 0% round ' + Math.min(canto(el), el.offsetHeight / 2) + 'px)';

/** encolhe até o fio; o de borda sem fundo ganha a cor antes, senão o fio não apareceria */
async function afinar(el: HTMLElement, cor: string): Promise<void> {
  if (semMovimento()) return;
  el.animate([{ clipPath: inteiro(el) }, { clipPath: FIO }], { duration: AFINA_MS, easing: 'cubic-bezier(.6, 0, .3, 1)', fill: 'forwards' });
  el.animate([{ backgroundColor: getComputedStyle(el).backgroundColor }, { backgroundColor: cor }], { duration: AFINA_MS, fill: 'forwards' });
  await esperar(AFINA_MS);
}
/** do fio ao botão inteiro, na cor que ele tem agora */
function inchar(el: HTMLElement, cor: string): void {
  if (semMovimento()) return;
  el.getAnimations().forEach(a => { a.cancel(); });
  el.animate([{ clipPath: FIO }, { clipPath: inteiro(el) }], { duration: 560, easing: MOLA });
  el.animate([{ backgroundColor: cor, offset: 0 }], { duration: 260 });
}
const VERDE = 'var(--success)', ACENTO = 'var(--accent)';

export function BotaoVivo({ rotulo, icone, feito, fazer, tamanho = 16, className = '', disabled, ...resto }: {
  /** vazio: só o ícone */ rotulo: string; icone?: NomeIcone; /** o que ele diz no fim: "Copiado" */ feito: string;
  /** false: não deu (o aviso é de quem fez) */ fazer: () => Promise<boolean>; /** do ícone */ tamanho?: number;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'type'>) {
  const [estado, setEstado] = useState<'parado' | 'indo' | 'feito'>('parado');
  const botao = useRef<HTMLButtonElement>(null);
  const naTela = useRef(true);
  useEffect(() => { naTela.current = true; return () => { naTela.current = false; }; }, []);

  async function tocar() {
    const el = botao.current;
    if (!el || estado !== 'parado') return;
    setEstado('indo');
    // a cópia tem de começar no próprio toque: o fio corre junto, sem segurar nada
    const afinou = afinar(el, ACENTO);
    let erro: unknown;
    const deu = await fazer().catch((e: unknown) => { erro = e; return false; });
    await afinou;
    if (!naTela.current) return;
    setEstado(deu ? 'feito' : 'parado');
    inchar(el, deu ? VERDE : ACENTO);
    // o erro que ninguém esperava segue para quem cuida deles
    if (erro) throw erro;
    if (!deu) return;
    await esperar(FEITO_MS);
    if (!naTela.current) return;
    await afinar(el, VERDE);
    if (!naTela.current) return;
    setEstado('parado');
    inchar(el, VERDE);
  }
  // o botão não cresce: sem lugar para a palavra, fica só o sinal
  const cabe = !!rotulo && rotulo.length + (icone ? 1 : -3) >= feito.length;
  return (
    <button {...resto} ref={botao} type="button" className={className + ' vivo ' + estado} disabled={disabled && estado === 'parado'} aria-busy={estado === 'indo' || undefined} onClick={() => void tocar()}>
      <span className="vivo-antes">{icone && <Icone nome={icone} width={tamanho} height={tamanho} />}{rotulo}</span>
      <span className="vivo-certo" aria-hidden="true">
        <svg viewBox="0 0 24 24" width={tamanho + 2} height={tamanho + 2}><path pathLength="1" d="m5 12.6 4.6 4.6L19.2 7.2" /></svg>{cabe && estado !== 'parado' && feito}
      </span>
      <span className="sr-only" role="status">{estado === 'feito' ? feito : ''}</span>
    </button>
  );
}
