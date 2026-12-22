// As reuniões nas Notificações do Início novo (Vitor, 13/11/2026). No alto, só na aba Notificações: o Sênior tem
// "Solicitações" (os pedidos dele) e "+ Solicitar reunião"; o Diretor e o Dono, "Solicitações" (as que esperam a decisão) e
// "+ Adicionar aviso" (Reunião, marcada direto, ou Aviso geral); os outros níveis ficam com Delegar documentos e Nova tarefa.
// À direita das Notificações, o detalhe da reunião escolhida: o status, quem vai (e quem confirmou), a decisão, a pauta, os
// arquivos do Problema e da Solução, os comentários e os botões do que a pessoa pode fazer agora (tarefas.reunioes.acoes).
import { useNovidade } from '../../../../../comum/novidades';
import { tarefas, usuarios } from '@nads/core';
import { BotaoFechar, CampoData, Icone, Interruptor, MenuSuspenso, useJanela, Vazio } from '@nads/ui';
import { useRef, useState, type ReactNode } from 'react';
import { Propriedade } from '../../financeiro/partes/Propriedade';
import { useAcesso } from '../../../dados/repo';
import type { useReunioesDoInicio } from '../useReunioesDoInicio';
import { NovoComunicado } from './NotificacoesDoInicio';
import { OQueCriar } from './OQueCriar';

type Vm = ReturnType<typeof useReunioesDoInicio>;
type Item = Vm['lista'][number];
type Pessoa = { uid: string; nome: string };
const SELO = { warn: 'badge-warn', info: 'badge-info', ok: 'badge-ok', neutral: 'badge-neutral', bad: 'badge-bad' } as const;
const dataDoCampo = (br: string, hora: string) => { const d = tarefas.delegadas.prazoDaTela(br); return d && hora ? d + 'T' + hora : ''; };

export function SeloDaReuniao({ x }: { x: Pick<Item, 'rotulo' | 'tom'> }) {
  return <span className={'badge badge-suave ' + SELO[x.tom]}>{x.rotulo}</span>;
}

function Janela({ titulo, fechar, children, pe }: { titulo: string; fechar: () => void; children: ReactNode; pe?: ReactNode }) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar);
  return (
    <div className="modal-overlay">
      <div ref={janela} className="modal registro-novo" role="dialog" aria-modal="true" aria-label={titulo}>
        <header className="registro-topo">
          <span className="registro-caminho"><b>{titulo}</b></span>
          <BotaoFechar onClick={fechar} />
        </header>
        <div className="registro-corpo">{children}</div>
        {pe && <footer className="registro-pe">{pe}</footer>}
      </div>
    </div>
  );
}

/**
 * Remarcar ou cancelar pelo card do Painel (Vitor, 24/11/2026: "Coloca a opção de remarcar tbm… quando a pessoa não consegue"):
 * o dia e a hora novos, ou cancelar (pede a confirmação). A cancelada e o dia de antes da remarcada ficam 24 h no Painel.
 */
export function JanelaDeRemarcar({ id, titulo, quando, podeCancelar, vm, fechar }: { id: string; titulo: string; quando: string; podeCancelar: boolean; vm: Vm; fechar: () => void }) {
  const [nova, setNova] = useState({ data: '', hora: '' });
  const [cancelando, setCancelando] = useState(false);
  const separado = useNovidade('notificacoes-no-perfil');
  const novaData = dataDoCampo(nova.data, nova.hora);
  // cancelar pergunta se quer anexar um arquivo (24/11/2026): a mesma janela do Finalizar
  const x = vm.lista.find(y => y.id === id);
  if (cancelando && x) return <JanelaDeEncerrar x={x} modo="cancelar" vm={vm} fechar={fechar} />;
  return (
    <Janela titulo="Não vai dar?" fechar={fechar}
      pe={<>
        {podeCancelar && <button type="button" className="btn btn-outline" onClick={() => setCancelando(true)}><Icone nome="x" />Cancelar a reunião</button>}
        <button type="button" className="btn btn-primary" disabled={!novaData} onClick={() => { void vm.remarcar(id, novaData); fechar(); }}><Icone nome="repeat" />Remarcar</button>
      </>}>
      <div className="registro-props">
        {/* no dev, o nome e o dia em linhas separadas (Vitor, 10/12/2026: "Separa essas data, ta embolado") */}
        {separado ? <>
          <Propriedade icone="list" rotulo="Reunião"><b>{titulo}</b></Propriedade>
          <Propriedade icone="calendar" rotulo="Marcada para"><span>{quando}</span></Propriedade>
        </> : <Propriedade icone="calendar" rotulo="Reunião"><span><b>{titulo}</b><span className="fraco"> · {quando}</span></span></Propriedade>}
        <Propriedade icone="repeat" rotulo="Novo dia">
          <span className="ini-reuniao-linha">
            <CampoData rotulo="Novo dia" valor={nova.data} onMudar={v => setNova(n => ({ ...n, data: v }))} />
            <input type="time" value={nova.hora} aria-label="Nova hora" onChange={e => setNova(n => ({ ...n, hora: e.target.value }))} />
          </span>
        </Propriedade>
      </div>
    </Janela>
  );
}

/**
 * Finalizar ou cancelar pergunta se quer anexar um arquivo (Vitor, 24/11/2026: "Ao cancelar ou clicar em finalizar, aí voce
 * abre uma popup perguntando se deseja anexar uma arquivo"): o Problema identificado e a Solução proposta, os dois opcionais.
 * Quem foi convidado baixa pelo card do Painel.
 */
