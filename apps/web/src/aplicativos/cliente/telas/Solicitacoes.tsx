// Solicitações, no menu do alto (30/12/2026: "Tanto para o rh quanto para recalculos, seria interessante ter esse historico, pode colocar
// no menu superior"; antes, uma aba do RH): cada pedido com as três etapas; tocar abre o que foi pedido, a resposta e o cancelar.
import { Icone } from '@nads/ui';
import { useState } from 'react';
import { Avatar } from '../partes/Avatar';
import { JanelaDeDocumentos } from '../partes/JanelaDeDocumentos';
import { ListaDoQuadro, Quadro } from '../partes/Quadro';
import { Vazio } from '../partes/Vazio';
import { useJanelaDeEnvio, useJanelaDeEnvioDoTipo } from './JanelaDeEnvio';
import type { DaCasca } from './useAreaCliente';
import { useSolicitacoes } from './useSolicitacoes';
import './pedidosFeitos.css';

const dia = (iso: string) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '');

export function Solicitacoes(props: DaCasca) {
  const vm = useSolicitacoes(props);
  // mandar de novo o recusado: o da relação volta ao checklist do mês dele; o outro, à janela já no tipo
  const [competencia, setCompetencia] = useState(''), [item, setItem] = useState('');
  const enviar = useJanelaDeEnvio(props), enviarDoTipo = useJanelaDeEnvioDoTipo(props);
  const { relacao, envios, chamados } = props.area;
  const mandarDeNovo = (r: NonNullable<(typeof vm.pedidos)[number]['recusado']>) => { if (r.competencia && relacao) { setItem(r.item); setCompetencia(r.competencia); } else enviarDoTipo(r.tipo, r.prefixo || undefined); };
  if (!vm.pedidos.length) return <><h1 className="sr-only">Solicitações</h1><Quadro className="largo"><Vazio icone="caixaEntrada" titulo="Nenhuma solicitação ainda" texto="Os documentos que você enviar, a admissão, as férias e o recálculo de guia aparecem aqui." /></Quadro></>;
  return (
    <>
      <h1 className="sr-only">Solicitações</h1>
      {competencia && relacao && <JanelaDeDocumentos token={props.token} codigo={props.area.resumo?.empresas[0]?.codigo} relacao={relacao} envios={envios} chamados={chamados} hoje={props.hoje} competencia={competencia} abrirNo={item} mudarCompetencia={setCompetencia}
        fechar={() => setCompetencia('')} outro={() => { setCompetencia(''); enviar(); }} />}
      <Quadro className="largo cli-so">
        <ListaDoQuadro>
          {vm.pedidos.map(p => {
            const ligado = vm.aberto === p.id;
            const setor = p.assunto === 'rh' ? 'DP' : 'escritório';
            return (
              <li key={p.id} className={'cli-so-item' + (p.cancelada ? ' cancelada' : '')}>
                <button type="button" className="cli-so-linha" aria-expanded={ligado} onClick={() => vm.abrir(p.id)}>
                  {p.assunto === 'rh' ? <Avatar nome={p.quem} tamanho={42} /> : <span className="cli-so-ico" aria-hidden="true"><Icone nome={p.assunto === 'recusado' ? 'fileText' : p.assunto === 'envio' ? 'upload' : 'repeat'} width={19} height={19} /></span>}
                  <span className="cli-so-quem"><b>{p.quem}</b><small>{p.oQue}</small></span>
                  {p.cancelada || p.recusado ? <span className="cli-so-etapas so-uma"><span className={'cli-so-cancelada' + (p.recusado && !p.recusado.reenviado ? ' recusada' : '')}>{p.recusado ? 'Recusado' : 'Cancelada'}</span></span> : (
                    <span className="cli-so-etapas" aria-label={'Situação: ' + p.etapas[p.etapa] + (p.nota ? '. ' + p.nota : '')}>
                      {p.etapas.map((e, i) => (
                        <span key={e} aria-hidden="true" className={(i <= p.etapa ? 'feita' : '') + (i === p.etapa ? ' atual' : '')}><i>{i <= p.etapa && <Icone nome="check" width={12} height={12} />}</i>{e}</span>
                      ))}
                    </span>
                  )}
                  <span className="cli-so-nota">{p.cancelada ? '' : p.nota || 'Tudo certo'}</span>
                  <Icone nome="chevronDown" width={17} height={17} className="cli-so-seta" />
                </button>
                {ligado && (
                  <div className="cli-so-dentro">
                    {p.respostas.map((r, i) => <blockquote key={i}><p>{r.texto}</p><small>{(r.autor === 'Escritório' ? (p.assunto === 'rh' ? 'DP' : 'Escritório') : r.autor + ', do ' + setor) + ' · ' + dia(r.em)}</small></blockquote>)}
                    {!p.recusado && <dl>
                      <div><dt>{p.assunto === 'envio' ? 'Enviado em' : 'Pedido em'}</dt><dd>{dia(p.pedidoEm)}</dd></div>
                      {p.dados.map((d, i) => <div key={i}><dt>{d.rotulo}</dt><dd>{d.valor}</dd></div>)}
                    </dl>}
                    {p.recusado && !p.recusado.reenviado && <button type="button" className="cli-q-pilula pequena cli-so-cancelar" onClick={() => mandarDeNovo(p.recusado!)}>Enviar de novo</button>}
                    {p.podeCancelar && <button type="button" className="cli-q-pilula pequena cli-so-cancelar" disabled={vm.cancelando === p.id} onClick={() => void vm.cancelar(p.id)}>{vm.cancelando === p.id ? 'Cancelando…' : 'Cancelar solicitação'}</button>}
                  </div>
                )}
              </li>
            );
          })}
        </ListaDoQuadro>
      </Quadro>
    </>
  );
}
