// Associar uma nota fiscal ao lançamento, na janela do lançamento (16/12/2026: "usa o espaço que sobrou para associar uma nota").
// Como no Mister: as notas sugeridas pelo valor (a parcela igual ao valor do banco, ou um pouco menor quando foi paga com juros)
// e no sentido certo (venda no que entrou, compra e serviço tomado no que saiu); dá para buscar outra pelo número ou pela empresa.
// Por enquanto as notas são as de teste do mês (as mesmas da seção Notas fiscais) e a nota associada fica só nesta aba do
// navegador: ainda não vai para o banco nem para o Alterdata.
import { Icone } from '@nads/ui';
import { useMemo, useState } from 'react';
import { Janela } from './Janelas';
import { notasDeTeste, type NotaDeTeste, type ParcelaDeTeste } from './SecoesDoExtratudo';
import type { useRegistroDoLancatudo } from './useRegistroDoLancatudo';

type Vm = ReturnType<typeof useRegistroDoLancatudo>;
type Linha = Vm['linhas'][number];
interface Escolha { nota: NotaDeTeste; parcela: ParcelaDeTeste }

/** as notas associadas, pela linha do extrato (só nesta aba, como os dados de teste) */
const associadas = new Map<string, { numero: string; parcela: number }>();

/** a nota casa com a linha: mesmo sentido e a parcela igual ao valor, ou até 5% menor (os juros) */
function casa(l: Linha, n: NotaDeTeste, p: ParcelaDeTeste): boolean {
  if ((n.tipo === 'Venda') !== l.valor > 0) return false;
  const banco = Math.abs(l.valor);
  return p.valor <= banco && banco - p.valor <= Math.max(100, banco * 0.05);
}

