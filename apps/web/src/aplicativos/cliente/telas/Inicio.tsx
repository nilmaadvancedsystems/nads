// O Início: o que o cliente vem fazer (29/12/2026: "o cliente abriu, vai ver o que ele precisa, que e enviar e os impostos"): o Enviar
// documento fica na aba Documentos e aqui, as guias: a pagar, as pagas e as de todos os meses (a tela Guias veio para cá); tocar abre a guia.
// O faturamento está oculto por enquanto (dados/ocultos.ts). Só desenha: useInicio.ts e useGuias.ts.
import './inicio.css';
import { Icone, MenuSuspenso, Segmentado } from '@nads/ui';
import type { ReactNode } from 'react';
import { oculto } from '../dados/ocultos';
import { prazoDaGuia, urgencia } from '../dados/painelDoInicio';
import { CurvaDoMes } from '../partes/CurvaDoMes';
import { abrirDoQuadro } from '../partes/movimentosDaTela';
import { JanelaDeRecalculo } from '../partes/JanelaDeRecalculo';
import { IconeDoArquivo } from '../partes/IconeDoArquivo';
import { JanelaDoArquivo } from '../partes/JanelaDoArquivo';
import { Faixa, LinhaDoQuadro, ListaDoQuadro, Pilulas, Quadro, Reais, Valor } from '../partes/Quadro';
import { SiglaDaGuia } from '../partes/SiglaDaGuia';
import { useCelular } from '../partes/useCelular';
import { WhatsAppContorno } from '../partes/WhatsAppContorno';
import { ListaDeArquivos } from './ListaDeArquivos';
import type { DaCasca } from './useAreaCliente';
import { useDocumentos } from './useDocumentos';
import { useGuias, type ItemAPagar } from './useGuias';
import { useInicio } from './useInicio';

