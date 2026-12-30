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
            <li key={n.chave} className={'cli-dest-nota' + (ac.notaDestinada(n, partes) ? ' pronta' : '')}>
              <div className="cli-dest-linha">
                <span className="cli-dest-quem"><b>{semCaixaAlta(n.fornecedor)}</b><small>NF {n.numero} · {n.data}</small></span>
                <span className="cli-dest-valor">R$ {reais(n.valor)}</span>
              </div>
              {partes.map((p, i) => (
                <div key={i} className="cli-dest-parte">
                  <Icone nome="check" width={14} height={14} />
                  <span><b>{ac.rotuloDoDestino(p.destino)}</b>{p.itens.length > 0 && p.itens.length < n.itens.length && <small>{p.itens.map(k => semCaixaAlta(n.itens[k]?.nome ?? '')).join(', ')}</small>}</span>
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
  const marcar = (novos: number[]) => { setItens(novos); setErro(''); setValor(novos.length ? reais(ac.valorDosItens(nota, partes, novos)) : ''); };
  const todos = itens.length === nota.itens.length;
  const jaFoi = (i: number) => partes.filter(p => p.itens.includes(i)).map(p => ac.rotuloDoDestino(p.destino)).join(', ');

  function confirmar() {
    const d = { destino, valor: numero(valor), itens };
    const e = ac.erroDaDestinacao(nota, partes, d);
    if (e) { setErro(e); return; }
    adicionar({ ...d, destino: destino as ac.DestinoDaNota });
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
          {nota.itens.length > 1 && <label className="cli-dest-todos"><input type="checkbox" checked={todos} onChange={() => marcar(todos ? [] : nota.itens.map((_, i) => i))} /><span>Todos os itens</span></label>}
          <div className="cli-dest-rolagem">
            {nota.itens.map((item, i) => (
              <label key={i}>
                <input type="checkbox" checked={itens.includes(i)} onChange={() => marcar(itens.includes(i) ? itens.filter(x => x !== i) : [...itens, i].sort((a, b) => a - b))} />
                <span>{semCaixaAlta(item.nome)}{jaFoi(i) && <small> já em {jaFoi(i)}</small>}</span>
                <span className="cli-dest-valor">{reais(item.valor)}</span>
              </label>
            ))}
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
