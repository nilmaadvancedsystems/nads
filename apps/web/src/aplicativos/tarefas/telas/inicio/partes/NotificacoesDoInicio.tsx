// As Notificações do Início novo: a comunicação da equipe (Vitor, 13/11/2026: "Reuniões, avisos vai ficar fixado nessa
// pagina, links de estudos da legislação, etc, comunicação de equipe em geral (sem chats)"). No print, as notificações em
// lista à esquerda e o detalhe à direita: aqui, os comunicados (os fixados em cima) e o escolhido, com o tipo, quem, quando,
// o dia da reunião e o link. O admin e o diretor publicam (Novo comunicado), fixam e apagam; todos leem. Em cima da lista,
// as reuniões (pedidas pelo Sênior ou marcadas pelo Diretor), com o detalhe e as ações à direita (ReunioesDoInicio). O aviso
// que pede confirmação tem o Recebido; quem escreveu vê quem marcou e quem falta. Só os destinatários veem o aviso.
import { entregas, tarefas } from '@nads/core';
import { BotaoFechar, CampoData, Icone, MenuSuspenso, Segmentado, urlDoLogoNilma, useJanela, useRetorno, Vazio, type NomeIcone } from '@nads/ui';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';
import { useNovidade } from '../../../../../comum/novidades';
import { caminhoDaPagina } from '../../../casca/navegacao';
import { Propriedade } from '../../financeiro/partes/Propriedade';
import type { useInicio } from '../useInicio';
import { useNovoComunicado, type useInicioNovo } from '../useInicioNovo';
import { CorujaDoAviso } from './CorujaDoAviso';
import { OQueCriar } from './OQueCriar';
import { DetalheDaReuniao, EscolherPessoas, SeloDaReuniao } from './ReunioesDoInicio';
import { CHAVES_NOVAS_EM, chavesEmUso, guardarCaixa, linhaLida, reuniaoAntiga, textoDaCaixa, useTextoDaCaixa, type EstadoDaCaixa, type LinhaDaCaixa } from '../../../casca/mesa/lidasDaCaixa';
import { acaoDoFeedback, chaveDoFeedback, useNovidadesDosFeedbacks } from '../../../casca/feedbacksNasNotificacoes';
import { abrirFeedbacks, fecharCentralDeNotificacoes } from '../../../casca/mesa/estadoDoPopup';
import { idsAntigosDaReinf, useReinfNasNotificacoes } from '../../../casca/reinfNasNotificacoes';
import { useReinfDeTeste } from '../../../casca/reinfDeTeste';
import { abrirLembreteDaFoto, useFaltaFoto } from '../../../casca/faltaFoto';

/** o verbo do comunicado, com o artigo (14/12/2026): "publicou o aviso", "publicou a norma", "marcou a reunião" */
const acaoDoComunicado = (x: { tipo?: string; jeito?: string }) =>
  x.tipo === 'reuniao' ? 'marcou a reunião' : x.tipo === 'estudo' ? 'publicou o estudo' : x.tipo === 'geral' ? 'publicou o comunicado'
  : x.jeito === 'norma' ? 'publicou a norma' : x.jeito === 'datas' ? 'publicou o aviso de datas' : 'publicou o aviso';
const ICONE_DO_TIPO: Record<string, NomeIcone> = { aviso: 'alert', reuniao: 'calendar', estudo: 'lampada', geral: 'mensagem' };
const ESCOLHA = 'btn btn-ghost registro-escolha';

/**
 * a janela do Novo comunicado (o + Adicionar aviso do Diretor e do Dono › Aviso geral): o Tipo é o jeito do aviso (normal, de
 * datas ou a norma da empresa, com o PDF), o estudo ou o comunicado; o aviso não tem link (Vitor, 13/11/2026)
 */
export function NovoComunicado({ fechar, tipo = 'aviso' }: { fechar: () => void; tipo?: 'aviso' | 'reuniao' | 'estudo' | 'geral' }) {
  // no aviso, escolhe antes entre o pronto e digitar (Vitor, 11/12/2026: "em novo aviso, pede para escolher entre pronto e digitar manualmente")
  const emPassos = useNovidade('aviso-em-passos') && tipo === 'aviso';
  const [passo, setPasso] = useState<'' | 'pronto' | 'manual'>('');
  if (emPassos && !passo) return (
    <OQueCriar<'pronto' | 'manual'> rotulo="Novo aviso" semDestaque fechar={fechar} escolher={setPasso} opcoes={[
      { id: 'pronto', icone: 'coruja', titulo: 'Aviso pronto', quando: 'Escolha um aviso da corujinha e veja como fica.' },
      { id: 'manual', icone: 'lapis', titulo: 'Digitar', quando: 'Escreva o aviso do seu jeito.' },
    ]} />
  );
  return <JanelaDoComunicado key={passo} fechar={fechar} tipo={tipo} passo={passo} voltar={() => setPasso('')} />;
}

/** como a equipe vai ver o aviso, com a corujinha do pronto */
function PreviaDoAviso({ titulo, texto, modelo, rotulo, recebido, por, children }: { titulo: string; texto: string; modelo: ReturnType<typeof useNovoComunicado>['modelo']; rotulo: string; recebido: boolean; por?: string; children?: ReactNode }) {
  const [vez, setVez] = useState(0);
  return (
    <aside className="aviso-previa" aria-label="Como a equipe vai ver">
      <div className="aviso-previa-topo">
        <span className="hint">Como a equipe vai ver</span>
        {modelo && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setVez(v => v + 1)}><Icone nome="repeat" />Ver de novo</button>}
      </div>
      <div className="aviso-previa-cartao">
        {modelo && modelo !== 'chama' && <CorujaDoAviso key={modelo + vez} modelo={modelo} />}
        <div className="pc-topo">
          <span className="pc-icone" aria-hidden="true"><Icone nome="sino" /></span>
          <span className="pc-rotulo">{rotulo}</span>
          <span className="pc-meta">{por ? por + ' · agora' : 'agora'}</span>
        </div>
        <b className={'pc-titulo' + (titulo.trim() ? '' : ' fraco')}>{titulo.trim() || 'Título do aviso'}</b>
        <p className="pc-texto">{texto.trim() || 'O texto aparece aqui.'}</p>
        {recebido && <div className="pc-acoes"><span className="btn btn-primary btn-sm" aria-hidden="true"><Icone nome="check" />Recebido</span></div>}
      </div>
      {children}
    </aside>
  );
}

