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
          <h2 className={'cli-fo-situacao' + (vm.situacao.aberto ? ' aberto' : '')}><i aria-hidden="true" />{vm.situacao.titulo}{vm.situacao.depois && <span>{vm.situacao.depois}</span>}</h2>
          <ul className="cli-fo-meios">
            {vm.whatsapp && (
              <li>
                <button type="button" className="cli-fo-meio" onClick={() => whats?.()} title="Abrir a conversa"><span className="cli-fo-meio-ico" aria-hidden="true"><WhatsAppContorno /></span><span><b>{vm.whatsapp}</b><small>WhatsApp</small></span></button>
                <button type="button" className="icon-btn" onClick={vm.copiarWhatsapp} title="Copiar o número" aria-label="Copiar o número do WhatsApp"><Icone nome="copiar" width={16} height={16} /></button>
              </li>
            )}
            {vm.email && (
              <li>
                <a className="cli-fo-meio" href={'mailto:' + vm.email} title="Escrever um e-mail"><span className="cli-fo-meio-ico" aria-hidden="true"><LogoGmail /></span><span><b>{vm.email}</b><small>E-mail</small></span></a>
                <button type="button" className="icon-btn" onClick={vm.copiarEmail} title="Copiar o e-mail" aria-label="Copiar o e-mail"><Icone nome="copiar" width={16} height={16} /></button>
              </li>
            )}
            <li>
              <a className="cli-fo-meio" href={vm.onde.mapa} target="_blank" rel="noreferrer" title="Ver no mapa"><span className="cli-fo-meio-ico" aria-hidden="true"><Icone nome="mapaPin" width={20} height={20} /></span><span><b>{vm.onde.rua}</b><small>{vm.onde.cidade}</small></span></a>
              <button type="button" className="icon-btn" onClick={vm.copiarEndereco} title="Copiar o endereço" aria-label="Copiar o endereço"><Icone nome="copiar" width={16} height={16} /></button>
            </li>
          </ul>
          <dl>
            {vm.horarios.map(h => <div key={h.dias} className={h.hoje ? 'hoje' : undefined}><dt>{h.dias}</dt><dd>{h.horas}</dd></div>)}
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