export function JanelaDeEncerrar({ x, modo, vm, fechar }: { x: Item; modo: 'finalizar' | 'cancelar'; vm: Vm; fechar: () => void }) {
  const [arquivos, setArquivos] = useState<{ problema?: File; solucao?: File }>({});
  const [indo, setIndo] = useState(false);
  const cancelar = modo === 'cancelar';
  async function confirmar() {
    setIndo(true);
    for (const qual of ['problema', 'solucao'] as const) {
      const f = arquivos[qual];
      if (!f) continue;
      if (!await vm.anexar(x.id, qual, f)) { setIndo(false); return; }
      // o que já subiu sai do estado, para não mandar de novo ao repetir
      setArquivos(a => ({ ...a, [qual]: undefined }));
    }
    const foi = await (cancelar ? vm.cancelar(x.id) : vm.finalizar(x.id));
    if (foi) fechar(); else setIndo(false);
  }
  const escolher = (qual: 'problema' | 'solucao', rotulo: string) => {
    const novo = arquivos[qual];
    const ja = x[qual];
    return (
      <Propriedade icone="clipe" rotulo={rotulo}>
        <span className="ini-destino">
          {novo ? <span>{novo.name}</span> : ja ? <span className="fraco">{ja.nome}</span> : <span className="fraco">nenhum</span>}
          <label className="btn btn-outline">
            <Icone nome="upload" />{novo || ja ? 'Trocar' : 'Anexar'}
            <input type="file" accept={vm.aceita} className="sr-only" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setArquivos(a => ({ ...a, [qual]: f })); }} />
          </label>
          {novo && <button type="button" className="btn btn-ghost" onClick={() => setArquivos(a => ({ ...a, [qual]: undefined }))}><Icone nome="x" />Tirar</button>}
        </span>
      </Propriedade>
    );
  };
  return (
    <Janela titulo={cancelar ? 'Cancelar a reunião' : 'Finalizar a reunião'} fechar={fechar}
      pe={<>
        <button type="button" className="btn btn-outline" onClick={fechar}>Voltar</button>
        <button type="button" className="btn btn-primary" disabled={indo} onClick={() => void confirmar()}>
          <Icone nome={cancelar ? 'x' : 'check'} />{indo ? (cancelar ? 'Cancelando…' : 'Finalizando…') : cancelar ? 'Cancelar a reunião' : 'Finalizar'}
        </button>
      </>}>
      <p className="ini-detalhe-texto"><b>{x.titulo}</b> · {x.quandoTexto}</p>
      <p className="hint">Deseja anexar um arquivo? Quem foi convidado baixa pelo card do Painel. Os dois são opcionais.</p>
      <div className="registro-props">
        {escolher('problema', 'Problema identificado')}
        {escolher('solucao', 'Solução proposta')}
      </div>
    </Janela>
  );
}

/** escolher várias pessoas da equipe (o menu fica aberto; cada clique marca ou desmarca) */
export function EscolherPessoas({ equipe, escolhidas, alternar, vazio = 'Escolher as pessoas' }: { equipe: readonly Pessoa[]; escolhidas: readonly Pessoa[]; alternar: (p: Pessoa) => void; vazio?: string }) {
  // no dev, o mesmo seletor da tarefa, com as fotinhas (Vitor, 10/12/2026: "quando for pessoas deixa o seletor de tarefas que tem
  // as fotinhas, tanto aqui quanto na reuniao")
  const comFotos = useNovidade('notificacoes-no-perfil');
  const docs = useAcesso().equipe().docs;
  if (comFotos) {
    const foto = (p: Pessoa) => {
      const f = String(docs[p.uid]?.fotoPerfil || '');
      return <span className="pessoa-foto" aria-hidden="true">{f ? <img src={f} alt="" /> : usuarios.iniciais(p.nome)}</span>;
    };
    const primeiro = (n: string) => n.split(' ')[0];
    const nomes = escolhidas.map(p => primeiro(p.nome));
    const rot = escolhidas.length
      ? <span className="pessoa-escolhida"><span className="pessoas-fotos">{escolhidas.slice(0, 4).map(p => <span key={p.uid}>{foto(p)}</span>)}</span>
          <span>{nomes.length > 3 ? nomes.slice(0, 3).join(', ') + ' e mais ' + (nomes.length - 3) : nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : escolhidas[0].nome}</span></span>
      : <span className="pessoa-escolhida fraco">{vazio}</span>;
    return (
      <MenuSuspenso rotulo={rot} flutuante className="btn btn-outline pessoa-botao" titulo="As pessoas" dica="Marque uma ou mais pessoas"
        conteudo={() => (
          <div className="pessoa-lista" role="listbox" aria-multiselectable="true">
            {equipe.map(p => {
              const marcada = escolhidas.some(x => x.uid === p.uid);
              return (
                <button key={p.uid} type="button" className="popover-item" role="option" aria-selected={marcada} onClick={() => alternar(p)}>
                  {foto(p)}
                  <span className="popover-texto">{p.nome}</span>
                  {marcada && <Icone nome="check" width={16} height={16} />}
                </button>
              );
            })}
            {!equipe.length && <p className="hint">Ninguém na equipe.</p>}
          </div>
        )} />
    );
  }
  const rotulo = escolhidas.length ? (escolhidas.length <= 2 ? escolhidas.map(p => p.nome).join(' e ') : escolhidas.length + ' pessoas') : vazio;
  return (
    <MenuSuspenso rotulo={rotulo} className={'btn btn-ghost registro-escolha' + (escolhidas.length ? '' : ' vazio')} titulo="As pessoas" flutuante largura={260}
      conteudo={() => (
        <div className="menu-busca-lista">
          {equipe.map(p => {
            const marcada = escolhidas.some(x => x.uid === p.uid);
            return (
              <button key={p.uid} type="button" className="popover-item" role="menuitemcheckbox" aria-checked={marcada} onClick={() => alternar(p)}>
                <span className="popover-marca">{marcada && <Icone nome="check" />}</span><span className="popover-texto">{p.nome}</span>
              </button>
            );
          })}
          {!equipe.length && <p className="hint">Ninguém na equipe.</p>}
        </div>
      )} />
  );
}

