// Fiscal › SIEG (31/10/2026: "coloca uma função de baixar do sieg q tinha na rotina"; "faz uma visualização mais completa, e
// também puxe entrada saída etc, tudo que de para puxar do sieg"): a empresa e o mês na barra; embaixo, o painel do SIEG da
// rotina (as notas do mês com Contar agora e Baixar XMLs), os números do mês (saídas, entradas, serviços, CT-e e os
// impostos) e as abas Saídas | Entradas | Serviços prestados | Serviços tomados | CT-e | Sequência | IBS/CBS, cada uma com o resumo
// por CFOP/CST/NBS e a tabela das notas com busca (clicar abre o espelho). Só as peças do catálogo (busca curta, Botão com
// borda, SeletorMes, Segmentado, Stat, Cartão, Tabela padrão, Vazio, Esqueleto).
import { tarefas as t } from '@nads/core';
import { BotaoAcao, BotaoIcone, CampoDataComCalendario, Esqueleto, Icone, Segmentado, SeletorMes, Stat, useCarregando, Vazio } from '@nads/ui';
import type { KeyboardEvent } from 'react';
import { documentoFormatado } from '../../financeiro/formatosDaNota';
import { SiegDaEtapa } from '../../executor/partes/SiegDaEtapa';
import { AbaIbsCbs, divergentesIbsCbs } from '../partes/ConferenciaIbsCbs';
import { EmpresaDaBarra } from '../partes/EmpresaDaBarra';
import { ListaDasEmpresas } from '../partes/ListaDasEmpresas';
import { VerANota } from '../partes/VerANota';
import { useBaixarPeriodo } from './useBaixarPeriodo';
import { useBaixarDoSieg, type AbaDaTela, type VmBaixarDoSieg } from './useBaixarDoSieg';

const brl = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const reais = (n: number) => 'R$ ' + brl(n);
const quantas = (n: number, um: string, varios: string) => n + ' ' + (n === 1 ? um : varios);
/** as canceladas sempre à vista (11/11/2026: "Sim, sempre"), com o valor delas, que fica fora do total */
const textoDasCanceladas = (n: number, valor: number) => (n ? quantas(n, 'cancelada', 'canceladas') + ' (' + reais(valor) + ')' : 'nenhuma cancelada');
/** o número ou o traço (zero não diz nada na coluna dos impostos) */
const ouTraco = (n: number) => (n ? brl(n) : <span className="fraco">—</span>);
const peloTeclado = (fazer: () => void) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fazer(); } };

const ROTULO_DA_ABA = { saidas: 'Saídas', entradas: 'Entradas', prestados: 'Serviços prestados', tomados: 'Serviços tomados', ctes: 'CT-e', multaJuros: 'Multa e juros' } as const;
const ABAS_DE_NOTAS = ['saidas', 'entradas', 'prestados', 'tomados', 'ctes', 'multaJuros'] as const;

