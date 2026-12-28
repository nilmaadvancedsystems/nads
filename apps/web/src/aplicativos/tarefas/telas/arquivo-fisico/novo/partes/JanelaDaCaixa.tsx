// A janela da caixa (?caixa=), a que o QR da etiqueta abre no celular: o lugar dela em destaque, a grade dos 12 meses (só o que
// foge do normal tem texto) e, embaixo, o que dá para fazer com o mês tocado. O que se usa pouco fica no ⋯ e no Histórico.
import { arquivoFisico as af } from '@nads/core';
import { CampoEscolha, Icone, MenuSuspenso } from '@nads/ui';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import { chaveDoMes, registrarNaJanela, useJanelaDaCaixa, type VmDaCaixa } from '../useJanelaDaCaixa';
import { EditarCaixa } from './EditarCaixa';
import { Empresa, TextoDoRetirado } from './pecas';
import { FormDaRetirada, Janela, LugarDaCaixa, nomeNaEtiqueta } from './pecasDasJanelas';

export function JanelaDaCaixa({ vm, caixa }: { vm: ArquivoNovo; caixa: af.Caixa }) {
  const { form, editando } = vm.hoje;
  // cada caixa começa do zero (a entrega pela metade, o histórico aberto e o formulário eram da outra)
  return (
    <>
      <Caixa key={caixa.id} vm={vm} caixa={caixa} />
      {form && editando === caixa.id && <EditarCaixa key={'editar ' + caixa.id} vm={vm} form={form} />}
    </>
  );
}

function Caixa({ vm, caixa }: { vm: ArquivoNovo; caixa: af.Caixa }) {
  const da = useJanelaDaCaixa(vm, caixa);
  return (
    <Janela nome={af.rotuloDaCaixa(caixa)} fechar={vm.hoje.fechar} semFocoInicial titulo={<Empresa codigo={caixa.codigo} nome={caixa.nome} />}
      sub={nomeNaEtiqueta(caixa)}
      menu={<MenuSuspenso rotulo="" icone="mais" semSeta className="icon-btn" titulo="Mais ações da caixa" dica="Mais ações da caixa" direita flutuante itens={da.acoes} />}>
      <OndeEsta vm={vm} da={da} caixa={caixa} />
      <Meses vm={vm} da={da} caixa={caixa} />
      <Historico vm={vm} da={da} caixa={caixa} />
      <p className="hint afn-rodape">{da.prazo}</p>
    </Janela>
  );
}

/** O lugar e o que se faz com a caixa inteira. */
function OndeEsta({ vm, da, caixa }: { vm: ArquivoNovo; da: VmDaCaixa; caixa: af.Caixa }) {
  const { foraACaixa } = da;
  return (
    <section className="afn-bloco" aria-label="Onde está">
      <div className="afn-onde">
        <LugarDaCaixa vm={vm} linha={da.linha} />
        {!da.saiu && (
          <div className="afn-onde-acao">
            <button type="button" className="btn btn-outline" onClick={() => vm.abrirMover([caixa.id])}>{caixa.local.trim() ? 'Mudar de lugar' : 'Escolher o lugar'}</button>
            {foraACaixa ? <button type="button" className="btn btn-primary" disabled={vm.ocupado} onClick={() => void vm.devolver(foraACaixa)}>Devolver a caixa</button>
              : !da.retirandoACaixa && <button type="button" className="btn btn-outline" onClick={da.retirarACaixa}>Retirar a caixa</button>}
          </div>
        )}
      </div>
      {foraACaixa && <div><ComQuem fora={foraACaixa} />{foraACaixa.retirada.motivo && ' · ' + foraACaixa.retirada.motivo}</div>}
      {caixa.observacoes && <p className="afn-obs">{caixa.observacoes}</p>}
      {da.retirandoACaixa && <FormDaRetirada vm={vm} registrar={() => registrarNaJanela(vm, caixa.id)} />}
      {da.entrega != null && !da.saiu && (
        <form className="afn-retirada" onSubmit={e => { e.preventDefault(); if (!vm.ocupado) void da.entregar(); }}
          onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); da.mudarEntrega(null); } }}>
          <div className="hint afn-linha-toda">Entregar ao cliente. {da.avisoDaEntrega}</div>
          <input type="text" value={da.entrega} onChange={e => da.mudarEntrega(e.target.value)} placeholder="Quem recebeu" aria-label="Quem recebeu a caixa" maxLength={80} autoFocus />
          <button type="submit" className="btn btn-primary" disabled={!da.entrega.trim() || vm.ocupado}>Entregar</button>
          <button type="button" className="btn btn-outline" onClick={() => da.mudarEntrega(null)}>Cancelar</button>
        </form>
      )}
    </section>
  );
}

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** 'Com Clara há 2 dias' */
const ComQuem = ({ fora: f }: { fora: af.CoisaFora }) => <TextoDoRetirado texto={maiuscula(af.comQuem(f.retirada, f.dias))} dias={f.dias} atrasada={f.atrasada} />;
/** 'Impresso por Clara em 18/11/2026 12:00'; sem o nome, só quando */
const feitoPor = (oQue: string, quem: string, quando: string) => oQue + (quem ? ' por ' + quem : '') + ' em ' + quando;

