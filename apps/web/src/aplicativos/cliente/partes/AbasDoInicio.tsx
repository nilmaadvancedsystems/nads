// O menu do alto (29/12/2026: "no pc irei remover o menu lateral e deixar superior"): no computador, todas as telas; no celular, só as
// guias e os documentos (o resto fica na barra de baixo e no Mais). Começou como o menu do Início ("minhas guias e outra aba de documentos"),
// cada um na sua tela. No cabeçalho de todas as telas, porque saíram do menu ("documentos e guias pode tirar"). A casca desenha as abas uma vez só, então elas não se mexem na troca e o fio vermelho desliza até a outra.
import { useLayoutEffect, useRef, useState } from 'react';
import './abasDoInicio.css';
import { AjudaDaTela } from './AjudaDaTela';
import type { IdAba } from '../telas/useAreaCliente';

/** As duas do celular. */
const NO_CELULAR: IdAba[] = ['inicio', 'documentos'];
/** O nome no menu, quando é outro; o curto, para o tablet. */
const NOMES: Partial<Record<IdAba, { rotulo: string; curto?: string }>> = { inicio: { rotulo: 'Minhas guias' }, faturamento: { rotulo: 'Faturamento' }, contato: { rotulo: 'Fale com o escritório', curto: 'Contato' } };

export function AbasDoInicio({ aba, telas, irPara }: { aba: IdAba; telas: { id: IdAba; rotulo: string }[]; irPara: (aba: IdAba) => void }) {
  const menu = useRef<HTMLElement>(null);
  const [fio, setFio] = useState<{ x: number; largura: number } | null>(null);
  useLayoutEffect(() => {
    const nav = menu.current;
    if (!nav) return;
    const medir = () => {
      const b = nav.querySelector<HTMLElement>('[aria-current="page"]');
      setFio(b?.offsetWidth ? { x: b.offsetLeft, largura: b.offsetWidth } : null);
    };
    medir();
    // virou o celular ou mudou a janela: a cápsula acompanha
    const olho = new ResizeObserver(medir);
    for (const b of nav.querySelectorAll('button')) olho.observe(b);
    return () => olho.disconnect();
  }, [aba]);
  return (
    // fora delas (no RH), o celular deixa o cabeçalho para a empresa e o Enviar
    <div className={'cli-abas-topo' + (NO_CELULAR.includes(aba) ? '' : ' fora')}>
      <nav ref={menu} aria-label="Telas">
        {telas.map(a => {
          const nome: { rotulo: string; curto?: string } = NOMES[a.id] ?? a;
          return (
            <button key={a.id} type="button" data-secao={a.id} aria-label={nome.curto && nome.rotulo} aria-current={aba === a.id ? 'page' : undefined} className={(aba === a.id ? 'ativa' : '') + (NO_CELULAR.includes(a.id) ? '' : ' so-pc')} onClick={() => { if (aba !== a.id) irPara(a.id); }}>
              {nome.curto ? <><span className="longo">{nome.rotulo}</span><span className="curto">{nome.curto}</span></> : nome.rotulo}
            </button>
          );
        })}
        {fio && <span className="cli-abas-fio" aria-hidden="true" style={{ width: fio.largura, transform: 'translateX(' + fio.x + 'px)' }} />}
      </nav>
      <AjudaDaTela />
    </div>
  );
}
