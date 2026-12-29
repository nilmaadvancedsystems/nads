// O Início: "como está a minha empresa?". O painel de 28/12/2026, pela tela inicial da Mercury ("podia deixar mais no estilo da
// outra ainda"): as ações em pílulas, as vendas numa curva, os impostos do ano como uma lista de contas, o que há a pagar numa faixa
// e os quadros pequenos embaixo. Um número por assunto ("da uma melhorada no excesso de informacao"): o detalhe está na
// tela que o nome do quadro abre. Sem saudação e sem lista de guias. Só desenha: useInicio.ts.
import './inicio.css';
import { CampoEscolha, Icone } from '@nads/ui';
import { oculto } from '../dados/ocultos';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { CurvaDoMes } from '../partes/CurvaDoMes';
import { MarcaDaTela } from '../partes/MarcaDaTela';
import { abrirDoQuadro } from '../partes/movimentosDaTela';
import { Faixa, Fatos, LinhaDoQuadro, ListaDoQuadro, Pilulas, Quadro, Reais, Valor } from '../partes/Quadro';
import { SiglaDaGuia } from '../partes/SiglaDaGuia';
import { WhatsAppContorno } from '../partes/WhatsAppContorno';
import { useJanelaDeEnvio } from './JanelaDeEnvio';
import type { DaCasca } from './useAreaCliente';
import { useInicio } from './useInicio';

export function Inicio(props: DaCasca & { naoVistos: readonly string[]; onWhatsapp?: (mensagem: string) => void }) {
  const enviar = useJanelaDeEnvio(props);
  const { escolha, vendas, aPagar, impostos, limite, equipe, pedidos, docs, acoes, duvida, abrir } = useInicio(props);
  /** o quadro cresce até virar a tela que ele abre (29/12/2026) */
  const abrirCom = (aba: Parameters<typeof abrir>[0]) => (quadro: HTMLElement | null) => abrirDoQuadro(quadro, () => abrir(aba));
  return (
    <>
      <div className="cli-ini-cabeca"><div className="cli-titulo"><div><MarcaDaTela /><h1 className="page-title">Início</h1><AjudaDaTela /></div></div>
      {escolha.opcoes.length > 0 && <div className="cli-ini-mes"><CampoEscolha rotulo="Mês do painel" valor={escolha.mes} opcoes={escolha.opcoes} onMudar={escolha.mudar} /></div>}
      <Pilulas itens={[{ id: 'enviar', rotulo: 'Enviar documento', icone: 'upload', onClick: enviar, classe: 'cli-ini-enviar' }, ...acoes]} /></div>

      <div className="cli-ini"><div className={'cli-ini-grade' + (limite || !vendas && impostos ? '' : ' sem-limite') + (equipe ? '' : ' sem-equipe')}>
        {vendas && (
          <Quadro titulo={vendas.titulo} onAbrir={abrirCom('faturamento')} className={'cli-ini-vendas' + (impostos ? '' : ' inteiro')}>
            <Valor v={vendas.valor} grande rola="vendas" />
            <p className="cli-q-sub cli-ini-linha">
              {vendas.variacao && <span><span className={'cli-ini-variou ' + (vendas.variacao.subiu ? 'subiu' : 'caiu')}><Icone nome="seta" width={13} height={13} />{vendas.variacao.texto}</span> {vendas.variacao.sobre}</span>}
              {vendas.noAno && <span className="cli-ini-lado">No ano <b>{vendas.noAno}</b></span>}
            </p>
            {vendas.curva.length > 0 && <CurvaDoMes pontos={vendas.curva} marcado={escolha.mes} rotulo="Faturado mês a mês" />}
          </Quadro>
        )}

        {impostos && (
          <Quadro titulo={impostos.titulo} onAbrir={abrirCom('faturamento')}>
            <Valor v={impostos.valor} rola="impostos" />
            {!impostos.itens.length ? null : impostos.itens.length === 1 ? <p className="cli-q-sub"><SiglaDaGuia tipo={impostos.itens[0].tipo} tamanho={24} />{impostos.itens[0].nome}</p> : <ListaDoQuadro className="cli-ini-impostos">
              {impostos.itens.map(x => <LinhaDoQuadro key={x.nome} marca={x.tipo === 'outra' ? <Icone nome="recibo" width={18} height={18} /> : <SiglaDaGuia tipo={x.tipo} tamanho={28} />} nome={x.nome} valor={<Reais v={x.valor} />} />)}
            </ListaDoQuadro>}
          </Quadro>
        )}

        <Quadro titulo="Guias a pagar" onAbrir={abrirCom('guias')} className="cli-ini-pagar">
          {aPagar.valor != null ? <>
            <div className="cli-ini-total">
              <Valor v={aPagar.valor} rola="a-pagar" />
              <Fatos itens={aPagar.partes.map(p => ({ rotulo: p.rotulo, cor: p.id, valor: <Reais v={p.valor} /> }))} />
            </div>
            <Faixa partes={aPagar.partes} />
          </> : <div className="cli-ini-total em-dia">
            <div><Valor v="Nada a pagar" /><p className="cli-q-sub">{aPagar.sub}</p></div>
            {aPagar.enviadas.length > 0 && <Fatos itens={aPagar.enviadas.map(g => ({ rotulo: g.rotulo, valor: <Reais v={g.valor} /> }))} />}
          </div>}
        </Quadro>

        {limite && (
          <Quadro titulo={limite.titulo} onAbrir={abrirCom('faturamento')}>
            <Valor v={limite.porcento} rola="limite" className={limite.perto ? 't-atencao' : ''} />
            <div className="cli-ini-limite"><Faixa partes={[{ id: limite.perto ? 'perto' : 'principal', parte: limite.largura }]} /><p className="cli-q-sub">{limite.sub}</p></div>
          </Quadro>
        )}

        {([['dp', 'Equipe', equipe], ['chamados', 'Solicitações', pedidos], ['documentos', 'Documentos', docs]] as const).map(([aba, titulo, q]) => q && !oculto('inicio.' + aba) && (
          <Quadro key={aba} titulo={titulo} onAbrir={abrirCom(aba)} className="cli-ini-pequeno">
            <Valor v={q.valor} rola={aba} unidade={q.unidade} className={'tom' in q && q.tom ? 't-' + q.tom : ''} />
            {q.sub && <p className={'cli-q-sub' + ('tomDaSub' in q && q.tomDaSub ? ' t-' + q.tomDaSub : '')}>{q.sub}</p>}
          </Quadro>
        ))}
      </div></div>
      {duvida && <button type="button" className="cli-ini-zap" onClick={duvida} title="Tirar uma dúvida no WhatsApp" aria-label="Tirar uma dúvida no WhatsApp"><WhatsAppContorno /></button>}
    </>
  );
}
