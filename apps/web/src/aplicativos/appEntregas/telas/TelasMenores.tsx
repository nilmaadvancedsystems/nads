// As telas menores do app do Entregas (02/12/2026, no desenho do app, sobre os ViewModels do nads): a entrega feita (os
// documentos, a assinatura e a foto, quem recebeu, quem entregou, quando e onde; Enviar comprovante e Excluir), Corrigir
// localização ("Estou no local agora", o mesmo lugar de outro cliente e a região) e "Não esqueça de falar com o cliente" (os
// lembretes depois de entregar: Falei / Deixar pra próxima e um lembrete novo). No app, sem o que imprime ou baixa arquivo
// (Imprimir, Salvar assinatura ou foto, Baixar a guia): o Android não faz isso do jeito do navegador.
import type { entregas } from '@nads/core';
import { BotaoAcao, Esqueleto, Icone, LogoWhatsApp } from '@nads/ui';
import type { JanelaDaEntrega } from '../../tarefas/telas/entregas/contextoDasJanelas';
import { useCorrigirLocal, useJanelaDaEntrega } from '../../tarefas/telas/entregas/useJanelasDoCliente';
import { useJanelaDosLembretes } from '../../tarefas/telas/entregas/useJanelasPequenas';
import { abrirFora, ehApp, vibrar } from '../dados/aparelho';
import { TelaCheia } from './TelaDaEntrega';

type Entrega = ReturnType<typeof entregas.entregaDoDocumento>;

export function EntregaFeitaNoCelular({ entrega, nome, clienteId, voltar }: { entrega: Entrega; nome: string; clienteId: string | null; voltar: JanelaDaEntrega | null }) {
  const vm = useJanelaDaEntrega(entrega, nome, clienteId, voltar);
  const noApp = ehApp();
  return (
    <TelaCheia titulo={vm.nome} sub={vm.competencia} voltar={vm.fechar}
      acao={vm.podeExcluir ? <button type="button" className="appx-botao-redondo perigo" aria-label="Excluir entrega" onClick={() => void vm.excluir()}><Icone nome="lixeira" /></button> : undefined}
      pe={vm.podeEnviarComprovante ? (
        <button type="button" className="appx-botao-grande appx-whats" onClick={() => { vibrar('leve'); void vm.enviarComprovante(); }}><span className="appx-logo-whats"><LogoWhatsApp /></span>Enviar comprovante</button>
      ) : undefined}>
      <section className="appx-secao">
        <h3>Documentos</h3>
        <div className="appx-chips">{vm.fichas.map((f, i) => <span key={i} className="appx-ficha">{f}</span>)}</div>
      </section>
      {vm.falha && <p className="appx-erro"><Icone nome="alert" />Não entregue: {vm.falha}</p>}
      {vm.semComprovante && <p className="appx-dica"><Icone nome="ajuda" /><span><b>Sem comprovante.</b> {vm.semComprovante}</span></p>}
      {vm.localDivergente && <p className="appx-dica"><Icone nome="mapaPin" />{vm.localDivergente}</p>}

      <section className="appx-secao">
        <h3>Comprovante</h3>
        {!vm.anexos ? <Esqueleto linhas={2} /> : (
          <>
            {vm.anexos.assinatura && <figure className="appx-comprovante"><img src={vm.anexos.assinatura} alt="Assinatura de recebimento" /><figcaption>Assinatura</figcaption>
              {!noApp && <button type="button" className="appx-link" onClick={() => vm.salvar('assinatura')}><Icone nome="download" />Salvar</button>}</figure>}
            {vm.anexos.foto && <figure className="appx-comprovante"><img src={vm.anexos.foto} alt="Foto da entrega" /><figcaption>Foto</figcaption>
              {!noApp && <button type="button" className="appx-link" onClick={() => vm.salvar('foto')}><Icone nome="download" />Salvar</button>}</figure>}
            {!vm.anexos.assinatura && !vm.anexos.foto && !vm.guias.length && <p className="appx-suave">Sem comprovante anexado.</p>}
            {vm.guias.map(g => (g.pdf && !noApp
              ? <button key={g.tipo} type="button" className="appx-botao-claro" onClick={() => vm.baixarGuia(g)}><Icone nome="fileDown" />Baixar {g.nome || 'guia.pdf'}</button>
              : <p key={g.tipo} className="appx-suave"><Icone nome="arquivo" /> {g.nome || 'guia'} — na pasta do cliente no Drive</p>))}
          </>
        )}
      </section>

      <section className="appx-cartao appx-lista-cartao">
        <dl className="appx-dados">
          {vm.dados.map(([r, v]) => <div key={r}><dt>{r}</dt><dd>{v}</dd></div>)}
        </dl>
      </section>
      {vm.mapa
        ? <button type="button" className="appx-botao-claro" onClick={() => abrirFora(vm.mapa)}><Icone nome="mapaPin" />Ver no mapa onde foi entregue</button>
        : <p className="appx-lugar"><Icone nome="mapaPin" />Localização não capturada</p>}
      {!noApp && <button type="button" className="appx-botao-claro" onClick={() => void vm.imprimir()}><Icone nome="printer" />Imprimir</button>}
    </TelaCheia>
  );
}

