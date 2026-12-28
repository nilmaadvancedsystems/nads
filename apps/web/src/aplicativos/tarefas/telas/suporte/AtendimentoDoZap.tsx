// O atendimento com protocolo na conversa (10/12/2026, o dono: "vamos usar um numero so para o contabil e fiscal, entao
// precisamos montar um sistema de encaminhamento e protocolo"; "dp tambem"): a faixa com o número, o setor e quem cuida, e as
// janelas de transferir (para outro setor, ou para uma pessoa) e de encerrar. Quem faz é o robô (o pedido whatsapp-acao):
// ele avisa o cliente e, no encerramento, manda a pesquisa de satisfação.
// O pedido na tela (10/12/2026: "quero que encaminhe para a pessoa com um pedido na tela dela"; "pra realmente ter o feedback,
// e fique sempre com o nome la 'contabil Felipe'"): o cartão com Aceitar em qualquer tela do nads; aceito, o cliente é avisado.
import { Icone, LogoWhatsApp } from '@nads/ui';
import { robos } from '@nads/core';
import { usePopupSozinho } from '../../../../comum/modoDesenvolvedor';
import { useNovidade } from '../../../../comum/novidades';
import { useState } from 'react';
import { consultoriaMarcada } from '../../../robos/dados/consultoria';
import { Caixa } from './AnexosDoZap';
import { BotaoDoZap } from './BasicosDoZap';
import { IconeDoZap } from './IconeDoZap';
import type { VmDosClientes } from './useClientesNoWhatsapp';

type Aberta = NonNullable<VmDosClientes['aberta']>;
/** quem já pode passar para a IA pelo menu ⋮: a conversa de um contato registrado (não grupo, não nova) */
export const podeIa = (c: Pick<Aberta, 'grupo' | 'nova' | 'registrada'>): boolean => !c.grupo && !c.nova && !!c.registrada;
export type JanelaDoAtendimento = '' | 'transferir' | 'encerrar' | 'frequente' | 'devolver' | 'redirecionar';

/** A consultoria que o cliente confirmou por escrito com a Sona (23/12/2026, novidade consultoria-pelo-chat): só leitura do resumo. */
const EtiquetaDaConsultoria = () => <>{' '}<span className="badge badge-neutral">Consultoria marcada</span></>;

/** A faixa embaixo do topo da conversa: "Contábil · Felipe", o protocolo e, se o pedido é desta pessoa, o Aceitar. */
export function FaixaDoProtocolo({ c, vm, abrir }: { c: Aberta; vm: VmDosClientes; abrir: (j: JanelaDoAtendimento) => void }) {
  const comConsultoria = useNovidade('consultoria-pelo-chat');
  const a = c.atendimento;
  if (!a) return null;
  const situacao = a.paraMim ? 'esperando você aceitar' : a.aceitoPor ? 'aceito por ' + robos.nomeCurto(a.aceitoPor) : a.quem.length === 1 ? 'esperando ' + robos.nomeCurto(a.quem[0]) + ' aceitar' : 'esperando alguém do ' + a.nomeDoSetor + ' aceitar';
  return (
    <div className={'zap-protocolo' + (a.paraMim ? ' pedindo' : '')} role="status">
      <span className="zap-protocolo-selo">{a.nome}</span>
      <span className="zap-protocolo-texto"><b>Protocolo {a.protocolo}{comConsultoria && consultoriaMarcada(a.pedido) && <EtiquetaDaConsultoria />}</b><small>{situacao} · desde {a.desde}</small></span>
      {a.paraMim && <button type="button" className="zap-protocolo-aceitar" disabled={vm.aceitando(c.id)} onClick={() => vm.aceitarAtendimento(c.id)}><IconeDoZap nome="tique" />Aceitar</button>}
      {/* 21/12/2026, o dono: "coloca o botão de passar pra IA mais facilmente aqui" (o mesmo do menu ⋮, para o contato registrado) */}
      {podeIa(c) && <BotaoDoZap icone="ia" rotulo="Passar para a IA" onClick={vm.passarParaAIa} />}
      {a.devolverPara && <BotaoDoZap icone="voltar" rotulo={'Devolver para ' + a.devolverPara} onClick={() => abrir('devolver')} />}
      <BotaoDoZap icone="encaminhar" rotulo="Transferir atendimento" onClick={() => abrir('transferir')} />
      <BotaoDoZap icone="tique" rotulo="Encerrar atendimento" onClick={() => abrir('encerrar')} />
    </div>
  );
}

