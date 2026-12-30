// Quem vai sair de férias, no computador (29/12/2026: "coloca um dropdown mais bonitinho, quem pode ou nao pode, seria melhor"): a lista que
// abre separa quem já pode tirar de quem ainda não completou o período, com o rosto, a data e o selo de cada um. No celular, os mesmos
// grupos na primeira etapa da janela.
import { Icone, MenuSuspenso } from '@nads/ui';
import { formatos } from '@nads/core';
import { useState } from 'react';
import { Avatar } from './Avatar';
import './janelaDeFerias.css';

/** limite e aPartirDe em 'aaaa-mm'; frase, a data em poucas palavras; texto, com os dias e o período */
export type PessoaDasFerias = { nome: string; rotulo: string; tom: string; texto: string; limite: string; aPartirDe: string; frase: string };

/** quem já pode (a que vence primeiro no alto), quem ainda vai completar o período e quem está sem a data */
export function gruposDasFerias(equipe: PessoaDasFerias[]): { titulo: string; pessoas: PessoaDasFerias[] }[] {
  const espera = (p: PessoaDasFerias) => p.tom === 'neutro' && !!p.aPartirDe;
  return [
    { titulo: 'Já pode tirar', pessoas: equipe.filter(p => p.tom !== 'neutro') },
    { titulo: 'Ainda não pode', pessoas: equipe.filter(espera).sort((a, b) => a.aPartirDe.localeCompare(b.aPartirDe) || a.nome.localeCompare(b.nome)) },
    { titulo: 'Sem data das férias', pessoas: equipe.filter(p => p.tom === 'neutro' && !p.aPartirDe) },
  ].filter(g => g.pessoas.length > 0);
}

export function SeloDasFerias({ pessoa: p }: { pessoa: PessoaDasFerias }) {
  if (p.tom === 'neutro') return p.aPartirDe ? <span className="cli-eq-ferias t-neutro">{'Só em ' + p.aPartirDe.slice(5, 7) + '/' + p.aPartirDe.slice(0, 4)}</span> : null;
  return <span className={'cli-eq-ferias t-' + p.tom}>{p.rotulo}</span>;
}

/** com mais gente que isto, a lista ganha a busca */
const CABEM = 8;

export function EscolhaDaPessoa({ equipe, nome, aoEscolher }: { equipe: PessoaDasFerias[]; nome: string; aoEscolher: (nome: string) => void }) {
  const p = equipe.find(x => x.nome === nome);
  return (
    <MenuSuspenso className={'campo-escolha cli-pf-escolha' + (p ? '' : ' vazio')} titulo="Quem vai sair de férias" flutuante larguraDoBotao
      rotulo={p ? <>
        <Avatar nome={p.nome} tamanho={36} />
        <span className="cli-pf-quem-txt"><b>{p.nome}</b>{p.texto && <small>{p.texto}</small>}</span>
        <SeloDasFerias pessoa={p} />
      </> : <>
        <span className="cli-pf-sem-rosto" aria-hidden="true"><Icone nome="usuario" width={18} height={18} /></span>
        <span className="campo-escolha-txt">Escolha quem vai sair de férias</span>
      </>}
      conteudo={fechar => <Lista equipe={equipe} nome={nome} aoEscolher={n => { fechar(); aoEscolher(n); }} />} />
  );
}

function Lista({ equipe, nome, aoEscolher }: { equipe: PessoaDasFerias[]; nome: string; aoEscolher: (nome: string) => void }) {
  const [busca, setBusca] = useState('');
  const q = formatos.nomeNorm(busca);
  const grupos = gruposDasFerias(q ? equipe.filter(p => formatos.nomeNorm(p.nome).includes(q)) : equipe);
  return (
    <div className="cli-app cli-janela cli-pf-lista">
      {equipe.length > CABEM && (
        <label className="cli-pf-busca"><Icone nome="search" width={16} height={16} />
          <input type="text" autoFocus value={busca} placeholder="Buscar pelo nome" aria-label="Buscar pelo nome" onChange={e => setBusca(e.target.value)} />
        </label>
      )}
      {grupos.map(g => (
        <div key={g.titulo} role="group" aria-label={g.titulo}>
          <p className="cli-pf-grupo">{g.titulo}</p>
          {g.pessoas.map(p => (
            <button key={p.nome} type="button" role="menuitemradio" aria-checked={p.nome === nome} data-foco-inicial={p.nome === nome || undefined} className="cli-pf-opcao" onClick={() => aoEscolher(p.nome)}>
              <Avatar nome={p.nome} tamanho={36} />
              <span className="cli-pf-quem-txt"><b>{p.nome}</b>{p.frase && <small>{p.frase}</small>}</span>
              <SeloDasFerias pessoa={p} />
            </button>
          ))}
        </div>
      ))}
      {!grupos.length && <p className="cli-pf-grupo">Ninguém com esse nome</p>}
    </div>
  );
}
