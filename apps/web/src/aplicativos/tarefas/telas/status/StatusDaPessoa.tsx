// O status da equipe (23/12/2026). BolinhaDoStatus: a cor na foto. MeuStatus: no popup da foto, logo abaixo do nome, a pessoa
// troca o dela. FormDoStatus: férias, folga ou afastado (de quando até quando e quem cobre), no popup e na janela de Usuários.
import { usuarios } from '@nads/core';
import { BotaoAcao, Icone } from '@nads/ui';
import { useState } from 'react';
import { useStatus, type VmStatus } from './useStatus';

export function BolinhaDoStatus({ status }: { status: usuarios.StatusDaPessoa }) {
  return <span className={'status-bolinha st-' + status.tipo} aria-hidden="true" />;
}

const resumo = (a: usuarios.Ausencia, nomeDe: (u: string) => string) => usuarios.ROTULO_DO_STATUS[a.tipo] + ' de ' + usuarios.diaCurto(a.de)
  + (a.volta ? ', volta ' + usuarios.diaCurto(a.volta) : ', sem data de volta') + (a.cobre && nomeDe(a.cobre) ? ' · ' + nomeDe(a.cobre) + ' cobre' : '');

function CamposDaAusencia({ vm, fechar, travado }: { vm: VmStatus; fechar?: () => void; travado?: boolean }) {
  const antes = vm.emVigor || vm.marcada;
  const [a, setA] = useState<usuarios.Ausencia>(() => antes || { tipo: 'ferias', de: usuarios.diaDe(Date.now()), volta: '', cobre: '' });
  const [erro, setErro] = useState('');
  const mudar = (m: Partial<usuarios.Ausencia>) => { setErro(''); setA({ ...a, ...m }); };
  const salvar = async () => {
    const e = usuarios.erroDaAusencia(a, vm.uid, Date.now());
    if (e) { setErro(e); return; }
    if (await vm.marcarAusencia(a)) fechar?.();
  };
  const tirar = async () => { if (await vm.tirarAusencia()) { setA({ tipo: 'ferias', de: usuarios.diaDe(Date.now()), volta: '', cobre: '' }); fechar?.(); } };
  return (
    <fieldset className="status-form" disabled={travado}>
      <label>Motivo
        <select className="pessoal-select" value={a.tipo} onChange={e => mudar({ tipo: e.target.value as usuarios.TipoDeAusencia })}>
          {usuarios.TIPOS_DE_AUSENCIA.map(t => <option key={t} value={t}>{usuarios.ROTULO_DO_STATUS[t]}</option>)}
        </select>
      </label>
      <label>Quem cobre
        <select className="pessoal-select" value={a.cobre} onChange={e => mudar({ cobre: e.target.value })}>
          <option value="">O setor inteiro</option>
          {vm.colegas.length > 0 && <optgroup label="Do mesmo setor">{vm.colegas.map(p => <option key={p.uid} value={p.uid}>{p.nome}</option>)}</optgroup>}
          {vm.demais.length > 0 && <optgroup label="Outros">{vm.demais.map(p => <option key={p.uid} value={p.uid}>{p.nome}</option>)}</optgroup>}
        </select>
      </label>
      <label>Primeiro dia fora
        <input className="pessoal-select" type="date" value={a.de} onChange={e => mudar({ de: e.target.value })} />
      </label>
      <label>Volta ao trabalho em
        <input className="pessoal-select" type="date" min={a.de} value={a.volta} onChange={e => mudar({ volta: e.target.value })} />
      </label>
      <p className="status-dica">A Sona avisa o cliente e passa a conversa para quem cobre.{a.tipo === 'afastado' && ' O motivo do afastamento não é dito a ele.'}</p>
      {erro && <p className="status-erro" role="alert">{erro}</p>}
      {!travado && (
        <div className="status-botoes">
          {antes && <button type="button" className="btn btn-outline" disabled={vm.salvando} onClick={() => void tirar()}>Tirar</button>}
          <span className="tarefas-barra-espaco" />
          {fechar && <button type="button" className="btn btn-outline" onClick={fechar}>Cancelar</button>}
          <BotaoAcao className="btn btn-primary" carregando={vm.salvando} textoCarregando="Salvando…" onClick={() => void salvar()}>Salvar</BotaoAcao>
        </div>
      )}
    </fieldset>
  );
}

