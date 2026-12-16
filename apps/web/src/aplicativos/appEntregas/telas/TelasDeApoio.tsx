// As telas de apoio do app do Entregas (02/12/2026: "continua melhorando o resto do app"), no desenho do app e sobre os
// ViewModels do nads: Assinar no celular do cliente (o QR, copiar e WhatsApp), Ler guia (a câmera, focar e ler, lanterna,
// trocar câmera), a Meta do mês, Sem entrega há tempo, o Link do cliente (criar, mandar, copiar, trocar quando vazou),
// Aglutinar com outra empresa e o texto para copiar.
import type { entregas } from '@nads/core';
import { BotaoAcao, Icone, LogoWhatsApp } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import type { JanelaDaEntrega } from '../../tarefas/telas/entregas/contextoDasJanelas';
import { useAglutinar, useLinkDoCliente } from '../../tarefas/telas/entregas/useJanelasDoCliente';
import { useAssinarNoCelular, useJanelaDaMeta, useJanelaParaCopiar, useJanelaSemEntrega, useLerGuia } from '../../tarefas/telas/entregas/useJanelasPequenas';
import { useQr } from '../../tarefas/telas/entregas/useQr';
import { vibrar } from '../dados/aparelho';
import { Busca } from './pecas';
import { TelaCheia } from './TelaDaEntrega';

type Entrega = ReturnType<typeof entregas.entregaDoDocumento>;

export function AssinarNoCelularNoCelular({ entrega }: { entrega: Entrega }) {
  const vm = useAssinarNoCelular(entrega);
  const qr = useQr(vm.link, 240);
  return (
    <TelaCheia titulo="Assinar no celular do cliente" sub={vm.nome} voltar={vm.voltar}>
      <section className="appx-secao appx-centro">
        <p className="appx-passo">O cliente aponta a câmera do celular dele para o código e assina na tela dele.</p>
        <div className="appx-qr-caixa">{qr ? <img src={qr} alt="QR do link para o cliente assinar" width={240} height={240} /> : <span className="appx-suave">Preparando o link…</span>}</div>
        <p className="appx-dica"><span className="appx-ao-vivo" aria-hidden="true" />{vm.status}</p>
      </section>
      <div className="appx-dia-extras">
        <button type="button" className="appx-botao-claro" disabled={!vm.link} onClick={() => void vm.copiar()}><Icone nome="copiar" />Copiar link</button>
        <button type="button" className="appx-botao-claro" disabled={!vm.link} onClick={vm.whatsapp}><span className="appx-logo-whats"><LogoWhatsApp /></span>WhatsApp</button>
      </div>
      <p className="appx-rodape">O link vale uma vez só e expira em 2 horas. Quando o cliente assinar, a entrega volta já com a assinatura.</p>
    </TelaCheia>
  );
}

export function LerGuiaNoCelular() {
  const video = useRef<HTMLVideoElement>(null);
  const vm = useLerGuia(video);
  return (
    <div className="appx-tela appx-tela-escura" role="dialog" aria-modal="true" aria-label="Ler guia">
      <header className="appx-tela-topo">
        <button type="button" className="appx-botao-redondo" aria-label="Voltar" onClick={vm.fechar}><Icone nome="chevronLeft" /></button>
        <div className="appx-tela-titulo"><h2>Ler guia</h2><p>Aponte para o código de barras ou o QR do Pix</p></div>
        {vm.podeTrocar && <button type="button" className="appx-botao-redondo" aria-label="Trocar câmera" onClick={vm.trocar}><Icone nome="girar" /></button>}
      </header>
      <div className="appx-leitor">
        <video ref={video} playsInline muted onClick={vm.tocarVideo} />
        <span className="appx-leitor-mira" aria-hidden="true" />
        <p className="appx-leitor-status">{vm.status}</p>
      </div>
      <footer className="appx-tela-pe">
        {vm.lanterna !== null && <button type="button" className={'appx-botao-redondo grande' + (vm.lanterna ? ' aceso' : '')} aria-pressed={vm.lanterna} onClick={vm.alternarLanterna}><Icone nome="zap" /><small>Lanterna</small></button>}
        <button type="button" className="appx-botao-grande" onClick={() => { vibrar('leve'); vm.lerDaFoto(); }}><Icone nome="camera" />Focar e ler</button>
      </footer>
      {vm.diag && <p className="appx-rodape">{vm.diag}</p>}
    </div>
  );
}

export function MetaNoCelular() {
  const vm = useJanelaDaMeta();
  return (
    <TelaCheia titulo="Meta do mês" voltar={vm.fechar}
      pe={<BotaoAcao className="appx-botao-grande" carregando={vm.salvando} textoCarregando="Salvando…" onClick={() => { vibrar('leve'); void vm.salvar(); }}><Icone nome="check" />Salvar meta</BotaoAcao>}>
      <section className="appx-secao appx-centro">
        <label className="appx-rotulo" htmlFor="appx-meta">Entregas por pessoa no mês</label>
        <input id="appx-meta" className="appx-campo appx-numero-grande" type="text" inputMode="numeric" value={vm.valor} onChange={e => vm.setValor(e.target.value.replace(/\D/g, ''))} placeholder="40" autoFocus
          onKeyDown={e => { if (e.key === 'Enter') void vm.salvar(); }} />
        <p className="appx-suave">Deixe vazio ou zero para não mostrar meta nenhuma.</p>
      </section>
    </TelaCheia>
  );
}

