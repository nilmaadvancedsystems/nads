// O bloco Consultoria pelo chat, na aba WhatsApp dos Ajustes da Central (23/12/2026, novidade consultoria-pelo-chat: só no modo
// desenvolvedor até o dono aprovar): liga e desliga a oferta e guarda o valor, a duração, o formato e o pagamento como ele
// escrever. A Sona lê de config/whatsapp › consultoria e nunca inventa: sem o valor, diz que a Nilma passa antes de marcar.
import { Confirmacao } from '../partes/Janela';
import { useConsultoriaPeloChat } from './useConsultoria';

export function ConsultoriaPeloChat({ por, pode }: { por: string; /** só quem já mexe na configuração do WhatsApp (o admin) */ pode: boolean }) {
  const c = useConsultoriaPeloChat(por, pode);
  if (!pode) return null;
  return (
    <section className="cr-secao" aria-label="Consultoria pelo chat">
      <div className="cr-wa-cabeca">
        <h2>Consultoria pelo chat</h2>
        {c.gravadoPor && <span className="cr-fraco cr-pequeno">Salvo por {c.gravadoPor}</span>}
      </div>
      <p className="cr-fraco cr-pequeno">Ligada, a Sona oferece a consultoria no menu e depois das dúvidas, pega o dia, o nome e a confirmação por escrito, e abre o atendimento com a Nilma.</p>
      {!c.carregada && !c.erro && <p className="cr-fraco cr-pequeno" role="status">Lendo a consultoria…</p>}
      {c.carregada && (
        <>
          <label className="cr-wa-chave">
            <span className="cr-wa-texto">
              <span className="cr-wa-nome">Oferecer a consultoria</span>
              <span className="cr-fraco cr-pequeno">{c.ativa ? 'A Sona oferece e marca pelo chat' : 'Desligada: quem pede vai direto para a Nilma'}</span>
            </span>
            <input type="checkbox" role="switch" className="cr-wa-switch" checked={c.ativa} onChange={c.trocar} aria-label="Oferecer a consultoria" />
          </label>
          <div className="cr-consultoria">
            {c.campos.map(f => (
              <label key={f.campo} className="cr-campo">
                <span>{f.rotulo}</span>
                <span className="cr-busca"><input aria-label={f.rotulo} autoComplete="off" maxLength={f.max} placeholder={f.encaixe} value={f.valor} onChange={e => c.escrever(f.campo, e.target.value)} /></span>
              </label>
            ))}
          </div>
          {c.semValor && <p className="cr-nota">Sem o valor, a Sona diz que a Nilma passa antes de marcar.</p>}
        </>
      )}
      {c.erro && !c.confirmar && <p className="cr-erro-linha" role="alert" style={{ marginTop: 8 }}>{c.erro}</p>}
      {c.mudancas.length > 0 && (
        <div className="cr-botoes">
          <button type="button" className="cr-botao" onClick={c.desfazer}>Desfazer</button>
          <button type="button" className="cr-botao primario" disabled={!c.pode} onClick={c.pedirGravar}>Salvar</button>
        </div>
      )}
      {c.confirmar && (
        <Confirmacao titulo={c.ligando ? 'Ligar a consultoria pelo chat?' : 'Salvar a consultoria pelo chat?'} rotuloSim={c.ligando ? 'Ligar' : 'Salvar'}
          perigo={false} enviando={c.gravando} erro={c.erro} aoConfirmar={c.gravar} aoCancelar={c.cancelar}
          texto={<>
            <ul>{c.mudancas.map(m => <li key={m}>{m}</li>)}</ul>
            {c.ligando && <p>A Sona passa a oferecer a consultoria aos clientes, com o que está escrito aqui.</p>}
          </>} />
      )}
    </section>
  );
}
