// A janela da caixa (?caixa=), a que o QR da etiqueta abre no celular: onde ela está, a grade dos 12 meses e, embaixo dela, só o
// que dá para fazer com o mês tocado. O que se usa pouco fica no ⋯. Editar a caixa abre por cima.
import { arquivoFisico as af } from '@nads/core';
import { CampoEscolha, Icone, MenuSuspenso } from '@nads/ui';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import { chaveDoMes, useJanelaDaCaixa, type VmDaCaixa } from '../useJanelaDaCaixa';
import { EditarCaixa } from './EditarCaixa';
import { Empresa } from './pecas';
import { FormDaRetirada, Janela } from './pecasDasJanelas';

export function JanelaDaCaixa({ vm, caixa }: { vm: ArquivoNovo; caixa: af.Caixa }) {
  // cada caixa começa do zero (a entrega pela metade e o histórico aberto eram da outra)
  return (
    <>
      <Caixa key={caixa.id} vm={vm} caixa={caixa} />
      {vm.hoje.form && <EditarCaixa vm={vm} form={vm.hoje.form} />}
    </>
  );
}

const TOM: Partial<Record<af.SituacaoDaCaixa, string>> = { 'envelope-fora': 'badge-warn', retirada: 'badge-bad', devolvida: 'badge-neutral', descartada: 'badge-neutral' };

function Caixa({ vm, caixa }: { vm: ArquivoNovo; caixa: af.Caixa }) {
  const da = useJanelaDaCaixa(vm, caixa);
  const { situacao } = da.linha;
  return (
    <Janela nome={af.rotuloDaCaixa(caixa)} fechar={vm.hoje.fechar} titulo={<Empresa codigo={caixa.codigo} nome={caixa.nome} />}
      sub={<>{af.subtituloDaCaixa(caixa)}{TOM[situacao] && <> <span className={'badge ' + TOM[situacao]}>{af.ROTULO_DA_SITUACAO[situacao]}</span></>}</>}
      menu={<MenuSuspenso rotulo="" icone="mais" semSeta className="icon-btn" titulo="Mais ações da caixa" dica="Mais ações da caixa" direita flutuante itens={da.acoes} />}>
      <OndeEsta vm={vm} da={da} caixa={caixa} />
      <Meses vm={vm} da={da} caixa={caixa} />
      <QuemJaLevou da={da} />
      <p className="hint afn-rodape">
        {vm.hoje.dataBr(caixa.arquivadaEm) && 'Arquivada em ' + vm.hoje.dataBr(caixa.arquivadaEm) + ' · '}{da.prazo}
        {caixa.atualizadaEm && ' · Atualizada por ' + (caixa.atualizadaPor || '—') + ' em ' + vm.hoje.quando(caixa.atualizadaEm)}
      </p>
    </Janela>
  );
}

