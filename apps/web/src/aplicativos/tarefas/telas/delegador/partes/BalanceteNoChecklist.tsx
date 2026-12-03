// Importar o balancete ao delegar (Vitor, 03/12/2026; só para quem é do Contábil e Sênior, Diretor ou Dono): o botão Balancete ao lado do Checklist e a
// caixa com as contas e o saldo, em que quem delega marca as contas que a pessoa vai revisar e escreve a observação de cada
// uma. "Pôr no checklist" leva as marcadas para os itens dos Detalhes. A regra fica em useBalanceteNoChecklist.
import { formatos } from '@nads/core';
import { BotaoAcao, BotaoIcone, Icone } from '@nads/ui';
import { useRef } from 'react';
import { MarcaAlterdata } from '../../../etapas/conferencia/telas/importacao/partes/MarcaAlterdata';
import { RoboDoFiscal } from '../../../etapas/conferencia/telas/importacao/partes/RoboDoFiscal';
import { ACEITAR_BALANCETE, type BalanceteNoChecklistVm } from './useBalanceteNoChecklist';

const saldo = (valor: number, dc: 'D' | 'C') => formatos.DUAS_CASAS.format(Math.abs(valor)) + (Math.abs(valor) >= 0.005 ? ' ' + dc : '');

/** os botões no rótulo dos Detalhes: o Vitor (o robô do PC puxa o balancete do cliente) e o Balancete (escolhe o Excel) */
export function BotaoDoBalancete({ vm }: { vm: BalanceteNoChecklistVm }) {
  const arquivo = useRef<HTMLInputElement>(null);
  const v = vm.vitor;
  return (
    <>
      {v && (
        // a marca do Alterdata e o nome de quem tem o robô no PC, como na Importação (17/11/2026)
        <BotaoAcao className="btn btn-ghost btn-sm btn-icone-alterdata tdl-check-balancete" carregando={v.robo.pedindo || v.robo.andando || v.robo.lendo}
          textoCarregando={v.rotulo} disabled={v.semCliente || vm.lendo} onClick={v.pedir}
          title={v.semCliente ? 'Escolha o cliente da tarefa para o robô puxar o balancete dele' : 'Puxar o balancete de ' + v.mesNaTela + ' de ' + v.empresa + ' do Alterdata, pelo robô do PC de ' + v.rotulo}
          aria-label={'Puxar o balancete do Alterdata pelo robô de ' + v.rotulo}>
          <MarcaAlterdata tamanho={15} />{v.rotulo}
        </BotaoAcao>
      )}
      <button type="button" className="btn btn-ghost btn-sm tdl-check-balancete" disabled={vm.lendo}
        title="Importar o balancete do Alterdata e escolher as contas que a pessoa vai revisar" onClick={() => arquivo.current?.click()}>
        <Icone nome="landmark" />{vm.lendo ? 'Lendo…' : 'Balancete'}
      </button>
      <input ref={arquivo} type="file" accept={ACEITAR_BALANCETE} hidden aria-label="O Excel do balancete"
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void vm.abrir(f); }} />
    </>
  );
}

/** a caixa com as contas do balancete (aparece depois de escolher o arquivo) */
export function PainelDoBalancete({ vm }: { vm: BalanceteNoChecklistVm }) {
  const v = vm.vitor;
  // o andamento do robô (a barra, a fila, o erro e o Cancelar), o mesmo da Importação
  const robo = v && v.robo.disponivel && <RoboDoFiscal r={v.robo} />;
  if (!vm.aberto) return <>{robo}{vm.erro && <p className="tdl-balancete-erro" role="alert"><Icone nome="alert" />{vm.erro}</p>}</>;
  return (
    <section className="tdl-balancete" aria-label="Contas do balancete">
      <header className="tdl-balancete-topo">
        <Icone nome="landmark" />
        <strong>Contas para revisar</strong>
        <span className="fraco tdl-balancete-origem" title={vm.origem}>{vm.origem} · {vm.total} contas</span>
        {v && !v.semCliente && (
          // outro mês pelo robô: trocar o mês já pede o balancete dele
          <input type="month" className="tdl-balancete-mes" value={v.mes} disabled={v.robo.andando || v.robo.pedindo}
            title="Puxar pelo robô o balancete de outro mês" aria-label="O mês do balancete pelo robô" onChange={e => v.pedirOutroMes(e.target.value)} />
        )}
        <BotaoIcone pequeno icone="x" titulo="Fechar o balancete sem mudar o checklist" onClick={vm.fechar} />
      </header>
      {robo}
      <div className="tdl-balancete-filtros">
        <input type="search" value={vm.busca} placeholder="Procurar pelo código ou pelo nome da conta" aria-label="Procurar a conta"
          onChange={e => vm.setBusca(e.target.value)} />
        <label className="tdl-balancete-so"><input type="checkbox" checked={vm.soComSaldo} onChange={e => vm.setSoComSaldo(e.target.checked)} />Só com saldo</label>
      </div>
      {vm.visiveis.length ? (
        <ul className="tdl-balancete-lista">
          {vm.visiveis.map(x => {
            const marcada = x.codigo in vm.marcadas;
            return (
              <li key={x.codigo} className={marcada ? 'marcada' : ''}>
                <label className="tdl-balancete-conta">
                  <input type="checkbox" checked={marcada} onChange={() => vm.alternar(x.codigo)} aria-label={'Revisar ' + x.codigo + ' ' + x.nome} />
                  <span className="num tdl-balancete-codigo">{x.codigo}</span>
                  <span className="tdl-balancete-nome" title={x.nome}>{x.nome}</span>
                  <span className={'num tdl-balancete-valor' + (x.dc === 'C' ? ' credor' : '')}>{saldo(x.valor, x.dc)}</span>
                </label>
                {marcada && (
                  <input type="text" className="tdl-balancete-obs" value={vm.marcadas[x.codigo]} maxLength={vm.maiorObservacao} autoFocus
                    placeholder="Observação para quem vai revisar (ex.: não zera, conferir o TRCT)" aria-label={'Observação de ' + x.codigo}
                    onChange={e => vm.setObservacao(x.codigo, e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} />
                )}
              </li>
            );
          })}
        </ul>
      ) : <p className="fraco tdl-balancete-vazio">{vm.busca.trim() ? 'Nenhuma conta com "' + vm.busca.trim() + '".' : 'Nenhuma conta com saldo.'}</p>}
      {vm.erro && <p className="tdl-balancete-erro" role="alert"><Icone nome="alert" />{vm.erro}</p>}
      <footer className="tdl-balancete-pe">
        <span className="fraco">{vm.quantas ? (vm.quantas === 1 ? '1 conta marcada' : vm.quantas + ' contas marcadas') : 'Marque as contas que a pessoa vai revisar'}</span>
        <button type="button" className="btn btn-outline btn-sm" onClick={vm.fechar}>Cancelar</button>
        <button type="button" className="btn btn-primary btn-sm" disabled={!vm.quantas} onClick={vm.porNoChecklist}>
          <Icone nome="checklist" />Pôr no checklist
        </button>
      </footer>
    </section>
  );
}
