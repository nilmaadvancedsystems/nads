// O rodapé das telas da Área (29/12/2026: "coloque esses dados num rodape da pagina"): o contato do escritório numa linha só. O Fale com o
// escritório não tem: lá os mesmos dados já estão ao lado.
import { ESCRITORIO, HORARIOS } from '../dados/expediente';
import './rodapeDoEscritorio.css';

export function RodapeDoEscritorio({ whatsapp, email, onWhatsapp }: { whatsapp?: string; email?: string; onWhatsapp?: () => void }) {
  return (
    <footer className="cli-pe-escritorio" aria-label="Contato do escritório">
      <b>Nilma Contabilidade</b>
      {whatsapp && (onWhatsapp ? <button type="button" onClick={onWhatsapp} title="Abrir a conversa no WhatsApp">WhatsApp {whatsapp}</button> : <span>WhatsApp {whatsapp}</span>)}
      {email && <a href={'mailto:' + email} title="Escrever um e-mail">{email}</a>}
      <a href={ESCRITORIO.mapa} target="_blank" rel="noreferrer" title="Ver no mapa">{ESCRITORIO.rua}, {ESCRITORIO.cidade}</a>
      {HORARIOS.map(h => <span key={h.dias}>{h.dias}, {h.horas}</span>)}
    </footer>
  );
}
