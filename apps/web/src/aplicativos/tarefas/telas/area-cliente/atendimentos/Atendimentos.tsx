// Área do Cliente › Atendimentos (21/12/2026, "queria ter um feedback geral de como tá indo, coloca aqui não?"): os números do
// WhatsApp no alto (como o Hoje), cada setor, os motivos do sem concluir e o que os clientes disseram ao lado, e embaixo a lista
// dos protocolos com o pedido e as notas de passagem; clicar abre a conversa na janela do WhatsApp. Só desenha.
import { robos } from '@nads/core';
import { Esqueleto, Icone, Segmentado, Vazio, useCarregando, type NomeIcone } from '@nads/ui';
import { AvisosDaArea, Selo } from '../base/Base';
import { duracao, useAtendimentos } from './useAtendimentos';

function Numero({ tom, icone, rotulo, valor, sub }: { tom: string; icone: NomeIcone; rotulo: string; valor: string | number; sub: string }) {
  return (
    <div className={'stat painel-numero painel-' + tom}>
      <span className="painel-numero-icone" aria-hidden="true"><Icone nome={icone} width={16} height={16} /></span>
      <p className="stat-label">{rotulo}</p>
      <p className="stat-value num">{valor}</p>
      <p className="hint" style={{ margin: 0 }}>{sub}</p>
    </div>
  );
}

const estrelas = (n: number) => (n > 0 ? '★'.repeat(n) + '☆'.repeat(5 - n) : '');
const media = (m: number) => (m ? m.toFixed(1).replace('.', ',') : '—');

