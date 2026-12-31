// As janelas da Área do Cliente por setor (30/12/2026): o pedido (a conversa, os passos do DP, a admissão no RH NET, a resposta
// com anexo), o arquivo que o cliente mandou (a prévia, o Aprovar e o Recusar) e o Enviar ao cliente. Com as peças do nads: a
// janela da empresa do Cadastro e o modal de sempre. Só desenham.
import { areaCliente as ac, lcdpr } from '@nads/core';
import { CampoArquivo, Icone, IconeDeArquivo, LogoBanco, MenuSuspenso, Segmentado, Vazio, formatoPeloNome } from '@nads/ui';
import { useRef } from 'react';
import { JanelaDoArquivo } from '../../../../cliente/partes/JanelaDoArquivo';
import { BuscaDeEmpresa } from '../base/BuscaDeEmpresa';
import { JanelaGrande, JanelaPequena, Selo, type TomDoSelo } from '../base/Base';
import { dataEHora } from '../base/comum';
import { ConversaDaSolicitacao } from '../partes/ConversaDaSolicitacao';
import { pedidoLegivel } from '../partes/PedidoLegivel';
import type { useArquivoAberto } from './useArquivoAberto';
import type { useEnviarDoSetor } from './useEnviarDoSetor';
import type { usePedidoAberto } from './usePedidoAberto';

const SELO_DA_SITUACAO: Record<ac.SituacaoDoChamado, TomDoSelo> = { aberto: 'aviso', 'em andamento': 'conferido', respondido: 'neutro', concluido: 'ok' };

