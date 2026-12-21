// Etapa Arquivos: "Tudo certo" (conciliadorZINHO.html #step-4 ~L660).
import { conciliadorzinho as cz } from '@nads/core';
import { baixarArquivo, baixarBytes, Icone, LogoExcel, LOGOS_BANDEIRAS, Segmentado, Stat } from '@nads/ui';
import { BotaoImportarNoAlterdata } from '../../../../../../comum/BotaoImportarNoAlterdata';
import { AcoesDoTopo } from '../../../../../../comum/topo';
import { useArquivos, type ArquivoPronto } from './useArquivos';

function baixar(a: ArquivoPronto) {
  if (a.bytes) baixarBytes(a.bytes, a.nome, a.tipo);
  else if (a.texto != null) baixarArquivo(a.texto, a.nome, a.tipo);
}

const valor = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function CartaoDownload({ titulo, resumo, rotuloXls, xls, csv, valores }: {
  titulo: string; resumo: string; rotuloXls: string; xls: () => ArquivoPronto; csv: () => ArquivoPronto;
  /** o bruto e as taxas da bandeira (as vendas sem cartão não têm) */
  valores?: { bruto: number; taxas: number };
}) {
  return (
    <div className="card">
      <div className="card-head"><h3>{titulo}</h3><span className="hint">{resumo}</span></div>
      {valores && <p className="hint" style={{ margin: '0 0 12px' }}>Bruto: <strong className="num">{cz.brl(valores.bruto)}</strong> · Taxas: <strong className="num">{cz.brl(valores.taxas)}</strong></p>}
      <div className="import-box-row">
        <button className="btn btn-primary" type="button" onClick={() => baixar(xls())}><Icone nome="download" />{rotuloXls}</button>
        <button className="btn btn-outline" type="button" onClick={() => baixar(csv())}><Icone nome="download" />Exportar como CSV</button>
      </div>
    </div>
  );
}

type VM = ReturnType<typeof useArquivos>;