export function SemEntregaNoCelular({ ids }: { ids: string[] }) {
  const vm = useJanelaSemEntrega(ids);
  return (
    <TelaCheia titulo="Sem entrega há tempo" sub={vm.lista.length + (vm.lista.length === 1 ? ' cliente ativo' : ' clientes ativos') + ' sem entrega nas últimas 3 competências'} voltar={vm.fechar}>
      <ul className="appx-cartao appx-lista-cartao">
        {vm.lista.map(c => <li key={c.id}><button type="button" onClick={() => vm.abrir(c.id)}>
          <span className="appx-feita-icone falha"><Icone nome="clock" /></span>
          <span className="appx-linha-texto"><b>{c.nome}</b></span><Icone nome="chevronRight" />
        </button></li>)}
      </ul>
    </TelaCheia>
  );
}

export function LinkDoClienteNoCelular({ clienteId }: { clienteId: string }) {
  const vm = useLinkDoCliente(clienteId);
  const qr = useQr(vm.link, 220);
  const [trocar, setTrocar] = useState(false);
  return (
    <TelaCheia titulo="Link do cliente" sub={vm.rotulo} voltar={vm.fechar}
      pe={vm.tem ? <button type="button" className="appx-botao-grande appx-whats" onClick={() => { vibrar('leve'); vm.whatsapp(); }}><span className="appx-logo-whats"><LogoWhatsApp /></span>Mandar no WhatsApp</button>
        : vm.admin ? <BotaoAcao className="appx-botao-grande" carregando={vm.criando} textoCarregando="Criando…" onClick={() => void vm.criar(false)}><Icone nome="link" />Criar o link</BotaoAcao> : undefined}>
      {vm.avisoDoGrupo && <p className="appx-dica"><Icone nome="ajuda" />{vm.avisoDoGrupo}</p>}
      {vm.tem ? (
        <>
          <section className="appx-secao appx-centro">
            <div className="appx-qr-caixa">{qr && <img src={qr} alt="QR do link do cliente" width={220} height={220} />}</div>
            {vm.grupo && <p className="appx-suave">{vm.grupo}</p>}
            {vm.visto && <p className="appx-suave">{vm.visto}</p>}
          </section>
          <div className="appx-dia-extras">
            <button type="button" className="appx-botao-claro" onClick={() => void vm.copiar()}><Icone nome="copiar" />Copiar link</button>
            <button type="button" className="appx-botao-claro" onClick={vm.verComoOCliente}><Icone nome="olho" />Ver como o cliente</button>
          </div>
          {vm.admin && (
            <section className="appx-secao">
              <button type="button" className="appx-link" aria-expanded={trocar} onClick={() => setTrocar(t => !t)}><Icone nome="alert" />O link vazou?</button>
              {trocar && <>
                <p className="appx-suave">Trocar gera um link novo e o antigo para de funcionar na hora. O cliente precisa receber o novo.</p>
                <button type="button" className="appx-botao-claro appx-perigo" disabled={vm.criando} onClick={() => void vm.criar(true)}><Icone nome="girar" />Trocar o link</button>
              </>}
            </section>
          )}
        </>
      ) : <p className="appx-dica"><Icone nome="link" />{vm.admin ? 'Este cliente ainda não tem link.' : 'Este cliente ainda não tem link. Só admin cria o link.'}</p>}
    </TelaCheia>
  );
}

export function AglutinarNoCelular({ clienteId, voltar }: { clienteId: string; voltar: JanelaDaEntrega | null }) {
  const vm = useAglutinar(clienteId, voltar);
  return (
    <TelaCheia titulo="Aglutinar com outra empresa" sub={vm.rotulo} voltar={vm.fechar}>
      <p className="appx-dica"><Icone nome="predio" />Empresas no mesmo endereço viram uma parada só na rota: um "Entregar" para todas.</p>
      {vm.ancora && (
        <section className="appx-secao">
          <h3>Aglutinado com</h3>
          <b>{vm.ancora}</b>
          <button type="button" className="appx-botao-claro appx-perigo" disabled={vm.gravando} onClick={() => void vm.desfazer()}><Icone nome="x" />Desfazer aglutinação</button>
        </section>
      )}
      {!vm.ancora && vm.seguidores.length > 0 && <p className="appx-dica"><Icone nome="ajuda" /><span><b>É a referência de:</b> {vm.seguidores.join(', ')}. Para desfazer, abra a ficha de um deles.</span></p>}
      <section className="appx-secao">
        <h3>{vm.ancora ? 'Trocar para outra empresa' : 'Buscar a outra empresa'}</h3>
        <Busca valor={vm.busca} mudar={vm.setBusca} dica="Nome, código ou CNPJ" rotulo="Outra empresa" />
        {vm.achados.length > 0 && (
          <ul className="appx-cartao appx-lista-cartao">{vm.achados.map(a => (
            <li key={a.c.id}><button type="button" disabled={vm.gravando} onClick={() => { vibrar('leve'); void vm.aglutinarCom(a.c); }}>
              <span className="appx-linha-texto"><b>{a.nome}</b><small>{a.sub}</small></span><Icone nome="chevronRight" />
            </button></li>
          ))}</ul>
        )}
        {vm.status && <p className="appx-suave">{vm.status}</p>}
      </section>
    </TelaCheia>
  );
}

export function ParaCopiarNoCelular({ titulo, texto }: { titulo: string; texto: string }) {
  const vm = useJanelaParaCopiar();
  const campo = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { campo.current?.focus(); campo.current?.select(); }, []);
  return (
    <TelaCheia titulo={titulo} voltar={vm.fechar}>
      <p className="appx-dica"><Icone nome="copiar" />Toque e segure no texto para copiar.</p>
      <textarea ref={campo} className="appx-campo" rows={14} readOnly value={texto} aria-label={titulo} />
    </TelaCheia>
  );
}