/** pedir (o Sênior) ou marcar (o Diretor e o Dono: entra aprovada e todos veem) a reunião */
function NovaReuniao({ vm, fechar }: { vm: Vm; fechar: () => void }) {
  const direta = vm.papel === 'aprova';
  const [titulo, setTitulo] = useState('');
  const [data, setData] = useState('');
  const [hora, setHora] = useState('');
  const [link, setLink] = useState('');
  const [pauta, setPauta] = useState('');
  const [participantes, setParticipantes] = useState<Pessoa[]>([]);
  const [tipo, setTipo] = useState<tarefas.reunioes.TipoDaReuniao>('equipe');
  const [duracao, setDuracao] = useState(0);
  // pedir a confirmação de presença (Vitor, 18/11/2026: "uma opcao de marcar, de confirmar presenca"; "coloca no modo desenvolvedor,
  // essa funcao de fazer disparar no calendario, para eu testar"; publicada para todos)
  const [pedirPresenca, setPedirPresenca] = useState(false);
  const [indo, setIndo] = useState(false);
  const pedido = { titulo, pauta, link: tipo === 'live' ? link : '', quando: dataDoCampo(data, hora), participantes, tipo, duracao, pedirPresenca };
  const problema = vm.problemaDoPedido(pedido);
  const enviar = async () => { if (problema || indo) return; setIndo(true); if (await vm.pedir(pedido)) fechar(); else setIndo(false); };
  const alternar = (p: Pessoa) => setParticipantes(x => (x.some(y => y.uid === p.uid) ? x.filter(y => y.uid !== p.uid) : [...x, p]));
  return (
    <Janela titulo={direta ? 'Marcar reunião' : 'Solicitar reunião'} fechar={fechar}
      pe={<><span className="tarefas-barra-espaco" /><button type="button" className="btn btn-outline" onClick={fechar}>Cancelar</button>
        <button type="button" className="btn btn-primary" disabled={!!problema || indo} title={problema || undefined} onClick={() => void enviar()}><Icone nome={direta ? 'check' : 'envelope'} />{direta ? 'Marcar' : 'Solicitar'}</button></>}>
      <p className="registro-dica"><Icone nome="lampada" />{direta ? 'Marcada por você, a reunião já aparece para todos.' : 'Solicite a reunião com seus colegas preenchendo os dados abaixo.'}</p>
      <input className="tdl-janela-titulo" type="text" value={titulo} autoFocus maxLength={tarefas.MAIOR_TITULO_DO_COMUNICADO} placeholder="O assunto da reunião" aria-label="O assunto da reunião" onChange={e => setTitulo(e.target.value)} />
      <div className="registro-props">
        <Propriedade icone="list" rotulo="Tipo">
          <MenuSuspenso rotulo={tarefas.reunioes.rotuloDoTipoDaReuniao(tipo)} className="btn btn-ghost registro-escolha" titulo="O tipo da reunião" flutuante largura={220}
            itens={vm.tipos.map(t => ({ rotulo: t.rotulo, icone: t.valor === 'live' ? 'link' : 'usuario', marcado: t.valor === tipo, onClick: () => setTipo(t.valor) }))} />
        </Propriedade>
        <Propriedade icone="calendar" rotulo="Dia e hora">
          <span className="tdl-prazo-campos">
            <CampoData rotulo="Dia da reunião" valor={data} onMudar={setData} />
            <input type="time" value={hora} aria-label="Hora da reunião" onChange={e => setHora(e.target.value)} />
          </span>
        </Propriedade>
        <Propriedade icone="clock" rotulo="Duração">
          <MenuSuspenso rotulo={tarefas.reunioes.rotuloDaDuracao(duracao) || 'Escolher a duração'} className={'btn btn-ghost registro-escolha' + (duracao ? '' : ' vazio')} titulo="Quanto tempo dura" flutuante largura={180}
            itens={vm.duracoes.map(d => ({ rotulo: d.rotulo, marcado: d.valor === duracao, onClick: () => setDuracao(d.valor) }))} />
        </Propriedade>
        {!direta && <Propriedade icone="usuario" rotulo="Quem vai"><EscolherPessoas equipe={vm.equipe} escolhidas={participantes} alternar={alternar} vazio="Escolher os convidados" /></Propriedade>}
        <Propriedade icone="checkCircle" rotulo="Presença">
          <Interruptor ligado={pedirPresenca} onMudar={() => setPedirPresenca(v => !v)} rotulo="Pedir a confirmação de presença" />
          <span className="fraco registro-origem">{pedirPresenca ? 'aparece no calendário de cada um até confirmar' : 'pedir confirmação de presença'}</span>
        </Propriedade>
        {tipo === 'live' && <Propriedade icone="link" rotulo="Link da LIVE"><input type="url" value={link} onChange={e => setLink(e.target.value)} placeholder="https://…" aria-label="Link da LIVE" /></Propriedade>}
      </div>
      <div className="field">
        <label htmlFor="ini-pauta">{direta ? 'Texto' : 'Pauta'}</label>
        <textarea id="ini-pauta" rows={4} value={pauta} onChange={e => setPauta(e.target.value)} placeholder={direta ? 'O que a equipe precisa saber da reunião' : 'O que vai ser tratado'} />
      </div>
    </Janela>
  );
}