export function CorrigirLocalNoCelular({ clienteId, voltar }: { clienteId: string; voltar: JanelaDaEntrega | null }) {
  const vm = useCorrigirLocal(clienteId, voltar);
  return (
    <TelaCheia titulo="Corrigir localização" sub={vm.rotulo} voltar={vm.fechar}
      pe={<BotaoAcao className="appx-botao-grande" carregando={vm.salvando} textoCarregando="Salvando…" onClick={() => { vibrar('leve'); void vm.salvar(); }}><Icone nome="check" />Salvar</BotaoAcao>}>
      <section className="appx-secao">
        <h3>Onde fica</h3>
        <button type="button" className="appx-botao-grande appx-botao-local" disabled={vm.pegando} onClick={() => { vibrar('leve'); vm.estouNoLocal(); }}>
          <Icone nome="mapaPin" />{vm.pegando ? 'Pegando o lugar…' : 'Estou no local agora'}
        </button>
        <span className="appx-rotulo">Ou: no mesmo lugar de outro cliente</span>
        <label className="appx-busca"><Icone nome="search" />
          <input type="search" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} placeholder="Busque pelo nome" autoComplete="off" aria-label="Mesmo local de outro cliente" />
        </label>
        {vm.achados.length > 0 && (
          <ul className="appx-cartao appx-lista-cartao">{vm.achados.map(a => (
            <li key={a.c.id}><button type="button" onClick={() => vm.mesmoLocalDe(a.c)}>
              <span className="appx-linha-texto"><b>{a.nome}</b><small>{a.sub}</small></span><Icone nome="chevronRight" />
            </button></li>
          ))}</ul>
        )}
        {vm.status && <p className="appx-dica"><Icone nome="mapaPin" />{vm.status}</p>}
      </section>
      <section className="appx-secao">
        <h3>Região da rota</h3>
        <div className="appx-chips" role="group" aria-label="Região da rota">
          {vm.zonas.map(z => <button key={z.valor} type="button" aria-pressed={vm.zona === z.valor} className={'appx-chip' + (vm.zona === z.valor ? ' ativa' : '')} onClick={() => vm.setZona(vm.zona === z.valor ? '' : z.valor)}>{z.rotulo}</button>)}
        </div>
      </section>
    </TelaCheia>
  );
}

export function LembretesNoCelular({ clientes }: { clientes: { id: string; nome: string }[] }) {
  const vm = useJanelaDosLembretes(clientes);
  return (
    <TelaCheia titulo="Não esqueça de falar com o cliente" sub={vm.principal} voltar={vm.fechar}
      pe={<BotaoAcao className="appx-botao-grande" carregando={vm.salvando} textoCarregando="Salvando…" onClick={() => { vibrar('sucesso'); void vm.pronto(); }}><Icone nome="check" />Pronto</BotaoAcao>}>
      <ul className="appx-marcaveis">
        {vm.itens.map(l => (
          <li key={l.id} className={'appx-lembrete-cartao' + (l.estado === 'falei' ? ' feito' : '')}>
            <div className="appx-lembrete-texto"><Icone nome="sino" /><span className="appx-linha-texto"><b>{l.texto}</b><small>{l.meta}</small></span></div>
            {l.estado === 'falei' ? <span className="appx-selo ok"><Icone nome="check" />Falei</span>
              : l.estado === 'depois' ? <span className="appx-selo">Fica pra próxima</span> : (
                <div className="appx-dia-extras">
                  <button type="button" className="appx-botao-grande" disabled={l.estado === 'gravando'} onClick={() => { vibrar('leve'); void vm.falei(l.id); }}><Icone nome="check" />Falei</button>
                  <button type="button" className="appx-botao-claro" onClick={() => vm.depois(l.id)}>Deixar pra próxima</button>
                </div>
              )}
          </li>
        ))}
      </ul>
      <section className="appx-secao">
        <h3><label htmlFor="appx-lembrete-novo">Lembrete pra próxima vez (opcional)</label></h3>
        <textarea id="appx-lembrete-novo" className="appx-campo" rows={2} maxLength={500} value={vm.novo} onChange={e => vm.setNovo(e.target.value)} placeholder="Ex.: o cliente pediu pra ligar antes" />
      </section>
    </TelaCheia>
  );
}
