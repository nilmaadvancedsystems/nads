// Guias: "o que eu tenho para pagar?". Repensada em 28/12/2026 ("precisamos refazer as 3, repensa-las"): uma lista só, por
// urgência, com os honorários e os parcelamentos juntos; a escolhida abre embaixo da linha com o Pix, o Baixar e o Já paguei. As guias antigas moram aqui, em Todas, e não em Documentos. Só desenha: o estado e as contas vêm de useGuias.ts.
import './guias.css';
import { Icone } from '@nads/ui';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { BotaoVivo } from '../partes/BotaoVivo';
import { JanelaDoArquivo } from '../partes/JanelaDoArquivo';
import { MarcaDaTela } from '../partes/MarcaDaTela';
import { Reais, Valor } from '../partes/Quadro';
import { SiglaDaGuia } from '../partes/SiglaDaGuia';
import { ListaDeArquivos } from './ListaDeArquivos';
import type { DaCasca } from './useAreaCliente';
import { useDocumentos } from './useDocumentos';
import { useGuias, type AcaoDaGuia, type ItemAPagar } from './useGuias';

type Props = DaCasca & { onWhatsapp?: (mensagem: string) => void };

const Logo = ({ tipo, tamanho }: { tipo: ItemAPagar['tipo']; tamanho: number }) => (
  <span className="cli-gu-logo">{tipo ? <SiglaDaGuia tipo={tipo} tamanho={tamanho} />
    : <span className="cli-sigla cli-gu-sigla-icone" style={{ width: tamanho, height: tamanho }} aria-hidden="true"><Icone nome="calendar" width={18} height={18} /></span>}</span>
);

/** copiar e baixar respondem no próprio botão; os outros abrem alguma coisa */
const Botao = ({ a, className }: { a: AcaoDaGuia; className?: string }) => (a.vivo
  ? <BotaoVivo className={className} icone={a.icone} rotulo={a.rotulo} {...a.vivo} disabled={a.ocupado} />
  : <button type="button" className={className} disabled={a.ocupado} onClick={a.fazer}><Icone nome={a.icone} width={16} height={16} />{a.rotulo}</button>);

/** o que dá para fazer com a escolhida: a primeira em destaque, as de menos uso embaixo */
function Acoes({ item }: { item: ItemAPagar }) {
  const botoes = item.acoes.filter(a => !a.leve), leves = item.acoes.filter(a => a.leve);
  return (
    <>
      {botoes.length > 0 && <div className="cli-gu-botoes">{botoes.map((a, i) => <Botao key={a.rotulo} a={a} className={'btn' + (i ? '' : ' btn-primary')} />)}</div>}
      {leves.length > 0 && <div className="cli-gu-leves">{leves.map(a => <Botao key={a.rotulo} a={a} />)}</div>}
      {!item.acoes.length && <p className="cli-gu-nota">O escritório acompanha este parcelamento.</p>}
    </>
  );
}