/** as solicitações: para o Diretor e o Dono, as que esperam a decisão; para o Sênior, os pedidos dele. Clicar abre o detalhe. */
function Solicitacoes({ vm, fechar, escolher }: { vm: Vm; fechar: () => void; escolher: (id: string) => void }) {
  return (
    <Janela titulo="Solicitações" fechar={fechar}>
      {vm.solicitacoes.length ? vm.solicitacoes.map(x => (
        <button key={x.id} type="button" className="card ini-solicitacao" onClick={() => { escolher(x.id); fechar(); }}>
          <span className="ini-solicitacao-topo"><b>{x.titulo}</b><SeloDaReuniao x={x} /></span>
          <span className="hint"><Icone nome="calendar" width={12} height={12} /> {x.quandoTexto}{x.duracaoTexto && ' · ' + x.duracaoTexto} · {x.tipoRotulo}</span>
          <span className="hint"><Icone nome="usuario" width={12} height={12} /> Pedida por {x.criadaPor.nome}{x.participantes.length > 0 && ' · com ' + x.participantes.map(p => p.nome).join(', ')}</span>
          {x.status === 'revisando' && x.prazoDaRevisao && <span className="hint">Resposta até {x.prazoDaRevisao.split('-').reverse().join('/')}</span>}
          {x.status === 'recusada' && x.observacao && <span><b>Justificativa:</b> {x.observacao}</span>}
        </button>
      )) : <Vazio compacto icone="calendar" titulo={vm.papel === 'aprova' ? 'Nenhuma reunião esperando a decisão' : 'Você ainda não pediu reunião'} />}
    </Janela>
  );
}

/** os botões do alto na aba Notificações; null para quem só participa (ficam os de sempre) */
export interface MeuAviso { id: string; titulo: string; quandoFoi: string; por: string; texto: string; fixado: boolean; destino: string; pedeRecebido: boolean; recebidos: string[]; faltam: string[] }

/**
 * As telas dos avisos e das reuniões (Vitor, 10/12/2026: "faz uma tela que eu consigo acessar avisos ja colocados e que eu consiga
 * criar um novo… mesma coisa reuniao, coloca tudo ai, inclusiva as solicitacoes"; depois "tem que deixar separado, seniores
 * solicitam reunioes e apenas diretores e donos que podem publicar avisos"): a dos avisos (só o Diretor e o Dono) e a das reuniões,
 * com as Solicitações numa aba; a busca, o Novo no alto, e o Editar e o Excluir em cada linha ("tem que ter a opcao de editar e
 * excluir, nao esquece").
 */
interface Mexer { titulo: string; texto: string; salvar: (titulo: string, texto: string) => void; excluir: () => void; tipo: 'aviso' | 'reunião' }

function BotoesDaLinha({ m, abrir }: { m: Mexer; abrir: (m: Mexer, o: 'editar' | 'excluir') => void }) {
  return (
    <span className="mural-linha-acoes">
      <button type="button" className="btn btn-ghost btn-icone" title={'Editar ' + (m.tipo === 'aviso' ? 'o aviso' : 'a reunião')} aria-label="Editar" onClick={() => abrir(m, 'editar')}><Icone nome="lapis" width={15} height={15} /></button>
      <button type="button" className="btn btn-ghost btn-icone" title={'Excluir ' + (m.tipo === 'aviso' ? 'o aviso' : 'a reunião')} aria-label="Excluir" onClick={() => abrir(m, 'excluir')}><Icone nome="lixeira" width={15} height={15} /></button>
    </span>
  );
}

function EditarOuExcluir({ m, o, fechar }: { m: Mexer; o: 'editar' | 'excluir'; fechar: () => void }) {
  const [titulo, setTitulo] = useState(m.titulo);
  const [texto, setTexto] = useState(m.texto);
  if (o === 'excluir') return (
    <Janela titulo={m.tipo === 'aviso' ? 'Excluir o aviso' : 'Excluir a reunião'} fechar={fechar} pe={<>
      <button type="button" className="btn btn-outline" onClick={fechar}>Cancelar</button>
      <button type="button" className="btn btn-danger" onClick={() => { m.excluir(); fechar(); }}><Icone nome="lixeira" />Excluir</button>
    </>}>
      <p>{m.tipo === 'aviso' ? 'O aviso' : 'A reunião'} <b>{m.titulo}</b> sai para todos. Não dá para desfazer.</p>
    </Janela>
  );
  return (
    <Janela titulo={m.tipo === 'aviso' ? 'Editar o aviso' : 'Editar a reunião'} fechar={fechar} pe={<>
      <button type="button" className="btn btn-outline" onClick={fechar}>Cancelar</button>
      <button type="button" className="btn btn-primary" disabled={!titulo.trim() && !texto.trim()} onClick={() => { m.salvar(titulo, texto); fechar(); }}><Icone nome="check" />Salvar</button>
    </>}>
      <input className="tdl-janela-titulo" maxLength={120} placeholder="Título" aria-label="Título" value={titulo} onChange={e => setTitulo(e.target.value)} />
      <textarea className="input mural-editar-texto" rows={6} placeholder="Texto" aria-label="Texto" value={texto} onChange={e => setTexto(e.target.value)} />
    </Janela>
  );
}