/** A prévia do arquivo de uma bandeira (as duas linhas de cada venda: o bruto e a taxa). */
function Previa({ vm }: { vm: VM }) {
  if (!vm.previa) return null;
  return (
    <div className="card" style={{ marginTop: 24 }}>
      <div className="card-head"><h3>Prévia do arquivo</h3><span className="hint">{vm.previa.contagem}</span></div>
      {vm.abas.length > 1 && <Segmentado valor={vm.aba || ''} opcoes={vm.abas} onMudar={v => vm.setAba(v as cz.IdBandeira)} />}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Devedora</th><th>Credora</th><th>Data</th><th className="num">Valor</th><th>Histórico</th><th>Complemento</th><th>Nota</th></tr></thead>
          <tbody>
            {vm.previa.linhas.map((l, i) => (
              <tr key={i}>
                <td>{l.devedora}</td>
                <td>{l.credora}</td>
                <td>{l.data}</td>
                <td className="num" style={l.tipo === 'Taxa' ? { color: 'var(--danger)', fontWeight: 600 } : undefined}>{valor(l.valor)}</td>
                <td>{l.historico}</td>
                <td className="wrap">{l.complemento} {l.tipo === 'Bruto' && <span className={'badge ' + (l.casou ? 'badge-ok' : 'badge-neutral')}>{l.casou ? 'com nota' : 'sem nota'}</span>}</td>
                <td>{l.nota || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {vm.previa.corte && <p className="hint">{vm.previa.corte}</p>}
    </div>
  );
}

/**
 * Os Arquivos no padrão dos bancos (Vitor, 21/12/2026: "quero no pique do banco tb... faz isso pra ficar clean"; só no fluxo
 * novo, o das bandeiras no Cadastro): sem os quadros de números nem a caixa verde; cada bandeira numa linha como o banco no
 * Relatório Bancário (a logo, o nome, quantos lançamentos e, à direita, as taxas pequenas e o bruto grande), os arquivos
 * embaixo e, quando o robô importa, um mês por linha. As vendas sem cartão no mesmo jeito, com o cifrão. Sem a prévia do
 * arquivo ("tira isso") e os botões do robô só com as marcas ("deixa so os icones").
 */
function ArquivosNoPadraoDosBancos({ vm }: { vm: VM }) {
  const n = vm.numeros;
  return (
    <section>
      <AcoesDoTopo>
        <button className="btn btn-outline" type="button" onClick={vm.novoProcesso}><Icone nome="repeat" />Novo processo</button>
      </AcoesDoTopo>
      <p className="hint" style={{ margin: '0 0 12px' }}>
        {n.aprovadas.toLocaleString('pt-BR')} lançamentos · {n.casadas.toLocaleString('pt-BR')} com nota · {n.semNota.toLocaleString('pt-BR')} sem nota (p/ caixa) · paridade 1:1 confirmada por bandeira {vm.paridade}.
      </p>
      <div className="imp-lista">
        {vm.bandeiras.map(b => {
          const meses = vm.importacoes.filter(i => i.bandeira === b.id);
          return (
            <div key={b.id} className="imp-bloco">
              <div className="imp-linha">
                <span className="imp-ico imp-logo bandeira-logo-linha" aria-hidden="true" dangerouslySetInnerHTML={{ __html: LOGOS_BANDEIRAS[b.id as cz.IdBandeira] }} />
                <div className="imp-txt"><span><b>{b.rotulo}</b></span><span className="hint">{b.resumo}</span></div>
                <span className="imp-topo-meio" />
                <div style={{ textAlign: 'right' }}>
                  <p className="stat-label">Taxas {cz.brl(b.taxas)}</p>
                  <p className="stat-value" title="Vendas brutas do período">{cz.brl(b.bruto)}</p>
                </div>
              </div>
              <div className="btn-row" style={{ padding: '0 12px 12px', justifyContent: 'flex-start' }}>
                <button className="btn btn-outline" type="button" onClick={() => baixar(b.xls())}><LogoExcel />Arquivo conciliado (Excel)</button>
                <button className="btn btn-outline" type="button" onClick={() => baixar(b.csv())}><Icone nome="download" />CSV</button>
              </div>
              {meses.map(i => (
                <div key={i.chave} className="imp-linha" style={{ borderTop: '1px solid var(--border)' }}>
                  <div className="imp-txt"><span><b>{i.mes}</b></span><span className="hint">{i.vendas.toLocaleString('pt-BR')} vendas · Bruto {cz.brl(i.bruto)} · Taxas {cz.brl(i.taxas)}</span></div>
                  <span className="imp-topo-meio" />
                  <BotaoImportarNoAlterdata {...i.importar} marcas baixarExcel={() => baixar(i.excel())} />
                </div>
              ))}
            </div>
          );
        })}
        <div className="imp-bloco">
          <div className="imp-linha">
            <span className="imp-ico"><Icone nome="cifrao" /></span>
            <div className="imp-txt">
              <span><b>Vendas sem cartão</b></span>
              <span className="hint">{vm.saidas.length ? 'As notas que não bateram com o cartão, para o caixa' : 'Nenhuma: todas as notas bateram com o cartão'}</span>
            </div>
          </div>
          {vm.saidas.map(sd => (
            <div key={sd.chave} className="imp-linha" style={{ borderTop: '1px solid var(--border)' }}>
              <div className="imp-txt"><span><b>{sd.rotulo}</b></span><span className="hint">{sd.resumo}</span></div>
              <span className="imp-topo-meio" />
              <button className="btn btn-outline" type="button" onClick={() => baixar(sd.xls())}><LogoExcel />Excel</button>
              <button className="btn btn-outline" type="button" onClick={() => baixar(sd.csv())}><Icone nome="download" />CSV</button>
            </div>
          ))}
        </div>
      </div>
      {vm.nota && <p className="hint" style={{ marginTop: 16 }}>{vm.nota}</p>}
    </section>
  );
}

export function Arquivos() {
  const vm = useArquivos();
  if (vm.doCadastro) return <ArquivosNoPadraoDosBancos vm={vm} />;
  const n = vm.numeros;
  return (
    <section>
      <AcoesDoTopo>
        <button className="btn btn-outline" type="button" onClick={vm.novoProcesso}><Icone nome="repeat" />Novo processo</button>
      </AcoesDoTopo>

      <div className="stat-grid">
        <Stat rotulo="Lançamentos aprovados" valor={n.aprovadas} />
        <Stat rotulo="Com nota encontrada" valor={n.casadas} cor="saida" />
        <Stat rotulo="Sem nota (p/ caixa)" valor={n.semNota} cor="entrada" />
        <Stat rotulo="Bandeiras conciliadas" valor={n.bandeiras} />
      </div>
      <p className="parity">
        <Icone nome="checkCircle" />
        <span>Bruto: <strong className="num">{cz.brl(n.bruto)}</strong> · Taxas: <strong className="num">{cz.brl(n.taxas)}</strong> · paridade 1:1 confirmada por bandeira {vm.paridade}.</span>
      </p>

      <h3 className="painel-titulo" style={{ margin: '24px 0 12px' }}>Por bandeira</h3>
      {vm.bandeiras.map(b => <CartaoDownload key={b.id} titulo={b.rotulo} resumo={b.resumo} rotuloXls="Baixar arquivo conciliado (Excel 97-2003)" xls={b.xls} csv={b.csv} valores={{ bruto: b.bruto, taxas: b.taxas }} />)}

      {vm.importacoes.length > 0 && (
        <>
          <h3 className="painel-titulo" style={{ margin: '24px 0 4px' }}>Importar no Alterdata pelo robô</h3>
          <p className="hint" style={{ margin: '0 0 12px' }}>Para quando as vendas já estão no Alterdata, no caixa: o cartão sai do caixa para a bandeira, sem lançar a venda de novo.</p>
          {vm.importacoes.map(i => (
            <div className="card" key={i.chave}>
              <div className="card-head"><h3>{i.titulo}</h3><span className="hint">{i.vendas.toLocaleString('pt-BR')} vendas · Bruto {cz.brl(i.bruto)} · Taxas {cz.brl(i.taxas)}</span></div>
              <BotaoImportarNoAlterdata {...i.importar} />
            </div>
          ))}
        </>
      )}

      <h3 className="painel-titulo" style={{ margin: '24px 0 12px' }}>Vendas sem cartão</h3>
      {vm.saidas.length
        ? vm.saidas.map(sd => <CartaoDownload key={sd.chave} titulo={sd.rotulo} resumo={sd.resumo} rotuloXls="Baixar arquivo de saídas (Excel 97-2003)" xls={sd.xls} csv={sd.csv} />)
        : <p className="hint">Nenhuma venda ficou de fora — todas bateram com algum lançamento de cartão.</p>}

      <Previa vm={vm} />
      {vm.nota && <p className="hint" style={{ marginTop: 16 }}>{vm.nota}</p>}
    </section>
  );
}
