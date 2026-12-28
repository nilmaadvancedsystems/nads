// A resposta da busca: um grupo por empresa e, em cada linha, o ano, o lugar (que leva à fileira) e como está o que foi
// perguntado, com o botão já valendo para aquilo. É o telefonema do cliente resolvido numa linha.
import { arquivoFisico as af, formatos } from '@nads/core';
import { MenuSuspenso, type ItemMenu } from '@nads/ui';
import { Fragment, useEffect, useId, useRef, useState, type FocusEvent, type ReactNode } from 'react';
import { LINHAS_POR_VEZ, type ArquivoNovo } from '../useArquivoNovo';
import { CoisasFora, Empresa, TextoDoRetirado } from './pecas';
import { MaisLinhas } from './pecasDoLote';
import '../resposta.css';

interface DaLinha { vm: ArquivoNovo; l: af.LinhaDaBusca }

export function RespostaDaBusca({ vm }: { vm: ArquivoNovo }) {
  const r = vm.resposta;
  if (!r && vm.vista !== 'busca') return null;
  return (
    <section className="card dp-lista" aria-label="Resposta da busca">
      <p className="sr-only" role="status">{r ? respostaFalada(r) : 'Procurando…'}</p>
      {!r && <p className="dp-vazio fraco" aria-hidden="true">Procurando…</p>}
      {r && !r.linhas.length && <NadaAchado vm={vm} r={r} />}
      {vm.gruposDaResposta.map(g => (
        // a mesma empresa pode vir em dois grupos: a chave é a da primeira linha
        <div key={g.linhas[0].chave} className="afn-resposta-grupo">
          <h3 className="dp-titulo"><Empresa codigo={g.codigo} nome={g.nome} /></h3>
          <ul className="afn-respostas">{g.linhas.map(l => <Linha key={l.chave} vm={vm} l={l} />)}</ul>
        </div>
      ))}
      {r && <Embaixo vm={vm} r={r} />}
      <MaisLinhas faltam={vm.faltam} mostrar={vm.mostrarMais} />
    </section>
  );
}

/** 'desde 20/10/2026': a resposta da que saiu, sem repetir o "Com o cliente" que já está no lugar do endereço. */
const quandoSaiu = (l: af.LinhaDaBusca) => (l.resposta.startsWith(l.onde) ? l.resposta.slice(l.onde.length).trim() : l.resposta);

/** O ano da linha; o impresso sem uma caixa certa não tem o da caixa, e vale o do envelope. */
const anoDaLinha = (l: af.LinhaDaBusca) => (l.ano ?? l.ref?.competencia.slice(0, 4) ?? '');

/** "901, 902 ou 903": o que vai antes de cada código. */
const antesDoCodigo = (i: number, quantos: number) => (i === 0 ? '' : i === quantos - 1 ? ' ou ' : ', ');

/** O que o leitor de tela diz sozinho: a primeira resposta e quantas mais há. */
function respostaFalada(r: af.RespostaDaBusca): string {
  if (!r.linhas.length) return r.vazio + (r.comecamCom.length ? ' Seria a ' + r.comecamCom.map((c, i) => antesDoCodigo(i, r.comecamCom.length) + c).join('') + '?' : '');
  const l = r.linhas[0], mais = r.linhas.length - 1;
  const retirado = l.caso === 'caixa' ? l.fora.map(x => x.texto) : [];
  return l.empresa + ': ' + [anoDaLinha(l), l.onde, l.caso === 'saiu' ? quandoSaiu(l) : l.resposta, ...retirado, l.achadaPor].filter(Boolean).join(', ')
    + (mais ? (mais === 1 ? '. E mais 1 resposta' : '. E mais ' + mais + ' respostas') : '');
}

// ----------------------------------------------------------------------------------------------- a linha

function Linha({ vm, l }: DaLinha) {
  const ano = anoDaLinha(l);
  const { li, focou } = useFocoNaLinha(vm.ocupado);
  return (
    <li ref={li} onFocus={focou} className={'afn-resposta' + (ano ? '' : ' afn-resposta-sem-ano')}>
      {ano && <span className="afn-resposta-ano">{ano}</span>}
      {ano && <span className="afn-resposta-onde"><Onde vm={vm} l={l} /></span>}
      <div className="afn-resposta-como">
        {/* a resposta primeiro: assim ela começa no mesmo ponto em todas as linhas */}
        <Como vm={vm} l={l} />
        {l.achadaPor && <span className="fraco">{l.achadaPor}</span>}
      </div>
      <Botao vm={vm} l={l} />
      {vm.retirada?.chave === l.chave && <FormDaRetirada vm={vm} r={vm.retirada} />}
    </li>
  );
}

