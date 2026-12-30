// A folha e as guias para marcar (07/12/2026), na janela do Bipar notas. Refeita em 16/12/2026 ("era pra refazer a tela"): a
// lista por mês, com a caixa de marcar em cada linha, o total do mês e o "Marcar todos"; embaixo, a barra com o que está
// marcado e o Continuar. No Continuar, os valores para conferir (campo de reais), o banco e o dia.
import { BotaoAcao, CampoReais, Icone, Vazio } from '@nads/ui';
import { BancoEDia } from './BancoEDia';
import type { VmDaFolha } from './useFolhaDoLcdpr';

export const FORMULARIO_DA_FOLHA = 'lcdpr-folha-form';

export function FolhaDoLcdpr({ vm }: { vm: VmDaFolha }) {
  if (vm.carregando) return <p className="hint">Carregando a folha…</p>;
  if (vm.erroDosMeses) return <p className="registro-dica registro-dica-erro" role="alert"><Icone nome="alert" />{vm.erroDosMeses}</p>;
  if (vm.marcando) {
    return (
      <form id={FORMULARIO_DA_FOLHA} className="lcdpr-folha" onSubmit={e => { e.preventDefault(); void vm.gravar(); }}>
        <div className="lcdpr-folha-resumo">
          <span>{vm.escolhidos === 1 ? '1 pagamento' : vm.escolhidos + ' pagamentos'}</span>
          <b className="num">{vm.total}</b>
        </div>
        <section className="lcdpr-folha-conferir" aria-label="Valores">
          <p className="lcdpr-folha-intro">Confira o valor de cada um. O da folha vem do DP: corrija se estiver errado.</p>
          {vm.guias.map(g => (
            <div key={g.id} className="lcdpr-folha-confere">
              <span className="lcdpr-folha-texto"><b>{g.nome}</b><span>{g.fazenda} · {g.quando}</span></span>
              <CampoReais id={'lcdpr-guia-' + g.id} valor={g.valor} onMudar={v => vm.setValor(g.id, v)} rotulo={'Valor: ' + g.nome} />
              {g.dica && <p className="hint">{g.dica}</p>}
            </div>
          ))}
        </section>
        <BancoEDia contas={vm.contas} p={vm} />
        {vm.erro && <p className="registro-dica registro-dica-erro" role="alert"><Icone nome="alert" />{vm.erro}</p>}
      </form>
    );
  }
  if (!vm.quantos) return <Vazio compacto texto="Nada da folha para marcar." />;
  return (
    <div className="lcdpr-folha">
      <p className="lcdpr-folha-intro">Toque no que foi pago. Marque vários se saíram do mesmo banco no mesmo dia.</p>
      {vm.grupos.map(g => (
        <section key={g.mes} className="lcdpr-folha-mes" aria-label={g.nome}>
          <header className="lcdpr-folha-mes-topo">
            <b>{g.nome}</b>
            <span className="lcdpr-folha-mes-soma num">{g.itens.length} · {g.total}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => vm.alternarMes(g.mes)}>{g.todos ? 'Desmarcar' : 'Marcar todos'}</button>
          </header>
          {g.itens.map(i => (
            <label key={i.id} className={'lcdpr-folha-linha' + (i.marcado ? ' marcado' : '')}>
              <input type="checkbox" checked={i.marcado} onChange={() => vm.alternar(i.id)} />
              <span className="lcdpr-folha-texto"><b>{i.nome}</b><span>{i.fazenda} · {i.quando}</span></span>
              {i.semValor ? <span className="badge badge-warn">Falta o valor</span> : <span className="num">{i.valor}</span>}
            </label>
          ))}
        </section>
      ))}
    </div>
  );
}

/** A barra de baixo da janela: o que está marcado e o Continuar; no passo dos valores, o Voltar e o Gravar. */
export function RodapeDaFolha({ vm }: { vm: VmDaFolha }) {
  if (vm.carregando || !vm.quantos) return null;
  if (vm.marcando) {
    return (
      <footer className="registro-pe lcdpr-folha-pe">
        <span className="tarefas-barra-espaco" />
        <button type="button" className="btn btn-outline" disabled={vm.gravando} onClick={vm.voltar}>Voltar</button>
        <BotaoAcao type="submit" form={FORMULARIO_DA_FOLHA} className="btn btn-primary" disabled={!vm.pronto} carregando={vm.gravando} textoCarregando="Salvando…">Salvar</BotaoAcao>
      </footer>
    );
  }
  if (!vm.escolhidos) return null;
  return (
    <footer className="registro-pe lcdpr-folha-pe">
      <span className="lcdpr-folha-marcados"><b>{vm.escolhidos === 1 ? '1 marcado' : vm.escolhidos + ' marcados'}</b><span className="num">{vm.total}</span></span>
      <span className="tarefas-barra-espaco" />
      <button type="button" className="btn btn-outline" onClick={vm.limpar}>Limpar</button>
      <button type="button" className="btn btn-primary" onClick={vm.continuar}>Continuar</button>
    </footer>
  );
}