export function BaixarDoSieg() {
  const vm = useBaixarDoSieg();
  useCarregando(vm.carregando);
  const codigo = vm.empresa ? String(vm.empresa.codigo) : '';
  const opcoes: { valor: AbaDaTela; rotulo: string }[] = [
    ...ABAS_DE_NOTAS.filter(a => a !== 'multaJuros' || vm.comMulta).map(a => ({ valor: a, rotulo: ROTULO_DA_ABA[a] + (vm.painel ? ' (' + vm.painel.abas[a].quantidade + ')' : '') })),
    // a sequência e o IBS/CBS são do mês: por período, ficam de fora
    ...(vm.modo === 'periodo' ? [] : [
      { valor: 'sequencia' as const, rotulo: 'Sequência das saídas' },
      // a conferência do IBS/CBS pela calculadora da Receita (21/11/2026): o número é o das notas divergentes
      { valor: 'ibscbs' as const, rotulo: 'IBS/CBS' + (divergentesIbsCbs(vm.ibsCbs) ? ' (' + divergentesIbsCbs(vm.ibsCbs) + ')' : '') },
    ]),
  ];
  const aba = vm.modo === 'periodo' && (vm.aba === 'sequencia' || vm.aba === 'ibscbs') ? 'saidas' : vm.aba;
  return (
    <section className="fc">
      {vm.vendo && <VerANota nota={vm.vendo} codigo={vm.empresa?.codigo} competencia={vm.modo === 'periodo' ? mesDaNota(vm.vendo.data) || vm.competencia : vm.competencia} fechar={vm.fecharNota} />}
      <div className="tarefas-barra-topo fc-topo">
        <EmpresaDaBarra vm={vm} id="sieg-empresas" comLista />
        {/* por período (10/12/2026: "no SIEG, em vez de puxar por competência, coloca a opção de puxar por período") */}
        {vm.porPeriodo && <Segmentado valor={vm.modo} onMudar={vm.setModo} opcoes={[{ valor: 'competencia', rotulo: 'Competência' }, { valor: 'periodo', rotulo: 'Período' }]} />}
        {vm.modo === 'periodo' ? (
          <span className="sieg-periodo">
            <CampoDataComCalendario valor={vm.inicio} onMudar={vm.setInicio} rotulo="Data inicial" />
            <span className="fraco">até</span>
            <CampoDataComCalendario valor={vm.fim} onMudar={vm.setFim} rotulo="Data final" />
          </span>
        ) : <SeletorMes valor={vm.competencia} onMudar={vm.setCompetencia} rotulo="Competência" />}
      </div>
      {!vm.empresa
        ? <ListaDasEmpresas empresas={vm.paraEscolher} busca={vm.busca} escolher={vm.escolher} dica="clique para ver as notas do SIEG" />
        : (
          <>
            {vm.modo === 'periodo'
              ? <MesesDoPeriodo key={codigo} vm={vm} />
              : <SiegDaEtapa key={'c' + codigo + vm.competencia} tipo="contagem" codigo={codigo} competencia={vm.competencia} documento={vm.empresa.documento} />}
            {vm.modo === 'periodo' && vm.problema ? null : vm.carregando ? <Esqueleto linhas={6} numeros={4} /> : (
              <>
                {vm.painel && <Numeros vm={vm} />}
                {/* o Integra NET da SCI (24/11/2026): só aparece com a integração ligada para a empresa */}
                {vm.fraseDoSci && <p className="hint fc-sci" title={vm.erroDoSci || undefined}>{vm.fraseDoSci}{vm.erroDoSci ? ' · ' + vm.erroDoSci : ''}</p>}
                <Segmentado valor={aba} onMudar={vm.mudarAba} opcoes={opcoes} />
                {aba === 'ibscbs'
                  ? <AbaIbsCbs c={vm.ibsCbs} rotuloCompetencia={vm.rotuloCompetencia} />
                  : aba === 'sequencia'
                  ? <SiegDaEtapa key={'s' + codigo + vm.competencia} tipo="saidas" codigo={codigo} competencia={vm.competencia} />
                  : !vm.painel
                    ? <div className="card fc-cartao"><Vazio icone="download" titulo={vm.modo === 'periodo' ? 'Nenhum mês do período tem os XMLs baixados' : 'Os XMLs de ' + vm.rotuloCompetencia + ' ainda não foram baixados'} texto={vm.modo === 'periodo' ? 'Clique em Baixar, no alto: o robô baixa mês a mês e entrega um .zip só.' : 'Clique em Baixar do SIEG, no alto (XML, PDF ou os dois).'} /></div>
                    : vm.resumo && <DaAba vm={vm} />}
              </>
            )}
          </>
        )}
    </section>
  );
}

/** 'dd/mm/aaaa' → 'aaaa-mm' (o mês da nota, para o espelho achar o XML) */
const mesDaNota = (d: string) => (t.sieg.dataIsoDoSieg(d) || '').slice(0, 7);

/**
 * Por período: os meses que ele toca e o Baixar do SIEG (o robô baixa mês a mês), que termina num .zip só com as notas das
 * datas escolhidas; enquanto isso, o andamento de cada mês.
 */
