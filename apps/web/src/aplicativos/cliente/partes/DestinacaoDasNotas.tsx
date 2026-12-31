// As notas de entrada do mês, cada uma com o destino dela (30/12/2026: "tenta fazer isso em uma interface clean"). Ao dividir, todos os itens
// vêm marcados. A pessoa só mexe na quantidade, e o valor é sempre calculado, nunca um campo (31/12/2026: "essa parte da destinacao ainda acho
// confusa, principalmente por editar o campo, nao queria isso, editar apenas as quantidades"). Embaixo, só o que vai e o que sobra.
// A quantidade se escolhe no menos e no mais, descontando do saldo na hora, e cada nota tem o fechamento dela: o total por destino e o que
// falta, com o resto num clique (o que não chegou é "Não recebi", à parte dos destinos); no fim da lista, o total do mês (30/12/2026: "meio que descontando no saldo que tem da nota... e
// entregando um total no final e fechando no final, para nao faltar info"). Avisa o que falta, nunca trava o envio.
// 31/12/2026 ("prefiro o modelo anterior, porem melhorado"): a mesma lista, com os destinos já à mostra em cada nota: um toque manda a nota
// inteira, "Dividir" abre os itens, e no alto dá para mandar de uma vez todas as que ainda não têm destino, com Desfazer.
import { areaCliente as ac } from '@nads/core';
import { Icone } from '@nads/ui';
import { useId, useRef, useState, type ReactNode } from 'react';
import { semCaixaAlta } from '../telas/useAdministrativo';
import { useVisualizar } from '../telas/useVisualizar';
import { IconeDoArquivo } from './IconeDoArquivo';
import { JanelaDoArquivo } from './JanelaDoArquivo';
import type { useDestinacao } from './useDestinacao';
import './destinacaoDasNotas.css';

const reais = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** quantas notas aparecem de cada vez */
const DE_CADA_VEZ = 10;
/** e quantos itens da nota aberta, antes do "Mostrar todos": a janela já rola, a lista não rola dentro dela */
const ITENS_A_VISTA = 10;