const CLASSE_DO_MES: Record<af.SituacaoDoMes, string> = { 'na-caixa': '', falta: 'falta', fora: 'fora', impresso: 'impresso' };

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
    <section className="afn-bloco" aria-label={'Envelopes de ' + caixa.ano}>
      <div className="afn-meses-topo">
        <h3>Envelopes de {caixa.ano}</h3>
        {grade.botaoDosQueFaltam && <button type="button" className="link-btn" disabled={vm.ocupado} onClick={() => void da.guardarOsQueFaltam()}>{grade.botaoDosQueFaltam}</button>}
      </div>
      <div className="af-grade" role="group" aria-label={'Meses de ' + caixa.ano} onKeyDown={e => andarNosMeses(e, vm.estreita ? 4 : 6)}>
        {grade.meses.map(m => {
          const chave = chaveDoMes(m);
          return (
            <button key={m.competencia} type="button" className={'af-mes ' + CLASSE_DO_MES[m.situacao] + (aberto === chave ? ' escolhido' : '')} aria-pressed={aberto === chave}
              aria-label={m.nomeAcessivel} title={[m.fora && maiuscula(af.comQuem(m.fora.retirada, m.fora.dias)), m.envelope?.observacao].filter(Boolean).join(' · ') || undefined} disabled={da.saiu && !m.envelope} onClick={() => hoje.escolher(chave)}>
              <span className="af-mes-nome">{m.rotulo}</span>
              {m.curto && <span className="af-mes-info">{m.curto}</span>}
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
      {p.tipo === 'envelope' ? <PainelDoEnvelope vm={vm} da={da} caixa={caixa} envelope={p.envelope} fora={p.fora} />
        : p.tipo === 'falta' && p.mes.outra && !p.mes.outra.observacao ? <PainelDaOutraCaixa vm={vm} nome={p.mes.nome} outra={p.mes.outra} />
        : <PainelDeGuardar vm={vm} da={da} caixa={caixa} mes={p.tipo === 'falta' ? p.mes : null} />}
    </div>
  );
}

type OutraCaixa = NonNullable<af.MesDaJanela['outra']>;
const AbrirAOutra = ({ vm, outra }: { vm: ArquivoNovo; outra: OutraCaixa }) => <button type="button" className="btn btn-outline" onClick={() => vm.abrirCaixa(outra.caixa, outra.envelope)}>Abrir a caixa {outra.numero}</button>;

/** O mês já está em outra caixa da empresa: guardar aqui o poria nas duas. */
function PainelDaOutraCaixa({ vm, nome, outra }: { vm: ArquivoNovo; nome: string; outra: OutraCaixa }) {
  return (
    <>
      <strong>{nome}</strong>
      <div className="af-painel-acoes"><AbrirAOutra vm={vm} outra={outra} /></div>
    </>
  );
}

function PainelDeGuardar({ vm, da, caixa, mes }: { vm: ArquivoNovo; da: VmDaCaixa; caixa: af.Caixa; /** null: outro envelope */ mes: af.MesDaJanela | null }) {
  const { hoje } = vm;
  const competencia = mes ? mes.competencia : hoje.compNova;
  const impresso = mes?.impresso;
  const outra = (mes ?? da.grade.meses.find(m => m.competencia === competencia))?.outra;
  // sem observação nos dois, é o mesmo envelope que já está na outra caixa; com ela, é um envelope a mais do mês
  const jaEsta = outra && !outra.observacao && !hoje.obsNova.trim() ? outra : null;
  return (
    <form className="afn-painel-form" onSubmit={e => { e.preventDefault(); if (!vm.ocupado && !jaEsta) void hoje.guardar(competencia); }}>
      <strong>{mes ? mes.nome : 'Outro envelope'}</strong>
      {impresso && <div className="hint">{feitoPor('Impresso', impresso.impressoPor, hoje.quando(impresso.impressoEm))}. Guardar confirma o arquivamento.</div>}
      {!mes && (
        <CampoEscolha rotulo="De quando é o envelope" valor={hoje.compNova} onMudar={hoje.setCompNova}
          opcoes={hoje.competenciasDaCaixa.map(c => ({ valor: c, rotulo: c.length === 4 ? 'O ano todo (' + caixa.ano + ')' : af.rotuloDaCompetencia(c) }))} />
      )}
      <input type="text" value={hoje.obsNova} onChange={e => hoje.setObsNova(e.target.value)} placeholder={mes ? 'Observação (opcional)' : 'O que tem nele (DEFIS, notas de entrada…)'} aria-label="Observação do envelope" maxLength={120} />
      {outra?.observacao && <div className="hint">Na caixa {outra.numero} está “{outra.observacao}”. Se este for outro envelope, guarde aqui.</div>}
      {jaEsta && <div className="hint" role="status">Já está na caixa {jaEsta.numero}. Para guardar outro envelope deste mês, escreva o que tem nele.</div>}
      <div className="af-painel-acoes">
        <button type="submit" className="btn btn-primary" disabled={vm.ocupado || !competencia || !!jaEsta}>Guardar o envelope</button>
        {/* a etiqueta de um mês que está em outra caixa não entra em A arquivar: ali se oferece abrir a outra */}
        {mes?.outra && <AbrirAOutra vm={vm} outra={mes.outra} />}
        {mes && !mes.outra && <button type="button" className="btn btn-outline" disabled={vm.ocupado || da.gerando} title={impresso ? 'Imprimir de novo' : 'Imprime e deixa o envelope em A arquivar'} onClick={() => da.etiquetaDoMes(competencia)}><Icone nome="qrCode" width={14} height={14} />Etiqueta</button>}
      </div>
    </form>
  );
}

function PainelDoEnvelope({ vm, da, caixa, envelope: e, fora }: { vm: ArquivoNovo; da: VmDaCaixa; caixa: af.Caixa; envelope: af.Envelope; fora: af.CoisaFora | null }) {
  const { hoje } = vm;
  const podeMexer = !da.saiu;
  return (
    <>
      <strong>Envelope {af.rotuloDaCompetencia(e.competencia)}</strong>
      <div>
        {fora ? <><ComQuem fora={fora} />{fora.retirada.motivo && ' · ' + fora.retirada.motivo}</>
          : da.foraACaixa ? 'Saiu junto com a caixa inteira.' : da.saiu ? 'Saiu do escritório com a caixa.' : 'Na caixa.'}
      </div>
      <Observacao da={da} gravando={vm.ocupado} envelope={e} travada={!podeMexer} />
      {da.retirandoOEnvelope(e.id) ? <FormDaRetirada vm={vm} registrar={() => registrarNaJanela(vm, caixa.id)} /> : (
        <div className="af-painel-acoes">
          {podeMexer && fora && <button type="button" className="btn btn-primary" disabled={vm.ocupado} onClick={() => void vm.devolver(fora)}>Devolver</button>}
          {podeMexer && !fora && !da.foraACaixa && <button type="button" className="btn btn-primary" onClick={() => da.retirarOEnvelope(e.id)}>Retirar</button>}
          <button type="button" className="btn btn-outline" disabled={da.gerando} onClick={() => da.etiquetaDoEnvelope(e)}><Icone nome="qrCode" width={14} height={14} />Etiqueta</button>
          {podeMexer && !fora && !da.foraACaixa && <button type="button" className="link-btn afn-tirar" disabled={vm.ocupado} onClick={() => void da.tirarEnvelope(e)}>Tirar da caixa</button>}
        </div>
      )}
      {e.arquivadoPor && <div className="hint">Arquivado por {e.arquivadoPor} em {hoje.quando(e.arquivadoEm)}</div>}
    </>
  );
}

/** A observação se escreve no lugar: Enter ou sair do campo salva, Esc desiste. Se não gravar, o campo continua aberto com o texto. */
function Observacao({ da, gravando, envelope: e, travada }: { da: VmDaCaixa; gravando: boolean; envelope: af.Envelope; travada: boolean }) {
  const [texto, setTexto] = useState<string | null>(null);
  if (travada) return e.observacao ? <div>{e.observacao}</div> : null;
  if (texto == null) return <div>{e.observacao && e.observacao + ' '}<button type="button" className="link-btn" onClick={() => setTexto(e.observacao)}>{e.observacao ? 'Mudar a observação' : 'Escrever uma observação'}</button></div>;
  const salvar = async () => {
    const novo = texto.trim();
    if (novo === e.observacao || await da.mudarObservacao(e.id, novo)) setTexto(null);
  };
  // com o preventDefault, o Esc não fecha a janela junto
  return <input type="text" value={texto} autoFocus readOnly={gravando} maxLength={120} aria-label="Observação do envelope" onChange={ev => setTexto(ev.target.value)} onBlur={() => void salvar()}
    onKeyDown={ev => { if (ev.key === 'Enter') { ev.preventDefault(); void salvar(); } if (ev.key === 'Escape') { ev.preventDefault(); setTexto(null); } }} />;
}

const RETIRADAS_A_VISTA = 10;

/** Quem já levou, quando foi arquivada e quem mexeu por último: fechado, porque quase nunca se procura. */
function Historico({ vm, da, caixa }: { vm: ArquivoNovo; da: VmDaCaixa; caixa: af.Caixa }) {
  const [aberto, setAberto] = useState(false);
  const [todas, setTodas] = useState(false);
  const { historico } = da;
  const arquivada = vm.hoje.dataBr(caixa.arquivadaEm);
  return (
    <section className="afn-bloco" aria-label="Histórico">
      <div><button type="button" className="link-btn" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>Histórico<Icone nome={aberto ? 'chevronDown' : 'chevronRight'} /></button></div>
      {aberto && (
        <div className="afn-levou">
          {historico.length === 0 && <div>Ninguém levou nada desta caixa.</div>}
          {historico.length > 0 && (
            <ul aria-label="Quem já levou">
              {(todas ? historico : historico.slice(0, RETIRADAS_A_VISTA)).map(h => (
                <li key={h.chave}>
                  <div><strong>{h.quem || 'Alguém'}</strong> · {h.oQue}, {h.periodo}</div>
                  {(h.motivo || h.devolvidaPor) && <div className="hint">{[h.motivo, h.devolvidaPor && 'devolução registrada por ' + h.devolvidaPor].filter(Boolean).join(' · ')}</div>}
                </li>
              ))}
              {!todas && historico.length > RETIRADAS_A_VISTA && <li><button type="button" className="link-btn" onClick={() => setTodas(true)}>Mostrar as {historico.length}</button></li>}
            </ul>
          )}
          {arquivada && <div className="hint">Arquivada em {arquivada}</div>}
          {caixa.atualizadaEm && <div className="hint">{feitoPor('Atualizada', caixa.atualizadaPor, vm.hoje.quando(caixa.atualizadaEm))}</div>}
        </div>
      )}
    </section>
  );
}