function TelaDoMural({ parte, avisos, vm, fechar, escolher, novo, editarAviso, apagarAviso }: {
  parte: 'avisos' | 'reunioes'; avisos: MeuAviso[]; vm: Vm; fechar: () => void; escolher: (id: string) => void; novo: () => void;
  editarAviso?: (id: string, titulo: string, texto: string) => void; apagarAviso?: (id: string) => void;
}) {
  const [aba, setAba] = useState<'reunioes' | 'solicitacoes'>('reunioes');
  const [busca, setBusca] = useState('');
  const [mexendo, setMexendo] = useState<{ m: Mexer; o: 'editar' | 'excluir' } | null>(null);
  const abrirMexer = (m: Mexer, o: 'editar' | 'excluir') => setMexendo({ m, o });
  const q = busca.trim().toLowerCase();
  const passa = (t: string) => !q || t.toLowerCase().includes(q);
  const listaAvisos = avisos.filter(a => passa(a.titulo + ' ' + a.texto + ' ' + a.por));
  const reunioes = vm.lista.filter(x => x.origem !== 'pedido' || x.status !== 'em-analise').filter(x => passa(x.titulo + ' ' + x.criadaPor.nome))
    .sort((a, b) => b.quando.localeCompare(a.quando));
  const solicitacoes = vm.solicitacoes.filter(x => passa(x.titulo + ' ' + x.criadaPor.nome));
  const abrir = (id: string) => { escolher(id); fechar(); };
  const mexerNaReuniao = (x: Item): Mexer => ({ tipo: 'reunião', titulo: x.titulo, texto: x.pauta, salvar: (t, p) => void vm.editar(x.id, t, p), excluir: () => void vm.apagar(x.id) });
  const LinhaDaReuniao = ({ x }: { x: Item }) => (
    <li className="mural-linha">
      <button type="button" className="meus-avisos-linha" onClick={() => abrir(x.id)}>
        <span className="meus-avisos-topo"><b>{x.fixada && <Icone nome="alfinete" width={13} height={13} />}{x.titulo}</b><SeloDaReuniao x={x} /></span>
        <span className="hint">{x.quandoTexto}{x.duracaoTexto && ' · ' + x.duracaoTexto} · {x.tipoRotulo}</span>
        <span className="hint">{x.origem === 'pedido' ? 'Pedida por ' : 'Marcada por '}{x.criadaPor.nome}{x.participantes.length > 0 && ' · com ' + x.participantes.map(p => p.nome.split(' ')[0]).join(', ')}</span>
        {x.status === 'recusada' && x.observacao && <span className="hint"><b>Justificativa:</b> {x.observacao}</span>}
      </button>
      {vm.podeMexer(x) && <BotoesDaLinha m={mexerNaReuniao(x)} abrir={abrirMexer} />}
    </li>
  );
  const ehAviso = parte === 'avisos';
  return (
    <Janela titulo={ehAviso ? 'Avisos' : 'Reuniões'} fechar={fechar}>
      <div className="avisos-tela-topo">
        <input type="search" className="input" placeholder={ehAviso ? 'Buscar nos avisos' : 'Buscar nas reuniões'} value={busca} onChange={e => setBusca(e.target.value)} aria-label="Buscar" />
        <button type="button" className="btn btn-primary" onClick={novo}><Icone nome="plus" />{ehAviso ? 'Novo aviso' : vm.papel === 'pede' ? 'Solicitar reunião' : 'Nova reunião'}</button>
      </div>
      {!ehAviso && (
        <div className="inbox-abas avisos-tela-abas" role="tablist">
          {([['reunioes', 'Reuniões', 0], ['solicitacoes', 'Solicitações', vm.pendentes]] as const).map(([id, rotulo, n]) => (
            <button key={id} type="button" role="tab" aria-selected={aba === id} className={'inbox-aba' + (aba === id ? ' on' : '')} onClick={() => setAba(id)}>
              {rotulo}{n > 0 && <span className="inbox-num">{n}</span>}
            </button>
          ))}
        </div>
      )}
      {ehAviso && (listaAvisos.length ? <ul className="meus-avisos">{listaAvisos.map(a => {
        const total = a.recebidos.length + a.faltam.length;
        return (
          <li key={a.id} className="mural-linha">
            <button type="button" className="meus-avisos-linha" onClick={() => abrir(a.id)}>
              <span className="meus-avisos-topo"><b>{a.fixado && <Icone nome="alfinete" width={13} height={13} />}{a.titulo}</b><span className="hint">{a.quandoFoi}</span></span>
              <span className="hint">{a.por} · {a.destino}</span>
              {a.pedeRecebido && total > 0 && (
                <span className="meus-avisos-recebido">
                  <span className="meus-avisos-barra"><i style={{ width: Math.round((a.recebidos.length / total) * 100) + '%' }} /></span>
                  <span>{a.recebidos.length} de {total} marcaram o Recebido{a.faltam.length ? ' · falta' + (a.faltam.length === 1 ? ' ' : 'm ') + a.faltam.slice(0, 4).join(', ') + (a.faltam.length > 4 ? ' e mais ' + (a.faltam.length - 4) : '') : ''}</span>
                </span>
              )}
            </button>
            {editarAviso && apagarAviso && <BotoesDaLinha abrir={abrirMexer} m={{ tipo: 'aviso', titulo: a.titulo, texto: a.texto, salvar: (t, x) => editarAviso(a.id, t, x), excluir: () => apagarAviso(a.id) }} />}
          </li>
        );
      })}</ul> : <Vazio compacto icone="mensagem" titulo={q ? 'Nenhum aviso com essa busca' : 'Nenhum aviso publicado'} />)}
      {!ehAviso && aba === 'reunioes' && (reunioes.length ? <ul className="meus-avisos">{reunioes.map(x => <LinhaDaReuniao key={x.id} x={x} />)}</ul>
        : <Vazio compacto icone="calendar" titulo={q ? 'Nenhuma reunião com essa busca' : 'Nenhuma reunião'} />)}
      {!ehAviso && aba === 'solicitacoes' && (solicitacoes.length ? <ul className="meus-avisos">{solicitacoes.map(x => <LinhaDaReuniao key={x.id} x={x} />)}</ul>
        : <Vazio compacto icone="caixaEntrada" titulo={vm.papel === 'aprova' ? 'Nenhuma reunião esperando a decisão' : 'Você ainda não pediu reunião'} />)}
      {mexendo && <EditarOuExcluir m={mexendo.m} o={mexendo.o} fechar={() => setMexendo(null)} />}
    </Janela>
  );
}

