// Solicitações, no menu do alto (30/12/2026: "Tanto para o rh quanto para recalculos, seria interessante ter esse historico, pode colocar
// no menu superior"; antes, uma aba do RH): cada pedido com as três etapas; tocar abre o que foi pedido, a resposta e o cancelar.
import { Icone } from '@nads/ui';
import { Avatar } from '../partes/Avatar';
import { ListaDoQuadro, Quadro } from '../partes/Quadro';
import { Vazio } from '../partes/Vazio';
import type { DaCasca } from './useAreaCliente';
import { useSolicitacoes } from './useSolicitacoes';
import './pedidosFeitos.css';

const dia = (iso: string) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '');

export function Solicitacoes(props: DaCasca) {
  const vm = useSolicitacoes(props);
  if (!vm.pedidos.length) return <><h1 className="sr-only">Solicitações</h1><Quadro className="largo"><Vazio icone="caixaEntrada" titulo="Nenhuma solicitação ainda" texto="Os documentos que você enviar, a admissão, as férias e o recálculo de guia aparecem aqui." /></Quadro></>;
  return (
    <>
      <h1 className="sr-only">Solicitações</h1>
      <Quadro className="largo cli-so">
        <ListaDoQuadro>
          {vm.pedidos.map(p => {
            const ligado = vm.aberto === p.id;
            const setor = p.assunto === 'rh' ? 'DP' : 'escritório';
            return (
              <li key={p.id} className={'cli-so-item' + (p.cancelada ? ' cancelada' : '')}>
                <button type="button" className="cli-so-linha" aria-expanded={ligado} onClick={() => vm.abrir(p.id)}>
                  {p.assunto === 'rh' ? <Avatar nome={p.quem} tamanho={42} /> : <span className="cli-so-ico" aria-hidden="true"><Icone nome={p.assunto === 'envio' ? 'upload' : 'repeat'} width={19} height={19} /></span>}
                  <span className="cli-so-quem"><b>{p.quem}</b><small>{p.oQue}</small></span>
                  {p.cancelada ? <span className="cli-so-etapas so-uma"><span className="cli-so-cancelada">Cancelada</span></span> : (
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
                    <dl>
                      <div><dt>{p.assunto === 'envio' ? 'Enviado em' : 'Pedido em'}</dt><dd>{dia(p.pedidoEm)}</dd></div>
                      {p.dados.map((d, i) => <div key={i}><dt>{d.rotulo}</dt><dd>{d.valor}</dd></div>)}
                    </dl>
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
