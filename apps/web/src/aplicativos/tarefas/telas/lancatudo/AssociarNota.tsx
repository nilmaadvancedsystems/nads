// Associar uma nota fiscal ao lançamento, na janela do lançamento (16/12/2026: "usa o espaço que sobrou para associar uma nota").
// Como no Mister: as notas sugeridas pelo valor (a parcela igual ao valor do banco, ou um pouco menor quando foi paga com juros)
// e no sentido certo (venda e serviço prestado no que entrou, compra e serviço tomado no que saiu); dá para buscar outra pelo
// número ou pela empresa. Desde 17/12/2026 ("vamos fazer tudo"): as notas de verdade (as do SIEG e as do XML, useNotasDoMes) e a
// nota associada gravada no mês; a NFS-e com retenção casa pelo valor líquido (o que o banco pagou).
// Desde 17/12/2026 (revisão): a parcela fica numa linha só (NB-01), a paga em outro mês ou conta é vista (NB-02, quando o vm trouxer
// o parcelasPagas), todas as parcelas na busca e na janela grande (NB-07), e a escolha fora do comum pede confirmação (NB-06).
import { Icone } from '@nads/ui';
import { Fragment, useState } from 'react';
import { aoEscolherNota, type ConfirmacaoDaNota } from './confirmacaoDaNota';
import { Janela } from './Janelas';
import { casa, chaveDaNota, escolhasDaLinha, liquido, mesmaNota, pagasDoMesAberto, problemasDaEscolha, seloDaParcela, useNotasDoMes,
  type Escolha, type PagamentoDaParcela, type ParcelasPagasDaTela } from './useNotasDoMes';
import type { useRegistroDoLancatudo } from './useRegistroDoLancatudo';

type Vm = ReturnType<typeof useRegistroDoLancatudo>;
type Linha = Vm['linhas'][number];

