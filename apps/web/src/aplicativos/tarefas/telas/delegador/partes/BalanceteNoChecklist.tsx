// Importar o balancete ao delegar (Vitor, 03/12/2026; só para quem é do Contábil e Sênior, Diretor ou Dono): o botão Vitor (o robô
// do PC, depois de perguntar o período) e o Balancete (o Excel) ao lado do checklist, e a caixa com as contas e o saldo. Marcar a
// conta abre a observação embaixo dela; o OK (ou o Enter) leva a conta com a observação para o checklist da tarefa, em cima.
// A regra fica em useBalanceteNoChecklist.
import { formatos } from '@nads/core';
import { BotaoIcone, Icone, MenuSuspenso, SeletorMes, type ItemMenu } from '@nads/ui';
import { useRef, useState } from 'react';
import { useNovidade } from '../../../../../comum/novidades';
import { MarcaAlterdata } from '../../../etapas/conferencia/telas/importacao/partes/MarcaAlterdata';
import { RoboDoFiscal } from '../../../etapas/conferencia/telas/importacao/partes/RoboDoFiscal';
import { ACEITAR_BALANCETE, type BalanceteNoChecklistVm } from './useBalanceteNoChecklist';

const saldo = (valor: number, dc: 'D' | 'C') => formatos.DUAS_CASAS.format(Math.abs(valor)) + (Math.abs(valor) >= 0.005 ? ' ' + dc : '');

/**
 * O botão Importar no rótulo do checklist (Vitor, 04/12/2026: "isso tá meio feio, coloca em um botão importar"; antes eram dois
 * botões soltos, o Vitor e o Balancete): o menu com o robô do PC (puxa o balancete do cliente, depois de perguntar o período) e o
 * arquivo do Excel.
 */
/**
 * Os itens do balancete para o menu Adicionar da descrição (Vitor, 10/12/2026: "coloca um botao adicionar: Titulo, Checklist,
 * Balancete, Anexo"): o robô do PC e o Excel, com a caixa do arquivo escondida que o Excel abre.
 */
export function useItensDoBalancete(vm: BalanceteNoChecklistVm): { itens: ItemMenu[]; caixa: React.ReactNode } {
  const arquivo = useRef<HTMLInputElement>(null);
  const v = vm.vitor;
  const puxando = !!v && (v.robo.pedindo || v.robo.andando || v.robo.lendo);
  const itens: ItemMenu[] = [];
  if (v) itens.push({ rotulo: <span className="tdl-import-robo"><MarcaAlterdata tamanho={14} />Balancete pelo robô de {v.rotulo}</span>, ...(v.semCliente ? { dica: 'Escolha o cliente da tarefa' } : {}), desabilitado: v.semCliente || vm.lendo || puxando, onClick: () => vm.antesDeImportar(v.perguntar) });
  itens.push({ rotulo: vm.lendo ? 'Lendo o balancete…' : puxando ? 'Puxando o balancete…' : 'Balancete do Excel', icone: 'landmark', desabilitado: vm.lendo, onClick: () => vm.antesDeImportar(() => arquivo.current?.click()) });
  return { itens, caixa: <input ref={arquivo} type="file" accept={ACEITAR_BALANCETE} hidden aria-label="O Excel do balancete" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void vm.abrir(f); }} /> };
}

