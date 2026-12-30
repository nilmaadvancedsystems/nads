import { Icone } from '@nads/ui';
import { formatos } from '@nads/core';
import { useState } from 'react';
import { marcarNoCalendario, mesDasFerias, primeiraDataDasFerias, type PedidoDeFerias } from '../dados/regras';

const LETRAS_DA_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const mesDoBr = (br: string) => br.slice(6, 10) + '-' + br.slice(3, 5);
const andarMes = (mes: string, n: number) => { const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };

/** o calendário da janela de férias, como reserva de hotel (13/11/2026: "coloca para poder marcar no calendário para
 *  selecionar os dias, tipo de um hotel"): o primeiro toque marca o começo, o segundo o último dia (com a prévia ao passar o
 *  mouse); o pagamento e a volta aparecem pintados; sexta e sábado, apagados (não podem começar ali). */
export function CalendarioDasFerias({ pedido, hoje, aoMarcar }: { pedido: PedidoDeFerias; hoje: Date; aoMarcar: (m: { inicio: string; dias: string }) => void }) {
  const valido = /^\d{2}\/\d{2}\/\d{4}$/.test(pedido.inicio);
  const [visto, setVisto] = useState<string | null>(null);
  const [fase, setFase] = useState<'inicio' | 'fim'>('inicio');
  const [sobre, setSobre] = useState('');
  const mes = visto ?? mesDoBr(valido ? pedido.inicio : primeiraDataDasFerias(hoje));
  const deHoje = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0');
  const escolhendoFim = fase === 'fim' && valido;
  const dias = mesDasFerias(mes, pedido, hoje, escolhendoFim ? sobre : '');
  const tocar = (br: string, doMes: boolean) => {
    const m = marcarNoCalendario(pedido, br, fase);
    setFase(m.fase); setSobre('');
    if (!doMes) setVisto(mesDoBr(br));
    aoMarcar({ inicio: m.inicio, dias: m.dias });
  };
  return (
    <div className={'cli-pf-cal' + (escolhendoFim ? ' escolhendo' : '')} onMouseLeave={() => setSobre('')}>
      <div className="cli-pf-cal-topo">
        <button type="button" className="icon-btn" aria-label="Mês anterior" disabled={mes <= deHoje} onClick={() => setVisto(andarMes(mes, -1))}><Icone nome="chevronLeft" width={16} height={16} /></button>
        <b>{formatos.capital(formatos.rot(mes).toLowerCase())}</b>
        <button type="button" className="icon-btn" aria-label="Próximo mês" onClick={() => setVisto(andarMes(mes, 1))}><Icone nome="chevronRight" width={16} height={16} /></button>
      </div>
      {/* o passo da escolha, como no hotel */}
      <p className="cli-pf-cal-passo" aria-live="polite">
        <span className={'cli-pf-cal-etapa' + (!escolhendoFim ? ' agora' : ' feita')}><i>1</i>Primeiro dia</span>
        <span className="cli-pf-cal-seta" aria-hidden="true" />
        <span className={'cli-pf-cal-etapa' + (escolhendoFim ? ' agora' : '')}><i>2</i>Último dia</span>
      </p>
      <div className="cli-pf-cal-grade" role="grid" aria-label={escolhendoFim ? 'Escolha o último dia das férias' : 'Escolha o primeiro dia das férias'}>
        {LETRAS_DA_SEMANA.map((l, k) => <span key={'s' + k} className="cli-pf-cal-sem" aria-hidden="true">{l}</span>)}
        {dias.map(d => (
          <button key={d.br} type="button" disabled={d.passou}
            className={'cli-pf-cal-dia' + (d.doMes ? '' : ' fora') + (d.hoje ? ' hoje' : '') + (d.ferias ? ' ferias' : '') + (d.inicio ? ' ini' : '') + (d.fim ? ' fim' : '') + (d.volta ? ' volta' : '') + (d.pagamento ? ' pag' : '') + (d.evitar ? ' evitar' : '')}
            aria-pressed={d.inicio || d.fim} aria-label={d.br + (d.pagamento ? ', pagamento' : d.inicio ? ', primeiro dia' : d.fim ? ', último dia' : d.volta ? ', volta' : '')}
            onMouseEnter={() => { if (escolhendoFim) setSobre(d.br); }}
            onClick={() => tocar(d.br, d.doMes)}>
            <span>{d.dia}</span>
          </button>
        ))}
      </div>
      <div className="cli-pf-cal-legenda" aria-hidden="true">
        <span><i className="pag" />Pagamento</span><span><i className="ferias" />Férias</span><span><i className="volta" />Volta</span>
      </div>
    </div>
  );
}
