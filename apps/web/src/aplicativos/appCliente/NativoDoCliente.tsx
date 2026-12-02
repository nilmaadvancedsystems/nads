// A camada do Android em volta da Área do Cliente no app (02/12/2026). A Área é a mesma do site (o visual Cristal, as abas de
// baixo, a troca de empresa, a senha); o app põe por cima:
// - o link da Área que abriu o app (tocado no WhatsApp ou no e-mail) cai direto na empresa (ou na página de criar a senha);
// - o Voltar do Android fecha o que está aberto (a gaveta do Mais, a janela, o menu), senão volta uma tela, senão põe o app
//   para trás (no Início da empresa);
// - os links de fora (o WhatsApp do escritório, a ligação) abrem no app certo;
// - a barra de cima do Android fica da cor do topo da Área.
// O "Baixar" (a guia, o documento) abre no Android pelo dados/baixar.ts da Área.
import { areaCliente as ac } from '@nads/core';
import { useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { aoAbrirPeloLink, aoVoltar, linksDeForaNoApp, pintarBarraDeStatus } from './dados/aparelhoDoCliente';
import './nativoDoCliente.css';

/** Fecha o que está aberto por cima da Área; diz se havia algo. */
function fecharOQueEstaAberto(): boolean {
  const fundoDaGaveta = document.querySelector<HTMLElement>('.cli-fundo-gaveta');
  if (fundoDaGaveta) { fundoDaGaveta.click(); return true; }
  const aberto = document.querySelector<HTMLElement>('[role="dialog"], .modal-overlay, .popover');
  if (!aberto) return false;
  const alvo = (document.activeElement as HTMLElement | null) || aberto;
  alvo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
  return true;
}

/** A cor de fundo de um elemento em #rrggbb e se é escura (para o texto da barra do Android). */
function corDe(el: Element | null): { cor: string; escura: boolean } | null {
  if (!el) return null;
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(getComputedStyle(el).backgroundColor);
  if (!m || (m[4] !== undefined && Number(m[4]) < 0.5)) return null;
  const [r, g, b] = [m[1], m[2], m[3]].map(Number);
  return { cor: '#' + [r, g, b].map(n => n.toString(16).padStart(2, '0')).join(''), escura: r * 0.299 + g * 0.587 + b * 0.114 < 140 };
}

export function NativoDoCliente() {
  const navegar = useNavigate();
  const local = useLocation();

  useEffect(() => linksDeForaNoApp(), []);

  useEffect(() => aoAbrirPeloLink(url => {
    const caminho = ac.caminhoDoLinkDoApp(url);
    if (caminho) navegar(caminho);
  }), [navegar]);

  useEffect(() => aoVoltar(() => {
    if (fecharOQueEstaAberto()) return true;
    // no Início da empresa (ou na entrada), o app vai para trás; nas outras telas, volta uma
    const noInicio = (/^\/cliente\/[^/]+(\/inicio)?\/?$/.test(location.pathname) && !location.pathname.startsWith('/cliente/senha')) || location.pathname === '/';
    if (!noInicio && window.history.length > 1) { navegar(-1); return true; }
    return false;
  }), [navegar]);

  // a barra de cima do Android acompanha o topo da Área (o tema claro, escuro ou OLED), a cada tela
  useEffect(() => {
    const t = setTimeout(() => {
      const c = corDe(document.querySelector('.cli-topo')) || corDe(document.body);
      if (c) pintarBarraDeStatus(c.cor, c.escura);
    }, 300);
    return () => clearTimeout(t);
  }, [local.pathname]);

  return <Outlet />;
}
