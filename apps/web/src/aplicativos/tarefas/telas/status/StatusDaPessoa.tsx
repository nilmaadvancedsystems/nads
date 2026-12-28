// O status da equipe (23/12/2026). BolinhaDoStatus: a cor na foto. MeuStatus: no popup da foto, logo abaixo do nome, a pessoa
// troca o dela. FormDoStatus: férias ou folga (de quando até quando e quem cobre), no popup e na janela de Usuários.
import { usuarios } from '@nads/core';
import { BotaoAcao, Icone } from '@nads/ui';
import { useState, type ReactNode } from 'react';
import { useStatus, type VmStatus } from './useStatus';

export function BolinhaDoStatus({ status }: { status: usuarios.StatusDaPessoa }) {
  return <span className={'status-bolinha st-' + status.tipo} aria-hidden="true" />;
}

const DICA = (s: usuarios.StatusDaPessoa) => (s.fora ? 'Mudar ou tirar' : 'Clique para ficar ' + (s.tipo === 'disponivel' ? 'Ausente' : 'Disponível'));

/** A bolinha no canto da foto, no topo do nads: um clique troca sem abrir o popup (23/12/2026, o dono). De férias, abre. */
export function AtalhoDoStatus({ vm, abrir }: { vm: VmStatus; abrir: () => void }) {
  const { status } = vm;
  return (
    <button type="button" className="status-atalho" disabled={vm.salvando} title={status.rotulo + ' · ' + DICA(status)} aria-label={status.rotulo + '. ' + DICA(status)}
      onClick={() => (status.fora ? abrir() : void vm.alternar())}><BolinhaDoStatus status={status} /></button>
  );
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
      <p className="status-dica">A Sona avisa o cliente e passa a conversa para quem cobre.</p>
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

/** No popup da foto: o status embaixo do nome (um clique no Disponível deixa Ausente, e outro volta), e depois as férias e a
 *  folga (23/12/2026). `foto`: a foto com o selo, que é do popup. */
export function MeuStatus({ vm, nome, foto }: { vm: VmStatus; nome: string; foto: ReactNode }) {
  const [marcando, setMarcando] = useState(false);
  const { status } = vm;
  return (
    <>
      <header className="perfil-popup-topo">
        {foto}
        <div>
          <b>{nome}</b>
          {/* de férias, o clique não volta sozinho: abre a ausência, para tirar ou mudar */}
          <button type="button" className="status-no-nome" disabled={vm.salvando} title={DICA(status)}
            onClick={() => (status.fora ? setMarcando(true) : void vm.alternar())}>
            <BolinhaDoStatus status={status} />{status.rotulo}{status.quando && <span className="status-quando">{status.quando}</span>}
          </button>
        </div>
      </header>
      <section className="status-meu" aria-label="Férias ou folga">
        <button type="button" className="status-item" aria-expanded={marcando} onClick={() => setMarcando(!marcando)}>
          <Icone nome="calendar" />
          <span className="status-item-texto"><b>Férias ou folga</b>{!marcando && vm.marcada && <small>{resumo(vm.marcada, vm.nomeDe)}</small>}</span>
          <Icone nome="chevronRight" className="status-seta" />
        </button>
        {marcando && <div className="status-opcoes"><CamposDaAusencia vm={vm} fechar={() => setMarcando(false)} /></div>}
      </section>
    </>
  );
}
