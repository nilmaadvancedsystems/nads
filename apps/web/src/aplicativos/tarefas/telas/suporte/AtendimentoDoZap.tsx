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
import { useEffect, useState } from 'react';
import { Caixa } from './AnexosDoZap';
import { BotaoDoZap } from './BasicosDoZap';
import { tocarAviso } from './gravador';
import { IconeDoZap } from './IconeDoZap';
import type { VmDosClientes } from './useClientesNoWhatsapp';

type Aberta = NonNullable<VmDosClientes['aberta']>;
export type JanelaDoAtendimento = '' | 'transferir' | 'encerrar';

/** A faixa embaixo do topo da conversa: "Contábil · Felipe", o protocolo e, se o pedido é desta pessoa, o Aceitar. */
export function FaixaDoProtocolo({ c, vm, abrir }: { c: Aberta; vm: VmDosClientes; abrir: (j: JanelaDoAtendimento) => void }) {
  const a = c.atendimento;
  if (!a) return null;
  const situacao = a.paraMim ? 'esperando você aceitar' : a.aceitoPor ? 'aceito por ' + robos.nomeCurto(a.aceitoPor) : a.quem.length === 1 ? 'esperando ' + robos.nomeCurto(a.quem[0]) + ' aceitar' : 'esperando alguém do ' + a.nomeDoSetor + ' aceitar';
  return (
    <div className={'zap-protocolo' + (a.paraMim ? ' pedindo' : '')} role="status">
      <span className="zap-protocolo-selo">{a.nome}</span>
      <span className="zap-protocolo-texto"><b>Protocolo {a.protocolo}</b><small>{situacao} · desde {a.desde}</small></span>
      {a.paraMim && <button type="button" className="zap-protocolo-aceitar" onClick={() => vm.aceitarAtendimento(c.id)}><IconeDoZap nome="tique" />Aceitar</button>}
      <BotaoDoZap icone="encaminhar" rotulo="Transferir atendimento" onClick={() => abrir('transferir')} />
      <BotaoDoZap icone="tique" rotulo="Encerrar atendimento" onClick={() => abrir('encerrar')} />
    </div>
  );
}

/**
 * Os pedidos de atendimento desta pessoa, em qualquer tela: o cliente, o setor, o protocolo e a última mensagem, com Aceitar
 * (a pessoa assume, o cliente é avisado e a conversa abre) e Agora não (volta em 15 min, até alguém aceitar).
 */
export function PedidosDeAtendimento({ vm, aceitar }: { vm: VmDosClientes; aceitar: (id: string) => void }) {
  const sozinho = usePopupSozinho();
  const ligado = useNovidade('atendimento-do-whatsapp');
  const primeiro = sozinho && ligado ? vm.pedidos[0]?.chave || '' : '';
  const toque = vm.prefs.som ? primeiro : '';
  useEffect(() => { if (toque) tocarAviso(); }, [toque]);
  if (!ligado || !sozinho || !vm.disponivel || !vm.pedidos.length) return null;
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
      {p.texto && <p className="pedido-atendimento-texto">{p.texto}</p>}
      <div className="pedido-atendimento-acoes">
        <button type="button" className="btn btn-outline" onClick={() => vm.adiarAtendimento(p.id)}>Agora não</button>
        <button type="button" className="btn btn-primary" onClick={() => aceitar(p.id)}><Icone nome="check" />Aceitar</button>
      </div>
      {mais > 0 && <p className="pedido-atendimento-mais">e mais {mais} {mais > 1 ? 'pedidos' : 'pedido'} esperando</p>}
    </section>
  );
}

export function JanelaDoAtendimento({ qual, vm, c, fechar }: { qual: JanelaDoAtendimento; vm: VmDosClientes; c: Aberta; fechar: () => void }) {
  if (!c.atendimento) return null;
  if (qual === 'encerrar') {
    return (
      <Caixa titulo="Encerrar atendimento" fechar={fechar} botao="Encerrar" pronto enviar={() => { vm.encerrarAtendimento(); fechar(); }}>
        <p className="zap-pix-dica">O atendimento <b>nº {c.atendimento.protocolo}</b> ({c.atendimento.nome}) será encerrado. O cliente recebe a mensagem de encerramento e, se a pesquisa estiver ligada, a pergunta da nota.</p>
      </Caixa>
    );
  }
  return qual === 'transferir' ? <Transferir vm={vm} c={c} fechar={fechar} /> : null;
}

const iniciais = (nome: string) => nome.trim().split(/\s+/).slice(0, 2).map(p => p[0] || '').join('').toUpperCase() || '?';

function Transferir({ vm, c, fechar }: { vm: VmDosClientes; c: Aberta; fechar: () => void }) {
  const atual = c.atendimento?.setor || 'contabil';
  const [setor, setSetor] = useState<robos.SetorQueResponde>(robos.SETORES_DO_ATENDIMENTO.find(s => s !== atual) || 'contabil');
  // '' = quem cuida da empresa no setor (o responsável do cadastro; sem ele, o setor inteiro)
  const [pessoa, setPessoa] = useState('');
  const doSetor = vm.equipe.filter(p => p.setor === setor).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const escolhido = pessoa ? doSetor.find(p => p.uid === pessoa)?.nome || '' : '';
  return (
    <Caixa titulo="Transferir atendimento" fechar={fechar} botao={escolhido ? 'Transferir para ' + robos.nomeCurto(escolhido) : 'Transferir'} pronto={setor !== atual || !!pessoa} enviar={() => { vm.transferirAtendimento(setor, pessoa); fechar(); }}>
      <p className="zap-transferir-dica">Protocolo <b>{c.atendimento?.protocolo}</b> · {c.atendimento?.nome}. O número continua o mesmo, o cliente é avisado e quem recebe precisa aceitar.</p>
      <div className="zap-transferir-setores" role="radiogroup" aria-label="Setor">
        {robos.SETORES_DO_ATENDIMENTO.map(s => (
          <button key={s} type="button" role="radio" aria-checked={setor === s} onClick={() => { setSetor(s); setPessoa(''); }}>
            {robos.NOME_DO_SETOR[s]}{s === atual && <small>atual</small>}
          </button>
        ))}
      </div>
      <div className="zap-transferir-pessoas" role="radiogroup" aria-label="Para quem">
        <button type="button" role="radio" className="zap-transferir-pessoa" aria-checked={!pessoa} onClick={() => setPessoa('')}>
          <span className="zap-transferir-avatar equipe" aria-hidden="true"><IconeDoZap nome="grupo" cheio /></span>
          <span className="zap-transferir-nome">Quem cuida da empresa<small>O responsável do {robos.NOME_DO_SETOR[setor]} no cadastro, ou o setor todo</small></span>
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
    </Caixa>
  );
}
