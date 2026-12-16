// A barra das etapas do simulador: a do registro do funcionário da Área do Cliente (o número, ou o ✓ da etapa vista, e o
// nome); tocar leva à etapa.
import { Icone } from '@nads/ui';

export function BarraDasEtapas({ etapas, etapa, irPara }: { etapas: readonly { id: string; rotulo: string }[]; etapa: number; irPara: (n: number) => void }) {
  return (
    <div className="cli-app" style={{ minHeight: 0, background: 'none' }}>
      <ol className="cli-pa-passos sim-etapas" aria-label="As etapas">
        {etapas.map((e, i) => (
          <li key={e.id} className={(i === etapa ? 'agora' : '') + (i < etapa ? ' pronto' : '')}>
            <button type="button" aria-current={i === etapa ? 'step' : undefined} onClick={() => irPara(i)}>
              <i aria-hidden="true">{i < etapa ? <Icone nome="check" width={12} height={12} /> : i + 1}</i>
              <span>{e.rotulo}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
