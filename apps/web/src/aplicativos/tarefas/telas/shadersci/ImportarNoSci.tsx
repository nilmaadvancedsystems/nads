// O botão e a janela do "Importar no SCI" (07/12/2026, o Vitor: "importou, conferiu, se tiver errado, tiver a identificacao do que
// importou e ir exatamente naquele lancamento e pronto"). Antes de mandar, mostra o que vai; depois, cada linha com a chave dela e a
// situação no SCI; a errada se corrige ali mesmo e só ela vai de novo. A interface de sempre do nads.
import { sci } from '@nads/core';
import { BotaoFechar, BotaoIcone, CancelarComProgresso, classeDaJanela, Icone, LogoSci } from '@nads/ui';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { textoDaFila } from './RazaoDoSci';
import { useImportadorDoSci, type ImportarNoSci, type Importacao } from './useImportarNoSci';

const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dataBR = (d: string) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '');
const qtd = (n: number, um: string, varios: string) => (n === 1 ? '1 ' + um : n + ' ' + varios);
const ORDEM: Record<sci.SituacaoNoSci, number> = { repetido: 0, diferente: 1, faltando: 2, esperando: 3, certo: 4 };
const SELO: Record<sci.SituacaoNoSci, [string, string]> = {
  certo: ['badge-ok', 'Certo'], diferente: ['badge-bad', 'Diferente'], faltando: ['badge-bad', 'Não está no SCI'], repetido: ['badge-bad', 'Repetido no SCI'], esperando: ['badge-neutral', 'A conferir'],
};

/** Só aparece para o dono do robô do PC. Com uma importação andando, abre a janela dela. */
export function BotaoImportarNoSci({ lancamentos, origem, desabilitado, soIcone }: {
  lancamentos: () => readonly sci.LancamentoSci[]; origem: string; desabilitado?: boolean; soIcone?: boolean;
}) {
  const imp = useImportadorDoSci();
  if (!imp?.disponivel) return null;
  const dica = imp.andando ? 'O robô está no SCI: ver o andamento' : 'Importar no SCI: o robô do PC de ' + imp.rotulo + ' importa e o nads confere linha por linha';
  // sem nada para mandar, ainda abre as importações já feitas
  const abrir = () => { if (imp.andando || desabilitado) imp.abrir(); else imp.preparar(lancamentos(), origem); };
  return (
    <button type="button" className={'btn btn-outline' + (soIcone ? ' sci-btn-icone' : '') + ' isci-botao'} disabled={desabilitado && !imp.lista.length} onClick={abrir} title={dica} aria-label="Importar no SCI">
      <LogoSci altura={16} />{!soIcone && (imp.andando ? 'Importando…' : 'Importar no SCI')}
    </button>
  );
}

