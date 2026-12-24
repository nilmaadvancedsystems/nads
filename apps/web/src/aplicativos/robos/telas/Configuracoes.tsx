// O Ajustes da Central: a conta, os ajustes dos robôs (os mesmos documentos que o robô já lê), os horários, os alertas e quem
// pode o quê. Tudo que grava passa por uma confirmação com o "de → para". O endereço guarda a aba: /robos/configuracoes/<aba>.
import { robos as r } from '@nads/core';
import { useEffect, useRef, useState } from 'react';
import type { Central } from '../casca/useCentral';
import type { PessoaDaEquipe, ValoresDoGrupo } from '../dados/ajustes';
import { IconeDoRobo } from '../partes/IconeDoRobo';
import { Confirmacao, Pagina } from '../partes/Janela';
import { useAbaAjustes, useAbaAlertas, useAbaHorarios, useAbaQuemPode } from './useAjustes';
import { TAMANHO_DO_QR, useAbaWhatsapp } from './useWhatsapp';
import { useConversas } from './useConversas';
import { useSimulador } from './useSimulador';
import { useCobrancaPeloWhatsapp } from './useCobrancaPeloWhatsapp';
import { useNovidade } from '../../../comum/novidades';
import { ConsultoriaPeloChat } from './ConsultoriaPeloChat';

export type AbaDosAjustes = 'conta' | 'robos' | 'horarios' | 'alertas' | 'whatsapp' | 'conversas' | 'simulador' | 'pessoas';
const ABAS: { id: AbaDosAjustes; nome: string; nivel: 'todos' | 'administrar' | 'admin' }[] = [
  { id: 'conta', nome: 'Conta', nivel: 'todos' }, { id: 'robos', nome: 'Ajustes', nivel: 'administrar' }, { id: 'horarios', nome: 'Horários', nivel: 'administrar' },
  { id: 'alertas', nome: 'Alertas', nivel: 'administrar' }, { id: 'whatsapp', nome: 'WhatsApp', nivel: 'admin' }, { id: 'conversas', nome: 'Conversas', nivel: 'administrar' },
  { id: 'simulador', nome: 'Simulador', nivel: 'admin' }, { id: 'pessoas', nome: 'Quem pode', nivel: 'admin' },
];

export function PainelConfiguracoes({ central, aba, irPara }: { central: Central; aba: string; irPara: (a: AbaDosAjustes) => void }) {
  const visiveis = ABAS.filter(a => a.nivel === 'todos' || (a.nivel === 'administrar' ? central.administra : central.permissao.admin));
  const atual = visiveis.find(a => a.id === aba)?.id || 'conta';
  return (
    <Pagina rotulo="Ajustes" lateral
      titulo={<div className="cr-cabeca"><IconeDoRobo nome="settings" tamanho={22} /><h1 className="cr-titulo-simples">Ajustes</h1></div>}
      abas={visiveis.length > 1 ? (
        <div className="cr-abas" role="tablist" aria-label="Partes dos ajustes" aria-orientation="vertical">
          {visiveis.map(a => <button key={a.id} type="button" role="tab" aria-selected={atual === a.id} className={'cr-aba' + (atual === a.id ? ' ativa' : '')} onClick={() => irPara(a.id)}>{a.nome}</button>)}
        </div>
      ) : undefined}>
      <div role="tabpanel">
        {atual === 'conta' && <Conta central={central} />}
        {atual === 'robos' && <AbaAjustes central={central} />}
        {atual === 'horarios' && <AbaHorarios central={central} />}
        {atual === 'alertas' && <AbaAlertas central={central} />}
        {atual === 'whatsapp' && <AbaWhatsapp central={central} />}
        {atual === 'conversas' && <AbaConversas central={central} />}
        {atual === 'simulador' && <AbaSimulador central={central} />}
        {atual === 'pessoas' && <AbaQuemPode central={central} />}
      </div>
    </Pagina>
  );
}

const nomeDoPapel = (p: r.PermissaoNaCentral) => (p.admin ? 'Administrador do sistema' : r.PAPEIS.find(x => x.id === p.papel)?.nome || 'Sem acesso');

function Conta({ central }: { central: Central }) {
  return (
    <div>
      <section className="cr-secao">
        <h2>Conta</h2>
        <div className="cr-acao">
          <div><b>{central.nome || 'Sem nome'}</b><span>{nomeDoPapel(central.permissao)}{central.exemplos ? '. Dados de exemplo: nada vai para o banco nem para os robôs.' : ', com a conta do Entregas.'}</span></div>
          <button type="button" className="cr-botao" onClick={central.sair}>{central.rotuloSair}</button>
        </div>
      </section>
      <section className="cr-secao">
        <h2>Como os pedidos chegam aos robôs</h2>
        <p className="cr-fraco cr-pequeno">Cada ação vira um pedido no banco. O robô de cada máquina só lê os pedidos dela, confere quem pediu e só faz o que está na lista fechada: pausar e retomar (um robô ou todos, com hora para voltar), rodar uma tarefa conhecida, limpar a fila travada, cancelar, passar na frente ou refazer um pedido da fila, pedir para um cliente, reiniciar com calma e atualizar. Pedido com mais de 5 minutos ou repetido é recusado, e a resposta volta no próprio pedido. Nenhum comando de sistema sai daqui.</p>
      </section>
    </div>
  );
}