/** O que o cliente quer, um item por linha (21/12/2026): no aviso do pedido e no alto da conversa até alguém assumir. */
function ResumoDoPedido({ itens, disse }: { itens: readonly string[]; disse: string }) {
  const comConsultoria = useNovidade('consultoria-pelo-chat');
  return (
    <div className="zap-resumo-pedido">
      <b>O que o cliente quer{comConsultoria && consultoriaMarcada(itens) && <EtiquetaDaConsultoria />}</b>
      {itens.length === 1 ? <p>{itens[0]}</p> : <ul>{itens.map(i => <li key={i}>{i}</li>)}</ul>}
      {/* 21/12/2026 ("mais específico"): as palavras dele, só o que a lista ainda não diz (23/12/2026, "deixa mais direto") */}
      {disse && <p className="zap-resumo-disse">Escreveu “{disse}”</p>}
    </div>
  );
}

/** O resumo no alto da conversa enquanto ninguém assumiu o atendimento. */
export function PedidoDoCliente({ c }: { c: Aberta }) {
  const a = c.atendimento;
  if (!a || a.aceitoPor || !a.pedido.length) return null;
  return <div className="zap-fixada zap-fixada-pedido" role="note"><ResumoDoPedido itens={a.pedido} disse={a.disse} /></div>;
}

/** A nota de passagem presa no alto da conversa (21/12/2026), para quem recebeu: até o Aceitar, ou o Ciente de quem já é o dono. */
export function NotaDePassagem({ c, vm }: { c: Aberta; vm: VmDosClientes }) {
  const p = c.atendimento?.passagem;
  // redirecionada sem protocolo (22/12/2026): de quem veio e a nota, até alguém da equipe responder
  if (!p && c.redirecionada) return (
    <div className="zap-fixada" role="note">
      <span className="zap-fixada-ir" title={c.redirecionada.nota}><IconeDoZap nome="encaminhar" /><span><b>{c.redirecionada.por} passou esta conversa para você{c.redirecionada.nota ? ':' : '.'}</b> {c.redirecionada.nota}</span></span>
    </div>
  );
  if (!p) return null;
  return (
    <div className="zap-fixada" role="note">
      <span className="zap-fixada-ir" title={p.nota}><IconeDoZap nome="fixar" /><span><b>{p.devolvido ? 'Devolvido por ' : 'Nota de '}{p.por}:</b> {p.nota}</span></span>
      {c.atendimento?.souDono && <button type="button" className="zap-protocolo-aceitar" onClick={vm.cienteDaNota}><IconeDoZap nome="tique" />Ciente</button>}
    </div>
  );
}

/** O cartão dos pedidos está na tela? `ligado`: a novidade do atendimento ligada e os pop-ups sozinhos permitidos. */
export const cartaoDePedidosAparece = (ligado: boolean, vm: { disponivel: boolean; pedidos: readonly unknown[] }): boolean => ligado && vm.disponivel && vm.pedidos.length > 0;

/**
 * Os pedidos de atendimento desta pessoa, em qualquer tela: o cliente, o setor, o protocolo e a última mensagem, com Aceitar
 * (a pessoa assume, o cliente é avisado e a conversa abre) e Agora não (volta em 15 min, até alguém aceitar).
 */
