// Os comprovantes do mês, a aba da janela do mês (18/11/2026: "quero a opção de adicionar comprovantes, não só extratos"; "com os
// comprovantes tem como saber o cliente e afins… ele também precisa puxar os comprovantes do drive"). Em cima, do computador
// (ou soltando os arquivos) e do Drive; o andamento da leitura e o que deu certo ou não. Embaixo, cada comprovante lido: o
// arquivo (abre), a data, o valor, quem (o nome e o CPF/CNPJ) e a linha do extrato em que ele caiu (dá para trocar).
import { Icone, LogoDrive, MenuSuspenso, SoltarArquivos, Vazio } from '@nads/ui';
import { useRef, useState } from 'react';
import { Janela } from './Janelas';
import type { useComprovantesDoLancatudo } from './useComprovantesDoLancatudo';
import type { useRegistroDoLancatudo } from './useRegistroDoLancatudo';

type Vm = ReturnType<typeof useRegistroDoLancatudo>;
type Comp = ReturnType<typeof useComprovantesDoLancatudo>;

const ROTULO_DO_TIPO: Record<string, string> = { pix: 'Pix', transferencia: 'TED', boleto: 'Boleto', guia: 'Guia', outro: 'Outro' };

/** irParaALinha: abre o Extrato com a linha marcada (16/12/2026: "quando clicar na linha do extrato, puxa pro extrato marcado") */
export function ComprovantesDoMes({ vm, c, irParaALinha }: { vm: Vm; c: Comp; irParaALinha?: (chave: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const lista = [...vm.comprovantes].sort((a, b) => (a.data || '9').localeCompare(b.data || '9') || a.nome.localeCompare(b.nome));
  const semLinha = lista.filter(x => !vm.linhaDoComprovante(x.id)).length;
  // a linha do extrato em texto; o seletor só aparece no "trocar" (16/12/2026: o "Automático: …" cortado poluía a tabela)
  const [trocando, setTrocando] = useState<string | null>(null);
  // o olhinho (16/12/2026: "clicável para ver o comprovante"): com o arquivo, abre o arquivo; sem (os de teste), os dados lidos
  const [vendo, setVendo] = useState<(typeof lista)[number] | null>(null);
  const ver = (x: (typeof lista)[number]) => (c.podeVer(x) ? c.ver(x) : setVendo(x));
  return (
      <div className="lt-comp-corpo">
        <SoltarArquivos aceitar={c.aceitar} multiplo onArquivos={c.doComputador} desabilitada={!!c.lendo} className={'lt-comp-soltar' + (lista.length ? ' lt-comp-soltar-fino' : '')}
          titulo="Solte os comprovantes aqui" dica="PDF ou imagem. O nads lê a data, o valor e quem recebeu ou pagou, e acha a linha do extrato.">
          <div className="lt-comp-botoes">
            {lista.length > 0 && <span className="lt-comp-conta">{lista.length} {lista.length === 1 ? 'comprovante' : 'comprovantes'}{semLinha ? ' · ' + semLinha + ' sem linha no extrato' : ' · todos com a linha do extrato'}</span>}
            {/* um Importar só (16/12/2026: "ao invés de do computador e puxar do Drive, coloca um balão de importar") */}
            <MenuSuspenso rotulo={<><Icone nome="upload" />Importar</>} className="btn btn-primary" direita titulo="Importar comprovantes"
              itens={[
                { rotulo: 'Do computador', icone: 'upload', desabilitado: !!c.lendo, onClick: () => input.current?.click() },
                c.precisaEntrar
                  ? { rotulo: 'Entrar no Drive', icone: 'pasta', onClick: c.entrarNoDrive }
                  : { rotulo: 'Do Drive (EXTRATOS/' + vm.competencia.slice(0, 4) + '/' + vm.competencia.slice(5) + '/COMPROVANTES)', icone: 'pasta', desabilitado: !!c.lendo, onClick: c.doDrive },
              ]} />
            <input ref={input} type="file" hidden multiple accept={c.aceitar} onChange={e => { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) c.doComputador(fs); }} />
          </div>
        </SoltarArquivos>

        {c.lendo && <p className="lt-comp-lendo"><span className="btn-spinner" />{c.lendo}</p>}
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

        {lista.length ? (
          <>
            <table className="lt-tabela-regras lt-tabela-comp">
              <colgroup><col className="c-data" /><col className="c-arq" /><col className="c-valor" /><col className="c-extra-v" /><col className="c-extra-v" /><col className="c-extra-v" /><col /><col className="c-linha" /><col className="c-acoes" /></colgroup>
              <thead><tr><th>Data</th><th>Comprovante</th><th className="num">Valor</th><th className="num">Juros</th><th className="num">Multa</th><th className="num">Desconto</th><th>Cliente / Fornecedor</th><th>Linha do extrato</th><th aria-label="Tirar" /></tr></thead>
              <tbody>
                {lista.map(x => {
                  const l = vm.linhaDoComprovante(x.id);
                  const candidatas = vm.linhas.filter(y => Math.abs(y.valor) === x.valor);
                  return (
                    <tr key={x.id}>
                      <td className="num">{x.data ? vm.dataBR(x.data) : '—'}</td>
                      <td>
                        <button type="button" className="lt-comp-arq" onClick={() => c.ver(x)} disabled={!c.podeVer(x)} title={c.podeVer(x) ? 'Ver o comprovante' : 'O arquivo ficou no computador de quem enviou'}>
                          {x.driveId ? <LogoDrive cor /> : <Icone nome="clipe" />}<span>{x.nome}</span>
                        </button>
                        <span className="lt-regra-procura">{ROTULO_DO_TIPO[x.tipo]}{x.recebido ? ' recebido' : ''}</span>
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
                            {candidatas.length > 1 && <button type="button" className="link-btn" onClick={() => setTrocando(x.id)}>trocar</button>}
                          </span>
                        ) : (
                        <select className="lt-comp-linha" value={x.linha || ''} onChange={e => { vm.ligarComprovante(x.id, e.target.value); setTrocando(null); }} onBlur={() => setTrocando(null)} aria-label="A linha do extrato deste comprovante">
                          <option value="">{l ? 'Automático: ' + vm.dataBR(l.data).slice(0, 5) + ' ' + l.historicoDoBanco.slice(0, 28) : candidatas.length ? 'Automático: nenhuma perto da data' : 'Nenhuma linha com este valor'}</option>
                          {candidatas.map(y => <option key={y.chave} value={y.chave}>{vm.dataBR(y.data).slice(0, 5)} · {y.historicoDoBanco.slice(0, 34)} · {vm.valor(y.valor)}</option>)}
                        </select>
                        )}
                        {!l && <span className="lt-regra-procura lt-comp-sem">sem linha</span>}
                      </td>
                      <td className="lt-regra-acoes"><span className="lt-comp-acoes">
                        <button type="button" className="icon-btn icon-btn-sm" title="Ver o comprovante" aria-label="Ver o comprovante" onClick={() => ver(x)}><Icone nome="olho" /></button>
                        <button type="button" className="icon-btn icon-btn-sm" title="Tirar o comprovante daqui (o arquivo continua no Drive)" aria-label="Tirar o comprovante" onClick={() => vm.tirarComprovante(x.id)}><Icone nome="lixeira" /></button>
                      </span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
              </dl>
            </div>
          </Janela>
        )}
      </div>
  );
}