export function JanelaDoPedido({ vm }: { vm: ReturnType<typeof usePedidoAberto> }) {
  const c = vm.aberto!, l = vm.linha!;
  const arquivoRef = useRef<HTMLInputElement>(null);
  const and = vm.andamento, folha = vm.folha;
  return (
    <JanelaGrande codigo={c.codigos[0]} titulo={c.empresa} rotulo={'Pedido ' + c.titulo} onFechar={vm.fechar}
      selo={<Selo tom={SELO_DA_SITUACAO[c.situacao]}>{vm.rotuloDaSituacao(c.situacao)}</Selo>}>
      <div className="card-head" style={{ margin: '0 0 16px', padding: 0, background: 'none', border: 0, minHeight: 0 }}>
        <h2 className="cfg-titulo" style={{ margin: 0, flex: 1 }}>{l.oQue} · {l.titulo}</h2>
        <MenuSuspenso rotulo={'Situação: ' + vm.rotuloDaSituacao(c.situacao)} className="btn btn-outline" direita dica="Mudar a situação do pedido"
          itens={vm.situacoes.map(s => ({ rotulo: vm.rotuloDaSituacao(s), marcado: c.situacao === s, onClick: () => void vm.mudarSituacao(s) }))} />
      </div>
      <p className="hint" style={{ marginTop: -8, marginBottom: 16 }}>{l.detalhe && <>{l.detalhe} · </>}aberto em {dataEHora(c.criadoEm)}
        {l.noCliente && <> · o cliente vê <b>{l.noCliente}</b></>}</p>

      <div className="area-pilha">
        {vm.cancelado && (
          <div className="registro-busca" style={{ alignItems: 'center', gap: 12 }}>
            <Icone nome="alert" width={16} height={16} />
            <span style={{ flex: 1, minWidth: 0 }}><b>O cliente cancelou este pedido.</b><br /><span className="hint">Não precisa mais fazer. Conclua para ele sair da fila.</span></span>
            <button type="button" className="btn btn-primary" onClick={() => void vm.concluir()}><Icone nome="check" width={16} height={16} />Concluir</button>
          </div>
        )}

        {/* os passos do pedido do DP: o cliente vê só o último marcado */}
        {vm.passos.length > 0 && (
          <div className="chip-row" style={{ margin: 0 }}>
            <span className="chip-lbl">Passos (o cliente vê o último marcado)</span>
            {vm.passos.map((p, i) => (
              <button key={p.nome} type="button" className={'chip-f' + (p.feito ? ' on' : '')} aria-pressed={p.feito}
                title={p.feito ? 'Desmarcar este passo e os seguintes' : 'Marcar este passo (e os anteriores)'}
                onClick={() => void vm.marcarPasso(p.nome, !p.feito)}>{i + 1}. {p.nome}</button>
            ))}
          </div>
        )}

        {/* a admissão no sistema de folha (RH NET) */}
        {folha && (
          <div className="registro-busca" style={{ alignItems: 'center', gap: 12 }}>
            <Icone nome="usuario" width={16} height={16} />
            <span style={{ flex: 1, minWidth: 0 }}><b>Sistema de folha (RH NET)</b> <span className={'badge badge-' + folha.tom}>{folha.rotulo}</span><br /><span className="hint">{folha.texto}</span>
              {folha.pendencias && <><br /><span className="hint registro-dica-erro"><b>O RH NET não liberou.</b> Falta: {folha.pendencias.replace(/[.\s]+$/, '')}. Complete no RH NET e libere de novo.</span></>}</span>
            {folha.podeApagar && <button type="button" className="btn btn-outline" disabled={folha.apagando} onClick={() => void vm.apagarNaFolha()}>{folha.apagando ? 'Excluindo…' : 'Excluir no RH NET'}</button>}
            {folha.podeLiberar && <button type="button" className="btn btn-primary" disabled={folha.liberando} onClick={() => void vm.liberarNaFolha()}>{folha.liberando ? 'Liberando…' : 'Liberar para a folha'}</button>}
          </div>
        )}

        <ConversaDaSolicitacao mensagens={c.mensagens} empresa={c.empresa} pedido={pedidoLegivel(c) ?? undefined} />

        {c.avaliacao && (
          <p className="hint">Avaliação do cliente: <b>{vm.estrelas(c.avaliacao.nota)}</b> {c.avaliacao.nota} de 5 ({vm.rotuloDaNota(c.avaliacao.nota)}) em {dataEHora(c.avaliacao.em)}{c.avaliacao.comentario && <> · “{c.avaliacao.comentario}”</>}</p>
        )}

        <div className="area-resposta">
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="setor-resposta">Resposta ao cliente</label>
            <textarea id="setor-resposta" rows={3} value={vm.resposta} onChange={e => vm.setResposta(e.target.value)} disabled={vm.enviando} />
          </div>
          {vm.anexo && (
            <div className="registro-busca nf-escolhido">
              <Icone nome="clipe" width={16} height={16} />
              <span style={{ flex: 1, minWidth: 0 }}>{vm.anexo.name} <span className="hint">· {ac.tamanhoLegivel(vm.anexo.size)} · vai para Documentos › Do escritório</span></span>
              <MenuSuspenso rotulo={'Área: ' + (vm.areas.find(a => a.valor === vm.area)?.rotulo ?? '')} className="btn btn-outline" direita
                itens={vm.areas.map(a => ({ rotulo: a.rotulo, marcado: a.valor === vm.area, onClick: () => vm.setArea(a.valor) }))} />
              <button type="button" className="janela-x" onClick={vm.tirarAnexo} disabled={vm.enviando} aria-label={'Tirar o arquivo ' + vm.anexo.name} title="Tirar o arquivo"><Icone nome="x" width={16} height={16} /></button>
            </div>
          )}
          {and.fase === 'enviando' && <p className="hint" role="status"><span className="btn-spinner" aria-hidden="true" /> {and.texto}</p>}
          {and.fase === 'erro' && <p className="hint registro-dica-erro" role="alert">{and.texto}</p>}
          <div className="area-resposta-botoes">
            <input ref={arquivoRef} type="file" hidden onChange={e => { vm.escolherAnexo(e.target.files?.[0] ?? null); e.target.value = ''; }} />
            <button type="button" className="btn btn-outline area-esquerda" disabled={vm.enviando} onClick={() => arquivoRef.current?.click()}>
              <Icone nome="clipe" width={16} height={16} />{vm.anexo ? 'Trocar arquivo' : 'Anexar arquivo'}
            </button>
            <button type="button" className="btn" disabled={!vm.podeResponder} onClick={() => void vm.responder()}><Icone nome="aviao" width={16} height={16} />Responder</button>
            <button type="button" className="btn btn-primary" disabled={!vm.podeResponder} onClick={() => void vm.responder(true)}>
              {vm.enviando ? <span className="btn-spinner" aria-hidden="true" /> : <Icone nome="check" width={16} height={16} />}Responder e concluir
            </button>
          </div>
        </div>
      </div>
    </JanelaGrande>
  );
}

