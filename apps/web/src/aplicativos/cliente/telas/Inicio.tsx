// O Início: "como está a minha empresa?". O painel de 28/12/2026 ("dashboard tem que ser lindo"; a referência é a tela inicial da
// Mercury): as vendas numa curva, quanto tem a pagar pela pressa, os impostos do ano, o limite do regime e a equipe, cada quadro com
// o seu desenho. O nome do quadro abre a tela dele. Sem saudação e sem lista de guias ou de documentos. Só desenha: useInicio.ts.
import './inicio.css';
import { Icone } from '@nads/ui';
import type { ReactNode } from 'react';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { Avatar } from '../partes/Avatar';
import { CurvaDoMes } from '../partes/CurvaDoMes';
import { MarcaDaTela } from '../partes/MarcaDaTela';
import { SiglaDaGuia } from '../partes/SiglaDaGuia';
import { useJanelaDeEnvio } from './JanelaDeEnvio';
import type { DaCasca, IdAba } from './useAreaCliente';
import { useInicio } from './useInicio';

const Valor = ({ v }: { v: { inteiro: string; centavos: string } }) => <strong className="cli-ini-valor">{v.inteiro}<small>{v.centavos}</small></strong>;

export function Inicio(props: DaCasca & { naoVistos: readonly string[] }) {
  const enviar = useJanelaDeEnvio(props);
  const { vendas, aPagar, impostos, limite, equipe, atalhos, abrir } = useInicio(props);
  // o nome do quadro é o botão, e a área dele cobre o quadro inteiro (menos o gráfico, que tem o seu toque)
  const quadro = (classe: string, titulo: string, aba: IdAba, dentro: ReactNode) => (
    <section className={'card cli-ini-quadro ' + classe}>
      <h2><button type="button" onClick={() => abrir(aba)}>{titulo}<Icone nome="chevronRight" width={15} height={15} /></button></h2>
      {dentro}
    </section>
  );
  return (
    <>
      <div className="cli-titulo">
        <div><MarcaDaTela /><h1 className="page-title">Início</h1><AjudaDaTela /></div>
        <div className="cli-acoes">
          <button type="button" className="btn btn-primary cli-ini-enviar" onClick={enviar}><Icone nome="upload" width={16} height={16} />Enviar documento</button>
        </div>
      </div>

      <div className="cli-ini">
        <div className={'cli-ini-alto' + (vendas ? '' : ' so-um')}>
          {vendas && quadro('cli-ini-vendas', vendas.titulo, 'faturamento', <>
            <div className="cli-ini-cabeca">
              <div>
                <Valor v={vendas.valor} />
                {vendas.variacao && <p className="cli-ini-sub"><span className={'cli-ini-variou ' + (vendas.variacao.subiu ? 'subiu' : 'caiu')}><Icone nome="chevronDown" width={13} height={13} />{vendas.variacao.texto}</span>{vendas.variacao.sobre}</p>}
              </div>
              {vendas.lado.length > 0 && <dl>{vendas.lado.map(x => <div key={x.rotulo}><dt>{x.rotulo}</dt><dd>{x.valor}</dd></div>)}</dl>}
            </div>
            {vendas.curva.length > 0 && <CurvaDoMes pontos={vendas.curva} rotulo="Faturado mês a mês" />}
          </>)}

          {quadro('cli-ini-pagar', 'Guias a pagar', 'guias', aPagar.valor ? <>
            <Valor v={aPagar.valor} />
            <p className="cli-ini-sub">{aPagar.quantas}</p>
            <div className="cli-ini-faixa" aria-hidden="true">{aPagar.partes.map(p => <i key={p.id} className={'p-' + p.id} style={{ flexGrow: p.parte }} />)}</div>
            <ul className="cli-ini-partes">{aPagar.partes.map(p => <li key={p.id}><i className={'p-' + p.id} aria-hidden="true" /><span>{p.rotulo}</span><b>{p.valor}</b></li>)}</ul>
            {aPagar.proxima && <div className="cli-ini-proxima"><SiglaDaGuia tipo={aPagar.proxima.tipo} tamanho={34} /><span><small>Próxima: {aPagar.proxima.nome}</small><b>{aPagar.proxima.quando}</b></span><b>{aPagar.proxima.valor}</b></div>}
          </> : <><strong className="cli-ini-valor nada">Nada a pagar</strong><p className="cli-ini-sub">Quando uma guia chegar, o total aparece aqui.</p></>)}
        </div>

        {(impostos || limite || equipe) && (
          <div className="cli-ini-meio">
            {impostos && quadro('', impostos.titulo, 'faturamento', <>
              <Valor v={impostos.valor} />
              <p className="cli-ini-sub">{impostos.sub}</p>
              <ul className="cli-ini-impostos">{impostos.itens.map(x => <li key={x.nome}><span>{x.nome}</span><b>{x.valor}</b><i aria-hidden="true"><i style={{ width: x.largura + '%' }} /></i></li>)}</ul>
            </>)}
            {limite && quadro('cli-ini-limite', limite.titulo, 'faturamento', <>
              <div className={'cli-ini-arco l-' + limite.tom}>
                <svg viewBox="0 0 200 108" aria-hidden="true">
                  <path d="M12 100a88 88 0 0 1 176 0" pathLength={100} />
                  <path className="cheio" d="M12 100a88 88 0 0 1 176 0" pathLength={100} strokeDasharray={limite.largura + ' 200'} />
                </svg>
                <strong className="cli-ini-valor">{limite.porcento}</strong>
                <p className="cli-ini-pontas"><span>{limite.usado}</span><span>{limite.teto}</span></p>
              </div>
              <p className="cli-ini-sub">{limite.sub}</p>
            </>)}
            {equipe && quadro('cli-ini-equipe', 'Equipe', 'dp', <>
              <strong className="cli-ini-valor">{equipe.valor}</strong>
              <p className="cli-ini-sub">{equipe.rotulo}</p>
              <ul className="cli-ini-pessoas">{equipe.pessoas.map(p => <li key={p.nome}><Avatar nome={p.nome} tamanho={34} /><span>{p.nome}</span>{p.rotulo && <small className={'t-' + p.tom}>{p.rotulo}</small>}</li>)}</ul>
              {equipe.mais > 0 && <p className="cli-ini-sub">e mais {equipe.mais}</p>}
            </>)}
          </div>
        )}

        <div className="cli-ini-atalhos">
          {atalhos.map(a => (
            <button key={a.id} type="button" className="card cli-ini-atalho" onClick={() => abrir(a.id)}>
              <span><small>{a.titulo}</small><b>{a.tom && <i aria-hidden="true" />}{a.valor}</b></span>
              <span className="cli-ini-atalho-sub">{a.sub}</span>
              <Icone nome="chevronRight" width={16} height={16} />
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
