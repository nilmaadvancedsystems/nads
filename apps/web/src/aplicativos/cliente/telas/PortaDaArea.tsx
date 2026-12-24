// A entrada da Área do Cliente para quem chega sem o link da empresa (23/12/2026, pelo site institucional): e-mail e senha,
// a escolha da empresa e o caminho de quem ainda não tem senha. No lugar do antigo "Use o link que o escritório enviou".
import { Icone } from '@nads/ui';
import { useState } from 'react';
import { enderecoDoSiteDaqui } from '../dados/site';
import { CampoDaSenha, EmpresasDaEntrada, MolduraDaEntrada, NotaDaEntrada } from '../partes/MolduraDaEntrada';
import { usePortaDaArea, type VeioParaAPorta } from './usePortaDaArea';

export function PortaDaArea({ veio }: { veio: VeioParaAPorta | null }) {
  const vm = usePortaDaArea(veio);
  const [vendo, setVendo] = useState(false);
  // o mesmo link do "Já sou cliente" do site, com a seta virada
  const voltar = <a href={enderecoDoSiteDaqui()}><Icone nome="seta" width={18} height={18} strokeWidth={2.2} />Voltar ao site</a>;
  const pe = <NotaDaEntrada>A Nilma nunca pede a sua senha por WhatsApp, telefone ou e-mail.</NotaDaEntrada>;
  const apoio = 'Guias, documentos e solicitações da sua empresa.';
  // a espera já vem com o texto e a altura da tela pronta: quando o formulário chega, nada pula
  if (vm.conferindo) return <MolduraDaEntrada titulo="Entre na" destaque="Área do Cliente" apoio={apoio} voltar={voltar} pe={pe}><p className="porta-texto porta-espera" role="status">Abrindo…</p></MolduraDaEntrada>;
  if (vm.empresas.length) {
    return (
      <MolduraDaEntrada titulo="Escolha" destaque="a empresa">
        <EmpresasDaEntrada empresas={vm.empresas} abrir={vm.abrir} />
        <p className="porta-texto">Entrou como <b>{vm.quem}</b></p>
        <button type="button" className="porta-liga" onClick={vm.sair}>Sair</button>
      </MolduraDaEntrada>
    );
  }
  if (vm.semSenha) {
    return (
      <MolduraDaEntrada titulo="Crie ou troque" destaque="a sua senha" voltar={voltar} pe={pe}>
        <p className="porta-texto">A Nilma manda um e-mail para o endereço do seu cadastro, e por ele você escolhe a senha. Ainda não tem cadastro na Área? Peça também.</p>
        <a className="porta-bt" href={vm.pedirSenha} target="_blank" rel="noopener noreferrer">Pedir pelo WhatsApp</a>
        <p className="porta-texto">A resposta vem no horário do escritório.</p>
        <button type="button" className="porta-liga" onClick={() => vm.mudarSemSenha(false)}>Voltar</button>
      </MolduraDaEntrada>
    );
  }
  return (
    <MolduraDaEntrada titulo="Entre na" destaque="Área do Cliente" apoio={apoio} voltar={voltar} pe={pe}>
      {vm.aviso && <p className="porta-aviso" role="status"><Icone nome={veio?.motivo === 'parada' ? 'clock' : 'checkCircle'} width={18} height={18} />{vm.aviso}</p>}
      <form onSubmit={e => { e.preventDefault(); vm.entrar(); }}>
        <label className="porta-campo">
          <span>E-mail</span>
          <input type="email" autoComplete="username" value={vm.email} onChange={e => vm.mudarEmail(e.target.value)} placeholder="o que você deu ao escritório" />
        </label>
        <CampoDaSenha rotulo="Senha" valor={vm.senha} mudar={vm.mudarSenha} vendo={vendo} mudarVendo={setVendo} />
        <label className="porta-continuar">
          <input type="checkbox" checked={vm.continuar} onChange={e => vm.mudarContinuar(e.target.checked)} />
          <span>Continuar conectado{!vm.deToque && <small>Marque só se o computador é seu.</small>}</span>
        </label>
        {vm.erro && <p className="porta-erro" role="alert">{vm.erro}</p>}
        <button type="submit" className="porta-bt" disabled={vm.entrando}>{vm.entrando ? 'Entrando…' : 'Entrar'}</button>
      </form>
      <button type="button" className="porta-bt calmo" disabled={vm.entrando} onClick={() => vm.mudarSemSenha(true)}>Primeiro acesso ou esqueceu a senha</button>
    </MolduraDaEntrada>
  );
}
