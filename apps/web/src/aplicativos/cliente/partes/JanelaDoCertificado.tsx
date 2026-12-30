// O certificado digital vencido: pede a renovação pelo WhatsApp de quem cuida dos certificados (30/12/2026; as regras no avisoDoCertificado.ts).
// O desenho é o pendrive do certificado (o dono: "certificado e um pendrive nao?") com a logo e a validade; ele encaixa e leva o
// carimbo de vencido, o mesmo carimbo da guia paga, em vermelho.
import { useJanela } from '@nads/ui';
import { useRef } from 'react';
import { createPortal } from 'react-dom';
import type { CertificadoDigital } from '../dados/areaCliente';
import { dataBr, situacaoDoCertificado } from '../dados/regras';
import { LogoDaEmpresa } from './LogoDaEmpresa';
import { WhatsAppContorno } from './WhatsAppContorno';
import './janelaDeRecalculo.css';
import './janelaDoCertificado.css';

export function JanelaDoCertificado({ certificado, hoje, logo, iniciais, cancelar, renovar }: {
  certificado: CertificadoDigital; hoje: Date;
  /** a logo da empresa do certificado; sem ela, as iniciais */
  logo: string | null; iniciais: string;
  cancelar: () => void; renovar: () => void;
}) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, cancelar);
  const dias = -situacaoDoCertificado(certificado, hoje).dias;
  return createPortal(
    <div className="modal-overlay cli-rec-fundo" onMouseDown={e => { if (e.target === e.currentTarget) cancelar(); }}>
      <div ref={janela} className="cli-app cli-rec cli-cert" role="dialog" aria-modal="true" aria-labelledby="cli-cert-titulo" aria-describedby="cli-cert-texto">
        <div className="cli-cert-cena" aria-hidden="true">
          <div className="cli-cert-pen">
            <span className="cli-cert-usb"><i /><i /></span>
            <span className="cli-cert-corpo">
              <span className="cli-cert-logo">{logo ? <LogoDaEmpresa src={logo} alt="" /> : iniciais}</span>
              <span className="cli-cert-val"><small>Válido até</small><b>{dataBr(certificado.validoAte)}</b></span>
            </span>
            <span className="cli-cert-carimbo">Vencido</span>
          </div>
        </div>
        <h2 id="cli-cert-titulo">Seu certificado digital venceu</h2>
        <p id="cli-cert-texto">O certificado de <b>{certificado.titular}</b> venceu {dias === 1 ? 'ontem' : 'há ' + dias + ' dias'}. Sem ele, o escritório não consegue entregar as declarações da empresa.</p>
        <footer>
          <button type="button" className="cli-q-pilula principal" autoFocus onClick={renovar}><WhatsAppContorno />Renovar pelo WhatsApp</button>
          <button type="button" className="cli-q-pilula" onClick={cancelar}>Cancelar</button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
