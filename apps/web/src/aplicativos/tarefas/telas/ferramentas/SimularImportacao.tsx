// O Simular importação (17/12/2026): a planilha do Alterdata ou do SCI passa pelo simulador e a tela mostra o que
// entraria, o que seria recusado e por quê. Nada vai ao sistema contábil. No desenho das outras Ferramentas: a planilha
// entra soltando, o resultado na área principal e as opções com o Simular no lado.
import { Alerta, BotaoAcao, CampoArquivo, Icone, IconeDeArquivo, Segmentado, SoltarArquivos, Vazio, formatoPeloNome } from '@nads/ui';
import { formatos } from '@nads/core';
import { SISTEMAS, useSimularImportacao, type ResultadoDaSimulacao, type SistemaContabil } from './useSimularImportacao';

type Vm = ReturnType<typeof useSimularImportacao>;

const ACEITAR = '.xls,.xlsx';
const dataBr = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.slice(8) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : iso);
const plural = (n: number, um: string, varios: string) => n + ' ' + (n === 1 ? um : varios);

export function SimularImportacao() {
  const vm = useSimularImportacao();
  const escolher = (fs: File[]) => { if (fs[0]) vm.setPlanilha(fs[0]); };
  if (!vm.planilha) {
    return (
      <SoltarArquivos aceitar={ACEITAR} titulo="Arraste a planilha de importação para cá" icone="fileSearch" onArquivos={escolher}
        dica="A de 10 colunas que o nads baixa para o Alterdata, ou a do gerador nads do SCI. Ela é lida aqui no navegador: nada sai do seu computador." />
    );
  }
  return (
    <SoltarArquivos aceitar={ACEITAR} onArquivos={escolher}>
      <div className="ferramentas-corpo">
        <section className="card ferramentas-principal">
          <div className="card-head">
            <div className="ferramentas-arquivo">
              <IconeDeArquivo formato={formatoPeloNome(vm.planilha.name)} tamanho={28} />
              <div><b title={vm.planilha.name}>{vm.planilha.name}</b><span className="hint">a planilha de importação</span></div>
            </div>
            <label className="btn btn-outline" htmlFor="simular-planilha"><Icone nome="upload" />Trocar arquivo</label>
            <CampoArquivo id="simular-planilha" aceitar={ACEITAR} semCaixa onEscolher={f => f && vm.setPlanilha(f)} />
          </div>
          {vm.resultado
            ? <Resultado r={vm.resultado} vm={vm} />
            : <Vazio icone="fileSearch" titulo="O resultado aparece aqui" texto="Escolha o sistema ao lado e clique em Simular." />}
        </section>
        <aside className="card ferramentas-lado"><Lado vm={vm} /></aside>
      </div>
    </SoltarArquivos>
  );
}

function Lado({ vm }: { vm: Vm }) {
  return (
    <>
      <h3>O sistema contábil</h3>
      <div className="field"><Segmentado<SistemaContabil> valor={vm.sistema} onMudar={vm.setSistema} opcoes={SISTEMAS} /></div>
      <div className="field">
        <span className="field-rotulo">Plano de contas da empresa (opcional)</span>
        <CampoArquivo id="simular-plano" arquivo={vm.planoArquivo} aceitar=".xls,.xlsx,.csv,.txt" onEscolher={vm.escolherPlano} />
        <p className="hint">{vm.plano ? plural(vm.plano.length, 'conta lida', 'contas lidas') + ' do plano.' : 'Sem o plano, as contas não são conferidas.'}</p>
      </div>
      {vm.sistema === 'alterdata' ? (
        <div className="field">
          <label htmlFor="simular-trava">Data da trava contábil (opcional)</label>
          <input id="simular-trava" type="date" className="select-compact" value={vm.trava} onChange={e => vm.setTrava(e.target.value)} />
        </div>
      ) : (
        <>
          <div className="field">
            <label htmlFor="simular-cnpj">CNPJ da empresa</label>
            <input id="simular-cnpj" type="text" value={vm.cnpj} placeholder="00.000.000/0000-00" onChange={e => vm.setCnpj(e.target.value)} />
            <p className="hint">Em branco, vale o da primeira linha da planilha.</p>
          </div>
          <div className="field">
            <label htmlFor="simular-de">Período informado na importação (opcional)</label>
            <input id="simular-de" type="date" className="select-compact" aria-label="Data inicial" value={vm.dataInicial} onChange={e => vm.setDataInicial(e.target.value)} />
            {' a '}
            <input type="date" className="select-compact" aria-label="Data final" value={vm.dataFinal} onChange={e => vm.setDataFinal(e.target.value)} />
          </div>
        </>
      )}
      <BotaoAcao className="btn btn-primary" carregando={vm.ocupado} onClick={vm.simular}>Simular</BotaoAcao>
    </>
  );
}