export function Inicio(props: DaCasca & { naoVistos: readonly string[]; onWhatsapp?: (mensagem: string) => void }) {
  const { escolha, vendas, impostos, limite, equipe, pedidos, docs, acoes, duvida, abrir } = useInicio(props);
  /** o quadro cresce até virar a tela que ele abre (29/12/2026) */
  const abrirCom = (aba: Parameters<typeof abrir>[0]) => (quadro: HTMLElement | null) => abrirDoQuadro(quadro, () => abrir(aba));
  // as guias e o preview são os mesmos da tela Guias: o Fiscal e o DP caem na mesma lista
  const g = useGuias(props);
  const aPagar = g.grupos.filter(q => q.id !== 'outros');
  // os honorários e os parcelamentos ficam à parte: não têm o "pago", por isso não entram no total
  const outros = g.grupos.find(q => q.id === 'outros');
  const temCabeca = escolha.opcoes.length > 0 || acoes.length > 0;
  // o que vence hoje ou amanhã sai da lista e vai para o destaque acima do total
  const urgentes = aPagar.flatMap(q => q.itens).filter(i => urgencia(i.vence, props.hoje));
  const paraBaixar = urgentes.filter(i => i.acoes.some(x => x.icone === 'download')).map(i => i.id);
  const soGuias = !vendas && !impostos && !limite;
  return (
    <>
      {/* sem título na tela; o Enviar documento subiu para a barra do alto (29/12/2026). A linha só existe com o que escolher: hoje,
          com o faturamento oculto, não há o botão do mês */}
      {temCabeca ? <div className="cli-ini-cabeca"><h1 className="sr-only">Início</h1>
        {escolha.opcoes.length > 0 && <MenuSuspenso className="cli-q-pilula" icone="calendar" titulo="Mês do painel" dica="Mês do painel" flutuante
          rotulo={escolha.opcoes.find(o => o.valor === escolha.mes)?.rotulo}
          itens={escolha.opcoes.map(o => ({ rotulo: o.rotulo, marcado: o.valor === escolha.mes, focoInicial: o.valor === escolha.mes, onClick: () => escolha.mudar(o.valor) }))} />}
        <Pilulas itens={acoes} />
      </div> : <h1 className="sr-only">Início</h1>}

      <div className="cli-ini"><div className={'cli-ini-grade' + (limite || !vendas && impostos ? '' : ' sem-limite') + (equipe ? '' : ' sem-equipe') + (soGuias ? ' so-guias' : '')}>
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

        <Quadro className="cli-ini-pagar">
          {/* o que era a tela Guias mora aqui (29/12/2026: "em guias pega o que tinha no outro e coloca naquele Minhas Guias"):
              as pagas e as de todos os meses */}
          <div className="cli-ini-partes cli-menu-fio">
            <Segmentado valor={g.aba} onMudar={g.escolherAba} opcoes={g.abas.map(a => ({ valor: a.id, rotulo: a.rotulo }))} />
          </div>
          {g.aba === 'todas' ? <TodasAsGuias {...props} /> : g.aba === 'pagas' ? <PagasNoInicio g={g} /> : g.temGuia ? <>
            {/* no computador: o resumo numa faixa (total de um lado, o que vence do outro) e as guias em duas colunas; no
                celular é tudo um embaixo do outro, na mesma ordem */}
            <div className="cli-ini-resumo">
              {/* um pequeno título para cada dia, no lugar da cápsula em cada guia (29/12/2026: "separaria em pequenos titulos") */}
              {urgentes.length > 0 && <div className="cli-ini-urgente">
                {(['hoje', 'amanhã'] as const).map(dia => ({ dia, itens: urgentes.filter(i => urgencia(i.vence, props.hoje) === dia) })).filter(d => d.itens.length).map(d => (
                  <div key={d.dia} className="cli-ini-dia">
                    <h3>Vence {d.dia}</h3>
                    <ul className="cli-ini-guias">{d.itens.map(i => <LinhaDaGuiaNoInicio key={i.id} i={i} hoje={props.hoje} />)}</ul>
                  </div>
                ))}
                {/* só as que vencem hoje ou amanhã, junto delas (29/12/2026: "baixar todas referente as que vencem hoje e amanha") */}
                {paraBaixar.length > 1 && <div className="cli-ini-baixar-todas"><button type="button" className="cli-q-pilula pequena" disabled={!!g.juntando} onClick={() => g.baixarVarias(paraBaixar)} title="Baixar num .zip as que vencem hoje e amanhã"><Icone nome="download" width={15} height={15} />{g.juntando || 'Baixar todas'}</button></div>}
              </div>}
              <div className="cli-ini-soma">
                <Valor v={g.total} conta />
                <p className="cli-q-sub">{g.totalSub}{g.vencidas && <> · <span className="cli-ini-atrasadas">{g.vencidas}</span></>}</p>
              </div>
            </div>
            <div className="cli-ini-colunas">
              <div>
                {aPagar.map(q => ({ ...q, itens: q.itens.filter(i => !urgencia(i.vence, props.hoje)) })).filter(q => q.itens.length).slice(0, 1).map(q => <GrupoNoInicio key={q.id} q={q} hoje={props.hoje} />)}
              </div>
              <div>
                {aPagar.map(q => ({ ...q, itens: q.itens.filter(i => !urgencia(i.vence, props.hoje)) })).filter(q => q.itens.length).slice(1).map(q => <GrupoNoInicio key={q.id} q={q} hoje={props.hoje} />)}
                {outros && <GrupoNoInicio q={outros} hoje={props.hoje} />}
              </div>
            </div>
          </> : <>
            {/* pago: "Tudo em dia" com o certinho (29/12/2026). Sem pagamento registrado, a Área não sabe se foi pago: "Nada a pagar" */}
            {g.pagas.length > 0 ? <div className="cli-ini-emdia"><Icone nome="check" width={30} height={30} /><Valor v="Tudo em dia" /></div> : <Valor v="Nada a pagar" />}
            <p className="cli-q-sub">{g.enviadas[0] ? g.enviadas[0].rotulo + ' já enviadas' : 'Quando uma guia chegar, ela aparece aqui.'}</p>
            {g.enviadas[0] && <ul className="cli-ini-guias">
              {g.enviadas[0].itens.map(x => (
                <li key={x.id}>
                  <button type="button" className="cli-ini-guia" title="Ver a guia" disabled={g.vista.abrindo === x.id} onClick={x.ver}>
                    <span className="cli-ini-guia-quem"><SiglaDaGuia tipo={x.tipo} tamanho={36} /><span className="cli-ini-guia-txt"><b>{x.nome}</b><small>{x.ref}</small></span></span>
                    <span className="cli-ini-guia-valor"><Reais v={x.valor} /></span>
                  </button>
                </li>
              ))}
            </ul>}
            {outros && <GrupoNoInicio q={outros} hoje={props.hoje} />}
          </>}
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
      {g.recalculo && <JanelaDeRecalculo {...g.recalculo} />}
      {g.vista.aberto && <JanelaDoArquivo arquivo={g.vista.aberto} onBaixar={g.soVer ? undefined : g.vista.baixar} onFechar={g.vista.fechar} onCompartilhar={g.soVer ? undefined : g.vista.compartilhar} onCopiarCodigo={g.copiarDaAberta} onCopiarPix={g.copiarPixDaAberta}
        onAnterior={g.setas.anterior} onProximo={g.setas.proximo} posicao={g.setas.posicao} abrindo={!!g.vista.abrindo}
        falar={props.onWhatsapp && g.mensagemDaAberta ? { rotulo: 'Falar com a Sona sobre esta guia', abrir: () => props.onWhatsapp!(g.mensagemDaAberta) } : undefined} />}
      {duvida && <button type="button" className="cli-ini-zap" onClick={duvida} title="Tirar uma dúvida no WhatsApp" aria-label="Tirar uma dúvida no WhatsApp"><WhatsAppContorno /></button>}
    </>
  );
}

