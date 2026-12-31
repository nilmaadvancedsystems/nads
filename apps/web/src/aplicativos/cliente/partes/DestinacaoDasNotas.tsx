// As notas de entrada do mês, cada uma com o "Adicionar destinação" (30/12/2026: "coloca um botao de adicionar destinacao, ai ele coloca o
// valor e os itens daquela nota, tenta fazer isso em uma interface clean"): o destino, os itens e o valor. Todos os itens vêm marcados, com
// o valor todo; tirou item, o valor acompanha. Com mais de um destino, os itens são obrigatórios (a regra é do core).
// A quantidade se escolhe no menos e no mais, descontando do saldo na hora, e cada nota tem o fechamento dela: o total por destino e o que
// falta, com o resto num clique (o que não chegou é "Não recebi", à parte dos destinos); no fim da lista, o total do mês (30/12/2026: "meio que descontando no saldo que tem da nota... e
// entregando um total no final e fechando no final, para nao faltar info"). Avisa o que falta, nunca trava o envio.
// 31/12/2026 ("prefiro o modelo anterior, porem melhorado"): a mesma lista, com os destinos já à mostra em cada nota: um toque manda a nota
// inteira, "Dividir" abre os itens, e no alto dá para mandar de uma vez todas as que ainda não têm destino, com Desfazer.
import { areaCliente as ac } from '@nads/core';
import { CampoReais, Icone } from '@nads/ui';
import { useId, useRef, useState, type ReactNode } from 'react';
import { semCaixaAlta } from '../telas/useAdministrativo';
import type { useDestinacao } from './useDestinacao';
import './destinacaoDasNotas.css';

const reais = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numero = (t: string) => Number(t.replace(/\D/g, '')) / 100;
/** quantas notas aparecem de cada vez */
const DE_CADA_VEZ = 10;

export function DestinacaoDasNotas({ vm, trava }: { vm: ReturnType<typeof useDestinacao>; /** as entradas são obrigatórias e ainda faltam: não dá para dizer "pode enviar assim" */ trava: boolean }) {
  const [aberta, setAberta] = useState('');
  const [quantas, setQuantas] = useState(DE_CADA_VEZ);
  /** só as que não tinham fechado no clique: a que fecha continua na tela, para a pessoa ver que fechou */
  const [so, setSo] = useState<readonly string[] | null>(null);
  const alto = useRef<HTMLElement>(null);
  /** as que foram de uma vez só, para o Desfazer */
  const [foram, setForam] = useState<{ chaves: readonly string[]; destino: ac.DestinoDaNota } | null>(null);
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
              </div>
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
      <button type="button" className="cli-dest-botao" title="Dividir a nota em mais de um destino" aria-label={'Dividir a nota ' + nota.numero} onClick={abrir}>Dividir</button>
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
          <small>{!s.itens.length ? 'Os itens já foram, falta só o valor' : s.itens.length === 1 ? 'Falta ' + oQueFalta : 'Faltam ' + s.itens.length + ' itens, ' + oQueFalta}</small>
        </span>
      </div>
      <Destinos rotulo={'Mandar o resto da nota ' + nota.numero} quais={ac.destinosDoResto(nota, partes)} escolher={fechar} naoRecebi="Não recebi o resto">
        {s.falta > 0 && <button type="button" className="cli-dest-botao" onClick={abrir}>{s.itens.length ? 'Escolher os itens' : 'Escolher o valor'}</button>}
      </Destinos>
    </div>
  );
}

/** Enquanto escolhe: quanto da nota já foi e o saldo, na quantidade e no valor. */
function Saldo({ nota, partes }: { nota: ac.NotaDeEntrada; partes: readonly ac.Destinacao[] }) {
  const s = ac.saldoDaNota(nota, partes);
  return (
    <div className="cli-dest-saldo" role="status">
      <div className="cli-dest-parte cli-dest-soma"><span>Com este, já foi</span><span className="cli-dest-un">{junto(s.quantidadeQueFoi)}</span><span className="cli-dest-valor">R$ {reais(s.foi)}</span></div>
      {s.fechada ? <div className="cli-dest-parte cli-dest-fechou"><span><b><Icone nome="check" width={15} height={15} />Fecha a nota</b></span></div> : (
        <div className="cli-dest-parte cli-dest-falta">
          <span><b>Saldo</b>{s.falta > 0 && !s.itens.length && <small>Os itens já foram, falta só o valor</small>}</span>
          <span className="cli-dest-un">{junto(s.quantidadeQueFalta)}</span><span className="cli-dest-valor">R$ {reais(s.falta)}</span>
        </div>
      )}
    </div>
  );
}