function Resultado({ r, vm }: { r: ResultadoDaSimulacao; vm: Vm }) {
  const nome = r.sistema === 'alterdata' ? 'Alterdata' : 'SCI';
  const total = r.importados.reduce((s, l) => s + l.valor, 0);
  return (
    <>
      {r.ok ? (
        <Alerta naLinha tom={r.recusados.length ? undefined : 'ok'}
          titulo={plural(r.importados.length, 'lançamento entraria', 'lançamentos entrariam') + ' no ' + nome}
          texto={formatos.reais(total / 100) + (r.recusados.length ? ' · ' + plural(r.recusados.length, 'linha ficaria', 'linhas ficariam') + ' de fora' : '')} />
      ) : (
        <Alerta naLinha titulo={'Nada entraria no ' + nome} texto={r.mensagens.join(' ')} />
      )}
      {r.cnpjDaPlanilha && <p className="hint">Usei o CNPJ da primeira linha ({r.cnpjDaPlanilha}) como o da empresa.</p>}
      {r.perguntaAoLiberar && (
        <p className="hint">Ao liberar o lote, o Alterdata perguntaria: “{r.perguntaAoLiberar}” (débito {formatos.reais(r.debito / 100)}, crédito {formatos.reais(r.credito / 100)}).</p>
      )}
      {r.descartadas.map(d => (
        <p className="hint" key={d.linha}>O gerador do SCI descarta a linha {d.linha} ({d.texto || 'vazia'}){/^total/i.test(d.texto) ? '' : ': falta a linha Total no fim, e esse lançamento não entraria'}.</p>
      ))}
      {r.recusados.length > 0 && (
        <>
          <h3>O que ficaria de fora</h3>
          <div className="table-wrap"><table className="table-compact">
            <thead><tr><th className="num">Linha</th><th>Motivo</th></tr></thead>
            <tbody>
              {r.recusados.map(x => (
                <tr key={x.linha}><td className="num">{x.linha}</td><td className="wrap">{x.motivos.map(m => m.replace(/^\(simulado\) /, '')).join('; ')}</td></tr>
              ))}
            </tbody>
          </table></div>
          <p className="hint">Os motivos são do simulador: o {nome} também recusa essas linhas, mas com outras palavras.</p>
          {r.naoImportados && <div className="btn-row"><button type="button" className="btn btn-outline" onClick={vm.baixarNaoImportados}>Baixar as linhas que não entrariam</button></div>}
        </>
      )}
      {r.importados.length > 0 && (
        <>
          <h3>O que entraria</h3>
          <div className="table-wrap"><table className="table-compact">
            <thead><tr><th className="num">Linha</th><th>Data</th><th>Débito</th><th>Crédito</th><th className="num">Valor</th><th>Complemento</th></tr></thead>
            <tbody>
              {r.importados.map(l => (
                <tr key={l.linha}>
                  <td className="num">{l.linha}</td><td>{dataBr(l.data)}</td><td>{l.debito}</td><td>{l.credito}</td>
                  <td className="num">{formatos.brl(l.valor / 100)}</td><td className="wrap">{l.complemento}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </>
      )}
    </>
  );
}