export function PedidosDeAtendimento({ vm, aceitar }: { vm: VmDosClientes; aceitar: (id: string) => void }) {
  const sozinho = usePopupSozinho();
  const ligado = useNovidade('atendimento-do-whatsapp');
  if (!cartaoDePedidosAparece(ligado && sozinho, vm)) return null;
  const mais = vm.pedidos.length - 1;
  const p = vm.pedidos[0];
  return (
    <section className="card pedido-atendimento" role="alertdialog" aria-label={'Novo atendimento do ' + p.nomeDoSetor}>
      <header className="pedido-atendimento-topo">
        <LogoWhatsApp />
        <span>Novo atendimento · <b>{p.nomeDoSetor}</b></span>
        <small>{p.quando}</small>
      </header>
      <div className="pedido-atendimento-cliente">
        <span className="pedido-atendimento-foto" aria-hidden="true">{p.foto ? <img src={p.foto} alt="" /> : p.inicial}</span>
        <span className="pedido-atendimento-quem"><b>{p.empresa}</b><small>Protocolo {p.protocolo}</small></span>
      </div>
      {/* 21/12/2026 ("quando a pessoa vai assumir, um resumo do que o cliente quer"): a lista do pedido; sem ela, a última mensagem */}
      {p.pedido.length ? <ResumoDoPedido itens={p.pedido} disse={p.disse} /> : p.texto && <p className="pedido-atendimento-texto">{p.texto}</p>}
      <div className="pedido-atendimento-acoes">
        <button type="button" className="btn btn-outline" onClick={() => vm.adiarAtendimento(p.id)}>Agora não</button>
        <button type="button" className="btn btn-primary" disabled={vm.aceitando(p.id)} onClick={() => aceitar(p.id)}><Icone nome="check" />Aceitar</button>
      </div>
      {mais > 0 && <p className="pedido-atendimento-mais">e mais {mais} {mais > 1 ? 'pedidos' : 'pedido'} esperando</p>}
    </section>
  );
}

export function JanelaDoAtendimento({ qual, vm, c, fechar }: { qual: JanelaDoAtendimento; vm: VmDosClientes; c: Aberta; fechar: () => void }) {
  if (qual === 'frequente') return <Frequente vm={vm} c={c} fechar={fechar} />;
  if (qual === 'redirecionar') return <Redirecionar vm={vm} c={c} fechar={fechar} />;
  if (!c.atendimento) return null;
  if (qual === 'encerrar') return <Encerrar vm={vm} c={c} fechar={fechar} />;
  if (qual === 'devolver') return <Devolver vm={vm} c={c} fechar={fechar} />;
  return qual === 'transferir' ? <Transferir vm={vm} c={c} fechar={fechar} /> : null;
}

/** O Devolver (21/12/2026): volta para quem transferiu, com o motivo (só a equipe vê); nada vai ao cliente. */
function Devolver({ vm, c, fechar }: { vm: VmDosClientes; c: Aberta; fechar: () => void }) {
  const [motivo, setMotivo] = useState('');
  return (
    <Caixa titulo="Devolver atendimento" fechar={fechar} botao={'Devolver para ' + (c.atendimento?.devolverPara || '')} pronto={!!motivo.trim()} enviar={() => { vm.devolverAtendimento(motivo); fechar(); }}>
      <p className="zap-pix-dica">O atendimento <b>nº {c.atendimento?.protocolo}</b> volta para <b>{c.atendimento?.devolverPara}</b>, que é avisado. Nada vai ao cliente.</p>
      <label htmlFor="zap-motivo-devolver" className="zap-caixinha"><small>Motivo (só a equipe vê)</small><input id="zap-motivo-devolver" type="text" autoFocus autoComplete="off" maxLength={robos.MAX_NOTA_DE_PASSAGEM} value={motivo} onChange={e => setMotivo(e.target.value)} /></label>
    </Caixa>
  );
}

/**
 * Encerrar: concluído ou "não deu para concluir" (21/12/2026). Sem concluir, o motivo é obrigatório e vai ao cliente com a
 * explicação (o dono: "quero opções de recusar do porquê o atendimento não foi concluído e que seja enviado para o cliente").
 */