/** A distribuição de lucro: o que o cliente preencheu, em dados (30/12/2026: "isso nao e um pdf, a distribuicao de lucro"). */
function Distribuicao({ d }: { d: NonNullable<ReturnType<typeof useArquivoAberto>['distribuicao']> }) {
  if (d.naoTeve) return <p>O cliente marcou que não teve distribuição no mês.</p>;
  return (
    <div className="table-wrap">
      <table className="table-compact setor-distribuicao">
        <thead><tr><th>Data</th><th>Banco</th><th className="num">Valor</th></tr></thead>
        <tbody>
          {d.lancamentos.map((l, i) => (
            <tr key={i}><td>{l.data}</td><td><span className="setor-banco"><LogoBanco banco={lcdpr.marcaDaConta(l.banco)} cor />{l.banco}</span></td><td className="num">R$ {l.valor}</td></tr>
          ))}
          {d.lancamentos.length > 1 && <tr><td colSpan={2}><b>Total</b></td><td className="num"><b>R$ {d.total}</b></td></tr>}
        </tbody>
      </table>
    </div>
  );
}

const reais = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** A destinação das notas de entrada: o que o cliente marcou em cada nota, com o valor e os itens. */
function Destinos({ d }: { d: NonNullable<ReturnType<typeof useArquivoAberto>['destinos']> }) {
  const totais = ac.DESTINOS_DA_NOTA.map(x => ({ rotulo: x.rotulo, valor: d.linhas.filter(l => l.destino === x.rotulo).reduce((s, l) => s + l.valor, 0) })).filter(t => t.valor > 0);
  // o que o cliente não recebeu, à parte dos destinos (30/12/2026: "coloca algo de nao recebi tambem")
  const naoVeio = d.linhas.filter(l => l.destino === ac.ROTULO_NAO_RECEBIDA);
  return (
    <>
      <p className="hint">{d.prontas} de {d.notas} {d.notas === 1 ? 'nota' : 'notas'} com destino{totais.map(t => ' · ' + t.rotulo + ' R$ ' + reais(t.valor)).join('')}</p>
      {naoVeio.length > 0 && <p><b>Não recebida R$ {reais(naoVeio.reduce((s, l) => s + l.valor, 0))}</b> · o cliente diz que não chegou, não lançar como entrada</p>}
      <div className="table-wrap">
        <table className="table-compact setor-destinos">
          <thead><tr><th>Nota</th><th>Fornecedor</th><th>Destino</th><th>Itens</th><th className="num">Valor</th></tr></thead>
          <tbody>
            {d.linhas.map((l, i) => (
              <tr key={i}><td>{l.numero}<br /><span className="hint">{l.data.split('-').reverse().join('/')}</span></td><td>{l.fornecedor}</td><td><b style={l.destino === ac.ROTULO_NAO_RECEBIDA ? { color: 'var(--warn)' } : undefined}>{l.destino}</b></td><td>{l.itens || 'A nota toda'}</td><td className="num">R$ {reais(l.valor)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** O arquivo recebido: a janela de arquivo da Área do Cliente (o PDF em páginas), com o Aprovar e o Recusar no alto. */
export function JanelaDoArquivoRecebido({ vm, soVer }: { vm: ReturnType<typeof useArquivoAberto>; /** o documento é de outro setor: quem confere é ele */ soVer?: string }) {
  const r = vm.aberto!, p = vm.previa;
  const decisao = r.recusa ? <span className="badge badge-bad" title={r.recusa.motivo}>Recusado</span>
    : r.aprovado ? <span className="badge badge-ok" title={r.aprovado.por ? 'Aprovado por ' + r.aprovado.por : undefined}>Aprovado</span>
    : soVer ? <span className="hint" style={{ margin: 0 }}>{soVer}</span>
    : <>
        <button type="button" className="btn" disabled={vm.aprovando} onClick={() => void vm.aprovar()}><Icone nome="check" width={16} height={16} />{vm.aprovando ? 'Aprovando…' : 'Aprovar'}</button>
        <button type="button" className="btn btn-danger" onClick={vm.recusa.abrir}>Recusar</button>
      </>;
  return (
    <>
      {p?.estado === 'pronto' && p.arquivo ? (
        <JanelaDoArquivo arquivo={p.arquivo} sub={vm.sub(r)} acoes={decisao} onBaixar={vm.baixar} onFechar={vm.fechar} onAnterior={vm.anterior} onProximo={vm.proximo} posicao={vm.posicao} />
      ) : (
        <JanelaPequena titulo={vm.oQueE(r).titulo} sub={vm.sub(r)} onFechar={vm.fechar}
          rodape={<>
            {(vm.anterior || vm.proximo) && <span className="area-esquerda" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
              <button type="button" className="btn btn-outline" disabled={!vm.anterior} onClick={vm.anterior} aria-label="Arquivo anterior"><Icone nome="chevronLeft" width={16} height={16} /></button>
              <span className="hint" style={{ margin: 0 }}>{vm.posicao}</span>
              <button type="button" className="btn btn-outline" disabled={!vm.proximo} onClick={vm.proximo} aria-label="Próximo arquivo"><Icone nome="chevronRight" width={16} height={16} /></button>
            </span>}
            {decisao}<button type="button" className="btn btn-outline" onClick={vm.fechar}>Fechar</button>
          </>}>
          {vm.distribuicao ? <Distribuicao d={vm.distribuicao} />
            : vm.destinos ? <Destinos d={vm.destinos} />
            : vm.teste ? <p className="hint">Nos dados de teste não há arquivo de verdade para abrir. O Aprovar e o Recusar funcionam, só nesta tela.</p>
            : !p || p.estado === 'buscando' ? <p className="hint" role="status"><span className="btn-spinner" aria-hidden="true" /> {p?.texto || 'Buscando o arquivo no Drive…'}</p>
            : <p className="hint registro-dica-erro" role="alert">{p.texto}</p>}
          {r.recusa && <p className="hint">Recusado: {r.recusa.motivo}</p>}
        </JanelaPequena>
      )}
      {vm.recusa.aberta && (
        <JanelaPequena titulo="Recusar o arquivo" sub={r.codigo + ' · ' + r.empresa + ' · ' + vm.oQueE(r).titulo} onFechar={vm.recusa.fechar}
          rodape={<>
            <button type="button" className="btn btn-danger" onClick={() => void vm.recusa.confirmar()} disabled={vm.recusa.gravando}>{vm.recusa.gravando ? 'Recusando…' : 'Recusar'}</button>
            <button type="button" className="btn btn-outline" onClick={vm.recusa.fechar} disabled={vm.recusa.gravando}>Cancelar</button>
          </>}>
          <p className="hint">O cliente vê o motivo na Área do Cliente, e o aviso “Falta enviar” volta para ele.</p>
          <div className="chip-row">
            {vm.recusa.prontos.map(m => <button key={m} type="button" className={'chip-f' + (vm.recusa.motivo === m ? ' on' : '')} onClick={() => vm.recusa.setMotivo(m)}>{m}</button>)}
          </div>
          <div className="field">
            <label htmlFor="setor-recusa-motivo">Motivo</label>
            <textarea id="setor-recusa-motivo" rows={3} maxLength={300} value={vm.recusa.motivo} onChange={e => vm.recusa.setMotivo(e.target.value)} placeholder="Escreva o motivo ou escolha um acima" />
          </div>
          {vm.recusa.erro && <p className="hint registro-dica-erro" role="alert">{vm.recusa.erro}</p>}
        </JanelaPequena>
      )}
    </>
  );
}

/** Os impostos: solta os PDFs, a empresa sai do CNPJ de cada um, e a guia vai para o cliente e para o Drive. */
function EnviarImpostos({ vm }: { vm: ReturnType<typeof useEnviarDoSetor> }) {
  const v = vm.impostos;
  return (
    <>
      {/* fora do .field: a regra do .field label deforma o quadro de escolher arquivos */}
      <CampoArquivo aceitar=".pdf" multiplo onEscolherVarios={fs => v.escolher(fs)} desabilitado={vm.ocupado} />
      {!v.lista.length && <p className="hint">Solte as guias em PDF (DAS, DARF, DAE, DAM), de uma ou de várias empresas. Cada uma vai para o cliente dela, em Minhas guias, e para a pasta do imposto no Drive.</p>}
      {v.lista.length > 0 && (
        <ul className="ent-linhas setor-impostos">
          {v.lista.map(x => (
            <li key={x.nome + x.arquivo.size}>
              <IconeDeArquivo formato="PDF" tamanho={20} />
              <div className="setor-imposto">
                <b title={x.nome}>{x.nome}</b>
                {x.problema ? <span className="fraco registro-dica-erro">{x.problema}</span>
                  : x.lendo ? <span className="fraco">Lendo a guia…</span>
                    : x.enviado ? <span className="fraco">{[x.empresa && x.empresa.codigo + ' · ' + x.empresa.nome, x.aviso || x.guia, x.conferir].filter(Boolean).join(' · ')}</span>
                      : <>
                          {x.guia && <span className="fraco">{x.guia}</span>}
                          {x.subindo ? <span className="fraco">{x.empresa?.codigo} · {x.empresa?.nome}</span>
                            : <BuscaDeEmpresa empresas={v.empresas} escolhida={x.empresa} onEscolher={e => v.setEmpresa(x.arquivo, e)} />}
                          {x.erro && <span className="fraco registro-dica-erro" role="alert">{x.erro}</span>}
                        </>}
              </div>
              {x.enviado ? <Selo tom={x.aviso || x.conferir ? 'aviso' : 'ok'}>{x.aviso ? 'Só no Drive' : x.conferir ? 'Confira' : 'Enviado'}</Selo>
                : x.subindo ? <span className="btn-spinner" role="status" aria-label="Enviando" />
                  : <button type="button" className="janela-x" aria-label={'Tirar ' + x.nome} title="Tirar" disabled={vm.ocupado} onClick={() => v.tirar(x.arquivo)}><Icone nome="x" width={16} height={16} /></button>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Enviar ao cliente: os arquivos, a empresa e a área. */
export function JanelaDeEnviar({ vm: v }: { vm: ReturnType<typeof useEnviarDoSetor> }) {
  const a = v.andamento;
  const pronto = v.enviadosAgora.length > 0 && !v.ocupado && !v.arquivos.length;
  return (
    <JanelaPequena titulo="Enviar ao cliente" sub={v.teste ? 'No teste, o arquivo não sai desta tela.' : v.oQue === 'impostos' ? 'O cliente vê em Minhas guias.' : 'O cliente vê em Documentos › Do escritório, em até 30 minutos.'} onFechar={v.fechar}
      rodape={v.oQue === 'impostos' ? <>
        {v.impostos.lista.length > 0 && !v.impostos.faltam
          ? <><button type="button" className="btn btn-primary" onClick={v.fechar}>Pronto</button><button type="button" className="btn btn-outline" onClick={v.impostos.outro}>Enviar outros</button></>
          : <><button type="button" className="btn btn-primary" onClick={() => void v.impostos.enviar()} disabled={!v.impostos.pode}>{v.ocupado ? 'Enviando…' : v.impostos.faltam > 1 ? 'Enviar ' + v.impostos.faltam : 'Enviar'}</button>
              <button type="button" className="btn btn-outline" onClick={v.fechar} disabled={v.ocupado}>Cancelar</button></>}
      </> : pronto ? <>
        <button type="button" className="btn btn-primary" onClick={v.fechar}>Pronto</button>
        <button type="button" className="btn btn-outline" onClick={v.outro}>Enviar outro</button>
      </> : <>
        <button type="button" className="btn btn-primary" onClick={() => void v.confirmar()} disabled={!v.pode}>{v.ocupado ? 'Enviando…' : 'Enviar'}</button>
        <button type="button" className="btn btn-outline" onClick={v.fechar} disabled={v.ocupado}>Cancelar</button>
      </>}>
      <Segmentado valor={v.oQue} onMudar={v.setOQue} opcoes={[{ valor: 'impostos', rotulo: 'Impostos' }, { valor: 'documento', rotulo: 'Outro documento' }]} />
      {v.oQue === 'impostos' ? <EnviarImpostos vm={v} /> : pronto ? (
        <Vazio compacto icone="checkCircle" titulo={v.enviadosAgora.length === 1 ? 'Enviado' : v.enviadosAgora.length + ' arquivos enviados'}
          texto={(v.enviadosAgora.length === 1 ? '“' + v.enviadosAgora[0] + '”' : v.enviadosAgora.join(', ')) + ', na Área do Cliente da ' + (v.empresa?.nome ?? 'empresa') + ', em Documentos › Do escritório.'} />
      ) : <>
        {/* fora do .field: a regra do .field label deforma o quadro de escolher arquivos */}
        <div>
          <span className="field-rotulo">Arquivos</span>
          <CampoArquivo aceitar="*" multiplo onEscolherVarios={fs => v.escolher(fs)} desabilitado={v.ocupado} />
          {v.arquivos.length > 0 && (
            <ul className="ent-linhas" style={{ marginTop: 8 }}>
              {v.arquivos.map(f => (
                <li key={f.nome + f.arquivo.size}>
                  <IconeDeArquivo formato={formatoPeloNome(f.nome)} tamanho={20} />
                  <div><b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.nome}</b><span className="fraco">{f.tamanho}{f.erro ? ' · ' + f.erro : ''}</span></div>
                  <button type="button" className="janela-x" aria-label={'Tirar ' + f.nome} title="Tirar" disabled={v.ocupado} onClick={() => v.tirar(f.arquivo)}><Icone nome="x" width={16} height={16} /></button>
                </li>
              ))}
            </ul>
          )}
          <p className="hint" style={{ marginTop: 6 }}>Pode escolher vários. Até 5 MB cada. Holerite não vai por aqui.</p>
        </div>
        <div className="field">
          <span className="field-rotulo">Empresa</span>
          <BuscaDeEmpresa empresas={v.empresas} escolhida={v.empresa} onEscolher={v.setEmpresa} />
          <small className="hint">{v.adivinhado ? 'Preenchido pelo arquivo: ' + v.adivinhado + '. Confira antes de enviar.' : 'Vem sozinha pelo arquivo, quando dá. Só as empresas com acesso à Área do Cliente.'}</small>
        </div>
        <div className="field">
          <span className="field-rotulo">Área</span>
          <Segmentado valor={v.area} onMudar={v.setArea} opcoes={v.areas.map(x => ({ valor: x.valor, rotulo: x.rotulo }))} />
        </div>
        {a.fase === 'enviando' && <p className="hint" role="status">{v.vez ? v.vez + ' · ' : ''}{a.texto}</p>}
        {a.fase === 'erro' && <p className="hint registro-dica-erro" role="alert">{a.texto}</p>}
      </>}
    </JanelaPequena>
  );
}
