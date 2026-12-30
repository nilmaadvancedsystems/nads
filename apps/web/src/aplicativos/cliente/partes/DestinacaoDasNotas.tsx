// As notas de entrada do mês, cada uma com o "Adicionar destinação" (30/12/2026: "coloca um botao de adicionar destinacao, ai ele coloca o
// valor e os itens daquela nota, tenta fazer isso em uma interface clean"): o destino, os itens e o valor. Todos os itens vêm marcados, com
// o valor todo; tirou item, o valor acompanha. Com mais de um destino, os itens são obrigatórios (a regra é do core).
import { areaCliente as ac } from '@nads/core';
import { CampoReais, Icone } from '@nads/ui';
import { useId, useState } from 'react';
import { semCaixaAlta } from '../telas/useAdministrativo';
import type { useDestinacao } from './useDestinacao';
import './destinacaoDasNotas.css';

const reais = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numero = (t: string) => Number(t.replace(/\D/g, '')) / 100;
/** quantas notas aparecem de cada vez */
const DE_CADA_VEZ = 10;

export function DestinacaoDasNotas({ vm }: { vm: ReturnType<typeof useDestinacao> }) {
  const [aberta, setAberta] = useState('');
  const [quantas, setQuantas] = useState(DE_CADA_VEZ);
  if (vm.carregando) return <p className="cli-dest-aviso" role="status"><span className="btn-spinner" aria-hidden="true" />Buscando as notas do mês</p>;
  if (!vm.notas.length) return null;
  return (
    <section className="cli-dest" aria-label="Notas de entrada do mês">
      <div className="cli-dest-alto">
        <span>{vm.prontas === vm.notas.length ? 'Todas as ' + vm.notas.length + ' notas com destino' : vm.prontas + ' de ' + vm.notas.length + ' notas com destino'}</span>
        <span role="status" className={'cli-dest-estado ' + vm.estado}>
          {vm.estado === 'salvando' ? 'Salvando…' : vm.estado === 'salvo' ? <><Icone nome="check" width={14} height={14} />Salvo</>
            : vm.estado === 'erro' && <>Não salvou <button type="button" onClick={vm.tentarDeNovo}>Tentar de novo</button></>}
        </span>
      </div>
      <ul>
        {vm.notas.slice(0, quantas).map(n => {
          const partes = vm.destinos[n.chave] ?? [];
          const falta = ac.faltaDestinar(n, partes);
          return (
            <li key={n.chave} className={'cli-dest-nota' + (aberta === n.chave ? ' aberta' : ac.notaDestinada(n, partes) ? ' pronta' : '')}>
              <div className="cli-dest-linha">
                <span className="cli-dest-quem"><b>{semCaixaAlta(n.fornecedor)}</b><small>NF {n.numero} · {n.data}</small></span>
                <span className="cli-dest-valor">R$ {reais(n.valor)}</span>
              </div>
              {partes.map((p, i) => (
                <div key={i} className="cli-dest-parte">
                  <Icone nome="check" width={14} height={14} />
                  <span><b>{ac.rotuloDoDestino(p.destino)}</b>{p.itens.length > 0 && (p.itens.length < n.itens.length || p.quantidades) && <small>{p.itens.map(k => ac.itemDaParte(n, p, k, semCaixaAlta(n.itens[k]?.nome ?? ''))).join(', ')}</small>}</span>
                  <span className="cli-dest-valor">R$ {reais(p.valor)}</span>
                  <button type="button" title="Remover" aria-label={'Remover ' + ac.rotuloDoDestino(p.destino) + ' da nota ' + n.numero} onClick={() => vm.tirar(n, i)}><Icone nome="x" width={15} height={15} /></button>
                </div>
              ))}
              {aberta === n.chave ? (
                <NovaDestinacao nota={n} partes={partes} cancelar={() => setAberta('')} adicionar={d => { vm.adicionar(n, d); setAberta(''); }} />
              ) : falta > 0 && (
                <div className="cli-dest-mais">
                  <button type="button" className="cli-dest-botao" onClick={() => setAberta(n.chave)}><Icone nome="plus" width={14} height={14} />Adicionar destinação</button>
                  {partes.length > 0 && <small>Falta R$ {reais(falta)}</small>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {vm.notas.length > quantas && <button type="button" className="cli-dest-botao cli-dest-ver" onClick={() => setQuantas(q => q + DE_CADA_VEZ)}>Mostrar mais {Math.min(DE_CADA_VEZ, vm.notas.length - quantas)}</button>}
    </section>
  );
}

function NovaDestinacao({ nota, partes, adicionar, cancelar }: { nota: ac.NotaDeEntrada; partes: readonly ac.Destinacao[]; adicionar: (d: ac.Destinacao) => void; cancelar: () => void }) {
  const id = useId();
  const [destino, setDestino] = useState('');
  const [itens, setItens] = useState<number[]>(() => { const livres = ac.itensLivres(nota, partes); return livres.length ? livres : nota.itens.map((_, i) => i); });
  const [valor, setValor] = useState(() => reais(ac.faltaDestinar(nota, partes)));
  const [erro, setErro] = useState('');
  /** o que a pessoa escreveu na quantidade; sem escrever, vai tudo o que resta do item */
  const [escritas, setEscritas] = useState<Record<number, string>>({});
  const livres = ac.itensLivres(nota, partes);
  const paraMarcar = livres.length ? livres : nota.itens.map((_, i) => i);
  const quantidadesDe = (quais: readonly number[], de: Record<number, string>) => Object.fromEntries(quais.flatMap(i => {
    const livre = ac.quantidadeLivre(nota, partes, i);
    return livre ? [[i, de[i] === undefined ? livre : Number(de[i].replace(/\./g, '').replace(',', '.')) || 0]] : [];
  })) as Record<string, number>;
  const mudar = (novos: number[], novas: Record<number, string>) => {
    setItens(novos); setEscritas(novas); setErro('');
    setValor(novos.length ? reais(ac.valorDosItens(nota, partes, novos, quantidadesDe(novos, novas))) : '');
  };
  const todos = paraMarcar.every(i => itens.includes(i));
  const jaFoi = (i: number) => partes.filter(p => p.itens.includes(i)).map(p => ac.rotuloDoDestino(p.destino)).join(', ');

  function confirmar() {
    const quantidades = quantidadesDe(itens, escritas);
    const d = { destino, valor: numero(valor), itens, quantidades };
    const e = ac.erroDaDestinacao(nota, partes, d);
    if (e) { setErro(e); return; }
    const parciais = ac.quantidadesParciais(nota, itens, quantidades);
    adicionar({ destino: destino as ac.DestinoDaNota, valor: d.valor, itens, ...(parciais ? { quantidades: parciais } : {}) });
  }
  return (
    <div className="cli-dest-nova" role="group" aria-label={'Nova destinação da nota ' + nota.numero}>
      <div className="cli-dest-destinos" role="radiogroup" aria-label="Destino">
        {ac.DESTINOS_DA_NOTA.map((d, k) => (
          <label key={d.id} className={destino === d.id ? 'ligado' : ''}>
            <input type="radio" className="sr-only" name={id} autoFocus={k === 0} checked={destino === d.id} onChange={() => { setDestino(d.id); setErro(''); }} />{d.rotulo}
          </label>
        ))}
      </div>
      {nota.itens.length > 0 && (
        <fieldset className="cli-dest-itens">
          <legend>Itens que vão para este destino</legend>
          {nota.itens.length > 1 && <label className="cli-dest-todos"><input type="checkbox" checked={todos} onChange={() => mudar(todos ? [] : paraMarcar, {})} /><span>Todos os itens</span></label>}
          <div className="cli-dest-rolagem">
            {nota.itens.map((item, i) => {
              const livre = ac.quantidadeLivre(nota, partes, i), marcado = itens.includes(i), acabou = livre === 0 && livres.length > 0 && (item.quantidade ?? 0) > 1;
              return (
                <div key={i} className={'cli-dest-item' + (acabou ? ' acabou' : '')}>
                  <label>
                    <input type="checkbox" checked={marcado} disabled={acabou} onChange={() => mudar(marcado ? itens.filter(x => x !== i) : [...itens, i].sort((a, b) => a - b), escritas)} />
                    <span>{semCaixaAlta(item.nome)}{jaFoi(i) && <small> já em {jaFoi(i)}</small>}</span>
                  </label>
                  {marcado && livre && livre > 1 ? (
                    <span className="cli-dest-qtd">
                      <input type="text" inputMode="decimal" aria-label={'Quantidade de ' + semCaixaAlta(item.nome)} value={escritas[i] ?? livre.toLocaleString('pt-BR', { maximumFractionDigits: 3, useGrouping: false })}
                        onFocus={e => e.target.select()} onChange={e => mudar(itens, { ...escritas, [i]: e.target.value.replace(/[^\d,.]/g, '').slice(0, 10) })} />
                      <span>de {ac.quantidadeDoItem(item, livre)}</span>
                    </span>
                  ) : <span className="cli-dest-qtd"><span>{ac.quantidadeDoItem(item, livre || undefined)}</span></span>}
                  <span className="cli-dest-valor">{reais(marcado && livre ? ac.valorDosItens({ ...nota, valor: Infinity }, partes, [i], quantidadesDe([i], escritas)) : item.valor)}</span>
                </div>
              );
            })}
          </div>
        </fieldset>
      )}
      <div className="cli-dest-pe">
        <CampoReais rotulo="Valor deste destino" valor={valor} onMudar={v => { setValor(v); setErro(''); }} />
        <span className="cli-dest-acoes">
          <button type="button" className="cli-q-pilula cli-dest-branco" onClick={cancelar}>Cancelar</button>
          <button type="button" className="cli-q-pilula cli-dest-branco" onClick={confirmar}>Adicionar</button>
        </span>
      </div>
      {erro && <p className="cli-rec-erro" role="alert">{erro}</p>}
    </div>
  );
}
