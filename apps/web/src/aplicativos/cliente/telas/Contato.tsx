// O Fale com o escritório (28/12/2026, no jeito dos painéis do Início): o quadro da mensagem, com o assunto a um toque; o do
// escritório (aberto ou fechado, os meios de contato e o horário); e os setores. Só desenha: o estado vem de useContato.ts.
import { Icone, LogoGmail } from '@nads/ui';
import { useRef } from 'react';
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
      <div className="cli-fo cli-q-grade">
        <Quadro titulo="O que você precisa?" className="cli-fo-escrever">
          <div className="cli-fo-assuntos" role="group" aria-label="Assunto">
            {vm.assuntos.map(a => (
              <button key={a.titulo} type="button" className={'cli-q-pilula pequena cli-fo-assunto' + (a.ativo ? ' ativo' : '')} aria-pressed={a.ativo}
                onClick={() => { vm.escolherAssunto(a.titulo); campo.current?.focus(); }}>{a.titulo}</button>
            ))}
          </div>
          <textarea ref={campo} value={vm.texto} onChange={e => vm.mudarTexto(e.target.value)} maxLength={2000} placeholder="Escreva sua mensagem…" aria-label="Mensagem para o escritório" />
          {vm.erro && <p className="cli-fo-erro" role="alert">{vm.erro}</p>}
          <div className="cli-fo-pe">
            {whats && <button type="button" className="btn cli-q-pilula principal cli-sc-whats" onClick={() => whats(vm.mensagem)}><span className="cli-fo-logo" aria-hidden="true"><WhatsAppContorno /></span>Enviar pelo WhatsApp</button>}
            <button type="button" className={'btn cli-q-pilula' + (whats ? '' : ' principal')} disabled={vm.enviando} onClick={vm.enviarPorAqui} title="A resposta chega em Solicitações"><Icone nome="aviao" width={15} height={15} />{vm.enviando ? 'Enviando…' : 'Enviar por aqui'}</button>
          </div>
        </Quadro>

        <aside className="cli-fo-dados" aria-label="Dados do escritório">
          <Quadro titulo={<span className={'cli-fo-situacao' + (vm.situacao.aberto ? ' aberto' : '')}><i aria-hidden="true" />{vm.situacao.titulo}{vm.situacao.depois && <span>{vm.situacao.depois}</span>}</span>}>
            <ListaDoQuadro className="cli-fo-meios">
              {vm.whatsapp && (
                <li>
                  <button type="button" className="cli-q-linha" onClick={() => whats?.()} title="Abrir a conversa"><span className="cli-q-marca" aria-hidden="true"><span className="cli-fo-logo"><WhatsAppContorno /></span></span><span className="cli-q-nome"><b>{vm.whatsapp}</b><small>WhatsApp</small></span></button>
                  <button type="button" className="icon-btn" onClick={vm.copiarWhatsapp} title="Copiar o número" aria-label="Copiar o número do WhatsApp"><Icone nome="copiar" width={15} height={15} /></button>
                </li>
              )}
              {vm.email && (
                <li>
                  <a className="cli-q-linha" href={'mailto:' + vm.email} title="Escrever um e-mail"><span className="cli-q-marca" aria-hidden="true"><span className="cli-fo-logo"><LogoGmail /></span></span><span className="cli-q-nome"><b>{vm.email}</b><small>E-mail</small></span></a>
                  <button type="button" className="icon-btn" onClick={vm.copiarEmail} title="Copiar o e-mail" aria-label="Copiar o e-mail"><Icone nome="copiar" width={15} height={15} /></button>
                </li>
              )}
              <li>
                <a className="cli-q-linha" href={vm.onde.mapa} target="_blank" rel="noreferrer" title="Ver no mapa"><span className="cli-q-marca" aria-hidden="true"><Icone nome="mapaPin" width={16} height={16} /></span><span className="cli-q-nome"><b>{vm.onde.rua}</b><small>{vm.onde.cidade}</small></span></a>
                <button type="button" className="icon-btn" onClick={vm.copiarEndereco} title="Copiar o endereço" aria-label="Copiar o endereço"><Icone nome="copiar" width={15} height={15} /></button>
              </li>
            </ListaDoQuadro>
            <dl className="cli-fo-horario">
              {vm.horarios.map(h => <div key={h.dias} className={h.hoje ? 'hoje' : undefined}><dt>{h.dias}</dt><dd>{h.horas}</dd></div>)}
            </dl>
          </Quadro>
        </aside>

        {vm.setores.length > 0 && (
          <Quadro titulo="Setores" className="cli-fo-setores largo">
            <ListaDoQuadro>
              {vm.setores.map(s => (
                <LinhaDoQuadro key={s.nome} nome={s.nome} sub={s.cuida || undefined} valor={<>
                  {whats && <button type="button" className="icon-btn" onClick={() => whats(s.mensagem)} title={'WhatsApp ' + vm.whatsapp} aria-label={'WhatsApp do ' + s.nome}><span className="cli-fo-logo"><WhatsAppContorno /></span></button>}
                  {s.email && <a className="icon-btn" href={'mailto:' + s.email} title={s.email} aria-label={'E-mail do ' + s.nome}><span className="cli-fo-logo"><LogoGmail /></span></a>}
                </>} />
              ))}
            </ListaDoQuadro>
          </Quadro>
        )}
      </div>
    </>
  );
}
