// Configurações › Desenvolvedor › Sona (29/12/2026, sobre a árvore "Todos os caminhos" do simulador: "gostei muito disso aqui, faz uma
// interface para que eu possa configurar e mudar os usuarios"): cada caminho com quem ela chama à direita; o toque abre os nomes, e
// marcar salva na hora.
import { Icone } from '@nads/ui';
import { Coruja } from '../../inicio/partes/CorujaDoAviso';
import { useAjustesDaSona } from './useAjustesDaSona';
import './ajustesDaSona.css';

export function AjustesDaSona() {
  const vm = useAjustesDaSona();
  return (
    <section className="as">
      <header className="as-topo">
        <svg className="as-coruja" viewBox="44 16 112 150" aria-hidden="true"><Coruja olhar="feliz" /></svg>
        <div>
          <p>Quem ela chama quando o número não tem empresa no cadastro. Cada toque já salva.</p>
          {vm.gravadoPor && <p className="as-fraco">{vm.gravadoPor}</p>}
        </div>
      </header>
      {vm.erro && <p className="as-erro" role="alert">{vm.erro}</p>}
      {!vm.carregado && !vm.erro && <p className="as-fraco" role="status">Lendo…</p>}
      {vm.carregado && <>
        {vm.grupos.map(g => (
          <div key={g} className="as-grupo">
            <h3>{g}</h3>
            <ul>
              {vm.linhas.filter(l => l.grupo === g).map(l => (
                <li key={l.id}>
                  <button type="button" className="as-linha" aria-expanded={vm.aberto === l.id} onClick={() => vm.abrir(l.id)}>
                    <span>{l.rotulo}</span>
                    <span className={'as-quem' + (l.mudou ? ' mudou' : '')}>{l.quem}<Icone nome="chevronDown" /></span>
                  </button>
                  {vm.aberto === l.id && (
                    <div className="as-escolha">
                      <span className="as-fraco">{l.como}</span>
                      <div className="chip-row">
                        {l.pessoas.map(p => (
                          <button key={p.uid} type="button" className={'chip-f' + (p.marcada ? ' on' : '')} aria-pressed={p.marcada} disabled={!vm.admin} onClick={() => vm.marcar(l.id, p.uid)}>{p.nome}</button>
                        ))}
                      </div>
                      {l.mudou && <button type="button" className="as-voltar" disabled={!vm.admin} onClick={() => vm.voltar(l.id)}>Voltar ao de sempre</button>}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div className="as-grupo">
          <h3>Quem está esperando</h3>
          <ul>
            {vm.tempos.map(t => (
              <li key={t.id} className="as-linha">
                <span>{t.rotulo}</span>
                <span className="as-passos">
                  <button type="button" className="chip-f" aria-label={'Menos um minuto: ' + t.rotulo} disabled={!vm.admin || !t.menos} onClick={() => vm.ajustarTempo(t.id, -1)}>−</button>
                  <b>{t.valor} min</b>
                  <button type="button" className="chip-f" aria-label={'Mais um minuto: ' + t.rotulo} disabled={!vm.admin || !t.mais} onClick={() => vm.ajustarTempo(t.id, 1)}>+</button>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="as-fraco">Só aparece aqui quem abre a Sona: Diretores, Dono e Fiscal.</p>
      </>}
    </section>
  );
}