/** O botão que tinha o foco sumiu (registrou, devolveu, guardou): o foco vai para o da linha, e não para o começo da página. */
function useFocoNaLinha(ocupado: boolean) {
  const li = useRef<HTMLLIElement>(null);
  const ultimo = useRef<HTMLElement | null>(null);
  // sem lista de dependências: o botão some no desenho que vier depois de gravar
  useEffect(() => {
    if (ocupado || !ultimo.current || ultimo.current.isConnected) return;
    ultimo.current = null;
    if (document.activeElement && document.activeElement !== document.body) return;
    (li.current?.querySelector<HTMLElement>('.afn-resposta-botao button') ?? li.current?.querySelector<HTMLElement>('.afn-resposta-onde button'))?.focus({ preventScroll: true });
  });
  return { li, focou: (e: FocusEvent<HTMLElement>) => { ultimo.current = e.target; } };
}

/** O lugar é o link para a fileira, com a caixa apontada. A que está fora das prateleiras não tem fileira: abre a caixa. */
function Onde({ vm, l }: DaLinha) {
  if (l.caso === 'saiu') return l.onde;
  // várias caixas onde guardar: cada lugar uma vez
  const caixas = (l.caixa ? [l.caixa] : l.guardarEm.map(o => o.caixa)).map(c => af.linhaDaCaixa(c, vm.agora));
  if (!caixas.length) return 'Sem caixa';
  // a caixa apontada é a daquele lugar; com mais de uma possível na mesma fileira, nenhuma
  const apontar = (onde: string) => { const ali = caixas.filter(c => c.ondeEsta === onde); return ali.length === 1 ? ali[0].id : undefined; };
  return caixas.filter((c, i) => caixas.findIndex(x => x.ondeEsta === c.ondeEsta) === i).map(({ id, lugar, ondeEsta }, i) => (
    <Fragment key={ondeEsta}>
      {i > 0 && ' ou '}
      <button type="button" className="link-btn" title={lugar ? 'Ver a fileira' : 'Abrir a caixa'} onClick={() => (lugar ? vm.verFileira(lugar, false, apontar(ondeEsta)) : vm.abrirCaixa(id))}>{ondeEsta}</button>
    </Fragment>
  ));
}

/** Sem mês, os meses da caixa e o que está retirado dela; com mês, como ele está. O detalhe (PJ-F, Caixa 002) vem logo
    depois da resposta e antes do resto: depois do Devolver ele sobrava sozinho e longe dos meses. */
function Como({ vm, l }: DaLinha) {
  const detalhe = l.detalhe && <span className="fraco">{l.detalhe}</span>;
  if (l.caso === 'saiu') return <><span className="fraco">{quandoSaiu(l)}</span>{detalhe}</>;
  if (l.caso === 'caixa') return <><span>{l.meses === 'nenhum' ? 'sem envelopes' : l.meses}</span>{detalhe}<CoisasFora vm={vm} fora={l.fora} /></>;
  // o envelope e a caixa inteira, cada um com alguém: cada Devolver precisa do seu texto, e o detalhe fica com o primeiro
  if (l.caso === 'envelope-fora' && l.fora.length > 1) {
    const [x, ...resto] = l.fora;
    return <><TextoDoRetirado texto={x.texto} dias={x.dias} atrasada={x.atrasada} />{detalhe}<CoisasFora vm={vm} fora={[x]} soBotao /><CoisasFora vm={vm} fora={resto} /></>;
  }
  if (l.caso === 'envelope-fora') return <><RespostaDoRetirado l={l} />{detalhe}<CoisasFora vm={vm} fora={l.fora} soBotao /></>;
  if (l.caso === 'envelope-na-caixa') return <><span>{l.resposta}</span>{detalhe}<OutrosFora vm={vm} l={l} /></>;
  return <><span>{l.resposta}</span>{detalhe}<CoisasFora vm={vm} fora={l.fora} /></>;
}

/** "03/2024 com Vitor há 12 dias, na caixa inteira": o que vem depois do tempo continua na cor de atenção. */
function RespostaDoRetirado({ l }: { l: af.LinhaDaBusca }) {
  const [x] = l.fora;
  const tempo = af.haQuantosDias(x.dias), i = l.resposta.lastIndexOf(tempo);
  const fim = i < 0 ? l.resposta.length : i + tempo.length;
  return <span><TextoDoRetirado texto={l.resposta.slice(0, fim)} dias={x.dias} atrasada={x.atrasada} />{fim < l.resposta.length && <span className="afn-retirado">{l.resposta.slice(fim)}</span>}</span>;
}

