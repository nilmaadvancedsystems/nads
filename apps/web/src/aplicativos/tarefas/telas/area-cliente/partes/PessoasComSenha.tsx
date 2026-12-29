// O bloco "Pessoas com senha" na janela da empresa (18/11/2026; o dono: "a area de cliente vai ter senha de acesso", "Uma
// por pessoa"): a lista de quem entra com e-mail e senha, o cadastro de uma pessoa nova e a chave "Exigir senha" do link.
import { Icone } from '@nads/ui';
import type { usePessoasComSenha } from '../usePessoasComSenha';

export function PessoasComSenha({ vm }: { vm: ReturnType<typeof usePessoasComSenha> }) {
  if (!vm.mostra) return null;
  return (
    <section className="card ac-bloco">
      <div className="card-head">
        <h3>Pessoas com senha</h3>
        {vm.exigeSenha ? <span className="badge badge-ok">Exige senha</span> : <span className="badge badge-neutral">Abre sem senha</span>}
      </div>
      <div className="ac-bloco-corpo">
        <p className="fraco">Cadastrou, a pessoa recebe um e-mail para criar a própria senha. Se ela preferir, você cria a senha por aqui. Com o WhatsApp dela, a Sona sabe quem está falando.</p>
        {vm.erroDaLista && <p className="fraco">{vm.erroDaLista}</p>}
        {vm.carregando ? <p className="fraco">Procurando as pessoas…</p> : vm.pessoas.length ? (
          <ul className="ac-pessoas">
            {vm.pessoas.map(p => (
              <li key={p.id}>
                <span className="ac-pessoa-quem"><b>{p.nome}</b><span className="fraco">{p.email}{p.telefone && ' · ' + p.telefone}</span>{p.erro && <span className="fraco">{p.erro}</span>}</span>
                <span className={'badge badge-' + p.tom}>{p.situacao}</span>
                {vm.podeMexer && p.pronta && <button type="button" className="btn btn-sm" disabled={!!vm.mandando} onClick={() => vm.mandarEmail(p.id, p.email)}>{vm.mandando === p.id ? 'Mandando…' : 'Mandar e-mail'}</button>}
                {vm.podeMexer && p.pronta && <button type="button" className="btn btn-sm btn-outline" aria-expanded={p.criando} onClick={() => vm.abrirSenha(p.id)}>Criar senha</button>}
                {vm.podeMexer && <button type="button" className="btn btn-sm btn-outline" aria-expanded={p.comNumero} onClick={() => vm.abrirNumero(p.id, p.telefone)}>{p.telefone ? 'Trocar número' : 'Pôr número'}</button>}
                {vm.podeMexer && <button type="button" className="btn btn-sm btn-outline" onClick={() => vm.tirar(p.id, p.nome)}>Tirar</button>}
                {p.criando && (
                  <form className="ac-pessoa-senha" onSubmit={e => { e.preventDefault(); vm.salvarSenha(p.nome); }}>
                    <input type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} autoFocus placeholder="Senha nova: 8 ou mais, com letras e números" aria-label={'Senha nova de ' + p.nome} value={vm.senhaNova} onChange={e => vm.mudarSenhaNova(e.target.value)} />
                    <button type="submit" className="btn btn-sm" disabled={vm.salvandoSenha}>{vm.salvandoSenha ? 'Salvando…' : 'Salvar'}</button>
                    {vm.erroDaSenha && <span className="fraco" role="alert">{vm.erroDaSenha}</span>}
                  </form>
                )}
                {p.comNumero && (
                  <form className="ac-pessoa-senha" onSubmit={e => { e.preventDefault(); vm.salvarNumero(); }}>
                    <input type="tel" autoComplete="off" autoFocus placeholder="WhatsApp com DDD" aria-label={'WhatsApp de ' + p.nome} value={vm.numeroNovo} onChange={e => vm.mudarNumeroNovo(e.target.value)} />
                    <button type="submit" className="btn btn-sm" disabled={vm.salvandoNumero}>{vm.salvandoNumero ? 'Salvando…' : 'Salvar'}</button>
                    {vm.erroDoNumero && <span className="fraco" role="alert">{vm.erroDoNumero}</span>}
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="fraco">Ninguém ainda. Enquanto não houver ninguém e a chave estiver desligada, o link abre sem senha, como sempre.</p>}
        {vm.podeMexer && (
          <>
            <div className="ac-pessoa-nova">
              <input type="text" placeholder="Nome" aria-label="Nome da pessoa" value={vm.nome} onChange={e => vm.mudarNome(e.target.value)} />
              <input type="email" placeholder="E-mail" aria-label="E-mail da pessoa" value={vm.email} onChange={e => vm.mudarEmail(e.target.value)} />
              <input type="tel" placeholder="WhatsApp (opcional)" aria-label="WhatsApp da pessoa" value={vm.telefone} onChange={e => vm.mudarTelefone(e.target.value)} />
              <button type="button" className="btn btn-sm" disabled={vm.gravando} onClick={vm.adicionar}><Icone nome="plus" width={16} height={16} />Dar acesso</button>
            </div>
            {vm.erro && <p className="fraco" role="alert">{vm.erro}</p>}
            <label className="ac-exige-senha">
              <input type="checkbox" checked={vm.exigeSenha} disabled={!vm.senhaCarregada || (!vm.exigeSenha && !vm.podeExigir)} onChange={e => vm.mudarSenha(e.target.checked)} />
              <span><b>Exigir senha</b><span className="fraco"> · {vm.exigeSenha ? 'o link sozinho não abre mais; só quem está na lista entra.' : vm.podeExigir ? 'liga quando todos da empresa já tiverem senha.' : 'precisa de pelo menos uma pessoa que já pode entrar.'}</span></span>
            </label>
          </>
        )}
      </div>
    </section>
  );
}
