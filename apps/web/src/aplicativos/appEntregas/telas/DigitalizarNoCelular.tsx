// O Digitalizar do app (23/12/2026): o office boy fotografa as guias, uma folha por foto. Cada folha aparece com a miniatura
// e o que o app leu (o cliente, o documento, o valor e o mês), para conferir e corrigir; embaixo, o que vai ser enviado (um
// PDF por cliente e mês) e "Pôr na rota". O botão "Enviar" fica preso embaixo, acima das abas; "Fotografar" abre a câmera.
import { BotaoAcao, Icone } from '@nads/ui';
import { Busca } from './pecas';
import { useDigitalizarNoCelular } from './useDigitalizarNoCelular';

type Vm = ReturnType<typeof useDigitalizarNoCelular>;

export function DigitalizarNoCelular() {
  const vm = useDigitalizarNoCelular();
  if (vm.escolhendo) return <EscolherCliente vm={vm} />;
  return (
    <div className="appx-pagina appx-com-acao">
      <section className="appx-secao">
        <h3>Digitalizar guias{vm.quantas > 0 && <span className="appx-total">{vm.quantas} {vm.quantas === 1 ? 'folha' : 'folhas'}</span>}</h3>
        <label className={'appx-botao-claro largo' + (vm.cheio || vm.enviando ? ' appx-desligado' : '')}>
          <Icone nome="camera" />{vm.vazio ? 'Fotografar a primeira folha' : 'Fotografar outra folha'}
          <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={vm.cheio || !!vm.enviando}
            onChange={e => { const l = Array.from(e.target.files || []); e.target.value = ''; if (l.length) vm.fotografar(l); }} />
        </label>
        {vm.vazio && <p className="appx-suave">Uma folha por foto, inteira e sem sombra. O app acha o cliente pelo CNPJ da guia e manda o PDF para a pasta dele no Drive.</p>}
      </section>

      {!vm.vazio && (
        <ul className="appx-folhas">
          {vm.folhas.map(f => (
            <li key={f.id} className="appx-cartao appx-folha">
              <a className="appx-folha-foto" href={f.url} target="_blank" rel="noreferrer" aria-label={'Ver a folha ' + f.numero}><img src={f.url} alt="" /><span>{f.numero}</span></a>
              <div className="appx-folha-dados">
                {f.lendo ? <p className="appx-suave" role="status">Lendo a folha…</p> : (
                  <button type="button" className={'appx-folha-cliente' + (f.cliente ? '' : ' falta')} onClick={() => vm.abrirClientes(f.id)}>
                    <span>{f.cliente || 'Escolher o cliente'}</span><Icone nome="chevronRight" />
                  </button>
                )}
                <div className="appx-folha-linha">
                  <select className="appx-campo" aria-label="Documento" value={f.tipo} onChange={e => vm.mudarTipo(f.id, e.target.value)}>
                    <option value="">Documento</option>
                    {vm.tipos.map(t => <option key={t.chave} value={t.chave}>{t.rotulo}</option>)}
                  </select>
                  {f.pedeValor && <input className="appx-campo" type="text" inputMode="decimal" placeholder="Valor" aria-label="Valor" value={f.valor} onChange={e => vm.mudarValor(f.id, e.target.value)} />}
                </div>
                <div className="appx-folha-linha">
                  <input className="appx-campo" type="month" aria-label="Competência" value={f.competencia} onChange={e => vm.mudarCompetencia(f.id, e.target.value)} />
                  <button type="button" className="appx-botao-redondo perigo" aria-label={'Tirar a folha ' + f.numero} disabled={!!vm.enviando} onClick={() => vm.tirar(f.id)}><Icone nome="lixeira" /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {!vm.vazio && (
        <section className="appx-secao">
          <h3>O que vai</h3>
          <ul className="appx-cartao appx-lista-cartao">
            {vm.resumo.map(g => (
              <li key={g.chave}><div className="appx-linha-estatica">
                <span className={'appx-feita-icone' + (g.semCliente ? ' falha' : ' neutro')}><Icone nome={g.semCliente ? 'alert' : 'pasta'} /></span>
                <span className="appx-linha-texto"><b>{g.cliente}</b><small>{g.texto}{g.semCliente ? ' · o arquivamento decide a pasta' : ''}</small></span>
              </div></li>
            ))}
          </ul>
          <label className="appx-folha-rota">
            <input type="checkbox" checked={vm.porNaRota} onChange={vm.alternarRota} />
            <span><b>Pôr na rota</b><small>{vm.porNaRota ? (vm.paradas ? vm.paradas + (vm.paradas === 1 ? ' parada' : ' paradas') + ' com o que foi lido' : 'falta o cliente e o documento das folhas') : 'só guarda no Drive'}</small></span>
          </label>
        </section>
      )}

      {!vm.vazio && (
        <div className="appx-acao-fixa">
          <BotaoAcao type="button" className="appx-botao-grande" disabled={!vm.podeEnviar} carregando={!!vm.enviando} textoCarregando={vm.enviando} onClick={vm.enviar}>
            <Icone nome="upload" />{vm.rotuloDoBotao}
          </BotaoAcao>
        </div>
      )}
    </div>
  );
}

/** A escolha do cliente de uma folha: a busca e a lista (o toque escolhe). */
function EscolherCliente({ vm }: { vm: Vm }) {
  return (
    <div className="appx-pagina">
      <section className="appx-secao">
        <h3>De quem é a folha?</h3>
        <Busca valor={vm.busca} mudar={vm.setBusca} dica="Nome, código ou CNPJ" rotulo="Cliente" />
        <ul className="appx-cartao appx-lista-cartao">
          {vm.achados.map(c => (
            <li key={c.id}><button type="button" onClick={() => vm.escolherCliente(c.id)}>
              <span className="appx-avatar" aria-hidden="true">{c.codigoOrigem || '—'}</span>
              <span className="appx-linha-texto"><b>{c.nome}</b>{c.documento && <small>{c.documento}</small>}</span>
            </button></li>
          ))}
          <li><button type="button" onClick={() => vm.escolherCliente(null)}>
            <span className="appx-feita-icone neutro"><Icone nome="x" /></span>
            <span className="appx-linha-texto"><b>Sem cliente</b><small>o arquivamento decide a pasta</small></span>
          </button></li>
        </ul>
        <button type="button" className="appx-botao-claro largo" onClick={vm.fecharClientes}>Voltar</button>
      </section>
    </div>
  );
}
