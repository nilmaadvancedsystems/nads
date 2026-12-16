// A faixa dos certificados digitais (Vitor, 19/10/2026: "quero que notifique quando o certificado venceu ou está próximo de
// vencer"): o admin abre a Tarefas e vê quantos certificados do cofre estão vencidos ou vencem em até 30 dias, com o
// botão para Senhas › Certificados. Fechar esconde até o dia seguinte, neste navegador. O celular e o e-mail são do robô
// (robo/certificados-do-cofre.js). O ViewModel é o useAvisoDeCertificados.
import { Alerta } from '@nads/ui';
import { useNavigate } from 'react-router';
import { caminhoDaPagina } from './navegacao';
import { useAvisoDeCertificados } from './useAvisoDeCertificados';
import { fecharPopupDeTeste, usePopupDeTeste } from './popupsDeTeste';

export function AvisoDeCertificados({ ligado }: { ligado: boolean }) {
  const ir = useNavigate();
  const vm = useAvisoDeCertificados(ligado);
  // o exemplo do ⚡ Dados de teste (10/12/2026)
  const teste = usePopupDeTeste() === 'certificados';
  if (teste) {
    return (
      <Alerta titulo="2 certificados vencidos e 1 vence em até 30 dias" texto="Exemplo do Dados de teste: veja em Senhas › Certificados." pergunta>
        <button type="button" className="btn btn-outline" onClick={() => { fecharPopupDeTeste(); ir(caminhoDaPagina('senhas', 'certificados')); }}>Ver os certificados</button>
        <button type="button" className="btn btn-ghost" onClick={fecharPopupDeTeste}>Fechar até amanhã</button>
      </Alerta>
    );
  }
  if (!vm.mostrar) return null;
  return (
    // pergunta: a faixa fica até a pessoa agir (sozinha ela some em 3 s e o aviso passaria sem ninguém ver)
    <Alerta titulo={vm.titulo} texto={vm.texto} pergunta>
      <button type="button" className="btn btn-outline" onClick={() => { vm.fechar(); ir(caminhoDaPagina('senhas', 'certificados')); }}>Ver os certificados</button>
      <button type="button" className="btn btn-ghost" onClick={vm.fechar}>Fechar até amanhã</button>
    </Alerta>
  );
}