/** O lugar e o que se faz com a caixa inteira. */
function OndeEsta({ vm, da, caixa }: { vm: ArquivoNovo; da: VmDaCaixa; caixa: af.Caixa }) {
  const { linha, foraACaixa } = da;
  const lugar = linha.lugar;
  return (
    <section className="card afn-bloco" aria-label="Onde está">
      <div className="afn-onde">
        <div className="afn-onde-texto">
          <strong className="afn-onde-local">{linha.local}</strong>
          {!da.saiu && (
            <span className="afn-onde-links">
              <button type="button" className="link-btn" onClick={() => vm.abrirMover([caixa.id])}>{caixa.local.trim() ? 'Mudar de lugar' : 'Escolher o lugar'}</button>
              {lugar && <button type="button" className="link-btn" onClick={() => da.verAFileira(lugar)}>Ver a fileira</button>}
            </span>
          )}
        </div>
        {!da.saiu && (foraACaixa ? (
          <div className="afn-onde-acao">
            <span className={foraACaixa.atrasada ? 'afn-perigo' : undefined}>{maiuscula(af.comQuem(foraACaixa.retirada, foraACaixa.dias))}</span>
            <button type="button" className="btn btn-primary" disabled={vm.ocupado} onClick={() => void vm.devolver(foraACaixa)}>Devolvida</button>
          </div>
        ) : !da.retirandoACaixa && <button type="button" className="btn btn-outline" onClick={da.retirarACaixa}>Retirar a caixa</button>)}
      </div>
      {foraACaixa?.retirada.motivo && <div className="hint">Para quê: {foraACaixa.retirada.motivo}</div>}
      {caixa.observacoes && <p className="afn-obs">{caixa.observacoes}</p>}
      {da.retirandoACaixa && <FormDaRetirada vm={vm} registrar={vm.hoje.confirmarRetirada} />}
      {da.entrega != null && !da.saiu && (
        <form className="afn-retirada" onSubmit={e => { e.preventDefault(); if (!vm.ocupado) void da.entregar(); }}
          onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); da.mudarEntrega(null); } }}>
          <div className="hint afn-linha-toda">Entregar ao cliente. {da.avisoDaEntrega}</div>
          <input type="text" value={da.entrega} onChange={e => da.mudarEntrega(e.target.value)} placeholder="Quem recebeu a caixa" aria-label="Quem recebeu a caixa" maxLength={80} autoFocus />
          <button type="submit" className="btn btn-primary" disabled={!da.entrega.trim() || vm.ocupado}>Entregue</button>
          <button type="button" className="btn btn-outline" onClick={() => da.mudarEntrega(null)}>Cancelar</button>
        </form>
      )}
    </section>
  );
}

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const CLASSE_DO_MES: Record<af.SituacaoDoMes, string> = { 'na-caixa': 'tem', falta: 'falta', fora: 'tem fora', impresso: 'impresso' };

/** as setas andam na grade: 4 colunas no celular e 6 no computador, como no CSS; o Tab continua na ordem natural */
function andarNosMeses(e: KeyboardEvent<HTMLElement>, colunas: number) {
  const passo = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -colunas, ArrowDown: colunas }[e.key];
  if (!passo) return;
  const meses = Array.from(e.currentTarget.querySelectorAll('button'));
  const para = meses[meses.indexOf(e.target as HTMLButtonElement) + passo];
  if (!para) return;
  e.preventDefault();
  para.focus();
}

function Meses({ vm, da, caixa }: { vm: ArquivoNovo; da: VmDaCaixa; caixa: af.Caixa }) {
  const { hoje } = vm;
  const { grade, painel } = da;
  const aberto = painel?.tipo === 'envelope' ? painel.envelope.id : painel?.tipo === 'falta' ? chaveDoMes(painel.mes) : painel?.tipo ?? '';
  return (
    <section className="card afn-bloco" aria-label={'Envelopes de ' + caixa.ano}>
      <div className="afn-meses-topo">
        <h3>Envelopes de {caixa.ano}</h3>
        {grade.botaoDosQueFaltam && <button type="button" className="link-btn" disabled={vm.ocupado} onClick={() => void da.guardarOsQueFaltam()}>{grade.botaoDosQueFaltam}</button>}
      </div>
      <div className="af-grade" role="group" aria-label={'Meses de ' + caixa.ano} onKeyDown={e => andarNosMeses(e, vm.estreita ? 4 : 6)}>
        {grade.meses.map(m => {
          const chave = chaveDoMes(m);
          return (
            <button key={m.competencia} type="button" className={'af-mes ' + CLASSE_DO_MES[m.situacao] + (aberto === chave ? ' escolhido' : '')} aria-pressed={aberto === chave}
              aria-label={m.nome} title={m.envelope?.observacao || undefined} disabled={da.saiu && !m.envelope} onClick={() => hoje.escolher(chave)}>
              <span className="af-mes-nome">{m.rotulo}</span>
              <span className="af-mes-info">{m.texto}</span>
            </button>
          );
        })}
      </div>
      {(grade.outros.length > 0 || !da.saiu) && (
        <div className="af-outros">
          {grade.outros.map(o => (
            <button key={o.envelope.id} type="button" aria-pressed={aberto === o.envelope.id} className={'af-outro' + (o.fora ? ' fora' : '') + (aberto === o.envelope.id ? ' escolhido' : '')}
              onClick={() => hoje.escolher(o.envelope.id)}>{o.rotulo}{o.fora && ' · com ' + (o.fora.retirada.quem || 'alguém')}</button>
          ))}
          {!da.saiu && (
            <button type="button" aria-pressed={aberto === 'novo'} className={'af-outro af-outro-novo' + (aberto === 'novo' ? ' escolhido' : '')} onClick={() => hoje.escolher('novo')}>
              <Icone nome="plus" width={14} height={14} />Outro envelope
            </button>
          )}
        </div>
      )}
      {painel && <Painel key={aberto} vm={vm} da={da} caixa={caixa} />}
    </section>
  );
}