export function BotaoDoBalancete({ vm }: { vm: BalanceteNoChecklistVm }) {
  const arquivo = useRef<HTMLInputElement>(null);
  const v = vm.vitor;
  const puxando = !!v && (v.robo.pedindo || v.robo.andando || v.robo.lendo);
  const itens: ItemMenu[] = [];
  if (v) {
    // a marca do Alterdata e o nome de quem tem o robô no PC, como na Importação (17/11/2026); escolher pergunta o período
    itens.push({
      rotulo: <span className="tdl-import-robo"><MarcaAlterdata tamanho={14} />Pelo robô de {v.rotulo}</span>,
      ...(v.semCliente ? { dica: 'Escolha o cliente da tarefa' } : {}),
      desabilitado: v.semCliente || vm.lendo || puxando, onClick: () => vm.antesDeImportar(v.perguntar),
    });
  }
  itens.push({ rotulo: 'Arquivo do Excel', icone: 'upload', desabilitado: vm.lendo, onClick: () => vm.antesDeImportar(() => arquivo.current?.click()) });
  return (
    <>
      <MenuSuspenso rotulo={vm.lendo ? 'Lendo…' : puxando ? 'Puxando…' : vm.aberto || vm.reimporta ? 'Reimportar' : 'Importar'} icone="landmark" className="btn btn-ghost btn-sm tdl-check-balancete"
        titulo="Importar o balancete" dica="Importar o balancete e escolher as contas que a pessoa vai revisar" direita largura={220} itens={itens} />
      <input ref={arquivo} type="file" accept={ACEITAR_BALANCETE} hidden aria-label="O Excel do balancete"
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void vm.abrir(f); }} />
    </>
  );
}

/** a pergunta do período do botão Vitor: de e até, no seletor de mês do nads, e o Puxar */
function PeriodoDoVitor({ vm }: { vm: BalanceteNoChecklistVm }) {
  const v = vm.vitor;
  const novo = useNovidade('periodo-do-balancete');
  if (!v?.perguntando) return null;
  const [inicio, fim] = v.perguntando;
  // numa linha só (a novidade 'periodo-do-balancete'): os dois meses num campo, e um botão verde só, o Puxar
  if (novo) return (
    <section className="tdl-balancete tdl-balancete-periodo em-linha" aria-label="Período do balancete">
      <header className="tdl-balancete-topo">
        <MarcaAlterdata tamanho={16} />
        <strong>Balancete do Alterdata</strong>
        <BotaoIcone pequeno icone="x" titulo="Fechar sem puxar" onClick={v.cancelarPergunta} />
      </header>
      <div className="tdl-periodo-linha">
        <div className="tdl-periodo-campo" role="group" aria-label="De um mês até o outro" title="O saldo é o do fim do período">
          <SeletorMes rotulo="Primeiro mês do balancete" valor={inicio} onMudar={v.setInicio} max={v.maxMes} />
          <span className="tdl-periodo-ate">até</span>
          <SeletorMes rotulo="Último mês do balancete" valor={fim} onMudar={v.setFim} max={v.maxMes} />
        </div>
        <button type="button" className="btn btn-primary" onClick={v.puxar}>Puxar</button>
      </div>
    </section>
  );
  return (
    <section className="tdl-balancete tdl-balancete-periodo" aria-label="Período do balancete">
      <header className="tdl-balancete-topo">
        <MarcaAlterdata tamanho={16} />
        <strong>Período do balancete</strong>
        <span className="fraco tdl-balancete-origem" title={v.empresa}>{v.empresa}</span>
        <BotaoIcone pequeno icone="x" titulo="Fechar sem puxar" onClick={v.cancelarPergunta} />
      </header>
      <div className="tdl-balancete-meses">
        <span className="fraco">De</span>
        <SeletorMes rotulo="Primeiro mês do balancete" valor={inicio} onMudar={v.setInicio} max={v.maxMes} />
        <span className="fraco">até</span>
        <SeletorMes rotulo="Último mês do balancete" valor={fim} onMudar={v.setFim} max={v.maxMes} />
      </div>
      <footer className="tdl-balancete-pe">
        <span className="fraco">O saldo é o do fim do período.</span>
        <button type="button" className="btn btn-outline btn-sm" onClick={v.cancelarPergunta}>Cancelar</button>
        <button type="button" className="btn btn-primary btn-sm btn-icone-alterdata" onClick={v.puxar}>
          <MarcaAlterdata tamanho={15} />Puxar do Alterdata
        </button>
      </footer>
    </section>
  );
}

