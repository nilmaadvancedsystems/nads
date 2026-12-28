// O Início: "como está a minha empresa?". O painel de 28/12/2026, pela tela inicial da Mercury ("podia deixar mais no estilo da
// outra ainda"): as ações em pílulas, as vendas numa curva, os impostos do ano como uma lista de contas, o que há a pagar numa faixa
// e quatro quadros pequenos. O nome do quadro abre a tela dele. Sem saudação e sem lista de guias. Só desenha: useInicio.ts.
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

      <div className="cli-ini cli-q-grade">
        {vendas && (
          <Quadro titulo={vendas.titulo} onAbrir={() => abrir('faturamento')} className={'cli-ini-vendas' + (impostos ? '' : ' largo')}>
            <Valor v={vendas.valor} grande />
            <p className="cli-q-sub cli-ini-linha">
              {vendas.variacao && <span><span className={'cli-ini-variou ' + (vendas.variacao.subiu ? 'subiu' : 'caiu')}><Icone nome="seta" width={13} height={13} />{vendas.variacao.texto}</span> {vendas.variacao.sobre}</span>}
              {vendas.lado.map(x => <span key={x.rotulo} className="cli-ini-lado">{x.rotulo} <b>{x.valor}</b></span>)}
            </p>
            {vendas.curva.length > 0 && <CurvaDoMes pontos={vendas.curva} rotulo="Faturado mês a mês" />}
          </Quadro>
        )}

        {impostos && (
          <Quadro titulo={impostos.titulo} onAbrir={() => abrir('faturamento')} className={vendas ? '' : 'largo'}>
            <Valor v={impostos.valor} />
            <p className="cli-q-sub">{impostos.sub}</p>
            <ListaDoQuadro className="cli-ini-impostos">
              {impostos.itens.map(x => <LinhaDoQuadro key={x.nome} marca={x.tipo === 'outra' ? <Icone nome="recibo" width={18} height={18} /> : <SiglaDaGuia tipo={x.tipo} tamanho={24} />} nome={x.nome} valor={<Reais v={x.valor} />} />)}
            </ListaDoQuadro>
          </Quadro>
        )}

        <Quadro titulo="Guias a pagar" onAbrir={() => abrir('guias')} className="cli-ini-pagar largo"
          acoes={aPagar.valor != null && <button type="button" className="cli-q-pilula pequena" onClick={() => abrir('guias')}>Ver e pagar</button>}>
          {aPagar.valor != null ? <>
            <div className="cli-ini-total">
              <div><Valor v={aPagar.valor} /><p className="cli-q-sub">{aPagar.quantas}</p></div>
              <Fatos itens={aPagar.partes.map(p => ({ rotulo: p.rotulo, cor: p.id, valor: <Reais v={p.valor} /> }))} />
            </div>
            <Faixa partes={aPagar.partes} />
            {aPagar.proxima && <p className="cli-ini-proxima"><SiglaDaGuia tipo={aPagar.proxima.tipo} tamanho={26} /><span>Próxima: {aPagar.proxima.nome}, {aPagar.proxima.quando.toLowerCase()}</span><span className="cli-q-num"><Reais v={aPagar.proxima.valor} /></span></p>}
          </> : <><Valor v="Nada a pagar" /><p className="cli-q-sub">Quando uma guia chegar, o total aparece aqui.</p></>}
        </Quadro>

        {equipe && (
          <Quadro titulo="Equipe" onAbrir={() => abrir('dp')}>
            <Fatos itens={equipe.fatos} className="colunas" />
            <PeDoQuadro {...equipe.pe} onVer={() => abrir('dp')} />
          </Quadro>
        )}
        {limite && (
          <Quadro titulo={limite.titulo} onAbrir={() => abrir('faturamento')}>
            <Fatos className="colunas" itens={[{ rotulo: 'Usado no ano', valor: limite.usado }, { rotulo: 'Limite', valor: limite.teto }, { rotulo: 'Parte usada', valor: limite.porcento, ...(limite.perto ? { tom: 'atencao' as const } : {}) }]} />
            <div className="cli-ini-limite"><Faixa partes={[{ id: limite.perto ? 'perto' : 'principal', parte: limite.largura }]} /><p className="cli-q-sub">{limite.sub}</p></div>
          </Quadro>
        )}
        <Quadro titulo="Solicitações" onAbrir={() => abrir('chamados')}>
          <Fatos itens={pedidos.fatos} className="colunas" />
          <PeDoQuadro {...pedidos.pe} onVer={() => abrir('chamados')} />
        </Quadro>
        <Quadro titulo="Documentos" onAbrir={() => abrir('documentos')}>
          <Fatos itens={docs.fatos} className="colunas" />
          <PeDoQuadro {...docs.pe} onVer={() => abrir('documentos')} />
        </Quadro>
      </div>
    </>
  );
}
