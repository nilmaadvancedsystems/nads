// Conferir a fileira (23/12/2026), em pé na frente da estante, com o celular numa mão: a lista dela vira a conferência. Ler o
// QR ou tocar na linha marca a caixa que está ali. Conferir não grava nada; só o "Mudar para esta fileira" e o "Devolver".
import { arquivoFisico as af } from '@nads/core';
import { Icone, useRetorno } from '@nads/ui';
import { useState, type ReactNode } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import { LEITURA_FALHOU, ondeConsta, type VmDaConferencia } from '../useConferencia';
import { LerQrCode } from './LerQrCode';
import { CoisasFora, Empresa, TextoDoRetirado } from './pecas';
import { seguirNaFila } from './pecasDoLote';
import '../conferencia.css';

export function Conferencia({ vm }: { vm: ArquivoNovo }) {
  return vm.conferencia && <Conferindo vm={vm} c={vm.conferencia} />;
}

function Conferindo({ vm, c }: { vm: ArquivoNovo; c: VmDaConferencia }) {
  const [camera, setCamera] = useState(false);
  /** voltou do Terminar: o botão tocado sumiu, e o foco vai para o Terminar */
  const [voltou, setVoltou] = useState(false);
  const { resultado, terminada } = c;
  // a ordem não muda ao marcar: a linha não foge do dedo
  const linhas = af.linhasDoLugar(vm.caixas, c.lugar, vm.agora);
  const { mostrar } = af.resumoDaLista(linhas);
  const detalhe = (l: af.LinhaDaCaixa) => [mostrar.caixa && 'Caixa ' + l.numero, mostrar.ano && l.caixa.ano, mostrar.tipo && l.caixa.tipo].filter(Boolean).join(' · ');

  // as chaves são de propósito: o Fechar é outro botão, e o foco vai para ele. O Continuar fica onde estava o Terminar: o
  // toque dobrado cai nele, e não no Fechar, que perde as marcas
  const botoes = terminada
    ? <>
      <button key="fechar" type="button" className="btn btn-primary" autoFocus onClick={c.fechar}>Fechar</button>
      {resultado.faltando.length > 0 && <button key="continuar" type="button" className="btn btn-outline" onClick={() => { setVoltou(true); c.continuar(); }}>Continuar conferindo</button>}
    </>
    : <>
      {vm.temCamera && <button key="ler" type="button" className="btn btn-primary" onClick={() => setCamera(true)}><Icone nome="qrCode" width={16} height={16} />Ler QR code</button>}
      <button key="terminar" type="button" className={'btn ' + (vm.temCamera || !c.temMarcas ? 'btn-outline' : 'btn-primary')} autoFocus={voltou} onClick={c.terminar}>Terminar</button>
    </>;
  // com a câmera aberta, quem fala é ela
  const dito = !terminada && (
    <p className={'afn-conf-dito' + (c.ultima ? '' : ' fraco')} role={camera ? undefined : 'status'}>
      {(vm.erro && c.ultimaSemCaixa ? LEITURA_FALHOU : c.ultima) || (vm.temCamera ? 'Leia o QR code ou toque na caixa que está na fileira.' : 'Marque as caixas que estão na fileira.')}
    </p>
  );

  return (
    <div className={vm.estreita ? 'afn-conf-com-pe' : undefined}>
      <section className="card dp-lista">
        <div className="dp-lista-topo">
          <h3 className="dp-titulo" aria-live={terminada ? 'polite' : undefined}>{(terminada && af.fraseDoFimDaConferencia(resultado)) || resultado.frases[0]}</h3>
          {!vm.estreita && <><span className="tarefas-barra-espaco" />{botoes}</>}
        </div>
        {!vm.estreita && dito}
        {terminada ? (
          resultado.faltando.length > 0 && (
            <ul className="afn-conf-linhas" aria-label="As que faltaram">
              {linhas.filter(l => resultado.faltando.some(f => f.id === l.id)).map(l => <li key={l.id}><div className="afn-conf-item"><span className="afn-conf-texto"><Nome l={l} detalhe={detalhe(l)} /></span></div></li>)}
            </ul>
          )
        ) : (
          <>
            <AMais vm={vm} c={c} />
            {linhas.length > 0 && (
              <ul className="afn-conf-linhas" aria-label="As caixas da fileira">
                {linhas.map(l => {
                  const lida = c.lidos.has(l.id);
                  const levada = l.fora.filter(x => x.alvo.envelope === null);
                  return (
                    <Linha key={l.id} c={c} id={l.id} acao={lida && levada.length > 0 && <CoisasFora vm={vm} fora={levada} soBotao />}>
                      <Nome l={l} detalhe={detalhe(l)} />
                      {levada.map(x => <TextoDoRetirado key={x.chave} texto={'Consta retirada ' + af.comQuem(x.retirada, x.dias)} dias={x.dias} atrasada={x.atrasada} />)}
                    </Linha>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </section>
      {vm.estreita && <div className="afn-pe afn-conf-pe">{dito}{botoes}</div>}
      {camera && !terminada && <LerQrCode vm={vm} pausada={false} continuo aoLer={c.ler} aoFechar={() => setCamera(false)} />}
    </div>
  );
}

function Nome({ l, detalhe }: { l: af.LinhaDaCaixa; detalhe: string }) {
  return <><span><Empresa codigo={l.caixa.codigo} nome={l.caixa.nome} /></span>{detalhe && <span className="fraco">{detalhe}</span>}</>;
}

/** A linha inteira é o alvo do dedo; o botão da linha fica fora dele. */
function Linha({ c, id, acao, children }: { c: VmDaConferencia; id: string; acao?: ReactNode; children: ReactNode }) {
  const lida = c.lidos.has(id);
  return (
    <li className={lida ? 'afn-conf-lida' : undefined}>
      <label className="afn-conf-item">
        <input type="checkbox" checked={lida} onChange={() => c.marcar(id)} />
        <span className="afn-conf-texto">{children}</span>
      </label>
      {acao && <div className="afn-conf-acao">{acao}</div>}
    </li>
  );
}

/** O que foi lido ali e o sistema diz que não é dali. Desmarcar tira a linha. */
function AMais({ vm, c }: { vm: ArquivoNovo; c: VmDaConferencia }) {
  const { toast } = useRetorno();
  const { deOutroLugar, sairam, desconhecidas } = c.resultado;
  if (!deOutroLugar.length && !sairam.length && !desconhecidas.length) return null;

  async function mudarParaCa(caixa: af.Caixa) {
    const r = await vm.lote.mover([caixa.id], c.lugar);
    if (r.problema) return;
    const naoFoi = r.itens.find(i => !i.feito);
    if (naoFoi) toast(naoFoi.motivo || 'Não deu para mudar a caixa.');
    else if (!r.aviso) toast('Caixa mudada para esta fileira.' + (caixa.local.trim() ? ' A etiqueta dela ainda traz o lugar antigo.' : ''));
  }
  const nome = (caixa: af.Caixa) => {
    const l = af.linhaDaCaixa(caixa, vm.agora);
    return <Nome l={l} detalhe={'Caixa ' + l.numero + ' · ' + caixa.ano + ' · ' + caixa.tipo} />;
  };
  return (
    <ul className="afn-conf-linhas afn-conf-a-mais" aria-label="As que não são desta fileira">
      {deOutroLugar.map(({ caixa, lugar }) => (
        <Linha key={caixa.id} c={c} id={caixa.id} acao={
          <button type="button" className="btn btn-outline btn-sm" data-segue disabled={vm.ocupado} aria-label={'Mudar para esta fileira: ' + caixa.codigo + ' ' + caixa.nome}
            onClick={e => void seguirNaFila(e.currentTarget, () => mudarParaCa(caixa))}>Mudar para esta fileira</button>
        }>
          {nome(caixa)}
          <strong>{'Consta ' + ondeConsta(caixa, lugar)}</strong>
        </Linha>
      ))}
      {sairam.map(({ caixa, como }) => <Linha key={caixa.id} c={c} id={caixa.id}>{nome(caixa)}<strong>{'Consta como ' + como}</strong></Linha>)}
      {desconhecidas.map(id => (
        <Linha key={id} c={c} id={id}>
          <span>{id}</span>
          <strong>{vm.erro ? LEITURA_FALHOU : 'Não está na lista. Ela pode ter sido excluída.'}</strong>
        </Linha>
      ))}
    </ul>
  );
}