function MesesDoPeriodo({ vm }: { vm: VmBaixarDoSieg }) {
  const b = useBaixarPeriodo(String(vm.empresa!.codigo), vm.mesesDoPeriodo.map(m => m.mes), vm.inicio, vm.fim, vm.empresa!.documento);
  return (
    <section className="sieg-painel">
      <header className="sieg-topo">
        <b>SIEG</b>
        <span className="fraco">{vm.problema || vm.inicio + ' a ' + vm.fim + ' · ' + quantas(vm.mesesDoPeriodo.length, 'mês', 'meses')}</span>
      </header>
      <div className="sieg-periodo-meses">
        {vm.mesesDoPeriodo.map(m => (
          <span key={m.mes} className={'badge ' + (!m.carregado ? '' : m.baixado ? 'badge-ok' : 'badge-warn')} title={m.baixado ? 'XMLs baixados' : m.carregado ? 'XMLs ainda não baixados' : 'Carregando…'}>
            {m.rotulo}{m.carregado && !m.baixado ? ' · sem XML' : ''}
          </span>
        ))}
      </div>
      <div className="sieg-acoes">
        {b.doZip.podeEscolher && <Segmentado valor={b.doZip.notas} onMudar={b.doZip.escolher} opcoes={b.doZip.opcoes} />}
        <Segmentado valor={b.formato} onMudar={b.escolherFormato} opcoes={b.formatos} />
        <BotaoAcao className="btn btn-primary" carregando={b.trabalhando} textoCarregando="Baixando…" disabled={!!vm.problema || (!vm.roboLigado && b.jaBaixados.length < vm.mesesDoPeriodo.length)}
          title={vm.roboLigado ? undefined : 'O robô do SIEG está desligado'} onClick={() => { void b.pedir(); }}>
          <Icone nome="download" />{b.rotuloDoBotao}
        </BotaoAcao>
        {b.jaBaixados.length > 0 && !b.trabalhando && !vm.problema && (
          <>
            <BotaoAcao className="btn btn-outline" disabled={!vm.roboLigado} title="Traz as notas novas e as canceladas desde então" onClick={() => { void b.pedir(true); }}><Icone nome="girar" />Buscar de novo no SIEG</BotaoAcao>
            <span className="hint">{b.jaBaixados.length === vm.mesesDoPeriodo.length ? 'Já baixado nas últimas 24 horas' : 'Já baixado nas últimas 24 horas: ' + b.jaBaixados.join(', ')}</span>
          </>
        )}
      </div>
      {b.linhas.length > 0 && (
        <div className="sieg-periodo-andamento" role="status" aria-live="polite">
          <div className="sieg-topo">
            <b>{!b.terminou ? 'Baixando ' + b.datas : b.comErro ? 'Algum mês não veio' : 'Pronto: ' + b.datas}</b>
            {!b.terminou && <span className="fraco num">{b.pct}%</span>}
            {b.podeBaixarZip && <button type="button" className="btn btn-outline btn-sm" onClick={() => { void b.baixarZip(); }}><Icone nome="download" width={14} height={14} />{b.comErro ? 'Baixar o que veio' : 'Baixar o .zip'}</button>}
          </div>
          {!b.terminou && <span className="tarefas-barra fgts-barra andando"><span style={{ width: Math.max(3, b.pct) + '%' }} /></span>}
          {b.linhas.map(l => <span key={l.mes} className={l.estado === 'erro' ? 'sieg-aviso' : 'fraco'}>{l.estado === 'erro' && <Icone nome="alert" />}{l.rotulo}: {l.texto}</span>)}
        </div>
      )}
    </section>
  );
}

/** os números do mês: as notas de cada lado e os impostos que elas trazem */
function Numeros({ vm }: { vm: VmBaixarDoSieg }) {
  const a = vm.painel!.abas;
  // as canceladas com o valor delas (11/11/2026), que fica fora do total
  const canceladas = (n: number, valor: number) => ' · ' + textoDasCanceladas(n, valor);
  return (
    <>
      <div className="stat-grid fin-numeros sieg-numeros">
        <Stat grande={false} rotulo="Saídas" valor={reais(a.saidas.valor)} sub={quantas(a.saidas.quantidade, 'nota', 'notas') + canceladas(a.saidas.canceladas, a.saidas.valorCanceladas)} />
        <Stat grande={false} rotulo="Entradas" valor={reais(a.entradas.valor)} sub={quantas(a.entradas.quantidade, 'nota', 'notas') + canceladas(a.entradas.canceladas, a.entradas.valorCanceladas)} />
        <Stat grande={false} rotulo="Serviços prestados" valor={reais(a.prestados.valor)} sub={quantas(a.prestados.quantidade, 'nota', 'notas') + canceladas(a.prestados.canceladas, a.prestados.valorCanceladas)} />
        <Stat grande={false} rotulo="Serviços tomados" valor={reais(a.tomados.valor)} sub={quantas(a.tomados.quantidade, 'nota', 'notas') + canceladas(a.tomados.canceladas, a.tomados.valorCanceladas)} />
        <Stat grande={false} rotulo="CT-e" valor={reais(a.ctes.valor)} sub={quantas(a.ctes.quantidade, 'conhecimento', 'conhecimentos') + canceladas(a.ctes.canceladas, a.ctes.valorCanceladas)} />
      </div>
      <div className="stat-grid fin-numeros sieg-numeros">
        <Stat grande={false} rotulo="ICMS das saídas" valor={reais(a.saidas.icms)} sub={'Nas entradas ' + reais(a.entradas.icms)} />
        <Stat grande={false} rotulo="ICMS-ST das entradas" valor={reais(a.entradas.st)} sub={'Nas saídas ' + reais(a.saidas.st)} />
        <Stat grande={false} rotulo="IPI das entradas" valor={reais(a.entradas.ipi)} sub={'Nas saídas ' + reais(a.saidas.ipi)} />
        <Stat grande={false} rotulo="ICMS dos CT-e" valor={reais(a.ctes.icms)} />
        <Stat grande={false} rotulo="Retenções nos serviços" valor={reais(a.prestados.retido + a.tomados.retido)} sub={'Prestados ' + reais(a.prestados.retido) + ' · tomados ' + reais(a.tomados.retido)} />
      </div>
    </>
  );
}