function Encerrar({ vm, c, fechar }: { vm: VmDosClientes; c: Aberta; fechar: () => void }) {
  const [concluido, setConcluido] = useState(true);
  const [porQue, setPorQue] = useState<robos.PorQueSemConcluir | ''>('');
  const [explicacao, setExplicacao] = useState('');
  const outro = porQue === 'outro';
  return (
    <Caixa titulo="Encerrar atendimento" fechar={fechar} botao={concluido ? 'Encerrar' : 'Encerrar sem concluir'} pronto={concluido || robos.semConcluirPronto(porQue, explicacao)}
      enviar={() => { if (!concluido && !porQue) return; vm.encerrarAtendimento(concluido || !porQue ? undefined : { porQue, explicacao }); fechar(); }}>
      <p className="zap-pix-dica">O atendimento <b>nº {c.atendimento?.protocolo}</b> ({c.atendimento?.nome}) será encerrado.</p>
      <div className="zap-transferir-setores dois" role="radiogroup" aria-label="Como terminou">
        <button type="button" role="radio" aria-checked={concluido} onClick={() => setConcluido(true)}>Concluído</button>
        <button type="button" role="radio" aria-checked={!concluido} onClick={() => setConcluido(false)}>Não deu para concluir</button>
      </div>
      {concluido
        ? <p className="zap-pix-dica">O cliente recebe a mensagem de encerramento e, se a pesquisa estiver ligada, a pergunta da nota.</p>
        : <>
            <div className="zap-transferir-pessoas motivos" role="radiogroup" aria-label="Por que não deu para concluir">
              {robos.MOTIVOS_SEM_CONCLUIR.map(m => (
                <button key={m.valor} type="button" role="radio" className="zap-transferir-pessoa" aria-checked={porQue === m.valor} onClick={() => setPorQue(m.valor)}>
                  <span className="zap-transferir-nome">{m.rotulo}</span><span className="zap-transferir-marca" aria-hidden />
                </button>
              ))}
            </div>
            <label htmlFor="zap-explicacao-encerrar" className="zap-caixinha">
              <small>Explicação para o cliente{outro ? '' : ' (opcional)'}</small>
              <textarea id="zap-explicacao-encerrar" rows={2} style={{ minHeight: 64 }} autoComplete="off" maxLength={robos.MAX_EXPLICACAO_AO_CLIENTE} value={explicacao} onChange={e => setExplicacao(e.target.value)} />
            </label>
            <p className="zap-pix-dica">{porQue
              ? <>O cliente recebe, sem a pergunta da nota: “{robos.textoDoEncerrado(c.atendimento?.protocolo || '', 'equipe', 'nao-concluido', { porQue, explicacao: explicacao || (outro ? '…' : '') }).replace(/\*/g, '')}”</>
              : 'Escolha o motivo: ele vai ao cliente junto com a explicação, sem a pergunta da nota.'}</p>
          </>}
    </Caixa>
  );
}

/**
 * O atendimento frequente (21/12/2026, o dono: "tem alguns clientes que conversamos muito frequentemente e vai ser ruim manter
 * isso com um monte de protocolos"): ligado, o robô não abre protocolo e a conversa fica com o setor (ou a pessoa) escolhido.
 */
function Frequente({ vm, c, fechar }: { vm: VmDosClientes; c: Aberta; fechar: () => void }) {
  const [setor, setSetor] = useState<robos.SetorQueResponde>(c.atendimento?.setor || 'contabil');
  const [pessoa, setPessoa] = useState('');
  const doSetor = vm.equipe.filter(p => p.setor === setor).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  if (c.frequente) {
    return (
      <Caixa titulo="Atendimento frequente" fechar={fechar} botao="Desligar" pronto enviar={() => { vm.mudarFrequente(false); fechar(); }}>
        <p className="zap-pix-dica">Ligado: as mensagens vão direto para {c.frequente.pessoa ? <b>{c.frequente.pessoa}</b> : <>o <b>{c.frequente.nomeDoSetor}</b></>}, sem protocolo. Desligado, o robô volta a atender e a abrir protocolos.</p>
      </Caixa>
    );
  }
  return (
    <Caixa titulo="Atendimento frequente (sem protocolo)" fechar={fechar} botao="Ligar" pronto enviar={() => { vm.mudarFrequente(true, setor, pessoa); fechar(); }}>
      <p className="zap-transferir-dica">Para o cliente com quem a equipe fala sempre: o robô não abre protocolo, não pergunta a nota e não encerra sozinho. As mensagens avisam a equipe como uma conversa comum, e o menu só vem se o cliente pedir.{c.atendimento && <> O atendimento <b>nº {c.atendimento.protocolo}</b> aberto se encerra, sem mensagem ao cliente.</>}</p>
      <div className="zap-transferir-setores" role="radiogroup" aria-label="Setor">
        {robos.SETORES_DO_ATENDIMENTO.map(s => (
          <button key={s} type="button" role="radio" aria-checked={setor === s} onClick={() => { setSetor(s); setPessoa(''); }}>{robos.NOME_DO_SETOR[s]}</button>
        ))}
      </div>
      <div className="zap-transferir-pessoas" role="radiogroup" aria-label="Quem cuida">
        <button type="button" role="radio" className="zap-transferir-pessoa" aria-checked={!pessoa} onClick={() => setPessoa('')}>
          <span className="zap-transferir-avatar equipe" aria-hidden="true"><IconeDoZap nome="grupo" cheio /></span>
          <span className="zap-transferir-nome">Quem cuida da empresa<small>O responsável do {robos.NOME_DO_SETOR[setor]} no cadastro, ou o setor todo</small></span>
          <i className="zap-transferir-marca" aria-hidden="true" />
        </button>
        {doSetor.map(p => (
          <button key={p.uid} type="button" role="radio" className="zap-transferir-pessoa" aria-checked={pessoa === p.uid} onClick={() => setPessoa(p.uid)}>
            <span className="zap-transferir-avatar" aria-hidden="true">{iniciais(p.nome)}</span>
            <span className="zap-transferir-nome">{p.nome}</span>
            <i className="zap-transferir-marca" aria-hidden="true" />
          </button>
        ))}
      </div>
    </Caixa>
  );
}