export function AssociarNota({ vm, l }: { vm: Vm; l: Linha }) {
  const doMes = useNotasDoMes(vm);
  const aqui = { competencia: vm.competencia, banco: vm.banco.id };
  // as parcelas já associadas: do vm, com os meses da janela das notas e todas as contas (NB-02, a ligação é do vm); até lá, as do
  // mês e da conta abertos
  const doVm = 'parcelasPagas' in vm ? (vm as unknown as { parcelasPagas?: ParcelasPagasDaTela }).parcelasPagas : undefined;
  const pagas = doVm || pagasDoMesAberto(aqui.competencia, aqui.banco, vm.linhasDasNotas, vm.notaDaLinha);
  // onde mais a parcela está (fora desta linha): as já pagas saem das sugestões e pedem confirmação
  const outras = (x: Escolha) => pagas.achar(x.nota, x.parcela.n).filter(p => !(p.competencia === aqui.competencia && p.banco === aqui.banco && p.linha === l.chave));
  const notas = doMes.notas;
  const [busca, setBusca] = useState('');
  // a janelinha na frente, maior (16/12/2026: "deixa abrir outra popup dessas notas, uma mini popup na frente, só para aumentar a tela")
  const [grande, setGrande] = useState(false);
  // a nota fora do comum esperando a confirmação, dentro da janela (17/12/2026: no lugar do window.confirm)
  const [confirmando, setConfirmando] = useState<ConfirmacaoDaNota<Escolha> | null>(null);
  const salva = vm.notaDaLinha(l.chave);

  const q = busca.trim().toLowerCase();
  // com busca, o que achar; sem, as que casam primeiro e depois todas as outras do mês; as já pagas por último
  const { lista, listaGrande } = escolhasDaLinha(notas, l, { busca, folga: vm.folgaDaNota, outras });
  /** onde a parcela já está, para o aviso: a linha do mês (dia e valor), a outra conta, o outro mês */
  const onde = (p: PagamentoDaParcela) => {
    const conta = p.banco === aqui.banco ? '' : ' no ' + (vm.bancos.find(b => b.id === p.banco)?.nome || 'outra conta');
    if (p.competencia !== aqui.competencia) return 'em ' + p.competencia.slice(5) + '/' + p.competencia.slice(0, 4) + conta;
    const linha = p.banco === aqui.banco ? vm.linhas.find(x => x.chave === p.linha) : null;
    return (linha ? 'na linha de ' + vm.dataBR(linha.data).slice(0, 5) + ' (R$ ' + vm.valor(linha.valor) + ')' : 'em outra linha') + conta;
  };

  const rotulo = (x: Escolha) => 'NF ' + x.nota.numero + (x.nota.parcelas.length > 1 ? ' · ' + x.parcela.n + '/' + x.nota.parcelas.length : '');
  /** grava a nota escolhida na linha (ou tira, com null): o mesmo que o confirm gravava */
  const gravar = (x: Escolha | null) => {
    vm.associarNota(l.chave, x ? {
      chave: chaveDaNota(x.nota), numero: x.nota.numero, modelo: x.nota.modelo, empresa: x.nota.empresa, cnpj: x.nota.cnpj, tipo: x.nota.tipo,
      parcela: x.parcela.n, parcelas: x.nota.parcelas.length, valor: x.parcela.valor, vencimento: x.parcela.vencimento,
      ...(x.nota.retencoes?.length ? { retencoes: x.nota.retencoes } : {}), em: new Date().toISOString(), por: vm.quem,
    } : null);
    setConfirmando(null);
    setBusca('');
    setGrande(false);
  };
  /** o clique, o Enter da busca ou o Ver todas: sem problema, grava; com problema, pede a confirmação aqui dentro (NB-06) */
  const associar = (x: Escolha) => {
    const r = aoEscolherNota(x, problemasDaEscolha(x, l, vm.folgaDaNota, outras(x), aqui, { onde, valor: vm.valor }));
    if (r.gravar) gravar(r.gravar); else setConfirmando(r.confirmar);
  };
  const ehAConfirmar = (x: Escolha) => !!confirmando && confirmando.escolha.parcela.n === x.parcela.n && chaveDaNota(confirmando.escolha.nota) === chaveDaNota(x.nota);
  /** a confirmação dentro da janela: a nota, o que não bate e os dois botões */
  const quadroDeConfirmar = confirmando && (
    <div className="lt-nota-confirmar" role="alertdialog" aria-label="Confirmar a nota"
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setConfirmando(null); } }}>
      <b>{rotulo(confirmando.escolha)} · {confirmando.escolha.nota.empresa}</b>
      <ul>{confirmando.problemas.map(p => <li key={p}><Icone nome="alert" />{p}</li>)}</ul>
      <span className="lt-nota-confirmar-botoes">
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirmando(null)}>Cancelar</button>
        <button type="button" className="btn btn-primary btn-sm" autoFocus onClick={() => gravar(confirmando.escolha)}>Associar mesmo assim</button>
      </span>
    </div>
  );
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
          <button type="button" className="link-btn" onClick={() => gravar(null)}>tirar</button>
        </div>
      ) : lista.length ? (
        <>
          <div className="lt-nota-assoc-dica">
            <span className="hint">{q ? 'Clique para associar · Enter associa a primeira' : 'Sugeridas pelo valor · clique para associar'}</span>
            {/* a janela maior, um link discreto no lugar do botão com caixa (16/12/2026: "melhora esse ícone, tá feio assim") */}
            <button type="button" className="lt-nota-ver-todas" onClick={() => { setConfirmando(null); setGrande(true); }} title="Abrir todas as notas do mês numa janela maior">Ver todas<Icone nome="chevronRight" /></button>
          </div>
          {/* a lista numa altura fixa, com rolagem: a janela não cresce nem encolhe com a busca (16/12/2026: "esse aumento de
              tamanho gera estranheza") */}
          {confirmando && !grande ? quadroDeConfirmar : <div className="lt-nota-assoc-lista">
          {lista.map(x => (
            // a linha inteira associa, com um clique (16/12/2026: "deixa isso aqui mais usável")
            <button type="button" key={chaveDaNota(x.nota) + '|' + x.parcela.n} className="lt-nota-assoc-item lt-nota-assoc-opcao" onClick={() => associar(x)} title={'Associar a ' + rotulo(x) + ' (' + x.nota.modelo + ')'}>
              <span className="lt-nota-assoc-radio" aria-hidden="true" />
              <span className="lt-nota-assoc-quem"><b>{x.nota.empresa}</b><small title={x.nota.modelo}>{rotulo(x)} · vence {vm.dataBR(x.parcela.vencimento).slice(0, 5)}{q && seloDaParcela(outras(x), aqui) ? ' · ' + seloDaParcela(outras(x), aqui) : ''}</small></span>
              <span className="num lt-nota-assoc-valor">R$ {vm.valor(x.parcela.valor)}{juros(x) > 0 && <small>+ {vm.valor(juros(x))} de juros</small>}</span>
              <span className="lt-nota-assoc-acao"><Icone nome="plus" />Associar</span>
            </button>
          ))}
          </div>}
        </>
      ) : (
        <div className="lt-nota-assoc-dica">
          <span className="hint">{q ? 'Nenhuma nota com essa busca.' : doMes.carregando ? 'Procurando as notas…' : !notas.length ? (doMes.pedindo ? 'O robô do SIEG está baixando as notas…' : 'Sem notas do SIEG nestes meses.') : 'Nenhuma nota com esse valor.'}</span>
          {!q && !notas.length && doMes.semResumo.length > 0 && !doMes.pedindo && <button type="button" className="lt-nota-ver-todas" onClick={doMes.pedirAoSieg} title={'Pede ao robô do SIEG os XMLs de ' + doMes.semResumo.join(', ')}>Puxar do SIEG<Icone nome="download" /></button>}
          <button type="button" className="lt-nota-ver-todas" onClick={() => { setConfirmando(null); setGrande(true); }} title="Abrir todas as notas do mês numa janela maior">Ver todas<Icone nome="chevronRight" /></button>
        </div>
      )}
      {grande && (
        <Janela titulo="Notas fiscais" caminho={<b>Associar ao lançamento de {vm.dataBR(l.data).slice(0, 5)} · R$ {vm.valor(Math.abs(l.valor))}</b>} fechar={() => { setGrande(false); setConfirmando(null); }} className="lt-janela-notas">
          <div className="registro-corpo lt-notas-grande">
            <input type="search" autoFocus value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar pelo número da nota ou pela empresa" aria-label="Buscar a nota"
              onKeyDown={e => { if (e.key === 'Enter' && listaGrande[0]) { e.preventDefault(); associar(listaGrande[0]); } }} />
            <div className="lt-notas-grande-cabeca" aria-hidden="true"><span /><span>Empresa</span><span>Nota</span><span>Vencimento</span><span className="num">Valor</span><span /></div>
            <div className="lt-notas-grande-lista">
              {listaGrande.map(x => {
                const sugerida = casa(l, x.nota, x.parcela, vm.folgaDaNota);
                const eh = !!salva && salva.parcela === x.parcela.n && mesmaNota(salva, x.nota);
                const paga = seloDaParcela(outras(x), aqui);
                return (
                  <Fragment key={chaveDaNota(x.nota) + '|' + x.parcela.n}>
                  <button type="button" className={'lt-notas-grande-item' + (eh ? ' escolhida' : '') + (ehAConfirmar(x) ? ' confirmando' : '')} onClick={() => associar(x)}>
                    <span className="lt-nota-assoc-radio" aria-hidden="true" />
                    <span className="lt-nota-assoc-quem"><b>{x.nota.empresa}</b><small className="num">{vm.mascaraDocumento(x.nota.cnpj)}</small></span>
                    <span className="lt-nota-assoc-quem"><b>{rotulo(x)}</b><small title={retencoes(x.nota)}>{x.nota.modelo} · {x.nota.tipo}{x.nota.retencoes ? ' · ' + retencoes(x.nota) : ''}</small></span>
                    <span className="num">{vm.dataBR(x.parcela.vencimento)}</span>
                    <span className="num lt-nota-assoc-valor">R$ {vm.valor(x.parcela.valor)}{juros(x) > 0 && <small>+ {vm.valor(juros(x))} de juros</small>}</span>
                    <span>{eh ? <span className="lt-status lt-status-conciliada">associada</span> : paga ? <span className="lt-status">{paga}</span> : sugerida ? <span className="lt-status lt-status-sugerida">pelo valor</span> : null}</span>
                  </button>
                  {ehAConfirmar(x) && quadroDeConfirmar}
                  </Fragment>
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