function Interruptor({ ligado, rotulo, disabled, aoMudar }: { ligado: boolean; rotulo: string; disabled?: boolean; aoMudar: (v: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={ligado} aria-label={rotulo} disabled={disabled} className={'cr-interruptor' + (ligado ? ' ligado' : '')} onClick={() => aoMudar(!ligado)}><span /></button>;
}

function Numero({ rotulo, valor, min, max, aoMudar }: { rotulo: string; valor: number; min: number; max: number; aoMudar: (n: number) => void }) {
  return (
    <label className="cr-campo">
      <span>{rotulo}</span>
      <span className="cr-busca"><input type="number" inputMode="numeric" min={min} max={max} value={Number.isFinite(valor) ? valor : ''} onChange={e => aoMudar(e.target.value === '' ? NaN : Number(e.target.value))} /></span>
    </label>
  );
}

// ---------- Ajustes ----------

function AbaAjustes({ central }: { central: Central }) {
  const { valores, erro, gravacao } = useAbaAjustes(central.nome);
  if (erro) return <p className="cr-erro-linha" role="alert">{erro}</p>;
  if (!valores) return <p className="cr-fraco">Lendo os ajustes…</p>;
  const p = gravacao.pendente;
  return (
    <div>
      {r.AJUSTES.map(g => <GrupoAjuste key={g.doc} g={g} salvo={valores[g.doc]} aoSalvar={(antes, agora) => gravacao.preparar({ g, antes, agora })} />)}
      <p className="cr-nota">O robô vê o que mudou na próxima leitura. Senhas, tokens, certificados e endereços de serviço não aparecem aqui.</p>
      {p && (
        <Confirmacao titulo={'Salvar ' + p.g.titulo + '?'} rotuloSim="Salvar" perigo={false} enviando={gravacao.enviando} erro={gravacao.erro} aoConfirmar={() => void gravacao.confirmar()} aoCancelar={gravacao.cancelar}
          texto={<dl className="cr-dl">{Object.entries(r.mudancasDoGrupo(p.g, p.antes, p.agora)).map(([campo, v]) => {
            const c = p.g.campos.find(x => x.campo === campo)!;
            return <div key={campo} className="cr-dl-par"><dt>{c.nome}</dt><dd>{r.textoDoAjuste(c, p.antes[campo])} → {r.textoDoAjuste(c, v)}</dd></div>;
          })}</dl>} />
      )}
    </div>
  );
}

function GrupoAjuste({ g, salvo, aoSalvar }: { g: r.GrupoDeAjustes; salvo: ValoresDoGrupo; aoSalvar: (antes: ValoresDoGrupo, agora: ValoresDoGrupo) => void }) {
  const [editado, setEditado] = useState<ValoresDoGrupo>({});
  const agora = { ...salvo, ...editado };
  const mudou = Object.keys(r.mudancasDoGrupo(g, salvo, agora)).length > 0;
  const erros = g.campos.map(c => (JSON.stringify(salvo[c.campo]) === JSON.stringify(agora[c.campo]) ? '' : r.validarAjuste(c, agora[c.campo]))).filter(Boolean);
  const mudar = (campo: string, v: r.ValorDeAjuste) => setEditado(e => ({ ...e, [campo]: v }));
  return (
    <section className="cr-secao">
      <h2>{g.titulo}</h2>
      <ul className="cr-acoes">
        {g.campos.map(c => (
          <li key={c.campo} className={'cr-acao' + (c.tipo === 'chave' ? '' : ' cr-ajuste')}>
            <div><b>{c.nome}</b><span>{c.descricao}</span></div>
            <Controle c={c} valor={agora[c.campo]} aoMudar={v => mudar(c.campo, v)} />
          </li>
        ))}
      </ul>
      {erros[0] && <p className="cr-erro-linha" role="alert" style={{ marginTop: 8 }}>{erros[0]}</p>}
      {mudou && (
        <div className="cr-botoes">
          <button type="button" className="cr-botao primario" disabled={erros.length > 0} onClick={() => aoSalvar(salvo, agora)}>Salvar</button>
          <button type="button" className="cr-botao" onClick={() => setEditado({})}>Desfazer</button>
        </div>
      )}
    </section>
  );
}

function Controle({ c, valor, aoMudar }: { c: r.CampoDeAjuste; valor: r.ValorDeAjuste; aoMudar: (v: r.ValorDeAjuste) => void }) {
  if (c.tipo === 'chave') return <Interruptor ligado={valor === true} rotulo={c.nome} aoMudar={aoMudar} />;
  if (c.tipo === 'lista-emails') return <ListaDeEmails valor={valor as string[]} rotulo={c.nome} aoMudar={aoMudar} />;
  if (c.tipo === 'escolha') {
    return <span className="cr-campo cr-ajuste-campo"><span className="cr-busca"><select aria-label={c.nome} value={String(valor)} onChange={e => aoMudar(e.target.value)}>{c.opcoes!.map(o => <option key={o.valor} value={o.valor}>{o.nome}</option>)}</select></span></span>;
  }
  if (c.tipo === 'dias-do-mes') return <DiasDoMes valor={valor as number[]} rotulo={c.nome} aoMudar={aoMudar} />;
  if (c.tipo === 'numero') {
    return <span className="cr-campo cr-ajuste-campo"><span className="cr-busca"><input type="number" inputMode="numeric" aria-label={c.nome} min={c.min} max={c.max} value={valor === '' ? '' : Number(valor)} onChange={e => aoMudar(e.target.value === '' ? '' : Number(e.target.value))} /></span></span>;
  }
  return <span className="cr-campo cr-ajuste-campo"><span className="cr-busca"><input type="text" aria-label={c.nome} maxLength={c.maxLetras} value={String(valor)} onChange={e => aoMudar(e.target.value)} /></span></span>;
}

function DiasDoMes({ valor, rotulo, aoMudar }: { valor: number[]; rotulo: string; aoMudar: (v: number[]) => void }) {
  const [texto, setTexto] = useState(valor.join(', '));
  const iguais = JSON.stringify(r.listaDeDias(texto)) === JSON.stringify(valor);
  return <span className="cr-campo cr-ajuste-campo"><span className="cr-busca"><input type="text" inputMode="numeric" aria-label={rotulo} value={iguais ? texto : valor.join(', ')} onChange={e => { setTexto(e.target.value); aoMudar(r.listaDeDias(e.target.value)); }} /></span></span>;
}

function ListaDeEmails({ valor, rotulo, aoMudar }: { valor: string[]; rotulo: string; aoMudar: (v: string[]) => void }) {
  const [novo, setNovo] = useState('');
  const pronto = novo.trim().toLowerCase();
  const incluir = () => { if (pronto && !valor.includes(pronto)) aoMudar([...valor, pronto]); setNovo(''); };
  return (
    <div className="cr-ajuste-lista">
      {valor.length > 0 && <ul className="cr-acoes">{valor.map(e => <li key={e} className="cr-acao"><div><span className="num">{e}</span></div><button type="button" className="cr-botao" onClick={() => aoMudar(valor.filter(x => x !== e))} aria-label={'Tirar ' + e}>Tirar</button></li>)}</ul>}
      <form className="cr-ajuste-incluir" onSubmit={ev => { ev.preventDefault(); incluir(); }}>
        <span className="cr-busca"><input type="email" aria-label={rotulo} placeholder="nome@empresa.com" value={novo} onChange={e => setNovo(e.target.value)} /></span>
        <button type="submit" className="cr-botao" disabled={!pronto}>Incluir</button>
      </form>
    </div>
  );
}

// ---------- Horários ----------

function AbaHorarios({ central }: { central: Central }) {
  const { horarios, erro, gravacao } = useAbaHorarios(central.nome);
  if (erro) return <p className="cr-erro-linha" role="alert">{erro}</p>;
  if (!horarios) return <p className="cr-fraco">Lendo os horários…</p>;
  const p = gravacao.pendente;
  return (
    <div>
      {r.ROBOS_COM_HORARIO.map(robo => <HorarioDoRobo key={robo.id} robo={robo} salvo={horarios[robo.id]} aoSalvar={(antes, agora) => gravacao.preparar({ robo, antes, agora })} />)}
      <p className="cr-nota">Hora de Brasília. Os robôs seguem como sempre enquanto não tiverem horário, e o novo vale em até 15 minutos. Fora do horário o robô termina o que está fazendo e não pega trabalho novo. O Arquivador, a NFS-e, os Envios, a SEFAZ e o Suporte não têm horário próprio.</p>
      {p && (
        <Confirmacao titulo={'Mudar o horário do ' + p.robo.nome + '?'} rotuloSim="Salvar" perigo={false} enviando={gravacao.enviando} erro={gravacao.erro} aoConfirmar={() => void gravacao.confirmar()} aoCancelar={gravacao.cancelar}
          texto={<dl className="cr-dl"><div className="cr-dl-par"><dt>Antes</dt><dd>{r.textoDoHorario(p.robo, p.antes)}</dd></div><div className="cr-dl-par"><dt>Agora</dt><dd>{r.textoDoHorario(p.robo, p.agora)}</dd></div></dl>} />
      )}
    </div>
  );
}

function HorarioDoRobo({ robo, salvo, aoSalvar }: { robo: r.RoboDaCentral; salvo: r.HorarioDoRobo; aoSalvar: (antes: r.HorarioDoRobo, agora: r.HorarioDoRobo) => void }) {
  const [h, setH] = useState(salvo);
  const mudou = JSON.stringify(h) !== JSON.stringify(salvo);
  const erro = mudou ? r.validarHorario(robo, h) : '';
  const mudar = (parcial: Partial<r.HorarioDoRobo>) => setH(x => ({ ...x, ...parcial }));
  const trocarDia = (d: number) => mudar({ dias: h.dias.includes(d) ? h.dias.filter(x => x !== d) : [...h.dias, d].sort((a, b) => a - b) });
  return (
    <section className="cr-secao">
      <div className="cr-acao">
        <div><b>{robo.nome}</b><span>{h.ativo ? r.textoDoHorario(robo, h) : 'Sem horário: trabalha como sempre.'}</span></div>
        <Interruptor ligado={h.ativo} rotulo={'Usar horário no ' + robo.nome} aoMudar={ativo => mudar({ ativo })} />
      </div>
      {h.ativo && (
        <div className="cr-horario">
          <div className="cr-horario-dias" role="group" aria-label="Dias">
            {r.DIAS_DA_SEMANA.map((nome, d) => <label key={nome} className="cr-chave"><input type="checkbox" checked={h.dias.includes(d)} onChange={() => trocarDia(d)} /><span>{nome}</span></label>)}
          </div>
          <div className="cr-horario-horas">
            <label className="cr-campo"><span>Das</span><span className="cr-busca"><input type="time" value={h.de} onChange={e => mudar({ de: e.target.value })} /></span></label>
            <label className="cr-campo"><span>Às</span><span className="cr-busca"><input type="time" value={h.ate} onChange={e => mudar({ ate: e.target.value })} /></span></label>
            {robo.horario?.intervalo && (
              <label className="cr-campo"><span>A cada (min)</span><span className="cr-busca"><input type="number" inputMode="numeric" min={r.LIMITES_DO_HORARIO.intervaloMin} max={r.LIMITES_DO_HORARIO.intervaloMax} placeholder="padrão" value={h.intervaloMin ?? ''}
                onChange={e => { const novo = { ...h }; delete novo.intervaloMin; setH(e.target.value === '' ? novo : { ...novo, intervaloMin: Number(e.target.value) }); }} /></span></label>
            )}
          </div>
        </div>
      )}
      {robo.horario?.nota && <p className="cr-nota">{robo.horario.nota}</p>}
      {erro && <p className="cr-erro-linha" role="alert" style={{ marginTop: 8 }}>{erro}</p>}
      {mudou && (
        <div className="cr-botoes">
          <button type="button" className="cr-botao primario" disabled={!!erro} onClick={() => aoSalvar(salvo, h)}>Salvar</button>
          <button type="button" className="cr-botao" onClick={() => setH(salvo)}>Desfazer</button>
        </div>
      )}
    </section>
  );
}

// ---------- Alertas ----------

function AbaAlertas({ central }: { central: Central }) {
  const { alertas, pessoas, erro, gravacao } = useAbaAlertas(central.nome);
  if (erro) return <p className="cr-erro-linha" role="alert">{erro}</p>;
  if (!alertas || !pessoas) return <p className="cr-fraco">Lendo os alertas…</p>;
  return <FormAlertas salvo={alertas} pessoas={pessoas} gravacao={gravacao} />;
}

const alterna = (l: string[], x: string) => (l.includes(x) ? l.filter(y => y !== x) : [...l, x]);

function Maquinas({ lista, mudar }: { lista: string[]; mudar: (l: string[]) => void }) {
  return (
    <div className="cr-marcas" role="group" aria-label="Máquinas">
      {r.MAQUINAS.map(m => <label key={m.id} className="cr-chave"><input type="checkbox" checked={lista.includes(m.id)} onChange={() => mudar(alterna(lista, m.id))} /><span>{m.nome}</span></label>)}
    </div>
  );
}

function FormAlertas({ salvo, pessoas, gravacao }: { salvo: r.AlertasDosRobos; pessoas: PessoaDaEquipe[]; gravacao: ReturnType<typeof useAbaAlertas>['gravacao'] }) {
  const [a, setA] = useState(salvo);
  const mudou = JSON.stringify(a) !== JSON.stringify(salvo);
  const erro = mudou ? r.validarAlertas(a) : '';
  const L = r.LIMITES_DOS_ALERTAS;
  const vaiLigar = gravacao.pendente?.ligado && !salvo.ligado;
  return (
    <div>
      <section className="cr-secao">
        <div className="cr-acao">
          <div><b>Enviar avisos no celular</b><span>{a.ligado ? 'Ligado: os avisos marcados abaixo vão para as pessoas escolhidas.' : 'Desligado: nenhum aviso sai.'}</span></div>
          <Interruptor ligado={a.ligado} rotulo="Enviar avisos no celular" aoMudar={ligado => setA({ ...a, ligado })} />
        </div>
      </section>
      <section className="cr-secao">
        <h2>Quem recebe</h2>
        <div className="cr-marcas" role="group" aria-label="Quem recebe">
          {pessoas.map(p => <label key={p.uid} className="cr-chave"><input type="checkbox" checked={a.pessoas.includes(p.uid)} onChange={() => setA({ ...a, pessoas: alterna(a.pessoas, p.uid) })} /><span>{p.nome}</span></label>)}
        </div>
      </section>
      <section className="cr-secao">
        <div className="cr-acao">
          <div><b>Robô deu erro</b><span>Um aviso por robô, com o primeiro erro e quantos houve.</span></div>
          <Interruptor ligado={a.erro.ligado} rotulo="Avisar erro de robô" aoMudar={ligado => setA({ ...a, erro: { ...a.erro, ligado } })} />
        </div>
        {a.erro.ligado && <>
          <div className="cr-marcas" role="group" aria-label="Robôs">
            {r.ROBOS.map(x => <label key={x.id} className="cr-chave"><input type="checkbox" checked={a.erro.robos.includes(x.id)} onChange={() => setA({ ...a, erro: { ...a.erro, robos: alterna(a.erro.robos, x.id) } })} /><span>{x.nome}</span></label>)}
          </div>
          <p className="cr-nota">Sem nenhum marcado, vale para todos os robôs.</p>
        </>}
      </section>
      <section className="cr-secao">
        <div className="cr-acao">
          <div><b>Máquina sem sinal</b><span>A máquina parou de dar notícia.</span></div>
          <Interruptor ligado={a.semSinal.ligado} rotulo="Avisar máquina sem sinal" aoMudar={ligado => setA({ ...a, semSinal: { ...a.semSinal, ligado } })} />
        </div>
        {a.semSinal.ligado && <>
          <Maquinas lista={a.semSinal.maquinas} mudar={maquinas => setA({ ...a, semSinal: { ...a.semSinal, maquinas } })} />
          <div className="cr-horario-horas"><Numero rotulo="Sem sinal há (min)" valor={a.semSinal.minutos} min={L.semSinalMin[0]} max={L.semSinalMin[1]} aoMudar={minutos => setA({ ...a, semSinal: { ...a.semSinal, minutos } })} /></div>
          <p className="cr-nota">O PC do escritório desliga à noite: marcado, ele avisa toda noite.</p>
        </>}
      </section>
      <section className="cr-secao">
        <div className="cr-acao">
          <div><b>Disco enchendo</b><span>O disco da máquina passou do limite.</span></div>
          <Interruptor ligado={a.disco.ligado} rotulo="Avisar disco enchendo" aoMudar={ligado => setA({ ...a, disco: { ...a.disco, ligado } })} />
        </div>
        {a.disco.ligado && <>
          <Maquinas lista={a.disco.maquinas} mudar={maquinas => setA({ ...a, disco: { ...a.disco, maquinas } })} />
          <div className="cr-horario-horas"><Numero rotulo="Limite (%)" valor={a.disco.limite} min={L.discoLimite[0]} max={L.discoLimite[1]} aoMudar={limite => setA({ ...a, disco: { ...a.disco, limite } })} /></div>
        </>}
      </section>
      <section className="cr-secao">
        <h2>Para não virar enxurrada</h2>
        <div className="cr-horario-horas">
          <Numero rotulo="Repetir o mesmo aviso a cada (min)" valor={a.repetirMin} min={L.repetirMin[0]} max={L.repetirMin[1]} aoMudar={repetirMin => setA({ ...a, repetirMin })} />
          <Numero rotulo="No máximo, por hora" valor={a.maxPorHora} min={L.maxPorHora[0]} max={L.maxPorHora[1]} aoMudar={maxPorHora => setA({ ...a, maxPorHora })} />
        </div>
      </section>
      {erro && <p className="cr-erro-linha" role="alert">{erro}</p>}
      {mudou && (
        <div className="cr-botoes">
          <button type="button" className="cr-botao primario" disabled={!!erro} onClick={() => gravacao.preparar(a)}>Salvar</button>
          <button type="button" className="cr-botao" onClick={() => setA(salvo)}>Desfazer</button>
        </div>
      )}
      {gravacao.pendente && (
        <Confirmacao titulo={vaiLigar ? 'Ligar os avisos?' : 'Salvar os alertas?'} rotuloSim={vaiLigar ? 'Ligar' : 'Salvar'} perigo={!!vaiLigar} enviando={gravacao.enviando} erro={gravacao.erro} aoConfirmar={() => void gravacao.confirmar()} aoCancelar={gravacao.cancelar}
          texto={<p>{gravacao.pendente.ligado ? 'Vai enviar avisos no celular para ' + (gravacao.pendente.pessoas.length === 1 ? '1 pessoa' : gravacao.pendente.pessoas.length + ' pessoas') + ': ' + pessoas.filter(p => gravacao.pendente!.pessoas.includes(p.uid)).map(p => p.nome).join(', ') + '. No máximo ' + gravacao.pendente.maxPorHora + ' por hora.' : 'Nenhum aviso vai sair enquanto estiver desligado.'}</p>} />
      )}
    </div>
  );
}

// ---------- WhatsApp ----------

function AbaWhatsapp({ central }: { central: Central }) {
  const w = useAbaWhatsapp(central.nome);
  // a consultoria vendida pelo chat (23/12/2026): só no modo desenvolvedor, até o dono aprovar
  const comConsultoria = useNovidade('consultoria-pelo-chat');
  const classe = w.conectado ? (w.pronto ? ' ok-forte' : ' aviso') : w.situacao === 'aguardando-qr' || w.situacao === 'conectando' ? ' aviso' : ' erro';
  return (
    <div>
      <section className="cr-secao">
        <div className="cr-acao">
          <div><b>WhatsApp do robô</b><span>{w.conectado ? w.numero + (w.nome ? ' · ' + w.nome : '') + (w.desde ? ' · desde ' + w.desde : '') : 'O chip do escritório, conectado pelo QR code no robô da nuvem.'}</span>{w.motivo && <span>{w.motivo.charAt(0).toUpperCase() + w.motivo.slice(1)}</span>}</div>
          <span className={'cr-estado' + classe}>{w.texto}</span>
        </div>
        {w.qr && (
          <div className="cr-whats-qr">
            <img src={w.qr} alt="QR code para conectar o WhatsApp" width={TAMANHO_DO_QR} height={TAMANHO_DO_QR} />
            <ol className="cr-pequeno">
              <li>No celular do chip novo, abra o WhatsApp.</li>
              <li>Toque em ⋮ (ou Configurações) › Aparelhos conectados › Conectar um aparelho.</li>
              <li>Aponte a câmera para este QR. Ele troca sozinho; depois de uns 2 minutos sem ler, peça de novo.</li>
            </ol>
          </div>
        )}
        <div className="cr-botoes">
          {!w.conectado && w.situacao !== 'aguardando-qr' && <button type="button" className="cr-botao primario" disabled={!w.podeConectar} onClick={w.conectar}>Mostrar o QR code</button>}
          {(w.conectado || w.situacao === 'aguardando-qr' || w.situacao === 'conectando') && <button type="button" className="cr-botao" disabled={!!w.ocupado} onClick={w.pedirDesconectar}>Desconectar</button>}
        </div>
        {w.ocupado && <p className="cr-fraco cr-pequeno" role="status" style={{ marginTop: 8 }}>{w.ocupado}…</p>}
        {w.aviso && (w.aviso.ok ? <p className="cr-fraco cr-pequeno" role="status" style={{ marginTop: 8 }}>{w.aviso.texto}</p> : <p className="cr-erro-linha" role="alert" style={{ marginTop: 8 }}>{w.aviso.texto}</p>)}
      </section>
      <section className="cr-secao">
        <div className="cr-wa-cabeca">
          <h2>O que o robô faz pelo WhatsApp</h2>
          {w.chaves.gravadoPor && <span className="cr-fraco cr-pequeno">Salvo por {w.chaves.gravadoPor}</span>}
        </div>
        <p className="cr-fraco cr-pequeno">Tudo vem desligado. Cada chave liga uma parte; o robô obedece na hora, sem atualizar nada.</p>
        {!w.chaves.carregadas && !w.chaves.erro && <p className="cr-fraco cr-pequeno" role="status">Lendo as chaves…</p>}
        {w.chaves.carregadas && (
          <div className="cr-wa-grupos">
            {w.chaves.grupos.map(g => (
              <div key={g.id} className={'cr-wa-grupo' + (g.id === 'trava' ? ' trava' + (g.itens[0]?.ligada ? ' aberta' : '') : '')}>
                <div className="cr-wa-grupo-topo">
                  <div><b>{g.titulo}</b><span className="cr-fraco cr-pequeno">{g.dica}</span></div>
                  {g.id !== 'trava' && <span className="cr-wa-contagem">{g.ligadas} de {g.total}</span>}
                </div>
                <ul className="cr-wa-chaves">
                  {g.itens.map(c => (
                    <li key={c.chave} className={c.nivel ? 'cr-wa-filha nivel-' + c.nivel : undefined}>
                      <label className="cr-wa-chave" title={c.explica}>
                        <span className="cr-wa-texto">
                          <span className="cr-wa-nome">{c.rotulo}{c.mudou && <span className="cr-wa-mudou">mudou</span>}</span>
                          <span className="cr-fraco cr-pequeno">{c.chave === 'liberado' && c.ligada ? 'Ligada: os clientes recebem de verdade' : c.curto}</span>
                        </span>
                        <input type="checkbox" role="switch" className="cr-wa-switch" checked={c.ligada} onChange={() => w.chaves.trocar(c.chave)} aria-label={c.rotulo} />
                      </label>
                    </li>
                  ))}
                </ul>
                {g.id === 'trava' && (
                  <div className="cr-wa-testes">
                    <label className="cr-campo">
                      <span>Empresa de teste</span>
                      <span className="cr-busca"><input inputMode="numeric" aria-label="Código da empresa de teste" placeholder="código do cliente" value={w.chaves.empresaDeTeste} onChange={e => w.chaves.escreverEmpresa(e.target.value)} /></span>
                    </label>
                    <label className="cr-campo">
                      <span>Números de teste a mais</span>
                      <span className="cr-busca"><input aria-label="Números de teste a mais" placeholder="(38) 90000-0000, separados por vírgula" value={w.chaves.numerosDeTeste} onChange={e => w.chaves.escreverNumeros(e.target.value)} /></span>
                    </label>
                    <p className="cr-fraco cr-pequeno">Os números de teste usam o robô como se fossem a empresa de teste. Até {w.chaves.maxNumeros} números, só no banco.</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {w.chaves.erro && !w.chaves.confirmar && <p className="cr-erro-linha" role="alert" style={{ marginTop: 8 }}>{w.chaves.erro}</p>}
        {w.chaves.mudancas.length > 0 && (
          <div className="cr-wa-barra" role="region" aria-label="Mudanças nas chaves">
            <span>{w.chaves.mudancas.length === 1 ? '1 mudança' : w.chaves.mudancas.length + ' mudanças'} para salvar</span>
            <div className="cr-botoes">
              <button type="button" className="cr-botao" onClick={w.chaves.desfazer}>Desfazer</button>
              <button type="button" className="cr-botao primario" disabled={!w.chaves.pode} onClick={w.chaves.pedirGravar}>Salvar</button>
            </div>
          </div>
        )}
      </section>
      {comConsultoria && <ConsultoriaPeloChat por={central.nome} pode={central.permissao.admin} />}
      <section className="cr-secao">
        <h2>Mensagem de teste</h2>
        <p className="cr-fraco cr-pequeno">Vai para {w.numeroDeTeste || 'o número de teste'}, pela fila do robô. A trava só deixa os números de teste.</p>
        {w.teste.numeros.length > 1 && (
          <label className="cr-campo" style={{ marginTop: 8 }}>
            <span>Para</span>
            <span className="cr-busca"><select aria-label="Para quem vai o teste" value={w.teste.para} onChange={e => w.teste.escolher(e.target.value)}>{w.teste.numeros.map(n => <option key={n.valor} value={n.valor}>{n.rotulo}</option>)}</select></span>
          </label>
        )}
        <label className="cr-campo" style={{ marginTop: 8 }}>
          <span>Texto</span>
          <textarea className="cr-whats-texto" rows={3} aria-label="Texto da mensagem de teste" maxLength={1000} value={w.teste.texto} onChange={e => w.teste.escrever(e.target.value)} />
        </label>
        <div className="cr-botoes"><button type="button" className="cr-botao" disabled={!w.teste.pode} onClick={w.teste.mandar}>Enviar o teste</button></div>
      </section>
      <section className="cr-secao">
        <h2>Respostas dos clientes</h2>
        <p className="cr-fraco cr-pequeno">O que chegou nos últimos 7 dias (com a chave Registrar respostas ligada) e quem pediu para falar com o escritório pelo autoatendimento.</p>
        <div className="cr-botoes"><button type="button" className="cr-botao" disabled={w.respostas.lendo} onClick={w.respostas.ler}>{w.respostas.lidas ? 'Ler de novo' : 'Ler as respostas'}</button></div>
        {w.respostas.lendo && <p className="cr-fraco cr-pequeno" role="status">Lendo…</p>}
        {w.respostas.erro && <p className="cr-erro-linha" role="alert">{w.respostas.erro}</p>}
        {w.respostas.lidas && !w.respostas.lendo && !w.respostas.lista.length && <p className="cr-fraco cr-pequeno">Nenhuma resposta nos últimos 7 dias.</p>}
        {w.respostas.lista.length > 0 && (
          <ul className="cr-whats-respostas">
            {w.respostas.lista.map(x => (
              <li key={x.id} className={x.escritorio ? 'cr-whats-escritorio' : undefined}>
                <div><b>{x.empresa}</b> <span className="cr-fraco cr-pequeno">{x.detalhe}{x.quando ? ' · ' + x.quando : ''}</span></div>
                <div>{x.escritorio ? 'Pediu para falar com o escritório.' : x.ultima}</div>
                {x.todas.length > 0 && <ol className="cr-pequeno cr-fraco">{x.todas.map((t, i) => <li key={i}>{t}</li>)}</ol>}
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="cr-nota">
        {w.liberado ? 'Liberado para clientes: o Pedir extratos envia pelo robô quando ele está conectado.' : 'Trava de teste: por enquanto o robô só envia para os números de teste. Para os clientes, o Pedir extratos continua abrindo o WhatsApp com o texto pronto.'}
        {' '}Não é o WhatsApp oficial: o número pode ser bloqueado. Por isso o robô envia um de cada vez, com intervalo, até 30 por hora e 150 por dia, e só para o telefone do cadastro do cliente.
        {w.exemplos ? ' Dados de exemplo: nada vai para o banco nem para o WhatsApp.' : ''}
      </p>
      {w.chaves.confirmar && (
        <Confirmacao titulo={w.chaves.liberando ? 'Liberar o WhatsApp para os clientes?' : 'Salvar as chaves do WhatsApp?'} rotuloSim={w.chaves.liberando ? 'Liberar' : 'Salvar'}
          perigo={w.chaves.liberando} enviando={w.chaves.gravando} erro={w.chaves.erro} aoConfirmar={w.chaves.gravar} aoCancelar={w.chaves.cancelar}
          texto={<>
            <ul>{w.chaves.mudancas.map(m => <li key={m}>{m}</li>)}</ul>
            {w.chaves.liberando && <p>Com a trava aberta, o robô envia de verdade aos clientes (só para o telefone do cadastro), pelas chaves ligadas. Não é o WhatsApp oficial: o número pode ser bloqueado.</p>}
          </>} />
      )}
      {w.confirmarDesconectar && (
        <Confirmacao titulo="Desconectar o WhatsApp?" rotuloSim="Desconectar" perigo enviando={false} erro="" aoConfirmar={w.desconectar} aoCancelar={w.cancelarDesconectar}
          texto={<p>O robô sai do chip {w.numero} e para de enviar pelo WhatsApp. Para voltar, é preciso ler o QR code de novo com o celular.</p>} />
      )}
    </div>
  );
}

// ---------- Conversas (28/11/2026) ----------

/** Cobrar os documentos do mês pelo WhatsApp (30/11/2026): com um clique e a confirmação; nunca sozinho. */
function CobrarPeloWhatsapp({ central }: { central: Central }) {
  const k = useCobrancaPeloWhatsapp(central.nome, central.agora);
  return (
    <section className="cr-secao">
      <h2>Cobrar documentos pelo WhatsApp</h2>
      <p className="cr-fraco cr-pequeno">O robô vê o que falta do mês (a mesma conta da cobrança por e-mail) e envia a lista pelo WhatsApp do cadastro; o cliente responde com os arquivos ali mesmo, e eles vão para o Drive. Fica registrado como cobrança do mês. Precisa da chave Cobrar documentos ligada.{k.exemplos ? ' Dados de exemplo: nada é enviado.' : ''}</p>
      <form className="cr-sim-form" onSubmit={e => { e.preventDefault(); if (k.pode) k.pedir(); }}>
        <label className="cr-campo">
          <span>Cliente</span>
          <span className="cr-busca"><input list="cr-cobrar-clientes" value={k.campo} onChange={e => k.escolher(e.target.value)} placeholder="Código ou nome" autoComplete="off" /></span>
          <datalist id="cr-cobrar-clientes">{k.clientes.map(c => <option key={c.codigo} value={c.codigo + ' ' + c.nome} />)}</datalist>
        </label>
        <label className="cr-campo cr-cobrar-mes">
          <span>Mês</span>
          <span className="cr-busca"><input type="month" value={k.competencia} onChange={e => k.mudarMes(e.target.value)} /></span>
        </label>
        <button type="submit" className="cr-botao primario" disabled={!k.pode}>{k.enviando ? 'Cobrando…' : 'Cobrar'}</button>
      </form>
      {k.aviso && (k.aviso.ok ? <p className="cr-fraco cr-pequeno" role="status">{k.aviso.texto}</p> : <p className="cr-erro-linha" role="alert">{k.aviso.texto}</p>)}
      {k.confirmando && (
        <Confirmacao titulo="Cobrar pelo WhatsApp?" texto={k.pergunta} rotuloSim="Cobrar" perigo={false} enviando={k.enviando} erro=""
          aoConfirmar={k.confirmar} aoCancelar={k.cancelar} />
      )}
    </section>
  );
}

function AbaConversas({ central }: { central: Central }) {
  const c = useConversas(central.nome);
  return (
    <div>
      <CobrarPeloWhatsapp central={central} />
      <section className="cr-secao">
        <h2>Conversas do WhatsApp</h2>
        <p className="cr-fraco cr-pequeno">O que os clientes escreveram ao robô nos últimos 30 dias (com a chave Guardar as conversas ligada). A resposta sai pelo WhatsApp do robô, com o nome NADS na frente.{c.exemplos ? ' Dados de exemplo: nada vai para o banco nem para o WhatsApp.' : ''}</p>
        {c.carregando && <p className="cr-fraco cr-pequeno" role="status">Lendo as conversas…</p>}
        {c.erro && <p className="cr-erro-linha" role="alert">{c.erro}</p>}
        {!c.carregando && !c.erro && !c.lista.length && <p className="cr-fraco cr-pequeno">Nenhuma conversa nos últimos 30 dias.</p>}
        <div className={'cr-conv' + (c.aberta ? ' com-aberta' : '')}>
          {c.lista.length > 0 && (
            <ul className="cr-conv-lista" aria-label="Conversas">
              {c.lista.map(x => (
                <li key={x.id}>
                  <button type="button" className={'cr-conv-item' + (x.aberta ? ' ativa' : '')} onClick={() => c.abrir(x.id)} aria-current={x.aberta ? 'true' : undefined}>
                    <span className="cr-conv-topo"><b>{x.empresa}</b>{x.esperando && <span className="cr-conv-espera">aguarda</span>}</span>
                    <span className="cr-fraco cr-pequeno">{x.numero}{x.quando ? ' · ' + x.quando : ''}</span>
                    <span className="cr-pequeno cr-conv-ultima">{x.ultima}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {c.aberta && (
            <div className="cr-conv-aberta">
              <div className="cr-conv-cabeca">
                <div><b>{c.aberta.empresa}</b> <span className="cr-fraco cr-pequeno">{c.aberta.numero}</span></div>
                <button type="button" className="cr-botao" onClick={c.fechar}>Voltar</button>
              </div>
              <ol className="cr-conv-msgs" aria-label="Mensagens">
                {c.aberta.mensagens.map(m => (
                  <li key={m.chave} className={'cr-conv-msg ' + m.de}>
                    <span className="cr-fraco cr-pequeno">{m.quem}{m.quando ? ' · ' + m.quando : ''}</span>
                    <span className="cr-conv-texto">{m.texto}</span>
                  </li>
                ))}
              </ol>
              <label className="cr-campo">
                <span>Responder</span>
                <textarea className="cr-whats-texto" rows={3} aria-label="Resposta para o cliente" maxLength={3000} value={c.texto} onChange={e => c.escrever(e.target.value)} />
              </label>
              <div className="cr-botoes"><button type="button" className="cr-botao primario" disabled={!c.pode} onClick={c.responder}>{c.enviando ? 'Enviando…' : 'Enviar pelo WhatsApp'}</button></div>
              {c.aviso && (c.aviso.ok ? <p className="cr-fraco cr-pequeno" role="status">{c.aviso.texto}</p> : <p className="cr-erro-linha" role="alert">{c.aviso.texto}</p>)}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

// ---------- Simulador (30/11/2026) ----------

function AbaSimulador({ central }: { central: Central }) {
  const s = useSimulador(central.nome);
  // a última mensagem sempre à vista (a resposta do robô chega embaixo)
  const conversa = useRef<HTMLOListElement>(null);
  useEffect(() => { const el = conversa.current; if (el) el.scrollTop = el.scrollHeight; }, [s.mensagens.length, s.enviando]);
  return (
    <div>
      <section className="cr-secao">
        <h2>Simulador do WhatsApp</h2>
        <p className="cr-fraco cr-pequeno">Escreva como se fosse um cliente da empresa escolhida e veja o que o robô responderia: o menu, o Claude do escritório e os documentos de verdade. Nada sai pelo WhatsApp e nada é salvo: os arquivos aparecem só pelo nome, e o aviso à equipe e o chamado viram uma nota. Funciona com o WhatsApp desconectado.{s.exemplos ? ' Dados de exemplo: só o menu responde.' : ''}</p>
        <div className="cr-sim-topo">
          <label className="cr-campo">
            <span>Cliente</span>
            <span className="cr-busca"><input list="cr-sim-clientes" value={s.campo} onChange={e => s.escolher(e.target.value)} placeholder="Código ou nome" autoComplete="off" disabled={s.comecou} aria-describedby="cr-sim-empresa" /></span>
            <datalist id="cr-sim-clientes">{s.clientes.map(c => <option key={c.codigo} value={c.codigo + ' ' + c.nome} />)}</datalist>
          </label>
          {s.comecou && <button type="button" className="cr-botao" onClick={s.recomecar} disabled={s.enviando}>Recomeçar</button>}
        </div>
        <p id="cr-sim-empresa" className="cr-fraco cr-pequeno">{s.empresaTexto}</p>
        <ol ref={conversa} className="cr-conv-msgs cr-sim-msgs" aria-label="Conversa simulada" aria-live="polite">
          {!s.mensagens.length && <li className="cr-fraco cr-pequeno cr-sim-vazio">Comece com "oi" para ver o menu, ou escreva o pedido com as suas palavras ("me manda o DAS de outubro").</li>}
          {s.mensagens.map(m => (
            <li key={m.chave} className={'cr-conv-msg ' + m.classe}>
              <span className="cr-fraco cr-pequeno">{m.quem}</span>
              <span className="cr-conv-texto">{m.tipo === 'arquivo' && <IconeDoRobo nome="clipe" tamanho={14} className="cr-sim-clipe" />}{m.pedacos.map((p, i) => { const t = p.negrito ? <b>{p.texto}</b> : p.texto; return p.italico ? <i key={i}>{t}</i> : <span key={i}>{t}</span>; })}</span>
            </li>
          ))}
          {s.enviando && <li className="cr-conv-msg robo cr-sim-pensando" role="status"><span className="cr-fraco cr-pequeno">Robô</span><span>Pensando… (com o Claude, uns 30 segundos)</span></li>}
        </ol>
        {s.avisos.length > 0 && <ul className="cr-sim-avisos">{s.avisos.map(a => <li key={a}>{a}</li>)}</ul>}
        <form className="cr-sim-form" onSubmit={e => { e.preventDefault(); s.mandar(); }}>
          <label className="cr-campo">
            <span>Mensagem do cliente</span>
            <span className="cr-busca"><input value={s.texto} onChange={e => s.escrever(e.target.value)} maxLength={1000} placeholder="Escreva como o cliente escreveria" autoComplete="off" /></span>
          </label>
          <button type="submit" className="cr-botao primario" disabled={!s.pode}>{s.enviando ? 'Esperando o robô…' : 'Enviar'}</button>
        </form>
        <div className="cr-sim-audio">
          <button type="button" className={'cr-botao' + (s.gravando ? ' perigo' : '')} disabled={!s.podeAudio && !s.gravando} onClick={s.gravar} aria-pressed={s.gravando}>
            <IconeDoRobo nome={s.gravando ? 'x' : 'microfone'} tamanho={16} />{s.gravando ? 'Parar e enviar o áudio' : 'Gravar áudio'}
          </button>
          <label className={'cr-botao' + (!s.podeAudio ? ' desligado' : '')}>
            <IconeDoRobo nome="upload" tamanho={16} />Enviar arquivo de áudio
            <input type="file" accept="audio/*,.opus,.ogg" hidden disabled={!s.podeAudio} onChange={e => { s.arquivoDeAudio(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          <span className="cr-fraco cr-pequeno">{s.gravando ? 'Gravando… fale como o cliente falaria.' : 'Até ' + s.maxSegundos + ' s. O robô transcreve com o Gemini (gasta a cota) e responde como ao cliente.'}</span>
        </div>
        {s.erro && <p className="cr-erro-linha" role="alert">{s.erro}</p>}
      </section>
    </div>
  );
}

// ---------- Quem pode ----------

function AbaQuemPode({ central }: { central: Central }) {
  const { permissoes, pessoas, erro, gravacao } = useAbaQuemPode(central.nome);
  if (erro) return <p className="cr-erro-linha" role="alert">{erro}</p>;
  if (!permissoes || !pessoas) return <p className="cr-fraco">Lendo a equipe…</p>;
  const p = gravacao.pendente;
  return (
    <div>
      <section className="cr-secao">
        <ul className="cr-acoes">
          {pessoas.map(x => <LinhaDaPessoa key={x.uid} pessoa={x} salvo={permissoes[x.uid] || r.SEM_PERMISSAO} aoSalvar={(antes, agora) => gravacao.preparar({ pessoa: x, antes, agora })} />)}
        </ul>
      </section>
      <p className="cr-nota">Vale no banco e no robô: ele confere quem pediu antes de executar. Quem não tem papel não entra. Só o administrador do sistema muda esta lista.</p>
      {p && (
        <Confirmacao titulo={'Mudar o acesso de ' + p.pessoa.nome + '?'} rotuloSim="Salvar" perigo={false} enviando={gravacao.enviando} erro={gravacao.erro} aoConfirmar={() => void gravacao.confirmar()} aoCancelar={gravacao.cancelar}
          texto={<dl className="cr-dl"><div className="cr-dl-par"><dt>Antes</dt><dd>{textoDaPermissao(p.antes)}</dd></div><div className="cr-dl-par"><dt>Agora</dt><dd>{textoDaPermissao(p.agora)}</dd></div></dl>} />
      )}
    </div>
  );
}

function textoDaPermissao(p: r.PermissaoNaCentral) {
  if (p.papel !== 'comandar') return nomeDoPapel(p);
  return 'Comandar: ' + r.ROBOS.filter(x => p.robos.includes(x.id)).map(x => x.nome).join(', ');
}

function LinhaDaPessoa({ pessoa, salvo, aoSalvar }: { pessoa: PessoaDaEquipe; salvo: r.PermissaoNaCentral; aoSalvar: (antes: r.PermissaoNaCentral, agora: r.PermissaoNaCentral) => void }) {
  const [p, setP] = useState(salvo);
  if (pessoa.admin) return <li className="cr-acao"><div><b>{pessoa.nome}</b><span>{pessoa.email}</span></div><span className="cr-estado">Administrador do sistema</span></li>;
  const mudou = JSON.stringify(p) !== JSON.stringify(salvo);
  const erro = mudou ? r.validarPermissao(p) : '';
  const marcar = (id: string) => setP({ ...p, robos: p.robos.includes(id) ? p.robos.filter(x => x !== id) : [...p.robos, id] });
  return (
    <li className="cr-pessoa">
      <div className="cr-acao cr-ajuste">
        <div><b>{pessoa.nome}</b><span>{pessoa.email}</span></div>
        <span className="cr-campo cr-ajuste-campo"><span className="cr-busca"><select aria-label={'Papel de ' + pessoa.nome} value={p.papel} onChange={e => setP({ admin: false, papel: e.target.value as r.PapelNaCentral, robos: e.target.value === 'comandar' ? p.robos : [] })}>{r.PAPEIS.map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></span></span>
      </div>
      {p.papel === 'comandar' && (
        <div className="cr-marcas" role="group" aria-label={'Robôs de ' + pessoa.nome}>
          {r.ROBOS.map(x => <label key={x.id} className="cr-chave"><input type="checkbox" checked={p.robos.includes(x.id)} onChange={() => marcar(x.id)} /><span>{x.nome}</span></label>)}
        </div>
      )}
      {erro && <p className="cr-erro-linha" role="alert" style={{ marginTop: 8 }}>{erro}</p>}
      {mudou && (
        <div className="cr-botoes">
          <button type="button" className="cr-botao primario" disabled={!!erro} onClick={() => aoSalvar(salvo, p)}>Salvar</button>
          <button type="button" className="cr-botao" onClick={() => setP(salvo)}>Desfazer</button>
        </div>
      )}
    </li>
  );
}
