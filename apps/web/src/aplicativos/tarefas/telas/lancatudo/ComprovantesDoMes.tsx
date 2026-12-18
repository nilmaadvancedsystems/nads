// Os comprovantes do mês, a aba da janela do mês (18/11/2026: "quero a opção de adicionar comprovantes, não só extratos"; "com os
// comprovantes tem como saber o cliente e afins… ele também precisa puxar os comprovantes do drive"). Em cima, do computador
// (ou soltando os arquivos) e do Drive; o andamento da leitura e o que deu certo ou não. Embaixo, cada comprovante lido: o
// arquivo (abre), a data, o valor, quem (o nome e o CPF/CNPJ) e a linha do extrato em que ele caiu (dá para trocar).
import { lancatudo as lt } from '@nads/core';
import { Icone, InfinitoAnimado, LogoDrive, MenuSuspenso, Segmentado, SoltarArquivos, Vazio } from '@nads/ui';
import { useRef, useState } from 'react';
import { Janela } from './Janelas';
import { ESPERE_O_MES, porNomeNatural, rotuloDoMes, type useComprovantesDoLancatudo } from './useComprovantesDoLancatudo';
import { textoDoLote, type useRegistroDoLancatudo } from './useRegistroDoLancatudo';

type Vm = ReturnType<typeof useRegistroDoLancatudo>;
type Comp = ReturnType<typeof useComprovantesDoLancatudo>;

const ROTULO_DO_TIPO: Record<string, string> = { pix: 'Pix', transferencia: 'TED', boleto: 'Boleto', guia: 'Guia', outro: 'Outro' };

