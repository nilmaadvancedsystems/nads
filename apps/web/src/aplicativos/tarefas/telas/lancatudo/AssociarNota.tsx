// Associar uma nota fiscal ao lançamento, na janela do lançamento (16/12/2026: "usa o espaço que sobrou para associar uma nota").
// Como no Mister: as notas sugeridas pelo valor (a parcela igual ao valor do banco, ou um pouco menor quando foi paga com juros)
// e no sentido certo (venda e serviço prestado no que entrou, compra e serviço tomado no que saiu); dá para buscar outra pelo
// número ou pela empresa. Desde 17/12/2026 ("vamos fazer tudo"): as notas de verdade (as do SIEG e as do XML, useNotasDoMes) e a
// nota associada gravada no mês; a NFS-e com retenção casa pelo valor líquido (o que o banco pagou).
import { Icone } from '@nads/ui';
import { useState } from 'react';
import { Janela } from './Janelas';
import type { NotaDeTeste, ParcelaDeTeste } from './SecoesDoExtratudo';
import { useNotasDoMes } from './useNotasDoMes';
import type { useRegistroDoLancatudo } from './useRegistroDoLancatudo';

type Vm = ReturnType<typeof useRegistroDoLancatudo>;
type Linha = Vm['linhas'][number];
interface Escolha { nota: NotaDeTeste; parcela: ParcelaDeTeste }

const entra = (n: NotaDeTeste) => n.tipo === 'Venda' || n.tipo === 'Serviço prestado';
const somaDasRetencoes = (n: NotaDeTeste) => (n.retencoes || []).reduce((s, r) => s + r.valor, 0);
/** o que o banco paga pela parcela: na nota de uma parcela só, sem as retenções */
const liquido = (n: NotaDeTeste, p: ParcelaDeTeste) => p.valor - (n.parcelas.length === 1 ? somaDasRetencoes(n) : 0);
const chaveDaNota = (n: NotaDeTeste) => n.chave || n.numero + '|' + n.cnpj;

/** a nota casa com a linha: mesmo sentido e o líquido da parcela igual ao valor, ou até a folga menor (os juros; 5% sem ajuste) */
function casa(l: Linha, n: NotaDeTeste, p: ParcelaDeTeste, folga = 5): boolean {
  if (entra(n) !== l.valor > 0) return false;
  const banco = Math.abs(l.valor);
  const v = liquido(n, p);
  return v <= banco && banco - v <= Math.max(folga ? 100 : 0, banco * (folga / 100));
}

