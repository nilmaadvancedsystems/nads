// A página própria de criar a senha da Área do Cliente (19/11/2026; o dono, sobre a página "Senha alterada" do Firebase: "tem como melhorar isso?"):
// no lugar da página branca do Firebase ("Senha alterada" com um Continuar que não leva a lugar nenhum).
import { useState } from 'react';
import { CampoDaSenha, EmpresasDaEntrada, MolduraDaEntrada } from '../partes/MolduraDaEntrada';
import { useCriarSenha } from './useCriarSenha';

export function CriarSenha() {
  const vm = useCriarSenha();
  const [vendo, setVendo] = useState(false);
  if (vm.conferindo) return <MolduraDaEntrada titulo="Crie" destaque="a sua senha"><p className="porta-texto" role="status">Conferindo o link…</p></MolduraDaEntrada>;
  if (vm.erroDoLink) {
    return (
      <MolduraDaEntrada titulo="Link" destaque="de senha">
        <p className="porta-erro" role="alert">{vm.erroDoLink}</p>
        {/* a saída desta tela (24/12/2026): no navegador, a tela de entrar; no app do Android a entrada é outra */}
        {import.meta.env.VITE_APLICATIVO !== 'app-cliente' && <a className="porta-bt" href="/cliente">Ir para a tela de entrar</a>}
      </MolduraDaEntrada>
    );
  }
  if (vm.empresas) {
    return (
      <MolduraDaEntrada titulo="Senha" destaque="criada">
        {vm.empresas.length ? (
          <>
            <p className="porta-texto">Escolha a empresa para abrir:</p>
            <EmpresasDaEntrada empresas={vm.empresas} abrir={vm.abrir} />
          </>
        ) : (
          <>
            <p className="porta-texto">Pronto, a senha foi trocada. Se você é do escritório, volte ao nads e entre com ela.</p>
            {import.meta.env.VITE_APLICATIVO !== 'app-cliente' && <a className="porta-bt" href="/cliente">Entrar na Área do Cliente</a>}
          </>
        )}
      </MolduraDaEntrada>
    );
  }
  return (
    <MolduraDaEntrada titulo="Crie" destaque="a sua senha" apoio={vm.email}>
      <form onSubmit={e => { e.preventDefault(); vm.gravar(); }}>
        <input type="email" autoComplete="username" value={vm.email} readOnly hidden />
        <CampoDaSenha rotulo="Senha nova" valor={vm.senha} mudar={vm.mudarSenha} vendo={vendo} mudarVendo={setVendo} nova />
        <CampoDaSenha rotulo="Repita a senha" valor={vm.repetida} mudar={vm.mudarRepetida} vendo={vendo} mudarVendo={setVendo} nova />
        <p className="porta-texto">Pelo menos 8 caracteres, com letras e números.</p>
        {vm.erro && <p className="porta-erro" role="alert">{vm.erro}</p>}
        <button type="submit" className="porta-bt" disabled={vm.gravando}>{vm.gravando ? 'Salvando…' : 'Salvar a senha e entrar'}</button>
      </form>
    </MolduraDaEntrada>
  );
}
