// RH › Solicitações (29/12/2026: "deixa uma aba para ver essas solicitacoes, se foi atendida ou vista pelo dp"): cada pedido de
// admissão, férias ou demissão com as três etapas; tocar abre o que foi pedido e a resposta do DP.
import { Icone } from '@nads/ui';
import { useState } from 'react';
import { ETAPAS_DO_PEDIDO, type PedidoDoRh } from '../dados/pedidosDoRh';
import { Avatar } from './Avatar';
import { ListaDoQuadro, Quadro } from './Quadro';
import { Vazio } from './Vazio';
import './solicitacoesDoRh.css';

const dia = (iso: string) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '');

export function SolicitacoesDoRh({ pedidos }: { pedidos: PedidoDoRh[] }) {
  const [aberto, setAberto] = useState('');
  if (!pedidos.length) return <Quadro className="largo"><Vazio icone="caixaEntrada" titulo="Nenhuma solicitação ainda" texto="A admissão e as férias que você pedir aparecem aqui, e você vê quando o DP viu e quando atendeu." /></Quadro>;
  return (
    <Quadro className="largo cli-so">
      <ListaDoQuadro>
        {pedidos.map(p => {
          const ligado = aberto === p.id;
          return (
            <li key={p.id} className="cli-so-item">
              <button type="button" className="cli-so-linha" aria-expanded={ligado} onClick={() => setAberto(ligado ? '' : p.id)}>
                <Avatar nome={p.quem} tamanho={42} />
                <span className="cli-so-quem"><b>{p.quem}</b><small>{p.oQue}</small></span>
                <span className="cli-so-etapas" aria-label={'Situação: ' + ETAPAS_DO_PEDIDO[p.etapa] + (p.nota ? '. ' + p.nota : '')}>
                  {ETAPAS_DO_PEDIDO.map((e, i) => (
                    <span key={e} aria-hidden="true" className={(i <= p.etapa ? 'feita' : '') + (i === p.etapa ? ' atual' : '')}><i>{i <= p.etapa && <Icone nome="check" width={12} height={12} />}</i>{e}</span>
                  ))}
                </span>
                <span className="cli-so-nota">{p.nota || 'Tudo certo'}</span>
                <Icone nome="chevronDown" width={17} height={17} className="cli-so-seta" />
              </button>
              {ligado && (
                <div className="cli-so-dentro">
                  {p.respostas.map((r, i) => <blockquote key={i}><p>{r.texto}</p><small>{(r.autor === 'Escritório' ? 'DP' : r.autor + ', do DP') + ' · ' + dia(r.em)}</small></blockquote>)}
                  <dl>
                    <div><dt>Pedido em</dt><dd>{dia(p.pedidoEm)}</dd></div>
                    {p.dados.map(d => <div key={d.rotulo}><dt>{d.rotulo}</dt><dd>{d.valor}</dd></div>)}
                  </dl>
                </div>
              )}
            </li>
          );
        })}
      </ListaDoQuadro>
    </Quadro>
  );
}