/** Só o que dá para fazer com o que foi tocado na grade. */
function Painel({ vm, da, caixa }: { vm: ArquivoNovo; da: VmDaCaixa; caixa: af.Caixa }) {
  const ref = useRef<HTMLDivElement>(null);
  // no celular o painel abre abaixo da dobra
  useEffect(() => { ref.current?.scrollIntoView?.({ block: 'nearest' }); }, []);
  const p = da.painel;
  if (!p) return null;
  return (
    <div ref={ref} className="af-painel" role="group" aria-label={p.tipo === 'novo' ? 'Outro envelope' : p.tipo === 'falta' ? p.mes.nome : 'Envelope ' + af.rotuloDaCompetencia(p.envelope.competencia)}>
      {p.tipo === 'envelope' ? <PainelDoEnvelope vm={vm} da={da} envelope={p.envelope} fora={p.fora} /> : <PainelDeGuardar vm={vm} da={da} caixa={caixa} mes={p.tipo === 'falta' ? p.mes : null} />}
    </div>
  );
}

function PainelDeGuardar({ vm, da, caixa, mes }: { vm: ArquivoNovo; da: VmDaCaixa; caixa: af.Caixa; /** null: outro envelope */ mes: af.MesDaJanela | null }) {
  const { hoje } = vm;
  const competencia = mes ? mes.competencia : hoje.compNova;
  const impresso = mes?.impresso;
  return (
    <form className="afn-painel-form" onSubmit={e => { e.preventDefault(); if (!vm.ocupado) void hoje.guardar(competencia); }}>
      <strong>{mes ? mes.nome : 'Outro envelope'}</strong>
      {impresso && <div className="hint">Impresso por {impresso.impressoPor || '—'} em {hoje.quando(impresso.impressoEm)}. Guardar confirma o arquivamento.</div>}
      {!mes && (
        <CampoEscolha rotulo="De quando é o envelope" valor={hoje.compNova} onMudar={hoje.setCompNova}
          opcoes={hoje.competenciasDaCaixa.map(c => ({ valor: c, rotulo: c.length === 4 ? 'O ano todo (' + caixa.ano + ')' : af.rotuloDaCompetencia(c) }))} />
      )}
      <input type="text" value={hoje.obsNova} onChange={e => hoje.setObsNova(e.target.value)} placeholder={mes ? 'Observação (opcional)' : 'O que tem nele (DEFIS, notas de entrada…)'} aria-label="Observação do envelope" maxLength={120} />
      <div className="af-painel-acoes">
        <button type="submit" className="btn btn-primary" disabled={vm.ocupado || !competencia}>Guardar o envelope</button>
        {mes && <button type="button" className="btn btn-outline" disabled={vm.ocupado} title={impresso ? 'Imprimir de novo' : 'Imprime e deixa o envelope em A arquivar'} onClick={() => da.etiquetaDoMes(competencia)}><Icone nome="qrCode" width={14} height={14} />Etiqueta</button>}
      </div>
    </form>
  );
}

