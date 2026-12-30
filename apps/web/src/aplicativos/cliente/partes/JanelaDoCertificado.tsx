// O certificado digital vencido: pede a renovação pelo WhatsApp de quem cuida dos certificados (30/12/2026; as regras no avisoDoCertificado.ts).
import { BotaoFechar, useJanela } from '@nads/ui';
import { useRef } from 'react';
import { createPortal } from 'react-dom';
import type { CertificadoDigital } from '../dados/areaCliente';
import { dataBr } from '../dados/regras';
import './janelaDeRecalculo.css';
import './janelaDoCertificado.css';

export function JanelaDoCertificado({ certificado, cancelar, renovar }: { certificado: CertificadoDigital; cancelar: () => void; renovar: () => void }) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, cancelar);
  return createPortal(
    <div className="modal-overlay cli-rec-fundo" onMouseDown={e => { if (e.target === e.currentTarget) cancelar(); }}>
      <div ref={janela} className="cli-app cli-rec cli-cert" role="dialog" aria-modal="true" aria-labelledby="cli-cert-titulo" aria-describedby="cli-cert-texto">
        <header>
          <h2 id="cli-cert-titulo">Seu certificado digital venceu</h2>
          <BotaoFechar onClick={cancelar} />
        </header>
        <div id="cli-cert-texto">
          <p>O certificado de <b>{certificado.titular}</b> venceu em <b>{dataBr(certificado.validoAte)}</b>.</p>
          <p>Sem ele, o escritório não consegue entregar as declarações da empresa. Fale com quem cuida da renovação.</p>
        </div>
        <footer>
          <button type="button" className="cli-q-pilula" onClick={cancelar}>Cancelar</button>
          <button type="button" className="cli-q-pilula principal" autoFocus onClick={renovar}>Renovar pelo WhatsApp</button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
