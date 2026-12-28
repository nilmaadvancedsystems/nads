// Cadastrar uma ou muitas caixas. `lugar` e `empresa` já vêm preenchidos quando a janela abre de dentro de uma fileira ou de uma caixa.
import { arquivoFisico as af } from '@nads/core';
import { BotaoFechar, BotaoIcone, CampoDataComCalendario, CampoEscolha, Icone, useJanela } from '@nads/ui';
import { useEffect, useRef, type RefObject } from 'react';
import { imprimirEtiquetasDasCaixas } from '../../imprimirEtiquetas';
import type { ArquivoNovo, EmpresaDoCadastro } from '../useArquivoNovo';
import { useCadastrarCaixas } from '../useCadastrarCaixas';
import { useImpressao } from '../useImpressao';
import { EscolherLugar } from './EscolherLugar';
import { Empresa } from './pecas';
import { Andamento } from './pecasDoLote';
import '../lote.css';

type Cadastro = ReturnType<typeof useCadastrarCaixas>;
const ENVELOPES = (Object.keys(af.ROTULO_DOS_ENVELOPES) as af.EnvelopesDoLote[]).map(valor => ({ valor, rotulo: af.ROTULO_DOS_ENVELOPES[valor] }));

export function CadastrarCaixas({ vm, lugar, empresa }: { vm: ArquivoNovo; lugar: af.Lugar | null; empresa: EmpresaDoCadastro | null }) {
  const c = useCadastrarCaixas(vm, lugar, empresa);
  const janela = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const feito = useRef<HTMLDivElement>(null);
  const envelopes = useRef<HTMLFieldSetElement>(null);
  const gravava = useRef(false);
  const { prateleira, fileira } = c.cabecalho;
  useJanela(janela, () => void c.fechar());
  // terminou de gravar: o botão usado sumiu, e o foco vai para o que vem depois
  useEffect(() => { if (c.terminou) feito.current?.focus({ preventScroll: true }); }, [c.terminou]);
  // sobrou o que não gravou: o cursor volta ao campo (o botão fica desligado durante a gravação)
  useEffect(() => {
    if (gravava.current && !c.gravando && !c.terminou) campo.current?.focus({ preventScroll: true });
    gravava.current = c.gravando;
  }, [c.gravando, c.terminou]);
  useEffect(() => { if (c.mudandoEnvelopes) envelopes.current?.querySelector('button')?.focus(); }, [c.mudandoEnvelopes]);
  return (
    <div className="modal-overlay pessoal-fundo afn-lote-fundo" onMouseDown={e => { if (e.target === e.currentTarget) void c.fechar(); }}>
      <div ref={janela} className="pessoal-janela usuario-janela afn-lote" role="dialog" aria-modal="true" aria-label="Cadastrar caixas"
        onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void c.gravar(); } }}>
        <section className="pessoal-conteudo">
          <header className="pessoal-topo"><h2>Cadastrar caixas</h2><BotaoFechar onClick={() => void c.fechar()} /></header>
          <div className="pessoal-rola">
            <fieldset className="afn-lote-campos" disabled={c.gravando}>
              <legend className="sr-only">O que vale para todas</legend>
              <EscolherLugar mapa={vm.mapa} prateleira={c.cabecalho.prateleira} fileira={c.cabecalho.fileira} mudar={c.mudarLugar} />
              <div className="field">
                <label htmlFor="afn-lote-ano">Ano</label>
                <input id="afn-lote-ano" type="text" inputMode="numeric" value={c.anoTexto} onChange={e => c.mudarAno(e.target.value)} autoComplete="off" />
              </div>
              <div className="field">
                <span className="field-rotulo">Departamento</span>
                <CampoEscolha rotulo="Departamento" valor={c.cabecalho.departamento} onMudar={c.mudarDepartamento} opcoes={af.DEPARTAMENTOS} />
              </div>
            </fieldset>
            <p className="hint afn-lote-no-lugar" role="status">{prateleira != null && fileira != null ? af.oQueHaNoLugar(vm.mapa, { prateleira, fileira }) : ''}</p>
            <CampoDasEmpresas c={c} campo={campo} />
            {c.mudandoEnvelopes ? (
              <fieldset className="afn-lote-campos afn-lote-envelopes" ref={envelopes} disabled={c.gravando}>
                <legend className="sr-only">Envelopes e data</legend>
                <div className="field">
                  <span className="field-rotulo">Envelopes</span>
                  <CampoEscolha rotulo="Envelopes" valor={c.cabecalho.envelopes} onMudar={c.mudarEnvelopes} opcoes={ENVELOPES} />
                </div>
                <div className="field">
                  <label htmlFor="afn-lote-data">Data do arquivamento</label>
                  <CampoDataComCalendario id="afn-lote-data" rotulo="Data do arquivamento" valor={c.dataTexto} onMudar={c.mudarData} />
                </div>
              </fieldset>
            ) : (
              <p className="afn-lote-frase"><span>{c.fraseDoQueVai}</span> <button type="button" className="link-btn" aria-label="Mudar os envelopes e a data" disabled={c.gravando} onClick={c.mudarOsEnvelopes}>Mudar</button></p>
            )}
            {c.anoDaCopia != null && <CopiarDoAnoPassado c={c} aoCopiar={() => campo.current?.focus()} />}
            {c.linhas.length > 0 && <ul className="afn-lote-linhas" aria-label="As caixas da lista">{c.linhas.map(l => <Linha key={l.chave} c={c} l={l} aoRemover={() => campo.current?.focus()} />)}</ul>}
          </div>
          <Andamento vm={vm} />
          <footer className="registro-pe afn-lote-pe">
            {c.terminou ? <Feito c={c} refDoTexto={feito} aoSeguir={() => campo.current?.focus()} /> : (
              <>
                <span className="hint" role="status">{c.aviso}</span>
                <span className="tarefas-barra-espaco" />
                <button type="button" className="btn btn-primary" title="Ctrl+Enter" aria-keyshortcuts="Control+Enter" disabled={!c.podeGravar} onClick={() => void c.gravar()}>{c.lote.botao}</button>
              </>
            )}
          </footer>
        </section>
      </div>
    </div>
  );
}

