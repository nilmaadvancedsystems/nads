// A janela do Lembrar REINF (Vitor, 14/12/2026: "o lembrente ao inves de ser por linha, deixa um botao: LEMBRAR REINF: Ele clica
// acima, aparece uma popup com todas as linhas selecionadas de empresas que nao foram transmitidas e seus respectivos responsaveis.
// Vai vim tudo marcado e ele pode clicar em cobrar atualizacao"): a lista das empresas com a REINF não transmitida, cada uma com o
// responsável fiscal (a foto e o nome), todas marcadas menos as que não dá para cobrar (cobrada hoje, sem responsável com login).
import { Icone, useJanela } from '@nads/ui';
import { useRef, useState } from 'react';
import { FotoDaPessoa } from '../cadastro/responsaveis/FotoDaPessoa';
import { MenuDeFiltroVarios } from './MenuDeFiltro';
import { opcoesDoFiscal, type FiscalDaEmpresa } from './useCobrancaDaReinf';

const sem = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export interface LinhaDoLembrete {
  codigo: number; nome: string; pode: boolean; hoje: string; porque: string; nomeNoCadastro: string; fiscal: FiscalDaEmpresa;
  para: { uid: string; nome: string; foto: string | null; iniciais: string } | null;
}

export function JanelaLembrarReinf({ linhas, busca: buscaDaTabela, fiscais: fiscaisDaTabela, competencia, prazo, cobrar, fechar }: {
  linhas: readonly LinhaDoLembrete[];
  /** a busca e o Resp. fiscal da tabela: a janela abre com eles e dá para mudar aqui */
  busca: string; fiscais: readonly string[];
  competencia: string; prazo: string;
  /** devolve quantas foram cobradas */ cobrar: (codigos: number[]) => number; fechar: () => void;
}) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar);
  // os filtros da janela (Vitor, 14/12/2026: "deixa ele filtrar por responsavel e nao transmitidas, alem da funcao de pesquisa"):
  // a lista já é só das não transmitidas; a busca (código ou nome) e o responsável fiscal escolhem quais aparecem
  const [busca, setBusca] = useState(buscaDaTabela);
  const [fiscais, setFiscais] = useState<string[]>(() => fiscaisDaTabela.filter(f => linhas.some(l => l.fiscal.chave === f)));
  const termo = sem(busca.trim());
  const visiveis = linhas.filter(l => (!fiscais.length || fiscais.includes(l.fiscal.chave))
    && (!termo || String(l.codigo).startsWith(termo) || sem(l.nome).includes(termo)));
  // todas vêm marcadas (as que dá para cobrar); o que se desmarca fica guardado, e o Cobrar vale só para as que aparecem
  const [desmarcadas, setDesmarcadas] = useState<readonly number[]>([]);
  const podem = visiveis.filter(l => l.pode).map(l => l.codigo);
  const marcadas = podem.filter(c => !desmarcadas.includes(c));
  const todas = podem.length > 0 && marcadas.length === podem.length;
  const alternar = (c: number) => setDesmarcadas(m => (m.includes(c) ? m.filter(x => x !== c) : [...m, c]));
  const opcoes = opcoesDoFiscal(linhas.map(l => ({ fiscal: l.fiscal, pendente: true })));
  const pessoas = new Set(visiveis.filter(l => marcadas.includes(l.codigo)).map(l => l.para?.uid)).size;
  return (
    <div className="modal-overlay" onMouseDown={ev => { if (ev.target === ev.currentTarget) fechar(); }}>
      <div ref={janela} className="modal lembrar-reinf" role="dialog" aria-modal="true" aria-labelledby="lembrarReinfTitulo">
        <h3 id="lembrarReinfTitulo"><Icone nome="sino" />Lembrar REINF</h3>
        <p className="hint">REINF de {competencia} não transmitida · prazo {prazo}. Cada responsável fiscal recebe nas Notificações as empresas dele.</p>
        {!linhas.length ? <p className="hint dp-vazio">Todas as REINF da competência foram transmitidas.</p> : (
          <>
            <div className="lembrar-reinf-filtros">
              <label className="busca-curta">
                <Icone nome="search" />
                <input type="text" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar empresa" aria-label="Buscar empresa (código ou nome)"
                  onKeyDown={e => { if (e.key === 'Escape' && busca) { e.stopPropagation(); setBusca(''); } }} />
              </label>
              <MenuDeFiltroVarios rotulo="Resp. fiscal" valores={fiscais} mudar={setFiscais} opcoes={opcoes} />
              <span className="badge badge-suave">Não transmitidas · {linhas.length}</span>
              {(busca || fiscais.length > 0) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setBusca(''); setFiscais([]); }}><Icone nome="x" />Limpar</button>}
            </div>
            <label className="lembrar-reinf-todas">
              <input type="checkbox" checked={todas} disabled={!podem.length}
                onChange={() => setDesmarcadas(d => (todas ? [...new Set([...d, ...podem])] : d.filter(c => !podem.includes(c))))} />
              <span>{todas ? 'Desmarcar todas' : 'Marcar todas'}</span>
              <span className="hint">{marcadas.length} de {visiveis.length} marcadas{visiveis.length < linhas.length ? ' · ' + visiveis.length + ' de ' + linhas.length + ' aparecendo' : ''}</span>
            </label>
            <ul className="lembrar-reinf-lista">
              {!visiveis.length && <li className="hint dp-vazio">Nenhuma empresa com esses filtros.</li>}
              {visiveis.map(l => (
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
