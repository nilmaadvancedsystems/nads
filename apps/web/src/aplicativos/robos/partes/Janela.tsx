// A ficha (de um robô, das máquinas, dos registros, dos ajustes): no celular, a tela inteira; no PC, um painel que entra
// pela direita, com o quadro visível atrás. A única animação do site: abrir e fechar, curta, e nenhuma com
// prefers-reduced-motion (o CSS zera a duração e aqui a espera de fechar vira 0). Esc e o fundo fecham.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconeDoRobo } from './IconeDoRobo';

const FECHAR_MS = 160;
const semMovimento = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Uma página da navegação (28/11/2026, "melhora a área dos robôs inteira"): Máquinas, Registros e Ajustes deixaram de ser
 * gaveta por cima do quadro e viraram páginas no lugar dele, com o trilho marcando onde a pessoa está. `lateral`: as abas
 * numa coluna à esquerda no PC (os Ajustes, que têm muitas); no celular, sempre na linha de cima.
 */
export function Pagina({ titulo, children, abas, rotulo, lateral }: { titulo: ReactNode; children: ReactNode; abas?: ReactNode; rotulo: string; lateral?: boolean }) {
  return (
    <section className={'cr-pagina' + (lateral && abas ? ' com-lateral' : '')} aria-label={rotulo}>
      <header className="cr-pagina-topo">{titulo}</header>
      {abas && <div className="cr-pagina-abas">{abas}</div>}
      <div className="cr-pagina-corpo">{children}</div>
    </section>
  );
}

export function Janela({ titulo, aoFechar, children, abas, rotulo }: { titulo: ReactNode; aoFechar: () => void; children: ReactNode; /** as abas, fixas debaixo do título */ abas?: ReactNode; rotulo: string }) {
  const [fechando, setFechando] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const fechar = () => {
    if (fechando) return;
    setFechando(true);
    setTimeout(aoFechar, semMovimento() ? 0 : FECHAR_MS);
  };
  const fecharRef = useRef(fechar);
  fecharRef.current = fechar;
  useEffect(() => {
    caixa.current?.focus();
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') fecharRef.current(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);
  return (
    <div className={'cr-ficha-fundo' + (fechando ? ' fechando' : '')} onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
      <div ref={caixa} className="cr-ficha" role="dialog" aria-modal="true" aria-label={rotulo} tabIndex={-1}>
        <div className="cr-ficha-topo">
          <div className="cr-ficha-titulo">{titulo}</div>
          <button type="button" className="cr-fechar" onClick={fechar} aria-label="Fechar" title="Fechar (Esc)">
            <IconeDoRobo nome="x" tamanho={18} />
          </button>
        </div>
        {abas}
        <div className="cr-ficha-corpo">{children}</div>
      </div>
    </div>
  );
}

/** A confirmação de uma ação (pausar, limpar a fila, reiniciar, atualizar): por cima da janela, com o "não" em foco. */
export function Confirmacao({ titulo, texto, rotuloSim, rotuloNao = 'Cancelar', perigo, enviando, erro, aoConfirmar, aoCancelar }: {
  titulo: string; texto: ReactNode; rotuloSim: string; rotuloNao?: string; perigo: boolean; enviando: boolean; erro: string; aoConfirmar: () => void; aoCancelar: () => void;
}) {
  const nao = useRef<HTMLButtonElement>(null);
  useEffect(() => { nao.current?.focus(); }, []);
  return (
    <div className="cr-confirma-fundo" onMouseDown={e => { if (e.target === e.currentTarget && !enviando) aoCancelar(); }}>
      <div className="cr-confirma" role="alertdialog" aria-modal="true" aria-labelledby="cr-confirma-titulo">
        <h2 id="cr-confirma-titulo">{titulo}</h2>
        <div className="cr-confirma-texto">{texto}</div>
        {erro && <p className="cr-erro-linha" role="alert">{erro}</p>}
        <div className="cr-confirma-botoes">
          <button ref={nao} type="button" className="cr-botao" onClick={aoCancelar} disabled={enviando}>{rotuloNao}</button>
          <button type="button" className={'cr-botao ' + (perigo ? 'perigo' : 'primario')} onClick={aoConfirmar} disabled={enviando}>
            {enviando ? 'Enviando…' : rotuloSim}
          </button>
        </div>
      </div>
    </div>
  );
}
