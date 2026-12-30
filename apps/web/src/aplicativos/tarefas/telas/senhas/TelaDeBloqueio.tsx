// A tela de bloqueio do Senhas (13/10/2026: "não era pra tela nem abrir… era pra aparecer uma tela de bloqueio"): sem
// acesso ao cofre, a página inteira é só isto — o cadeado, o que falta (esperar a liberação, que sai sozinha desde 19/11/2026, ou
// criar o cofre) e, embaixo, abrir com o código de recuperação.
import { BotaoAcao, Icone } from '@nads/ui';
import { useState } from 'react';
import { FotoDaPessoa } from '../cadastro/responsaveis/FotoDaPessoa';
import type { VmCofre } from './useCofre';

export function TelaDeBloqueio({ vm }: { vm: VmCofre }) {
  const [codigo, setCodigo] = useState('');
  if (vm.estado === 'carregando') return null;
  const titulo = vm.estado === 'erro' ? 'O cofre não abriu' : vm.estado === 'novo' ? 'O cofre ainda não existe'
    : vm.estado === 'tirado' ? 'O seu acesso foi tirado' : 'Liberando o seu acesso';
  const texto = vm.estado === 'erro' ? vm.erro : vm.estado === 'novo' ? 'Crie o cofre para guardar as senhas gov.br e os certificados.'
    // o acesso tirado não volta sozinho (o dono, 30/12/2026)
    : vm.estado === 'tirado' ? 'O cofre abre de novo quando alguém com acesso liberar em Senhas › Acesso.'
    // sem pedir permissão (Vitor, 19/11/2026: "Liberar sozinho"): o pedido sai sozinho e quem tem acesso libera sozinho
    : 'O cofre libera a equipe sozinho: abre assim que alguém com acesso estiver com o nads aberto.';
  return (
    <div className="cofre-bloqueio">
      <div className="cofre-bloqueio-cartao">
        <span className={'cofre-bloqueio-icone' + (vm.estado === 'aguardando' || vm.estado === 'sem-chave' ? ' esperando' : '')} aria-hidden="true">
          <Icone nome={vm.estado === 'erro' ? 'alert' : vm.estado === 'aguardando' || vm.estado === 'sem-chave' ? 'clock' : 'lock'} />
        </span>
        <h2>{titulo}</h2>
        <p className="cofre-bloqueio-texto">{texto}</p>
        {vm.dev && <p className="cofre-dev">{vm.avisoDev}</p>}
        {vm.estado === 'erro' && <button type="button" className="btn btn-outline" onClick={() => location.reload()}><Icone nome="repeat" />Tentar de novo</button>}
        {vm.estado === 'novo' && <BotaoAcao carregando={vm.ocupado} textoCarregando="Criando…" disabled={vm.dev} onClick={() => void vm.criar()}><Icone nome="lock" />Criar o cofre</BotaoAcao>}
        {(vm.estado === 'sem-chave' || vm.estado === 'aguardando' || vm.estado === 'tirado') && vm.comAcesso.length > 0 && (
          <div className="cofre-bloqueio-quem">
            <span className="hint">Quem pode liberar</span>
            <ul>
              {vm.comAcesso.filter((p, i, t) => t.findIndex(x => x.nome.trim().toLowerCase() === p.nome.trim().toLowerCase()) === i).map(p => { const f = vm.fotoDe(p.nome); return <li key={p.id}><FotoDaPessoa foto={f.foto} iniciais={f.iniciais} />{p.nome.split(' ')[0]}</li>; })}
            </ul>
          </div>
        )}
        {vm.estado !== 'novo' && vm.estado !== 'erro' && vm.podeUsarCodigo && (
          <form className="cofre-bloqueio-codigo" onSubmit={e => { e.preventDefault(); if (codigo.trim()) void vm.recuperar(codigo); }}>
            <span className="hint">ou abra com o código de recuperação</span>
            <span className="cofre-bloqueio-linha">
              <input type="text" className="field" placeholder="Código de recuperação" aria-label="Código de recuperação" value={codigo} onChange={e => setCodigo(e.target.value)} autoComplete="off" />
              <button type="submit" className="btn btn-outline" disabled={!codigo.trim() || vm.ocupado}>Abrir</button>
            </span>
          </form>
        )}
      </div>
    </div>
  );
}
