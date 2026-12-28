// O Início: "como está a minha empresa?". O painel de 28/12/2026, pela tela inicial da Mercury ("podia deixar mais no estilo da
// outra ainda"): as ações em pílulas, as vendas numa curva, os impostos do ano como uma lista de contas, o que há a pagar numa faixa
// e os quadros pequenos embaixo. O nome do quadro abre a tela dele. Sem saudação e sem lista de guias. Só desenha: useInicio.ts.
import './inicio.css';
import { Icone } from '@nads/ui';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { CurvaDoMes } from '../partes/CurvaDoMes';
import { MarcaDaTela } from '../partes/MarcaDaTela';
import { Faixa, Fatos, LinhaDoQuadro, ListaDoQuadro, PeDoQuadro, Pilulas, Quadro, Reais, Valor } from '../partes/Quadro';
import { SiglaDaGuia } from '../partes/SiglaDaGuia';
import { useJanelaDeEnvio } from './JanelaDeEnvio';
import type { DaCasca } from './useAreaCliente';
import { useInicio } from './useInicio';

export function Inicio(props: DaCasca & { naoVistos: readonly string[] }) {
  const enviar = useJanelaDeEnvio(props);
  const { vendas, aPagar, impostos, limite, equipe, pedidos, docs, acoes, abrir } = useInicio(props);
  return (
    <>
      <div className="cli-titulo"><div><MarcaDaTela /><h1 className="page-title">Início</h1><AjudaDaTela /></div></div>
      <Pilulas itens={[{ id: 'enviar', rotulo: 'Enviar documento', icone: 'upload', onClick: enviar, classe: 'cli-ini-enviar' }, ...acoes]} />

      <div className="cli-ini"><div className={'cli-ini-grade' + (limite ? '' : ' sem-limite') + (equipe ? '' : ' sem-equipe')}>
        {vendas && (
          <Quadro titulo={vendas.titulo} onAbrir={() => abrir('faturamento')} className={'cli-ini-vendas' + (impostos ? '' : ' inteiro')}>
            <Valor v={vendas.valor} grande />
            <p className="cli-q-sub cli-ini-linha">
              {vendas.variacao && <span><span className={'cli-ini-variou ' + (vendas.variacao.subiu ? 'subiu' : 'caiu')}><Icone nome="seta" width={13} height={13} />{vendas.variacao.texto}</span> {vendas.variacao.sobre}</span>}
              {vendas.lado.map(x => <span key={x.rotulo} className="cli-ini-lado">{x.rotulo} <b>{x.valor}</b></span>)}
            </p>
            {vendas.curva.length > 0 && <CurvaDoMes pontos={vendas.curva} rotulo="Faturado mês a mês" />}
          </Quadro>
        )}

        {impostos && (
          <Quadro titulo={impostos.titulo} onAbrir={() => abrir('faturamento')} className={vendas ? '' : 'inteiro'}>
            <Valor v={impostos.valor} />
            <p className="cli-q-sub">{impostos.sub}</p>
            <ListaDoQuadro className="cli-ini-impostos">
              {impostos.itens.map(x => <LinhaDoQuadro key={x.nome} marca={x.tipo === 'outra' ? <Icone nome="recibo" width={18} height={18} /> : <SiglaDaGuia tipo={x.tipo} tamanho={28} />} nome={x.nome} valor={<Reais v={x.valor} />} />)}
            </ListaDoQuadro>
          </Quadro>
        )}

        <Quadro titulo="Guias a pagar" onAbrir={() => abrir('guias')} className="cli-ini-pagar"
          acoes={aPagar.valor != null && <button type="button" className="cli-q-pilula pequena" onClick={() => abrir('guias')}>Ver e pagar</button>}>
          {aPagar.valor != null ? <>
            <div className="cli-ini-total">
              <div><Valor v={aPagar.valor} /><p className="cli-q-sub">{aPagar.quantas}</p></div>
              <Fatos itens={aPagar.partes.map(p => ({ rotulo: p.rotulo, cor: p.id, valor: <Reais v={p.valor} /> }))} />
            </div>
            <Faixa partes={aPagar.partes} />
            {aPagar.proxima && <p className="cli-ini-proxima"><SiglaDaGuia tipo={aPagar.proxima.tipo} tamanho={30} /><span>Próxima: {aPagar.proxima.nome}, {aPagar.proxima.quando.toLowerCase()}</span><span className="cli-q-num"><Reais v={aPagar.proxima.valor} /></span></p>}
          </> : <><Valor v="Nada a pagar" /><p className="cli-q-sub">Quando uma guia chegar, o total aparece aqui.</p></>}
        </Quadro>

        {limite && (
          <Quadro titulo={limite.titulo} onAbrir={() => abrir('faturamento')}>
            <Valor v={limite.porcento} className={limite.perto ? 't-atencao' : ''} />
            <p className="cli-q-sub">{limite.usado} de {limite.teto}</p>
            <div className="cli-ini-limite"><Faixa partes={[{ id: limite.perto ? 'perto' : 'principal', parte: limite.largura }]} /><p className="cli-q-sub">{limite.sub}</p></div>
          </Quadro>
        )}

        {([['dp', 'Equipe', equipe], ['chamados', 'Solicitações', pedidos], ['documentos', 'Documentos', docs]] as const).map(([aba, titulo, q]) => q && (
          <Quadro key={aba} titulo={titulo} onAbrir={() => abrir(aba)} className="cli-ini-pequeno">
            <Fatos itens={q.fatos} className="linhas" />
            <PeDoQuadro {...q.pe} onVer={() => abrir(aba)} />
          </Quadro>
        ))}
      </div></div>
    </>
  );
}