/** uma aba: o resumo por CFOP/CST/NBS (e as retenções dos serviços) e a tabela das notas */
function DaAba({ vm }: { vm: VmBaixarDoSieg }) {
  const r = vm.resumo!;
  const mercadoria = !vm.servico && vm.aba !== 'ctes';
  const rotuloDoCodigo = vm.resumoPor === 'nbs' ? 'NBS' : vm.resumoPor === 'cst' ? 'CST' : 'CFOP';
  if (!r.linhas.length) {
    return <div className="card fc-cartao"><Vazio icone="recibo" titulo={'Nenhuma nota em ' + vm.rotuloCompetencia} texto={vm.aba === 'multaJuros' ? 'Nenhuma nota de débito ou de crédito de multa e juros nos XMLs baixados.' : 'Nesta aba o SIEG não trouxe nada no mês.'} /></div>;
  }
  if (vm.aba === 'multaJuros') return <NotasDeMulta vm={vm} />;
  return (
    <>
      <section className="card fc-cartao">
        <header className="fc-cartao-topo">
          <h3 className="fc-cartao-titulo">Resumo por {rotuloDoCodigo}</h3>
          <span className="fc-contagem">{quantas(vm.grupos.length, 'linha', 'linhas')}</span>
          {mercadoria && (
            <span className="fc-acoes">
              <Segmentado valor={vm.resumoPor === 'cst' ? 'cst' : 'cfop'} onMudar={vm.setResumoPor} opcoes={[{ valor: 'cfop', rotulo: 'Por CFOP' }, { valor: 'cst', rotulo: 'Por CST' }]} />
            </span>
          )}
        </header>
        <div className="table-wrap fc-tabela">
          <table className="table-compact">
            <thead>
              <tr>
                <th>{rotuloDoCodigo}</th><th className="num">Notas</th><th className="num">Valor</th>
                {!vm.servico && <th className="num">ICMS</th>}{mercadoria && <th className="num">ICMS-ST</th>}{mercadoria && <th className="num">IPI</th>}
              </tr>
            </thead>
            <tbody>
              {vm.grupos.map(g => (
                <tr key={g.codigo}>
                  <td><b className="num">{g.codigo}</b></td><td className="num">{g.notas}</td><td className="num"><b>{brl(g.valor)}</b></td>
                  {!vm.servico && <td className="num">{ouTraco(g.icms)}</td>}{mercadoria && <td className="num">{ouTraco(g.st)}</td>}{mercadoria && <td className="num">{ouTraco(g.ipi)}</td>}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td><td className="num">{r.quantidade}</td><td className="num">{brl(r.valor)}</td>
                {!vm.servico && <td className="num">{brl(r.icms)}</td>}{mercadoria && <td className="num">{brl(r.st)}</td>}{mercadoria && <td className="num">{brl(r.ipi)}</td>}
              </tr>
            </tfoot>
          </table>
        </div>
        {mercadoria && r.semItens > 0 && <p className="fc-pe">{quantas(r.semItens, 'nota veio', 'notas vieram')} sem os itens no resumo do SIEG: fora do CFOP e do CST.</p>}
      </section>
      {vm.servico && r.retencoes.length > 0 && (
        <div className="stat-grid fin-numeros sieg-numeros">
          {r.retencoes.map(x => <Stat key={x.imposto} grande={false} rotulo={'Retido · ' + x.imposto} valor={reais(x.valor)} />)}
        </div>
      )}
      <Notas vm={vm} />
    </>
  );
}

/** as notas de multa e juros, das duas pontas: quem emitiu, a nota de origem e o valor; clicar abre o espelho (22/12/2026) */
function NotasDeMulta({ vm }: { vm: VmBaixarDoSieg }) {
  const r = vm.resumo!;
  const total = (emitida: boolean) => r.linhas.filter(l => !l.cancelada && l.emitida === emitida).reduce((s, l) => s + l.valor, 0);
  return (
    <section className="card fc-cartao">
      <header className="fc-cartao-topo">
        <h3 className="fc-cartao-titulo">Notas de multa e juros</h3>
        <span className="fc-contagem">Emitidas {reais(total(true))} · recebidas {reais(total(false))} · {textoDasCanceladas(r.canceladas, r.valorCanceladas)}</span>
        <span className="fc-acoes">
          <label className="busca-curta fc-busca">
            <Icone nome="search" width={16} height={16} />
            <input type="text" placeholder="Número, nome ou valor" aria-label="Buscar a nota" value={vm.buscaDaNota} onChange={e => vm.setBuscaDaNota(e.target.value)} />
          </label>
        </span>
      </header>
      <div className="table-wrap fc-tabela">
        <table className="table-compact fc-clicavel">
          <thead>
            <tr><th>Número</th><th>Data</th><th>Lado</th><th>Cliente ou fornecedor</th><th>Tipo</th><th>Nota de origem</th><th className="num">Multa e juros</th><th aria-label="Ver a nota" /></tr>
          </thead>
          <tbody>
            {vm.notas.map(n => {
              const abrir = () => vm.verNota(n.id);
              return (
                <tr key={n.id} className={n.cancelada ? 'fraco' : undefined} tabIndex={0} onClick={abrir} onKeyDown={peloTeclado(abrir)} title="Ver a nota">
                  <td><b>{n.numero}{n.serie ? '/' + n.serie : ''}</b>{n.cancelada && <> <span className="badge badge-bad">Cancelada</span></>}</td>
                  <td>{n.data}</td>
                  <td>{n.emitida ? 'Emitida' : 'Recebida'}</td>
                  <td className="wrap">{n.nome || '—'}{n.doc && <span className="fraco num"> · {documentoFormatado(n.doc)}</span>}</td>
                  <td>{n.multaJuros === 'credito' ? 'Nota de crédito' : 'Nota de débito'}</td>
                  <td title={n.origem.join('\n')}>{n.origem.map(t.sieg.origemPelaChave).join(', ') || <span className="fraco">não informada</span>}</td>
                  <td className="num"><b>{brl(n.valor)}</b></td>
                  <td className="fc-acao"><BotaoIcone icone="olho" pequeno titulo="Ver a nota" onClick={ev => { ev.stopPropagation(); vm.verNota(n.id); }} onKeyDown={ev => ev.stopPropagation()} /></td>
                </tr>
              );
            })}
            {!vm.notas.length && <tr><td colSpan={8} className="hint">Nenhuma nota com essa busca.</td></tr>}
          </tbody>
        </table>
      </div>
      {vm.notasFora > 0 && <p className="fc-pe">Mais {vm.notasFora} {vm.notasFora === 1 ? 'nota' : 'notas'}: use a busca.</p>}
    </section>
  );
}

/** a tabela das notas da aba, com a busca; clicar abre o espelho (a NFS-e, o espelho do serviço; 11/11/2026) */
function Notas({ vm }: { vm: VmBaixarDoSieg }) {
  const r = vm.resumo!;
  const mercadoria = !vm.servico && vm.aba !== 'ctes';
  const parte = vm.aba === 'saidas' || vm.aba === 'prestados' ? 'Cliente' : vm.aba === 'ctes' ? 'Transportadora' : 'Fornecedor';
  // a multa e os juros que cada nota teve, pela nota de débito ou de crédito que aponta para ela (22/12/2026)
  const comMulta = mercadoria && vm.comMulta;
  const colunas = 6 + (mercadoria ? 3 : 0) + (comMulta ? 1 : 0);
  return (
    <section className="card fc-cartao">
      <header className="fc-cartao-topo">
        <h3 className="fc-cartao-titulo">Notas</h3>
        <span className="fc-contagem">{quantas(r.quantidade, 'nota', 'notas')}{' · ' + textoDasCanceladas(r.canceladas, r.valorCanceladas)}</span>
        <span className="fc-acoes">
          {/* qual nota foi cancelada (11/11/2026): o filtro só com as canceladas, quando a aba tem alguma */}
          {r.canceladas > 0 && (
            <Segmentado valor={vm.soCanceladas ? 'canceladas' : 'todas'} onMudar={v => vm.setSoCanceladas(v === 'canceladas')}
              opcoes={[{ valor: 'todas', rotulo: 'Todas' }, { valor: 'canceladas', rotulo: 'Canceladas (' + r.canceladas + ')' }]} />
          )}
          <label className="busca-curta fc-busca">
            <Icone nome="search" width={16} height={16} />
            <input type="text" placeholder="Número, nome ou valor" aria-label="Buscar a nota" value={vm.buscaDaNota} onChange={e => vm.setBuscaDaNota(e.target.value)} />
          </label>
        </span>
      </header>
      <div className="table-wrap fc-tabela">
        <table className="table-compact fc-clicavel">
          <thead>
            <tr>
              <th>Número</th><th>Data</th><th>{parte}</th>
              {mercadoria && <th>CFOP</th>}
              <th className="num">Valor</th>
              {vm.servico ? <th className="num">Retenções</th> : <th className="num">ICMS</th>}
              {mercadoria && <th className="num">ICMS-ST</th>}{mercadoria && <th className="num">IPI</th>}
              {comMulta && <th className="num">Multa e juros</th>}
              <th aria-label="Ver a nota" />
            </tr>
          </thead>
          <tbody>
            {vm.notas.map(n => {
              const abrir = () => vm.verNota(n.id);
              const retido = n.retencoes.reduce((s, x) => s + x.valor, 0);
              return (
                <tr key={n.id} className={n.cancelada ? 'fraco' : undefined} tabIndex={0} onClick={abrir} onKeyDown={peloTeclado(abrir)} title="Ver a nota">
                  <td><b>{n.numero}{n.serie ? '/' + n.serie : ''}</b>{n.tipo === 'NFC-e' && <span className="fraco"> · NFC-e</span>}{n.cancelada && <> <span className="badge badge-bad">Cancelada</span></>}</td>
                  <td>{n.data}</td>
                  <td className="wrap">{n.nome || '—'}{n.doc && <span className="fraco num"> · {documentoFormatado(n.doc)}</span>}{vm.servico && n.descricao && <span className="fraco"> · {n.descricao}</span>}</td>
                  {mercadoria && <td className="num">{n.cfops.join(', ') || <span className="fraco">—</span>}</td>}
                  <td className="num"><b>{brl(n.valor)}</b></td>
                  {vm.servico
                    ? <td className="num" title={n.retencoes.map(x => x.imposto + ' ' + brl(x.valor)).join(' · ')}>{retido ? brl(retido) : <span className="fraco">—</span>}{n.retencoes.length > 0 && <span className="fraco"> · {n.retencoes.map(x => x.imposto).join(', ')}</span>}</td>
                    : <td className="num">{ouTraco(n.icms)}</td>}
                  {mercadoria && <td className="num">{ouTraco(n.st)}</td>}{mercadoria && <td className="num">{ouTraco(n.ipi)}</td>}
                  {comMulta && <td className="num">{ouTraco(n.multa)}</td>}
                  <td className="fc-acao"><BotaoIcone icone="olho" pequeno titulo="Ver a nota" onClick={ev => { ev.stopPropagation(); vm.verNota(n.id); }} onKeyDown={ev => ev.stopPropagation()} /></td>
                </tr>
              );
            })}
            {!vm.notas.length && <tr><td colSpan={colunas} className="hint">{vm.soCanceladas ? 'Nenhuma cancelada com essa busca.' : 'Nenhuma nota com essa busca.'}</td></tr>}
          </tbody>
        </table>
      </div>
      {vm.notasFora > 0 && <p className="fc-pe">Mais {vm.notasFora} {vm.notasFora === 1 ? 'nota' : 'notas'}: use a busca.</p>}
    </section>
  );
}
