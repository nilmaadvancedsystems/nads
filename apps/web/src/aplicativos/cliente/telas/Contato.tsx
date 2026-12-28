// O Fale com o escritório (28/12/2026, pela janela de conversa da Intercom): a pergunta e a caixa de escrever são a tela, com o aberto
// ou fechado junto dela e o assunto a um toque; ao lado, numa coluna solta, os contatos, o horário e os setores. Só desenha: o
// estado vem de useContato.ts.
import { Icone, LogoGmail } from '@nads/ui';
import { useRef, type CSSProperties } from 'react';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { MarcaDaTela } from '../partes/MarcaDaTela';
import { LinhaDoQuadro, ListaDoQuadro, Quadro } from '../partes/Quadro';
import { WhatsAppContorno } from '../partes/WhatsAppContorno';
import type { DaCasca } from './useAreaCliente';
import { useContato, type DadosDoContato } from './useContato';
import './contato.css';

export function Contato(props: DaCasca & { contato: DadosDoContato; onWhatsapp?: (mensagem?: unknown) => void }) {
  const vm = useContato(props, props.contato);
  const campo = useRef<HTMLTextAreaElement>(null);
  const whats = props.onWhatsapp;
  return (
    <>
      <div className="cli-titulo">
        <div><MarcaDaTela /><h1 className="page-title">Fale com o escritório</h1><AjudaDaTela /></div>
      </div>
      <div className="cli-fo"><div className="cli-fo-grade">
        <Quadro className="cli-fo-escrever">
          <p className={'cli-fo-situacao' + (vm.situacao.aberto ? ' aberto' : '')}><i aria-hidden="true" /><b>{vm.situacao.titulo}</b>{vm.situacao.depois && <span>{vm.situacao.depois}</span>}</p>
          <h2>O que você precisa?</h2>
          <div className="cli-fo-assuntos" role="group" aria-label="Assunto">
            {vm.assuntos.map(a => (
              <button key={a.titulo} type="button" className={'cli-q-pilula cli-fo-assunto' + (a.ativo ? ' ativo' : '')} aria-pressed={a.ativo}
                onClick={() => { vm.escolherAssunto(a.titulo); campo.current?.focus(); }}>{a.titulo}</button>
            ))}
          </div>
          <div className="cli-fo-caixa">
            <textarea ref={campo} value={vm.texto} onChange={e => vm.mudarTexto(e.target.value)} maxLength={2000} placeholder="Escreva sua mensagem…" aria-label="Mensagem para o escritório" />
            {vm.erro && <p className="cli-fo-erro" role="alert">{vm.erro}</p>}
            <div className="cli-fo-pe">
              {whats && <button type="button" className="btn cli-q-pilula principal cli-sc-whats" onClick={() => whats(vm.mensagem)}><span className="cli-fo-logo" aria-hidden="true"><WhatsAppContorno /></span>Enviar pelo WhatsApp</button>}
              <button type="button" className={'btn cli-q-pilula' + (whats ? '' : ' principal')} disabled={vm.enviando} onClick={vm.enviarPorAqui} title="A resposta chega em Solicitações">{vm.enviando ? 'Enviando…' : 'Enviar por aqui'}</button>
            </div>
          </div>
        </Quadro>

        <aside className="cli-fo-dados" aria-label="Dados do escritório" style={{ '--linhas': vm.linhas } as CSSProperties}>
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

          {vm.setores.length > 0 && (
            <section className="cli-fo-setores">
              <h2>Setores</h2>
              <ListaDoQuadro>
                {vm.setores.map(s => (
                  <li key={s.nome}>
                    <div className="cli-q-linha"><span className="cli-q-nome"><b>{s.nome}</b>{s.cuida && <small>{s.cuida}</small>}</span></div>
                    {whats && <button type="button" className="icon-btn" onClick={() => whats(s.mensagem)} title={'WhatsApp do ' + s.nome} aria-label={'WhatsApp do ' + s.nome}><span className="cli-fo-logo"><WhatsAppContorno /></span></button>}
                    {s.email && <a className="icon-btn" href={'mailto:' + s.email} title={s.email} aria-label={'E-mail do ' + s.nome}><span className="cli-fo-logo"><LogoGmail /></span></a>}
                  </li>
                ))}
              </ListaDoQuadro>
            </section>
          )}
        </aside>
      </div></div>
    </>
  );
}
