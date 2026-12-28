// O Fale com o escritório (28/12/2026): escrever e mandar, com o assunto a um toque; ao lado, o telefone, o e-mail, o
// horário e o endereço; embaixo, os setores. Só desenha: o estado vem de useContato.ts.
import { Icone, LogoGmail } from '@nads/ui';
import { useRef } from 'react';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { MarcaDaTela } from '../partes/MarcaDaTela';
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
      <div className="cli-fo">
        <section className="card cli-fo-escrever">
          <h2>O que você precisa?</h2>
          <div className="cli-fo-assuntos" role="group" aria-label="Assunto">
            {vm.assuntos.map(a => (
              <button key={a.titulo} type="button" className={'cli-fo-assunto' + (a.ativo ? ' ativo' : '')} aria-pressed={a.ativo}
                onClick={() => { vm.escolherAssunto(a.titulo); campo.current?.focus(); }}>{a.titulo}</button>
            ))}
          </div>
          <textarea ref={campo} value={vm.texto} onChange={e => vm.mudarTexto(e.target.value)} maxLength={2000} placeholder="Escreva sua mensagem…" aria-label="Mensagem para o escritório" />
          {vm.erro && <p className="cli-fo-erro" role="alert">{vm.erro}</p>}
          <div className="cli-fo-pe">
            <button type="button" className="btn" disabled={vm.enviando} onClick={vm.enviarPorAqui} title="A resposta chega em Solicitações"><Icone nome="aviao" width={16} height={16} />{vm.enviando ? 'Enviando…' : 'Enviar por aqui'}</button>
            {whats && <button type="button" className="btn cli-sc-whats" onClick={() => whats(vm.mensagem)}><span className="cli-fo-logo" aria-hidden="true"><WhatsAppContorno /></span>Enviar pelo WhatsApp</button>}
          </div>
        </section>

        <aside className="card cli-fo-dados" aria-label="Dados do escritório">
          <dl>
            {vm.whatsapp && <div><dt>WhatsApp</dt><dd>{vm.whatsapp}</dd></div>}
            {vm.email && <div><dt>E-mail</dt><dd><a href={'mailto:' + vm.email}>{vm.email}</a></dd></div>}
            {vm.onde.horarios.map(h => <div key={h.dias}><dt>{h.dias}</dt><dd>{h.horas}</dd></div>)}
            <div><dt>Endereço</dt><dd>{vm.onde.rua}<br />{vm.onde.cidade}<br /><a href={vm.onde.mapa} target="_blank" rel="noreferrer">Ver no mapa</a></dd></div>
          </dl>
        </aside>

        {vm.setores.length > 0 && (
          <section className="card cli-fo-setores">
            <h2>Setores</h2>
            <ul>
              {vm.setores.map(s => (
                <li key={s.nome}>
                  <span><b>{s.nome}</b>{s.cuida && <span className="hint">{s.cuida}</span>}</span>
                  {whats && <button type="button" className="icon-btn" onClick={() => whats(s.mensagem)} title={'WhatsApp ' + vm.whatsapp} aria-label={'WhatsApp do ' + s.nome}><span className="cli-fo-logo"><WhatsAppContorno /></span></button>}
                  {s.email && <a className="icon-btn" href={'mailto:' + s.email} title={s.email} aria-label={'E-mail do ' + s.nome}><span className="cli-fo-logo"><LogoGmail /></span></a>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