export function AssociarNota({ vm, l }: { vm: Vm; l: Linha }) {
  const notas = useMemo(() => notasDeTeste(vm), [vm]);
  const [, mudou] = useState(0);
  const [busca, setBusca] = useState('');
  // a janelinha na frente, maior (16/12/2026: "deixa abrir outra popup dessas notas, uma mini popup na frente, só para aumentar a tela")
  const [grande, setGrande] = useState(false);
  const salva = associadas.get(l.chave);
  const atual: Escolha | null = useMemo(() => {
    if (!salva) return null;
    const nota = notas.find(n => n.numero === salva.numero);
    const parcela = nota?.parcelas.find(p => p.n === salva.parcela);
    return nota && parcela ? { nota, parcela } : null;
  }, [salva, notas]);

  const todas: Escolha[] = notas.flatMap(nota => nota.parcelas.map(parcela => ({ nota, parcela })));
  const q = busca.trim().toLowerCase();
  const distancia = (x: Escolha) => Math.abs(new Date(x.parcela.vencimento).getTime() - new Date(l.data).getTime());
  const ordenar = (xs: Escolha[]) => xs
    // a mais perto: o valor e, no empate, o vencimento mais perto do dia do banco; uma parcela por nota
    .sort((a, b) => Math.abs(Math.abs(l.valor) - a.parcela.valor) - Math.abs(Math.abs(l.valor) - b.parcela.valor) || distancia(a) - distancia(b))
    .filter((x, i, xs2) => xs2.findIndex(y => y.nota.numero === x.nota.numero) === i);
  const lista = ordenar(q
    ? todas.filter(x => x.nota.numero.includes(q) || x.nota.empresa.toLowerCase().includes(q))
    : todas.filter(x => casa(l, x.nota, x.parcela))
  ).slice(0, 4);
  // na janela grande: com busca, o que achar; sem, as que casam primeiro e depois todas as outras do mês
  const listaGrande = q ? ordenar(todas.filter(x => x.nota.numero.includes(q) || x.nota.empresa.toLowerCase().includes(q)))
    : [...ordenar(todas.filter(x => casa(l, x.nota, x.parcela))), ...ordenar(todas.filter(x => !casa(l, x.nota, x.parcela)))]
      .filter((x, i, xs) => xs.findIndex(y => y.nota.numero === x.nota.numero) === i);

  const associar = (x: Escolha | null) => {
    if (x) associadas.set(l.chave, { numero: x.nota.numero, parcela: x.parcela.n });
    else associadas.delete(l.chave);
    setBusca('');
    setGrande(false);
    mudou(v => v + 1);
  };
  const rotulo = (x: Escolha) => 'NF ' + x.nota.numero + (x.nota.parcelas.length > 1 ? ' · ' + x.parcela.n + '/' + x.nota.parcelas.length : '');
  // os juros só quando a nota casa pelo valor (a busca acha notas de qualquer valor: aí a diferença não é juros)
  const juros = (x: Escolha) => (casa(l, x.nota, x.parcela) ? Math.abs(l.valor) - x.parcela.valor : 0);

  return (
    <section className="lt-cad-cartao lt-nota-assoc">
      <div className="lt-nota-assoc-topo">
        <span className="lcdpr-rotulo"><Icone nome="recibo" />Nota fiscal</span>
        {!atual && <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar nº ou empresa" aria-label="Buscar a nota"
          onKeyDown={e => { if (e.key === 'Enter' && lista[0]) { e.preventDefault(); associar(lista[0]); } }} />}
      </div>
      {atual ? (
        <div className="lt-nota-assoc-item escolhida">
          <Icone nome="checkCircle" />
          <span className="lt-nota-assoc-quem"><b>{atual.nota.empresa}</b><small title={atual.nota.modelo}>{rotulo(atual)} · vence {vm.dataBR(atual.parcela.vencimento).slice(0, 5)}</small></span>
          <span className="num lt-nota-assoc-valor">R$ {vm.valor(atual.parcela.valor)}{juros(atual) > 0 && <small>+ {vm.valor(juros(atual))} de juros</small>}</span>
          <button type="button" className="link-btn" onClick={() => associar(null)}>tirar</button>
        </div>
      ) : lista.length ? (
        <>
          <div className="lt-nota-assoc-dica">
            <span className="hint">{q ? 'Clique para associar · Enter associa a primeira' : 'Sugeridas pelo valor · clique para associar'}</span>
            {/* a janela maior, um link discreto no lugar do botão com caixa (16/12/2026: "melhora esse ícone, tá feio assim") */}
            <button type="button" className="lt-nota-ver-todas" onClick={() => setGrande(true)} title="Abrir todas as notas do mês numa janela maior">Ver todas<Icone nome="chevronRight" /></button>
          </div>
          {/* a lista numa altura fixa, com rolagem: a janela não cresce nem encolhe com a busca (16/12/2026: "esse aumento de
              tamanho gera estranheza") */}
          <div className="lt-nota-assoc-lista">
          {lista.map(x => (
            // a linha inteira associa, com um clique (16/12/2026: "deixa isso aqui mais usável")
            <button type="button" key={x.nota.numero + '|' + x.parcela.n} className="lt-nota-assoc-item lt-nota-assoc-opcao" onClick={() => associar(x)} title={'Associar a ' + rotulo(x) + ' (' + x.nota.modelo + ')'}>
              <span className="lt-nota-assoc-radio" aria-hidden="true" />
              <span className="lt-nota-assoc-quem"><b>{x.nota.empresa}</b><small title={x.nota.modelo}>{rotulo(x)} · vence {vm.dataBR(x.parcela.vencimento).slice(0, 5)}</small></span>
              <span className="num lt-nota-assoc-valor">R$ {vm.valor(x.parcela.valor)}{juros(x) > 0 && <small>+ {vm.valor(juros(x))} de juros</small>}</span>
              <span className="lt-nota-assoc-acao"><Icone nome="plus" />Associar</span>
            </button>
          ))}
          </div>
        </>
      ) : (
        <div className="lt-nota-assoc-dica">
          <span className="hint">{q ? 'Nenhuma nota com essa busca.' : 'Nenhuma nota com esse valor.'}</span>
          <button type="button" className="lt-nota-ver-todas" onClick={() => setGrande(true)} title="Abrir todas as notas do mês numa janela maior">Ver todas<Icone nome="chevronRight" /></button>
        </div>
      )}
      {grande && (
        <Janela titulo="Notas fiscais" caminho={<b>Associar ao lançamento de {vm.dataBR(l.data).slice(0, 5)} · R$ {vm.valor(Math.abs(l.valor))}</b>} fechar={() => setGrande(false)} className="lt-janela-notas">
          <div className="registro-corpo lt-notas-grande">
            <input type="search" autoFocus value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar pelo número da nota ou pela empresa" aria-label="Buscar a nota"
              onKeyDown={e => { if (e.key === 'Enter' && listaGrande[0]) { e.preventDefault(); associar(listaGrande[0]); } }} />
            <div className="lt-notas-grande-cabeca" aria-hidden="true"><span /><span>Empresa</span><span>Nota</span><span>Vencimento</span><span className="num">Valor</span><span /></div>
            <div className="lt-notas-grande-lista">
              {listaGrande.map(x => {
                const sugerida = casa(l, x.nota, x.parcela);
                const eh = atual?.nota.numero === x.nota.numero && atual.parcela.n === x.parcela.n;
                return (
                  <button type="button" key={x.nota.numero + '|' + x.parcela.n} className={'lt-notas-grande-item' + (eh ? ' escolhida' : '')} onClick={() => associar(x)}>
                    <span className="lt-nota-assoc-radio" aria-hidden="true" />
                    <span className="lt-nota-assoc-quem"><b>{x.nota.empresa}</b><small className="num">{vm.mascaraDocumento(x.nota.cnpj)}</small></span>
                    <span className="lt-nota-assoc-quem"><b>{rotulo(x)}</b><small>{x.nota.modelo} · {x.nota.tipo}</small></span>
                    <span className="num">{vm.dataBR(x.parcela.vencimento)}</span>
                    <span className="num lt-nota-assoc-valor">R$ {vm.valor(x.parcela.valor)}{juros(x) > 0 && <small>+ {vm.valor(juros(x))} de juros</small>}</span>
                    <span>{eh ? <span className="lt-status lt-status-conciliada">associada</span> : sugerida ? <span className="lt-status lt-status-sugerida">pelo valor</span> : null}</span>
                  </button>
                );
              })}
              {!listaGrande.length && <p className="hint">Nenhuma nota com essa busca.</p>}
            </div>
          </div>
        </Janela>
      )}
    </section>
  );
}