export function DestinacaoDasNotas({ vm, trava }: { vm: ReturnType<typeof useDestinacao>; /** as entradas são obrigatórias e ainda faltam: não dá para dizer "pode enviar assim" */ trava: boolean }) {
  const [aberta, setAberta] = useState('');
  const [quantas, setQuantas] = useState(DE_CADA_VEZ);
  /** só as que não tinham fechado no clique: a que fecha continua na tela, para a pessoa ver que fechou */
  const [so, setSo] = useState<readonly string[] | null>(null);
  const alto = useRef<HTMLElement>(null);
  /** as que foram de uma vez só, para o Desfazer */
  const [foram, setForam] = useState<{ chaves: readonly string[]; destino: ac.DestinoDaNota } | null>(null);
  /** o PDF abre por cima da janela, e a lista fica como estava */
  const vista = useVisualizar();
  if (vm.carregando) return <p className="cli-dest-aviso" role="status"><span className="btn-spinner" aria-hidden="true" />Buscando as notas do mês</p>;
  if (!vm.notas.length) return null;
  const { resumo } = vm, fechadas = vm.notas.length - resumo.abertas.length;
  const lista = so ? vm.notas.filter(n => so.includes(n.chave)) : vm.notas;
  const semNada = vm.notas.filter(n => !vm.destinos[n.chave]?.length);
  /** depois de mexer em alguma delas, desfazer levaria junto a mudança */
  const daParaDesfazer = !!foram && foram.chaves.every(k => vm.destinos[k]?.length === 1 && vm.destinos[k][0].destino === foram.destino);
  const filtrar = (chaves: readonly string[] | null) => { setSo(chaves); setAberta(''); setQuantas(DE_CADA_VEZ); alto.current?.scrollIntoView({ block: 'start' }); };
  return (
    <section ref={alto} className="cli-dest" aria-label="Notas de entrada do mês">
      <div className="cli-dest-alto">
        <span>{!resumo.abertas.length ? (vm.notas.length === 1 ? 'A nota do mês fechou' : 'Todas as ' + vm.notas.length + ' notas fechadas') : fechadas + ' de ' + contar(vm.notas.length, 'nota fechada', 'notas fechadas')}</span>
        <span role="status" className={'cli-dest-estado ' + vm.estado}>
          {vm.estado === 'salvando' ? 'Salvando…' : vm.estado === 'salvo' ? <><Icone nome="check" width={14} height={14} />Salvo</>
            : vm.estado === 'erro' && <>Não salvou <button type="button" onClick={vm.tentarDeNovo}>Tentar de novo</button></>}
        </span>
      </div>
      {daParaDesfazer && foram ? (
        <div className="cli-dest-todas foi" role="status"><span>{contar(foram.chaves.length, 'nota foi', 'notas foram')} para {ac.rotuloDoDestino(foram.destino)}</span><button type="button" className="cli-dest-botao" onClick={() => { vm.limpar(foram.chaves); setForam(null); }}>Desfazer</button></div>
      ) : semNada.length > 1 && !so && (
        <div className="cli-dest-todas">
          <span>{semNada.length === vm.notas.length ? 'Todas foram para o mesmo destino?' : 'As ' + semNada.length + ' que faltam foram para o mesmo destino?'}</span>
          <Destinos rotulo={'Mandar as ' + semNada.length + ' notas sem destino'} quais={ac.DESTINOS_DA_NOTA.map(d => d.id)} escolher={d => { vm.todas(semNada, d); setForam({ chaves: semNada.map(n => n.chave), destino: d }); setAberta(''); }} />
        </div>
      )}
      {resumo.comSaldo.notas.length > 0 && (
        <div className="cli-dest-aviso-saldo">
          <span><b>{contar(resumo.comSaldo.notas.length, 'nota', 'notas')} com saldo</b>{resumo.comSaldo.valor > 0 && <span className="cli-dest-valor">R$ {reais(resumo.comSaldo.valor)}</span>}</span>
          <button type="button" className="cli-dest-botao" onClick={() => filtrar(so ? null : resumo.comSaldo.notas)}>{so ? 'Mostrar todas' : resumo.comSaldo.notas.length === 1 ? 'Ver a nota' : 'Ver as notas'}</button>
        </div>
      )}
      <ul>
        {lista.slice(0, quantas).map(n => {
          const partes = ac.porDestino(n, vm.destinos[n.chave] ?? []);
          return (
            <li key={n.chave} className={'cli-dest-nota' + (aberta === n.chave ? ' aberta' : '')}>
              <div className="cli-dest-linha">
                <span className="cli-dest-quem"><b>{semCaixaAlta(n.fornecedor)}</b><small>NF {n.numero} · {n.data}</small></span>
                <span className="cli-dest-valor">R$ {reais(n.valor)}</span>
                {/* os itens saem do XML, o mesmo que desenha o PDF: sem eles, ainda não há o que abrir */}
                {n.itens.length > 0 && (
                  <button type="button" className="cli-dest-pdf" disabled={!!vista.abrindo} title="Ver o PDF da nota" aria-label={'Ver o PDF da nota ' + n.numero} onClick={() => vista.ver(n.chave, () => vm.pdf(n))}>
                    {vista.abrindo === n.chave ? <span className="btn-spinner" aria-hidden="true" /> : <IconeDoArquivo formato="PDF" tamanho={28} />}
                  </button>
                )}
              </div>
              {vista.abrindo === n.chave && <p className="cli-dest-buscando" role="status">Buscando o PDF, o primeiro do mês pode levar um minuto</p>}
              {partes.map(p => (
                <div key={p.destino} className={'cli-dest-parte' + (p.destino === ac.NAO_RECEBIDA ? ' cli-dest-nao' : '')}>
                  <span><b>{inteira(n, partes) && !nadaChegou(partes) && <Icone nome="check" width={15} height={15} />}{nadaChegou(partes) && ac.saldoDaNota(n, partes).fechada ? 'Nota não recebida' : ac.rotuloDoDestino(p.destino)}</b>{p.itens.length > 0 && (p.itens.length < n.itens.length || p.quantidades) && <small>{p.itens.map(k => ac.itemDaParte(n, partes, p, k, semCaixaAlta(n.itens[k]?.nome ?? ''))).join(', ')}</small>}</span>
                  <span className="cli-dest-un">{junto(ac.quantidadeDoDestino(n, partes, p))}</span>
                  <span className="cli-dest-valor">R$ {reais(p.valor)}</span>
                  <button type="button" title="Remover" aria-label={'Remover ' + ac.rotuloDoDestino(p.destino) + ' da nota ' + n.numero} onClick={() => vm.tirar(n, p.destino)}><Icone nome="x" width={15} height={15} /></button>
                </div>
              ))}
              {aberta === n.chave
                ? <NovaDestinacao nota={n} partes={partes} cancelar={() => setAberta('')} adicionar={d => { vm.adicionar(n, d); setAberta(''); }} />
                : <Fechamento nota={n} partes={partes} abrir={() => setAberta(n.chave)} fechar={d => vm.fecharComOResto(n, d)} />}
            </li>
          );
        })}
      </ul>
      {lista.length > quantas && <button type="button" className="cli-dest-botao cli-dest-ver" onClick={() => setQuantas(q => q + DE_CADA_VEZ)}>Mostrar mais {Math.min(DE_CADA_VEZ, lista.length - quantas)}</button>}
      {so && <button type="button" className="cli-dest-botao cli-dest-ver" onClick={() => filtrar(null)}>Mostrar todas as notas</button>}
      <div className="cli-dest-mes" role="group" aria-label="Total do mês">
        <b>Total do mês</b>
        {resumo.destinos.map(d => <p key={d.destino}><span>{ac.rotuloDoDestino(d.destino)}<small>{contar(d.notas, 'nota', 'notas')}</small></span><span className="cli-dest-valor">R$ {reais(d.valor)}</span></p>)}
        {resumo.naoRecebidas.notas > 0 && <p className="cli-dest-nao"><span>Não recebi<small>{contar(resumo.naoRecebidas.notas, 'nota', 'notas')}</small></span><span className="cli-dest-valor">R$ {reais(resumo.naoRecebidas.valor)}</span></p>}
        {resumo.semDestino > 0 && <p><span>Sem destino</span><span className="cli-dest-valor">R$ {reais(resumo.semDestino)}</span></p>}
        <p className="cli-dest-soma"><span>Todas as notas<small>{contar(vm.notas.length, 'nota', 'notas')}</small></span><span className="cli-dest-valor">R$ {reais(resumo.total)}</span></p>
        {resumo.abertas.length > 0 ? (
          <div className="cli-dest-abertas">
            <span>{resumo.abertas.length === 1 ? '1 nota ainda não fechou' : resumo.abertas.length + ' notas ainda não fecharam'}{!trava && <small>Não trava o envio, pode completar depois</small>}</span>
            {resumo.abertas.length < vm.notas.length && !so && <button type="button" className="cli-dest-botao" onClick={() => filtrar(resumo.abertas)}>Ver só {resumo.abertas.length === 1 ? 'ela' : 'elas'}</button>}
          </div>
        ) : <p className="cli-dest-fechou"><span><Icone nome="check" width={15} height={15} />Tudo fechado</span></p>}
      </div>
      {vista.aberto && <JanelaDoArquivo arquivo={vista.aberto} onBaixar={vista.baixar} onFechar={vista.fechar} />}
    </section>
  );
}