function JanelaDoComunicado({ fechar, tipo, passo, voltar }: { fechar: () => void; tipo: 'aviso' | 'reuniao' | 'estudo' | 'geral'; passo: '' | 'pronto' | 'manual'; voltar: () => void }) {
  const vm = useNovoComunicado(fechar, tipo);
  // no pronto, o resto só aparece com o aviso escolhido
  const mostra = passo !== 'pronto' || !!vm.modelo;
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar);
  return (
    <div className="modal-overlay">
      <div ref={janela} className={'modal registro-novo' + (passo && mostra ? ' com-previa' : '')} role="dialog" aria-modal="true" aria-label="Novo comunicado">
        <header className="registro-topo">
          {passo && <button type="button" className="btn btn-ghost btn-icone" title="Voltar" aria-label="Voltar" onClick={voltar}><Icone nome="chevronLeft" /></button>}
          <span className="registro-caminho"><b>{passo === 'pronto' ? 'Aviso pronto' : passo ? 'Novo aviso' : 'Novo comunicado'}</b></span>
          <BotaoFechar onClick={fechar} />
        </header>
        <div className="registro-corpo">
          {passo === 'pronto' && (
            <div className="aviso-prontos" role="group" aria-label="Escolha o aviso">
              {vm.modelos.map(m => (
                <button key={m.valor} type="button" className={'chip-f' + (vm.modelo === m.valor ? ' on' : '')} aria-pressed={vm.modelo === m.valor} onClick={() => { if (vm.modelo !== m.valor) vm.usarModelo(m.valor); }}>{m.rotulo}</button>
              ))}
            </div>
          )}
          {mostra && <div className={passo ? 'aviso-colunas' : 'aviso-sem-colunas'}>
          <div className="aviso-campos">
          <input className="tdl-janela-titulo" type="text" value={vm.titulo} maxLength={vm.maiorTitulo} autoFocus placeholder="Título" aria-label="Título do comunicado" onChange={e => vm.setTitulo(e.target.value)} />
          <div className="registro-props">
            {passo !== 'pronto' && <Propriedade icone="list" rotulo="Tipo">
              <MenuSuspenso rotulo={vm.rotuloDoTipo} className={ESCOLHA} titulo="O tipo do comunicado" flutuante largura={280}
                itens={vm.opcoes.map(o => ({ rotulo: o.rotulo, icone: o.jeito === 'norma' ? 'clipe' : o.jeito === 'datas' ? 'calendar' : ICONE_DO_TIPO[o.tipo], marcado: o.marcada, onClick: () => vm.escolher(o) }))} />
            </Propriedade>}
            {/* os avisos prontos, cada um com a sua corujinha animada no popup (só no dev, 10/12/2026) */}
            {!passo && vm.modelos.length > 0 && (
              <Propriedade icone="lampada" rotulo="Aviso pronto">
                {/* em lista (Vitor, 10/12/2026: "Deixa dropdown") */}
                <MenuSuspenso rotulo={vm.modelos.find(m => m.valor === vm.modelo)?.rotulo ?? 'Nenhum'} className={ESCOLHA} titulo="Um aviso pronto, com a corujinha" flutuante largura={260}
                  itens={[{ rotulo: 'Nenhum', marcado: !vm.modelo, onClick: () => { if (vm.modelo) vm.usarModelo(vm.modelo); } },
                    ...vm.modelos.map(m => ({ rotulo: m.rotulo, marcado: vm.modelo === m.valor, onClick: () => { if (vm.modelo !== m.valor) vm.usarModelo(m.valor); } }))]} />
              </Propriedade>
            )}
            {vm.norma && (
              <Propriedade icone="clipe" rotulo="PDF da norma">
                <span className="ini-destino">
                  {vm.pdf && <span>{vm.pdf.nome}</span>}
                  <label className="btn btn-outline">
                    <Icone nome="upload" />{vm.pdf ? 'Trocar' : 'Anexar o PDF'}
                    <input type="file" accept=".pdf,application/pdf" className="sr-only" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void vm.escolherPdf(f); }} />
                  </label>
                  {vm.pdf && <button type="button" className="btn btn-ghost" onClick={vm.tirarPdf}><Icone nome="x" />Tirar</button>}
                </span>
              </Propriedade>
            )}
            {vm.tipo === 'reuniao' && (
              <Propriedade icone="calendar" rotulo="Dia e hora">
                <span className="tdl-prazo-campos">
                  <CampoData rotulo="Dia da reunião" valor={vm.data} onMudar={vm.setData} />
                  <input type="time" value={vm.hora} aria-label="Hora da reunião" onChange={e => vm.setHora(e.target.value)} />
                </span>
              </Propriedade>
            )}
            <Propriedade icone="usuario" rotulo="Para quem">
              <span className="ini-destino">
                <MenuSuspenso rotulo={vm.destino === 'todos' ? 'Todos' : vm.destino === 'setor' ? 'Setores' : 'Pessoas'} className={ESCOLHA} titulo="Para quem é o aviso" flutuante largura={200}
                  itens={[
                    { rotulo: 'Todos', marcado: vm.destino === 'todos', onClick: () => vm.setDestino('todos') },
                    { rotulo: 'Setores', marcado: vm.destino === 'setor', onClick: () => vm.setDestino('setor') },
                    { rotulo: 'Pessoas', marcado: vm.destino === 'pessoas', onClick: () => vm.setDestino('pessoas') },
                  ]} />
                {/* os setores lado a lado, numa linha só; o Departamento pessoal como DP (Vitor, 10/12/2026) */}
                {vm.destino === 'setor' && <span className={vm.devAviso ? 'ini-destino-setores' : 'ini-destino'}>{vm.opcoesDeSetor.map(s => (
                  <button key={s.id} type="button" className={'chip-f' + (vm.setores.includes(s.id) ? ' on' : '')} aria-pressed={vm.setores.includes(s.id)} onClick={() => vm.alternarSetor(s.id)} title={s.rotulo}>{vm.devAviso && /^departamento pessoal$/i.test(s.rotulo) ? 'DP' : s.rotulo}</button>
                ))}</span>}
                {vm.destino === 'pessoas' && <EscolherPessoas equipe={vm.equipe} escolhidas={vm.pessoas} alternar={vm.alternarPessoa} />}
              </span>
            </Propriedade>
            {/* no modo desenvolvedor todo aviso pede o Recebido; quem cria escolhe fixar na tela inicial (18/11/2026) */}
            {vm.publicarComo && vm.tipo !== 'reuniao' && <label className="tdl-ja-fazendo aviso-confirmar"><input type="checkbox" checked={vm.confirmarRecebimento} onChange={e => vm.setConfirmarRecebimento(e.target.checked)} />Confirmar recebimento (cada um marca "Recebido")</label>}
            {/* com a novidade, o Fixado vai para baixo do Texto (Vitor, 14/12/2026: "o fixar deixa como caixinha, abaixo do campo da descricao") */}
            {vm.publicarComo ? null : vm.devAviso ? (vm.tipo !== 'reuniao' && <label className="tdl-ja-fazendo"><input type="checkbox" checked={vm.fixarNoInicio} onChange={e => vm.setFixarNoInicio(e.target.checked)} />{vm.umComunicado ? 'Fixado na tela inicial' : 'Fixar na tela inicial (fica sempre no Painel)'}</label>)
              : vm.podePedirConfirmacao && <label className="tdl-ja-fazendo"><input type="checkbox" checked={vm.pedeConfirmacao} onChange={e => vm.setPedeConfirmacao(e.target.checked)} />Pedir confirmação (cada um marca "Recebido")</label>}
            {/* até quando fica nas notificações (só no dev; 10/12/2026: "ate x data"): sem data, fica sempre */}
            {vm.devAviso && vm.tipo !== 'reuniao' && (
              <Propriedade icone="calendar" rotulo="Fica até">
                <span className="ini-fica-ate"><CampoData rotulo="Fica até" valor={vm.ateData} onMudar={vm.setAteData} />{!vm.ateData && !vm.ateObrigatorio && <span className="hint">Sem data, fica sempre</span>}</span>
              </Propriedade>
            )}
            {vm.temLink && (
              <Propriedade icone="link" rotulo="Link">
                <input type="url" value={vm.link} onChange={e => vm.setLink(e.target.value)} placeholder={vm.tipo === 'estudo' ? 'O link do estudo (https://…)' : 'Opcional (https://…)'} aria-label="Link" />
              </Propriedade>
            )}
          </div>
          <div className="field">
            <label htmlFor="ini-comunicado-texto">Texto</label>
            <textarea id="ini-comunicado-texto" rows={5} value={vm.texto} onChange={e => vm.setTexto(e.target.value)} placeholder="O que a equipe precisa saber"
              onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void vm.publicar(); } }} />
          </div>
          {vm.publicarComo && vm.tipo !== 'reuniao' && <label className="tdl-ja-fazendo aviso-fixar"><input type="checkbox" checked={vm.fixarNoInicio} onChange={e => vm.setFixarNoInicio(e.target.checked)} />Fixado na tela inicial</label>}
          {vm.faltam < 100 && <span className={'hint' + (vm.faltam < 0 ? ' cor-entrada' : '')}>{vm.faltam} caracteres</span>}
          </div>
          {passo && <PreviaDoAviso titulo={vm.titulo} texto={vm.texto} modelo={vm.modelo} rotulo={vm.rotuloDoTipo} recebido={vm.previaComRecebido} por={vm.publicarComo ? vm.nomeNoAviso : undefined}>
            {/* Publicar como embaixo da prévia, Direção por padrão, em botões lado a lado (Vitor, 14/12/2026: "Troca de dropdown para outro
                seletor"; "Deixa abaixo do preview, com a funcao padrao selecionada como direcao") */}
            {vm.publicarComo && (
              <div className="aviso-publicar-como">
                <span className="hint">Publicar como</span>
                <Segmentado valor={vm.comoDirecao ? 'direcao' : 'eu'} onMudar={v => vm.setComoDirecao(v === 'direcao')}
                  opcoes={[{ valor: 'direcao', rotulo: 'Direção' }, { valor: 'eu', rotulo: vm.meuNome }]} />
              </div>
            )}
          </PreviaDoAviso>}
          </div>}
        </div>
        <footer className="registro-pe">
          <span className="tarefas-barra-espaco" />
          <button type="button" className="btn btn-outline" onClick={fechar}>Cancelar</button>
          <button type="button" className="btn btn-primary" disabled={vm.publicando || !!vm.problema} title={vm.problema || 'Publicar (Ctrl+Enter)'} onClick={() => void vm.publicar()}>
            <Icone nome="envelope" />{vm.publicando ? 'Publicando…' : 'Publicar'}
          </button>
        </footer>
      </div>
    </div>
  );
}

/** podeMexer: fixar, soltar e apagar, só o Diretor e o Dono (Vitor, 13/11/2026: "Quem pode soltar aviso é só diretor e dono"; o nível
 * simulado do ⚡ vale); os outros só leem */
export function NotificacoesDoInicio({ vm, mural, podeMexer, lugarDosFiltros }: { vm: ReturnType<typeof useInicioNovo>; mural: ReturnType<typeof useInicio>; podeMexer: boolean; lugarDosFiltros?: HTMLElement | null }) {
  // em lista, com os filtros na fileira da busca (Vitor, 18/11/2026: "deixa em modo lista... onde o usuario pode filtrar"; publicada para todos)
  return <section className="ini-lista"><ListaDeNotificacoes vm={vm} mural={mural} podeMexer={podeMexer} lugarDosFiltros={lugarDosFiltros} /></section>;
}

type Comunicado = NonNullable<ReturnType<typeof useInicioNovo>['comunicado']>;

