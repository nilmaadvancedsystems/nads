// Enviar vários holerites (Vitor, 04/12/2026: "coloca algo automático, onde eu só upo um tanto de arquivo e ele já cai pra
// pessoa"): escolhe os PDFs do DP de uma vez; cada um aparece com a pessoa sugerida (pelo CPF que já recebeu antes ou pelo
// nome), o mês e o líquido lidos do holerite; quem envia confere, troca a pessoa se precisar e manda todos.
import { carteira, formatos } from '@nads/core';
import { BotaoFechar, BotaoIcone, CampoArquivos, Icone, useJanela } from '@nads/ui';
import { useRef } from 'react';
import { useEnviarVariosHolerites } from './useCarteiraDaPessoa';

export function JanelaDosHolerites({ competencia, fechar }: { competencia: string; fechar: () => void }) {
  const vm = useEnviarVariosHolerites(competencia, fechar);
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, () => { if (!vm.enviando) fechar(); });
  const pendentes = vm.itens.filter(x => x.situacao !== 'enviado');
  return (
    <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget && !vm.enviando) fechar(); }}>
      <div ref={janela} className="modal registro-novo cart-holerites-lote" role="dialog" aria-modal="true" aria-label="Enviar vários holerites">
        <header className="registro-topo">
          <span className="registro-caminho"><Icone nome="upload" /><b>Enviar vários holerites</b></span>
          <BotaoFechar onClick={fechar} disabled={vm.enviando} />
        </header>
        <div className="registro-corpo">
          <CampoArquivos id="cart-holerites-lote" aceitar=".pdf" rotulo={vm.lendo ? 'Lendo os holerites…' : 'Escolher os holerites (PDF)'} desabilitado={vm.lendo || vm.enviando}
            onEscolher={fs => void vm.escolher(fs)} />
          {vm.itens.length > 0 && (
            <div className="table-wrap">
              <table className="dp-tabela cart-holerites-tabela">
                <thead><tr><th>Holerite</th><th>Pessoa</th><th>Mês</th><th className="num">Líquido</th><th aria-label="Situação" /></tr></thead>
                <tbody>
                  {vm.itens.map(x => (
                    <tr key={x.id} className={x.situacao === 'enviado' ? 'cart-lote-enviado' : !x.uid ? 'cart-lote-sem-pessoa' : ''}>
                      <td><b>{x.lido.nome || x.arquivo.nome}</b><div className="fraco">{x.arquivo.nome}</div></td>
                      <td>
                        <select value={x.uid} disabled={vm.enviando || x.situacao === 'enviado'} aria-label={'Pessoa do holerite ' + x.arquivo.nome}
                          onChange={e => vm.escolherPessoa(x.id, e.target.value)}>
                          <option value="">Escolha a pessoa</option>
                          {vm.equipe.map(u => <option key={u.uid} value={u.uid}>{u.nome}{u.sobrenome ? ' ' + u.sobrenome : ''}</option>)}
                        </select>
                      </td>
                      <td className="vc-nw">{carteira.mesPorExtenso(x.competencia)}</td>
                      <td className="num">{x.lido.liquido != null ? formatos.reais(x.lido.liquido) : '—'}</td>
                      <td>
                        {x.situacao === 'enviado' ? <span className="cart-lote-ok"><Icone nome="checkCircle" />Enviado</span>
                          : x.situacao ? <span className="cart-lote-erro" title={x.situacao}><Icone nome="alert" />Erro</span>
                            : <BotaoIcone icone="x" titulo="Tirar da lista" pequeno disabled={vm.enviando} onClick={() => vm.tirar(x.id)} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {vm.semPessoa > 0 && <p className="registro-dica"><Icone nome="alert" />{vm.semPessoa === 1 ? '1 holerite sem a pessoa: escolha quem recebe.' : vm.semPessoa + ' holerites sem a pessoa: escolha quem recebe.'}</p>}
        </div>
        <footer className="registro-pe">
          <span className="fraco">{pendentes.length ? 'Confira a pessoa de cada um antes de enviar.' : ''}</span>
          <span className="tarefas-barra-espaco" />
          <button type="button" className="btn btn-outline" disabled={vm.enviando} onClick={fechar}>Fechar</button>
          <button type="button" className="btn btn-primary" disabled={vm.enviando || !vm.prontos} onClick={() => void vm.enviarTodos()}>
            <Icone nome="upload" />{vm.enviando ? 'Enviando…' : vm.prontos === 1 ? 'Enviar 1 holerite' : 'Enviar ' + vm.prontos + ' holerites'}
          </button>
        </footer>
      </div>
    </div>
  );
}
