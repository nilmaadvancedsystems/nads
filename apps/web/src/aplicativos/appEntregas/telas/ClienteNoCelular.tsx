// A página do cliente no app (02/12/2026): tela cheia — no topo quem é (a inicial, o nome, os selos) e Navegar, Ligar e
// WhatsApp num toque; as seções do nads em pílulas (Resumo, Entregas, Contatos, Documentos, Ações; Cadastro e Receita saíram
// do app a pedido do dono, 02/12/2026) e cada uma no desenho do app: os números em grade, os avisos, os lembretes (com o novo), as listas com fio de 1 px e as ações.
import { Esqueleto, Icone, LogoWhatsApp, Vazio } from '@nads/ui';
import type { ReactNode } from 'react';
import { TelaCheia } from './TelaDaEntrega';
import { tomDoApp, useClienteNoCelular } from './useClienteNoCelular';

/** As seções que o app não mostra (o dono, 02/12/2026: "pode remover isso"). */
const FORA_DO_APP = new Set(['cadastro', 'receita']);

type Tudo = ReturnType<typeof useClienteNoCelular>;
type Vm = Extract<Tudo['vm'], { grupos: unknown }>;

export function ClienteNoCelular({ clienteId, consulta, aba }: { clienteId: string; consulta: boolean; aba?: string }) {
  const t = useClienteNoCelular(clienteId, consulta, aba);
  const vm = t.vm;
  if (!vm.cliente) {
    return (
      <TelaCheia titulo="Cliente" voltar={vm.fechar}>
        {vm.carregando ? <Esqueleto linhas={5} /> : <Vazio icone="usuario" texto="Cliente não encontrado no cadastro do Entregas." />}
      </TelaCheia>
    );
  }
  return <Aberto t={t} vm={vm as Vm} />;
}

function Aberto({ t, vm }: { t: Tudo; vm: Vm }) {
  return (
    <TelaCheia titulo={vm.rotulo} sub={vm.subtitulo} voltar={vm.fechar}>
      <section className="appx-cliente-topo">
        <span className="appx-avatar grande" aria-hidden="true">{vm.iniciais}</span>
        {vm.selos.length > 0 && <span className="appx-chips">{vm.selos.map(s => <span key={s.texto} className={'appx-selo ' + tomDoApp(s.tom)} title={s.dica}>{s.pin && <Icone nome="mapaPin" />}{s.texto}</span>)}</span>}
        <div className="appx-cliente-acoes">
          <button type="button" className="appx-acao" disabled={!t.navegar} onClick={t.navegar || undefined}><Icone nome="mapaPin" /><span>Navegar</span></button>
          <button type="button" className="appx-acao" disabled={!t.ligar} onClick={t.ligar || undefined}><Icone nome="telefone" /><span>Ligar</span></button>
          <button type="button" className="appx-acao" disabled={vm.consulta || !vm.comWhats} onClick={() => vm.whatsapp()}><span className="appx-logo-whats"><LogoWhatsApp /></span><span>WhatsApp</span></button>
        </div>
      </section>

      <div className="appx-segmentos rolavel" role="tablist" aria-label="Seções do cliente">
        {vm.abas.filter(a => !FORA_DO_APP.has(a.id)).map(a => (
          <button key={a.id} type="button" role="tab" aria-selected={vm.aba === a.id} className={vm.aba === a.id ? 'ativa' : ''} onClick={() => vm.setAba(a.id)}>
            {a.rotulo}{a.n ? <span className="appx-conta">{a.n}</span> : null}
          </button>
        ))}
      </div>

      {vm.aba === 'resumo' && <Resumo vm={vm} />}
      {vm.aba === 'entregas' && <Entregas vm={vm} noApp={t.noApp} />}
      {vm.aba === 'contatos' && <Contatos vm={vm} />}
      {vm.aba === 'documentos' && <Documentos vm={vm} />}
      {vm.aba === 'acoes' && <Acoes vm={vm} noApp={t.noApp} />}
    </TelaCheia>
  );
}

function Bloco({ titulo, icone, children }: { titulo: string; icone: Parameters<typeof Icone>[0]['nome']; children: ReactNode }) {
  return (
    <section className="appx-cartao appx-lista-cartao">
      <h2><Icone nome={icone} />{titulo}</h2>
      {children}
    </section>
  );
}

/** Os dados (rótulo e valor), um por linha. */
function Dados({ linhas }: { linhas: [string, string][] }) {
  if (!linhas.length) return null;
  return (
    <dl className="appx-dados">
      {linhas.map(([r, v]) => <div key={r}><dt>{r}</dt><dd>{v}</dd></div>)}
    </dl>
  );
}

function Situacao({ s }: { s: { rotulo: string; tom: string } }) {
  return <span className={'appx-selo ' + tomDoApp(s.tom)}>{s.rotulo}</span>;
}