/** O detalhe de um comunicado (o aviso, o estudo, o geral): as Notificações em duas colunas e a lista (modo desenvolvedor) usam. */
export function DetalheDoComunicado({ c, vm, mural, podeMexer, devNovo }: { c: Comunicado; vm: ReturnType<typeof useInicioNovo>; mural: ReturnType<typeof useInicio>; podeMexer: boolean; devNovo: boolean }) {
  return (
    <section className="card ini-detalhe">
      <div className="ini-detalhe-topo">
        <h2>{c.titulo || c.tipoRotulo}</h2>
        {podeMexer && (
          <span className="ini-detalhe-acoes">
            <button type="button" className="btn btn-outline" onClick={() => void mural.fixar(c.id, !c.fixado)}><Icone nome={devNovo ? 'alfinete' : 'mapaPin'} />{c.fixado ? 'Soltar' : 'Fixar no alto'}</button>
            <button type="button" className="btn btn-outline btn-danger" onClick={() => void mural.apagar(c.id)}><Icone nome="lixeira" />Excluir</button>
          </span>
        )}
      </div>
      {devNovo ? <>
      {/* mais arrumado (Vitor, 18/11/2026: "textos muito embolados, da uma ajeitada"): quem, o tipo e quando numa linha só
          embaixo do título; o texto do aviso em destaque; o Recebido com a contagem, a barra e cada pessoa numa etiqueta */}
      <p className="ini-detalhe-meta">
        <Icone nome={ICONE_DO_TIPO[c.tipo || 'aviso']} />{c.tipoRotulo}{c.fixado && ' · fixado'}
        {c.por && <><span aria-hidden="true">·</span><Icone nome="usuario" />{c.por}</>}
        <span aria-hidden="true">·</span><Icone nome="clock" /><span title={new Date(c.em).toLocaleString('pt-BR')}>{c.quandoFoi}</span>
      </p>
      {c.texto && <p className="ini-detalhe-texto ini-detalhe-corpo">{c.texto}</p>}
      {(c.reuniao || c.link || c.anexo || c.para) && (
        <div className="registro-props">
          {c.reuniao && <Propriedade icone="calendar" rotulo="Reunião"><b>{c.reuniao}</b></Propriedade>}
          {c.link && <Propriedade icone="link" rotulo="Link"><a href={c.link} target="_blank" rel="noopener noreferrer">{c.link}</a></Propriedade>}
          {c.anexo && <Propriedade icone="clipe" rotulo="PDF">{c.anexo.removidoEm ? <span className="hint">{entregas.ANEXO_REMOVIDO}</span> : <button type="button" className="ini-abrir" title="Baixar" onClick={() => void vm.baixarPdf(c.id)}>{c.anexo.nome}</button>}</Propriedade>}
          {c.para && <Propriedade icone="usuario" rotulo="Para"><span>{c.destino}</span></Propriedade>}
        </div>
      )}
      {c.acompanha && (() => {
        const recebidos = (c.recebidos || []).map(x => x.nome);
        const total = recebidos.length + c.faltaReceber.length;
        return (
          <div className="ini-recebidos">
            <div className="ini-recebidos-topo">
              <span><Icone nome="checkCircle" /><b>Recebido</b></span>
              <span className="hint num">{recebidos.length} de {total}</span>
            </div>
            <div className="ini-recebidos-barra" aria-hidden="true"><span style={{ width: (total ? Math.round(recebidos.length / total * 100) : 0) + '%' }} /></div>
            <div className="ini-recebidos-pessoas">
              {recebidos.map((n, i) => <span key={'r' + i} className="ini-pessoa ok"><Icone nome="check" />{n}</span>)}
              {c.faltaReceber.map((n, i) => <span key={'f' + i} className="ini-pessoa falta">{n}</span>)}
              {!total && <span className="hint">Ninguém ainda</span>}
            </div>
          </div>
        );
      })()}
      </> : <>
      <div className="registro-props">
        <Propriedade icone={ICONE_DO_TIPO[c.tipo || 'aviso']} rotulo="Tipo"><span>{c.tipoRotulo}{c.fixado && <span className="fraco"> · fixado</span>}</span></Propriedade>
        {c.por && <Propriedade icone="usuario" rotulo="Quem"><span>{c.por}</span></Propriedade>}
        <Propriedade icone="clock" rotulo="Publicado"><span title={new Date(c.em).toLocaleString('pt-BR')}>{c.quandoFoi}</span></Propriedade>
        {c.reuniao && <Propriedade icone="calendar" rotulo="Reunião"><b>{c.reuniao}</b></Propriedade>}
        {c.link && <Propriedade icone="link" rotulo="Link"><a href={c.link} target="_blank" rel="noopener noreferrer">{c.link}</a></Propriedade>}
        {c.anexo && <Propriedade icone="clipe" rotulo="PDF">{c.anexo.removidoEm ? <span className="hint">{entregas.ANEXO_REMOVIDO}</span> : <button type="button" className="ini-abrir" title="Baixar" onClick={() => void vm.baixarPdf(c.id)}>{c.anexo.nome}</button>}</Propriedade>}
        {c.para && <Propriedade icone="usuario" rotulo="Para"><span>{c.destino}</span></Propriedade>}
        {c.acompanha && <Propriedade icone="checkCircle" rotulo="Recebido"><span>{(c.recebidos || []).map(x => x.nome).join(', ') || 'Ninguém ainda'}{c.faltaReceber.length > 0 && <><br /><span className="fraco">Falta: {c.faltaReceber.join(', ')}</span></>}</span></Propriedade>}
      </div>
      <p className="ini-detalhe-texto">{c.texto}</p>
      </>}
      {/* quem acompanha (o admin, o Diretor) e também recebeu o aviso marca aqui (o Savio, 11/12/2026, #RCA0KL) */}
      {c.pedeConfirmacao && (!c.acompanha || c.precisaReceber) && (
        <div className="ini-reuniao-linha">
          {c.jaRecebi ? <span className="badge badge-suave badge-ok">Você marcou como recebido</span>
            : <><span>Este aviso pede que você confirme que leu.</span><button type="button" className="btn btn-primary" onClick={() => void vm.marcarRecebido(c.id)}><Icone nome="check" />Recebido</button></>}
        </div>
      )}
    </section>
  );
}

type FiltroDaLista = 'todos' | 'atualizacoes' | 'avisos' | 'reunioes' | 'cobrancas' | 'lembretes' | 'documentos' | 'certificados' | 'feedbacks';
interface LinhaDaLista extends LinhaDaCaixa { id: string; cobranca?: string;
  /** o texto do botão do aviso do sistema (sem: "Anexar o novo", o do certificado) */ botao?: string; sistema?: 'info' | 'alerta' | 'perigo'; tipo: Exclude<FiltroDaLista, 'todos'>; comunicado?: boolean; icone: NomeIcone; titulo: string; completo?: string; rotulo: string; quem: string; quando: string; selo: ReactNode; abrir?: () => void;
  /** quem envolve (pelo uid: a foto no lugar do ícone) e a hora (o filtro Hoje) */
  pessoa?: { uid: string; nome: string } | null;
  /** as empresas da tarefa (só as cobranças têm): o filtro Empresa da central */
  empresas?: string[];
  /** a frase da caixa de entrada (central, 10/12/2026): **autor** ação **objeto**, e o trecho embaixo */
  autor?: string; acao?: string; objeto?: string; trecho?: string;
  /** o que vem depois do objeto ("Clara passou FOLHA **para Heverton**") e a 2ª linha do popup de hoje (só com as claras, 14/12/2026) */
  depois?: string; linha2?: string;
  /** o checklist da atualização: a conta com o check e a observação entre aspas (só no dev, 17/12/2026) */
  checklist?: import('@nads/core').tarefas.notificacao.ItemDoChecklistNaNotificacao[];
  /** a atualização da tarefa: o que a pessoa fez, uma linha cada (a linha vai em destaque) */
  feitos?: string[];
  /** todos os envolvidos (as fotos lado a lado) e o aviso geral da direção (a logo da Nilma no lugar da foto; 10/12/2026) */
  envolvidos?: { uid: string; nome: string }[]; geral?: boolean;
  /** tem print ou arquivo: só aí aparece o Abrir (Vitor, 10/12/2026: "Esse botao abrir deixa so se tiver imagem envolvida") */
  temAnexo?: boolean }

/**
 * As Notificações em lista (modo desenvolvedor, 18/11/2026): as cobranças, as reuniões e os comunicados numa lista só, com os
 * filtros do tipo no alto; clicar abre o detalhe logo embaixo da linha (a cobrança abre a tarefa).
 */