function PainelDoEnvelope({ vm, da, envelope: e, fora }: { vm: ArquivoNovo; da: VmDaCaixa; envelope: af.Envelope; fora: af.CoisaFora | null }) {
  const { hoje } = vm;
  const podeMexer = !da.saiu;
  return (
    <>
      <strong>Envelope {af.rotuloDaCompetencia(e.competencia)}</strong>
      <div className={fora?.atrasada ? 'afn-perigo' : undefined}>
        {fora ? maiuscula(af.comQuem(fora.retirada, fora.dias)) + (fora.retirada.motivo ? ' · ' + fora.retirada.motivo : '') : da.foraACaixa ? 'Saiu junto com a caixa inteira.' : 'Na caixa.'}
      </div>
      <Observacao vm={vm} envelope={e} travada={!podeMexer} />
      {da.retirandoOEnvelope(e.id) ? <FormDaRetirada vm={vm} registrar={hoje.confirmarRetirada} /> : (
        <div className="af-painel-acoes">
          {podeMexer && fora && <button type="button" className="btn btn-primary" disabled={vm.ocupado} onClick={() => void vm.devolver(fora)}>Devolvido</button>}
          {podeMexer && !fora && !da.foraACaixa && <button type="button" className="btn btn-primary" onClick={() => hoje.comecarRetirada(e.id)}>Retirar</button>}
          <button type="button" className="btn btn-outline" onClick={() => da.etiquetaDoEnvelope(e)}><Icone nome="qrCode" width={14} height={14} />Etiqueta</button>
          {podeMexer && !fora && !da.foraACaixa && <button type="button" className="link-btn afn-tirar" disabled={vm.ocupado} onClick={() => void hoje.removerEnvelope(e)}>Tirar da caixa</button>}
        </div>
      )}
      {e.arquivadoPor && <div className="hint">Arquivado por {e.arquivadoPor} em {hoje.quando(e.arquivadoEm)}</div>}
    </>
  );
}

/** A observação se escreve no lugar: Enter ou sair do campo salva, Esc desiste. */
function Observacao({ vm, envelope: e, travada }: { vm: ArquivoNovo; envelope: af.Envelope; travada: boolean }) {
  const [texto, setTexto] = useState<string | null>(null);
  if (travada) return e.observacao ? <div>{e.observacao}</div> : null;
  if (texto == null) return <div>{e.observacao && e.observacao + ' '}<button type="button" className="link-btn" onClick={() => setTexto(e.observacao)}>{e.observacao ? 'Mudar a observação' : 'Escrever uma observação'}</button></div>;
  const salvar = () => { const novo = texto.trim(); setTexto(null); if (novo !== e.observacao) void vm.hoje.mudarObservacao(e.id, novo); };
  // com o preventDefault, o Esc não fecha a janela junto
  return <input type="text" value={texto} autoFocus maxLength={120} aria-label="Observação do envelope" onChange={ev => setTexto(ev.target.value)} onBlur={salvar}
    onKeyDown={ev => { if (ev.key === 'Enter') { ev.preventDefault(); salvar(); } if (ev.key === 'Escape') { ev.preventDefault(); setTexto(null); } }} />;
}

const RETIRADAS_A_VISTA = 10;

function QuemJaLevou({ da }: { da: VmDaCaixa }) {
  const [aberto, setAberto] = useState(false);
  const [todas, setTodas] = useState(false);
  const { historico } = da;
  if (!historico.length) return null;
  return (
    <section className="card afn-bloco" aria-label="Quem já levou">
      <button type="button" className="afn-historico" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        Quem já levou <span className="badge badge-neutral">{historico.length}</span><Icone nome={aberto ? 'chevronDown' : 'chevronRight'} width={16} height={16} />
      </button>
      {aberto && (
        <ul className="afn-levou">
          {(todas ? historico : historico.slice(0, RETIRADAS_A_VISTA)).map(h => (
            <li key={h.chave}>
              <div><strong>{h.quem || '—'}</strong> · {h.oQue}, {h.periodo}</div>
              {(h.motivo || h.devolvidaPor) && <div className="hint">{[h.motivo, h.devolvidaPor && 'devolução registrada por ' + h.devolvidaPor].filter(Boolean).join(' · ')}</div>}
            </li>
          ))}
          {!todas && historico.length > RETIRADAS_A_VISTA && <li><button type="button" className="link-btn" onClick={() => setTodas(true)}>Mostrar as {historico.length}</button></li>}
        </ul>
      )}
    </section>
  );
}