export function JanelaImportarNoSci({ plano }: { plano: sci.IdDoPlanoSci }) {
  const imp = useImportadorDoSci();
  const aberta = !!imp?.aberta;
  const fechar = imp?.fechar;
  useEffect(() => {
    if (!aberta || !fechar) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [aberta, fechar]);
  if (!imp || !aberta) return null;
  const i = imp.atual;
  return createPortal(
    <div className="modal-overlay" role="presentation" onClick={imp.fechar}>
      <div className={classeDaJanela({}) + (imp.rascunho ? ' isci isci-antes' : ' isci')} role="dialog" aria-modal="true" aria-labelledby="tituloImportarSci" onClick={e => e.stopPropagation()}>
        <BotaoFechar canto onClick={imp.fechar} />
        <h3 id="tituloImportarSci">Importar no SCI</h3>
        {imp.rascunho ? <Antes imp={imp} /> : i ? <Depois key={i.id} imp={imp} i={i} plano={plano} /> : <p>Nenhuma importação ainda nesta empresa.</p>}
      </div>
    </div>,
    document.body,
  );
}

function Antes({ imp }: { imp: ImportarNoSci }) {
  const r = imp.rascunho;
  if (!r) return null;
  const datas = r.linhas.map(l => l.lancamento.data).sort();
  // no múltiplo cada lado é uma linha: o total conta o débito
  const total = r.linhas.reduce((s, l) => s + (l.lancamento.debito ? l.lancamento.valor : 0), 0);
  return (
    <>
      <p><b>{qtd(r.linhas.length, 'lançamento', 'lançamentos')}</b> · R$ {reais(total)} · {dataBR(datas[0])}{datas[0] !== datas[datas.length - 1] && ' a ' + dataBR(datas[datas.length - 1])} · {r.origem}</p>
      {r.deFora > 0 && <p className="isci-aviso">{r.deFora === 1 ? '1 tem problema e não vai.' : r.deFora + ' têm problema e não vão.'}</p>}
      {r.repetidos > 0 && <p className="isci-erro">{r.repetidos === 1 ? '1 destes já foi importado por aqui' : r.repetidos + ' destes já foram importados por aqui'}. Se continuar, vai em dobro.</p>}
      {imp.andando && <p className="isci-aviso">O robô ainda está em outra importação desta empresa. Espere ela terminar.</p>}
      <p className="hint">O robô usa a tela do PC de {imp.rotulo}. O SCI precisa estar aberto.</p>
      <div className="modal-actions">
        <button type="button" className="btn btn-primary" disabled={!!imp.andando} onClick={imp.confirmar}>Importar {r.linhas.length}</button>
        <button type="button" className="btn btn-outline" onClick={imp.desistir}>Cancelar</button>
      </div>
    </>
  );
}

function Andamento({ imp, i }: { imp: ImportarNoSci; i: Importacao }) {
  const p = imp.passo;
  if (!p) return null;
  const naFila = !imp.conectando && (imp.fila > 0 || !!imp.espera);
  const oQue = p.tipo === 'excluir' ? 'Excluindo ' + p.chave : p.tipo === 'importar' ? 'Importando ' + qtd(p.ids.length, 'lançamento', 'lançamentos') + (p.lote ? ' no lote ' + p.lote : '') : 'Conferindo no SCI';
  return (
    <div className="imp-robo-fiscal" role="status">
      <CancelarComProgresso pct={imp.pct} conectando={imp.conectando} fila={naFila} rotulo="Cancelar" onCancelar={imp.podeCancelar ? imp.cancelar : undefined}
        titulo={imp.podeCancelar ? 'Cancelar (ainda está na fila)' : 'O robô já começou: este passo vai até o fim'} />
      <span className={naFila ? 'imp-robo-fila' : undefined}>
        <b>{i.total - i.fila.length + 1} de {i.total}</b> · {imp.outraAba ? oQue + ' (outra aba está cuidando)' : naFila ? textoDaFila(imp.fila, imp.espera) : oQue + (imp.etapa && !imp.conectando ? ' · ' + imp.etapa : '')}
      </span>
    </div>
  );
}

function Depois({ imp, i, plano }: { imp: ImportarNoSci; i: Importacao; plano: sci.IdDoPlanoSci }) {
  const [editando, setEditando] = useState('');
  const [soErradas, setSoErradas] = useState(false);
  const ocupada = i.fila.length > 0;
  const conta = (s: sci.SituacaoNoSci) => i.linhas.filter(l => l.situacao === s).length;
  const certas = conta('certo');
  const aConferir = conta('esperando');
  const erradas = i.linhas.length - certas - aConferir;
  const ordenadas = useMemo(() => i.linhas.map((l, n) => ({ l, n })).sort((a, b) => ORDEM[a.l.situacao] - ORDEM[b.l.situacao] || a.n - b.n).map(x => x.l), [i.linhas]);
  const visiveis = soErradas ? ordenadas.filter(l => l.situacao !== 'certo' || l.mudada) : ordenadas;
  const { excluir, importar } = imp.correcao;
  const rotulo = !excluir.length ? 'Importar ' + (importar.length === 1 ? 'o que falta' : 'os ' + importar.length + ' que faltam') : 'Corrigir no SCI';
  const oQueFaz = [excluir.length ? 'exclui ' + excluir.length : '', importar.length ? 'importa ' + importar.length : ''].filter(Boolean).join(' e ');
  return (
    <>
      <div className="isci-linha">
        {imp.lista.length > 1 ? (
          <select value={i.id} onChange={e => imp.ver(e.target.value)} aria-label="Qual importação">
            {imp.lista.map(x => <option key={x.id} value={x.id}>{(x.lotes[x.lotes.length - 1] || 'sem lote') + ' · ' + new Date(x.criadoEm).toLocaleDateString('pt-BR') + ' · ' + x.origem}</option>)}
          </select>
        ) : <span>{i.lotes.length ? 'Lote ' + i.lotes.join(', ') + ' · ' : ''}{i.origem}</span>}
        {certas > 0 && <span className="badge badge-ok">{qtd(certas, 'certo', 'certos')}</span>}
        {erradas > 0 && <span className="badge badge-bad">{erradas} para corrigir</span>}
        {aConferir > 0 && <span className="badge badge-neutral">{aConferir} a conferir</span>}
        <span style={{ flex: 1 }} />
        {erradas > 0 && certas > 0 && <label className="isci-so"><input type="checkbox" checked={soErradas} onChange={e => setSoErradas(e.target.checked)} /> Só as erradas</label>}
      </div>
      {ocupada && !i.parou && <Andamento imp={imp} i={i} />}
      {i.parou && <p className="isci-erro" role="alert">{imp.erroDaConexao || i.parou}</p>}
      {i.deFora > 0 && <p className="isci-aviso">{i.deFora === 1 ? '1 lançamento com problema não foi.' : i.deFora + ' lançamentos com problema não foram.'}</p>}
      <div className="table-wrap isci-tabela">
        <table className="table-compact">
          <thead><tr><th>Chave</th><th>Data</th><th>Débito</th><th>Crédito</th><th className="num">Valor</th><th>Histórico</th><th>No SCI</th><th aria-label="Ações" /></tr></thead>
          <tbody>
            {visiveis.map(l => (
              <Fragment key={l.id}>
                <tr>
                  <td className="isci-chave">{l.chave || '—'}</td>
                  <td>{dataBR(l.lancamento.data)}</td>
                  <td title={l.lancamento.nomeD}>{l.lancamento.debito || '—'}</td>
                  <td title={l.lancamento.nomeC}>{l.lancamento.credito || '—'}</td>
                  <td className="num">{reais(l.lancamento.valor)}</td>
                  <td className="wrap">{l.lancamento.historico}{l.lancamento.complemento && ' · ' + l.lancamento.complemento}</td>
                  <td className="wrap">
                    <span className={'badge ' + (l.mudada ? 'badge-warn' : SELO[l.situacao][0])}>{l.mudada ? 'Mudado aqui' : SELO[l.situacao][1]}</span>
                    {l.diferencas.map(d => <div key={d} className="isci-dif">{d}</div>)}
                  </td>
                  <td className="isci-acoes">
                    {!ocupada && l.situacao === 'diferente' && !l.mudada && <BotaoIcone icone="check" pequeno titulo="Deixar como está no SCI" onClick={() => imp.aceitar(l.id)} />}
                    {!ocupada && l.situacao === 'faltando' && <BotaoIcone icone="x" pequeno titulo="Não importar esta" onClick={() => imp.tirar(l.id)} />}
                    {!ocupada && l.situacao !== 'esperando' && <BotaoIcone icone="lapis" pequeno titulo="Mudar o lançamento" onClick={() => setEditando(editando === l.id ? '' : l.id)} />}
                  </td>
                </tr>
                {editando === l.id && !ocupada && (
                  <tr><td colSpan={8}><Editar l={l.lancamento} plano={plano} salvar={m => { imp.editar(l.id, m); setEditando(''); }} cancelar={() => setEditando('')} /></td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {!ocupada && (
        <div className="modal-actions">
          {excluir.length + importar.length > 0 && <button type="button" className="btn btn-primary" disabled={!!imp.andando || !!editando} onClick={imp.corrigir} title={'O robô ' + oQueFaz + ' no SCI e confere de novo'}>{rotulo}</button>}
          <button type="button" className={'btn ' + (excluir.length + importar.length ? 'btn-outline' : 'btn-primary')} disabled={!!imp.andando || !i.lotes.length} onClick={imp.conferir}>Conferir de novo</button>
        </div>
      )}
      {!ocupada && excluir.length > 0 && <p className="hint">O robô {oQueFaz}, só {excluir.length + importar.length > 2 ? 'estes lançamentos' : 'este lançamento'}. O resto do SCI não muda.</p>}
      {ocupada && <p className="hint">Pode fechar esta janela. Se sair do minimum, continua quando voltar.</p>}
    </>
  );
}

function Editar({ l, plano, salvar, cancelar }: { l: sci.LancamentoSci; plano: sci.IdDoPlanoSci; salvar: (m: Partial<sci.LancamentoSci>) => void; cancelar: () => void }) {
  const [c, setC] = useState({ data: dataBR(l.data), debito: l.debito, credito: l.credito, valor: reais(l.valor), historico: l.historico, complemento: l.complemento, documento: l.documento, participanteD: l.participanteD, participanteC: l.participanteC });
  const [erro, setErro] = useState('');
  const p = useMemo(() => sci.planoDoSci(plano), [plano]);
  const nome = (v: string) => (v.trim() ? sci.contaDoPlano(p, v)?.nome || 'fora do plano do nads' : '');
  const campo = (k: keyof typeof c, rotulo: string, largura: number, dica = '') => (
    <label className="isci-campo" style={{ width: largura }}>
      <span>{rotulo}</span>
      <input type="text" value={c[k]} onChange={e => setC({ ...c, [k]: e.target.value })} />
      {dica && <small>{dica}</small>}
    </label>
  );
  function pronto() {
    const data = sci.dataDoTexto(c.data, Number(l.data.slice(0, 4)));
    const valor = sci.valorDoTexto(c.valor);
    if (!data) return setErro('A data não é válida.');
    if (isNaN(valor) || valor <= 0) return setErro('O valor não é válido.');
    // a partida do múltiplo continua de um lado só; o lançamento comum, com os dois
    if (!!c.debito.trim() !== !!l.debito || !!c.credito.trim() !== !!l.credito) return setErro(l.debito && l.credito ? 'Preencha o débito e o crédito.' : 'A partida do múltiplo fica de um lado só.');
    const codigo = (v: string) => (v.trim() ? sci.contaDoPlano(p, v)?.codigo || v.trim() : '');
    const [debito, credito] = [codigo(c.debito), codigo(c.credito)];
    if (![debito, credito].every(x => /^\d*$/.test(x))) return setErro('A conta é o código do SCI, só números.');
    if (!/^\d+$/.test(c.historico.trim())) return setErro('O histórico é o número do SCI.');
    const falta = ([[debito, c.participanteD, 'débito'], [credito, c.participanteC, 'crédito']] as const).find(([x, part]) => !!x && !!sci.contaDoPlano(p, x)?.participante && !part.trim());
    if (falta) return setErro('A conta de ' + falta[2] + ' ' + falta[0] + ' pede o participante.');
    salvar({
      data, debito, credito, valor, historico: c.historico.trim(), complemento: sci.limparComplemento(c.complemento), documento: c.documento.trim(), participanteD: c.participanteD.trim(), participanteC: c.participanteC.trim(),
      nomeD: sci.contaDoPlano(p, debito)?.nome || '', nomeC: sci.contaDoPlano(p, credito)?.nome || '',
    });
  }
  return (
    <form className="isci-editar" onSubmit={e => { e.preventDefault(); pronto(); }}>
      {campo('data', 'Data', 124)}
      {(l.debito || !l.credito) && campo('debito', 'Débito', 130, nome(c.debito))}
      {(l.credito || !l.debito) && campo('credito', 'Crédito', 130, nome(c.credito))}
      {campo('valor', 'Valor', 100)}
      {campo('historico', 'Histórico', 80)}
      {campo('complemento', 'Complemento', 260)}
      {campo('documento', 'Documento', 90)}
      {campo('participanteD', 'Participante D', 100)}
      {campo('participanteC', 'Participante C', 100)}
      <span className="isci-editar-botoes">
        <button type="submit" className="btn btn-primary"><Icone nome="check" />Pronto</button>
        <button type="button" className="btn btn-outline" onClick={cancelar}>Cancelar</button>
      </span>
      {erro && <p className="isci-erro">{erro}</p>}
    </form>
  );
}
