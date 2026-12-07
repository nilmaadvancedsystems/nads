// A folha e as guias para marcar (07/12/2026), na janela do Bipar notas: a lista por mês (toca em um ou em vários que
// saíram do mesmo banco no mesmo dia) e, no Continuar, o banco, o dia e o valor das guias.
import { BotaoAcao, Icone, Vazio } from '@nads/ui';
import { BancoEDia } from './BancoEDia';
import type { VmDaFolha } from './useFolhaDoLcdpr';

export function FolhaDoLcdpr({ vm }: { vm: VmDaFolha }) {
  if (vm.carregando) return <p className="hint">Carregando a folha…</p>;
  if (vm.marcando) {
    return (
      <form className="lcdpr-bipar-nota" onSubmit={e => { e.preventDefault(); void vm.gravar(); }}>
        <div className="lcdpr-bipar-quem">
          <span className="lcdpr-bipar-valor num">{vm.total}</span>
          {vm.resumo.map(i => <span key={i.id} className="hint">{i.nome} · {i.fazenda} · {i.quando}</span>)}
        </div>
        {vm.guias.map(g => (
          <div key={g.id} className="field">
            <label htmlFor={'lcdpr-guia-' + g.id}>Valor: {g.nome}</label>
            <input id={'lcdpr-guia-' + g.id} type="text" inputMode="decimal" autoComplete="off" placeholder="0,00" value={g.valor} onChange={e => vm.setValor(g.id, e.target.value)} />
            <p className="hint">{g.dica}</p>
          </div>
        ))}
        <BancoEDia contas={vm.contas} p={vm} />
        {vm.erro && <p className="registro-dica registro-dica-erro" role="alert"><Icone nome="alert" />{vm.erro}</p>}
        <div className="lcdpr-bipar-acoes">
          <button type="button" className="btn btn-outline" disabled={vm.gravando} onClick={vm.voltar}>Voltar</button>
          <BotaoAcao type="submit" className="btn btn-primary" disabled={!vm.pronto} carregando={vm.gravando} textoCarregando="Gravando…">Gravar</BotaoAcao>
        </div>
      </form>
    );
  }
  if (!vm.quantos) return <Vazio compacto texto="Nada da folha para marcar." />;
  return (
    <div className="lcdpr-bipar-ler">
      <p className="hint">Toque no que foi pago. Pode marcar vários, se saíram do mesmo banco no mesmo dia.</p>
      {vm.grupos.map(g => (
        <div key={g.mes} className="lcdpr-bipar-lista">
          <span className="lcdpr-rotulo">{g.nome}</span>
          {g.itens.map(i => (
            <button key={i.id} type="button" className={'popover-item lcdpr-folha-item' + (i.marcado ? ' marcado' : '')} aria-pressed={i.marcado} onClick={() => vm.alternar(i.id)}>
              <span className="lcdpr-fornecedor"><span className="lcdpr-corta">{i.nome}</span><span className="lcdpr-itens">{i.fazenda} · {i.quando}</span></span>
              <span className="num">{i.valor}</span>
            </button>
          ))}
        </div>
      ))}
      <div className="lcdpr-bipar-acoes lcdpr-folha-pe"><button type="button" className="btn btn-primary" disabled={!vm.escolhidos} onClick={vm.continuar}>{vm.escolhidos ? 'Continuar com ' + vm.escolhidos : 'Toque no que foi pago'}</button></div>
    </div>
  );
}