function CampoDasEmpresas({ c, campo }: { c: Cadastro; campo: RefObject<HTMLInputElement | null> }) {
  const aberta = c.sugestoes.length > 0;
  // pelas setas, a marcada fica à vista
  useEffect(() => { if (c.escolhida >= 0) document.getElementById('afn-lote-s' + c.escolhida)?.scrollIntoView?.({ block: 'nearest' }); }, [c.escolhida]);
  return (
    <div className="field afn-lote-campo">
      <label htmlFor="afn-lote-empresa">Empresas</label>
      <input ref={campo} id="afn-lote-empresa" type="text" value={c.texto} disabled={c.gravando} autoFocus autoComplete="off" enterKeyHint="done"
        placeholder="Código ou nome e Enter" aria-describedby="afn-lote-dica"
        role="combobox" aria-autocomplete="list" aria-expanded={aberta} aria-controls="afn-lote-sugestoes" aria-activedescendant={c.escolhida >= 0 ? 'afn-lote-s' + c.escolhida : undefined}
        onChange={e => c.mudarTexto(e.target.value)} onBlur={c.fecharSugestoes}
        onPaste={e => { if (c.colar(e.clipboardData.getData('text'))) e.preventDefault(); }}
        onKeyDown={e => {
          if (e.key === 'Enter') { if (!e.ctrlKey && !e.metaKey) { e.preventDefault(); c.enter(); } }
          else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && aberta) { e.preventDefault(); c.andarNasSugestoes(e.key === 'ArrowDown' ? 1 : -1); }
          else if (e.key === 'Escape' && aberta) { e.preventDefault(); c.fecharSugestoes(); }
        }} />
      {aberta && (
        <ul id="afn-lote-sugestoes" className="af-sugestoes afn-lote-sugestoes" role="listbox" aria-label="Empresas">
          {c.sugestoes.map((e, i) => (
            // o mousedown não tira o foco do campo: a próxima já se digita em seguida
            <li key={e.codigo} id={'afn-lote-s' + i} role="option" aria-selected={i === c.escolhida}>
              <button type="button" tabIndex={-1} onMouseDown={ev => ev.preventDefault()} onClick={() => c.escolher(e)}><Empresa codigo={e.codigo} nome={e.nome} /></button>
            </li>
          ))}
        </ul>
      )}
      <div id="afn-lote-dica" className="hint">Dá para colar vários códigos. Para outro ano, escreva junto: 565&nbsp;2022.</div>
      <div role="status">{c.avisos.map(a => <p key={a} className="afn-perigo afn-lote-aviso">{a}</p>)}</div>
    </div>
  );
}

function CopiarDoAnoPassado({ c, aoCopiar }: { c: Cadastro; aoCopiar: () => void }) {
  const x = c.copia;
  return (
    <div className="afn-lote-copiar">
      <button type="button" className="link-btn" aria-expanded={!!x} disabled={c.gravando} onClick={c.abrirCopia}>Copiar as empresas de {c.anoDaCopia}</button>
      {x && (
        <>
          <div className="afn-lote-copia">
            <span>Caixas de {x.ano} em</span>
            <CampoEscolha rotulo="De qual fileira" valor={x.escolhido} onMudar={c.copiarDeOnde} opcoes={x.lugares.map(l => l.rotulo)} />
            <button type="button" className="btn btn-outline" disabled={c.gravando || !x.codigos.length} onClick={() => { c.copiar(); aoCopiar(); }}>{x.rotuloDoBotao}</button>
          </div>
          <div className="hint" role="status">{x.aviso}</div>
        </>
      )}
    </div>
  );
}

