// O campo de hora do Simulador de jornada, usado na semana, na janela do dia e nos horários da Escala da equipe.
import { Icone, MenuSuspenso } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { arrumarHora } from '../dados/jornadaDeTrabalho';

/**
 * A hora digitada (02/12/2026: "melhora essa selecao deixa a pessoa digitar"; o relógio do navegador abria uma lista de
 * horas e minutos): aceita "8", "830", "0800" ou "8:30" e arruma para 08:30 ao sair do campo. Com os quatro números,
 * arruma na hora e pula para o próximo campo. Hora que não existe fica com a borda vermelha e não entra na conta.
 * O reloginho ao lado abre a lista das horas de meia em meia (02/12/2026: "coloca a opcao de selecionar e digitar tambem").
 */
export function CampoHora({ valor, onMudar, rotulo, desligado }: { valor: string; onMudar: (v: string) => void; rotulo: string; /** dia de folga, férias ou atestado */ desligado?: boolean }) {
  const [texto, setTexto] = useState(valor);
  const [errada, setErrada] = useState(false);
  const editando = useRef(false);
  useEffect(() => { if (!editando.current) { setTexto(valor); setErrada(false); } }, [valor]);
  const fixar = (t: string): boolean => {
    const h = arrumarHora(t);
    if (h == null) { setErrada(true); return false; }
    setErrada(false);
    setTexto(h);
    if (h !== valor) onMudar(h);
    return true;
  };
  const proximo = (el: HTMLInputElement) => {
    const todos = [...document.querySelectorAll<HTMLInputElement>('input[data-hora]')];
    todos[todos.indexOf(el) + 1]?.focus();
  };
  return (
    <span className="campo-data-cal" style={{ display: 'flex', width: '100%' }}>
    <input type="text" data-hora="" inputMode="numeric" autoComplete="off" maxLength={5} placeholder="--:--" value={desligado ? '' : texto} aria-label={rotulo} disabled={desligado}
      aria-invalid={errada || undefined} title={errada ? 'Hora que não existe: use de 00:00 a 23:59' : undefined}
      style={{ minWidth: 72, fontVariantNumeric: 'tabular-nums', borderColor: errada ? 'var(--danger)' : undefined }}
      onFocus={e => { editando.current = true; e.target.select(); }}
      onBlur={e => { editando.current = false; fixar(e.target.value); }}
      onKeyDown={e => { if (e.key === 'Enter' && fixar(e.currentTarget.value)) proximo(e.currentTarget); }}
      onChange={e => {
        const t = e.target.value.replace(/[^0-9:hH.]/g, '');
        setTexto(t);
        setErrada(false);
        if (/^\d{4}$/.test(t) || /^\d{2}[:hH.]\d{2}$/.test(t)) { if (fixar(t)) proximo(e.target); }
        else if (t === '') onMudar('');
      }} />
      {!desligado && <MenuSuspenso rotulo="" icone="clock" semSeta className="icon-btn icon-btn-sm" dica="Escolher na lista" flutuante direita largura={120}
        conteudo={fechar => (
          <div style={{ maxHeight: 260, overflowY: 'auto' }} ref={centrarNaHora}>
            {HORAS_DA_LISTA.map(h => (
              <button key={h} type="button" className="popover-item" aria-current={h === valor || undefined} data-perto={h === maisPerto(valor) || undefined} data-foco-inicial={h === maisPerto(valor) || undefined}
                onClick={() => { editando.current = false; fixar(h); fechar(); }}>
                <span className="popover-marca">{h === valor && <Icone nome="check" width={14} height={14} />}</span>
                <span className="popover-texto num">{h}</span>
              </button>
            ))}
          </div>
        )} />}
    </span>
  );
}

/** a hora da lista mais perto da do campo (em branco: 08:00), para a lista abrir nela */
function maisPerto(valor: string): string {
  const [h, m] = (valor || '08:00').split(':').map(Number);
  return String(h).padStart(2, '0') + (m >= 30 ? ':30' : ':00');
}
/** a lista abre com a hora do campo no meio (o menu flutuante só tem tamanho depois do primeiro quadro) */
function centrarNaHora(el: HTMLDivElement | null): void {
  if (!el) return;
  requestAnimationFrame(() => {
    const alvo = el.querySelector<HTMLElement>('[data-perto]');
    if (alvo) el.scrollTop = alvo.offsetTop - el.clientHeight / 2 + alvo.offsetHeight / 2;
  });
}

/** as horas da lista do reloginho: de meia em meia hora */
const HORAS_DA_LISTA = Array.from({ length: 48 }, (_, k) => String(Math.floor(k / 2)).padStart(2, '0') + (k % 2 ? ':30' : ':00'));
