// A tela de entrar da Área do Cliente (18/11/2026; o dono: "a area de cliente vai ter senha de acesso", "Uma por
// pessoa"): aparece quando o link pede senha. O e-mail, a senha, o Entrar e o "Criar ou trocar a senha".
import { Icone } from '@nads/ui';
import { useState } from 'react';
import { CampoDaSenha, MolduraDaEntrada, NotaDaEntrada } from '../partes/MolduraDaEntrada';
import { trocarAosPoucos } from '../partes/movimento';
import { useEntrarComSenha } from './useEntrarComSenha';

/** `segurar`: avisa a Área para não trocar de tela enquanto a entrada se mexe (o nome da empresa; null, pode trocar). */
export function EntrarComSenha({ token, nome, segurar, aoEntrar, onOutraEmpresa }: { token: string; nome: string; segurar: (nome: string | null) => void; aoEntrar: () => void; onOutraEmpresa: (() => void) | null }) {
  const vm = useEntrarComSenha(token, () => trocarAosPoucos(() => { segurar(null); aoEntrar(); }), entrando => segurar(entrando ? nome : null));
  const [vendo, setVendo] = useState(false);
  return (
    <MolduraDaEntrada titulo="Entre na" destaque="Área do Cliente" apoio={nome} pe={<NotaDaEntrada>A Nilma Contabilidade nunca pede a sua senha por WhatsApp, telefone ou <span className="porta-junto">e-mail</span>. Se ainda não tem acesso, peça ao escritório para incluir o seu <span className="porta-junto">e-mail</span>.</NotaDaEntrada>}>
      <form onSubmit={e => { e.preventDefault(); vm.entrar(); }}>
        <label className="porta-campo">
          <span>E-mail</span>
          <input type="email" autoComplete="username" value={vm.email} onChange={e => vm.mudarEmail(e.target.value)} placeholder="o que você deu ao escritório" />
        </label>
        <CampoDaSenha rotulo="Senha" valor={vm.senha} mudar={vm.mudarSenha} vendo={vendo} mudarVendo={setVendo} fase={vm.fase} erro={vm.erro} />
        {vm.aviso && <p className="porta-aviso" role="status"><Icone nome="envelope" width={18} height={18} />{vm.aviso}</p>}
        <button type="submit" className={'porta-bt' + (vm.fase === 'entrou' ? ' pronto' : '')} disabled={vm.ocupado}>{vm.fase === 'entrou' ? 'Pronto' : vm.entrando && vm.fase !== 'errou' ? 'Entrando…' : 'Entrar'}</button>
      </form>
      <button type="button" className="porta-bt calmo" disabled={vm.ocupado} onClick={vm.criarSenha}>{vm.mandando ? 'Enviando o e-mail…' : 'Primeiro acesso ou esqueceu a senha'}</button>
      {onOutraEmpresa && <button type="button" className="porta-liga" disabled={vm.ocupado} onClick={onOutraEmpresa}>Abrir outra empresa</button>}
    </MolduraDaEntrada>
  );
}