export function AssociarNota({ vm, l }: { vm: Vm; l: Linha }) {
  const doMes = useNotasDoMes(vm);
  // as notas já pagas em outra linha saem das sugestões
  const outraLinha = (x: Escolha) => { const c = vm.linhasDasNotas.get(chaveDaNota(x.nota) + '|' + x.parcela.n); return c && c !== l.chave ? c : null; };
  const notas = doMes.notas;
  const [busca, setBusca] = useState('');
  // a janelinha na frente, maior (16/12/2026: "deixa abrir outra popup dessas notas, uma mini popup na frente, só para aumentar a tela")
  const [grande, setGrande] = useState(false);
  const salva = vm.notaDaLinha(l.chave);

  const todas: Escolha[] = notas.flatMap(nota => nota.parcelas.map(parcela => ({ nota, parcela })));
  const q = busca.trim().toLowerCase();
  const distancia = (x: Escolha) => Math.abs(new Date(x.parcela.vencimento).getTime() - new Date(l.data).getTime());
  const ordenar = (xs: Escolha[]) => xs
    // a mais perto: o valor e, no empate, o vencimento mais perto do dia do banco; uma parcela por nota
    .sort((a, b) => Math.abs(Math.abs(l.valor) - a.parcela.valor) - Math.abs(Math.abs(l.valor) - b.parcela.valor) || distancia(a) - distancia(b))
    .filter((x, i, xs2) => xs2.findIndex(y => chaveDaNota(y.nota) === chaveDaNota(x.nota)) === i);
  const lista = ordenar(q
    ? todas.filter(x => x.nota.numero.includes(q) || x.nota.empresa.toLowerCase().includes(q))
    : todas.filter(x => casa(l, x.nota, x.parcela, vm.folgaDaNota) && !outraLinha(x))
  ).slice(0, 4);
  // na janela grande: com busca, o que achar; sem, as que casam primeiro e depois todas as outras do mês
  const listaGrande = q ? ordenar(todas.filter(x => x.nota.numero.includes(q) || x.nota.empresa.toLowerCase().includes(q)))
    : [...ordenar(todas.filter(x => casa(l, x.nota, x.parcela, vm.folgaDaNota))), ...ordenar(todas.filter(x => !casa(l, x.nota, x.parcela, vm.folgaDaNota)))]
      .filter((x, i, xs) => xs.findIndex(y => chaveDaNota(y.nota) === chaveDaNota(x.nota)) === i);

  const associar = (x: Escolha | null) => {
    vm.associarNota(l.chave, x ? {
      chave: chaveDaNota(x.nota), numero: x.nota.numero, modelo: x.nota.modelo, empresa: x.nota.empresa, cnpj: x.nota.cnpj, tipo: x.nota.tipo,
      parcela: x.parcela.n, parcelas: x.nota.parcelas.length, valor: x.parcela.valor, vencimento: x.parcela.vencimento,
      ...(x.nota.retencoes?.length ? { retencoes: x.nota.retencoes } : {}), em: new Date().toISOString(), por: vm.quem,
    } : null);
    setBusca('');
    setGrande(false);
  };
  const rotulo = (x: Escolha) => 'NF ' + x.nota.numero + (x.nota.parcelas.length > 1 ? ' · ' + x.parcela.n + '/' + x.nota.parcelas.length : '');
  // os juros só quando a nota casa pelo valor (a busca acha notas de qualquer valor: aí a diferença não é juros)
  const juros = (x: Escolha) => (casa(l, x.nota, x.parcela, vm.folgaDaNota) ? Math.abs(l.valor) - liquido(x.nota, x.parcela) : 0);
  const retencoes = (n: { retencoes?: { imposto: string; valor: number }[] }) => (n.retencoes || []).map(r => r.imposto + ' ' + vm.valor(r.valor)).join(' · ');

  return (
    <section className="lt-cad-cartao lt-nota-assoc">
      <div className="lt-nota-assoc-topo">
        <span className="lcdpr-rotulo"><Icone nome="recibo" />Nota fiscal</span>
        {!salva && <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar nº ou empresa" aria-label="Buscar a nota"
          onKeyDown={e => { if (e.key === 'Enter' && lista[0]) { e.preventDefault(); associar(lista[0]); } }} />}
      </div>
      {salva ? (
        <div className="lt-nota-assoc-item escolhida">
          <Icone nome="checkCircle" />
          <span className="lt-nota-assoc-quem"><b>{salva.empresa}</b><small title={salva.modelo + (salva.retencoes ? ' · ' + retencoes(salva) : '')}>NF {salva.numero}{salva.parcelas > 1 ? ' · ' + salva.parcela + '/' + salva.parcelas : ''} · vence {vm.dataBR(salva.vencimento).slice(0, 5)}</small></span>
          <span className="num lt-nota-assoc-valor">R$ {vm.valor(salva.valor)}{salva.retencoes && <small>{retencoes(salva)}</small>}</span>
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
          <span className="hint">{q ? 'Nenhuma nota com essa busca.' : doMes.carregando ? 'Procurando as notas…' : !notas.length ? (doMes.pedindo ? 'O robô do SIEG está baixando as notas…' : 'Sem notas do SIEG nestes meses.') : 'Nenhuma nota com esse valor.'}</span>
          {!q && !notas.length && doMes.semResumo.length > 0 && !doMes.pedindo && <button type="button" className="lt-nota-ver-todas" onClick={doMes.pedirAoSieg} title={'Pede ao robô do SIEG os XMLs de ' + doMes.semResumo.join(', ')}>Puxar do SIEG<Icone nome="download" /></button>}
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
                const sugerida = casa(l, x.nota, x.parcela, vm.folgaDaNota);
                const eh = salva?.chave === chaveDaNota(x.nota) && salva.parcela === x.parcela.n;
                const paga = outraLinha(x);
                return (
                  <button type="button" key={x.nota.numero + '|' + x.parcela.n} className={'lt-notas-grande-item' + (eh ? ' escolhida' : '')} onClick={() => associar(x)}>
                    <span className="lt-nota-assoc-radio" aria-hidden="true" />
                    <span className="lt-nota-assoc-quem"><b>{x.nota.empresa}</b><small className="num">{vm.mascaraDocumento(x.nota.cnpj)}</small></span>
                    <span className="lt-nota-assoc-quem"><b>{rotulo(x)}</b><small title={retencoes(x.nota)}>{x.nota.modelo} · {x.nota.tipo}{x.nota.retencoes ? ' · ' + retencoes(x.nota) : ''}</small></span>
                    <span className="num">{vm.dataBR(x.parcela.vencimento)}</span>
                    <span className="num lt-nota-assoc-valor">R$ {vm.valor(x.parcela.valor)}{juros(x) > 0 && <small>+ {vm.valor(juros(x))} de juros</small>}</span>
                    <span>{eh ? <span className="lt-status lt-status-conciliada">associada</span> : paga ? <span className="lt-status">já em outra linha</span> : sugerida ? <span className="lt-status lt-status-sugerida">pelo valor</span> : null}</span>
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
