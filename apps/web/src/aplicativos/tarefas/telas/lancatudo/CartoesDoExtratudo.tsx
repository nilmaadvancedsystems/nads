// Os Cartões do Extratudo (16/12/2026: "mistura a aplicação de cartão que a gente tem… opção de upar os extratos de cartão aqui
// dentro… joga para o Claude Secretário arquivar, com o mesmo feedback visual da Tarefa do Contábil"; "interface totalmente
// nova… só no Extratudo… tudo alinhado"). Uma tela nova, só daqui; a lógica é a mesma da etapa Cartões da Tarefa (useCompras: a
// fatura em PDF quebrada em lançamentos no dia em que o banco pagou) e o arquivo vai para a fila do Claudio Secretário
// (enviosSecretario, a mesma do Drive), com a janela de andamento da Importação do Contábil (AndamentoDosExtratos).
// Duas abas: as faturas do cartão empresarial (de verdade) e as maquininhas (os recebíveis de teste).
import { baixarBytes, Icone, MenuSuspenso, Segmentado, SoltarArquivos, Vazio } from '@nads/ui';
import { useRef, useState } from 'react';
import { MenuDeConta } from '../../etapas/creditor/partes/MenuDeConta';
import { ComExtrator } from '../../etapas/Provedores';
import { EtapaProvider } from '../executor/etapas/contexto';
import { AndamentoDosExtratos } from '../../etapas/extrator/telas/tarefa/AndamentoDosExtratos';
import { useCartoesDoExtratudo } from './useCartoesDoExtratudo';
import { CartoesDeTeste } from './SecoesDoExtratudo';
import type { useRegistroDoLancatudo } from './useRegistroDoLancatudo';

type Vm = ReturnType<typeof useRegistroDoLancatudo>;
type Aba = 'faturas' | 'maquininhas';
const nada = () => {};

export function CartoesDoExtratudo({ vm }: { vm: Vm }) {
  const [aba, setAba] = useState<Aba>('faturas');
  return (
    <div className="lt-pagina">
      <div className="lt-ext-topo lt-cartoes-abas">
        <h3>Cartões · {vm.rotuloDoMes}</h3>
        <span className="tarefas-barra-espaco" />
        <Segmentado valor={aba} onMudar={setAba} opcoes={[{ valor: 'faturas', rotulo: 'Fatura do cartão' }, { valor: 'maquininhas', rotulo: 'Maquininhas' }]} />
      </div>
      {aba === 'faturas' ? (
        // a lógica da fatura é a da etapa Cartões da Tarefa: aqui ela recebe a empresa e o mês abertos no Extratudo
        <EtapaProvider etapa={{ nome: vm.empresa.nome, codigo: vm.empresa.codigo, competencia: vm.competencia, meses: [vm.competencia], dev: false }}
          onRequisitos={nada} onTeste={nada} onAbas={nada} onBalancete={nada} alvoDosAvisos={null}>
          <ComExtrator><Faturas vm={vm} /></ComExtrator>
        </EtapaProvider>
      ) : <CartoesDeTeste vm={vm} />}
    </div>
  );
}