export function Atendimentos() {
  const vm = useAtendimentos();
  useCarregando(vm.carregando);
  const g = vm.geral;
  if (!vm.usa) return <Vazio icone="mensagem" titulo="Os atendimentos são do WhatsApp do nads" texto="Quem ainda não usa o WhatsApp do nads não vê esta página." />;
  return (
    <section>
      <AvisosDaArea exemplos={vm.exemplos} erro={vm.erro} oQue="as conversas do WhatsApp" />
      <div className="tarefas-barra-topo" style={{ marginTop: 12 }}>
        <Segmentado valor={vm.periodo} onMudar={vm.setPeriodo} opcoes={[{ valor: '7', rotulo: 'Últimos 7 dias' }, { valor: '30', rotulo: 'Últimos 30 dias' }]} />
      </div>
      <p className="hint" style={{ margin: '-8px 0 12px' }}>
        Os protocolos do WhatsApp abertos no período{vm.soAsMinhas ? ', das conversas em que você está' : ''}. Tempos pela mediana: metade foi mais rápida que isso.
      </p>

      {vm.carregando ? <Esqueleto linhas={4} /> : !g.total ? (
        <Vazio icone="mensagem" titulo="Nenhum atendimento no período" texto="Quando o robô abrir protocolos no WhatsApp, os números aparecem aqui." />
      ) : <>
        <div className="stat-grid dp-numeros" style={{ marginBottom: 20 }}>
          <Numero tom={g.semAceite ? 'aviso' : 'info'} icone="mensagem" rotulo="Em aberto" valor={g.abertos} sub={g.semAceite ? g.semAceite + ' sem ninguém aceitar' : g.abertos ? 'todos aceitos' : 'nada aberto'} />
          <Numero tom="ok" icone="checkCircle" rotulo="Concluídos" valor={g.concluidos} sub={g.total ? Math.round((g.concluidos / g.total) * 100) + '% do período' : ''} />
          <Numero tom={g.semConcluir ? 'marca' : 'ok'} icone="x" rotulo="Sem concluir" valor={g.semConcluir} sub={g.semResposta ? g.semResposta + ' fechados sem resposta do cliente' : 'e nenhum sem resposta'} />
          <Numero tom="roxo" icone="trofeu" rotulo="Nota dos clientes" valor={media(g.media)} sub={g.avaliados ? g.avaliados + (g.avaliados === 1 ? ' avaliação' : ' avaliações') : 'ninguém avaliou ainda'} />
          <Numero tom="ciano" icone="clock" rotulo="Até aceitar" valor={duracao(g.minutosAteAceitar)} sub={'até encerrar: ' + duracao(g.minutosAteEncerrar)} />
        </div>

        <div className="hoje-grade" style={{ marginBottom: 20 }}>
          <div className="card">
            <div className="card-head"><h3>Por setor</h3></div>
            <table className="cad-tabela">
              <thead><tr><th>Setor</th><th className="num">Total</th><th className="num">Abertos</th><th className="num">Concluídos</th><th className="num">Sem concluir</th><th className="num">Nota</th><th className="num" title="Mediana do tempo até o primeiro Aceitar">Até aceitar</th><th className="num" title="Com nota de passagem">Passados</th></tr></thead>
              <tbody>
                {vm.porSetor.map(s => (
                  <tr key={s.setor} className={vm.setor === s.setor ? 'ativa' : undefined} onClick={() => vm.setSetor(vm.setor === s.setor ? '' : s.setor)} title={'Ver só o ' + s.nomeDoSetor + ' na lista'}>
                    <td>{s.nomeDoSetor}</td><td className="num">{s.total}</td><td className="num">{s.abertos || '—'}</td><td className="num">{s.concluidos || '—'}</td>
                    <td className="num">{s.semConcluir || '—'}</td><td className="num">{media(s.media)}</td><td className="num">{duracao(s.minutosAteAceitar)}</td><td className="num">{s.passados || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {vm.motivos.length > 0 && <>
              <div className="card-head"><h3>Por que não deu para concluir</h3></div>
              <ul className="atd-motivos">{vm.motivos.map(m => <li key={m.motivo}><span>{m.motivo}</span><b className="num">{m.vezes}</b></li>)}</ul>
            </>}
          </div>
          <div className="card">
            <div className="card-head"><h3>O que os clientes disseram</h3></div>
            {vm.comentarios.length ? (
              <ul className="atd-comentarios">
                {vm.comentarios.map(c => (
                  <li key={c.chave}>
                    <span className="atd-estrelas" aria-label={c.avaliacao ? c.avaliacao + ' de 5' : 'sem nota'}>{estrelas(c.avaliacao)}</span>
                    {c.comentario && <p>“{c.comentario}”</p>}
                    <span className="hint">{c.empresa} · {c.nome} · {c.quando}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="hint" style={{ padding: '0 16px 16px' }}>Nenhuma avaliação no período.</p>}
          </div>
        </div>

        <div className="tarefas-barra-topo">
          <Segmentado valor={vm.filtro} onMudar={vm.setFiltro} opcoes={[
            { valor: 'abertos', rotulo: 'Em aberto (' + vm.contas.abertos + ')' }, { valor: 'notas', rotulo: 'Com nota de passagem (' + vm.contas.notas + ')' }, { valor: 'todos', rotulo: 'Todos (' + vm.contas.todos + ')' },
          ]} />
          {vm.setor && <button type="button" className="btn btn-ghost" onClick={() => vm.setSetor('')} title="Tirar o filtro">{robos.NOME_DO_SETOR[vm.setor]}<Icone nome="x" width={14} height={14} /></button>}
          <span className="tarefas-barra-espaco" />
          <label className="busca-curta">
            <Icone nome="search" width={16} height={16} />
            <input type="text" placeholder="Buscar protocolo, cliente ou nota" aria-label="Buscar nos atendimentos" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} />
          </label>
        </div>
        {!vm.linhas.length ? (
          <Vazio compacto icone="search" titulo="Nada por aqui" texto={vm.busca || vm.setor ? 'Nada com esse filtro.' : 'Nenhum protocolo nesta aba.'} />
        ) : (
          <div className="table-wrap">
            <table className="table-compact">
              <thead><tr><th>Protocolo</th><th>Cliente e pedido</th><th>Notas de passagem</th><th>Setor</th><th>Situação</th></tr></thead>
              <tbody>
                {vm.linhas.map(p => (
                  <tr key={p.chave} className="linha-abre" tabIndex={0} title="Abrir a conversa no WhatsApp" onClick={p.abrir} onKeyDown={e => { if (e.key === 'Enter') p.abrir(); }}>
                    <td className="num">{p.protocolo}<span className="hint" style={{ display: 'block' }}>{p.desde}</span></td>
                    <td className="wrap"><b>{p.empresa}</b>{p.pedido.length > 0 && <span className="hint" style={{ display: 'block' }}>{p.pedido.join(' · ')}</span>}</td>
                    <td className="wrap">{p.notas.length ? p.notas.map(n => <span key={n.em + n.texto} className="atd-nota"><small>{n.devolvido ? 'Devolvido por ' : ''}{n.por} · {n.quando}</small>{n.texto}</span>) : <span className="fraco">—</span>}</td>
                    <td className="fraco">{p.nome}</td>
                    <td className="wrap"><Selo tom={p.aberto ? (p.aceitoEm ? 'neutro' : 'aviso') : p.fim === 'concluido' ? 'ok' : p.fim === 'troca' || p.fim === 'cliente' ? 'neutro' : 'perigo'}>{p.aberto ? (p.aceitoEm ? 'Em aberto' : 'Sem aceite') : p.fim === 'concluido' ? 'Concluído' : p.fim === 'sem-resposta' ? 'Sem resposta' : p.fim === 'troca' ? 'Trocou de pessoa' : p.fim === 'cliente' ? 'Cliente encerrou' : 'Sem concluir'}</Selo>
                      {p.avaliacao > 0 && <span className="atd-estrelas" style={{ display: 'block' }}>{estrelas(p.avaliacao)}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </>}
    </section>
  );
}