export function ListaDeNotificacoes({ vm, mural, podeMexer, lugarDosFiltros, hojeNoPerfil, contar }: {
  /** só conta as não lidas da caixa de entrada, sem desenhar nada (o número do sino; 16/12/2026) */ contar?: (n: number) => void;
  /** só as de hoje, curtas, no popup da foto: clicar abre a tarefa ou (sem tarefa) chama isto, que abre a central */ hojeNoPerfil?: { fechar: () => void; abrirCentral: () => void }; vm: ReturnType<typeof useInicioNovo>; mural: ReturnType<typeof useInicio>; podeMexer: boolean; lugarDosFiltros?: HTMLElement | null }) {
  const navegar = useNavigate();
  // a central é uma janela por cima de tudo: sem fechar, a tela aberta ficava atrás dela
  const irPara = (caminho: string) => { fecharCentralDeNotificacoes(); navegar(caminho); };
  const irAosCertificados = () => irPara(caminhoDaPagina('senhas', 'certificados'));
  const [filtro, setFiltro] = useState<FiltroDaLista>('todos');
  // o "Só pendentes" saiu (Vitor, 18/11/2026: "remove esse so pendentes")
  const soPendentes = false;
  // quem chegou por um card do Painel (a reunião fixada, 24/11/2026) já encontra a linha aberta, com os arquivos
  const [aberta, setAberta] = useState<string | null>(() => (vm.reuniao ? 'r' + vm.reuniao.id : vm.comunicado ? 'a' + vm.comunicado.id : null));
  // a REINF (14/12/2026, só no dev): a cobrança do DP, a transmitida que eu cobrei e o lembrete do prazo, no filtro Cobranças
  // e as de exemplo do ⚡ Dados de teste da central (14/12/2026)
  const reinf = [...useReinfNasNotificacoes(), ...useReinfDeTeste()];
  const feedbacks = useNovidadesDosFeedbacks().lista;
  const quandoDa = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  // as notificações ditas com clareza (só no dev, 14/12/2026): o verbo de verdade e a 2ª linha com o detalhe útil
  const claras = useNovidade('notificacoes-claras');
  // a foto de perfil que falta (obrigatória, 16/12/2026): a primeira linha, que só sai quando a foto entra
  const faltaFoto = useFaltaFoto();
  const linhas: LinhaDaLista[] = [
    ...(faltaFoto ? [{ chave: 'foto', id: 'foto', tipo: 'avisos' as const, icone: 'camera' as NomeIcone, titulo: 'Coloque a sua foto de perfil', completo: 'Todo mundo merece ver sua beleza. Ajude-nos colocando sua foto de perfil para melhorar o fluxo do sistema.',
      rotulo: 'Foto de perfil', quem: 'Sistema', quando: 'Hoje', pendente: true, selo: <span className="badge badge-suave badge-warn">Obrigatória</span>, abrir: abrirLembreteDaFoto,
      sistema: 'alerta' as const, botao: 'Colocar foto', geral: true, pessoa: null, em: new Date().toISOString(), trecho: 'Todo mundo merece ver sua beleza. Ajude-nos colocando sua foto de perfil para melhorar o fluxo do sistema.', linha2: 'Todo mundo merece ver sua beleza. Ajude-nos colocando sua foto de perfil para melhorar o fluxo do sistema.' }] : []),
    // as atualizações das tarefas, em destaque e em primeiro (só no dev; 11/12/2026)
    ...vm.atualizacoes.map(x => ({ chave: 't' + x.id, id: x.id, tipo: 'atualizacoes' as const, icone: 'checklist' as NomeIcone, titulo: x.curto, completo: x.texto, rotulo: 'Atualização da tarefa', quem: x.por, quando: x.quando, pendente: false,
      selo: null, abrir: () => vm.abrir(x.tarefa), pessoa: x.pessoa, em: x.em, empresas: x.empresas,
      autor: x.por, acao: x.acao, objeto: x.titulo, depois: x.depois, feitos: x.feitos, trecho: x.detalhe, linha2: x.linha2, checklist: x.checklist })),
    // a REINF sai como aviso do sistema (Vitor, 14/12/2026: "deixa isso automatico e 'sistema' as notificacoes do dp, pode deixar a foto
    // de perfil da pessoa que cobrou"): o lembrete com a logo, a cobrança com a foto de quem cobrou
    ...reinf.map(x => ({ chave: 'q' + x.id, partes: x.membros?.map(m => 'q' + m.id), antigas: idsAntigosDaReinf(x).map(id => 'q' + id), id: x.id, tipo: 'cobrancas' as const, icone: (x.tipo === 'transmitida' ? 'checkCircle' : 'sino') as NomeIcone, titulo: x.linha1, completo: x.texto,
      rotulo: x.tipo === 'cobrada' ? 'Cobrança da REINF' : x.tipo === 'transmitida' ? 'REINF transmitida' : 'Lembrete da REINF', quem: x.tipo === 'lembrete' ? 'Sistema' : x.pessoa?.nome || '', quando: quandoDa(x.em), pendente: x.tipo !== 'transmitida',
      selo: x.tipo === 'transmitida' ? <span className="badge badge-suave badge-ok">Transmitida</span> : x.tipo === 'cobrada' && x.atrasada ? <span className="badge badge-suave badge-bad">Venceu</span> : null,
      abrir: () => irPara(x.caminho), sistema: x.tipo === 'transmitida' ? 'info' as const : x.atrasada ? 'perigo' as const : 'alerta' as const, botao: 'Abrir a REINF',
      // o lembrete com o N do nads; a cobrança e a transmitida com a foto da pessoa (pelo uid)
      geral: x.tipo === 'lembrete', pessoa: x.tipo === 'lembrete' ? null : x.pessoa, em: x.em, empresas: x.empresas,
      trecho: x.linha2, linha2: x.linha2 })),
    // o que chegou nos Feedbacks (só o admin; 28/12/2026): abre a janela deles
    ...feedbacks.map(n => ({ chave: chaveDoFeedback(n), id: n.id, tipo: 'feedbacks' as const, icone: 'envelope' as NomeIcone, titulo: n.nome + ' ' + acaoDoFeedback(n), completo: n.texto, rotulo: 'Feedbacks', quem: n.nome, quando: quandoDa(n.em), pendente: false,
      selo: null, abrir: abrirFeedbacks, pessoa: n.uid ? { uid: n.uid, nome: n.nome } : null, em: n.em, autor: n.nome, acao: acaoDoFeedback(n), trecho: n.texto, linha2: n.texto.replace(/\s+/g, ' ').trim() })),
    ...vm.cobrancas.map(x => ({ chave: 'c' + x.id, id: x.id, tipo: 'cobrancas' as const, icone: x.icone, titulo: !lugarDosFiltros ? x.curto : x.texto, completo: !lugarDosFiltros ? x.texto : undefined, rotulo: 'Cobrança', quem: '', quando: x.quando, pendente: !!x.aberta,
      // a que já respondi não volta como nova; e o que voltou antes de o sino mostrar as cobranças entra como lido
      vista: x.icone === 'sino' ? !x.aberta : x.em < CHAVES_NOVAS_EM,
      selo: x.aberta ? <span className="badge badge-suave badge-warn">Responder</span> : null, abrir: () => vm.abrir(x.tarefa), cobranca: x.aberta ? x.tarefa : undefined, pessoa: x.pessoa, em: x.em, empresas: x.empresas,
      autor: x.autor, acao: x.acao, objeto: x.objeto, trecho: x.trecho, linha2: x.linha2, envolvidos: x.envolvidos })),
    // os certificados (só no dev; 10/12/2026): um mês, 15 dias, a contagem de 7 dias para baixo e o vencido; abrir leva aos certificados
    ...vm.certificados.map(x => ({ chave: 'k' + x.id, id: x.id, tipo: 'certificados' as const, icone: 'escudo' as NomeIcone, titulo: x.curto, completo: x.texto, rotulo: 'Certificado', quem: '', quando: x.quando, pendente: x.vencido,
      selo: x.atrasado ? <span className="badge badge-suave badge-bad">Atrasado</span> : x.vencido ? <span className="badge badge-suave badge-warn">Anexar o novo</span> : null,
      abrir: () => irAosCertificados(), sistema: x.atrasado ? 'perigo' as const : x.vencido ? 'alerta' as const : 'info' as const, pessoa: null, em: x.em, empresas: x.empresas,
      ...(claras ? { trecho: x.linha2, linha2: x.linha2 } : {}) })),
    // o lembrete do prazo (só no dev; 10/12/2026): fica até a tarefa ser concluída
    // os documentos (só no dev; 10/12/2026): pediram, mandaram e responderam o meu pedido; ficam até a tarefa andar
    ...vm.documentos.map(x => ({ chave: 'd' + x.id, antigas: ['d' + x.idAntigo], id: x.id, tipo: 'documentos' as const, icone: x.icone as NomeIcone, titulo: x.curto, completo: x.texto, rotulo: 'Documentos', quem: '', quando: x.quando, pendente: true,
      selo: null, abrir: () => vm.abrir(x.tarefa), pessoa: x.pessoa, em: x.em, empresas: x.empresas,
      autor: x.autor, acao: x.acao, objeto: x.objeto, trecho: x.trecho, linha2: x.linha2, envolvidos: x.envolvidos })),
    ...vm.lembretes.map(x => ({ chave: 'l' + x.id, id: x.id, tipo: 'lembretes' as const, icone: 'sino' as NomeIcone, titulo: x.curto, completo: x.texto, rotulo: 'Lembrete', quem: '', quando: x.quando, pendente: true,
      selo: null, abrir: () => vm.abrir(x.tarefa), pessoa: x.pessoa, em: x.em, empresas: x.empresas,
      autor: x.claro ? '' : 'Lembrete', acao: 'do prazo em', objeto: x.titulo, trecho: x.trecho, linha2: x.linha2, envolvidos: x.envolvidos })),
    // a reunião volta como não lida quando é remarcada, cancelada…; a hora é a da mudança, não o dia dela (22/12/2026)
    ...vm.reunioesNaLista.map(x => { const m = x.ultimaMudanca;
      const pessoa = [x.criadaPor, ...x.participantes, ...vm.reunioesVm.equipe].find(p => p.nome === m.por) || null; return { chave: 'r' + x.id + '|' + m.em, antigas: ['r' + x.id], vista: reuniaoAntiga(m.em, x.quando, tarefas.delegadas.hojeIso()), minha: x.mudeiEu, id: x.id, tipo: 'reunioes' as const, icone: 'calendar' as NomeIcone, titulo: x.titulo, rotulo: 'Reunião', quem: m.por, quando: x.quandoTexto,
      pendente: x.minhaPresenca === null && x.acoes.includes('confirmar'), selo: <SeloDaReuniao x={x} />, pessoa, em: m.em,
      autor: m.por, acao: tarefas.reunioes.acaoDaMudanca(m.texto), objeto: x.titulo, envolvidos: x.participantes, trecho: x.quandoTexto, linha2: claras ? x.quandoTexto : undefined }; }),
    // o comunicado de reunião entra no filtro Reuniões; o detalhe dele é o do comunicado (aberto como aviso)
    ...vm.comunicados.map(x => ({ chave: 'a' + x.id, minha: !!x.porUid && x.porUid === vm.eu, id: x.id, tipo: (x.tipo === 'reuniao' ? 'reunioes' : 'avisos') as LinhaDaLista['tipo'], comunicado: true, icone: (x.fixado ? 'alfinete' : ICONE_DO_TIPO[x.tipo || 'aviso']) as NomeIcone, titulo: x.tituloNaLista, rotulo: x.tipoRotulo, quem: x.por, quando: x.quandoFoi,
      pendente: !!x.precisaReceber, selo: x.precisaReceber ? <span className="badge badge-suave badge-warn">Marcar recebido</span> : x.fixado ? <span className="badge badge-suave">Fixado</span> : null, pessoa: x.porUid && x.por ? { uid: x.porUid, nome: x.por } : null, em: x.em,
      autor: claras ? (x.porUid && x.porUid === vm.eu ? 'Você' : x.por || 'Direção') : x.por, acao: claras ? acaoDoComunicado(x) : 'publicou ' + (x.tipoRotulo || 'um aviso').toLowerCase(), objeto: x.tituloNaLista, trecho: x.titulo ? x.texto : '',
      linha2: claras ? [x.precisaReceber ? 'Confirme que leu' : '', (x.titulo ? x.texto : '').replace(/\s+/g, ' ').trim() || x.destino].filter(Boolean).join(' · ') : undefined,
      // o aviso para todos é da direção: a logo da contabilidade (Vitor, 10/12/2026: "MENOS AVISOS DA DIRECAO, avisos gerais");
      // para um setor ou pessoas, as fotos de quem recebe
      temAnexo: !!x.anexo, geral: !x.para || x.para.tipo === 'todos', envolvidos: x.para?.tipo === 'pessoas' ? x.para.pessoas : [] })),
  ];
  // na central de notificações (a janela do sino, 10/12/2026: "coloca uma barra de pesquisa, coloca algo que mostra so as
  // notificacoes de hoje"): a busca própria (no Início vale a do alto) e o Hoje
  const naCentral = !lugarDosFiltros;
  const [busca, setBusca] = useState('');
  const [soHoje, setSoHoje] = useState(false);
  // o Hoje foi para o popup da foto (Vitor, 11/12/2026: "remove o hoje do painel principal de notificacoes, aquele filtro")
  const semHoje = useNovidade('hoje-no-perfil');
  const cinza = useNovidade('nao-vista-cinza');
  const enxuto = useNovidade('filtro-enxuto');
  const hojeEnxuto = useNovidade('hoje-enxuto');
  // as atualizações abertas no "e mais N" (Vitor, 11/12/2026: "e mais 3, nao consigo ver ainda")
  const [inteiras, setInteiras] = useState<readonly string[]>([]);
  // e a empresa (Vitor, 10/12/2026: "deixa um jeito de colocar a empresa tbm, em algum parametro"), dentro do Filtro
  const [empresa, setEmpresa] = useState('');
  // mais opções no Filtro (Vitor, 10/12/2026: "da mais opcao de filtro pro usuario"): a pessoa, o período e a situação
  const [pessoaF, setPessoaF] = useState('');
  const [periodo, setPeriodo] = useState<'' | '7' | '30'>('');
  const [situacao, setSituacao] = useState<'' | 'nao-lidas' | 'esperando'>('');
  const caixa = useCaixaDeEntrada(vm.eu);
  const sem = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const q = sem(busca.trim());
  const hoje = new Date().toDateString();
  const passa = (l: LinhaDaLista) => (!soPendentes || l.pendente) && (!soHoje || (!!l.em && new Date(l.em).toDateString() === hoje))
    && (!empresa || !!l.empresas?.includes(empresa))
    && (!pessoaF || l.pessoa?.uid === pessoaF)
    && (!periodo || (!!l.em && Date.now() - new Date(l.em).getTime() <= Number(periodo) * 864e5))
    && (situacao !== 'nao-lidas' || !caixa.lida(l)) && (situacao !== 'esperando' || l.pendente)
    && (!q || sem(l.titulo + ' ' + (l.completo || '') + ' ' + l.rotulo + ' ' + l.quem + ' ' + (l.pessoa?.nome || '') + ' ' + (l.empresas || []).join(' ')).includes(q));
  const conta = (f: FiltroDaLista) => linhas.filter(l => (f === 'todos' || l.tipo === f) && passa(l)).length;
  const visiveis = linhas.filter(l => (filtro === 'todos' || l.tipo === filtro) && passa(l));
  const FILTROS: { id: FiltroDaLista; rotulo: string }[] = [{ id: 'todos', rotulo: 'Todos' }, ...(vm.atualizacoes.length ? [{ id: 'atualizacoes' as const, rotulo: 'Atualizações' }] : []), { id: 'avisos', rotulo: 'Avisos' }, { id: 'reunioes', rotulo: 'Reuniões' }, { id: 'cobrancas', rotulo: 'Cobranças' }, ...(vm.documentos.length ? [{ id: 'documentos' as const, rotulo: 'Documentos' }] : []), ...(vm.certificados.length ? [{ id: 'certificados' as const, rotulo: 'Certificados' }] : []), ...(vm.lembretes.length ? [{ id: 'lembretes' as const, rotulo: 'Lembretes' }] : []), ...(feedbacks.length ? [{ id: 'feedbacks' as const, rotulo: 'Feedbacks' }] : [])];
  const filtros = (
    <div className="notif-filtros" role="toolbar" aria-label="Filtrar as notificações">
      <Icone nome="funil" width={16} height={16} />
      {FILTROS.map(f => (
        <button key={f.id} type="button" className={'chip-f' + (filtro === f.id ? ' on' : '')} aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
          {f.rotulo} <span className="num">{conta(f.id)}</span>
        </button>
      ))}
    </div>
  );
  // na central, o tipo vai num menu só e só o Hoje fica de fora (Vitor, 10/12/2026: "deixa so esse hoje de fora, o resto joga tudo
  // dentro do filtro"), na linha da busca
  const atual = FILTROS.find(f => f.id === filtro) || FILTROS[0];
  const empresas = [...new Set(linhas.flatMap(l => l.empresas || []))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  const pessoas = [...new Map(linhas.filter(l => l.pessoa?.uid).map(l => [l.pessoa!.uid, l.pessoa!])).values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const mais = (pessoaF ? 1 : 0) + (periodo ? 1 : 0) + (situacao ? 1 : 0);
  const filtrosDaCentral = (
    <>
      {/* a busca dentro do Filtro (Vitor, 10/12/2026: "coloca em filtro essa barra"), e o Filtro na linha das abas */}
      <MenuSuspenso icone="funil" className={'btn btn-ghost notif-filtro-menu' + (filtro !== 'todos' || empresa || q || mais ? ' ativo' : '')} direita largura={enxuto ? 260 : 280} titulo="Filtrar por tipo e empresa"
        rotulo={<>{filtro === 'todos' && !empresa && !q && !mais ? 'Filtro' : [q ? '"' + busca.trim() + '"' : '', filtro !== 'todos' ? atual.rotulo : '', empresa ? empresa.split(' · ')[0] : '', mais ? '+' + mais : ''].filter(Boolean).join(' · ')}</>}
        conteudo={fechar => enxuto ? (
          <div className="notif-filtro-caixa enxuta">
            <label className="notif-busca">
              <Icone nome="search" />
              <input type="search" value={busca} onChange={e => setBusca(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') fechar(); }} placeholder="Buscar" aria-label="Buscar nas notificações" autoFocus />
            </label>
            <label><span>Tipo</span><select className={filtro !== 'todos' ? 'on' : ''} value={filtro} onChange={e => setFiltro(e.target.value as FiltroDaLista)}>
              {FILTROS.map(f => <option key={f.id} value={f.id}>{f.rotulo + ' (' + conta(f.id) + ')'}</option>)}
            </select></label>
            <label><span>Empresa</span><select className={empresa ? 'on' : ''} value={empresa} onChange={e => setEmpresa(e.target.value)}>
              <option value="">Todas</option>{empresas.map(e => <option key={e} value={e}>{e}</option>)}
            </select></label>
            <label><span>Pessoa</span><select className={pessoaF ? 'on' : ''} value={pessoaF} onChange={e => setPessoaF(e.target.value)}>
              <option value="">Todas</option>{pessoas.map(p => <option key={p.uid} value={p.uid}>{p.nome}</option>)}
            </select></label>
            <label><span>Período</span><select className={periodo ? 'on' : ''} value={periodo} onChange={e => setPeriodo(e.target.value as typeof periodo)}>
              <option value="">Tudo</option><option value="7">7 dias</option><option value="30">30 dias</option>
            </select></label>
            <label><span>Situação</span><select className={situacao ? 'on' : ''} value={situacao} onChange={e => setSituacao(e.target.value as typeof situacao)}>
              <option value="">Todas</option><option value="nao-lidas">Não lidas</option><option value="esperando">Esperando você</option>
            </select></label>
            {(filtro !== 'todos' || empresa || q || mais > 0) && (
              <button type="button" className="btn btn-ghost btn-sm notif-filtro-limpar" onClick={() => { setFiltro('todos'); setEmpresa(''); setBusca(''); setPessoaF(''); setPeriodo(''); setSituacao(''); fechar(); }}>Limpar</button>
            )}
          </div>
        ) : (
          <div className="notif-filtro-caixa">
            <label className="notif-busca">
              <Icone nome="search" />
              <input type="search" value={busca} onChange={e => setBusca(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') fechar(); }} placeholder="Buscar nas notificações" aria-label="Buscar nas notificações" autoFocus />
            </label>
            <span className="notif-filtro-rotulo">Tipo</span>
            {FILTROS.map(f => (
              <button key={f.id} type="button" className="notif-filtro-opcao" aria-pressed={filtro === f.id} onClick={() => { setFiltro(f.id); fechar(); }}>
                <span>{f.rotulo}</span><span className="num">{conta(f.id)}</span>{filtro === f.id && <Icone nome="check" />}
              </button>
            ))}
            <span className="notif-filtro-rotulo">Empresa</span>
            <select className="input" value={empresa} onChange={e => { setEmpresa(e.target.value); fechar(); }} aria-label="Empresa">
              <option value="">Todas as empresas</option>
              {empresas.map(e => <option key={e} value={e}>{e}</option>)}
            </select>
            <span className="notif-filtro-rotulo">Pessoa</span>
            <select className="input" value={pessoaF} onChange={e => setPessoaF(e.target.value)} aria-label="Pessoa">
              <option value="">Todas as pessoas</option>
              {pessoas.map(p => <option key={p.uid} value={p.uid}>{p.nome}</option>)}
            </select>
            <span className="notif-filtro-rotulo">Período</span>
            <div className="notif-filtro-chips">
              {([['', 'Tudo'], ['7', '7 dias'], ['30', '30 dias']] as const).map(([v, r]) => (
                <button key={v} type="button" className={'chip-f' + (periodo === v ? ' on' : '')} aria-pressed={periodo === v} onClick={() => setPeriodo(v)}>{r}</button>
              ))}
            </div>
            <span className="notif-filtro-rotulo">Situação</span>
            <div className="notif-filtro-chips">
              {([['', 'Todas'], ['nao-lidas', 'Não lidas'], ['esperando', 'Esperando você']] as const).map(([v, r]) => (
                <button key={v} type="button" className={'chip-f' + (situacao === v ? ' on' : '')} aria-pressed={situacao === v} onClick={() => setSituacao(v)}>{r}</button>
              ))}
            </div>
            {(filtro !== 'todos' || empresa || q || mais > 0) && (
              <button type="button" className="btn btn-ghost btn-sm notif-filtro-limpar" onClick={() => { setFiltro('todos'); setEmpresa(''); setBusca(''); setPessoaF(''); setPeriodo(''); setSituacao(''); fechar(); }}>
                <Icone nome="x" />Limpar filtros
              </button>
            )}
          </div>
        )} />
    </>
  );
  // a caixa de entrada (Vitor, 10/12/2026: "nas notificacoes tenta seguir essa logica de inbox"; "arquivar, todas, enfim"):
  // Caixa de entrada (o que não foi arquivado, com o número do não lido), Todas e Arquivadas; o ponto azul no não lido; Marcar
  // tudo como lido e Arquivar tudo. O lido e o arquivado ficam neste navegador, por pessoa.
  const [aba, setAba] = useState<'entrada' | 'todas' | 'arquivadas'>('entrada');
  const [respondendo, setRespondendo] = useState<string | null>(null);
  // arquivada há mais de 30 dias some (Vitor, 10/12/2026: "notificacoes arquivadas somem depois de 30 dias")
  const naAba = visiveis.filter(l => !caixa.sumiu(l)).filter(l => aba === 'todas' || (aba === 'arquivadas') === caixa.arquivada(l));
  const naoLidas = linhas.filter(l => !caixa.arquivada(l) && !caixa.lida(l)).length;
  // o aviso ao arquivar (Vitor, 10/12/2026: "coloca esse aviso quando a pessoa quiser arquivar"); "Não avisar de novo" guarda
  const { modal } = useRetorno();
  const arquivar = async (todas: LinhaDaLista[]) => {
    // a da foto que falta não se arquiva: só sai quando a foto entra (16/12/2026)
    const cs = todas.filter(l => l.chave !== 'foto');
    if (!cs.length) return;
    if (!caixa.semAvisoDeArquivar) {
      const r = await modal<'sim' | 'sempre' | 'nao'>({ icone: 'caixaEntrada', titulo: cs.length > 1 ? 'Arquivar ' + cs.length + ' notificações?' : 'Arquivar a notificação?',
        texto: 'As notificações arquivadas somem depois de 30 dias.',
        botoes: [{ rotulo: 'Cancelar', valor: 'nao', variante: 'btn-outline' }, { rotulo: 'Não avisar de novo', valor: 'sempre', variante: 'btn-outline' }, { rotulo: 'Arquivar', valor: 'sim', variante: 'btn-primary' }] });
      if (r !== 'sim' && r !== 'sempre') return;
      if (r === 'sempre') caixa.naoAvisarDeArquivar();
    }
    caixa.arquivar(cs, true);
  };
  useEffect(() => { contar?.(naoLidas); }, [contar, naoLidas]);
  if (contar) return null;
  // a linha aberta continua aberta (com o que se escreve nela) quando a reunião muda de passo e a chave muda junto
  const fixa = (l: LinhaDaLista) => (l.tipo === 'reunioes' && !l.comunicado ? 'r' + l.id : l.chave);
  const clicar = (l: LinhaDaLista) => {
    caixa.ler([l]);
    if (l.abrir) { l.abrir(); return; }
    if (aberta === fixa(l)) { setAberta(null); return; }
    vm.escolherComunicado(l.id);
    setAberta(fixa(l));
  };
  if (hojeNoPerfil) {
    const deHoje = linhas.filter(l => !!l.em && new Date(l.em).toDateString() === hoje && !caixa.arquivada(l) && !caixa.sumiu(l))
      .sort((a, b) => new Date(b.em!).getTime() - new Date(a.em!).getTime());
    return (
      <section className="perfil-popup-secao perfil-popup-hoje">
        <h4><Icone nome="sino" width={14} height={14} />{hojeEnxuto ? 'Hoje' : 'Notificações de hoje'}</h4>
        {deHoje.length > 0 && <div className="perfil-popup-hoje-lista">{deHoje.map(l => (
          <button key={l.chave} type="button" className={'perfil-popup-item' + (caixa.lida(l) ? '' : ' nao-lida')} title={l.completo || l.titulo}
            onClick={() => { caixa.ler([l]); hojeNoPerfil.fechar(); if (l.abrir) l.abrir(); else hojeNoPerfil.abrirCentral(); }}>
            {l.pessoa?.uid ? <FotoDaLinha p={vm.comFoto(l.pessoa)} icone={l.icone} /> : <Icone nome={l.icone} />}
            <span className="perfil-popup-item-texto">
              <b>{l.autor ? l.autor.split(' ')[0] + ' ' + l.acao + (l.objeto ? ' ' + l.objeto : '') + (l.depois ? ' ' + l.depois : '') : l.titulo}</b>
              <span className="hint">{l.linha2 || (l.feitos?.length ? l.feitos.join(' · ') : l.trecho || l.rotulo)}</span>
            </span>
            <span className="hint num">{horaCurta(l)}</span>
          </button>
        ))}</div>}
        {!deHoje.length && <p className="hint perfil-popup-vazio">Nenhuma notificação hoje.</p>}
        <div className="perfil-popup-hoje-pe"><button type="button" className="btn btn-ghost btn-sm" onClick={() => { hojeNoPerfil.fechar(); hojeNoPerfil.abrirCentral(); }}>Ver todas</button></div>
      </section>
    );
  }
  return (
    <>
      {/* os filtros na fileira da busca, com o ícone (Vitor, 18/11/2026: "alinhe esse filtro na mesma linha da barra de pesquisa") */}
      {naCentral ? null : lugarDosFiltros ? createPortal(filtros, lugarDosFiltros) : filtros}
      {naCentral && (
        <div className="inbox">
          <div className="inbox-abas" role="tablist">
            {([['entrada', 'Caixa de entrada'], ['todas', 'Todas'], ['arquivadas', 'Arquivadas']] as const).map(([id, rotulo]) => (
              <button key={id} type="button" role="tab" aria-selected={aba === id} className={'inbox-aba' + (aba === id ? ' on' : '')} onClick={() => setAba(id)}>
                {rotulo}{id === 'entrada' && naoLidas > 0 && <span className="inbox-num">{naoLidas > 9 ? '9+' : naoLidas}</span>}
              </button>
            ))}
            {/* o Hoje na linha das abas (Vitor, 10/12/2026: "coloca na linha de todas, arquivadas") */}
            {!semHoje && <button type="button" className={'inbox-aba inbox-hoje' + (soHoje ? ' on' : '')} aria-pressed={soHoje} onClick={() => setSoHoje(v => !v)} title="Só as notificações de hoje">Hoje</button>}
            {filtrosDaCentral}
          </div>
          {aba !== 'arquivadas' && naAba.length > 0 && (
            <div className="inbox-acoes">
              <button type="button" className="btn btn-outline" onClick={() => caixa.ler(naAba)}><Icone nome="check" />Marcar tudo como lido</button>
              {aba === 'entrada' && <button type="button" className="btn btn-outline" onClick={() => void arquivar(naAba)}><Icone nome="caixaEntrada" />Arquivar tudo</button>}
            </div>
          )}
          {aba === 'arquivadas' && <p className="hint inbox-aviso"><Icone nome="clock" width={14} height={14} />As notificações arquivadas somem depois de 30 dias.</p>}
          <div className={'inbox-lista' + (cinza ? ' cinza' : '')}>
            {naAba.length ? naAba.map(l => {
              const aqui = aberta === fixa(l);
              const lida = caixa.lida(l);
              const arquivada = caixa.arquivada(l);
              // na atualização da tarefa, só a empresa (Vitor, 11/12/2026: "ja coloca o nome e numero da empresa, nao precisa atualizacao tarefa")
              const onde = l.feitos && l.empresas?.length ? l.empresas.join(', ') : [l.sistema ? 'Aviso do sistema' : '', l.rotulo, ...(l.empresas || []).slice(0, 1)].filter(Boolean).join(' · ');
              return (
                <article key={fixa(l)} className={'inbox-item' + (lida ? '' : ' nao-lida') + (aqui ? ' aberta' : '') + (l.sistema ? ' sistema ' + l.sistema : '') + (l.feitos ? ' atualizacao' : '')}>
                  <span className="inbox-ponto" aria-label={lida ? undefined : 'Não lida'} />
                  <FotosDaLinha l={l} comFoto={vm.comFoto} eu={vm.eu} />
                  <div className="inbox-corpo">
                    <button type="button" className="inbox-frase" onClick={() => clicar(l)} title={l.completo}>
                      {l.autor ? <><b>{l.autor.split(' ')[0]}</b> {l.acao}{l.objeto ? <> <b>{l.objeto}</b></> : null}{l.depois ? ' ' + l.depois : null}</> : <b>{l.titulo}</b>}
                    </button>
                    <span className="hint inbox-onde">{onde}</span>
                    {l.checklist && (
                      <ul className="inbox-checklist" aria-label="Checklist">
                        {(inteiras.includes(l.chave + '|ck') ? l.checklist : l.checklist.slice(0, 6)).map(i => (
                          <li key={i.nome} className={i.marcado ? 'feito' : i.marcado === false ? 'desfeito' : 'so-obs'}>
                            <span className="inbox-check" aria-label={i.marcado ? 'Marcado' : i.marcado === false ? 'Desmarcado' : 'Observado'}>{i.marcado && <Icone nome="check" width={12} height={12} />}</span>
                            <span className="inbox-check-texto">
                              <span className="inbox-check-nome">{i.nome}</span>
                              {i.obs ? <q className="inbox-check-obs">{i.obs}</q> : i.mudouObs ? <span className="hint"> · mudou a observação</span> : null}
                            </span>
                          </li>
                        ))}
                        {l.checklist.length > 6 && (
                          <li className="inbox-feitos-mais">
                            <button type="button" className="btn-link" onClick={() => setInteiras(x => (x.includes(l.chave + '|ck') ? x.filter(c => c !== l.chave + '|ck') : [...x, l.chave + '|ck']))}>
                              {inteiras.includes(l.chave + '|ck') ? 'Ver menos' : 'e mais ' + (l.checklist.length - 6)}
                            </button>
                          </li>
                        )}
                      </ul>
                    )}
                    {l.feitos && l.feitos.length > 0 && (
                      <ul className="inbox-feitos">
                        {(inteiras.includes(l.chave) ? l.feitos : l.feitos.slice(0, 3)).map(t => <li key={t}>{t.length > 120 && !inteiras.includes(l.chave) ? t.slice(0, 120) + '…' : t}</li>)}
                        {(l.feitos.length > 3 || l.feitos.some(t => t.length > 120)) && (
                          <li className="inbox-feitos-mais">
                            <button type="button" className="btn-link" aria-expanded={inteiras.includes(l.chave)}
                              onClick={() => { caixa.ler([l]); setInteiras(x => (x.includes(l.chave) ? x.filter(c => c !== l.chave) : [...x, l.chave])); }}>
                              {inteiras.includes(l.chave) ? 'Ver menos' : l.feitos.length > 3 ? 'e mais ' + (l.feitos.length - 3) : 'Ver tudo'}
                            </button>
                          </li>
                        )}
                      </ul>
                    )}
                    {l.trecho && <p className="inbox-trecho">{l.trecho.length > 160 ? l.trecho.slice(0, 160) + '…' : l.trecho}</p>}
                    {(l.selo || (l.abrir && l.pendente) || l.temAnexo) && (
                      <div className="inbox-rodape">
                        {l.cobranca ? <button type="button" className={'btn btn-sm ' + (respondendo === l.chave ? 'btn-ghost' : 'btn-outline')} onClick={() => { caixa.ler([l]); setRespondendo(r => (r === l.chave ? null : l.chave)); }}>{respondendo === l.chave ? 'Cancelar' : 'Responder'}</button>
                          : l.abrir && l.pendente ? <button type="button" className="btn btn-outline btn-sm" onClick={() => clicar(l)}>{l.sistema ? l.botao || 'Anexar o novo' : 'Responder'}</button>
                          : l.temAnexo && <button type="button" className="btn btn-outline btn-sm" onClick={() => clicar(l)}><Icone nome="clipe" />Abrir</button>}
                        {/* o selo "Responder" repetia o botão */}
                        {!(l.abrir && l.pendente) && l.selo}
                      </div>
                    )}
                    {/* a resposta da cobrança ali mesmo (Vitor, 10/12/2026: "clicando em responder eu nao consigo responder") */}
                    {l.cobranca && respondendo === l.chave && (
                      <RespostaDaCobranca onEnviar={async texto => { const ok = await vm.responderCobranca(l.cobranca!, texto); if (ok) setRespondendo(null); return ok; }}
                        onAbrir={() => l.abrir?.()} />
                    )}
                    {aqui && (
                      <div className="notif-detalhe">
                        {!l.comunicado && vm.reuniao?.id === l.id && <DetalheDaReuniao x={vm.reuniao} vm={vm.reunioesVm} />}
                        {l.comunicado && vm.comunicado?.id === l.id && <DetalheDoComunicado c={vm.comunicado} vm={vm} mural={mural} podeMexer={podeMexer} devNovo />}
                      </div>
                    )}
                  </div>
                  {/* a data e a hora no canto de cima, à direita (Vitor, 10/12/2026: "to achando data e horario baguncado") */}
                  <span className="inbox-hora" title={l.quando}>{horaCurta(l)}</span>
                  <div className="inbox-mexer">
                    <button type="button" className="btn btn-ghost btn-icone" title={lida ? 'Marcar como não lida' : 'Marcar como lida'} aria-label={lida ? 'Marcar como não lida' : 'Marcar como lida'}
                      onClick={() => (lida ? caixa.desler(l) : caixa.ler([l]))}><Icone nome={lida ? 'envelope' : 'check'} /></button>
                    {l.chave !== 'foto' && <button type="button" className="btn btn-ghost btn-icone" title={arquivada ? 'Voltar para a caixa de entrada' : 'Arquivar (some depois de 30 dias)'} aria-label={arquivada ? 'Desarquivar' : 'Arquivar'}
                      onClick={() => (arquivada ? caixa.arquivar([l], false) : void arquivar([l]))}><Icone nome={arquivada ? 'girar' : 'caixaEntrada'} /></button>}
                  </div>
                </article>
              );
            }) : <Vazio compacto icone="sino" titulo={q ? 'Nada com "' + busca.trim() + '"' : aba === 'arquivadas' ? 'Nada arquivado' : aba === 'entrada' ? 'Caixa de entrada vazia' : 'Nada por aqui'} />}
          </div>
        </div>
      )}
      {!naCentral && <section className="card notif-lista">
        {visiveis.length ? visiveis.map(l => {
          const aqui = aberta === fixa(l);
          return (
            <Fragment key={fixa(l)}>
              <button type="button" className={'notif-linha' + (l.feitos ? ' atualizacao' : '') + (aqui ? ' aberta' : '') + (l.pendente ? ' pendente' : '')} aria-expanded={l.abrir ? undefined : aqui} onClick={() => clicar(l)}>
                {l.pessoa?.uid ? <FotoDaLinha p={vm.comFoto(l.pessoa)} icone={l.icone} /> : <span className="notif-icone"><Icone nome={l.icone} /></span>}
                <span className="notif-titulo" title={l.completo}><b>{l.titulo}</b><span className="hint">{l.feitos ? l.feitos.join(' · ') : l.rotulo}</span></span>
                {/* com a foto, sem o nome ao lado (Vitor, 10/12/2026: "Remove o nome da pessoa, ja que tem a foto de perfil") */}
                <span className="hint notif-quem">{l.pessoa?.uid ? '' : l.quem}</span>
                <span className="hint notif-quando">{l.quando}</span>
                <span className="notif-selo">{l.selo}</span>
                <Icone nome={l.abrir ? 'chevronRight' : aqui ? 'chevronDown' : 'chevronRight'} />
              </button>
              {aqui && (
                <div className="notif-detalhe">
                  {!l.comunicado && vm.reuniao?.id === l.id && <DetalheDaReuniao x={vm.reuniao} vm={vm.reunioesVm} />}
                  {l.comunicado && vm.comunicado?.id === l.id && <DetalheDoComunicado c={vm.comunicado} vm={vm} mural={mural} podeMexer={podeMexer} devNovo />}
                </div>
              )}
            </Fragment>
          );
        }) : <Vazio compacto icone="sino" titulo={q ? 'Nada com "' + busca.trim() + '"' : soHoje ? 'Nada hoje' : empresa ? 'Nada dessa empresa' : 'Nada por aqui'} />}
      </section>}
    </>
  );
}

/**
 * As fotos da notificação na caixa de entrada (Vitor, 10/12/2026: "Todo usuario envolvido naquela tarefa, ou aviso aparece a
 * foto"): a principal grande e as outras pessoas envolvidas (sem a própria pessoa) pequenas, sobrepostas embaixo; o aviso geral
 * da direção leva a logo da Nilma.
 */
function FotosDaLinha({ l, comFoto, eu }: { l: LinhaDaLista; comFoto: (p: { uid: string; nome: string }) => { nome: string; foto: string | null; iniciais: string }; eu: string }) {
  if (l.geral) {
    return (
      <span className="notif-foto notif-foto-logo" title="Nilma Contabilidade">
        <img src={urlDoLogoNilma()} alt="" />
        <span className="notif-foto-tipo" aria-hidden="true"><Icone nome={l.icone} /></span>
      </span>
    );
  }
  const principal = l.pessoa?.uid ? l.pessoa : null;
  const vistos = new Set([principal?.uid, eu]);
  const outros = (l.envolvidos || []).filter(p => p.uid && !vistos.has(p.uid) && (vistos.add(p.uid), true));
  if (!principal && !outros.length) return <span className="notif-icone"><Icone nome={l.icone} /></span>;
  const [primeira, ...resto] = principal ? [principal, ...outros] : outros;
  return (
    <span className="notif-fotos">
      <FotoDaLinha p={comFoto(primeira)} icone={l.icone} />
      {resto.length > 0 && (
        <span className="notif-fotos-outros">
          {/* no máximo 3 fotos por notificação, a principal e mais 2 (Vitor, 10/12/2026: "ate 3 pessoas por tarefa... o limite maximo") */}
          {resto.slice(0, 2).map(p => { const f = comFoto(p); return (
            <span key={p.uid} className="notif-foto-mini" title={f.nome}>{f.foto ? <img src={f.foto} alt="" /> : iniciaisLimpas(f.nome)}</span>
          ); })}
        </span>
      )}
    </span>
  );
}

/** As iniciais sem o que vem entre parênteses ("Felipe (exemplo)" → "F", não "F("). */
function iniciaisLimpas(nome: string): string {
  const partes = nome.replace(/\([^)]*\)/g, ' ').trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] || '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase() || '?';
}

/** A foto de quem a notificação envolve (Vitor, 10/12/2026: "usar foto de perfil quando envolver outro usuario"), com o ícone do tipo no canto. */
function FotoDaLinha({ p, icone }: { p: { nome: string; foto: string | null; iniciais: string }; icone: NomeIcone }) {
  return (
    <span className="notif-foto" title={p.nome}>
      {p.foto ? <img src={p.foto} alt="" /> : <span className="notif-foto-iniciais">{iniciaisLimpas(p.nome) !== '?' ? iniciaisLimpas(p.nome) : p.iniciais}</span>}
      <span className="notif-foto-tipo" aria-hidden="true"><Icone nome={icone} /></span>
    </span>
  );
}

/**
 * O lido e o arquivado da caixa de entrada, neste navegador, por pessoa. Na primeira vez, só o que chegou nos últimos 3 dias (ou
 * ainda pede algo) vem como não lido: o histórico antigo não entra todo de uma vez.
 */
function useCaixaDeEntrada(uid: string) {
  // lido direto do guardado: o número do sino e a janela (e a outra aba) veem a mesma caixa; antes cada um tinha a sua cópia, e a
  // lida ao montar, sem o uid ainda, era a de ninguém
  const texto = useTextoDaCaixa(uid);
  const [desdeDoComeco] = useState(() => new Date(Date.now() - 3 * 864e5).toISOString());
  const [montadoEm] = useState(() => new Date().toISOString());
  const ler = (t: string | null): EstadoDaCaixa => {
    try {
      const v = JSON.parse(t || 'null');
      if (v && Array.isArray(v.lidas)) {
        const e: EstadoDaCaixa = { naoLidas: [], arquivadas: [], arquivadasEm: {}, desde: desdeDoComeco, ...v };
        // as arquivadas sem data (de antes do prazo) contam de agora
        for (const c of e.arquivadas) e.arquivadasEm[c] ??= montadoEm;
        return e;
      }
    } catch { /* começa do zero */ }
    return { lidas: [], naoLidas: [], arquivadas: [], arquivadasEm: {}, desde: desdeDoComeco };
  };
  const estado = ler(texto);
  const mudar = (f: (e: EstadoDaCaixa) => EstadoDaCaixa) => guardarCaixa(uid, JSON.stringify(f(ler(textoDaCaixa(uid)))));
  const sem = (lista: string[], tirar: string[]) => lista.filter(x => !tirar.includes(x));
  const TRINTA_DIAS = 30 * 864e5;
  const das = (ls: readonly LinhaDaLista[], e: EstadoDaCaixa) => ls.flatMap(l => chavesEmUso(l, e));
  const arquivada = (l: LinhaDaLista) => chavesEmUso(l, estado).every(c => estado.arquivadas.includes(c));
  return {
    lida: (l: LinhaDaLista) => linhaLida(l, estado),
    arquivada,
    /** arquivada há mais de 30 dias: não aparece em lugar nenhum */
    sumiu: (l: LinhaDaLista) => arquivada(l) && chavesEmUso(l, estado).every(c => Date.now() - new Date(estado.arquivadasEm[c] || Date.now()).getTime() > TRINTA_DIAS),
    semAvisoDeArquivar: !!estado.semAviso,
    naoAvisarDeArquivar: () => mudar(e => ({ ...e, semAviso: true })),
    ler: (ls: readonly LinhaDaLista[]) => mudar(e => { const cs = das(ls, e); return { ...e, lidas: [...new Set([...e.lidas, ...cs])].slice(-2000), naoLidas: sem(e.naoLidas, cs) }; }),
    desler: (l: LinhaDaLista) => mudar(e => { const cs = das([l], e); return { ...e, lidas: sem(e.lidas, cs), naoLidas: [...new Set([...e.naoLidas, ...cs])] }; }),
    arquivar: (ls: readonly LinhaDaLista[], sim: boolean) => mudar(e => {
      const cs = das(ls, e);
      const em = { ...e.arquivadasEm };
      const agora = new Date().toISOString();
      for (const c of cs) { if (sim) em[c] ??= agora; else delete em[c]; }
      return { ...e, arquivadasEm: em, arquivadas: sim ? [...new Set([...e.arquivadas, ...cs])].slice(-2000) : sem(e.arquivadas, cs), lidas: sim ? [...new Set([...e.lidas, ...cs])].slice(-2000) : e.lidas };
    }),
  };
}

/** a caixa para responder a cobrança na própria notificação: o texto, Enviar (ou Ctrl+Enter) e o atalho para abrir a tarefa */
function RespostaDaCobranca({ onEnviar, onAbrir }: { onEnviar: (texto: string) => Promise<boolean>; onAbrir: () => void }) {
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const enviar = async () => {
    if (!texto.trim() || enviando) return;
    setEnviando(true);
    try { if (await onEnviar(texto.trim())) setTexto(''); } finally { setEnviando(false); }
  };
  return (
    <div className="inbox-resposta">
      <textarea className="input" rows={2} autoFocus placeholder="Escreva o andamento da tarefa…" value={texto}
        onChange={e => setTexto(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void enviar(); } }} />
      <div className="inbox-resposta-acoes">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onAbrir}>Abrir a tarefa</button>
        <button type="button" className="btn btn-primary btn-sm" disabled={!texto.trim() || enviando} onClick={() => void enviar()}>
          {enviando ? <span className="btn-spinner" /> : <Icone nome="aviao" />}Enviar
        </button>
      </div>
    </div>
  );
}

/** a hora da notificação, curta: hoje só a hora; este ano, dia/mês e a hora; antes, a data inteira */
function horaCurta(l: { em?: string; quando: string }): string {
  const d = l.em ? new Date(l.em) : null;
  if (!d || isNaN(d.getTime())) return l.quando;
  const hoje = new Date();
  const hh = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === hoje.toDateString()) return hh;
  if (d.getFullYear() === hoje.getFullYear()) return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + hh;
  return d.toLocaleDateString('pt-BR');
}