export function BotoesDasNotificacoes({ vm, escolher, discreto = false, meusAvisos, editarAviso, apagarAviso }: { vm: Vm; escolher: (id: string) => void; discreto?: boolean; meusAvisos?: MeuAviso[]; editarAviso?: (id: string, titulo: string, texto: string) => void; apagarAviso?: (id: string) => void }) {
  const [aberta, setAberta] = useState<'' | 'lista' | 'reuniao' | 'aviso' | 'escolher' | 'avisos' | 'reunioes'>('');
  const fechar = () => setAberta('');
  if (vm.papel === 'participa') return null;
  return (
    <>
      {discreto && meusAvisos ? <>
        {/* no Painel, separados (10/12/2026): os avisos só o Diretor e o Dono publicam; as reuniões, com as solicitações, todos que pedem ou marcam */}
        {vm.papel === 'aprova' && <button type="button" className="btn btn-outline" onClick={() => setAberta('avisos')}><Icone nome="mensagem" />Avisos</button>}
        <button type="button" className="btn btn-outline" onClick={() => setAberta('reunioes')}>
          <Icone nome="calendar" />Reuniões{vm.pendentes > 0 && <span className="tdl-aba-qtd">{vm.pendentes}</span>}
        </button>
      </> : <>
      <button type="button" className="btn btn-outline" onClick={() => setAberta('lista')}>
        <Icone nome="caixaEntrada" />Solicitações{vm.pendentes > 0 && <span className="tdl-aba-qtd">{vm.pendentes}</span>}
      </button>
      {vm.papel === 'pede'
        ? <button type="button" className={'btn ' + (discreto ? 'btn-outline' : 'btn-primary')} onClick={() => setAberta('reuniao')}><Icone nome="plus" />Solicitar reunião</button>
        : discreto
          ? <button type="button" className="btn btn-outline" onClick={() => setAberta('escolher')}><Icone nome="plus" />Adicionar aviso</button>
          : <MenuSuspenso rotulo="Adicionar aviso" icone="plus" className={'btn ' + (discreto ? 'btn-outline' : 'btn-primary')} direita largura={220} titulo="Adicionar aviso"
            itens={[
              { rotulo: 'Reunião', icone: 'calendar', onClick: () => setAberta('reuniao') },
              { rotulo: 'Aviso geral', icone: 'alert', onClick: () => setAberta('aviso') },
            ]} />}
      </>}
      {aberta === 'lista' && <Solicitacoes vm={vm} fechar={fechar} escolher={escolher} />}
      {aberta === 'avisos' && meusAvisos && <TelaDoMural parte="avisos" avisos={meusAvisos} vm={vm} fechar={fechar} escolher={escolher} novo={() => setAberta('aviso')} editarAviso={editarAviso} apagarAviso={apagarAviso} />}
      {aberta === 'reunioes' && <TelaDoMural parte="reunioes" avisos={[]} vm={vm} fechar={fechar} escolher={escolher} novo={() => setAberta('reuniao')} />}
      {aberta === 'reuniao' && <NovaReuniao vm={vm} fechar={fechar} />}
      {aberta === 'aviso' && <NovoComunicado tipo="aviso" fechar={fechar} />}
      {/* no Painel, a mesma janela do Nova tarefa (Vitor, 10/12/2026: "mesma cara de popup de nova tarefa") */}
      {aberta === 'escolher' && <OQueCriar<'reuniao' | 'aviso'> rotulo="O que você quer avisar?" semDestaque fechar={fechar} escolher={o => setAberta(o)} opcoes={[
        { id: 'reuniao', icone: 'calendar', titulo: 'Reunião', quando: 'Marcar uma reunião com a equipe ou com algumas pessoas.' },
        { id: 'aviso', icone: 'alert', titulo: 'Aviso geral', quando: 'Um comunicado para todos do escritório lerem.' },
      ]} />}
    </>
  );
}

/** um arquivo do fim da reunião: baixar o que tem; anexar (ou trocar) quando pode */
function Arquivo({ x, vm, qual, rotulo }: { x: Item; vm: Vm; qual: 'problema' | 'solucao'; rotulo: string }) {
  const a = x[qual];
  const pode = x.acoes.includes('anexar');
  return (
    <ul className="ini-anexos-lista ini-reuniao-arquivo">
      <li>
        <Icone nome="clipe" />
        <b>{rotulo}:</b>
        {a ? <button type="button" className="ini-abrir" title="Baixar" onClick={() => void vm.baixar(x.id, qual)}>{a.nome}</button> : <span className="fraco">ainda não anexado</span>}
        {pode && (
          <label className="btn btn-outline ini-reuniao-anexar">
            <Icone nome="upload" />{a ? 'Trocar' : 'Anexar'}
            <input type="file" accept={vm.aceita} className="sr-only" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void vm.anexar(x.id, qual, f); }} />
          </label>
        )}
      </li>
    </ul>
  );
}