const iniciais = (nome: string) => nome.trim().split(/\s+/).slice(0, 2).map(p => p[0] || '').join('').toUpperCase() || '?';

/** Redirecionar sem protocolo (22/12/2026): para uma pessoa, ou para o setor inteiro; a nota é opcional e só a equipe vê. */
function Redirecionar({ vm, c, fechar }: { vm: VmDosClientes; c: Aberta; fechar: () => void }) {
  const [setor, setSetor] = useState<robos.SetorQueResponde>('contabil');
  const [pessoa, setPessoa] = useState('');
  const [nota, setNota] = useState('');
  const doSetor = vm.equipe.filter(p => p.setor === setor).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const escolhido = pessoa ? doSetor.find(p => p.uid === pessoa)?.nome || '' : '';
  return (
    <Caixa titulo="Redirecionar conversa" fechar={fechar} botao={'Passar para ' + (escolhido ? robos.nomeCurto(escolhido) : 'o ' + robos.NOME_DO_SETOR[setor])} pronto enviar={() => { vm.redirecionar(setor, pessoa, nota); fechar(); }}>
      <p className="zap-transferir-dica">Sem protocolo: a conversa de <b>{c.empresa}</b> passa para quem você escolher e aparece na tela dessa pessoa. O cliente não recebe nada.</p>
      <div className="zap-transferir-setores" role="radiogroup" aria-label="Setor">
        {robos.SETORES_DO_ATENDIMENTO.map(s => (
          <button key={s} type="button" role="radio" aria-checked={setor === s} onClick={() => { setSetor(s); setPessoa(''); }}>{robos.NOME_DO_SETOR[s]}</button>
        ))}
      </div>
      <div className="zap-transferir-pessoas" role="radiogroup" aria-label="Para quem">
        <button type="button" role="radio" className="zap-transferir-pessoa" aria-checked={!pessoa} onClick={() => setPessoa('')}>
          <span className="zap-transferir-avatar equipe" aria-hidden="true"><IconeDoZap nome="grupo" cheio /></span>
          <span className="zap-transferir-nome">Todos do {robos.NOME_DO_SETOR[setor]}<small>A conversa aparece para o setor inteiro; quem responder fica com ela</small></span>
          <i className="zap-transferir-marca" aria-hidden="true" />
        </button>
        {doSetor.length > 0 && <p className="zap-transferir-titulo">Ou uma pessoa do {robos.NOME_DO_SETOR[setor]}</p>}
        {doSetor.map(p => (
          <button key={p.uid} type="button" role="radio" className="zap-transferir-pessoa" aria-checked={pessoa === p.uid} onClick={() => setPessoa(p.uid)}>
            <span className="zap-transferir-avatar" aria-hidden="true">{iniciais(p.nome)}</span>
            <span className="zap-transferir-nome">{p.nome}</span>
            <i className="zap-transferir-marca" aria-hidden="true" />
          </button>
        ))}
        {!doSetor.length && <p className="zap-transferir-titulo">Ninguém do {robos.NOME_DO_SETOR[setor]} na equipe: vai para um Diretor.</p>}
      </div>
      <label htmlFor="zap-nota-redirecionar" className="zap-caixinha"><small>Nota (opcional, só a equipe vê)</small><textarea id="zap-nota-redirecionar" rows={2} maxLength={robos.MAX_NOTA_DE_PASSAGEM} placeholder="O que o cliente quer, o que já foi feito" value={nota} onChange={e => setNota(e.target.value)} /></label>
    </Caixa>
  );
}