/** a quantidade só quebra a linha entre uma unidade e outra */
const junto = (t: string) => t.replace(/(\d) /g, '$1\u00a0');
/** a nota inteira não chegou: uma linha só, "Nota não recebida", sem o certinho verde */
const nadaChegou = (partes: readonly ac.Destinacao[]) => partes.every(p => p.destino === ac.NAO_RECEBIDA);
/** a nota toda num destino só: uma linha, com o certinho nela */
const inteira = (nota: ac.NotaDeEntrada, partes: readonly ac.Destinacao[]) => partes.length === 1 && ac.saldoDaNota(nota, partes).fechada;
const contar = (n: number, um: string, varios: string) => n.toLocaleString('pt-BR') + ' ' + (n === 1 ? um : varios);
/** '14 un de Camiseta, 6 un de Detergente e mais 3' */
function osQueFaltam(nota: ac.NotaDeEntrada, itens: ac.SaldoDaNota['itens']): string {
  const nomes = itens.slice(0, 3).map(x => (x.quantidade ? x.quantidade + ' de ' : '') + semCaixaAlta(nota.itens[x.i].nome));
  return nomes.join(', ') + (itens.length > 3 ? ' e mais ' + (itens.length - 3) : '');
}

/** Os destinos à mostra: um toque resolve. */
function Destinos({ rotulo, quais, escolher, naoRecebi = 'Não recebi', children }: { rotulo: string; quais: readonly ac.DestinoDaNota[]; escolher: (d: ac.DestinoDaNota) => void; naoRecebi?: string; children?: ReactNode }) {
  return (
    <div className="cli-dest-resto" role="group" aria-label={rotulo}>
      {quais.map(d => <button key={d} type="button" className={d === ac.NAO_RECEBIDA ? 'cli-dest-nao' : ''} onClick={() => escolher(d)}>{d === ac.NAO_RECEBIDA ? naoRecebi : ac.rotuloDoDestino(d)}</button>)}
      {children}
    </div>
  );
}

