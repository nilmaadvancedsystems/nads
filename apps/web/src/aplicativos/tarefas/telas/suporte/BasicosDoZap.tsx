// As peças que a conversa do WhatsApp usa em toda parte (08/12/2026): a foto, o botão redondo e o menu.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconeDoZap, type NomeDoIconeDoZap } from './IconeDoZap';

export const EMOJIS = '😀 😂 😊 😉 😍 🤔 😅 😎 😢 😡 👍 👎 👏 🙏 🤝 💪 👋 👌 ✌️ ❤️ 💚 ✅ ❌ ⚠️ ❗ ❓ ⭐ 🎉 🔥 💰 💵 🧾 📄 📎 📅 ⏰ 📌 📍 📞 📱 💻 🏦 🏢 🚚 ☕ 🎂 🌞 🌙'.split(' ');

/** a foto do perfil no WhatsApp; sem ela, a silhueta cinza de lá */
export function FotoDoCliente({ foto, grupo }: { foto: string; grupo?: boolean }) {
  return <span className="zap-foto" aria-hidden="true">{foto ? <img src={foto} alt="" /> : <IconeDoZap nome={grupo ? 'grupo' : 'pessoa'} cheio />}</span>;
}
export function BotaoDoZap({ icone, rotulo, classe = '', onClick }: { icone: NomeDoIconeDoZap; rotulo: string; classe?: string; onClick: () => void }) {
  return <button type="button" className={'zap-botao ' + classe} title={rotulo} aria-label={rotulo} onClick={onClick}><IconeDoZap nome={icone} /></button>;
}

/** o menu inteiro dentro da área que aparece, na tela estreita e no balão também */
function encaixar(caixa: HTMLSpanElement | null) {
  const botao = caixa?.parentElement?.getBoundingClientRect(), area = (caixa?.closest('.zap-papel') || caixa?.closest('.zap'))?.getBoundingClientRect();
  if (!caixa || !botao || !area) return;
  caixa.style.maxHeight = area.height - 12 + 'px';
  const dentro = (de: number, tamanho: number, min: number, max: number) => Math.max(min + 6, Math.min(de, max - 6 - tamanho)) - de;
  caixa.style.translate = dentro(botao.left + caixa.offsetLeft, caixa.offsetWidth, area.left, area.right) + 'px ' + dentro(botao.top + caixa.offsetTop, caixa.offsetHeight, area.top, area.bottom) + 'px';
}

/** O menu que abre embaixo do botão (ou em cima, se não couber), como no WhatsApp; fecha fora dele e no Esc. */
export function MenuDoZap({ classe, rotulo, icone, direita, lugar: extra = '', children }: { /** a classe da caixinha de fora */ lugar?: string; classe: string; rotulo: string; icone: NomeDoIconeDoZap; direita?: boolean; children: (fazer: (f: () => void) => () => void) => ReactNode }) {
  const [aberto, setAberto] = useState<'' | 'baixo' | 'cima'>('');
  const lugar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (!lugar.current?.contains(e.target as Node)) setAberto(''); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(''); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);
  const abrir = () => {
    const b = lugar.current?.getBoundingClientRect(), area = lugar.current?.closest('.zap')?.getBoundingClientRect();
    setAberto(aberto ? '' : b && area && b.bottom > area.top + area.height * 0.5 ? 'cima' : 'baixo');
  };
  return (
    <span ref={lugar} className={'zap-menu' + (extra ? ' ' + extra : '') + (aberto ? ' aberto' : '')}>
      <button type="button" className={classe} aria-haspopup="menu" aria-expanded={!!aberto} title={rotulo} aria-label={rotulo} onClick={abrir}><IconeDoZap nome={icone} /></button>
      {aberto && <span ref={encaixar} className={'zap-menu-caixa ' + aberto + (direita ? ' direita' : '')} role="menu">{children(g => () => { setAberto(''); g(); })}</span>}
    </span>
  );
}
/** O menu do botão direito, onde a pessoa clicou. */
export interface Ponto { x: number; y: number }
export function MenuNoPonteiro({ ponto, fechar, children }: { ponto: Ponto; fechar: () => void; children: (fazer: (f: () => void) => () => void) => ReactNode }) {
  const lugar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const fora = (e: Event) => { if (!lugar.current?.contains(e.target as Node)) fechar(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar(); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('wheel', fora, { passive: true });
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('wheel', fora); document.removeEventListener('keydown', esc); };
  }, [fechar]);
  // dentro do balão o "fixed" pode contar a partir dele: acerta pelo lugar onde caiu
  const por = (caixa: HTMLSpanElement | null) => {
    const l = caixa?.parentElement, r = l?.getBoundingClientRect();
    if (l && r) { l.style.left = (parseFloat(l.style.left) || 0) + ponto.x - r.left + 'px'; l.style.top = (parseFloat(l.style.top) || 0) + ponto.y - r.top + 'px'; }
    encaixar(caixa);
  };
  return <span ref={lugar} className="zap-menu zap-ponteiro aberto"><span key={ponto.x + ' ' + ponto.y} ref={por} className="zap-menu-caixa baixo" role="menu">{children(g => () => { fechar(); g(); })}</span></span>;
}

/** cor: a do ícone (o menu do clipe) */
export function ItemDoMenu({ icone, cor, onClick, children }: { icone: NomeDoIconeDoZap; cor?: string; onClick: () => void; children: ReactNode }) {
  return <button type="button" role="menuitem" className="zap-menu-item" onClick={onClick}><span className="zap-menu-icone" style={cor ? { color: cor } : undefined}><IconeDoZap nome={icone} /></span>{children}</button>;
}