const escrever = (q: number) => q.toLocaleString('pt-BR', { maximumFractionDigits: 3, useGrouping: false });
const ler = (t: string) => Number(t.replace(/\./g, '').replace(',', '.')) || 0;

function NovaDestinacao({ nota, partes, adicionar, cancelar }: { nota: ac.NotaDeEntrada; partes: readonly ac.Destinacao[]; adicionar: (d: ac.Destinacao) => void; cancelar: () => void }) {
  const id = useId();
  const livres = ac.itensLivres(nota, partes);
  const paraMarcar = livres.length ? livres : nota.itens.map((_, i) => i);
  const [destino, setDestino] = useState('');
  const [itens, setItens] = useState<number[]>(paraMarcar);
  const [valor, setValor] = useState(() => reais(ac.faltaDestinar(nota, partes)));
  const [erro, setErro] = useState('');
  /** o que a pessoa escolheu na quantidade; sem escolher, vai tudo o que resta do item */
  const [escritas, setEscritas] = useState<Record<number, string>>({});
  const quantidadesDe = (quais: readonly number[], de: Record<number, string>) => Object.fromEntries(quais.flatMap(i => {
    const livre = ac.quantidadeLivre(nota, partes, i);
    return livre ? [[i, de[i] === undefined ? livre : ler(de[i])]] : [];
  })) as Record<string, number>;
  const mudar = (novos: number[], novas: Record<number, string>) => {
    setItens(novos); setEscritas(novas); setErro('');
    setValor(novos.length ? reais(ac.valorDosItens(nota, partes, novos, quantidadesDe(novos, novas))) : '');
  };
  const sem = (i: number) => { const novas = { ...escritas }; delete novas[i]; return novas; };
  const marcar = (i: number, sim: boolean) => mudar(sim ? [...new Set([...itens, i])].sort((a, b) => a - b) : itens.filter(x => x !== i), sem(i));
  /** zero é o item fora deste destino */
  const escolher = (i: number, q: number, livre: number) => {
    if (q <= 0) { marcar(i, false); return; }
    mudar(itens.includes(i) ? itens : [...itens, i].sort((a, b) => a - b), q === livre ? sem(i) : { ...escritas, [i]: escrever(q) });
  };
  const quantidades = quantidadesDe(itens, escritas);
  /** escreveu mais do que resta: a linha avisa e não há saldo para mostrar */
  const passou = itens.some(i => quantidades[i] > (ac.quantidadeLivre(nota, partes, i) ?? Infinity));
  const todos = paraMarcar.every(i => itens.includes(i) && (quantidades[i] === undefined || quantidades[i] === ac.quantidadeLivre(nota, partes, i)));
  const naoRecebi = destino === ac.NAO_RECEBIDA;
  const jaFoi = (i: number) => partes.filter(p => p.itens.includes(i)).map(p => (p.destino === ac.NAO_RECEBIDA ? 'não recebido' : 'já em ' + ac.rotuloDoDestino(p.destino))).join(', ');
  const aoVivo: ac.Destinacao[] = itens.length || numero(valor) ? [...partes, { destino: destino as ac.DestinoDaNota, valor: Math.min(numero(valor), ac.faltaDestinar(nota, partes)), itens, quantidades }] : [...partes];

  function confirmar() {
    const d = { destino, valor: numero(valor), itens, quantidades };
    const e = ac.erroDaDestinacao(nota, partes, d);
    if (e) { setErro(e); return; }
    const parciais = ac.quantidadesParciais(nota, itens, quantidades);
    adicionar({ destino: destino as ac.DestinoDaNota, valor: d.valor, itens, ...(parciais ? { quantidades: parciais } : {}) });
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
      {nota.itens.length > 0 && (
        <fieldset className="cli-dest-itens">
          <legend>{naoRecebi ? 'O que você não recebeu' : 'O que vai para este destino'}</legend>
          <div className="cli-dest-rolagem">
            {/* as colunas com nome (30/12/2026: "ta so um pouco ruim de ver, as quantidas e algo do tipo") */}
            <div className="cli-dest-item cli-dest-cab">
              {nota.itens.length > 1 ? <label><input type="checkbox" checked={todos} onChange={() => mudar(todos ? [] : paraMarcar, {})} /><span>Todos os itens</span></label> : <span>Item</span>}
              <span className="cli-dest-col" aria-hidden="true">Quantidade</span><span className="cli-dest-valor" aria-hidden="true">Valor</span>
            </div>
            {nota.itens.map((item, i) => {
              const livre = ac.quantidadeLivre(nota, partes, i), marcado = itens.includes(i), nome = semCaixaAlta(item.nome);
              const acabou = livres.length > 0 && !livres.includes(i), vai = marcado ? quantidades[i] ?? 0 : 0;
              return (
                <div key={i} className={'cli-dest-item' + (acabou ? ' acabou' : '')}>
                  <label>
                    <input type="checkbox" checked={marcado} disabled={acabou} onChange={() => marcar(i, !marcado)} />
                    <span>{nome}
                      {livre ? (vai > livre ? <small className="passou">Só {livre === 1 ? 'resta' : 'restam'} {ac.quantidadeDoItem(item, livre)}</small>
                        : <small className={livre > vai ? 'sobra' : ''}>{livre - vai <= 1 && livre > vai ? 'resta ' : 'restam '}{escrever(Math.round((livre - vai) * 1000) / 1000)} de {ac.quantidadeDoItem(item)}</small>)
                        : jaFoi(i) ? <small>{jaFoi(i)}</small> : null}
                    </span>
                  </label>
                  {livre ? (
                    <span className="cli-dest-qtd">
                      <button type="button" aria-label={'Menos ' + nome} disabled={!vai} onClick={() => escolher(i, ac.passoDaQuantidade(Math.min(vai, livre + 1), livre, -1), livre)}><Icone nome="menos" width={16} height={16} /></button>
                      <input type="text" inputMode="decimal" aria-label={'Quantidade de ' + nome} value={marcado ? escritas[i] ?? escrever(livre) : '0'}
                        onFocus={e => e.target.select()} onChange={e => mudar(marcado ? itens : [...itens, i].sort((a, b) => a - b), { ...escritas, [i]: e.target.value.replace(/[^\d,.]/g, '').slice(0, 10) })}
                        onBlur={() => { if (marcado && !vai) marcar(i, false); }} />
                      <button type="button" aria-label={'Mais ' + nome} disabled={vai >= livre} onClick={() => escolher(i, ac.passoDaQuantidade(vai, livre, 1), livre)}><Icone nome="plus" width={16} height={16} /></button>
                    </span>
                  ) : <span className="cli-dest-un">{acabou ? '' : item.quantidade ? ac.quantidadeDoItem(item) : marcado ? 'Tudo' : ''}</span>}
                  <span className="cli-dest-valor">{acabou ? '' : 'R$ ' + reais(!marcado ? 0 : livre ? ac.valorDoItem(nota, partes, i, vai) : ac.valorDoItem(nota, partes, i))}</span>
                </div>
              );
            })}
          </div>
        </fieldset>
      )}
      {!passou && <Saldo nota={nota} partes={aoVivo} />}
      <div className="cli-dest-pe">
        <label className="cli-dest-campo"><span aria-hidden="true">{naoRecebi ? 'Total não recebido' : 'Total deste destino'}</span><CampoReais rotulo={naoRecebi ? 'Total não recebido' : 'Total deste destino'} valor={valor} onMudar={v => { setValor(v); setErro(''); }} /></label>
        <span className="cli-dest-acoes">
          <button type="button" className="cli-q-pilula cli-dest-branco" onClick={cancelar}>Cancelar</button>
          <button type="button" className="cli-q-pilula cli-dest-branco" onClick={confirmar}>Adicionar</button>
        </span>
      </div>
      {erro && <p className="cli-rec-erro" role="alert">{erro}</p>}
    </div>
  );
}
