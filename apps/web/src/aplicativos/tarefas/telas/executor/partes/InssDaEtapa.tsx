// A conferência do INSS na etapa da folha, no desenho da Importação do banco (Vitor, 05/10/2026): a linha "INSS a recolher"
// com o Razão (XLS) e as Guias (PDF dos comprovantes) à direita, a grade dos meses (provisão, guia, diferença, baixa; clicar
// abre o mês) e a faixa Lançamentos sugeridos (o Grupo a grupo saiu: Vitor, 07/10/2026); embaixo, o fechamento do saldo.
import { CampoArquivo, Icone, LogoBanco, LogoInss } from '@nads/ui';
import { useEffect, useId, useState } from 'react';
import { BotaoImportarNoAlterdata } from '../../../../../comum/BotaoImportarNoAlterdata';
import { FaixaQueAbre } from '../../../../../comum/FaixaQueAbre';
import { useNovidade } from '../../../../../comum/novidades';
import type { InssDaEtapa as Inss } from '../useInssDaEtapa';
import { BotaoDeTeste, type ItemDeTeste } from '../../../../../comum/BotaoDeTeste';
import { BotaoDiario } from '../../../../../comum/BotaoDiario';
import { useColunaAjustavel, ValorNaGrade } from '../../../../../comum/GradeDosMeses';
import type { RazaoDaFolha as VmFolha } from '../useRazaoDaFolha';
import { RazaoDaFolha } from './RazaoDaFolha';
import { ImportarRazaoComRobo } from './ImportarRazaoComRobo';
import { FgtsDaEtapa } from './FgtsDaEtapa';
import type { FgtsDaEtapa as VmFgts } from '../useFgtsDaEtapa';
import { MenuDeConta } from '../../../etapas/creditor/partes/MenuDeConta';
import { tarefas as t } from '@nads/core';
import { DarF7NosZerados } from './DarF7NosZerados';
import { mesDoRazao, problemaDaDivisao, problemaDaExclusao, somaDaDivisao, type Divisao, problemaDaTroca, problemaDoLancamento, problemaDoValorNovo, resumoDoLancamento, type CorrecoesPeloRobo, type Exclusao, type LancamentoNovo, type TrocaDaDevedora, type ValorNovo } from '../useCorrecoesPeloRobo';

const BAIXA: Record<Inss['meses'][number]['baixa'], string> = { ok: '✓', falta: 'Falta', 'nao-pago': 'Não pago', depois: 'Depois', fora: '—', 'sem-guia': '—', 'em-aberto': 'Em aberto' };

function Importar({ id, titulo, aceitar, varios, lendo, onArquivos }: { id: string; titulo: string; aceitar: string; varios?: boolean; lendo?: boolean; onArquivos: (fs: File[]) => void }) {
  if (lendo) return <span className="icon-btn icon-btn-sm imp-btn" title="Lendo…"><span className="btn-spinner" /></span>;
  return (
    <>
      <label htmlFor={id} className="icon-btn icon-btn-sm imp-btn" title={'Importar ' + titulo} aria-label={'Importar ' + titulo}><Icone nome="upload" /></label>
      <CampoArquivo semCaixa id={id} multiplo={varios} aceitar={aceitar} onEscolherVarios={onArquivos} onEscolher={f => onArquivos(f ? [f] : [])} />
    </>
  );
}

function Importado({ titulo, onExcluir }: { titulo: string; onExcluir: () => void }) {
  return (
    <button type="button" className="icon-btn icon-btn-sm imp-btn imp-feito" onClick={onExcluir} title={titulo + ': importado. Clique para tirar.'} aria-label={'Tirar ' + titulo}>
      <Icone nome="check" className="imp-feito-ok" /><Icone nome="x" className="imp-feito-x" />
    </button>
  );
}

/**
 * A competência trocada no histórico (09/12/2026, Vitor, na 287: "corrigindo da check no nads"): os lançamentos que a guia do mês
 * seguinte pagou com a competência do mês anterior no histórico; cada um com o botão que pede ao robô só o texto novo, um por vez.
 */
