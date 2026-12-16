// A Central dos robôs nas Configurações (Vitor, 09/12/2026: "a página central de robôs, deixa disponível apenas para
// desenvolvedores, em configurações"): saiu do módulo Desenvolvedor. A página só aparece para quem tem o papel Desenvolvedor
// (navegacao.ts, soDesenvolvedor) e abre a Central dentro do nads (/robos, rotasDoModoDev.tsx). Com o modo desenvolvedor
// ligado, só olhar (os comandos não saem); desligado, os comandos valem, como no site da Central.
import { Icone } from '@nads/ui';
import { useNavigate } from 'react-router';
import { modoDesenvolvedor } from '../../../../comum/modoDesenvolvedor';

export function CentralDosRobos() {
  const ir = useNavigate();
  const soOlhar = modoDesenvolvedor();
  return (
    <div className="outros-sites">
      <section className="card outros-sites-cartao">
        <div className="card-head">
          <h3><Icone nome="robo" width={16} height={16} /> Central dos robôs</h3>
          <button type="button" className="btn btn-primary" onClick={() => ir('/robos')}>Abrir a Central</button>
        </div>
        <p className="hint outros-sites-texto">
          {'Os robôs das três máquinas, as filas e os registros. Só quem é desenvolvedor vê esta página. '
            + (soOlhar ? 'Com o modo desenvolvedor ligado, só olhar: os comandos não saem.' : 'Os comandos e os ajustes valem de verdade.')}
        </p>
      </section>
    </div>
  );
}