function Transferir({ vm, c, fechar }: { vm: VmDosClientes; c: Aberta; fechar: () => void }) {
  const atual = c.atendimento?.setor || 'contabil';
  // 23/12/2026, o Vitor: depois de aceito, só para outro setor; antes, também para o colega (ou todos) do mesmo
  const setores = robos.SETORES_DO_ATENDIMENTO.filter(s => s !== atual || !c.atendimento?.aceitoPor);
  const [setor, setSetor] = useState<robos.SetorQueResponde>(setores.includes(atual) ? atual : setores[0] || 'contabil');
  // '' = a fila do setor (21/12/2026: todos avisados; o primeiro que aceitar fica com ele)
  const [pessoa, setPessoa] = useState('');
  // a nota de passagem (21/12/2026): obrigatória, curta, só a equipe vê
  const [nota, setNota] = useState('');
  const doSetor = vm.equipe.filter(p => p.setor === setor && (setor !== atual || p.uid !== c.atendimento?.cuidaSozinho)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const escolhido = pessoa ? doSetor.find(p => p.uid === pessoa)?.nome || '' : '';
  return (
    <Caixa titulo="Transferir atendimento" fechar={fechar} botao={'Transferir para ' + (escolhido ? robos.nomeCurto(escolhido) : 'todos')} pronto={!!nota.trim()} enviar={() => { vm.transferirAtendimento(setor, pessoa, nota); fechar(); }}>
      <p className="zap-transferir-dica">Protocolo <b>{c.atendimento?.protocolo}</b> · {c.atendimento?.nome}. O número continua o mesmo, e a Sona avisa o cliente.{setores.length < robos.SETORES_DO_ATENDIMENTO.length && ' Já aceito, só passa para outro setor.'}</p>
      <div className={'zap-transferir-setores' + (setores.length === 2 ? ' dois' : '')} role="radiogroup" aria-label="Setor">
        {setores.map(s => (
          <button key={s} type="button" role="radio" aria-checked={setor === s} onClick={() => { setSetor(s); setPessoa(''); }}>
            {robos.NOME_DO_SETOR[s]}{s === atual && <small>atual</small>}
          </button>
        ))}
      </div>
      <div className="zap-transferir-pessoas" role="radiogroup" aria-label="Para quem">
        <button type="button" role="radio" className="zap-transferir-pessoa" aria-checked={!pessoa} onClick={() => setPessoa('')}>
          <span className="zap-transferir-avatar equipe" aria-hidden="true"><IconeDoZap nome="grupo" cheio /></span>
          <span className="zap-transferir-nome">Todos do {robos.NOME_DO_SETOR[setor]}<small>Todos do setor são avisados; o primeiro que aceitar fica com ele</small></span>
          <i className="zap-transferir-marca" aria-hidden="true" />
        </button>
        {doSetor.length > 0 && <p className="zap-transferir-titulo">Ou uma pessoa do {robos.NOME_DO_SETOR[setor]}{setor === atual ? ' (precisa aceitar)' : ' (já fica com ela)'}</p>}
        {doSetor.map(p => (
          <button key={p.uid} type="button" role="radio" className="zap-transferir-pessoa" aria-checked={pessoa === p.uid} onClick={() => setPessoa(p.uid)}>
            <span className="zap-transferir-avatar" aria-hidden="true">{iniciais(p.nome)}</span>
            <span className="zap-transferir-nome">{p.nome}</span>
            <i className="zap-transferir-marca" aria-hidden="true" />
          </button>
        ))}
        {!doSetor.length && <p className="zap-transferir-titulo">Ninguém do {robos.NOME_DO_SETOR[setor]} na equipe: vai para um Diretor.</p>}
      </div>
      <label htmlFor="zap-nota-passagem" className="zap-caixinha"><small>Nota de passagem (só a equipe vê)</small><textarea id="zap-nota-passagem" rows={3} maxLength={robos.MAX_NOTA_DE_PASSAGEM} placeholder="O que o cliente quer, o que já foi feito, o que foi prometido" value={nota} onChange={e => setNota(e.target.value)} /></label>
    </Caixa>
  );
}
