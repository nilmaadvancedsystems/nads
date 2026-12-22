// O Painel do Início novo (o print do Dashboard), em duas colunas. À esquerda, o calendário do mês (os dias com prazo ou
// reunião têm a bolinha; clicar num dia mostra as tarefas dele) e o Quadro de avisos (as próximas reuniões, das Notificações;
// Vitor, 13/11/2026: "pode trocar o nome para Quadro de avisos"). O que pede confirmação (a presença na reunião, o Recebido
// do aviso) fica por cima do calendário, com ele embaçado, até a pessoa responder. À direita, as
// próximas tarefas (a caixinha conclui) e as delegadas por mim (no lugar do acompanhamento de tempo). O "Por cliente" e os
// "Comentários novos" saíram (Vitor, 13/11/2026: "Pode deletar essas duas sessoes").
import { createPortal } from 'react-dom';
import { BotaoIcone, CalendarioDoMes, Icone, Vazio, type NomeIcone } from '@nads/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { usePopupSozinho } from '../../../../../comum/modoDesenvolvedor';
import { useNovidade } from '../../../../../comum/novidades';
import { SeloDoStatus } from '../../delegador/partes/SelosDaTarefa';
import type { PessoaComFoto, useInicioNovo } from '../useInicioNovo';
import { JanelaDeRemarcar } from './ReunioesDoInicio';
import { CorujaDoAviso } from './CorujaDoAviso';
import { tarefas } from '@nads/core';
import { fecharPopupDeTeste, usePopupDeTeste } from '../../../casca/popupsDeTeste';
import { usePendenciasDoInicio } from '../usePendenciasDoInicio';
import { useBaterPonto } from '../../ponto/useBaterPonto';

type Vm = ReturnType<typeof useInicioNovo>;

/** a foto de perfil (ou as iniciais), redonda */
export function Foto({ p }: { p: PessoaComFoto }) {
  return <span className="pessoa-foto" title={p.nome} aria-hidden="true">{p.foto ? <img src={p.foto} alt="" /> : p.iniciais}</span>;
}

function Cartao({ titulo, acao, children }: { titulo: ReactNode; acao?: ReactNode; children: ReactNode }) {
  return (
    <section className="card ini-cartao">
      <div className="card-head"><h3>{titulo}</h3>{acao}</div>
      {children}
    </section>
  );
}

/** Meu ponto (17/12/2026, "deixa algo no inicio"): as batidas de hoje, entrada e saída aos pares, e o bater. */
function PontoDoInicio() {
  const vm = useBaterPonto();
  if (!vm.aparece) return null;
  const pares = Array.from({ length: Math.max(1, Math.ceil(vm.horas.length / 2)) }, (_, i) => [vm.horas[i * 2], vm.horas[i * 2 + 1]] as const);
  return (
    <Cartao titulo="Meu ponto" acao={<button type="button" className="btn btn-primary btn-sm" disabled={vm.batendo} onClick={() => void vm.bater()}>
      <Icone nome="clock" width={16} height={16} />{vm.batendo ? 'Batendo…' : 'Bater ' + vm.qual}</button>}>
      {pares.map(([entrada, saida], i) => (
        <div key={i} className="ini-linha">
          <span className="ini-marca"><Icone nome="clock" width={18} height={18} /></span>
          <span className="ini-linha-texto">Entrada <b className="num">{entrada ?? '—'}</b></span>
          <span className="hint">Saída <b className="num">{saida ?? '—'}</b></span>
        </div>
      ))}
      <p className="hint ini-ponto-nota">{vm.horas.length ? 'Hoje. ' : 'Nenhuma batida hoje. '}A hora é a do servidor; errou, fale com o Diretor.</p>
    </Cartao>
  );
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const quantas = (n: number) => n + (n === 1 ? ' tarefa' : ' tarefas');

/** O tempo por extenso: "24 min", "6h", "6h 24min" (Vitor, 13/11/2026: o "06:24" sozinho não dizia o que era). */
function tempoPorExtenso(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (!h) return m + ' min';
  return m ? h + 'h ' + m + 'min' : h + 'h';
}

/**
 * O cronômetro da em andamento ou pausada (horas e minutos trabalhados, por extenso, com o relógio pequeno numa linha só): o
 * número se redesenha sozinho na virada de cada minuto; o relógio pisca enquanto anda e para quando ela pausa (Vitor,
 * 13/11/2026: "Icone relogio buugado, deixa ele animado, em progresso o icone fica piscando, se ela pausar, para de piscar").
 */
function Cronometro({ minutos, andando }: { minutos: (agora: Date) => number; andando: boolean }) {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    if (!andando) return;
    const id = setTimeout(() => setAgora(new Date()), 60_000 - (Date.now() % 60_000) + 50);
    return () => clearTimeout(id);
  }, [agora, andando]);
  const tempo = tempoPorExtenso(minutos(agora));
  return (
    <span className={'hint num ini-cronometro' + (andando ? ' andando' : '')}
      title={(andando ? 'Em andamento: ' : 'Pausada: ') + tempo + ' de trabalho desde que foi iniciada (conta só o horário de expediente)'}>
      <Icone nome="clock" />{tempo + ' de trabalho'}
    </span>
  );
}