/** As guias de todos os meses que o escritório já enviou, com a busca e o mês, como em Documentos. */
function TodasAsGuias(props: DaCasca & { onWhatsapp?: (mensagem: string) => void }) {
  return <ListaDeArquivos vm={useDocumentos(props, 'guias')} onWhatsapp={props.onWhatsapp} vazio={{ titulo: 'Nenhuma guia ainda', texto: 'As guias que o escritório enviar ficam guardadas aqui.' }} />;
}

/** A parte Pagas, com a cápsula do status. Em "A pagar" elas não aparecem (29/12/2026: "o a pagar ta mostrando pagas tbm"). */
function PagasNoInicio({ g }: { g: ReturnType<typeof useGuias> }) {
  const celular = useCelular();
  if (!g.pagas.length) return <p className="cli-q-sub">Nenhuma guia paga ainda.</p>;
  return (
    <div className="cli-ini-grupo">
      <ul className="cli-ini-guias">
        {g.pagas.map(p => (
          <li key={p.id} data-ref={p.ref}>
            <Linha dica="">
              <span className="cli-ini-guia-quem">
                <span className="cli-ini-guia-logo" aria-hidden="true">{p.tipo ? <SiglaDaGuia tipo={p.tipo} tamanho={34} /> : <Icone nome="check" width={20} height={20} />}</span>
                <span className="cli-ini-guia-txt"><b>{p.nome}<i className="cli-ini-status paga">Paga</i></b><small>Paga em {p.pagaEm}</small></span>
              </span>
              <span className="cli-ini-guia-valor">{p.valor}</span>
            </Linha>
            {p.comprovante && (celular ? <Mais nome={p.nome} acoes={[{ rotulo: 'Ver comprovante', icone: 'olho', fazer: p.comprovante, ocupado: p.ocupado }]} /> : <span className="cli-ini-guia-acoes"><button type="button" className="cli-q-pilula pequena sozinho" disabled={p.ocupado} onClick={p.comprovante}>Ver comprovante</button></span>)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A parte da linha que abre a guia; sem o que abrir (o parcelamento), é só texto. */
function Linha({ fazer, dica, ocupado, children }: { fazer?: () => void; dica: string; ocupado?: boolean; children: ReactNode }) {
  return fazer ? <button type="button" className="cli-ini-guia" title={dica} disabled={ocupado} onClick={fazer}>{children}</button> : <div className="cli-ini-guia parada">{children}</div>;
}

/** Um grupo do Início (Vencidas, A vencer, Honorários e parcelamentos), com o Recalcular quando há vencida. */
function GrupoNoInicio({ q, hoje }: { q: ReturnType<typeof useGuias>['grupos'][number]; hoje: Date }) {
  return (
    <div className={'cli-ini-grupo ' + q.id}>
      <div className="cli-ini-grupo-topo">
        <h3>{q.rotulo}</h3>
        {q.pedir && <button type="button" className="cli-q-pilula pequena cli-ini-recalcular" onClick={q.pedir.fazer}>{q.pedir.rotulo}</button>}
      </div>
      <ul className="cli-ini-guias">
        {q.itens.map(i => <LinhaDaGuiaNoInicio key={i.id} i={i} hoje={hoje} />)}
      </ul>
    </div>
  );
}

/** Uma guia a pagar no Início: a linha abre a guia; o valor vem antes e o Pagar e o PDF na ponta direita. A que vence hoje ou amanhã usa a
 *  mesma linha, com o valor grande, embaixo do título do dia, sem caixa (29/12/2026: "tira esse box toda vermelha muda o desngn disso"). */
function LinhaDaGuiaNoInicio({ i, hoje }: { i: ItemAPagar; hoje: Date }) {
  // o honorário e o parcelamento só têm a data: a Área não sabe se foram pagos, então nunca aparecem vencidos nem em aberto
  const soData = i.grupo === 'outros';
  const ver = i.acoes.find(a => a.icone === 'olho'), prazo = prazoDaGuia(i.vence, hoje), urgente = soData ? '' : urgencia(i.vence, hoje);
  const mais = i.acoes.filter(a => a.leve && !ehDePagar(a));
  const celular = useCelular();
  const noCelular = [...i.acoes.filter(ehDePagar).map(a => ({ ...a, rotulo: a.icone === 'pix' ? 'Pagar com Pix' : 'Pagar com código de barras' })),
    ...i.acoes.filter(a => a.icone === 'download').map(a => ({ ...a, rotulo: 'Baixar o PDF' })), ...mais];
  const temPagar = i.acoes.some(ehDePagar), temPdf = i.acoes.some(a => a.icone === 'download');
  const [quando, falta] = soData ? [prazo.texto.split(' · ')[0].replace('Venceu', 'Vencimento') + (i.sub ? ' · ' + i.sub : '')] : prazo.texto.split(' · ');
  return (
    <li data-guia={i.id} data-ref={i.ref || undefined} className={soData ? 'so-data' : prazo.tom === 'vencida' ? 'vencida' : urgente ? undefined : 'aberta'}>
      {/* a linha toda abre a guia; os botões dela ficam por cima, na ponta direita, depois do valor */}
      <Linha fazer={ver?.fazer} dica={ver?.rotulo ?? ''} ocupado={ver?.ocupado}>
        <span className="cli-ini-guia-quem">
          <span className="cli-ini-guia-logo" aria-hidden="true">{i.tipo ? <SiglaDaGuia tipo={i.tipo} tamanho={34} /> : <Icone nome="calendar" width={20} height={20} />}</span>
          <span className="cli-ini-guia-txt"><b>{i.nome.split(' (')[0]}{i.nome.includes(' (') && <span className="cli-so-largo-in"> ({i.nome.split(' (')[1]}</span>}</b><small>{quando}{falta && !urgente && <span className="cli-ini-falta">{falta}</span>}</small></span>
        </span>
        <span className="cli-ini-guia-valor"><Reais v={i.valor} /></span>
      </Linha>
      {celular ? <Mais nome={i.nome} acoes={noCelular} /> : (temPagar || temPdf || mais.length > 0) && <span className="cli-ini-guia-acoes">
        <BotaoPagar item={i} />
        <BotaoPdf item={i} />
        {/* o que a tela Guias tinha de menos uso: o Já paguei (29/12/2026: "tira o enviar comprovante desses 3 pontos") */}
        <Mais nome={i.nome} acoes={mais} />
      </span>}
    </li>
  );
}

/** Os três pontinhos. No celular a linha é uma só e tudo fica neles, o Pagar e o PDF também (29/12/2026: "NO CELULAR coloque tudo em
 *  uma mesma linha, com os 3 pontinhos"). */
function Mais({ nome, acoes }: { nome: string; acoes: ItemAPagar['acoes'] }) {
  if (!acoes.length) return null;
  return <span className="cli-ini-guia-acoes"><MenuSuspenso rotulo="" icone="mais" className="icon-btn cli-ini-mais" semSeta direita flutuante compacto dica="Mais ações" titulo={'Mais ações: ' + nome}
    itens={acoes.map(a => ({ rotulo: a.rotulo, icone: a.icone, desabilitado: a.ocupado, onClick: a.fazer }))} /></span>;
}

const ehDePagar = (a: ItemAPagar['acoes'][number]) => a.icone === 'pix' || a.icone === 'barras';

/** Um botão só para pagar, com o balão do Pix ou do código de barras (29/12/2026: "coloca em um botao pagar, que desce um balao,
 *  ele seleciona pix ou codigo de barras"). Cada opção copia. */
function BotaoPagar({ item }: { item: ItemAPagar }) {
  const meios = item.acoes.filter(ehDePagar);
  if (!meios.length) return null;
  return (
    <span className="do-pagar">
      <MenuSuspenso className="cli-q-pilula pequena" rotulo={<>Pagar<Icone nome="chevronDown" width={14} height={14} /></>} titulo={'Pagar ' + item.nome} semSeta flutuante direita largura={210}
        itens={meios.map(a => ({ rotulo: a.icone === 'pix' ? 'Pix' : 'Código de barras', icone: a.icone, desabilitado: a.ocupado, onClick: a.fazer }))} />
    </span>
  );
}

/** O PDF da guia (29/12/2026: "deixa a opcao pdf aqui", "nas outras tbm"): baixa o arquivo, sem abrir a guia antes. */
function BotaoPdf({ item }: { item: ItemAPagar }) {
  const a = item.acoes.find(x => x.icone === 'download');
  if (!a) return null;
  return <button type="button" className="cli-q-pilula pequena do-pdf cli-ini-pdf" disabled={a.ocupado} onClick={a.fazer} title="Baixar o PDF" aria-label={'Baixar o PDF: ' + item.nome}><IconeDoArquivo formato="PDF" tamanho={28} /></button>;
}
