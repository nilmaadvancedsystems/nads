// A entrada do app do Entregas (02/12/2026): a mesma conta do nads (useEntrar: o nome ou o e-mail e a senha de sempre), numa
// tela de app — o N da Nilma, "Entregas", os dois campos grandes e o botão Entrar embaixo deles; o teclado do Android abre o
// certo (e-mail quando é por e-mail) e o "Lembrar senha" do Android preenche (autocomplete).
import { MarcaN } from '@nads/ui';
import { VERSAO_SISTEMA } from '../../../versao';
import type { Sessao } from '../../tarefas/dados/sessao';
import { useEntrar } from '../../tarefas/telas/entrar/useEntrar';

export function EntrarNoCelular({ sessao }: { sessao: Sessao }) {
  const vm = useEntrar(sessao);
  return (
    <div className="appx-entrar">
      <div className="appx-entrar-marca">
        <span className="appx-entrar-n" aria-hidden="true"><MarcaN /></span>
        <h1>Entregas</h1>
        <p>Nilma Contabilidade</p>
      </div>
      {vm.carregando ? <p className="appx-entrar-espera">Abrindo…</p> : vm.semDepartamento ? (
        <div className="appx-entrar-caixa">
          <p>Olá, <b>{vm.semDepartamento.nome}</b>. A sua conta ainda não diz em que setor você trabalha. Peça ao admin para completar o seu cargo.</p>
          <button type="button" className="appx-botao-claro" onClick={vm.sair}>Sair da conta</button>
        </div>
      ) : (
        <form className="appx-entrar-caixa" onSubmit={e => { e.preventDefault(); void vm.entrar(); }}>
          <label className="appx-rotulo" htmlFor="appx-login">{vm.porEmail ? 'E-mail' : 'Nome ou e-mail'}</label>
          <input id="appx-login" className="appx-campo" type={vm.porEmail ? 'email' : 'text'} inputMode={vm.porEmail ? 'email' : undefined} autoComplete="username" autoCapitalize="none"
            placeholder={vm.porEmail ? 'seu e-mail principal' : 'o mesmo do nads'} value={vm.login} onChange={e => vm.setLogin(e.target.value)} />
          <label className="appx-rotulo" htmlFor="appx-senha">Senha</label>
          <input id="appx-senha" className="appx-campo" type="password" autoComplete="current-password" value={vm.senha} onChange={e => vm.setSenha(e.target.value)} />
          {vm.erro && <p className="appx-erro" role="alert">{vm.erro}</p>}
          <button className="appx-botao-grande" type="submit" disabled={!vm.podeEntrar}>{vm.entrando ? 'Entrando…' : 'Entrar'}</button>
          <p className="appx-rodape">{vm.porEmail ? 'Entre com o seu e-mail principal e a senha de sempre.' : 'Use o mesmo nome e a mesma senha do nads.'}</p>
        </form>
      )}
      <p className="appx-rodape">versão {VERSAO_SISTEMA}</p>
    </div>
  );
}