function Resumo({ vm }: { vm: Vm }) {
  return (
    <>
      <div className="appx-numeros">
        {vm.kpis.map(k => (
          <div key={k.rotulo} className={'appx-numero-caixa' + (k.pendente ? ' pendente' : '')}>
            <small>{k.rotulo}</small><b>{k.valor}</b>{k.sub && <span>{k.sub}</span>}
          </div>
        ))}
      </div>

      {vm.avisos.map((a, i) => (
        <p key={i} className={a.grave ? 'appx-erro' : 'appx-dica'}>
          <Icone nome={a.tipo === 'mapa' ? 'mapaPin' : a.tipo === 'recado' ? 'fileText' : a.grave ? 'alert' : 'ajuda'} />
          <span>{a.texto}{a.tipo === 'mapa' && <> <button type="button" className="appx-link" onClick={vm.corrigirLocal}>Corrigir localização</button></>}</span>
        </p>
      ))}

      <Bloco titulo="Lembretes pra entrega" icone="sino">
        {vm.lembretes.length ? (
          <ul>{vm.lembretes.map(l => (
            <li key={l.id}><div className="appx-linha-estatica">
              <span className="appx-linha-texto"><b>{l.texto}</b><small>{l.meta}</small></span>
              {!vm.consulta && <button type="button" className="appx-botao-pequeno" onClick={() => void vm.resolverLembrete(l.id)}><Icone nome="check" />Resolvido</button>}
            </div></li>
          ))}</ul>
        ) : <p className="appx-vazio-linha">Nenhum lembrete.</p>}
        {!vm.consulta && (
          <div className="appx-lembrete-novo">
            <textarea className="appx-campo" rows={2} maxLength={500} value={vm.lembreteNovo} onChange={e => vm.setLembreteNovo(e.target.value)} placeholder="Ex.: falar do honorário atrasado" aria-label="Novo lembrete" />
            <button type="button" className="appx-botao-claro" disabled={vm.gravando || !vm.lembreteNovo.trim()} onClick={() => void vm.criarLembrete()}><Icone nome="plus" />Pôr lembrete</button>
          </div>
        )}
      </Bloco>

      <Bloco titulo="Contato" icone="usuario">
        {vm.telefone && <p className="appx-telefone">{vm.telefone}</p>}
        {vm.contato.length || vm.telefone ? <Dados linhas={vm.contato} /> : <p className="appx-vazio-linha">Sem telefone, e-mail ou endereço no cadastro.</p>}
      </Bloco>

      <Bloco titulo="Empresa" icone="landmark">
        {vm.empresa.length ? <Dados linhas={vm.empresa} /> : <p className="appx-vazio-linha">Sem dados da Receita ainda.</p>}
      </Bloco>

      <Bloco titulo="Últimas entregas" icone="caminhao">
        {vm.carregando ? <Esqueleto linhas={3} /> : vm.ultimas.length ? (
          <>
            <ul>{vm.ultimas.map(u => (
              <li key={u.e.id}><button type="button" onClick={() => vm.abrirEntrega(u.e)}>
                <span className="appx-linha-texto"><b>{u.docs}</b><small>{u.quando}</small></span>
                <Situacao s={u.situacao} /><Icone nome="chevronRight" />
              </button></li>
            ))}</ul>
            {vm.total > 5 && <button type="button" className="appx-link appx-link-rodape" onClick={() => vm.setAba('entregas')}>Ver as {vm.total} entregas</button>}
          </>
        ) : <p className="appx-vazio-linha">{vm.erro || 'Nenhuma entrega registrada para este cliente ainda.'}</p>}
      </Bloco>
    </>
  );
}

function Entregas({ vm, noApp }: { vm: Vm; noApp: boolean }) {
  if (vm.carregando) return <Esqueleto linhas={6} />;
  if (!vm.grupos.length) return <Vazio icone="caminhao" texto={vm.erro || 'Nenhuma entrega registrada para este cliente ainda.'} />;
  return (
    <>
      {vm.grupos.map(g => (
        <section key={g.competencia} className="appx-cartao appx-lista-cartao">
          <h2 className="appx-mes-titulo"><span>{g.rotulo}</span><small>{g.resumo}</small></h2>
          {!noApp && g.competencia !== 'sem competência' && (
            <div className="appx-mes-acoes">
              <button type="button" className="appx-botao-pequeno" onClick={() => void vm.protocolo(g.competencia)}><Icone nome="printer" />Protocolo</button>
              <button type="button" className="appx-botao-pequeno" onClick={() => void vm.extrato(g.competencia)}><Icone nome="checklist" />Extrato</button>
            </div>
          )}
          <ul>{g.linhas.map(l => (
            <li key={l.e.id}><button type="button" onClick={() => vm.abrirEntrega(l.e)}>
              <span className="appx-linha-texto"><b>{l.docs}</b><small>{l.quando}</small></span>
              <Situacao s={l.situacao} /><Icone nome="chevronRight" />
            </button></li>
          ))}</ul>
        </section>
      ))}
    </>
  );
}



