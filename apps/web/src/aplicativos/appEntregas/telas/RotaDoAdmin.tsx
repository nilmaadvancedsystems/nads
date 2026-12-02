// As categorias do admin na Rota do app (02/12/2026: a Ordem fixa do nads, no celular, punha o "Salvar" em cima do título): Ordem
// fixa, Protocolos e Qualidade no desenho do app, sobre o mesmo ViewModel da Rota (useRotaDeEntregas).
// - Ordem fixa: "Achar na ordem", as três partes da cidade com a posição, ↑ ↓ e o "⋯" (1º lugar, último, passar de parte,
//   tirar), "Adicionar cliente" e o "Salvar a ordem" preso embaixo.
// - Protocolos: o período (o calendário do Android), a busca, quem entregou e as entregas por dia (tocar abre a entrega);
//   imprimir e o fechamento do dia só no navegador (o app não imprime).
// - Qualidade: sem região e endereço impreciso, cada um com "Corrigir".
import { BotaoAcao, Esqueleto, Icone, Vazio } from '@nads/ui';
import { useState } from 'react';
import { useJanelasDasEntregas } from '../../tarefas/telas/entregas/contextoDasJanelas';
import type { useRotaDeEntregas } from '../../tarefas/telas/entregas/useRotaDeEntregas';
import { ehApp, vibrar } from '../dados/aparelho';
import { Busca } from './pecas';

type Rota = ReturnType<typeof useRotaDeEntregas>;
type Zona = Rota['zonasDaOrdemFixa'][number]['id'];

const isoDe = (br: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br.trim()); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; };
const brDe = (iso: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };

export function OrdemFixaNoCelular({ rota }: { rota: Rota }) {
  const [procura, setProcura] = useState('');
  const [aberto, setAberto] = useState<string | null>(null);
  const mover = (z: Zona, id: string, para: number) => { vibrar('leve'); rota.moverNaFixa(z, id, para); };
  return (
    <div className="appx-pagina appx-com-acao">
      <Busca valor={procura} mudar={setProcura} dica="Achar na ordem (nome ou código)" rotulo="Achar um cliente na ordem fixa" />
      {rota.zonasDaOrdemFixa.map(z => {
        const ids = rota.fixa[z.id];
        const sugestoes = rota.sugestoesDaFixa(z.id);
        return (
          <section key={z.id} className="appx-cartao appx-lista-cartao">
            <h2 className="appx-mes-titulo"><span>{z.rotulo}</span><span className="appx-conta">{ids.length}</span></h2>
            {!ids.length ? <p className="appx-vazio-linha">Nenhum cliente.</p> : (
              <ul>
                {ids.map((id, i) => {
                  const nome = rota.nomeDoCliente(id);
                  const apagada = !!procura.trim() && !rota.combinaNaFixa(id, procura);
                  return (
                    <li key={id} className={apagada ? 'appx-apagada' : procura.trim() ? 'appx-achada' : undefined}>
                      <div className="appx-linha-estatica appx-fixa-linha">
                        <span className="appx-posicao">{i + 1}</span>
                        <span className="appx-linha-texto"><b>{nome}</b></span>
                        <button type="button" className="appx-botao-redondo" aria-label={'Subir ' + nome} disabled={i === 0} onClick={() => mover(z.id, id, i - 1)}><Icone nome="arrowUp" /></button>
                        <button type="button" className="appx-botao-redondo" aria-label={'Descer ' + nome} disabled={i === ids.length - 1} onClick={() => mover(z.id, id, i + 1)}><Icone nome="arrowDown" /></button>
                        <button type="button" className="appx-botao-redondo" aria-label={'Mais opções de ' + nome} aria-expanded={aberto === id} onClick={() => setAberto(a => (a === id ? null : id))}><Icone nome="mais" /></button>
                      </div>
                      {aberto === id && (
                        <div className="appx-fixa-opcoes">
                          {i > 0 && <button type="button" className="appx-chip" onClick={() => { mover(z.id, id, 0); setAberto(null); }}>Para o 1º lugar</button>}
                          {i < ids.length - 1 && <button type="button" className="appx-chip" onClick={() => { mover(z.id, id, ids.length - 1); setAberto(null); }}>Para o último</button>}
                          {rota.zonasDaOrdemFixa.filter(o => o.id !== z.id).map(o => (
                            <button key={o.id} type="button" className="appx-chip" onClick={() => { vibrar('leve'); rota.moverDeZona(z.id, o.id, id); setAberto(null); }}>Passar para {o.rotulo}</button>
                          ))}
                          <button type="button" className="appx-chip appx-chip-perigo" onClick={() => { vibrar('leve'); rota.tirarDaFixa(z.id, id); setAberto(null); }}>Tirar da ordem fixa</button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="appx-fixa-incluir">
              <label className="appx-busca"><Icone nome="plus" />
                <input type="search" placeholder="Adicionar cliente…" aria-label={'Adicionar cliente em ' + z.rotulo} value={rota.buscaFixa[z.id] || ''} onChange={e => rota.setBuscaFixa(z.id, e.target.value)} />
              </label>
              {sugestoes && (
                sugestoes.length ? (
                  <ul className="appx-cartao appx-lista-cartao">
                    {sugestoes.map(s => <li key={s.id}><button type="button" onClick={() => { vibrar('leve'); rota.incluirNaFixa(z.id, s.id); }}>
                      <span className="appx-feita-icone neutro"><Icone nome="plus" /></span><span className="appx-linha-texto"><b>{s.nome}</b></span>
                    </button></li>)}
                  </ul>
                ) : <p className="appx-suave">Nenhum cliente livre com esse nome.</p>
              )}
            </div>
          </section>
        );
      })}
      <div className="appx-acao-fixa">
        <BotaoAcao className="appx-botao-grande" carregando={rota.salvandoFixa} textoCarregando="Salvando…" onClick={() => { vibrar('leve'); void rota.salvarFixa(); }}><Icone nome="check" />Salvar a ordem</BotaoAcao>
      </div>
    </div>
  );
}

export function ProtocolosNoCelular({ rota }: { rota: Rota }) {
  const janelas = useJanelasDasEntregas();
  const noApp = ehApp();
  return (
    <div className="appx-pagina">
      <section className="appx-secao">
        <h3>Período</h3>
        <div className="appx-periodo">
          <label><span className="appx-rotulo">De</span><input className="appx-campo" type="date" value={isoDe(rota.de)} onChange={e => rota.setDe(brDe(e.target.value))} /></label>
          <label><span className="appx-rotulo">Até</span><input className="appx-campo" type="date" value={isoDe(rota.ate)} onChange={e => rota.setAte(brDe(e.target.value))} /></label>
        </div>
        <Busca valor={rota.buscaProt} mudar={rota.setBuscaProt} dica="Nome, código ou CNPJ" rotulo="Cliente" />
        {rota.pessoasProt.length > 1 && (
          <label className="appx-seletor"><Icone nome="usuario" />
            <select aria-label="Quem entregou" value={rota.pessoaProt} onChange={e => rota.setPessoaProt(e.target.value)}>
              <option value="">Todas as pessoas</option>{rota.pessoasProt.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
            <Icone nome="chevronDown" />
          </label>
        )}
      </section>

      {rota.carregandoProt ? <Esqueleto linhas={4} /> : rota.erroProt ? <p className="appx-erro"><Icone nome="alert" />{rota.erroProt}</p> : !rota.diasProt.length ? (
        <Vazio icone="calendar" texto={'Nenhuma entrega feita nesse período' + (rota.filtrandoProt ? ' com esse filtro' : '') + '.'} />
      ) : (
        <>
          <p className="appx-titulo-secao">{rota.contagemProt} {rota.contagemProt === 1 ? 'entrega' : 'entregas'}</p>
          {rota.diasProt.map(d => (
            <section key={d.dia} className="appx-cartao appx-lista-cartao">
              <h2 className="appx-mes-titulo"><span>{d.rotulo}</span><span className="appx-conta">{d.linhas.length}</span></h2>
              {!noApp && <div className="appx-mes-acoes"><button type="button" className="appx-botao-pequeno" onClick={() => rota.fechamentoDoDia(d.dia)}><Icone nome="fileDown" />Fechamento do dia</button></div>}
              <ul>
                {d.linhas.map(l => (
                  <li key={l.e.id}><button type="button" onClick={() => janelas.abrir({ tipo: 'entrega', entrega: l.e, nome: l.e.clienteNome, clienteId: l.e.clienteId || null, voltar: null })}>
                    <span className={'appx-feita-icone' + (l.e.status === 'falha' ? ' falha' : '')}><Icone nome={l.e.status === 'falha' ? 'alert' : 'check'} /></span>
                    <span className="appx-linha-texto"><b>{l.e.clienteNome || 'sem cliente'}</b><small>{l.sub}</small></span>
                    <Icone nome="chevronRight" />
                  </button></li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

export function QualidadeNoCelular({ rota }: { rota: Rota }) {
  const lista = (titulo: string, total: number, itens: Rota['semZona'], vazio: string, mais: string, alternar: () => void) => (
    <section className="appx-cartao appx-lista-cartao">
      <h2 className="appx-mes-titulo"><span>{titulo}</span><span className="appx-conta">{total}</span></h2>
      {!itens.length ? <p className="appx-vazio-linha">{vazio}</p> : (
        <ul>
          {itens.map(x => (
            <li key={x.c.id}><button type="button" onClick={() => rota.corrigir(x.c.id)}>
              <span className="appx-linha-texto"><b>{x.nome}</b><small>{x.sub}</small>{x.naRota && <span className="appx-chips"><span className="appx-selo atencao">na rota</span></span>}</span>
              <span className="appx-botao-pequeno"><Icone nome="mapaPin" />Corrigir</span>
            </button></li>
          ))}
        </ul>
      )}
      {mais && <button type="button" className="appx-link appx-link-rodape" onClick={alternar}>{mais}</button>}
    </section>
  );
  return (
    <div className="appx-pagina">
      {lista('Sem região', rota.totalSemZona, rota.semZona, 'Todo cliente ativo já tem região definida.', rota.maisSemZona, rota.alternarSemZona)}
      {lista('Endereço impreciso', rota.totalImprecisos, rota.imprecisos, 'Todo cliente ativo tem um ponto confiável no mapa.', rota.maisImprecisos, rota.alternarImprecisos)}
    </div>
  );
}