/** irParaALinha: abre o Extrato com a linha marcada (16/12/2026: "quando clicar na linha do extrato, puxa pro extrato marcado") */
export function ComprovantesDoMes({ vm, c, irParaALinha }: { vm: Vm; c: Comp; irParaALinha?: (chave: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const lista = [...vm.comprovantes].sort((a, b) => (a.data || '9').localeCompare(b.data || '9') || porNomeNatural(a, b)); // 17/12/2026: no mesmo dia, (2) antes de (10)
  // 17/12/2026: o mesmo pagamento em dois comprovantes ("entre contas" e Pix; o digital e o escaneado): o repetido não é "sem
  // linha", é "repetido de"; o casamento não muda (só aviso)
  const repetidos = lt.comprovantesRepetidos(lista, id => !!vm.linhaDoComprovante(id));
  const porId = new Map(lista.map(x => [x.id, x]));
  // o principal sem linha cujo repetido casou: a linha que ele deveria ter
  const linhaDoRepetido = new Map<string, { linha: NonNullable<ReturnType<Vm['linhaDoComprovante']>>; repetido: (typeof lista)[number] }>();
  for (const [id, principal] of repetidos) {
    const l = vm.linhaDoComprovante(id);
    if (l && !vm.linhaDoComprovante(principal) && !linhaDoRepetido.has(principal)) linhaDoRepetido.set(principal, { linha: l, repetido: porId.get(id)! });
  }
  const ondeEsta = (x: (typeof lista)[number]) => x.nome + (x.pagina ? ' · página ' + x.pagina : '') + (x.parte !== undefined ? ' · ' + (x.parte + 1) + 'º da página' : ''); // 17/12/2026: a página com dois comprovantes
  // 18/12/2026 (a 417, duas contas no BB): o comprovante de outra conta do mesmo banco não casa; diz de qual conta, não "sem linha"
  const deOutraConta = lt.comprovantesDeOutraConta(lista, vm.banco.conta, id => !!vm.linhaDoComprovante(id));
  const semLinha = lista.filter(x => !vm.linhaDoComprovante(x.id) && !repetidos.has(x.id) && !deOutraConta.has(x.id)).length;
  // a linha do extrato em texto; o seletor só aparece no "trocar" (16/12/2026: o "Automático: …" cortado poluía a tabela)
  const [trocando, setTrocando] = useState<string | null>(null);
  // o olhinho (16/12/2026: "clicável para ver o comprovante"): com o arquivo, abre o arquivo; sem (os de teste), os dados lidos
  const [vendo, setVendo] = useState<(typeof lista)[number] | null>(null);
  const ver = (x: (typeof lista)[number]) => (c.podeVer(x) ? c.ver(x) : setVendo(x));
  // 17/12/2026: sem o mês carregado, o que fosse lido não seria gravado; nem deixa começar
  const semLer = !!c.lendo || !vm.pronto;
  const dicaSemMes = vm.pronto ? undefined : ESPERE_O_MES;
  return (
      <div className="lt-comp-corpo">
        <SoltarArquivos aceitar={c.aceitar} multiplo onArquivos={c.doComputador} desabilitada={semLer} className={'lt-comp-soltar' + (lista.length ? ' lt-comp-soltar-fino' : '')}
          titulo="Solte os comprovantes aqui" dica={dicaSemMes || 'PDF ou imagem. O nads lê a data, o valor e quem recebeu ou pagou, e acha a linha do extrato.'}>
          <div className="lt-comp-botoes">
            {lista.length > 0 && <span className="lt-comp-conta">{lista.length} {lista.length === 1 ? 'comprovante' : 'comprovantes'}{semLinha ? ' · ' + semLinha + ' sem linha no extrato' : ' · todos com a linha do extrato'}
              {/* 18/12/2026: os que casam num lugar só de outro mês ou banco vão todos de uma vez, com uma confirmação; os de vários lugares (escolher) ficam fora da conta */}
              {vm.lugar.quantosParaLevar > 0 && <> ({vm.lugar.quantosParaLevar} com lugar certo em outro mês ou banco · <button type="button" className="link-btn" disabled={!vm.pronto} onClick={vm.lugar.levarTodos}>levar {vm.lugar.quantosParaLevar === 1 ? 'o 1' : 'os ' + vm.lugar.quantosParaLevar}</button>)</>}{repetidos.size ? ' · ' + repetidos.size + (repetidos.size === 1 ? ' repetido' : ' repetidos') : ''}{deOutraConta.size ? ' · ' + deOutraConta.size + ' de outra conta' : ''}</span>}
            {/* um Importar só (16/12/2026: "ao invés de do computador e puxar do Drive, coloca um balão de importar") */}
            <MenuSuspenso rotulo={<><Icone nome="upload" />Importar</>} className="btn btn-primary" direita titulo="Importar comprovantes"
              itens={[
                { rotulo: 'Do computador', icone: 'upload', desabilitado: semLer, dica: dicaSemMes, onClick: () => input.current?.click() },
                c.precisaEntrar
                  ? { rotulo: 'Entrar no Drive', icone: 'pasta', onClick: c.entrarNoDrive }
                  : { rotulo: 'Do Drive…', icone: 'pasta', desabilitado: semLer, dica: dicaSemMes, onClick: () => c.procurarNoDrive(vm.competencia) },
              ]} />
            <input ref={input} type="file" hidden multiple accept={c.aceitar} onChange={e => { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) c.doComputador(fs); }} />
          </div>
        </SoltarArquivos>

        {c.lendo && <p className="lt-comp-lendo"><InfinitoAnimado />{c.lendo}</p>}
        {c.resumo && (
          <div className={'lt-comp-resumo' + (c.resumo.erros.length ? ' com-erro' : '')}>
            <span><Icone nome={c.resumo.erros.length ? 'alert' : 'checkCircle'} />
              {c.resumo.lidos ? c.resumo.lidos + (c.resumo.lidos === 1 ? ' comprovante lido' : ' comprovantes lidos') : 'Nenhum comprovante novo'}
              {c.resumo.jaEstavam ? ' · ' + c.resumo.jaEstavam + ' já estava' + (c.resumo.jaEstavam === 1 ? '' : 'm') + ' aqui' : ''}
            </span>
            {c.resumo.erros.length > 0 && <ul>{c.resumo.erros.map((e, i) => <li key={i}><b>{e.nome}</b>: {e.erro}</li>)}</ul>}
            <button type="button" className="lt-comp-resumo-x" onClick={c.fecharResumo} aria-label="Fechar o aviso"><Icone nome="x" /></button>
          </div>
        )}

        {vm.lugar.levado && (
          <div className="lt-comp-resumo">
            <span><Icone nome="checkCircle" />{vm.lugar.levado} · <button type="button" className="link-btn" onClick={vm.lugar.desfazerLevar}>Desfazer</button></span>
            <button type="button" className="lt-comp-resumo-x" onClick={vm.lugar.fecharLevado} aria-label="Fechar o aviso"><Icone nome="x" /></button>
          </div>
        )}

        {lista.length ? (
          <>
            {/* só a tabela rola de lado (17/12/2026): com o corpo todo rolando, o menu Importar abria cortado */}
            <div className="lt-regras-rola">
            <table className="lt-tabela-regras lt-tabela-comp">
              <colgroup><col className="c-data" /><col className="c-arq" /><col className="c-valor" /><col className="c-extra-v" /><col className="c-extra-v" /><col className="c-extra-v" /><col /><col className="c-linha" /><col className="c-acoes" /></colgroup>
              <thead><tr><th>Data</th><th>Comprovante</th><th className="num">Valor</th><th className="num">Juros</th><th className="num">Multa</th><th className="num">Desconto</th><th>Cliente / Fornecedor</th><th>Linha do extrato</th><th aria-label="Tirar" /></tr></thead>
              <tbody>
                {lista.map(x => {
                  const l = vm.linhaDoComprovante(x.id);
                  const candidatas = vm.linhas.filter(y => Math.abs(y.valor) === x.valor);
                  // a folha em lote (17/12/2026): as linhas de saída maiores que o comprovante, perto da data, já em lote ou com o
                  // histórico de lote; ligar vários na mesma linha vale enquanto a soma cabe (lt.ligarComprovante)
                  const emLote = x.recebido || !x.valor ? [] : vm.linhas.filter(y => y.valor < 0 && -y.valor > x.valor && (!x.data || Math.abs(Date.parse(y.data) - Date.parse(x.data)) <= 3 * 86400000)
                    && (!!y.lote?.length || lt.historicoDeLote(y.historicoDoBanco))
                    // só a linha onde ele ainda cabe (17/12/2026): no lote que já confere, ligar mais um passava da soma e desmanchava o lote
                    && (!y.comprovante || y.comprovante.id === x.id)
                    && (y.lote || []).filter(o => o.id !== x.id).reduce((t, o) => t + o.valor, 0) + x.valor <= -y.valor);
                  return (
                    <tr key={x.id}>
                      <td className="num">{x.data ? vm.dataBR(x.data) : '—'}</td>
                      <td>
                        <button type="button" className="lt-comp-arq" onClick={() => c.ver(x)} disabled={!c.podeVer(x)} title={c.podeVer(x) ? 'Ver o comprovante' : 'O arquivo ficou no computador de quem enviou'}>
                          {x.driveId ? <LogoDrive cor /> : <Icone nome="clipe" />}<span>{x.nome}</span>
                        </button>
                        <span className="lt-regra-procura">{ROTULO_DO_TIPO[x.tipo]}{x.recebido ? ' recebido' : ''}{x.pagina ? ' · página ' + x.pagina : ''}</span>
                      </td>
                      <td className={'num ' + (x.recebido ? 'lt-entrada' : 'lt-saida')}>{x.valor ? vm.valor(x.valor) : '—'}</td>
                      {(['juros', 'multa', 'desconto'] as const).map(t => {
                        // o do comprovante; sem, o das partidas da linha do extrato
                        const v = x[t] ?? (l?.partidas || []).filter(p => p.tipo === t).reduce((s, p) => s + p.valor, 0);
                        return <td key={t} className={'num lt-comp-extra' + (v ? '' : ' vazio')}>{v ? vm.valor(v) : '—'}</td>;
                      })}
                      <td>
                        <span className="lt-regra-nome">{x.favorecido || <i className="fraco">sem nome</i>}</span>
                        {x.documento && <span className="lt-regra-procura num">{vm.mascaraDocumento(x.documento)}</span>}
                      </td>
                      <td>
                        {trocando !== x.id && l ? (
                          <span className="lt-comp-casou">
                            <button type="button" className="lt-status lt-status-conciliada lt-comp-ir" title={'Ver no extrato: ' + l.historicoDoBanco} disabled={!irParaALinha} onClick={() => irParaALinha?.(l.chave)}>
                              {vm.dataBR(l.data).slice(0, 5)} · <span className="lt-corta">{l.historicoDoBanco}</span>
                            </button>
                            {candidatas.length + emLote.length > 1 && <button type="button" className="link-btn" onClick={() => setTrocando(x.id)}>trocar</button>}
                          </span>
                        ) : (
                        <select className="lt-comp-linha" value={x.linha || ''} onChange={e => { vm.ligarComprovante(x.id, e.target.value); setTrocando(null); }} onBlur={() => setTrocando(null)} aria-label="A linha do extrato deste comprovante">
                          <option value="">{l ? 'Automático: ' + vm.dataBR(l.data).slice(0, 5) + ' ' + l.historicoDoBanco.slice(0, 28) : candidatas.length ? 'Automático: nenhuma perto da data' : 'Nenhuma linha com este valor'}</option>
                          {candidatas.map(y => <option key={y.chave} value={y.chave}>{vm.dataBR(y.data).slice(0, 5)} · {y.historicoDoBanco.slice(0, 34)} · {vm.valor(y.valor)}</option>)}
                          {emLote.length > 0 && (
                            <optgroup label="Pago em lote (a soma dos comprovantes precisa bater)">
                              {emLote.map(y => <option key={y.chave} value={y.chave}>{vm.dataBR(y.data).slice(0, 5)} · {y.historicoDoBanco.slice(0, 34)} · {vm.valor(y.valor)}</option>)}
                            </optgroup>
                          )}
                        </select>
                        )}
                        {/* o comprovante de uma linha paga em lote (17/12/2026): quantos são e se a soma confere */}
                        {l?.lote?.length ? <span className="lt-regra-procura">em lote: {textoDoLote(l)}</span> : null}
                        {(() => {
                          const principal = repetidos.has(x.id) ? porId.get(repetidos.get(x.id)!) : undefined;
                          if (principal) return <span className="lt-regra-procura" title="O mesmo pagamento (valor, data e quem) em outro comprovante">repetido de {ondeEsta(principal)}</span>;
                          if (l) return null;
                          // 18/12/2026: onde ele casaria em outro mês ou banco (o botão primeiro, por causa do corte do texto)
                          const o = vm.lugar.outroLugar(x.id);
                          const dica = o && (
                            <span className="lt-regra-procura" title={o.por === 'linha' ? o.linha.historico : undefined}>
                              {o.por === 'linha' ? <><button type="button" className="link-btn" disabled={!vm.pronto} onClick={() => vm.lugar.levarUm(x.id)}>levar</button> </>
                                : o.por === 'varios' ? <><button type="button" className="link-btn" disabled={!vm.pronto} onClick={() => void vm.lugar.escolherLugar(x.id)}>escolher</button> </> : null}
                              {vm.lugar.dicaDoOutroLugar(o)}
                            </span>
                          );
                          const outra = deOutraConta.get(x.id);
                          if (outra) return <><span className="lt-regra-procura" title="A conta impressa no comprovante não é a deste extrato: abra a outra conta no Infinitus, ou ligue à mão no seletor">é de outra conta do banco ({outra})</span>{dica}</>;
                          // o principal sem linha: a linha está com o repetido; o seletor acima liga este a ela
                          const r = linhaDoRepetido.get(x.id);
                          return <>
                            <span className="lt-regra-procura lt-comp-sem">sem linha</span>
                            {dica}
                            {r && <span className="lt-regra-procura">a linha {vm.dataBR(r.linha.data).slice(0, 5)} · {r.linha.historicoDoBanco.slice(0, 28)} ficou com o repetido ({ondeEsta(r.repetido)}), que tem menos dados: escolha-a no seletor</span>}
                          </>;
                        })()}
                      </td>
                      <td className="lt-regra-acoes"><span className="lt-comp-acoes">
                        <button type="button" className="icon-btn icon-btn-sm" title="Ver o comprovante" aria-label="Ver o comprovante" onClick={() => ver(x)}><Icone nome="olho" /></button>
                        <button type="button" className="icon-btn icon-btn-sm" title="Tirar o comprovante daqui (o arquivo continua no Drive)" aria-label="Tirar o comprovante" onClick={() => void vm.tirarComprovante(x.id)}><Icone nome="lixeira" /></button>
                      </span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        ) : !c.lendo && <Vazio compacto icone="clipe" titulo="Nenhum comprovante neste mês" texto="Envie do computador ou puxe do Drive: cada comprovante vira o cliente ou o fornecedor da linha do extrato, e o CPF/CNPJ ajuda a achar a conta." />}
        {vendo && (
          <Janela titulo="Comprovante" caminho={<b>{vendo.nome}</b>} fechar={() => setVendo(null)} className="lt-janela-comp">
            <div className="registro-corpo lt-comp-ver">
              <p className="hint">{c.podeVer(vendo) ? '' : 'Comprovante sem o arquivo (de teste, ou ficou no computador de quem enviou): estes são os dados lidos.'}</p>
              <dl>
                <dt>Tipo</dt><dd>{ROTULO_DO_TIPO[vendo.tipo]}{vendo.recebido ? ' recebido' : ' pago'}</dd>
                <dt>Data</dt><dd className="num">{vendo.data ? vm.dataBR(vendo.data) : '—'}</dd>
                <dt>Valor</dt><dd className={'num ' + (vendo.recebido ? 'lt-entrada' : 'lt-saida')}>R$ {vm.valor(vendo.valor)}</dd>
                <dt>{vendo.recebido ? 'Quem pagou' : 'Quem recebeu'}</dt><dd>{vendo.favorecido || '—'}</dd>
                <dt>CPF/CNPJ</dt><dd className="num">{vendo.documento ? vm.mascaraDocumento(vendo.documento) : '—'}</dd>
                <dt>Linha do extrato</dt><dd>{(() => { const l = vm.linhaDoComprovante(vendo.id); return l ? vm.dataBR(l.data).slice(0, 5) + ' · ' + l.historicoDoBanco : 'nenhuma'; })()}</dd>
                {vendo.veioDe && <><dt>Veio de</dt><dd>{vm.lugar.deOnde(vendo)} · <button type="button" className="link-btn" disabled={!vm.pronto} onClick={() => { const id = vendo.id; setVendo(null); void vm.lugar.devolver(id); }}>devolver</button></dd></>}
                {repetidos.has(vendo.id) && <><dt>Repetido de</dt><dd>{(() => { const p = porId.get(repetidos.get(vendo.id)!); return p ? ondeEsta(p) : '—'; })()}</dd></>}
              </dl>
            </div>
          </Janela>
        )}
        {/* o comprovante numa janela do nads, por cima (16/12/2026), aberto na página dele */}
        {c.vendo && (
          <Janela titulo="Comprovante" caminho={<b>{c.vendo.nome}{c.vendo.pagina ? ' · página ' + c.vendo.pagina : ''}</b>} fechar={c.fecharVer} className="lt-janela-ver-comp">
            <div className="lt-ver-comp">
              {c.vendo.erro ? <p className="registro-dica registro-dica-erro"><Icone nome="alert" />{c.vendo.erro}</p>
                : !c.vendo.url ? <p className="lt-comp-lendo"><InfinitoAnimado />{c.vendo.carregando || 'Abrindo…'}</p>
                : c.vendo.tipo === 'application/pdf' ? <iframe title={c.vendo.nome} src={c.vendo.url + '#page=' + (c.vendo.pagina || 1) + '&view=FitH'} />
                : <img src={c.vendo.url} alt={c.vendo.nome} />}
            </div>
          </Janela>
        )}
        {c.noDrive && <EscolhaDoDrive vm={vm} c={c} />}
      </div>
  );
}

/** A escolha do Drive (16/12/2026: "o importar do Drive deveria ter opções"): o mês, só deste banco ou todos, e quais arquivos. */
function EscolhaDoDrive({ vm, c }: { vm: Vm; c: Comp }) {
  const d = c.noDrive!;
  const [todos, setTodos] = useState(false);
  const visiveis = d.arquivos.filter(a => todos || a.doBanco);
  // 17/12/2026: o importar grava no mês e no banco abertos; o de outro banco da empresa fica para quando ele estiver aberto
  const novos = visiveis.filter(a => !a.ja && !a.deOutroBanco && !a.levadoPara);
  const motivo = c.motivoDoDrive(d);
  const [marcados, setMarcados] = useState<Set<string> | null>(null);
  // de começo, marcados os que ainda não estão aqui
  const marc = marcados ?? new Set(novos.map(a => a.id));
  const alternar = (id: string) => { const n = new Set(marc); if (n.has(id)) n.delete(id); else n.add(id); setMarcados(n); };
  const escolhidos = novos.filter(a => marc.has(a.id));
  const mudarMes = (delta: number) => { const [a, m] = d.competencia.split('-').map(Number); const dt = new Date(a, m - 1 + delta, 1); setMarcados(null); c.procurarNoDrive(dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0')); };
  const rotuloMes = rotuloDoMes(d.competencia);
  return (
    <Janela titulo="Comprovantes no Drive" caminho={<b>EXTRATOS/{d.competencia.slice(0, 4)}/{d.competencia.slice(5)}/COMPROVANTES</b>} fechar={c.fecharDrive} className="lt-janela-drive"
      pe={<>
        <span className="hint">{motivo || escolhidos.length + ' de ' + novos.length + ' novos marcados'}</span>
        <span className="tarefas-barra-espaco" />
        <button type="button" className="btn btn-outline" onClick={c.fecharDrive}>Cancelar</button>
        <button type="button" className="btn btn-primary" disabled={!escolhidos.length || !!motivo} title={motivo || undefined} onClick={() => c.importarDoDrive(escolhidos)}><Icone nome="upload" />Importar {escolhidos.length || ''}</button>
      </>}>
      <div className="registro-corpo lt-drive-escolha">
        <div className="lt-drive-opcoes">
          <span className="lt-drive-mes">
            <button type="button" className="icon-btn icon-btn-sm" onClick={() => mudarMes(-1)} aria-label="Mês anterior" title="Mês anterior"><Icone nome="chevronLeft" /></button>
            <b>{rotuloMes}</b>
            <button type="button" className="icon-btn icon-btn-sm" onClick={() => mudarMes(1)} aria-label="Próximo mês" title="Próximo mês"><Icone nome="chevronRight" /></button>
          </span>
          <span className="tarefas-barra-espaco" />
          <Segmentado valor={todos ? 'todos' : 'banco'} onMudar={v => { setTodos(v === 'todos'); setMarcados(null); }}
            opcoes={[{ valor: 'banco', rotulo: 'Só do ' + vm.banco.nome }, { valor: 'todos', rotulo: 'Todos do mês' }]} />
        </div>
        {d.procurando ? <p className="lt-comp-lendo"><InfinitoAnimado />Procurando na pasta da empresa…</p>
          : d.erro ? <p className="registro-dica registro-dica-erro"><Icone nome="alert" />{d.erro}</p>
          : !visiveis.length ? <Vazio compacto icone="pasta" titulo="Nenhum comprovante aqui" texto={todos ? 'A pasta deste mês está vazia.' : 'Nenhum de ' + vm.banco.nome + ' neste mês: veja Todos do mês.'} />
          : (
            <>
              <label className="lt-drive-todos"><input type="checkbox" checked={escolhidos.length > 0 && escolhidos.length === novos.length}
                onChange={e => setMarcados(new Set(e.target.checked ? novos.map(a => a.id) : []))} />Marcar todos os novos</label>
              <ul className="lt-drive-lista">
                {visiveis.map(a => (
                  <li key={a.id}>
                    <label className={a.ja || a.deOutroBanco || a.levadoPara ? 'ja' : undefined} title={a.deOutroBanco ? 'É do ' + a.deOutroBanco + ': abra o ' + a.deOutroBanco + ' no Infinitus para importar este' : undefined}>
                      <input type="checkbox" disabled={a.ja || !!a.deOutroBanco || !!a.levadoPara} checked={a.ja || (!a.deOutroBanco && !a.levadoPara && marc.has(a.id))} onChange={() => alternar(a.id)} />
                      <LogoDrive cor /><span className="lt-corta">{a.nome}</span>
                      {a.ja ? <span className="lt-status lt-status-conciliada">já está aqui</span>
                        : a.levadoPara ? <span className="lt-status">levado para {a.levadoPara}</span>
                        : a.deOutroBanco ? <span className="lt-status">é do {a.deOutroBanco}</span>
                        : !a.doBanco && <span className="lt-status">outro banco?</span>}
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
      </div>
    </Janela>
  );
}