function Linha({ c, l, aoRemover }: { c: Cadastro; l: af.LinhaDoLote; aoRemover: () => void }) {
  const falha = c.falhas[l.chave];
  const quem = l.codigo + (l.nome ? ' ' + l.nome : '');
  const aberta = c.maisCampos === l.chave;
  return (
    <li>
      <div className="afn-lote-linha">
        <div className="afn-lote-quem">
          <div><Empresa codigo={l.codigo} nome={l.nome} /></div>
          <div className="hint">{['Caixa ' + l.numero, l.ano, l.tipo, l.envelopes && (l.envelopes === 'nenhum' ? 'nenhum envelope' : 'envelopes: ' + l.envelopes), l.digitada.local?.trim() && 'em ' + l.local].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="afn-lote-situacao">
          <span className={falha || l.situacao === 'problema' ? 'afn-perigo' : l.situacao === 'mover' ? undefined : 'fraco'}>{falha ? 'Não gravou: ' + falha : l.texto}</span>
          {l.outraCaixa && <button type="button" className="link-btn" disabled={c.gravando} onClick={() => c.mudarLinha(l.chave, { outraCaixa: true, numero: null })}>{l.outraCaixa}</button>}
        </div>
        <button type="button" className="link-btn" disabled={c.gravando} aria-expanded={aberta} aria-label={'Mais campos de ' + quem} onClick={() => c.abrirMaisCampos(l.chave)}>Mais campos</button>
        <BotaoIcone icone="x" pequeno titulo={'Remover ' + quem + ' da lista'} disabled={c.gravando} onClick={() => { c.remover(l.chave); aoRemover(); }} />
      </div>
      {aberta && <MaisCampos c={c} l={l} />}
    </li>
  );
}

function MaisCampos({ c, l }: { c: Cadastro; l: af.LinhaDoLote }) {
  const id = 'afn-' + l.chave;
  const d = l.digitada;
  const mudar = (campos: Partial<af.LinhaDigitada>) => c.mudarLinha(l.chave, campos);
  return (
    <div className="afn-lote-mais">
      <div className="field"><label htmlFor={id + '-numero'}>Código da caixa</label>
        <input id={id + '-numero'} type="text" inputMode="numeric" value={d.numero ?? ''} placeholder={l.numero} onChange={e => { const n = e.target.value.replace(/\D/g, '').slice(-3); mudar({ numero: n ? Number(n) : null }); }} /></div>
      <div className="field"><label htmlFor={id + '-local'}>Lugar escrito à mão</label>
        <input id={id + '-local'} type="text" value={d.local ?? ''} placeholder={l.local || 'Sala do Vitor'} maxLength={80} onChange={e => mudar({ local: e.target.value || null })} /></div>
      {/* a caixa que só muda de lugar fica com o tipo e as observações dela */}
      {!l.existente && <>
        <div className="field"><label htmlFor={id + '-tipo'}>Tipo</label>
          <input id={id + '-tipo'} type="text" value={d.tipo ?? ''} placeholder={l.tipo} maxLength={20} onChange={e => mudar({ tipo: e.target.value || null })} /></div>
        <div className="field"><label htmlFor={id + '-obs'}>Observações</label>
          <input id={id + '-obs'} type="text" value={d.observacoes} maxLength={300} onChange={e => mudar({ observacoes: e.target.value })} /></div>
      </>}
    </div>
  );
}

function Feito({ c, refDoTexto, aoSeguir }: { c: Cadastro; refDoTexto: RefObject<HTMLDivElement | null>; aoSeguir: () => void }) {
  const { gerando, imprimir } = useImpressao();
  const n = c.paraImprimir.length;
  const folhas = af.rotuloDeFolhas(af.folhasDeEtiquetas(n));
  const frase = [c.novas && af.rotuloDeCaixas(c.novas) + (c.novas === 1 ? ' cadastrada' : ' cadastradas'), c.movidas && (c.novas ? c.movidas : af.rotuloDeCaixas(c.movidas)) + (c.movidas === 1 ? ' movida' : ' movidas')].filter(Boolean).join(' e ');
  return (
    <>
      <div ref={refDoTexto} tabIndex={-1} role="status" className="afn-lote-feito">
        <span>{frase}.</span>
        {c.movidas > 0 && <span className="hint">A etiqueta colada na que mudou de lugar traz o lugar antigo: a nova sai junto.</span>}
      </div>
      <span className="tarefas-barra-espaco" />
      <button type="button" className={'btn ' + (c.temLugar ? 'btn-outline' : 'btn-primary')} disabled={gerando || !n} onClick={() => void imprimir(() => imprimirEtiquetasDasCaixas(c.paraImprimir))}>
        <Icone nome="impressora" width={16} height={16} />{n === 1 ? 'Imprimir a etiqueta (1 folha)' : 'Imprimir as ' + n + ' etiquetas (' + folhas + ')'}
      </button>
      {c.temLugar && <button type="button" className="btn btn-primary" onClick={() => { c.proximaFileira(); aoSeguir(); }}>Próxima fileira</button>}
    </>
  );
}