/** O perguntado está na caixa, mas outro envelope dela não: explica o retirado que a estante mostra. Sem botão, que não é o que se perguntou. */
function OutrosFora({ vm, l }: DaLinha) {
  const fora = l.caixa ? af.linhaDaCaixa(l.caixa, vm.agora).fora : [];
  if (!fora.length) return null;
  // a mesma caixa em duas linhas (dois envelopes do mês): a frase só na primeira, senão parecem dois retirados
  const primeira = vm.gruposDaResposta.flatMap(g => g.linhas).find(x => x.caso === 'envelope-na-caixa' && x.caixa?.id === l.caixa?.id);
  if (primeira && primeira.chave !== l.chave) return null;
  const [x] = fora, mais = fora.length - 1;
  // o prazo desce inteiro: "há 2" numa linha e "dias" na outra não se lê
  const tempo = af.haQuantosDias(x.dias);
  return <span className="fraco">{x.texto.replace(tempo, tempo.replace(/ /g, '\u00a0'))}{mais > 0 && (mais === 1 ? ' e mais 1 retirado' : ' e mais ' + mais + ' retirados')}</span>;
}

/** O botão da linha, à direita: guardar, criar a caixa ou retirar. */
function Botao({ vm, l }: DaLinha) {
  const botao = botaoDaLinha(vm, l);
  return botao && <div className="afn-resposta-botao">{botao}</div>;
}

function botaoDaLinha(vm: ArquivoNovo, l: af.LinhaDaBusca): ReactNode {
  const { ref, criar, guardarEm, caixa } = l;
  if (ref && guardarEm.length === 1) {
    return <button type="button" className="btn btn-outline btn-sm" title={guardarEm[0].aviso || undefined} disabled={vm.ocupado} onClick={() => void vm.guardarNaCaixa(ref, guardarEm[0])}>Guardar na caixa {guardarEm[0].numero}</button>;
  }
  if (ref && guardarEm.length) {
    return (
      <MenuSuspenso rotulo="Guardar" titulo="Guardar na caixa" className="btn btn-outline btn-sm" flutuante direita
        itens={guardarEm.map(o => ({ rotulo: 'Caixa ' + o.numero + ' · ' + o.local, dica: o.aviso || undefined, desabilitado: vm.ocupado, onClick: () => void vm.guardarNaCaixa(ref, o) }))} />
    );
  }
  if (criar) {
    // o impresso sem caixa cria a dele já com o envelope dentro, na janela do envelope
    const abrir = () => (ref && l.caso === 'envelope-impresso' ? vm.abrirEnvelope(af.codigoDoEnvelope(ref)) : vm.abrirCadastro({ lugar: null, empresa: criar }));
    return <button type="button" className="btn btn-outline btn-sm" onClick={abrir}>Criar a caixa</button>;
  }
  if (!caixa || af.saiuDoEscritorio(caixa) || af.retiradaAberta(caixa.retiradas)) return null;
  // com mês, vai direto; sem mês (ou com o mês já retirado), pergunta o que levar
  if (ref && l.retirar) return <button type="button" className="btn btn-outline btn-sm" disabled={vm.ocupado} onClick={() => vm.comecarRetirada(l)}>Retirar</button>;
  const itens = af.opcoesDeRetirada(caixa, vm.agora).flatMap<ItemMenu>((o, i) => [
    ...(i > 0 && o.alvo.envelope == null ? ['separador' as const] : []),
    { rotulo: o.rotulo, desabilitado: o.desligada || vm.ocupado, onClick: () => vm.comecarRetirada(l, o) },
  ]);
  return <MenuSuspenso rotulo="Retirar" titulo="O que retirar" className="btn btn-outline btn-sm" flutuante direita itens={itens} />;
}

