// Uma linha da lista do LCDPR › Lançamentos. Separada da tela (10/12/2026, "o lcdpr trava toda vez que abro ele"): só se
// desenha de novo quando algo dela muda, e os menus da categoria e da conta só se enchem quando a pessoa vai abrir um (antes,
// cada linha levava todas as categorias e contas dentro, com o menu fechado).
import { Icone, SeletorLeve } from '@nads/ui';
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import type { useLancamentosLcdpr } from './useLancamentosLcdpr';

type Vm = ReturnType<typeof useLancamentosLcdpr>;
type Linha = Vm['linhas'][number];
type Acoes = Pick<Vm, 'abrir' | 'alternar' | 'escolherCategoria' | 'escolherConta' | 'verNota'>;

/** As ações das linhas: sempre as mesmas funções, e sempre com a tela de agora. */
export function useAcoesDaLinha(vm: Vm): Acoes {
  const agora = useRef(vm);
  useLayoutEffect(() => { agora.current = vm; });
  return useMemo<Acoes>(() => ({
    abrir: id => agora.current.abrir(id),
    alternar: id => agora.current.alternar(id),
    escolherCategoria: (id, categoria) => agora.current.escolherCategoria(id, categoria),
    escolherConta: (id, conta) => agora.current.escolherConta(id, conta),
    verNota: id => agora.current.verNota(id),
  }), []);
}

interface Props { l: Linha; varios: boolean; categorias: Vm['categorias']; contas: Vm['contas']; acoes: Acoes }

const mesmaLinha = (a: Linha, b: Linha) => (Object.keys(a) as (keyof Linha)[]).every(k => a[k] === b[k]);

export const LinhaDoLancamento = memo(function LinhaDoLancamento({ l, varios, categorias, contas, acoes }: Props) {
  const semCategoria = l.categoria ? '— sem categoria —' : '— nenhuma —';
  return (
    <tr className="linha-abre" tabIndex={0} title="Ver e corrigir o lançamento"
      onClick={() => acoes.abrir(l.id)} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) acoes.abrir(l.id); }}>
      <td className="lcdpr-marca" onClick={e => e.stopPropagation()}>
        <input type="checkbox" checked={l.selecionado} onChange={() => acoes.alternar(l.id)} aria-label={'Selecionar ' + l.fornecedor + ' ' + l.documento} />
      </td>
      <td>
        <span className="lcdpr-selos">
          <span className="badge badge-neutral">{l.origem}</span>
          {l.revisar ? <span className="badge badge-warn">REVISAR</span> : l.regra && <span className={l.regra.classe} title={'Classificado por: ' + l.regra.rotulo}>{l.regra.rotulo}</span>}
        </span>
      </td>
      <td onClick={e => e.stopPropagation()}>
        <SeletorLeve className={'select-compact lanc-sel' + (l.categoria ? ' preenchido' : '')} value={l.categoria} rotulo={l.categoria || semCategoria} aria-label={'Categoria de ' + l.fornecedor}
          onChange={e => acoes.escolherCategoria(l.id, e.target.value)}
          opcoes={() => <><option value="">{semCategoria}</option>{categorias.map(c => <option key={c} value={c}>{c}</option>)}</>} />
      </td>
      <td onClick={e => e.stopPropagation()}>
        <SeletorLeve className={'select-compact lanc-sel lcdpr-conta preenchido' + (l.contaFora ? ' fora' : '')} value={l.conta} rotulo={contas.find(c => c.valor === l.conta)?.rotulo || l.conta || '— escolher —'}
          aria-label={'Conta de pagamento de ' + l.fornecedor} title={l.contaFora ? 'A conta ' + l.conta + ' não está entre as contas de pagamento' : 'A Conta Credora da planilha'}
          onChange={e => acoes.escolherConta(l.id, e.target.value)}
          opcoes={() => <>{(l.contaFora || !l.conta) && <option value={l.conta}>{l.conta || '— escolher —'}</option>}{contas.map(c => <option key={c.valor} value={c.valor}>{c.rotulo}</option>)}</>} />
      </td>
      {varios && <td className="fraco">{l.mes}</td>}
      <td className={'num' + (l.pago ? '' : ' fraco')} title={l.pago || 'A data da nota: o pagamento ainda não foi marcado'}>{l.data}{l.pago && <div className="lcdpr-itens">pago</div>}</td>
      <td>
        <span className="lcdpr-fornecedor">
          <span className="lcdpr-corta" title={l.fornecedor}>{l.fornecedor}</span>
          {l.itens && <span className="lcdpr-itens" title={l.itens}>{l.itens}</span>}
        </span>
      </td>
      <td className="num">
        <span className="lcdpr-doc">
          {l.documento}
          {l.temNota && (
            <button type="button" className="btn btn-ghost lcdpr-ver-nota" title="Ver a nota (DANFE)" aria-label={'Ver a nota ' + l.documento}
              onClick={e => { e.stopPropagation(); acoes.verNota(l.id); }}>
              <Icone nome="fileSearch" />
            </button>
          )}
        </span>
      </td>
      <td className="num">{l.valor}</td>
    </tr>
  );
}, (a, b) => a.varios === b.varios && a.categorias === b.categorias && a.contas === b.contas && a.acoes === b.acoes && mesmaLinha(a.l, b.l));