/** o detalhe da reunião escolhida, com as ações de quem está vendo */
export function DetalheDaReuniao({ x, vm }: { x: Item; vm: Vm }) {
  const pinDev = useNovidade('notificacoes-no-perfil');
  const soConfirmar = useNovidade('notificacoes-no-perfil');
  // o Finalizar e o Cancelar abrem a janela que pergunta pelos arquivos (24/11/2026)
  const [encerrando, setEncerrando] = useState<'finalizar' | 'cancelar' | null>(null);
  const [obs, setObs] = useState('');
  const [prazo, setPrazo] = useState('');
  const [nova, setNova] = useState({ data: '', hora: '' });
  const [comentario, setComentario] = useState('');
  const [recusando, setRecusando] = useState(false);
  const [comentando, setComentando] = useState(false);
  // o texto só sai do campo depois de gravado
  const comentar = async () => { setComentando(true); const foi = await vm.comentar(x.id, comentario); setComentando(false); if (foi) setComentario(''); };
  const pode = (a: tarefas.reunioes.AcaoDaReuniao) => x.acoes.includes(a);
  const presenca = (p: Pessoa) => { const r = x.presencas.find(y => y.uid === p.uid); return r ? (r.vai ? ' · vai' : ' · não vai') : ' · sem resposta'; };
  return (
    <section className="card ini-detalhe ini-reuniao">
      {encerrando && <JanelaDeEncerrar x={x} modo={encerrando} vm={vm} fechar={() => setEncerrando(null)} />}
      <div className="ini-detalhe-topo">
        <h2>{x.titulo}</h2>
        <SeloDaReuniao x={x} />
      </div>
      <div className="registro-props">
        <Propriedade icone="calendar" rotulo="Quando"><span><b>{x.quandoTexto}</b>{x.duracaoTexto && <span className="fraco"> · {x.duracaoTexto}</span>}</span></Propriedade>
        <Propriedade icone="list" rotulo="Tipo"><span>{x.tipoRotulo}</span></Propriedade>
        <Propriedade icone="usuario" rotulo={x.origem === 'direta' ? 'Marcada por' : 'Pedida por'}><span>{x.criadaPor.nome} · {x.pedidaEm}</span></Propriedade>
        <Propriedade icone="usuario" rotulo="Quem vai">
          <span>{x.participantes.length ? x.participantes.map(p => p.nome + presenca(p)).join(', ') : (x.origem === 'direta' ? 'Todos' : '—')}{x.comDiretor && x.origem === 'pedido' && <span className="fraco"> · com o Diretor</span>}</span>
        </Propriedade>
        {x.link && <Propriedade icone="link" rotulo="Link"><a href={x.link} target="_blank" rel="noopener noreferrer">{x.link}</a></Propriedade>}
        {x.status === 'revisando' && x.prazoDaRevisao && <Propriedade icone="clock" rotulo="Resposta até"><span>{x.prazoDaRevisao.split('-').reverse().join('/')}</span></Propriedade>}
        {x.decididoPor && <Propriedade icone="check" rotulo={x.status === 'recusada' ? 'Recusada por' : 'Aprovada por'}><span>{x.decididoPor}{x.observacao && <><br /><b>{x.status === 'recusada' ? 'Justificativa' : 'Observação'}:</b> {x.observacao}</>}</span></Propriedade>}
      </div>
      <p className="ini-detalhe-texto">{x.pauta}</p>

      {(x.statusAgora === 'em-andamento' || x.problema || x.solucao) && (
        <>
          <h3 className="ini-tarefa-sub">O fim da reunião</h3>
          <Arquivo x={x} vm={vm} qual="problema" rotulo="Problema identificado" />
          <Arquivo x={x} vm={vm} qual="solucao" rotulo="Solução proposta" />
        </>
      )}
      {(x.comentarios.length > 0 || x.status === 'finalizada') && (
        <>
          <h3 className="ini-tarefa-sub">Comentários</h3>
          {x.comentarios.map(c => <p key={c.uid} className="ini-reuniao-comentario"><b>{c.nome}:</b> {c.texto}</p>)}
          {x.faltaComentar.length > 0 && <p className="hint">Falta comentar: {x.faltaComentar.join(', ')}</p>}
        </>
      )}
      {x.souResponsavel && x.semResposta.length > 0 && (x.status === 'aprovada' || x.status === 'remarcada') && <p className="hint">Ainda não responderam se vão: {x.semResposta.join(', ')}</p>}

      <div className="ini-reuniao-acoes">
        {pode('iniciar') && (
          <div className="ini-reuniao-linha">
            <span>Começou? O card da reunião fica vermelho, piscando, até você iniciar.</span>
            <button type="button" className="btn btn-primary" onClick={() => void vm.iniciar(x.id)}><Icone nome="check" />Iniciar reunião</button>
          </div>
        )}
        {pode('confirmar') && (
          <div className="ini-reuniao-linha">
            {/* no dev, só o Confirmar (Vitor, 10/12/2026: "deixa apenas um botao de confirmar") */}
            {soConfirmar ? <>
              <span>{x.minhaPresenca ? 'Presença confirmada.' : 'Confirme a sua presença.'}</span>
              {!x.minhaPresenca && <button type="button" className="btn btn-primary" onClick={() => void vm.confirmar(x.id, true)}><Icone nome="check" />Confirmar presença</button>}
            </> : <>
            <span>Você vai?{x.minhaPresenca != null && <span className="fraco"> (respondeu: {x.minhaPresenca ? 'vou' : 'não vou'})</span>}</span>
            <button type="button" className={'btn ' + (x.minhaPresenca === true ? 'btn-primary' : 'btn-outline')} onClick={() => void vm.confirmar(x.id, true)}><Icone nome="check" />Vou</button>
            <button type="button" className={'btn ' + (x.minhaPresenca === false ? 'btn-primary' : 'btn-outline')} onClick={() => void vm.confirmar(x.id, false)}><Icone nome="x" />Não vou</button>
            </>}
          </div>
        )}
        {pode('revisar') && (
          <div className="ini-reuniao-linha">
            <span>Revisar, com resposta até</span>
            <CampoData rotulo="Prazo da resposta" valor={prazo} onMudar={setPrazo} />
            <button type="button" className="btn btn-outline" disabled={!tarefas.delegadas.prazoDaTela(prazo)} onClick={() => { const p = tarefas.delegadas.prazoDaTela(prazo); if (p) void vm.revisar(x.id, p); }}><Icone nome="clock" />Revisando</button>
          </div>
        )}
        {pode('aprovar') && (
          <div className="ini-reuniao-linha">
            <input type="text" value={obs} maxLength={tarefas.reunioes.MAIOR_OBSERVACAO} placeholder="Observação (opcional)" aria-label="Observação" onChange={e => setObs(e.target.value)} />
            <button type="button" className="btn btn-outline" onClick={() => setRecusando(true)}><Icone nome="x" />Recusar</button>
            <button type="button" className="btn btn-primary" onClick={() => void vm.decidir(x.id, true, obs)}><Icone nome="check" />Aprovar</button>
          </div>
        )}
        {pode('remarcar') && (
          <div className="ini-reuniao-linha">
            <span>Remarcar para</span>
            <CampoData rotulo="Novo dia" valor={nova.data} onMudar={v => setNova(n => ({ ...n, data: v }))} />
            <input type="time" value={nova.hora} aria-label="Nova hora" onChange={e => setNova(n => ({ ...n, hora: e.target.value }))} />
            <button type="button" className="btn btn-outline" disabled={!dataDoCampo(nova.data, nova.hora)} onClick={() => void vm.remarcar(x.id, dataDoCampo(nova.data, nova.hora))}><Icone nome="repeat" />Remarcar</button>
          </div>
        )}
        {pode('fixar') && (
          <div className="ini-reuniao-linha">
            <span>{x.fixada ? 'Fixada no Painel: quem foi convidado vê o card e baixa os arquivos.' : 'Fixar no Painel, para quem foi convidado ter os arquivos à mão.'}</span>
            <button type="button" className={'btn ' + (x.fixada ? 'btn-outline' : 'btn-primary')} onClick={() => void vm.fixar(x.id, !x.fixada)}><Icone nome={pinDev ? 'alfinete' : 'mapaPin'} />{x.fixada ? 'Tirar do Painel' : 'Fixar no Painel'}</button>
          </div>
        )}
        {pode('cancelar') && (
          <div className="ini-reuniao-linha">
            <span>Não vai acontecer? Todos veem "Cancelada" no Painel por 24 h.</span>
            <button type="button" className="btn btn-outline" onClick={() => setEncerrando('cancelar')}><Icone nome="x" />Cancelar a reunião</button>
          </div>
        )}
        {pode('finalizar') && (
          <div className="ini-reuniao-linha">
            <span>{x.origem === 'direta' ? 'Finalizada, a reunião fica Encerrada.' : 'Finalizada, quem participou comenta o que achou.'}</span>
            <button type="button" className="btn btn-primary" onClick={() => setEncerrando('finalizar')}><Icone nome="check" />Finalizar</button>
          </div>
        )}
        {pode('comentar') && (
          <div className="ini-reuniao-linha">
            <textarea rows={2} value={comentario} maxLength={tarefas.reunioes.MAIOR_COMENTARIO} placeholder="O que achou da reunião (ou algum comentário a mais)" aria-label="O seu comentário" disabled={comentando} onChange={e => setComentario(e.target.value)} />
            <button type="button" className="btn btn-primary" disabled={!comentario.trim() || comentando} onClick={() => void comentar()}><Icone nome="mensagem" />Comentar</button>
          </div>
        )}
        {pode('encerrar') && (
          <div className="ini-reuniao-linha">
            <span>Os arquivos e os comentários estão completos.</span>
            <button type="button" className="btn btn-primary" onClick={() => void vm.encerrar(x.id)}><Icone nome="check" />Encerrar</button>
          </div>
        )}
      </div>
      {recusando && <ConfirmarRecusa x={x} vm={vm} fechar={() => setRecusando(false)} />}
      {x.historico.length > 0 && <p className="hint ini-reuniao-historico">{x.historico.slice(-4).map(h => h.por + ': ' + h.texto).join(' · ')}</p>}
    </section>
  );
}