function Faturas({ vm }: { vm: Vm }) {
  const { c, importar, dadosDeTeste, andamento, fecharAndamento } = useCartoesDoExtratudo(vm);
  const input = useRef<HTMLInputElement>(null);
  const [aberta, setAberta] = useState<string | null>(null);
  const baixar = () => { const a = c.arquivo(); baixarBytes(a.bytes, a.nome, a.tipo); };

  return (
    <SoltarArquivos aceitar=".pdf" multiplo onArquivos={importar} desabilitada={c.lendo} className="lt-cartoes-soltar" titulo="Solte as faturas do cartão aqui" dica="PDF da fatura. As compras viram lançamentos no dia em que o banco pagou, e o arquivo vai para o Claudio Secretário arquivar.">
      <section className="card lt-extrato-limpo">
        <div className="lt-ext-conta">
          <b>Fatura do cartão empresarial</b>
          <span className="hint">o pagamento quebrado por compra, no dia em que o banco pagou</span>
          <span className="tarefas-barra-espaco" />
          <button type="button" className="btn btn-outline" onClick={dadosDeTeste} title="Uma fatura fictícia que vence no mês, paga com a maior saída do extrato"><Icone nome="zap" />Dados de teste</button>
          <MenuSuspenso rotulo={<><Icone nome="upload" />Importar</>} className="btn btn-primary" direita titulo="Importar a fatura"
            itens={[{ rotulo: 'Fatura em PDF, do computador', icone: 'upload', desabilitado: c.lendo, onClick: () => input.current?.click() }]} />
          <input ref={input} type="file" hidden multiple accept=".pdf" onChange={e => { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) importar(fs); }} />
        </div>

        {/* as contas: a do cartão (fica no Cadastro) e, sem conta no Cadastro, a do banco que pagou */}
        <div className="lt-cartao-contas">
          <span className="lt-cartao-conta">
            <small>Conta do cartão</small>
            <MenuDeConta valor={c.contaCartao ? c.contaCartao + (c.nomeContaCartao ? ' · ' + c.nomeContaCartao : '') : ''} contas={c.opcoes} onEscolher={c.escolherContaCartao} />
          </span>
          {c.faturas.filter(f => f.bancoSemConta || f.bancoForaDoCadastro).slice(0, 1).map(f => (
            <span key={f.id} className="lt-cartao-conta">
              <small>Conta do banco ({f.pagamento?.nomeDoBanco})</small>
              <MenuDeConta valor={f.contaBanco ? f.contaBanco + (f.nomeContaBanco ? ' · ' + f.nomeContaBanco : '') : ''} contas={c.opcoes} onEscolher={cod => f.pagamento && c.escolherContaBanco(f.pagamento.banco, cod)} />
            </span>
          ))}
        </div>

        {c.faturas.length ? (
          <>
            <div className="lt-faturas-cabeca" aria-hidden="true"><span>Fatura</span><span>Vencimento</span><span>Pago no banco</span><span className="num">Compras</span><span className="num">Total</span><span>Situação</span><span /></div>
            <ul className="lt-ext-lista lt-faturas-lista">
              {c.faturas.map(f => (
                <li key={f.id} className={aberta === f.id ? 'aberta' : undefined}>
                  <div className="lt-fatura-linha" onClick={() => setAberta(a => (a === f.id ? null : f.id))} role="button" tabIndex={0}
                    onKeyDown={e => { if (e.key === 'Enter') setAberta(a => (a === f.id ? null : f.id)); }}>
                    <span className="lt-nota-quem">
                      <span className="lt-ext-hist"><Icone nome={aberta === f.id ? 'caretDown' : 'chevronRight'} className="lt-fatura-seta" />{f.rotulo}</span>
                      <small>{f.arquivo}{f.cartao ? ' · cartão ' + f.cartao : ''}</small>
                    </span>
                    <span className="lt-ext-dia num">{f.vencimento}</span>
                    <span className="lt-fatura-pago">{f.pagamento ? <><b className="num">{f.pagamento.data}</b> <small>{f.pagamento.nomeDoBanco}</small></> : <span className="lt-status lt-status-pendente">não achei no extrato</span>}</span>
                    <span className="num">{f.qtd}</span>
                    <b className="num lt-ext-valor">R$ {f.total}</b>
                    <span>{!f.noPeriodo ? <span className="lt-status">fora do período</span> : f.bate ? <span className="lt-status lt-status-conciliada">bate com o total</span> : <span className="lt-status lt-status-pendente">difere R$ {f.diferenca}</span>}</span>
                    <button type="button" className="icon-btn icon-btn-sm danger" title="Tirar a fatura" aria-label="Tirar a fatura" onClick={e => { e.stopPropagation(); c.remover(f.id); }}><Icone nome="lixeira" /></button>
                  </div>
                  {aberta === f.id && (
                    <table className="table-compact lt-fatura-compras">
                      <thead><tr><th>Data</th><th>Histórico</th><th>Débito</th><th>Crédito</th><th className="num">Valor</th></tr></thead>
                      <tbody>{f.linhas.map(l => <tr key={l.id}><td className="num">{l.data}</td><td>{l.historico}</td><td className="num">{l.debito}</td><td className="num">{l.credito}</td><td className="num">{l.valor}</td></tr>)}</tbody>
                    </table>
                  )}
                </li>
              ))}
            </ul>
            <div className="lt-ext-pe">
              {c.falta.length ? <span className="lt-status lt-status-pendente">{c.falta[0]}</span> : <span className="lt-status lt-status-conciliada">{c.qtdLancamentos} lançamentos prontos</span>}
              <span className="tarefas-barra-espaco" />
              <button type="button" className="btn btn-primary" disabled={!c.pronto} onClick={baixar} title={c.pronto ? 'A planilha de importação dos lançamentos' : c.falta.join(' · ')}><Icone nome="download" />Baixar os lançamentos</button>
            </div>
          </>
        ) : (
          <Vazio icone="cartao" titulo="Nenhuma fatura neste mês" texto="Importe a fatura do cartão em PDF (ou solte o arquivo aqui): as compras viram lançamentos e o PDF vai para o Claudio Secretário arquivar na pasta da empresa." />
        )}
      </section>
      {andamento && <AndamentoDosExtratos a={andamento} fechar={fecharAndamento} />}
    </SoltarArquivos>
  );
}