/** Embaixo da linha: o que vai ser levado, quem leva (já com o meu nome) e para quê. Enter registra, Esc desiste. */
function FormDaRetirada({ vm, r }: { vm: ArquivoNovo; r: NonNullable<ArquivoNovo['retirada']> }) {
  const idDeQuem = useId();
  // no toque, com o nome já preenchido, o teclado não abre por cima da resposta
  const comCursor = !r.quem.trim() || !window.matchMedia?.('(pointer: coarse)').matches;
  const desistir = (form: HTMLFormElement | null) => {
    form?.closest('li')?.querySelector<HTMLElement>('.afn-resposta-botao button')?.focus();
    vm.cancelarRetirada();
  };
  return (
    <form className="afn-retirada" aria-label={'Retirar: ' + r.rotulo} onSubmit={e => { e.preventDefault(); if (r.quem.trim() && !vm.ocupado) void vm.confirmarRetirada(); }}
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); desistir(e.currentTarget); } }}>
      <span>Retirar: <strong>{r.rotulo}</strong></span>
      <label htmlFor={idDeQuem}>Quem leva</label>
      <input id={idDeQuem} type="text" value={r.quem} onChange={e => vm.mudarRetirada({ quem: e.target.value })} maxLength={80} autoFocus={comCursor} onFocus={e => e.target.select()} />
      <input type="text" value={r.motivo} onChange={e => vm.mudarRetirada({ motivo: e.target.value })} placeholder="Para quê (opcional)" aria-label="Para quê" maxLength={120} />
      {/* juntos: os dois só passam para a linha de baixo ao mesmo tempo, com qualquer nome e largura */}
      <span className="afn-retirada-botoes">
        <button type="submit" className="btn btn-primary btn-sm" disabled={!r.quem.trim() || vm.ocupado}>Registrar</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={e => desistir(e.currentTarget.form)}>Cancelar</button>
      </span>
    </form>
  );
}

// ----------------------------------------------------------------------------------------------- sem resposta e embaixo dela

/** O que não há e, com o código pela metade, os que começam assim ("Seria a 901, 902 ou 903?"). */
function NadaAchado({ vm, r }: { vm: ArquivoNovo; r: af.RespostaDaBusca }) {
  const codigos = r.comecamCom;
  return (
    <p className="dp-vazio afn-resposta-nada">
      {r.vazio}
      {codigos.length > 0 && <> Seria a {codigos.map((c, i) => (
        <Fragment key={c}>{antesDoCodigo(i, codigos.length)}<button type="button" className="link-btn" onClick={() => vm.completarBusca(c)}>{c}</button></Fragment>
      ))}?</>}
    </p>
  );
}

/** O outro sentido do que foi digitado e as empresas que o nome achou e que ainda não têm caixa. */
function Embaixo({ vm, r }: { vm: ArquivoNovo; r: af.RespostaDaBusca }) {
  // o rótulo tem o texto da busca: com outra busca, a lista volta fechada
  const [aberta, setAberta] = useState({ rotulo: '', quantas: 0 });
  const { tambem, semCaixa } = r;
  if (!tambem && !semCaixa.rotulo) return null;
  const quantas = aberta.rotulo === semCaixa.rotulo ? aberta.quantas : 0;
  const mostrar = (n: number) => setAberta({ rotulo: semCaixa.rotulo, quantas: n });
  return (
    <>
      <div className="afn-resposta-embaixo">
        {tambem && <button type="button" className="link-btn" onClick={() => vm.mudarBusca(tambem.texto)}>{tambem.rotulo}</button>}
        {semCaixa.rotulo && <button type="button" className="link-btn" aria-expanded={quantas > 0} onClick={() => mostrar(quantas ? 0 : LINHAS_POR_VEZ)}>{semCaixa.rotulo}</button>}
      </div>
      {quantas > 0 && (
        <>
          <ul className="afn-respostas" aria-label="Empresas sem caixa">{semCaixa.empresas.slice(0, quantas).map(e => <SemCaixa key={e.codigo} vm={vm} e={e} pedido={r.pedido} />)}</ul>
          <MaisLinhas faltam={Math.max(0, semCaixa.empresas.length - quantas)} mostrar={() => mostrar(quantas + LINHAS_POR_VEZ)} />
        </>
      )}
    </>
  );
}

function SemCaixa({ vm, e, pedido }: { vm: ArquivoNovo; e: af.EmpresaDoArquivo; pedido: af.PedidoDaBusca }) {
  const esteAno = Number(formatos.diaEmBrasilia(vm.agora).slice(0, 4));
  const { ano, departamento } = pedido.tipo === 'empresa' ? pedido : { ano: null, departamento: undefined };
  const empresa = { codigo: e.codigo, ano: ano ?? esteAno, departamento: departamento ?? 'Fiscal' as const };
  return (
    <li className="afn-resposta afn-resposta-sem-ano">
      <div className="afn-resposta-como"><span><Empresa codigo={e.codigo} nome={e.nome} /></span></div>
      {/* como na resposta: não se cria caixa para depois do ano que vem */}
      {empresa.ano <= esteAno + 1 && <div className="afn-resposta-botao"><button type="button" className="btn btn-outline btn-sm" onClick={() => vm.abrirCadastro({ lugar: null, empresa })}>Criar a caixa</button></div>}
    </li>
  );
}