/** a confirmação da recusa (Vitor, 13/11/2026: "Confirmacao de recusa tambem… Tem que ter justificativa da recusa… Para que o
 * senior saiba"): a justificativa é obrigatória e quem pediu a vê no detalhe e nas Solicitações */
function ConfirmarRecusa({ x, vm, fechar }: { x: Item; vm: Vm; fechar: () => void }) {
  const [justificativa, setJustificativa] = useState('');
  const problema = vm.problemaDaRecusa(justificativa);
  const [indo, setIndo] = useState(false);
  const recusar = async () => { setIndo(true); if (await vm.decidir(x.id, false, justificativa)) fechar(); else setIndo(false); };
  return (
    <Janela titulo="Recusar a reunião" fechar={fechar}
      pe={<><span className="tarefas-barra-espaco" /><button type="button" className="btn btn-outline" onClick={fechar}>Cancelar</button>
        <button type="button" className="btn btn-danger" disabled={!!problema || indo} title={problema || undefined} onClick={() => void recusar()}><Icone nome="x" />Recusar a reunião</button></>}>
      <p className="registro-dica"><Icone nome="lampada" />Recusar "{x.titulo}", pedida por {x.criadaPor.nome}? A justificativa aparece para quem pediu.</p>
      <div className="field">
        <label htmlFor="ini-recusa">Justificativa</label>
        <textarea id="ini-recusa" rows={4} autoFocus value={justificativa} maxLength={tarefas.reunioes.MAIOR_OBSERVACAO} onChange={e => setJustificativa(e.target.value)} placeholder="Por que a reunião foi recusada" />
      </div>
    </Janela>
  );
}