/** o check da sintética: todas as contas dela no checklist, com ela de título (Vitor, 11/12/2026: "deixa eu selecionar tudo") */
function CheckDaSintetica({ vm, codigo, nome, quantas }: { vm: BalanceteNoChecklistVm; codigo: string; nome: string; quantas: number }) {
  const s = vm.situacaoDaSintetica(codigo);
  const rotulo = (s === 'todas' ? 'Tirar' : 'Revisar') + (quantas === 1 ? ' a conta de ' : ' as ' + quantas + ' contas de ') + nome;
  return <input type="checkbox" className="tdl-balancete-todas" checked={s === 'todas'} ref={el => { if (el) el.indeterminate = s === 'algumas'; }}
    title={rotulo} aria-label={rotulo} onChange={() => vm.alternarSintetica(codigo)} />;
}

/** a caixa com as contas do balancete (aparece depois de escolher o arquivo ou de o robô trazer) */
export function PainelDoBalancete({ vm }: { vm: BalanceteNoChecklistVm }) {
  const v = vm.vitor;
  // a caixa do balancete em tela cheia (só ela, não a tarefa toda; Vitor, 04/12/2026)
  const [cheio, setCheio] = useState(false);
  // o andamento do robô (a barra, a fila, o erro e o Cancelar), o mesmo da Importação
  const robo = v && v.robo.disponivel && <RoboDoFiscal r={v.robo} />;
  const erro = vm.erro && <p className="tdl-balancete-erro" role="alert"><Icone nome="alert" />{vm.erro}</p>;
  const linhaDaConta = (x: BalanceteNoChecklistVm['visiveis'][number], fundo: number) => {
              const marcada = x.codigo in vm.marcadas;
              const ja = vm.noChecklist.has(x.codigo);
              return (
                <li key={x.codigo} className={marcada ? 'marcada' : ja ? 'no-checklist' : ''} style={fundo ? { paddingLeft: 6 + fundo * 18 } : undefined}>
                  <label className="tdl-balancete-conta" title={ja ? 'Já está no checklist' : undefined}>
                    <input type="checkbox" checked={marcada || ja} disabled={ja} onChange={() => vm.alternar(x.codigo)} aria-label={'Revisar ' + x.codigo + ' ' + x.nome} />
                    <span className="num tdl-balancete-codigo">{x.codigo}</span>
                    <span className="tdl-balancete-nome" title={x.nome}>{x.nome}</span>
                    {ja && <span className="tdl-balancete-ja"><Icone nome="check" />No checklist</span>}
                    {ja && !vm.feitasNoChecklist.has(x.codigo) && (
                      <button type="button" className="btn btn-ghost btn-sm tdl-balancete-desfazer" title="Tirar a conta do checklist" aria-label={'Tirar ' + x.codigo + ' do checklist'}
                        onClick={e => { e.preventDefault(); e.stopPropagation(); vm.tirar(x.codigo); }}>Tirar</button>
                    )}
                    <span className={'num tdl-balancete-valor' + (x.dc === 'C' ? ' credor' : '')}>{saldo(x.valor, x.dc)}</span>
                    {!marcada && !ja && (
                      <button type="button" className="icon-btn icon-btn-sm tdl-balancete-tirar" title="Tirar a conta da lista" aria-label={'Tirar ' + x.codigo + ' da lista'}
                        onClick={e => { e.preventDefault(); e.stopPropagation(); vm.remover(x.codigo); }}>
                        <Icone nome="x" />
                      </button>
                    )}
                  </label>
                  {marcada && (
                    <div className="tdl-balancete-obs">
                      <input type="text" value={vm.marcadas[x.codigo]} maxLength={vm.maiorObservacao} autoFocus
                        placeholder="Observação para quem vai revisar (ex.: não zera, conferir o TRCT)" aria-label={'Observação de ' + x.codigo}
                        onChange={e => vm.setObservacao(x.codigo, e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') { e.preventDefault(); vm.confirmar(x.codigo); }
                          else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); vm.alternar(x.codigo); }
                        }} />
                      <button type="button" className="btn btn-primary btn-sm" title="Pôr a conta no checklist (Enter)" onClick={() => vm.confirmar(x.codigo)}>
                        <Icone nome="check" />OK
                      </button>
                    </div>
                  )}
                </li>
              );
  };
  if (!vm.aberto) return (
    <>
      <PeriodoDoVitor vm={vm} />{robo}{erro}
      {vm.desfazer && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={vm.desfazer} title="Voltar o checklist como estava antes">
          <Icone nome="girar" />Desfazer
        </button>
      )}
    </>
  );
  return (
    <>
      <PeriodoDoVitor vm={vm} />
      <section className={'tdl-balancete' + (vm.arvore ? ' em-arvore' : '') + (cheio ? ' tdl-balancete-cheio' : '')} aria-label="Contas do balancete">
        <header className="tdl-balancete-topo">
          <Icone nome="landmark" />
          <strong>Contas para revisar</strong>
          {/* só o período (Vitor, 04/12/2026: "deixa só o período escrito"; a empresa e o total de contas saíram) */}
          <span className="fraco tdl-balancete-origem" title={vm.origem}>{vm.origem}</span>
          <BotaoIcone pequeno icone={cheio ? 'minimizar' : 'maximizar'} titulo={cheio ? 'Sair da tela cheia' : 'Ver o balancete em tela cheia'} onClick={() => setCheio(x => !x)} />
          <BotaoIcone pequeno icone="x" titulo="Fechar o balancete (o checklist fica como está)" onClick={() => { setCheio(false); vm.fechar(); }} />
        </header>
        {robo}
        <div className="tdl-balancete-filtros">
          <input type="search" value={vm.busca} placeholder="Procurar pelo código ou pelo nome da conta" aria-label="Procurar a conta"
            onChange={e => vm.setBusca(e.target.value)} />
          <label className="tdl-balancete-so"><input type="checkbox" checked={vm.soComSaldo} onChange={e => vm.setSoComSaldo(e.target.checked)} />Só com saldo</label>
          {vm.arvore && <button type="button" className="btn btn-ghost btn-sm" onClick={vm.abrirTudo}>{vm.tudoAberto ? 'Fechar tudo' : 'Abrir tudo'}</button>}
        </div>
        {vm.visiveis.length ? (
          <ul className="tdl-balancete-lista">
            {vm.arvore ? vm.arvore.map(l => {
              const x = l.conta;
              if (!x.sintetica) return linhaDaConta(x, l.profundidade);
              return (
                <li key={'s' + x.codigo} className={'tdl-balancete-grupo' + (l.profundidade ? '' : ' alto')} style={{ paddingLeft: 6 + l.profundidade * 18 }}>
                  {vm.podeGrupo && <CheckDaSintetica vm={vm} codigo={x.codigo} nome={x.nome} quantas={l.quantas} />}
                  <button type="button" aria-expanded={l.aberta} onClick={() => vm.abrirOuFechar(x.codigo)}>
                    <Icone nome="caretDown" />
                    <span className="num tdl-balancete-codigo">{x.codigo}</span>
                    <span className="tdl-balancete-nome" title={x.nome}>{x.nome}</span>
                    <span className="badge badge-suave num">{l.quantas}</span>
                    <span className={'num tdl-balancete-valor dc-' + x.dc.toLowerCase()}>{saldo(x.valor, x.dc)}</span>
                  </button>
                </li>
              );
            }) : vm.visiveis.map(x => linhaDaConta(x, 0))}
          </ul>
        ) : <p className="fraco tdl-balancete-vazio">{vm.busca.trim() ? 'Nenhuma conta com "' + vm.busca.trim() + '".' : 'Nenhuma conta com saldo.'}</p>}
        {erro}
        <footer className="tdl-balancete-pe">
          <span className="fraco">{vm.quantasNoChecklist ? (vm.quantasNoChecklist === 1 ? '1 conta no checklist' : vm.quantasNoChecklist + ' contas no checklist') : 'Marque a conta, escreva a observação e dê OK'}</span>
          {vm.removidas > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={vm.voltarRemovidas}>
              {vm.removidas === 1 ? 'Voltar a conta tirada' : 'Voltar as ' + vm.removidas + ' tiradas'}
            </button>
          )}
          {vm.desfazer && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={vm.desfazer} title="Tirar do checklist o que acabou de entrar">
              <Icone nome="girar" />Desfazer
            </button>
          )}
          <button type="button" className="btn btn-outline btn-sm" onClick={vm.fechar}>Fechar</button>
        </footer>
      </section>
    </>
  );
}
