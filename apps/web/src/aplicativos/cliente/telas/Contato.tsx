// O Fale com o escritório: o botão do WhatsApp, que abre a conversa com a Sona, e embaixo os contatos e o horário. Até 29/12/2026 tinha
// uma caixa de escrever com os assuntos. Só desenha: o estado vem de useContato.ts.
import { Icone, LogoGmail } from '@nads/ui';
import { MapaDoCentro } from '../partes/MapaDoCentro';
import { LinhaDoQuadro, ListaDoQuadro } from '../partes/Quadro';
import { WhatsAppContorno } from '../partes/WhatsAppContorno';
import type { DaCasca } from './useAreaCliente';
import { useContato, type DadosDoContato } from './useContato';
import './contato.css';

export function Contato(props: DaCasca & { contato: DadosDoContato; onWhatsapp?: (mensagem?: unknown) => void }) {
  const vm = useContato(props, props.contato);
  const whats = props.onWhatsapp;
  return (
    <>
      {/* sem título na tela: o menu do alto já diz onde a pessoa está (29/12/2026: "remove") */}
      <h1 className="sr-only">Fale com o escritório</h1>
      <div className="cli-fo"><div className="cli-fo-grade">
        <div className="cli-fo-lado">
        {/* só o botão, que abre a conversa com a Sona (29/12/2026: "deixa so o botao do whatsapp aqui, que puxa pra sona") */}
        {whats && <button type="button" className="btn cli-q-pilula principal cli-sc-whats cli-fo-whats" onClick={() => whats(vm.mensagem)}><span className="cli-fo-logo" aria-hidden="true"><WhatsAppContorno /></span>Falar pelo WhatsApp</button>}

        <aside className="cli-fo-dados" aria-label="Dados do escritório">
          <ListaDoQuadro>
            {vm.whatsapp && (
              <li>
                <button type="button" className="cli-q-linha" onClick={whats ? () => whats() : vm.copiarWhatsapp} title={whats ? 'Abrir a conversa' : 'Copiar o número'}><span className="cli-q-marca" aria-hidden="true"><span className="cli-fo-logo"><WhatsAppContorno /></span></span><span className="cli-q-nome"><b>{vm.whatsapp}</b><small>WhatsApp</small></span></button>
                <button type="button" className="icon-btn" onClick={vm.copiarWhatsapp} title="Copiar o número" aria-label="Copiar o número do WhatsApp"><Icone nome="copiar" width={16} height={16} /></button>
              </li>
            )}
            {vm.email && (
              <li>
                <a className="cli-q-linha" href={'mailto:' + vm.email} title="Escrever um e-mail"><span className="cli-q-marca" aria-hidden="true"><span className="cli-fo-logo"><LogoGmail /></span></span><span className="cli-q-nome"><b>{vm.email}</b><small>E-mail</small></span></a>
                <button type="button" className="icon-btn" onClick={vm.copiarEmail} title="Copiar o e-mail" aria-label="Copiar o e-mail"><Icone nome="copiar" width={16} height={16} /></button>
              </li>
            )}
            <li>
              <a className="cli-q-linha" href={vm.onde.mapa} target="_blank" rel="noreferrer" title="Ver no mapa"><span className="cli-q-marca" aria-hidden="true"><Icone nome="mapaPin" width={18} height={18} /></span><span className="cli-q-nome"><b>{vm.onde.rua}</b><small>{vm.onde.cidade}</small></span></a>
              <button type="button" className="icon-btn" onClick={vm.copiarEndereco} title="Copiar o endereço" aria-label="Copiar o endereço"><Icone nome="copiar" width={16} height={16} /></button>
            </li>
            {vm.horarios.map(h => <LinhaDoQuadro key={h.dias} marca={<Icone nome="clock" width={18} height={18} />} nome={h.horas} sub={h.dias} />)}
          </ListaDoQuadro>
        </aside>
        </div>
        <MapaDoCentro rua={vm.onde.rua} link={vm.onde.mapa} />
      </div></div>
    </>
  );
}