/** O fim de cada nota: fechou, quieta, ou o saldo em amarelo, com o que falta e os destinos do resto (30/12/2026: "quando tiver saldo,
 *  deixa isso aparente"). A que nem começou não tem saldo: os destinos, para a nota inteira, e o "Dividir". */
function Fechamento({ nota, partes, abrir, fechar }: { nota: ac.NotaDeEntrada; partes: readonly ac.Destinacao[]; abrir: () => void; fechar: (d: ac.DestinoDaNota) => void }) {
  if (!partes.length) return (
    <Destinos rotulo={'Destino da nota ' + nota.numero} quais={ac.OPCOES_DA_NOTA.map(d => d.id)} escolher={fechar}>
      {ac.podeDividir(nota) && <button type="button" className="cli-dest-botao" title="Dividir a nota em mais de um destino" aria-label={'Dividir a nota ' + nota.numero} onClick={abrir}>Dividir</button>}
    </Destinos>
  );
  const s = ac.saldoDaNota(nota, partes);
  if (s.fechada) return partes.length === 1 ? null : <div className="cli-dest-parte cli-dest-soma cli-dest-quieta"><span><b><Icone nome="check" width={15} height={15} />Nota fechada</b></span><span className="cli-dest-un">{junto(ac.quantidadeDaNota(nota))}</span><span className="cli-dest-valor">R$ {reais(nota.valor)}</span></div>;
  const oQueFalta = osQueFaltam(nota, s.itens);
  return (
    <div className="cli-dest-faixa">
      <div className="cli-dest-sobra">
        <span>
          <b>Saldo de {s.falta > 0 ? 'R$\u00a0' + reais(s.falta) : junto(s.quantidadeQueFalta) || contar(s.itens.length, 'item', 'itens')}</b>
          <small>{!nota.itens.length ? 'Falta o destino desta parte' : !s.itens.length ? 'Os itens já foram, falta só o valor' : s.itens.length === 1 ? 'Falta ' + oQueFalta : 'Faltam ' + s.itens.length + ' itens, ' + oQueFalta}</small>
        </span>
      </div>
      <Destinos rotulo={'Mandar o resto da nota ' + nota.numero} quais={ac.destinosDoResto(nota, partes)} escolher={fechar} naoRecebi="Não recebi o resto">
        {ac.podeDividir(nota, partes) && <button type="button" className="cli-dest-botao" onClick={abrir}>Escolher os itens</button>}
      </Destinos>
    </div>
  );
}

/** O pé da nota aberta, em duas linhas: o que vai para este destino e o que sobra (ou que a nota fecha). */
function Resumo({ nota, partes, nova }: { nota: ac.NotaDeEntrada; partes: readonly ac.Destinacao[]; nova: ac.Destinacao }) {
  const s = ac.saldoDaNota(nota, nova.itens.length ? [...partes, nova] : partes);
  const dosItens = nova.itens.reduce((t, i) => t + ac.valorDoItem(nota, partes, i, nova.quantidades?.[i]), 0);
  /** o frete e o que mais a nota cobra vão com os últimos itens; diferença de centavos é só arredondamento */
  const aMais = nova.valor - dosItens > nova.itens.length / 100 ? nova.valor - dosItens : 0;
  const vai = nova.destino === ac.NAO_RECEBIDA ? 'Não recebi' : 'Vai para ' + (ac.rotuloDoDestino(nova.destino) || 'este destino');
  return (
    <div className="cli-dest-resumo" role="status">
      <div className="cli-dest-parte">
        <span><b>{vai}</b>{aMais > 0 && <small>Com R$ {reais(aMais)} de frete e outros valores da nota</small>}</span>
        <span className="cli-dest-un">{nova.itens.length > 0 && (junto(ac.quantidadeDoDestino(nota, [...partes, nova], nova)) || contar(nova.itens.length, 'item', 'itens'))}</span>
        <span className="cli-dest-valor">R$ {reais(nova.valor)}</span>
      </div>
      {s.fechada && !s.itens.length ? <div className="cli-dest-parte cli-dest-fechou"><span><b><Icone nome="check" width={15} height={15} />Não sobra nada, a nota fecha</b></span></div> : (
        <div className="cli-dest-parte cli-dest-falta">
          <span><b>Sobra</b></span>
          <span className="cli-dest-un">{junto(s.quantidadeQueFalta) || contar(s.itens.length, 'item', 'itens')}</span><span className="cli-dest-valor">R$ {reais(s.falta)}</span>
        </div>
      )}
    </div>
  );
}