function Contatos({ vm }: { vm: Vm }) {
  return (
    <>
      <Bloco titulo="Contato principal" icone="usuario">
        {vm.telefone && <p className="appx-telefone">{vm.telefone}</p>}
        <Dados linhas={vm.contato} />
      </Bloco>
      <Bloco titulo="Outros contatos" icone="equipe">
        {!vm.contatos.length ? <p className="appx-vazio-linha">Nenhum outro contato.</p> : (
          <ul>{vm.contatos.map((c, i) => (
            <li key={i}><div className="appx-linha-estatica">
              <span className="appx-linha-texto"><b>{c.nome || c.telefone}</b><small>{c.sub}</small></span>
              {c.telefone && !vm.consulta && <>
                {c.whats && <button type="button" className="appx-botao-redondo" aria-label={'WhatsApp de ' + (c.nome || c.telefone)} onClick={() => vm.whatsapp(c.telefone)}><span className="appx-logo-whats"><LogoWhatsApp /></span></button>}
                <a className="appx-botao-redondo" aria-label={'Ligar para ' + (c.nome || c.telefone)} href={c.tel}><Icone nome="telefone" /></a>
              </>}
            </div></li>
          ))}</ul>
        )}
      </Bloco>
    </>
  );
}

function Documentos({ vm }: { vm: Vm }) {
  if (!vm.papeis.length && !vm.ocorrencias.length) return <Vazio icone="arquivo" texto="Nenhum documento com validade nem anotação." />;
  return (
    <>
      {vm.papeis.length > 0 && (
        <Bloco titulo="Documentos com validade" icone="arquivo">
          <ul>{vm.papeis.map((p, i) => (
            <li key={i}><div className="appx-linha-estatica">
              <span className="appx-linha-texto"><b>{p.nome}</b><small>{p.sub}</small></span>
              {p.prazo && <span className={'appx-selo ' + (p.classe === 'vencido' ? 'perigo' : p.classe === 'perto' ? 'atencao' : '')}>{p.prazo}</span>}
            </div></li>
          ))}</ul>
        </Bloco>
      )}
      {vm.ocorrencias.length > 0 && (
        <Bloco titulo="Anotações" icone="fileText">
          <ul>{vm.ocorrencias.map((o, i) => <li key={i}><div className="appx-linha-estatica"><span className="appx-linha-texto"><b>{o.texto}</b><small>{o.sub}</small></span></div></li>)}</ul>
        </Bloco>
      )}
    </>
  );
}

function Acoes({ vm, noApp }: { vm: Vm; noApp: boolean }) {
  const linha = (icone: Parameters<typeof Icone>[0]['nome'], titulo: string, sub: string, fazer: () => void, perigo?: boolean) => (
    <li><button type="button" className={perigo ? 'appx-sair' : undefined} onClick={fazer}>
      <span className={'appx-feita-icone ' + (perigo ? 'falha' : 'neutro')}><Icone nome={icone} /></span>
      <span className="appx-linha-texto"><b>{titulo}</b>{sub && <small>{sub}</small>}</span>
      <Icone nome="chevronRight" />
    </button></li>
  );
  return (
    <ul className="appx-cartao appx-lista-cartao">
      {linha('mapaPin', 'Corrigir localização', 'estou no local agora, ou o mesmo lugar de outro cliente', vm.corrigirLocal)}
      {linha('predio', 'Aglutinar com outra empresa', 'empresas no mesmo endereço viram uma parada só', vm.aglutinar)}
      {linha('copiar', 'Copiar dados', 'nome, CNPJ, endereço e contato', () => void vm.copiarDados())}
      {!noApp && vm.total > 0 && linha('download', 'Exportar histórico', 'a planilha com todas as entregas', vm.exportarHistorico)}
      {vm.admin && linha(vm.cliente.ativo ? 'lock' : 'unlock', vm.cliente.ativo ? 'Desativar cliente' : 'Reativar cliente', vm.cliente.ativo ? 'sai das listas e da rota; o histórico fica' : '', () => void vm.ativar())}
      {!noApp && vm.admin && linha('download', 'Levar os dados (LGPD)', 'baixar tudo deste cliente', () => void vm.levarDados())}
      {vm.admin && linha('lixeira', 'Apagar dados pessoais', 'tira telefone, e-mail, endereço e contatos; desliga o link', () => void vm.apagarDados(), true)}
    </ul>
  );
}