export function PainelDoInicio({ vm }: { vm: Vm }) {
  const c = vm.calendario;
  // o sino de cobrar (a novidade 'cobrar-tarefa', aprovada para todos em 13/11/2026)
  const cobrarLigado = useNovidade('cobrar-tarefa');
  // com a janela grande da cobrança (16/11/2026), o Cobrada da lista fica só o sino
  const discreta = useNovidade('cobranca-notificada');
  // o Minhas tarefas sem o (n) ao lado do título (só no dev, com a central de notificações)
  const semNumero = useNovidade('notificacoes-no-perfil');
  // no dev, o alfinete de fixar no lugar do pin de mapa (10/12/2026: "ta parecendo localizacao")
  const pin = semNumero ? 'alfinete' as const : 'mapaPin' as const;
  // o exemplo do ⚡ Dados de teste (10/12/2026): a reunião pedindo a presença ou o aviso pedindo o Recebido; os botões só fecham
  const teste = usePopupDeTeste();
  // no dev, nada abre sozinho: o que pede confirmação fica nas Notificações (11/12/2026)
  const sozinho = usePopupSozinho();
  const exemplo = teste === 'confirmar-reuniao' ? { tipo: 'reuniao' as const, id: 'exemplo', titulo: 'Fechamento de dezembro', texto: 'Os balancetes que faltam e as pendências do Felipe.', quem: 'Heverton', quando: 'sex., 12/12, 09:00' }
    : teste === 'confirmar-aviso' ? { tipo: 'aviso' as const, id: 'exemplo', titulo: 'Expediente de fim de ano', texto: 'Nos dias 24 e 31 o escritório fecha às 13h.', quem: 'Direção', quando: 'hoje' }
    // os avisos prontos com a corujinha (10/12/2026)
    : teste?.startsWith('modelo-') ? (() => {
      const m = tarefas.MODELOS_DE_AVISO.find(x => 'modelo-' + x.valor === teste)!;
      return { tipo: 'aviso' as const, id: 'exemplo', titulo: m.titulo, texto: m.texto as string, quem: 'Direção', quando: 'agora', modelo: m.valor as tarefas.ModeloDeAviso };
    })() : null;
  // no dev, a reunião a confirmar sai do calendário e fica só nas Notificações (Vitor, 10/12/2026: "coloca em notificacao")
  const p = (semNumero ? (exemplo?.tipo === 'reuniao' ? null : exemplo) : exemplo) || (sozinho ? vm.paraConfirmar.find(x => !semNumero || x.tipo !== 'reuniao') : undefined);
  const doExemplo = !!exemplo;
  // no dev, o aviso que pede o Recebido vira uma janela por cima de tudo, sem fechar, até marcar Recebido (Vitor, 10/12/2026:
  // "esse tipo de aviso, deixa em uma popup permanente ate ser marcado recebido")
  const avisoEmJanela = semNumero && p?.tipo === 'aviso' ? p : null;
  const modeloDoPopup = (avisoEmJanela as { modelo?: tarefas.ModeloDeAviso } | null)?.modelo;
  const receber = () => { if (doExemplo) fecharPopupDeTeste(); else if (avisoEmJanela) void vm.marcarRecebido(avisoEmJanela.id); };
  const abrir = (id: string) => { vm.escolherComunicado(id); vm.mudarAba('notificacoes'); };
  // no dev, o aviso do quadro abre só os detalhes numa janela de vidro (Vitor, 10/12/2026: "nesse botao de abrir so vai ter os
  // detalhes em uma popup de vidro")
  const [vendo, setVendo] = useState<string | null>(null);
  // a cobrança que está gravando: o sino trava para um duplo clique não cobrar duas vezes
  const [cobrando, setCobrando] = useState<string | null>(null);
  const avisoVisto = vendo ? vm.avisosNoQuadro.find(a => a.id === vendo) : undefined;
  useEffect(() => {
    if (!vendo) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setVendo(null); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [vendo]);
  // a reunião sendo remarcada (ou cancelada) pelo card (24/11/2026)
  const [remarcando, setRemarcando] = useState<string | null>(null);
  const daJanela = remarcando ? vm.reunioesVm.lista.find(x => x.id === remarcando) : undefined;
  return (
    <div className="ini-painel">
      {daJanela && <JanelaDeRemarcar id={daJanela.id} titulo={daJanela.titulo} quando={daJanela.quandoTexto} podeCancelar={daJanela.acoes.includes('cancelar')}
        vm={vm.reunioesVm} fechar={() => setRemarcando(null)} />}
      {avisoVisto && createPortal(
        <div className="modal-overlay pc-fundo pc-vidro-fundo" onClick={e => { if (e.target === e.currentTarget) setVendo(null); }}>
          <div className="modal pc pc-vidro" role="dialog" aria-modal="true" aria-labelledby="pc-vidro-titulo">
            {avisoVisto.modelo && avisoVisto.modelo !== 'chama' && <CorujaDoAviso modelo={avisoVisto.modelo} />}
            <div className="pc-topo">
              <span className="pc-icone" aria-hidden="true"><Icone nome={avisoVisto.fixado ? 'alfinete' : 'sino'} /></span>
              <span className="pc-rotulo">{avisoVisto.tipoRotulo || 'Aviso'}</span>
              <span className="pc-meta">{[avisoVisto.por, avisoVisto.quandoFoi].filter(Boolean).join(' · ')}</span>
              <button type="button" className="janela-x pc-vidro-x" aria-label="Fechar" title="Fechar (Esc)" onClick={() => setVendo(null)}><Icone nome="x" /></button>
            </div>
            <h2 id="pc-vidro-titulo" className="pc-titulo">{avisoVisto.titulo}</h2>
            {avisoVisto.texto && avisoVisto.texto !== avisoVisto.titulo && <p className="pc-texto">{avisoVisto.texto}</p>}
            {avisoVisto.link && <p className="pc-texto"><a href={avisoVisto.link} target="_blank" rel="noreferrer">{avisoVisto.link}</a></p>}
            {/* sem o rodapé "Fixado na tela inicial · Para Todos": o pin no alto já diz que é fixado (10/12/2026: "remove isso, so deixa o pin") */}
            {avisoVisto.precisaReceber && (
              <div className="pc-acoes">
                <button type="button" className="btn btn-primary" onClick={() => { void vm.marcarRecebido(avisoVisto.id); setVendo(null); }}><Icone nome="check" />Recebido</button>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
      <div className="ini-coluna">
        <Cartao titulo="Calendário">
          <div className="ini-calendario-caixa">
            {avisoEmJanela && createPortal(
              <div className="modal-overlay pc-fundo">
                {/* clean (Vitor, 10/12/2026: "quero algo mais clean"): o rótulo pequeno no alto, o título, o texto e o Recebido à direita */}
                <div className="modal pc" role="alertdialog" aria-modal="true" aria-labelledby="pc-aviso-titulo">
                  <>
                      {modeloDoPopup && modeloDoPopup !== 'chama' && <CorujaDoAviso key={modeloDoPopup} modelo={modeloDoPopup} />}
                      <div className="pc-topo">
                        <span className="pc-icone" aria-hidden="true"><Icone nome="sino" /></span>
                        <span className="pc-rotulo">Comunicado</span>
                        <span className="pc-meta">{[avisoEmJanela.quem, avisoEmJanela.quando].filter(Boolean).join(' · ')}</span>
                      </div>
                      <h2 id="pc-aviso-titulo" className="pc-titulo">{avisoEmJanela.titulo}</h2>
                      {avisoEmJanela.texto && <p className="pc-texto">{avisoEmJanela.texto}</p>}
                      <div className="pc-acoes">
                        <button type="button" className="btn btn-primary" autoFocus onClick={receber}><Icone nome="check" />Recebido</button>
                      </div>
                    </>
                </div>
              </div>,
              document.body,
            )}
            <div className={p && !avisoEmJanela ? 'ini-calendario-embacado' : undefined} aria-hidden={p && !avisoEmJanela ? true : undefined}>
              <CalendarioDoMes mes={c.mes} hoje={c.hoje} marcados={c.marcados} feriados={c.feriados} escolhido={c.dia} onDia={c.escolher} onMes={c.setMes} dicaDoMarcado={n => quantas(n) + ' ou reuniões'} />
            </div>
            {p && !avisoEmJanela && (
              <div className="ini-calendario-aviso" role="alertdialog" aria-label={p.tipo === 'reuniao' ? 'Reunião: confirme a presença' : 'Aviso: confirme que leu'}>
                <div className="card ini-calendario-cartao">
                  {/* sem o "Aviso: confirme que leu", o Abrir e o "+1 esperando" (Vitor, 18/11/2026); a reunião mantém o selo */}
                  {p.tipo === 'reuniao' && <span className="badge badge-suave badge-warn">Reunião: confirme a presença</span>}
                  <b>{p.titulo}</b>
                  <span className="hint">{[p.quem, p.quando].filter(Boolean).join(' · ')}</span>
                  {p.texto && <p className="ini-calendario-texto">{p.texto}</p>}
                  <div className="ini-reuniao-linha">
                    {p.tipo === 'reuniao' ? <>
                      <button type="button" className="btn btn-primary" onClick={() => (doExemplo ? fecharPopupDeTeste() : vm.reunioesVm.confirmar(p.id, true))}><Icone nome="check" />Confirmar presença</button>
                      <button type="button" className="btn btn-outline" onClick={() => (doExemplo ? fecharPopupDeTeste() : vm.reunioesVm.confirmar(p.id, false))}>Não vou</button>
                    </> : <button type="button" className="btn btn-primary" onClick={() => (doExemplo ? fecharPopupDeTeste() : void vm.marcarRecebido(p.id))}><Icone nome="check" />Recebido</button>}
                  </div>
                </div>
              </div>
            )}
          </div>
          {c.feriadosDoMes.length > 0 && (
            <ul className="ini-feriados" aria-label="Feriados do mês">
              {c.feriadosDoMes.map(f => (
                <li key={f.data} className={'ini-feriado ' + f.tipo + (f.passou ? ' passou' : '')}>
                  <span className="ini-feriado-dia">{f.dia}</span>
                  <span className="ini-feriado-nome">{f.nome === f.rotulo ? f.rotulo : f.nome}</span>
                  {f.nome !== f.rotulo && <span className="hint">{f.rotulo}</span>}
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </div>
      <div className="ini-coluna">
        {/* o Quadro de avisos sem a caixa: só os cards, das reuniões e dos avisos (Vitor, 18/11/2026: "tira essa box e deixa so os
            cards, tanto de aviso quanto de reuniao"; publicado para todos em 18/11/2026) */}
        {(vm.reunioes.length + vm.avisosNoQuadro.length + vm.reunioesVm.fixadas.length > 0) && (
          <div className="ini-quadro-lista ini-quadro-solto" aria-label="Quadro de avisos">
            {/* as reuniões fixadas pelo Diretor ou pelo Dono (24/11/2026): o alfinete no lugar da data, abre com os arquivos */}
            {vm.reunioesVm.fixadas.map(x => {
              const arquivos = !!(x.problema || x.solucao);
              return (
                // com os arquivos, o download no lugar da data e o Baixar ao passar o mouse (24/11/2026); no texto, Cancelada ou Finalizada
                <CardDoQuadro key={'f' + x.id} abrir={() => abrir(x.id)}
                  acao={arquivos ? { rotulo: 'Baixar', fazer: () => void vm.reunioesVm.baixarArquivos(x.id) } : null}
                  extra={x.acoes.includes('fixar') ? { rotulo: 'Tirar', icone: 'x', fazer: () => void vm.reunioesVm.fixar(x.id, false) } : null}
                  marca={<span className={'ini-quadro-dia ini-quadro-fixada' + (arquivos ? ' ini-quadro-baixar' : '')} aria-hidden="true"><Icone nome={arquivos ? 'download' : pin} /></span>}
                  titulo={x.titulo} detalhe={(x.status === 'cancelada' ? 'Cancelada' : 'Finalizada') + ' · fixada'} pendente={false} />
              );
            })}
            {/* ao passar o mouse, o card embaça e aparece o botão (Vitor, 18/11/2026): a presença, o Recebido ou o Abrir */}
            {vm.reunioes.map(r => r.mudanca ? (
              // a cancelada e o dia de antes da remarcada, por 24 h (24/11/2026): o ícone no lugar da data
              // a cancelada e a finalizada (24/11/2026: "um botão de download, no lugar da data e ao inves de ter. 24/11, 7:30, fica
              // cancelada ou finalizada"): com os arquivos, o download no lugar da data e o Baixar ao passar o mouse
              <CardDoQuadro key={'m' + r.id + r.mudanca} abrir={() => abrir(r.id)} mudou={r.mudanca}
                acao={r.mudanca !== 'remarcada' && r.temArquivos ? { rotulo: 'Baixar', fazer: () => void vm.reunioesVm.baixarArquivos(r.id) } : null}
                marca={r.mudanca === 'remarcada'
                  ? <span className="ini-quadro-dia" aria-hidden="true"><Icone nome="repeat" /><small>{r.quando.slice(8, 10)} {r.quando ? MESES[Number(r.quando.slice(5, 7)) - 1] : ''}</small></span>
                  : <span className={'ini-quadro-dia' + (r.temArquivos ? ' ini-quadro-baixar' : '')} aria-hidden="true"><Icone nome={r.temArquivos ? 'download' : r.mudanca === 'cancelada' ? 'x' : 'check'} /></span>}
                titulo={r.tituloNaLista} detalhe={r.mudanca === 'cancelada' ? 'Cancelada' : r.mudanca === 'finalizada' ? 'Finalizada' : 'Remarcada para ' + r.quandoNovo} pendente={false} />
            ) : (
              <CardDoQuadro key={'r' + r.id} abrir={() => abrir(r.id)}
                extra={r.podeRemarcar ? { rotulo: 'Remarcar', fazer: () => setRemarcando(r.id) } : null}
                // o Recebido da reunião vale como "vou" (Vitor, 18/11/2026, a opção 2): só o nome do botão muda
                // quem criou inicia pelo card (24/11/2026): o vermelho piscando para
                acao={r.podeIniciar ? { rotulo: 'Iniciar reunião', fazer: () => vm.reunioesVm.iniciar(r.id) }
                  : r.espera === 'presenca' ? { rotulo: 'Recebido', fazer: () => vm.reunioesVm.confirmar(r.id, true) }
                  : r.espera === 'recebido' ? { rotulo: 'Recebido', fazer: () => void vm.marcarRecebido(r.id) } : null}
                marca={<span className="ini-quadro-dia" aria-hidden="true"><b>{r.quando ? r.quando.slice(8, 10) : '—'}</b><small>{r.quando ? MESES[Number(r.quando.slice(5, 7)) - 1] : ''}</small></span>}
                titulo={r.tituloNaLista} detalhe={'Reunião · ' + r.reuniao} pendente={!!r.espera} noDia={r.pisca} />
            ))}
            {vm.avisosNoQuadro.map(a => (
              <CardDoQuadro key={'a' + a.id} abrir={() => (semNumero ? setVendo(a.id) : abrir(a.id))} aviso fixado={semNumero && a.fixado}
                acao={a.precisaReceber ? { rotulo: 'Recebido', fazer: () => void vm.marcarRecebido(a.id) } : null}
                marca={semNumero && a.fixado ? <AlfineteRealista /> : <span className="ini-quadro-dia" aria-hidden="true"><Icone nome={a.fixado ? pin : 'sino'} /></span>}
                titulo={a.titulo} detalhe={a.detalhe} pendente={a.precisaReceber} />
            ))}
          </div>
        )}
        {/* o ponto de quem bate pelo nads (17/12/2026, meio período): as batidas de hoje e o botão; só para quem está ligado */}
        <PontoDoInicio />
        {/* as pendências das certidões das empresas da pessoa (01/12/2026): só aparece quando há alguma */}
        <PendenciasDoInicio />
        {/* a dica "Passe o mouse em cima do aviso e marque recebido" saiu (27/11/2026: "remove isso") */}
        {/* sem o número no dev (Vitor, 10/12/2026: "tira isso") */}
        <Cartao titulo={<>{vm.proximas.titulo}{!semNumero && <> <span className="fraco num">({vm.proximas.total})</span></>}</>}
          acao={c.dia ? <button type="button" className="btn btn-ghost" onClick={() => c.escolher(null)}><Icone nome="x" />Todas</button>
            : <button type="button" className="btn btn-ghost" onClick={() => vm.mudarAba('tarefas')}>Ver todas<Icone nome="chevronRight" /></button>}>
          {vm.proximas.reunioes.map(r => (
            <div key={'reuniao-' + r.id} className="ini-linha ini-reuniao-do-dia">
              <span className="ini-marca"><Icone nome="calendar" /></span>
              <button type="button" className="ini-linha-texto ini-abrir" onClick={() => abrir(r.id)}><b>{r.titulo}</b><span className="hint"> · Reunião</span></button>
              <span className="hint num">{[r.hora, r.duracao].filter(Boolean).join(' · ')}</span>
            </div>
          ))}
          {vm.proximas.linhas.length ? vm.proximas.linhas.map(t => (
            <div key={t.id} className="ini-linha">
              {/* delegada por outra pessoa: a foto dela no lugar da caixinha (27/11/2026); a minha, a caixinha de concluir */}
              <span className="ini-marca">{t.delegadaPor
                ? <span title={'Delegada por ' + t.delegadaPor.nome}><Foto p={t.delegadaPor} /></span>
                : <button type="button" className="subnav-caixa vazia" title="Concluir" aria-label={'Concluir ' + t.titulo} onClick={t.concluir} />}</span>
              {/* a empresa em cima e a tarefa embaixo, como nas delegadas (27/11/2026); sem empresa, só a tarefa */}
              <span className="ini-linha-texto">
                <button type="button" className="ini-abrir" onClick={() => vm.abrir(t.id)}>{t.cliente ? <span className="ini-empresa">{t.cliente}</span> : t.titulo}</button>
                {t.cliente && <><br /><span className="hint">{t.titulo}</span></>}
              </span>
              {cobrarLigado && t.cobrada && <span className="ini-sino" title={t.dicaDaCobranca}><Icone nome="sino" />{!discreta && 'Cobrada'}</span>}
              <span className={'hint' + (t.atrasada ? ' tdl-atrasada' : '')}>{t.prazo}</span>
            </div>
          )) : vm.proximas.reunioes.length ? null : <Vazio compacto icone="checkCircle" titulo={c.dia ? 'Nada com prazo neste dia' : 'Tudo em dia'} />}
          {/* a tarefa em conjunto (08/12/2026): as que marcaram a pessoa só para ver */}
          {vm.emConjunto.length > 0 && <p className="ini-conjunto-titulo"><Icone nome="equipe" />Em conjunto</p>}
          {vm.emConjunto.map(t => (
            <div key={t.id} className="ini-linha" title={t.dica}>
              <span className="ini-marca"><Foto p={t.de} /></span>
              <span className="ini-linha-texto">
                <button type="button" className="ini-abrir" onClick={() => vm.abrir(t.id)}>{t.cliente ? <span className="ini-empresa">{t.cliente}</span> : t.titulo}</button>
                {t.cliente && <><br /><span className="hint">{t.titulo}</span></>}
              </span>
              <span className={'hint' + (t.atrasada ? ' tdl-atrasada' : '')}>{t.prazo}</span>
            </div>
          ))}
        </Cartao>
        <Cartao titulo="Delegadas por mim">
          {vm.delegadasPorMim.length ? vm.delegadasPorMim.map(t => (
            <div key={t.id} className="ini-linha">
              <Foto p={t.responsavel} />
              <span className="ini-linha-texto">
                <button type="button" className="ini-abrir" onClick={() => vm.abrir(t.id)}>{t.cliente ? <span className="ini-empresa">{t.cliente}</span> : t.titulo}</button>
                {t.cliente && <><br /><span className="hint">{t.titulo}</span></>}
              </span>
              {cobrarLigado && t.cobranca === 'cobrar' && <BotaoIcone pequeno className="ini-sino-cobrar" icone="sino" titulo={'Cobrar uma atualização de ' + t.responsavel.nome} disabled={cobrando === t.id} onClick={() => { setCobrando(t.id); void t.cobrar().finally(() => setCobrando(null)); }} />}
              {cobrarLigado && t.cobranca === 'esperando' && <span className="ini-sino" title="Você cobrou uma atualização: esperando a resposta"><Icone nome="sino" /></span>}
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <SeloDoStatus rotulo={t.status.rotulo} tom={t.status.tom} />
                  {/* o Pausar / Retomar de quem delegou, ao lado da pílula (03/12/2026) */}
                  {t.pausa && <BotaoIcone pequeno icone={t.pausa.id === 'pausar' ? 'pause' : 'play'} titulo={(t.pausa.id === 'pausar' ? 'Pausar' : 'Retomar') + ' a tarefa de ' + t.responsavel.nome}
                    onClick={() => { void t.pausa!.fazer(); }} />}
                </span>
                {t.minutos && <Cronometro minutos={t.minutos} andando={t.andando} />}
              </span>
            </div>
          )) : <Vazio compacto icone="aviao" titulo="Nada delegado em aberto" />}
        </Cartao>
      </div>
    </div>
  );
}

/**
 * As pendências das certidões (01/12/2026, o dono: "quero que apareça na tela da pessoa responsável pela empresa"): o débito
 * na prefeitura, o impedimento no FGTS ou a pendência na SEF-MG que o robô das certidões encontrou, nas empresas da pessoa.
 */
function PendenciasDoInicio() {
  const vm = usePendenciasDoInicio();
  if (!vm.carregado || !vm.linhas.length) return null;
  return (
    <Cartao titulo={<>{vm.titulo} <span className="fraco num">({vm.linhas.length})</span></>}>
      {vm.linhas.map(l => (
        <div key={l.chave} className="ini-linha" title={l.texto}>
          <span className="ini-marca ini-pendencia-marca"><Icone nome="alert" /></span>
          <span className="ini-linha-texto">
            <span className="ini-empresa">{l.empresa}</span>
            <br /><span className="hint">{l.rotulo}{l.responsavel && ' · ' + l.responsavel}</span>
          </span>
          <span className="hint num">{l.quando}</span>
        </div>
      ))}
      <p className="hint ini-pendencia-dica">A certidão não sai até resolver. O robô confere de novo todo dia.</p>
    </Cartao>
  );
}

/**
 * Um card do Quadro de avisos (modo desenvolvedor): ao passar o mouse (ou com o foco) o conteúdo embaça e aparece o botão no
 * meio — o Recebido (no aviso; na reunião, vale como "vou") ou, sem pendência, Abrir. No toque, o card só abre.
 */
/**
 * O alfinete espetado no canto de cima, à esquerda, do aviso fixado (Vitor, 10/12/2026: "o alfinete do lado esquerdo superior da box,
 * removendo o icone"; depois "nao tao realista, dentro dos padroes do nads"): chapado, sem sombra.
 */
function AlfineteRealista() {
  return (
    <span className="alfinete-real" aria-hidden="true">
      {/* no padrão do nads (10/12/2026: "nao tao realista… nao precisa ter sombra nem ser em 3d"): chapado, o vermelho do N e a agulha prata */}
      <svg viewBox="0 0 24 32" width="20" height="27">
        <path d="M12 21 L12 31" stroke="#A9AEB5" strokeWidth="2" strokeLinecap="round" />
        <path d="M7 13 h10 l2 6 H5 Z" fill="#8E1F25" />
        <circle cx="12" cy="8" r="7" fill="#B0262D" />
      </svg>
    </span>
  );
}

function CardDoQuadro({ marca, titulo, detalhe, pendente, aviso, fixado, noDia, mudou, acao, extra, abrir }: {
  marca: ReactNode; titulo: string; detalhe: string; pendente: boolean; aviso?: boolean;
  /** o aviso fixado, com o alfinete */
  fixado?: boolean; noDia?: boolean; mudou?: 'cancelada' | 'remarcada' | 'finalizada';
  acao: { rotulo: string; fazer: () => void } | null;
  /** o segundo botão ao passar o mouse (o Remarcar e o Tirar da fixada, 24/11/2026) */
  extra?: { rotulo: string; icone?: NomeIcone; fazer: () => void } | null;
  abrir: () => void;
}) {
  return (
    // noDia: a reunião de hoje que quem criou ainda não iniciou fica vermelha e pisca (24/11/2026)
    <div className={'ini-quadro-item' + (aviso ? ' aviso' : '') + (fixado ? ' fixado' : '') + (pendente ? ' pendente' : '') + (noDia ? ' no-dia' : '') + (mudou ? ' mudou ' + mudou : '')} role="button" tabIndex={0}
      onClick={abrir} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) abrir(); }}>
      <span className="ini-quadro-conteudo">
        {marca}
        <span className="ini-quadro-texto"><b>{titulo}</b><span className="hint">{detalhe}</span></span>
        <Icone nome="chevronRight" />
      </span>
      <span className="ini-quadro-hover">
        {extra && <button type="button" className="btn btn-outline" onClick={e => { e.stopPropagation(); extra.fazer(); }}><Icone nome={extra.icone || 'repeat'} />{extra.rotulo}</button>}
        {acao
          ? <button type="button" className="btn btn-primary" onClick={e => { e.stopPropagation(); acao.fazer(); }}><Icone nome="check" />{acao.rotulo}</button>
          : <button type="button" className="btn btn-outline" onClick={e => { e.stopPropagation(); abrir(); }}>Abrir<Icone nome="chevronRight" /></button>}
      </span>
    </div>
  );
}