/** a guia aberta perto do pé da janela desce a tela o que faltar, para as ações aparecerem */
const trazerParaATela = (el: HTMLDivElement | null) => { el?.scrollIntoView?.({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };

function Todas(props: Props) {
  return <ListaDeArquivos vm={useDocumentos(props, 'guias')} onWhatsapp={props.onWhatsapp} vazio={{ titulo: 'Nenhuma guia ainda', texto: 'As guias que o escritório enviar ficam guardadas aqui.' }} />;
}

export function Guias(props: Props) {
  const vm = useGuias(props);
  return (
    <>
      <div className="cli-titulo">
        <div><MarcaDaTela /><h1 className="page-title">Guias</h1><AjudaDaTela /></div>
        <nav className="cli-fat-abas cli-gu-abas" role="tablist" aria-label="Partes das Guias">
          {vm.abas.map(a => (
            <button key={a.id} type="button" role="tab" data-aba={a.id} aria-selected={vm.aba === a.id} className={'cli-fat-aba' + (vm.aba === a.id ? ' ativa' : '')} onClick={() => vm.escolherAba(a.id)}>
              <Icone nome={a.icone} width={17} height={17} />{a.rotulo}
            </button>
          ))}
        </nav>
      </div>

      {vm.aba === 'todas' && <Todas {...props} />}

      {vm.aba === 'pagas' && (
        <section className="card cli-gu-lista">
          {vm.pagas.length ? (
            <ul className="cli-gu-itens">
              {vm.pagas.map(p => (
                <li key={p.id} data-ref={p.ref} className="cli-gu-linha">
                  <Logo tipo={p.tipo} tamanho={36} />
                  <span className="cli-gu-txt"><b>{p.nome}</b><span>{p.sub}</span></span>
                  <span className="cli-gu-valor"><Reais v={p.valor} /></span>
                  {p.comprovante && <BotaoVivo className="icon-btn" disabled={p.ocupado} fazer={p.comprovante} rotulo="" icone="download" tamanho={17} feito="Baixado" title="Baixar o comprovante" aria-label={'Baixar o comprovante de ' + p.nome} />}
                </li>
              ))}
            </ul>
          ) : <p className="cli-gu-vazio">Nenhuma guia paga ainda.</p>}
        </section>
      )}

      {vm.aba === 'apagar' && (
          <section className="card cli-gu-lista" data-tutorial="a-pagar" aria-label="A pagar">
            <div className="cli-gu-topo">
              <div className="cli-gu-total">
                {vm.temGuia ? <><Valor v={vm.total} grande rola="guias" /><span>{vm.totalSub}{vm.vencidas && <> · <em>{vm.vencidas}</em></>}</span></>
                  : <><strong className="nada">Nenhuma guia a pagar</strong><span>Quando o escritório enviar, ela aparece aqui.</span></>}
              </div>
              {vm.comPdf > 1 && <button type="button" className="cli-q-pilula pequena" disabled={!!vm.juntando} onClick={vm.baixarTodas} title={vm.separados ? 'Baixar as guias, uma por uma' : 'Baixar as guias num .zip'}><Icone nome="download" width={15} height={15} />{vm.juntando || 'Baixar todas'}</button>}
            </div>
            {vm.grupos.length + vm.enviadas.length > 0 && <div className="cli-gu-colunas" aria-hidden="true"><span>Guia</span><span>Competência</span><span>{(vm.grupos.length > 0 || vm.enviadas.some(m => m.itens.some(g => g.vencimento))) && 'Vencimento'}</span><span className="valor">Valor</span></div>}
            {vm.grupos.map(g => (
              <div key={g.id} className={'cli-gu-grupo g-' + g.id}>
                <div className="cli-gu-grupo-topo">
                  <h2>{g.rotulo}</h2>
                  <span className="cli-gu-soma"><Reais v={g.soma} /></span>
                  {g.pedir && <button type="button" className="cli-q-pilula pequena cli-gu-pedir" onClick={g.pedir.fazer}><Icone nome="repeat" width={14} height={14} />{g.pedir.rotulo}</button>}
                </div>
                <ul className="cli-gu-itens">
                  {g.itens.map(i => {
                    const aberta = vm.aberto === i.id;
                    return (
                      <li key={i.id} data-guia={i.id} data-ref={i.ref || undefined} className={'cli-gu-linha' + (aberta ? ' escolhida' : '') + (i.quando.tom ? ' s-' + i.quando.tom : '')}>
                        <button type="button" className="cli-gu-abre" aria-expanded={aberta} aria-label={'Abrir ' + i.nome} onClick={() => vm.escolher(i.id)}>
                          <Logo tipo={i.tipo} tamanho={36} />
                          <span className="cli-gu-txt"><b>{i.nome}</b>{i.sub && <span className="cli-gu-sub">{i.sub}</span>}</span>
                          <span className="cli-gu-comp">{i.ref}</span>
                          <span className="cli-gu-quando">{i.quando.texto}</span>
                          <span className="cli-gu-valor"><Reais v={i.valor} /></span>
                        </button>
                        {i.botao && !aberta && (i.botao.vivo
                          ? <BotaoVivo className="cli-q-pilula pequena cli-gu-pagar" rotulo={i.botao.rotulo} {...i.botao.vivo} disabled={i.botao.ocupado} aria-label={i.botao.rotulo + ': ' + i.nome} />
                          : <button type="button" className="cli-q-pilula pequena cli-gu-pagar" disabled={i.botao.ocupado} onClick={i.botao.fazer} aria-label={i.botao.rotulo + ': ' + i.nome}>{i.botao.rotulo}</button>)}
                        {/* a seta também abre e fecha; quem usa o teclado já tem o botão da linha */}
                        <button type="button" className="cli-gu-mais" tabIndex={-1} aria-hidden="true" onClick={() => vm.escolher(i.id)}><Icone nome="chevronDown" width={17} height={17} className="cli-gu-seta" /></button>
                        {aberta && <div className="cli-gu-aberta" ref={trazerParaATela}>{i.nota && <p className="cli-gu-nota">{i.nota}</p>}<Acoes item={i} /></div>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {vm.enviadas.map(m => (
              <div key={m.ref} className="cli-gu-grupo">
                <div className="cli-gu-grupo-topo"><h2>{m.rotulo}</h2><span className="cli-gu-soma"><Reais v={m.soma} /></span></div>
                <ul className="cli-gu-itens">
                  {m.itens.map(g => (
                    <li key={g.id} data-ref={g.ref} className="cli-gu-linha">
                      <button type="button" className="cli-gu-abre" disabled={vm.vista.abrindo === g.id} onClick={g.ver} aria-label={'Ver a guia ' + g.nome + ' de ' + g.ref}>
                        <Logo tipo={g.tipo} tamanho={36} />
                        <span className="cli-gu-txt"><b>{g.nome}</b></span>
                        <span className="cli-gu-comp">{g.ref}</span>
                        <span className="cli-gu-quando">{g.vencimento || <span className="cli-gu-ref">{g.ref}</span>}</span>
                        <span className="cli-gu-valor"><Reais v={g.valor} /></span>
                      </button>
                      <BotaoVivo className="cli-q-pilula pequena cli-gu-pagar" disabled={g.ocupado} fazer={g.baixar} rotulo="Baixar" feito="Baixado" aria-label={'Baixar ' + g.nome + ' de ' + g.ref} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
      )}

      {vm.vista.aberto && <JanelaDoArquivo arquivo={vm.vista.aberto} onBaixar={vm.vista.baixar} onFechar={vm.vista.fechar} onCompartilhar={vm.vista.compartilhar} onCopiarCodigo={vm.copiarDaAberta} onCopiarPix={vm.copiarPixDaAberta}
        onAnterior={vm.setas.anterior} onProximo={vm.setas.proximo} posicao={vm.setas.posicao} abrindo={!!vm.vista.abrindo}
        falar={props.onWhatsapp && vm.mensagemDaAberta ? { rotulo: 'Falar com a Sona sobre esta guia', abrir: () => props.onWhatsapp!(vm.mensagemDaAberta) } : undefined} />}
    </>
  );
}