function CompetenciaNoHistorico({ h }: { h: Inss['historicos'] }) {
  return (
    <FaixaQueAbre titulo="Competência no histórico" qtd={h.itens.length} aviso={!h.todosFeitos}>
      <div className="imp-mov-caixa">
        <p className="hint">
          {h.todosFeitos
            ? 'O robô corrigiu o histórico no Alterdata: puxe o razão de novo para a grade conferir.'
            : 'A guia do mês seguinte pagou estes lançamentos, mas o histórico tem a competência do mês anterior. Só o texto do histórico muda: o valor e as contas ficam.'}
        </p>
        <div className="imp-mov">
          <table className="table-compact">
            <thead><tr><th>Data</th><th>Débito</th><th className="num">Valor</th><th>Histórico</th><th><span className="sr-only">Corrigir</span></th></tr></thead>
            <tbody>
              {h.itens.map(i => (
                <tr key={i.chave}>
                  <td>{i.data}</td>
                  <td title={i.nomeDaDevedora}>{i.devedora}</td>
                  <td className="num">{i.valor}</td>
                  <td className="wrap">{i.historico}<span className="hint" style={{ display: 'block', marginTop: 2 }}>{i.de} → {i.para}</span></td>
                  <td>
                    {i.situacao === 'feito' ? <span title="Corrigido no Alterdata" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}><Icone nome="check" width={14} height={14} />Corrigido</span>
                      : i.situacao === 'andando' ? <span className="hint"><span className="btn-spinner" /> {h.rotulo} corrigindo…</span>
                        : h.disponivel && i.aceito ? (
                          <button type="button" className="btn btn-outline btn-sm" disabled={h.ocupado} onClick={() => { void i.pedir(); }}
                            title={h.ocupado ? 'Espere o pedido que está no robô' : 'Pedir ao robô: o histórico fica "' + i.historicoNovo + '"'}>
                            Corrigir a competência no histórico
                          </button>
                        ) : <span className="hint">{h.disponivel ? 'O robô não aceita este histórico' : 'Corrija no Alterdata'}</span>}
                    {i.erro && <span className="ext-neg" style={{ display: 'block' }} title={i.erro}>{i.erro}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {h.erro && <p className="ext-neg">{h.erro}</p>}
      </div>
    </FaixaQueAbre>
  );
}

const SITUACAO = { andando: 'no robô…', feito: 'Feito no Alterdata', erro: 'Erro', cancelado: 'Cancelado' } as const;
const TIPO = { lancar: 'Lançar', trocar: 'Trocar a devedora', alterar: 'Alterar o valor', excluir: 'Excluir', dividir: 'Dividir o pagamento', f7: 'Dar F7', lote: 'Trocar em lote' } as const;
const brl = (n: number) => Math.abs(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const saldoBR = (n: number) => brl(n) + (Math.abs(n) < 0.005 ? '' : n < 0 ? ' D' : ' C');
const dataBR = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);

/**
 * Corrigir no Alterdata pelo robô (09/12/2026, Vitor, na 66: "corrige a 66, pode corrigir"): o Lançar (um lançamento novo, no lote
 * MOVIMENTO do ano que já existe) e o Trocar a devedora do pagamento (o banco, a credora, nunca muda). Cada botão mostra o
 * lançamento e pede o ok; um pedido de cada vez; embaixo, os pedidos e como ficaram.
 */
/**
 * O modelo do pagamento a fornecedor para o Trocar a devedora (14/12/2026): a NF e a duplicata da compra no razão do fornecedor (o
 * Ver o razão da devedora nova), o nome dela, e o F7 dele: do mês da compra ao do pagamento, pesquisando a NF.
 */
function tituloDoPagamento(c: CorrecoesPeloRobo, x: TrocaDaDevedora): { texto: string; dica: string; f7: { mes: string; ate: string; pesquisa: string } | null } {
  const conta = x.debito.trim();
  const nome = c.nomeDaConta(conta);
  const dataIso = t.dataIsoDoBR(x.data);
  const valor = /^[0-9.]{1,15},[0-9]{2}$/.test(x.valor.trim()) ? Number(x.valor.trim().replace(/\./g, '').replace(',', '.')) : 0;
  const rm = c.razaoDoMes && c.razaoDoMes.conta === conta ? c.razaoDoMes : null;
  const compra = rm && valor ? t.compraDoPagamento(rm.razao, valor, dataIso) : null;
  // a NF que a pessoa já pôs no histórico vale mais que a achada
  const doTexto = /nº\s*([0-9]{1,9})\/([0-9]{1,3}|\?)/.exec(x.historico || '');
  const nf = doTexto?.[1] || compra?.titulo.nf || '';
  const dup = (doTexto && doTexto[2] !== '?' ? doTexto[2] : '') || compra?.titulo.dup || '';
  const texto = t.historicoDePagamentoDeTitulo(nf, dup, nome);
  const mesBR = (iso: string) => iso.slice(5, 7) + '/' + iso.slice(0, 4);
  const dica = compra ? 'A NF ' + compra.titulo.nf + (compra.titulo.dup ? ', duplicata ' + compra.titulo.dup : '') + ' veio da compra de ' + dataBR(compra.linha.data) + ' (' + brl(compra.linha.valor) + '): "' + compra.linha.historico.slice(0, 80) + '".' + (dup ? '' : ' Ponha a duplicata no lugar do "?".')
    : rm ? 'No razão da ' + conta + ' não achei uma compra só com NF que feche com ' + (x.valor || 'o valor') + ': ponha a NF e a duplicata no lugar dos "?".'
    : 'Para trazer a NF da compra, puxe antes o razão da ' + (conta || 'devedora nova') + ' no Ver o razão (o mês da compra ao do pagamento).' + (nome ? '' : ' O nome do fornecedor não está no razão: escreva no lugar do "?".');
  const f7 = nf && dataIso ? { mes: mesBR(compra ? compra.linha.data : dataIso), ate: mesBR(dataIso), pesquisa: nf } : null;
  return { texto, dica, f7 };
}

function CorrigirPeloRobo({ c, contaInss }: { c: CorrecoesPeloRobo; contaInss: string }) {
  const [l, setL] = useState<LancamentoNovo>({ data: '', debito: '', credito: contaInss, valor: '', historico: '' });
  const [x, setX] = useState<TrocaDaDevedora>({ banco: '', data: '', valor: '', debitoAntes: '', debito: contaInss });
  const [v, setV] = useState<ValorNovo>({ banco: '', data: '', debito: contaInss, valor: '', valorNovo: '' });
  const [ex, setEx] = useState<Exclusao>({ data: '', debito: '', credito: '', valor: '' });
  const divisaoVazia = (): Divisao => ({ banco: '', data: '', valor: '', debitoAntes: '', partes: [{ debito: '', valor: '' }, { debito: '', valor: '' }, { debito: '', valor: '' }] });
  const [dv, setDv] = useState<Divisao>(divisaoVazia);
  const faltaDv = problemaDaDivisao(dv);
  const parte = (i: number, mudar: Partial<Divisao['partes'][number]>) => setDv({ ...dv, partes: dv.partes.map((p, j) => (j === i ? { ...p, ...mudar } : p)) });
  const [rz, setRz] = useState({ conta: '', mes: '', ate: '' });
  const [pesquisaF7, setPesquisaF7] = useState('');
  const [contaNova, setContaNova] = useState('');
  const faltaV = problemaDoValorNovo(v);
  const faltaEx = problemaDaExclusao(ex);
  const faltaRz = /^[0-9]{1,10}$/.test(rz.conta) && mesDoRazao(rz.mes) && (!rz.ate.trim() || mesDoRazao(rz.ate) >= mesDoRazao(rz.mes)) ? '' : 'a conta e o mês (MM/AAAA)';
  // a conta do INSS a recolher chega depois (o balancete carrega): entra no Crédito e na Devedora nova enquanto estão vazios
  useEffect(() => {
    if (!contaInss) return;
    setL(a => (a.credito ? a : { ...a, credito: contaInss }));
    setX(a => (a.debito ? a : { ...a, debito: contaInss }));
    setV(a => (a.debito ? a : { ...a, debito: contaInss }));
  }, [contaInss]);
  const faltaL = problemaDoLancamento(l);
  const faltaX = problemaDaTroca(x);
  // o histórico do pagamento a fornecedor (14/12/2026, o Vitor: "Pagamento de título nº [NF]/[DUP] - [NOME]" e F7 zerando o fornecedor)
  const comHistorico = useNovidade('historico-do-titulo');
  const titulo = tituloDoPagamento(c, x);
  const campo = (rotulo: string, valor: string, mudar: (v: string) => void, largura: number, dica?: string) => (
    <label className="hint" style={{ display: 'inline-flex', flexDirection: 'column', gap: 2 }}>
      {rotulo}
      <input className="input input-sm" style={{ width: largura }} value={valor} placeholder={dica} onChange={e => { c.limparErro(); mudar(e.target.value); }} />
    </label>
  );
  const espera = c.ocupado ? 'Espere o pedido que está no robô' : '';
  return (
    <FaixaQueAbre titulo="Corrigir no Alterdata pelo robô" qtd={c.itens.length} aviso={c.itens.some(i => i.situacao === 'erro')}>
      <div className="imp-mov-caixa">
        {!c.disponivel ? <p className="hint">O robô do PC não está ligado para a sua conta: corrija no Alterdata.</p> : (
          <>
            <p className="hint">Lançar: um lançamento novo no lote MOVIMENTO do ano, que já existe.</p>
            <div className="btn-row" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
              {campo('Data', l.data, v => setL({ ...l, data: v }), 100, 'dd/mm/aaaa')}
              {campo('Débito', l.debito, v => setL({ ...l, debito: v }), 80)}
              {campo('Crédito', l.credito, v => setL({ ...l, credito: v }), 80)}
              {campo('Valor', l.valor, v => setL({ ...l, valor: v }), 100, '0,00')}
              {campo('Histórico', l.historico, v => setL({ ...l, historico: v }), 320)}
              <button type="button" className="btn btn-primary btn-sm" disabled={!!faltaL || c.ocupado} title={espera || (faltaL ? 'Falta ' + faltaL : 'Mostra o lançamento e pede o ok')}
                onClick={() => { void c.lancar(l).then(ok => { if (ok) setL({ data: '', debito: '', credito: contaInss, valor: '', historico: '' }); }); }}>
                <Icone nome="robo" />Lançar
              </button>
            </div>
            <p className="hint" style={{ marginTop: 12 }}>Trocar a devedora do pagamento: o pagamento do banco lançado com a devedora errada. O banco (o crédito) não muda.</p>
            <div className="btn-row" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
              {campo('Banco (crédito)', x.banco, v => setX({ ...x, banco: v }), 110)}
              {campo('Data', x.data, v => setX({ ...x, data: v }), 100, 'dd/mm/aaaa')}
              {campo('Valor', x.valor, v => setX({ ...x, valor: v }), 100, '0,00')}
              {campo('Devedora de agora', x.debitoAntes, v => setX({ ...x, debitoAntes: v }), 120)}
              {campo('Devedora nova', x.debito, v => setX({ ...x, debito: v }), 110)}
              <button type="button" className="btn btn-primary btn-sm" disabled={!!faltaX || c.ocupado} title={espera || (faltaX ? 'Falta ' + faltaX : 'Mostra a troca e pede o ok')}
                onClick={() => { void c.trocar(x).then(ok => { if (ok) setX({ banco: '', data: '', valor: '', debitoAntes: '', debito: contaInss }); }); }}>
                <Icone nome="trocar" />Trocar a devedora do pagamento
              </button>
            </div>
            {comHistorico && (
              <div className="btn-row" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
                {campo('Total do múltiplo (opcional)', x.total || '', v => setX({ ...x, total: v }), 150, 'a parte de um múltiplo')}
                {campo('Histórico (opcional)', x.historico || '', v => setX({ ...x, historico: v }), 420, 'em branco: o histórico não muda')}
                <button type="button" className="btn btn-outline btn-sm" disabled={!/^[0-9]{1,10}$/.test(x.debito.trim())}
                  title={'Pagamento a fornecedor: "Pagamento de título nº [NF]/[DUP] - [NOME]". ' + titulo.dica}
                  onClick={() => { c.limparErro(); setX({ ...x, historico: titulo.texto }); }}>
                  <Icone nome="lapis" />Pagamento de título
                </button>
                <button type="button" className="btn btn-outline btn-sm" disabled={!titulo.f7}
                  title={titulo.f7 ? 'Preenche o Ver o razão da ' + x.debito.trim() + ' de ' + titulo.f7.mes + ' a ' + titulo.f7.ate + ' e a pesquisa "' + titulo.f7.pesquisa + '": puxe o razão depois da troca e dê o F7 se a soma zerar' : 'Falta a data do pagamento e a NF (no histórico ou da compra)'}
                  onClick={() => { if (!titulo.f7) return; setRz({ conta: x.debito.trim(), mes: titulo.f7.mes, ate: titulo.f7.ate }); setPesquisaF7(titulo.f7.pesquisa); }}>
                  <Icone nome="robo" />Preparar o F7 no fornecedor
                </button>
                <label className="hint" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} title="O robô faz e confere tudo, tira a foto e fecha sem gravar">
                  <input type="checkbox" checked={!!x.simular} onChange={e => setX({ ...x, simular: e.target.checked })} />Simular (não grava)
                </label>
                <span className="hint" style={{ flexBasis: '100%' }}>{titulo.dica}</span>
              </div>
            )}
            <p className="hint" style={{ marginTop: 12 }}>Alterar o valor do pagamento: o lançamento do banco passa ao valor da guia sem a multa e os juros. Lance antes a multa e os juros contra o banco; o saldo do banco não muda.</p>
            <div className="btn-row" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
              {campo('Banco (crédito)', v.banco, b => setV({ ...v, banco: b }), 110)}
              {campo('Data', v.data, b => setV({ ...v, data: b }), 100, 'dd/mm/aaaa')}
              {campo('Devedora', v.debito, b => setV({ ...v, debito: b }), 90)}
              {campo('Valor de agora', v.valor, b => setV({ ...v, valor: b }), 110, '0,00')}
              {campo('Valor novo', v.valorNovo, b => setV({ ...v, valorNovo: b }), 110, '0,00')}
              <button type="button" className="btn btn-primary btn-sm" disabled={!!faltaV || c.ocupado} title={espera || (faltaV ? 'Falta ' + faltaV : 'Mostra a alteração e pede o ok')}
                onClick={() => { void c.alterarValor(v).then(ok => { if (ok) setV({ banco: '', data: '', debito: contaInss, valor: '', valorNovo: '' }); }); }}>
                <Icone nome="lapis" />Alterar o valor
              </button>
            </div>
            <p className="hint" style={{ marginTop: 12 }}>Dividir o pagamento: o lançamento do banco com uma devedora vira um múltiplo com várias (PIS e COFINS na mesma guia; principal e multa). Uma das partes é a devedora de agora; as partes somam o total. O banco (o crédito) não muda.</p>
            <div className="btn-row" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
              {campo('Banco (crédito)', dv.banco, b => setDv({ ...dv, banco: b }), 110)}
              {campo('Data', dv.data, b => setDv({ ...dv, data: b }), 100, 'dd/mm/aaaa')}
              {campo('Total', dv.valor, b => setDv({ ...dv, valor: b }), 100, '0,00')}
              {campo('Devedora de agora', dv.debitoAntes, b => setDv({ ...dv, debitoAntes: b }), 120)}
            </div>
            <div className="btn-row" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
              {dv.partes.map((p, i) => (
                <span key={i} style={{ display: 'inline-flex', gap: 6, alignItems: 'flex-end' }}>
                  {campo('Devedora ' + (i + 1), p.debito, b => parte(i, { debito: b }), 90)}
                  {campo('Valor ' + (i + 1), p.valor, b => parte(i, { valor: b }), 100, '0,00')}
                </span>
              ))}
              {dv.partes.length < 8 && (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setDv({ ...dv, partes: [...dv.partes, { debito: '', valor: '' }] })}>
                  <Icone nome="plus" />Parte
                </button>
              )}
              <span className="hint">Soma {somaDaDivisao(dv) || '—'}</span>
              <button type="button" className="btn btn-primary btn-sm" disabled={!!faltaDv || c.ocupado} title={espera || (faltaDv ? 'Falta ' + faltaDv : 'Mostra a divisão e pede o ok')}
                onClick={() => { void c.dividir(dv).then(ok => { if (ok) setDv(divisaoVazia()); }); }}>
                <Icone nome="lapis" />Dividir o pagamento
              </button>
            </div>
            {comHistorico && <p className="hint">O histórico de uma parte: depois de dividir, use o Trocar a devedora acima com o valor da parte, o Total do múltiplo e o histórico (só a partida pedida muda). Da primeira vez, marque Simular.</p>}
            <p className="hint" style={{ marginTop: 12 }}>Excluir um lançamento (não se desfaz): o que bate na data, no valor, no débito e no crédito.</p>
            <div className="btn-row" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
              {campo('Data', ex.data, b => setEx({ ...ex, data: b }), 100, 'dd/mm/aaaa')}
              {campo('Débito', ex.debito, b => setEx({ ...ex, debito: b }), 80)}
              {campo('Crédito', ex.credito, b => setEx({ ...ex, credito: b }), 80)}
              {campo('Valor', ex.valor, b => setEx({ ...ex, valor: b }), 100, '0,00')}
              <button type="button" className="btn btn-outline btn-sm" disabled={!!faltaEx || c.ocupado} title={espera || (faltaEx ? 'Falta ' + faltaEx : 'Mostra o lançamento e pede o ok')}
                onClick={() => { void c.excluir(ex).then(ok => { if (ok) setEx({ data: '', debito: '', credito: '', valor: '' }); }); }}>
                <Icone nome="lixeira" />Excluir
              </button>
            </div>
            <p className="hint" style={{ marginTop: 12 }}>Ver o razão de uma conta num mês ou de um mês a outro (o banco, a multa e os juros), sem mexer na grade.</p>
            <div className="btn-row" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
              {campo('Conta', rz.conta, b => setRz({ ...rz, conta: b }), 90)}
              {campo('Mês', rz.mes, b => setRz({ ...rz, mes: b }), 90, 'MM/AAAA')}
              {campo('Até (opcional)', rz.ate, b => setRz({ ...rz, ate: b }), 100, 'MM/AAAA')}
              <button type="button" className="btn btn-outline btn-sm" disabled={!!faltaRz || c.ocupado} title={espera || (faltaRz ? 'Falta ' + faltaRz : 'Puxa o razão do mês pelo robô')}
                onClick={() => { void c.verRazaoDoMes(rz.conta.trim(), rz.mes.trim(), rz.ate.trim()); }}>
                {c.consultando ? <span className="btn-spinner" /> : <Icone nome="fileSearch" />}Ver o razão
              </button>
            </div>
            {c.razaoDoMes && (
              <div className="imp-mov" style={{ marginTop: 8 }}>
                <p className="hint">Razão da conta {c.razaoDoMes.conta}{c.nomeDaConta(c.razaoDoMes.conta) ? ' · ' + c.nomeDaConta(c.razaoDoMes.conta) : ''}, {c.razaoDoMes.mes.slice(5, 7)}/{c.razaoDoMes.mes.slice(0, 4)}{c.razaoDoMes.ate !== c.razaoDoMes.mes ? ' a ' + c.razaoDoMes.ate.slice(5, 7) + '/' + c.razaoDoMes.ate.slice(0, 4) : ''}: saldo anterior {saldoBR(c.razaoDoMes.razao.saldoInicial)}, saldo final {saldoBR(c.razaoDoMes.razao.saldoFinal)}, {c.razaoDoMes.razao.lancamentos.length} lançamentos.</p>
                <table className="table-compact">
                  <thead><tr><th>Data</th><th>Contrapartida</th><th>Histórico</th><th className="num">Débito</th><th className="num">Crédito</th><th className="num">Saldo</th></tr></thead>
                  <tbody>
                    {c.razaoDoMes.razao.lancamentos.map((l, i) => (
                      <tr key={i}>
                        <td>{dataBR(l.data)}</td>
                        <td className="wrap">{l.contrapartida}{l.nomeContrapartida ? ' · ' + l.nomeContrapartida : ''}</td>
                        <td className="wrap">{l.historico}</td>
                        <td className="num">{l.valor < 0 ? brl(l.valor) : ''}</td>
                        <td className="num">{l.valor > 0 ? brl(l.valor) : ''}</td>
                        <td className="num">{saldoBR(l.saldo)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {/* o Dar F7 nas linhas do período com a pesquisa, só se a soma zerar (09/12/2026, Vitor: "dá F7 no que dá aí") */}
                {(() => {
                  const rm = c.razaoDoMes;
                  const ls = t.linhasDaConsulta(rm.razao, rm.mes, rm.ate, pesquisaF7);
                  const soma = t.somaEmCentavos(ls);
                  const falta = !ls.length ? 'nenhuma linha no período com essa pesquisa' : soma !== 0 ? 'a soma não zera' : pesquisaF7.trim() && !t.PESQUISA_DO_F7.test(pesquisaF7.trim()) ? 'a pesquisa com símbolos que o robô não aceita' : '';
                  return (
                    <div className="btn-row" style={{ alignItems: 'flex-end', flexWrap: 'wrap', marginTop: 8 }}>
                      {campo('Pesquisa (opcional)', pesquisaF7, setPesquisaF7, 200, 'ex.: ref. 03/2026, o valor, o DAE')}
                      <span className="hint">{ls.length} linha{ls.length === 1 ? '' : 's'} de {rm.mes.slice(5, 7)}/{rm.mes.slice(0, 4)}{rm.ate !== rm.mes ? ' a ' + rm.ate.slice(5, 7) + '/' + rm.ate.slice(0, 4) : ''}{pesquisaF7.trim() ? ' com a pesquisa' : ''} · soma <b className={soma !== 0 ? 'ext-neg' : undefined}>{saldoBR(soma / 100)}</b></span>
                      <button type="button" className="btn btn-primary btn-sm" disabled={!!falta || c.ocupado} title={espera || (falta ? 'Não dá: ' + falta : 'Mostra as linhas e pede o ok')}
                        onClick={() => { void c.darF7(pesquisaF7); }}>
                        <Icone nome="robo" />Dar F7
                      </button>
                      {/* a contrapartida em lote das mesmas linhas (11/12/2026, a 66) */}
                      {campo('Trocar a contrapartida para', contaNova, setContaNova, 120, 'ex.: 89203')}
                      <button type="button" className="btn btn-outline btn-sm" disabled={!ls.length || !pesquisaF7.trim() || !contaNova.trim() || c.ocupado} title="Mostra quantas linhas e o total, e pede o ok"
                        onClick={() => { void c.trocarEmLote(pesquisaF7, contaNova); }}>
                        <Icone nome="trocar" />Trocar em lote
                      </button>
                    </div>
                  );
                })()}
                {/* a conta conferida: o F7 nos grupos que zeram (09/12/2026, Vitor) */}
                {!c.ocupado && <DarF7NosZerados codigo={c.codigo} empresa={c.empresa} conta={c.razaoDoMes.conta} razao={c.razaoDoMes.razao} />}
              </div>
            )}
          </>
        )}
        {c.erro && <p className="ext-neg">{c.erro}</p>}
        {c.itens.length > 0 && (
          <div className="imp-mov" style={{ marginTop: 12 }}>
            <table className="table-compact">
              <thead><tr><th>Pedido</th><th>O quê</th><th>Situação</th></tr></thead>
              <tbody>
                {c.itens.map(i => (
                  <tr key={i.id}>
                    <td>{TIPO[i.tipo]}</td>
                    <td className="wrap">{i.resumo}</td>
                    <td>
                      {i.situacao === 'andando' ? <span className="hint" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span className="btn-spinner" /> {c.rotulo} {SITUACAO.andando}
                        <button type="button" className="btn btn-outline btn-sm" title="O robô para e volta o Alterdata ao ponto de antes" onClick={() => { void c.cancelar(i.id); }}>Cancelar</button></span>
                        : i.situacao === 'feito' ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icone nome="check" width={14} height={14} />{SITUACAO.feito}</span>
                          : <span className="ext-neg" title={i.erro}>{SITUACAO[i.situacao]}{i.erro ? ': ' + i.erro : ''}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {c.itens.every(i => i.situacao !== 'andando') && <p className="hint">Depois de corrigir, puxe o razão de novo para a grade conferir.</p>}
          </div>
        )}
      </div>
    </FaixaQueAbre>
  );
}

export function InssDaEtapa({ inss, conferir, teste = [], folha, so, conferenciaFgts }: {
  /** só uma parte (as abas Salários / INSS / FGTS da tela; Vitor, 07/10/2026); sem isso, tudo junto */
  so?: 'salarios' | 'inss' | 'fgts';
  inss: Inss; conferir?: string[]; teste?: ItemDeTeste[];
  /** as linhas de Salários a pagar e FGTS a recolher (a tela da etapa; Vitor, 07/10/2026) */
  folha?: { salarios: VmFolha; fgts: VmFolha };
  /** a conferência do FGTS (razão × guias do FGTS Digital; Vitor, 16/10/2026), embaixo da linha do FGTS */
  conferenciaFgts?: VmFgts;
}) {
  const idRazao = useId();
  const idGuias = useId();
  const [aberta, setAberta] = useState(true);
  const grade = useColunaAjustavel('inss', '96px', inss.meses.length);
  const salarios = folha?.salarios;
  const fgts = folha?.fgts;
  // o ⚡ de cada coisa a importar: o razão e as guias do INSS separados (para testar as guias também)
  const dev = teste.length > 0;
  const testeRazao: ItemDeTeste[] = dev ? [{ rotulo: 'Razão do INSS de teste', onClick: inss.implantarRazaoDeTeste }] : [];
  const testeGuias: ItemDeTeste[] = dev ? [{ rotulo: 'Guias do INSS de teste', onClick: inss.implantarGuiasDeTeste }] : [];
  return (
    <div className="executor-razao">
      <div className="imp-lista">
        {/* na ordem do nome da etapa: Salários, INSS e FGTS */}
        {salarios && (!so || so === 'salarios') && <RazaoDaFolha vm={salarios} dev={dev} />}
        {(!so || so === 'inss') && <div className="imp-bloco">
          <div className="imp-linha">
            <button type="button" className={'imp-seta' + (aberta ? ' aberta' : '')} aria-expanded={aberta} disabled={!inss.pronto}
              title={aberta ? 'Recolher a conferência' : 'Abrir a conferência'} aria-label="A conferência do INSS" onClick={() => setAberta(a => !a)}>
              <Icone nome="caretDown" />
            </button>
            {/* o logo do INSS (Vitor, 07/10/2026): cinza até importar */}
            <span className="imp-ico imp-logo"><LogoInss cor={inss.temRazao || inss.temGuias} /></span>
            <div className="imp-txt imp-txt-larga">
              <span><b>INSS a recolher</b>{inss.arquivoRazao && <span className="imp-conta">{inss.arquivoRazao}</span>}</span>
              <div className="imp-resumo">{inss.resumo.length > 0 && <div>{inss.resumo.map(x => <span key={x}>{x}</span>)}</div>}</div>
            </div>
            <div className="imp-grupos">
              <div className="imp-grupo" aria-label="Razão do INSS a recolher">
                <span className="imp-rotulo">Razão</span>
                {inss.temRazao ? <Importado titulo="o razão do INSS" onExcluir={inss.removerRazao} />
                  : <><BotaoDeTeste itens={testeRazao} /><BotaoDiario onClick={inss.usarDiarioRazao} /><ImportarRazaoComRobo robo={inss.robo} titulo="o razão do INSS a recolher" importar={f => inss.importarRazao(f)}><Importar id={idRazao} titulo="o razão do INSS a recolher (XLS da conciliação do Alterdata)" aceitar=".xls,.xlsx,.ods" onArquivos={fs => { void inss.importarRazao(fs[0] || null); }} /></ImportarRazaoComRobo></>}
              </div>
              <div className="imp-grupo" aria-label="Guias do INSS">
                <span className="imp-rotulo">Guias</span>
                {inss.temGuias ? <Importado titulo="as guias do INSS" onExcluir={inss.removerGuias} />
                  : <><BotaoDeTeste itens={testeGuias} /><Importar id={idGuias} titulo="as guias do INSS (PDF dos comprovantes de arrecadação)" aceitar=".pdf" varios lendo={inss.lendo} onArquivos={fs => { void inss.importarGuias(fs); }} /></>}
              </div>
            </div>
          </div>
          {inss.pronto && aberta && (
            <>
              <div className="imp-periodo-linha">
                <table className="imp-meses" style={grade.tabela}>
                  <colgroup><col style={{ width: grade.largura }} /></colgroup>
                  <thead>
                    <tr>
                      <th scope="col"><span className="sr-only">Mês</span>{grade.alca}</th>
                      {inss.meses.map(m => (
                        <th key={m.mes} scope="col" className={m.mes === inss.mesAberto ? 'atual' : undefined}>
                          <button type="button" className="imp-meses-mes" aria-current={m.mes === inss.mesAberto ? 'true' : undefined} onClick={() => inss.abrirMes(m.mes)}
                            title={m.mes === inss.mesAberto ? 'Voltar para o período todo' : 'Ver só ' + m.rotulo}>{m.rotulo}</button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {/* o saldo do fim do mês, da coluna Saldo do razão (Vitor, 10/11/2026) */}
                    <tr><th scope="row">Saldo</th>{inss.meses.map(m => <td key={m.mes} className={'num' + (m.mes === inss.mesAberto ? ' atual' : '')} title={m.foraDoRazao ? 'O razão começa depois deste mês' : 'Saldo da conta no fim do mês, da coluna Saldo do razão'}>{m.foraDoRazao ? 'fora do razão' : <ValorNaGrade texto={m.saldo} />}</td>)}</tr>
                    <tr><th scope="row">Guia</th>{inss.meses.map(m => <td key={m.mes} className={'num' + (m.mes === inss.mesAberto ? ' atual' : '')}>{m.guia ? <ValorNaGrade texto={m.guia} /> : '—'}</td>)}</tr>
                    {/* o total do DARF (Vitor, 15/10/2026: "coloque o total da guia"): o INSS e o que vem junto; é o que sai do banco (Vitor,
                        26/10/2026: "ao invés de total da guia, coloca: No banco") */}
                    <tr><th scope="row">No banco</th>{inss.meses.map(m => <td key={m.mes} className={'num' + (m.mes === inss.mesAberto ? ' atual' : '')} title={m.totalDaGuia && m.totalDaGuia !== m.guia ? 'O que sai do banco: o DARF inteiro, com o INSS e o IRRF/retenções que vêm junto' : undefined}>{m.totalDaGuia ? <ValorNaGrade texto={m.totalDaGuia} /> : m.guia ? <span className="hint" title="Tire e importe de novo o PDF das guias para ler o total">reimportar</span> : '—'}</td>)}</tr>
                    <tr><th scope="row">Diferença</th>{inss.meses.map(m => <td key={m.mes} className={'num' + (m.mes === inss.mesAberto ? ' atual' : '') + (m.diferenca && !m.bate ? ' ext-neg' : '')}>{m.diferenca ? <ValorNaGrade texto={m.diferenca} /> : '—'}</td>)}</tr>
                    <tr><th scope="row">Baixa</th>{inss.meses.map(m => (
                      <td key={m.mes} className={m.mes === inss.mesAberto ? 'atual' : undefined}
                        title={m.baixa === 'em-aberto' ? 'Provisão de ' + m.provisao + ' no razão sem o comprovante: falta a guia paga de ' + m.rotulo : m.baixa === 'falta' ? 'Guia paga em ' + m.pagaEm + ' sem a baixa no razão' : m.baixa === 'nao-pago' ? 'Marcada como não paga: sem baixa, o valor continua a recolher' : m.baixa === 'depois' ? 'Paga em ' + (m.pagaEm || '?') + ', depois do período' : m.pagaEm ? 'Paga em ' + m.pagaEm + (m.baixaComOutroValor ? '; a baixa no razão é de ' + m.baixaComOutroValor + ' (o saldo da conta, com a diferença da guia no mesmo lançamento)' : '') : undefined}>
                        {/* no Falta, passar o mouse mostra o "Não pago"; marcado, o Desfazer */}
                        {m.baixa === 'falta' || m.baixa === 'nao-pago' ? (
                          <button type="button" className={'btn btn-outline inss-baixa' + (m.baixa === 'falta' ? ' inss-baixa-falta' : '')} onClick={() => inss.alternarNaoPago(m.mes)}>
                            <span className="inss-baixa-ver">{BAIXA[m.baixa]}</span>
                            <span className="inss-baixa-acao">{m.baixa === 'falta' ? 'Não pago' : 'Desfazer'}</span>
                          </button>
                        ) : m.baixa === 'em-aberto' ? <span className="ext-neg">{BAIXA[m.baixa]}</span> : BAIXA[m.baixa]}
                      </td>
                    ))}</tr>
                    {/* o banco em que a guia foi paga, pelo comprovante do PDF (Vitor, 15/10/2026) */}
                    {inss.meses.some(m => m.banco) && (
                      <tr><th scope="row">Banco</th>{inss.meses.map(m => (
                        <td key={m.mes} className={m.mes === inss.mesAberto ? 'atual' : undefined} title={m.banco?.nome}>
                          {/* só a logo (Vitor, 03/11/2026); o nome fica no título do passe do mouse. Sem logo cadastrada, mostra o nome curto */}
                          {m.banco ? (
                            m.banco.marca
                              ? <span className="drive-candidato-logo" style={{ display: 'inline-flex' }}><LogoBanco banco={m.banco.marca} cor /></span>
                              : m.banco.curto
                          ) : '—'}
                        </td>
                      ))}</tr>
                    )}
                  </tbody>
                </table>
              </div>
              {inss.avisos.map(a => <p key={a} className="ext-neg" style={{ margin: '8px 16px' }}>{a}</p>)}
              {inss.historicos.itens.length > 0 && <CompetenciaNoHistorico h={inss.historicos} />}
              <CorrigirPeloRobo c={inss.correcoes} contaInss={inss.contaInss.trim()} />
              <FaixaQueAbre titulo="Lançamentos sugeridos" qtd={inss.sugestoes.length} aviso={inss.sugestoes.length > 0}>
                <div className="imp-mov-caixa">
                  {/* numa linha só (Vitor, 08/10/2026): o período, a conta do INSS a recolher (o mesmo menu de conta da tabela;
                      travada quando vem do balancete) e o Importar no meu Sistema (o .xls do Alterdata, o padrão de 10 colunas do Alterdata) */}
                  <div className="tarefas-barra-topo">
                    <span className="seletor-travado" aria-disabled="true" title="O período da tarefa (escolhido na Importação)"><span className="imp-mov-periodo">{inss.mostrando}</span></span>
                    {inss.sugestoes.length > 0 && (
                      <>
                        <span className="hint">Crédito</span>
                        <MenuDeConta valor={inss.contaInss} contas={inss.contas} onEscolher={inss.setContaInss} travado={inss.contaTravada} />
                        {inss.nomeDaContaInss && <span className="hint" title={inss.contaTravada ? 'Do balancete da empresa' : undefined}>{inss.nomeDaContaInss}</span>}
                        <span className="tarefas-barra-espaco" />
                        {inss.faltaContrapartida > 0 && <span className="hint">Falta a contrapartida de {inss.faltaContrapartida} {inss.faltaContrapartida === 1 ? 'lançamento' : 'lançamentos'}</span>}
                        <BotaoImportarNoAlterdata {...inss.importacao} disabled={!inss.podeExportar} motivo="Informe a conta do INSS a recolher e a contrapartida de cada lançamento" />
                        <button type="button" className="btn btn-primary" disabled={!inss.podeExportar} onClick={inss.baixarXls}
                          title={inss.podeExportar ? 'Baixar o .xls de importação do Alterdata com todos os lançamentos do período' : 'Informe a conta do INSS a recolher e a contrapartida de cada lançamento'}>
                          <Icone nome="download" />Baixar o .xls
                        </button>
                      </>
                    )}
                  </div>
                  {!inss.sugestoes.length ? <p className="hint">{inss.avisos.length ? 'Nada sugerido: veja o aviso das guias acima.' : 'Nada a lançar: o razão bate com as guias.'}</p> : (
                    <div className="imp-mov">
                      <table className="table-compact">
                        <thead><tr><th>Mês</th><th>Débito</th><th className="num">Valor</th><th>Histórico</th><th><span className="sr-only">Lançar</span></th></tr></thead>
                        <tbody>
                          {inss.sugestoes.map(s => {
                            // o robô já lançou e o razão ainda não foi puxado de novo: avisa, sem travar
                            const jaLancado = inss.correcoes.itens.some(i => i.tipo === 'lancar' && i.situacao === 'feito' && i.resumo === resumoDoLancamento(s.paraLancar));
                            return (
                            <tr key={s.id}>
                              <td>{s.mes}</td>
                              {/* só o Débito (Vitor, 07/10/2026: sem Tipo e sem Crédito — o crédito é o INSS a recolher, a conta de cima):
                                  a contrapartida de cada lançamento; quando ela é o crédito (provisão a maior), o aviso embaixo */}
                              <td>
                                <MenuDeConta valor={s.contrapartida} contas={inss.contas} onEscolher={c => inss.escolherContrapartida(s.chave, c)} />
                                <span className="hint" style={{ display: 'block', marginTop: 2 }}>{s.nomeDaContrapartida}{s.lado === 'credito' ? ' · vai a crédito (o INSS a recolher a débito)' : ''}</span>
                              </td>
                              <td className="num">{s.valor}</td>
                              <td className="wrap">{s.historico}</td>
                              <td>
                                {inss.correcoes.disponivel && (
                                  <>
                                    {jaLancado && <span className="hint" title="O robô já lançou: puxe o razão de novo para a sugestão sair" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap', marginRight: 6 }}><Icone nome="check" width={14} height={14} />Lançado</span>}
                                    <button type="button" className="btn btn-outline btn-sm" disabled={inss.correcoes.ocupado || !!problemaDoLancamento(s.paraLancar)}
                                      title={inss.correcoes.ocupado ? 'Espere o pedido que está no robô' : problemaDoLancamento(s.paraLancar) ? 'Falta ' + problemaDoLancamento(s.paraLancar) : jaLancado ? 'O robô já lançou: puxe o razão de novo antes de lançar outra vez' : 'Mostra o lançamento e pede o ok'}
                                      onClick={() => { void inss.correcoes.lancar(s.paraLancar); }}>
                                      {jaLancado ? 'Lançar de novo' : 'Lançar'}
                                    </button>
                                  </>
                                )}
                              </td>
                            </tr>
                            );
                          })}
                          <tr className="imp-mov-anterior"><td colSpan={2}>Total</td><td className="num">{inss.totalSugerido}</td><td /><td /></tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                  {inss.pagamentosSemGuia.length > 0 && (
                    <p className="hint">Pagamentos no razão sem guia com o mesmo valor: {inss.pagamentosSemGuia.join(' · ')}</p>
                  )}
                </div>
              </FaixaQueAbre>
              {inss.fechamento && (
                <div className="imp-faixa">
                  <div className="imp-faixa-corpo imp-mov-caixa">
                    <p>
                      <b>Fechamento em {inss.fechamento.fim}:</b> o razão está em {inss.fechamento.razao}; com os lançamentos sugeridos, fica em {inss.fechamento.ajustado}.
                      O certo é {inss.fechamento.esperado} ({inss.temNaoPagas ? 'as guias não pagas e as pagas depois do período' : 'as guias pagas depois do período'}{inss.temEmAberto ? ' e os meses em aberto, sem o comprovante' : ''}).
                    </p>
                    {inss.fechamento.antes
                      ? <p className="hint">Sobram {inss.fechamento.antes} que vêm de antes de {inss.fechamento.inicio}: importe o razão desde o mês anterior para achar.</p>
                      : <p className="hint">Com os lançamentos sugeridos, o saldo fecha.</p>}
                  </div>
                </div>
              )}
            </>
          )}
          {/* sem o razão e as guias do INSS, o cartão não abre; o Corrigir pelo robô (o Ver o razão de qualquer conta e o Dar F7) fica
              aqui fora (09/12/2026: a 49, o F7 da 21601) */}
          {!inss.pronto && <CorrigirPeloRobo c={inss.correcoes} contaInss={inss.contaInss.trim()} />}
        </div>}
        {fgts && (!so || so === 'fgts') && <RazaoDaFolha vm={fgts} dev={dev} />}
        {conferenciaFgts && (!so || so === 'fgts') && <FgtsDaEtapa vm={conferenciaFgts} />}
      </div>
      {(so === 'inss' ? !inss.temRazao && !inss.temGuias : !so && !inss.pronto && !inss.temRazao && !inss.temGuias && !salarios?.temRazao && !fgts?.temRazao) && (
        <div className="gh-blank">
          <Icone nome="checklist" />
          <h4>O que conferir</h4>
          {conferir && <ul className="executor-conferir">{conferir.map(x => <li key={x}>{x}</li>)}</ul>}
          <p>Importe nos ícones acima o razão de Salários a pagar e do FGTS a recolher (fica credor ou zera) e, para conferir o INSS, o razão do INSS a recolher e o PDF das guias pagas. {folha ? 'Só o FGTS é opcional.' : 'Todos são opcionais.'}</p>
        </div>
      )}
    </div>
  );
}
