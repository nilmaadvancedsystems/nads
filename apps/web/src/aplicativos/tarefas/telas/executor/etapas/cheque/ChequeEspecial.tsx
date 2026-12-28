// A etapa Cheque especial da Tarefa (Vitor, 13/10/2026), com as peças que já existem: cada banco na linha da Importação
// (o logo, o nome e a conta; no canto, o Ok ou a cápsula laranja com os dias negativos) e, no banco que falta o cheque
// especial, os dias negativos na tabela padrão, a conta do banco e a do cheque especial (o campo com o nome em cima)
// e o Baixar .xls. O histórico é sempre o 92029.
import { Icone, LogoBanco, Vazio } from '@nads/ui';
import { useEffect, useState } from 'react';
import { useChequeEspecial } from './useChequeEspecial';
import { BotaoImportarNoAlterdata } from '../../../../../../comum/BotaoImportarNoAlterdata';

type Vm = ReturnType<typeof useChequeEspecial>;
type Banco = Vm['bancos'][number];

export function ChequeEspecial() {
  const vm = useChequeEspecial();
  return (
    <section>
      <header className="topbar">
        <div><h2 className="page-title">Cheque especial</h2></div>
        <button type="button" className="btn btn-outline" onClick={() => void vm.copiarLink()} title={vm.link}><Icone nome="link" />Copiar link</button>
      </header>
      {vm.carregado && (
        <div className="imp-lista" style={{ gap: 16 }}>
          {vm.bancos.length ? vm.bancos.map(b => <BlocoDoBanco key={b.id} b={b} vm={vm} />)
            : <Vazio icone="checkCircle" titulo="Nenhum banco precisa do cheque especial" texto="No período, os saldos não fecham negativos ou o razão já tem o cheque especial." />}
        </div>
      )}
    </section>
  );
}

function BlocoDoBanco({ b, vm }: { b: Banco; vm: Vm }) {
  const falta = b.dias.length > 0;
  return (
    <div className={'imp-bloco' + (falta ? '' : ' imp-ok')}>
      <div className="imp-linha">
        <span className="imp-ico imp-logo"><LogoBanco banco={b.marca} cor /></span>
        <div className="imp-txt"><span><b>{b.nome}</b>{b.conta && <span className="imp-conta">{b.conta}</span>}</span></div>
        <span className="imp-topo-meio" />
        <div className="imp-grupos">
          {falta
            ? <span className="badge badge-conferido" title={'Total do ajuste: ' + b.total}>{b.dias.length === 1 ? '1 dia negativo' : b.dias.length + ' dias negativos'}</span>
            : <span className="badge badge-ok" title={b.negativos ? 'O razão já tem o cheque especial dos dias negativos' : 'Nenhum dia negativo no período'}>Ok</span>}
        </div>
      </div>
      {falta && (
        <div className="imp-periodo-linha" style={{ padding: 16 }}>
          <div className="table-wrap">
            <table className="table-compact">
              <thead><tr><th>Dia</th><th className="num">Saldo do dia</th></tr></thead>
              <tbody>{b.dias.map(d => <tr key={d.data}><td>{d.data}</td><td className="num ext-neg">{d.saldo}</td></tr>)}</tbody>
            </table>
          </div>
          {/* as contas com o nome em cima, sem o #, e mais espaço entre as caixas (Vitor, 13/10/2026: "deixa mais bonitinho") */}
          <div style={{ display: 'flex', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16, marginTop: 16 }}>
            <Conta rotulo="Conta do banco" valor={b.contaBanco} desabilitado={!b.noCadastro} onGravar={v => vm.gravarConta(b.id, 'contaContabil', v)} />
            <Conta rotulo="Conta do cheque especial" valor={b.contaCheque} titulo={b.origemDoCheque} desabilitado={!b.noCadastro} onGravar={v => vm.gravarConta(b.id, 'contaChequeEspecial', v)} />
            <span style={{ flex: 1 }} />
            <BotaoImportarNoAlterdata {...b.importacao} disabled={!b.contaBanco || !b.contaCheque} motivo="Informe a conta do banco e a do cheque especial" />
            <button type="button" className="btn btn-primary" disabled={!b.contaBanco || !b.contaCheque} onClick={() => vm.baixar(b.id)}
              title={b.contaBanco && b.contaCheque ? 'O ajuste e o estorno de cada dia negativo, no .xls do Alterdata' : 'Informe a conta do banco e a do cheque especial'}>
              <Icone nome="download" />Baixar .xls
            </button>
          </div>
          {/* não achou sozinho: pede (07/12/2026) */}
          {b.noCadastro && (!b.contaBanco || !b.contaCheque) && (
            <p className="hint">{'Não achei a conta ' + (b.contaBanco ? 'do cheque especial' : b.contaCheque ? 'do banco' : 'do banco e a do cheque especial') + ' no razão nem no plano da empresa. Informe o código: fica salvo para as próximas vezes.'}</p>
          )}
          {!b.noCadastro && <p className="hint">Cadastre esta conta em Cadastro › Contas bancárias para salvar as contas contábeis.</p>}
          {/* sem o saldo anterior a conta parte do zero: avisa, sem travar (28/12/2026) */}
          {b.semAbertura && <p className="hint">Este extrato veio sem o saldo anterior: confira antes de baixar.</p>}
          {b.semRazao.length > 0 && <p className="hint">{'Sem o razão de ' + b.semRazao.join(', ') + ' na Importação: os dias negativos ' + (b.semRazao.length === 1 ? 'deste mês' : 'destes meses') + ' saem todos do extrato. Confira se o cheque especial já não foi lançado.'}</p>}
          {b.pendencias > 0 && <p className="hint">{b.pendencias === 1 ? 'Há 1 pendência' : 'Há ' + b.pendencias + ' pendências'} entre o extrato e o razão deste banco na Importação: o cheque especial sai igual, mas confira lá.</p>}
        </div>
      )}
    </div>
  );
}

/** O código da conta: grava no Cadastro ao sair do campo (ou no Enter); na próxima vez já vem preenchido. */
function Conta({ rotulo, valor, titulo, desabilitado, onGravar }: { rotulo: string; valor: string; titulo?: string; desabilitado: boolean; onGravar: (v: string) => void }) {
  const [texto, setTexto] = useState(valor);
  useEffect(() => { setTexto(valor); }, [valor]);
  return (
    <label className="field" style={{ margin: 0, width: 260 }}>
      <span style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{rotulo}</span>
      <input type="text" inputMode="numeric" placeholder="Código da conta" aria-label={rotulo} title={titulo || undefined} value={texto} disabled={desabilitado}
        onChange={e => setTexto(e.target.value)} onBlur={() => { if (texto !== valor) onGravar(texto); }}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
    </label>
  );
}