const escrever = (q: number) => q.toLocaleString('pt-BR', { maximumFractionDigits: 3, useGrouping: false });
const ler = (t: string) => Number(t.replace(/\./g, '').replace(',', '.')) || 0;
const emOrdem = (itens: readonly number[]) => [...new Set(itens)].sort((a, b) => a - b);

function NovaDestinacao({ nota, partes, adicionar, cancelar }: { nota: ac.NotaDeEntrada; partes: readonly ac.Destinacao[]; adicionar: (d: ac.Destinacao) => void; cancelar: () => void }) {
  const id = useId();
  /** só o que ainda tem o que destinar; o que já foi está nas linhas de cima */
  const livres = ac.itensLivres(nota, partes);
  const [destino, setDestino] = useState<ac.DestinoDaNota | ''>('');
  const [itens, setItens] = useState<number[]>(livres);
  const [todosAVista, setTodosAVista] = useState(livres.length <= ITENS_A_VISTA);
  const [erro, setErro] = useState('');
  /** o que a pessoa escolheu na quantidade; sem escolher, vai tudo o que resta do item */
  const [escritas, setEscritas] = useState<Record<number, string>>({});
  const quantidades: Record<string, number> = Object.fromEntries(itens.flatMap(i => {
    const livre = ac.quantidadeLivre(nota, partes, i);
    return livre ? [[i, escritas[i] === undefined ? livre : ler(escritas[i])]] : [];
  }));
  const mudar = (novos: readonly number[], novas: Record<number, string>) => { setItens(emOrdem(novos)); setEscritas(novas); setErro(''); };
  const sem = (i: number) => { const novas = { ...escritas }; delete novas[i]; return novas; };
  const marcar = (i: number, sim: boolean) => mudar(sim ? [...itens, i] : itens.filter(x => x !== i), sem(i));
  /** zero é o item fora deste destino */
  const escolher = (i: number, q: number, livre: number) => {
    if (q <= 0) { marcar(i, false); return; }
    mudar([...itens, i], q === livre ? sem(i) : { ...escritas, [i]: escrever(q) });
  };
  /** escreveu mais do que resta: a linha avisa e não há conta para mostrar */
  const passou = itens.some(i => quantidades[i] > (ac.quantidadeLivre(nota, partes, i) ?? Infinity));
  const todos = livres.every(i => itens.includes(i) && (quantidades[i] === undefined || quantidades[i] === ac.quantidadeLivre(nota, partes, i)));
  const valor = itens.length ? ac.valorDosItens(nota, partes, itens, quantidades) : 0;

  function confirmar() {
    const e = ac.erroDaDestinacao(nota, partes, { destino, valor, itens, quantidades });
    if (e || !destino) { setErro(e); return; }
    const parciais = ac.quantidadesParciais(nota, itens, quantidades);
    adicionar({ destino, valor, itens, ...(parciais ? { quantidades: parciais } : {}) });
  }
  return (
    <div className="cli-dest-nova" role="group" aria-label={'Nova destinação da nota ' + nota.numero}>
      <div className="cli-dest-destinos" role="radiogroup" aria-label="Destino">
        {ac.OPCOES_DA_NOTA.map((d, k) => (
          <label key={d.id} className={(d.id === ac.NAO_RECEBIDA ? 'cli-dest-nao' : '') + (destino === d.id ? ' ligado' : '')}>
            <input type="radio" className="sr-only" name={id} autoFocus={k === 0} checked={destino === d.id} onChange={() => { setDestino(d.id); setErro(''); }} />{d.rotulo}
          </label>
        ))}
      </div>
      <fieldset className="cli-dest-itens">
        <legend>{destino === ac.NAO_RECEBIDA ? 'O que você não recebeu' : 'O que vai para este destino'}</legend>
        {/* as colunas com nome (30/12/2026: "ta so um pouco ruim de ver, as quantidas e algo do tipo") */}
        <div className="cli-dest-item cli-dest-cab">
          {livres.length > 1 ? <label><input type="checkbox" checked={todos} onChange={() => mudar(todos ? [] : livres, {})} /><span>{partes.length ? 'Tudo o que resta' : 'Todos os itens'}</span></label> : <span>Item</span>}
          <span className="cli-dest-col" aria-hidden="true">Quantidade</span><span className="cli-dest-valor" aria-hidden="true">Valor</span>
        </div>
        {(todosAVista ? livres : livres.slice(0, ITENS_A_VISTA)).map(i => {
          const item = nota.itens[i], livre = ac.quantidadeLivre(nota, partes, i), marcado = itens.includes(i), nome = semCaixaAlta(item.nome);
          const vai = marcado ? quantidades[i] ?? 0 : 0, sobra = livre ? Math.round((livre - vai) * 1000) / 1000 : 0;
          return (
            <div key={i} className="cli-dest-item">
              <label>
                <input type="checkbox" checked={marcado} onChange={() => marcar(i, !marcado)} />
                <span>{nome}
                  {livre && (sobra < 0 ? <small className="passou">Só {livre === 1 ? 'resta' : 'restam'} {ac.quantidadeDoItem(item, livre)}</small>
                    : vai && sobra > 0 ? <small className="sobra">{sobra <= 1 ? 'sobra ' : 'sobram '}{escrever(sobra)} de {ac.quantidadeDoItem(item)}</small>
                      : <small>{livre === item.quantidade ? '' : escrever(livre) + ' de '}{ac.quantidadeDoItem(item)}</small>)}
                </span>
              </label>
              {livre ? (
                <span className="cli-dest-qtd">
                  <button type="button" aria-label={'Menos ' + nome} disabled={!vai} onClick={() => escolher(i, ac.passoDaQuantidade(Math.min(vai, livre + 1), livre, -1), livre)}><Icone nome="menos" width={16} height={16} /></button>
                  <input type="text" inputMode="decimal" aria-label={'Quantidade de ' + nome} value={marcado ? escritas[i] ?? escrever(livre) : '0'}
                    onFocus={e => e.target.select()} onChange={e => mudar([...itens, i], { ...escritas, [i]: e.target.value.replace(/[^\d,.]/g, '').slice(0, 10) })}
                    onBlur={() => { if (marcado && !vai) marcar(i, false); }} />
                  <button type="button" aria-label={'Mais ' + nome} disabled={vai >= livre} onClick={() => escolher(i, ac.passoDaQuantidade(vai, livre, 1), livre)}><Icone nome="plus" width={16} height={16} /></button>
                </span>
              ) : <span className="cli-dest-un">{marcado ? 'Tudo' : ''}</span>}
              <span className="cli-dest-valor">R$ {reais(!marcado ? 0 : livre ? ac.valorDoItem(nota, partes, i, vai) : ac.valorDoItem(nota, partes, i))}</span>
            </div>
          );
        })}
        {!todosAVista && <button type="button" className="cli-dest-botao cli-dest-ver" onClick={() => setTodosAVista(true)}>Mostrar todos os {livres.length} itens</button>}
      </fieldset>
      {!passou && <Resumo nota={nota} partes={partes} nova={{ destino: destino as ac.DestinoDaNota, valor, itens, quantidades }} />}
      {erro && <p className="cli-rec-erro" role="alert">{erro}</p>}
      <span className="cli-dest-acoes">
        <button type="button" className="cli-q-pilula cli-dest-branco" onClick={cancelar}>Cancelar</button>
        <button type="button" className="cli-q-pilula cli-dest-branco" onClick={confirmar}>Adicionar</button>
      </span>
    </div>
  );
}