/** Em Usuários: as férias dos outros. */
export function FormDoStatus({ uid, travado }: { uid: string; travado?: boolean }) {
  const vm = useStatus(uid);
  return (
    <div className="status-usuario">
      <p className="status-linha"><BolinhaDoStatus status={vm.status} /><b>{vm.status.rotulo}</b>{vm.status.quando && <span className="fraco">{vm.status.quando}</span>}</p>
      {vm.marcada && <p className="status-dica">Marcado: {resumo(vm.marcada, vm.nomeDe)}</p>}
      <CamposDaAusencia vm={vm} travado={travado} />
    </div>
  );
}

/** o que cada um faz, embaixo do nome na lista */
const EXPLICA: Partial<Record<usuarios.TipoDeStatus, string>> = {
  reuniao: 'A Sona avisa que a resposta demora um pouco.',
  almoco: 'Volta a Disponível sozinho em 1 hora.',
};

/** No popup da foto. */
export function MeuStatus({ vm }: { vm: VmStatus }) {
  const [aberto, setAberto] = useState(false);
  const [ausencia, setAusencia] = useState(false);
  const escolher = async (f: () => Promise<boolean>) => { if (await f()) setAberto(false); };
  const opcao = (tipo: usuarios.TipoDeStatus, f: () => Promise<boolean>) => (
    <button key={tipo} type="button" className="status-item" aria-pressed={vm.status.tipo === tipo} disabled={vm.salvando} onClick={() => void escolher(f)}>
      <span className={'status-bolinha st-' + tipo} aria-hidden="true" />
      <span className="status-item-texto"><b>{usuarios.ROTULO_DO_STATUS[tipo]}</b>{EXPLICA[tipo] && <small>{EXPLICA[tipo]}</small>}</span>
      {vm.status.tipo === tipo && <Icone nome="check" />}
    </button>
  );
  const comHora = !!vm.ate && !vm.status.fora;
  return (
    <section className="status-meu" aria-label="Meu status">
      <div className="status-meu-topo">
        <button type="button" className="status-item" aria-expanded={aberto} onClick={() => { setAberto(!aberto); setAusencia(false); }}>
          {aberto ? <span className="status-item-texto"><b>Meu status</b></span> : <>
            <BolinhaDoStatus status={vm.status} />
            <span className="status-item-texto"><b>{vm.status.rotulo}</b>{vm.status.quando && !comHora && <small>{vm.status.quando}</small>}</span>
          </>}
          <Icone nome="chevronRight" className="status-seta" />
        </button>
        {comHora && !aberto && <label className="status-ate">até<input type="time" className="pessoal-select" defaultValue={vm.ate} key={vm.ate} aria-label="Volta às" onBlur={e => { if (e.target.value !== vm.ate) vm.mudarHora(e.target.value); }} /></label>}
      </div>
      {aberto && !ausencia && (
        <div className="status-opcoes">
          {opcao('disponivel', vm.disponivel)}
          {usuarios.STATUS_DE_AGORA.map(t => opcao(t, () => vm.comecar(t)))}
          <button type="button" className="status-item" onClick={() => setAusencia(true)}>
            <span className="status-bolinha st-ferias" aria-hidden="true" />
            <span className="status-item-texto"><b>Férias, folga ou afastado</b><small>Outra pessoa atende os seus clientes.</small></span>
            <Icone nome="chevronRight" />
          </button>
        </div>
      )}
      {aberto && ausencia && <div className="status-opcoes"><CamposDaAusencia vm={vm} fechar={() => { setAusencia(false); setAberto(false); }} /></div>}
      {!aberto && vm.marcada && <p className="status-dica status-marcado">{resumo(vm.marcada, vm.nomeDe)}</p>}
    </section>
  );
}
