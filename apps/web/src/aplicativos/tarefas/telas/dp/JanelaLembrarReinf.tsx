// A janela do Lembrar REINF (Vitor, 14/12/2026: "o lembrente ao inves de ser por linha, deixa um botao: LEMBRAR REINF: Ele clica
// acima, aparece uma popup com todas as linhas selecionadas de empresas que nao foram transmitidas e seus respectivos responsaveis.
// Vai vim tudo marcado e ele pode clicar em cobrar atualizacao"): a lista das empresas com a REINF não transmitida, cada uma com o
// responsável fiscal (a foto e o nome), todas marcadas menos as que não dá para cobrar (cobrada hoje, sem responsável com login).
import { Icone, useJanela } from '@nads/ui';
import { useRef, useState } from 'react';
import { FotoDaPessoa } from '../cadastro/responsaveis/FotoDaPessoa';

export interface LinhaDoLembrete {
  codigo: number; nome: string; pode: boolean; hoje: string; porque: string; nomeNoCadastro: string;
  para: { uid: string; nome: string; foto: string | null; iniciais: string } | null;
}

export function JanelaLembrarReinf({ linhas, competencia, prazo, cobrar, fechar }: {
  linhas: readonly LinhaDoLembrete[]; competencia: string; prazo: string;
  /** devolve quantas foram cobradas */ cobrar: (codigos: number[]) => number; fechar: () => void;
}) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar);
  const podem = linhas.filter(l => l.pode).map(l => l.codigo);
  // todas vêm marcadas (as que dá para cobrar)
  const [marcadas, setMarcadas] = useState<readonly number[]>(podem);
  const todas = podem.length > 0 && podem.every(c => marcadas.includes(c));
  const alternar = (c: number) => setMarcadas(m => (m.includes(c) ? m.filter(x => x !== c) : [...m, c]));
  const pessoas = new Set(linhas.filter(l => marcadas.includes(l.codigo)).map(l => l.para?.uid)).size;
  return (
    <div className="modal-overlay" onMouseDown={ev => { if (ev.target === ev.currentTarget) fechar(); }}>
      <div ref={janela} className="modal lembrar-reinf" role="dialog" aria-modal="true" aria-labelledby="lembrarReinfTitulo">
        <h3 id="lembrarReinfTitulo"><Icone nome="sino" />Lembrar REINF</h3>
        <p className="hint">REINF de {competencia} não transmitida · prazo {prazo}. Cada responsável fiscal recebe nas Notificações as empresas dele.</p>
        {!linhas.length ? <p className="hint dp-vazio">Todas as REINF da competência foram transmitidas.</p> : (
          <>
            <label className="lembrar-reinf-todas">
              <input type="checkbox" checked={todas} disabled={!podem.length} onChange={() => setMarcadas(todas ? [] : podem)} />
              <span>{todas ? 'Desmarcar todas' : 'Marcar todas'}</span>
              <span className="hint">{marcadas.length} de {linhas.length} marcadas</span>
            </label>
            <ul className="lembrar-reinf-lista">
              {linhas.map(l => (
                <li key={l.codigo} className={l.pode ? undefined : 'fora'} title={l.porque || undefined}>
                  <label>
                    <input type="checkbox" checked={marcadas.includes(l.codigo)} disabled={!l.pode} onChange={() => alternar(l.codigo)}
                      aria-label={'Cobrar a REINF de ' + l.codigo + ' ' + l.nome} />
                    <span className="num fraco lembrar-reinf-cod">{l.codigo}</span>
                    <span className="lembrar-reinf-nome">{l.nome}</span>
                    <span className="lembrar-reinf-quem">
                      {l.para ? <><FotoDaPessoa foto={l.para.foto} iniciais={l.para.iniciais} />{l.para.nome}</>
                        : <span className="fraco">{l.nomeNoCadastro ? l.nomeNoCadastro + ' (sem login no Fiscal)' : 'Sem responsável fiscal'}</span>}
                    </span>
                    {l.hoje && <span className="badge badge-suave badge-warn lembrar-reinf-hoje">{l.hoje}</span>}
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={fechar}>Cancelar</button>
          <button type="button" className="btn btn-primary" disabled={!marcadas.length}
            onClick={() => { if (cobrar([...marcadas]) > 0) fechar(); }}
            title={marcadas.length ? 'Cobrar ' + marcadas.length + (marcadas.length === 1 ? ' empresa' : ' empresas') + ' de ' + pessoas + (pessoas === 1 ? ' responsável' : ' responsáveis') : 'Marque ao menos uma empresa'}>
            <Icone nome="sino" />Cobrar atualização{marcadas.length ? ' (' + marcadas.length + ')' : ''}
          </button>
        </div>
      </div>
    </div>
  );
}
