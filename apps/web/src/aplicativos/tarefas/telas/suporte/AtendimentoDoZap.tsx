// O atendimento com protocolo na conversa (10/12/2026, o dono: "vamos usar um numero so para o contabil e fiscal, entao
// precisamos montar um sistema de encaminhamento e protocolo"; "dp tambem"): a faixa com o número, o setor e quem cuida, e as
// janelas de transferir (para outro setor, ou para uma pessoa) e de encerrar. Quem faz é o robô (o pedido whatsapp-acao):
// ele avisa o cliente e, no encerramento, manda a pesquisa de satisfação.
import { robos } from '@nads/core';
import { useState } from 'react';
import { Caixa } from './AnexosDoZap';
import { BotaoDoZap, FotoDoCliente } from './BasicosDoZap';
import type { VmDosClientes } from './useClientesNoWhatsapp';

type Aberta = NonNullable<VmDosClientes['aberta']>;
export type JanelaDoAtendimento = '' | 'transferir' | 'encerrar';

/** A faixa embaixo do topo da conversa: "Protocolo 2026-000123 · Fiscal · com Ana", com os dois botões. */
export function FaixaDoProtocolo({ c, abrir }: { c: Aberta; abrir: (j: JanelaDoAtendimento) => void }) {
  const a = c.atendimento;
  if (!a) return null;
  return (
    <div className="zap-protocolo" role="status">
      <span className="zap-protocolo-selo">{a.nomeDoSetor}</span>
      <span className="zap-protocolo-texto"><b>Protocolo {a.protocolo}</b><small>{a.quem.length ? 'com ' + a.quem.join(', ') : 'com a equipe do setor'} · desde {a.desde}</small></span>
      <BotaoDoZap icone="encaminhar" rotulo="Transferir atendimento" onClick={() => abrir('transferir')} />
      <BotaoDoZap icone="tique" rotulo="Encerrar atendimento" onClick={() => abrir('encerrar')} />
    </div>
  );
}

export function JanelaDoAtendimento({ qual, vm, c, fechar }: { qual: JanelaDoAtendimento; vm: VmDosClientes; c: Aberta; fechar: () => void }) {
  if (!c.atendimento) return null;
  if (qual === 'encerrar') {
    return (
      <Caixa titulo="Encerrar atendimento" fechar={fechar} botao="Encerrar" pronto enviar={() => { vm.encerrarAtendimento(); fechar(); }}>
        <p className="zap-pix-dica">O atendimento <b>nº {c.atendimento.protocolo}</b> ({c.atendimento.nomeDoSetor}) será encerrado. O cliente recebe a mensagem de encerramento e, se a pesquisa estiver ligada, a pergunta da nota.</p>
      </Caixa>
    );
  }
  return qual === 'transferir' ? <Transferir vm={vm} c={c} fechar={fechar} /> : null;
}

function Transferir({ vm, c, fechar }: { vm: VmDosClientes; c: Aberta; fechar: () => void }) {
  const atual = c.atendimento?.setor || 'contabil';
  const [setor, setSetor] = useState<robos.SetorQueResponde>(robos.SETORES_DO_ATENDIMENTO.find(s => s !== atual) || 'contabil');
  // '' = quem cuida da empresa no setor (o responsável do cadastro; sem ele, o setor inteiro)
  const [pessoa, setPessoa] = useState('');
  const doSetor = vm.equipe.filter(p => p.setor === setor);
  return (
    <Caixa titulo="Transferir atendimento" fechar={fechar} botao="Transferir" pronto={setor !== atual || !!pessoa} enviar={() => { vm.transferirAtendimento(setor, pessoa); fechar(); }}>
      <p className="zap-pix-dica">O protocolo <b>nº {c.atendimento?.protocolo}</b> continua o mesmo. O cliente é avisado de que foi encaminhado.</p>
      <div className="zap-filtro zap-transferir-setores" role="radiogroup" aria-label="Setor">
        {robos.SETORES_DO_ATENDIMENTO.map(s => (
          <button key={s} type="button" role="radio" className="zap-chip" aria-checked={setor === s} aria-pressed={setor === s} onClick={() => { setSetor(s); setPessoa(''); }}>
            {robos.NOME_DO_SETOR[s]}{s === atual ? ' (atual)' : ''}
          </button>
        ))}
      </div>
      <div className="zap-transferir-pessoas" role="radiogroup" aria-label="Para quem">
        <button type="button" role="radio" className="zap-opcao" aria-checked={!pessoa} onClick={() => setPessoa('')}>
          <FotoDoCliente foto="" /><span>Quem cuida da empresa<small>O responsável do {robos.NOME_DO_SETOR[setor]} no cadastro; sem ele, o setor inteiro</small></span>
        </button>
        {doSetor.map(p => (
          <button key={p.uid} type="button" role="radio" className="zap-opcao" aria-checked={pessoa === p.uid} onClick={() => setPessoa(p.uid)}>
            <FotoDoCliente foto="" /><span>{p.nome}<small>{robos.NOME_DO_SETOR[setor]}</small></span>
          </button>
        ))}
      </div>
    </Caixa>
  );
}
