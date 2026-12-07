// A Correção geral da empresa (Vitor, 07/12/2026: "eu quero em vez de erros uma aba de correção geral da empresa, realmente
// boa"): em cima, quanto falta e os meses; à esquerda, as áreas do balancete; à direita, as contas da área com os últimos meses ao
// lado, e a conta aberta com o que está errado e como corrigir. Cada item se resolve no Alterdata ou com o motivo de estar certo.
import { tarefas as t } from '@nads/core';
import { Esqueleto, Icone, SeletorMes, useCarregando, Vazio } from '@nads/ui';
import { Fragment, useState } from 'react';
import { razaoDaConta } from '../../../dados/alterdataBalancete';
import type { Area, ContaNaArea, Item } from '../../../dados/correcaoGeral';
import { CorpoDoProblema, Lancamentos, Saldo } from './ProblemaDoBalancete';
import { useCorrecaoGeral, useMesNaEmpresa } from './useCorrecaoGeral';
import './errosDoBalancete.css';

type Vm = ReturnType<typeof useCorrecaoGeral>;
type DaTela = { vm: Vm; competencia: string; onMes: (c: string) => void };
const quando = (iso: string) => { const d = new Date(iso); return isNaN(+d) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const contar = (n: number, um: string, varios: string) => n + ' ' + (n === 1 ? um : varios);

/** "Está certo assim": pede o motivo, para quem olhar depois entender. */
function Decidir({ item, vm }: { item: Item; vm: Vm }) {
  const [motivo, setMotivo] = useState<string | null>(null);
  const proximo = vm.proximo(item.id);
  if (item.aceite) return (
    <div className="cg-aceite">
      <p><b>Está certo assim:</b> {item.aceite.motivo}<span>{item.aceite.por} · {quando(item.aceite.em)}</span></p>
      <button type="button" className="btn btn-outline" disabled={vm.guardando} onClick={() => void vm.desfazer(item)}>Desfazer</button>
    </div>
  );
  if (motivo != null) return (
    <form className="field cg-motivo" onSubmit={e => { e.preventDefault(); if (motivo.trim()) void vm.aceitar(item, motivo.trim()); }}>
      <label htmlFor="cg-motivo">Por que está certo?</label>
      <textarea id="cg-motivo" rows={2} maxLength={300} autoFocus value={motivo} onChange={e => setMotivo(e.target.value)} />
      <p className="hint">Se o saldo mudar, esta conta volta para a lista.</p>
      <div className="cg-acoes">
        <button type="submit" className="btn btn-primary" disabled={!motivo.trim() || vm.guardando}>Guardar</button>
        <button type="button" className="btn btn-outline" onClick={() => setMotivo(null)}>Cancelar</button>
      </div>
    </form>
  );
  return (
    <div className="cg-acoes">
      {/* o mês que não fecha não tem justificativa: só corrigindo */}
      {item.area !== 'fecha' && <button type="button" className="btn btn-outline" disabled={!vm.podeGuardar} title={vm.podeGuardar ? undefined : 'Guardar a decisão ainda não está liberado'} onClick={() => setMotivo('')}>Está certo assim…</button>}
      {proximo && <button type="button" className="btn btn-outline" onClick={() => vm.abrir(proximo)}>Próxima<Icone nome="chevronRight" width={16} height={16} /></button>}
    </div>
  );
}

function Detalhe({ item, conta, vm, competencia, onMes }: DaTela & { item: Item; conta: ContaNaArea | null }) {
  const problema = vm.detalhe(item);
  if (problema) return (
    <div className="eb-problema-corpo cg-detalhe">
      <CorpoDoProblema key={'erro-' + item.id} p={problema} competencia={competencia} onMes={onMes} completo={!vm.cortada} />
      <Decidir key={item.id} item={item} vm={vm} />
    </div>
  );
  // sem lançamento neste mês, os do mês anterior mostram o que costuma ter
  const n = vm.competencias.length - 1;
  const linhasDe = (i: number) => { const m = vm.doMes(i), c = m?.contas.find(x => x.tipo === 1 && x.reduzida === conta?.conta.reduzida); return m && c ? razaoDaConta(c, m.lancamentos) : []; };
  const agora = linhasDe(n), mostrar = agora.length ? agora : linhasDe(n - 1);
  return (
    <div className="eb-problema-corpo cg-detalhe">
      <div><h4>{item.titulo}</h4><p>{item.texto}</p></div>
      {mostrar.length > 0 && <div><h4>Lançamentos de {vm.nomeDoMes(vm.competencias[agora.length ? n : n - 1])}</h4><Lancamentos caminho={{ linhas: mostrar, virouEm: null }} nome={conta?.conta.descricao || ''} /></div>}
      <Decidir key={item.id} item={item} vm={vm} />
    </div>
  );
}

const SELO = { corrigir: ['badge-bad', 'Corrigir'], conferir: ['badge-warn', 'Conferir'] } as const;
function Selo({ item }: { item: Item | null }) {
  if (!item) return <span className="cg-certa">Certa</span>;
  const [classe, texto] = item.aceite ? ['badge-ok', 'Justificada'] : SELO[item.grau];
  return <span className={'badge ' + classe}>{texto}</span>;
}

function Contas({ area, vm, competencia, onMes }: DaTela & { area: Area }) {
  const [todas, setTodas] = useState(false);
  const certas = area.contas.filter(c => !c.item).length;
  // poucas contas aparecem de uma vez
  const poucas = certas <= 8;
  const lista = todas || poucas ? area.contas : area.contas.filter(c => c.item);
  const total = (i: number) => (area.contas.some(c => c.meses[i] == null) ? null : Math.round(area.contas.reduce((s, c) => s + (c.meses[i] || 0), 0) * 100) / 100);
  return (
    <>
      {lista.length > 0 && (
        <div className="cg-rolagem">
          <table className="cg-contas">
            <thead><tr><th>Conta</th>{vm.competencias.map(c => <th key={c} className="num">{maiuscula(vm.nomeDoMes(c))}</th>)}<th aria-label="Situação" /></tr></thead>
            <tbody>
              {lista.map(c => {
                const { item } = c;
                const aberta = !!item && vm.aberto === item.id;
                const errado = item?.grau === 'corrigir' && !item.aceite;
                const nome = <><b className="num">{c.conta.reduzida > 0 ? c.conta.reduzida : '—'}</b> {c.conta.descricao}</>;
                return (
                  <Fragment key={c.chave}>
                    <tr className={aberta ? 'aberta' : ''}>
                      <td>{item ? <button type="button" className="cg-abrir" aria-expanded={aberta} onClick={() => vm.alternar(item.id)}><Icone nome="chevronRight" width={16} height={16} /><span>{nome}</span></button> : <span className="cg-nome">{nome}</span>}</td>
                      {c.meses.map((v, i) => <td key={vm.competencias[i]} className={'num' + (errado && i === c.meses.length - 1 ? ' errado' : '')}>{v == null ? <span title="Mês não guardado">—</span> : <Saldo v={v} />}</td>)}
                      <td className="cg-selo"><Selo item={item} /></td>
                    </tr>
                    {aberta && <tr className="cg-linha-detalhe"><td colSpan={vm.competencias.length + 2}><Detalhe item={item} conta={c} vm={vm} competencia={competencia} onMes={onMes} /></td></tr>}
                  </Fragment>
                );
              })}
            </tbody>
            {area.contas.length > 1 && <tfoot><tr><td>Total da área</td>{vm.competencias.map((c, i) => { const v = total(i); return <td key={c} className="num">{v == null ? '—' : <Saldo v={v} />}</td>; })}<td /></tr></tfoot>}
          </table>
        </div>
      )}
      {!poucas && <button type="button" className="btn btn-outline cg-todas" aria-expanded={todas} onClick={() => setTodas(!todas)}>{todas ? 'Esconder as contas certas' : 'Ver as ' + certas + ' contas certas'}</button>}
    </>
  );
}

function resumoDaArea(a: Area): string {
  if (a.faltam) { const [i, ...mais] = a.itens.filter(x => !x.aceite); return i.titulo + (mais.length ? ' e mais ' + mais.length : ''); }
  if (a.id === 'fecha') return 'O mês fecha';
  const certas = a.contas.filter(c => !c.item).length;
  return [certas && contar(certas, 'conta certa', 'contas certas'), a.itens.length && contar(a.itens.length, 'justificada', 'justificadas')].filter(Boolean).join(', ') || 'Sem conta neste mês';
}

function Painel({ vm, competencia, onMes }: DaTela) {
  const a = vm.areaAberta;
  const semConta = a.itens.filter(i => !a.contas.some(c => c.item === i));
  return (
    <section className="cg-painel" aria-label={a.nome}>
      <h3>{a.nome}</h3>
      <p>{a.id === 'fecha' ? 'O total de débitos do mês tem que ser igual ao de créditos.' : a.id === 'resultado' ? 'O movimento de cada mês, sem somar os anteriores.' : 'O saldo no fim de cada mês.'}</p>
      {semConta.map(i => <div key={i.id} className="card cg-solto"><h4>{i.titulo}<Selo item={i} /></h4><Detalhe item={i} conta={null} vm={vm} competencia={competencia} onMes={onMes} /></div>)}
      {a.id === 'fecha' && !semConta.length && <Vazio compacto icone="checkCircle" titulo="O mês fecha" texto="Débito e crédito têm o mesmo total." />}
      {a.id !== 'fecha' && !a.contas.length && !semConta.length && <Vazio compacto icone="checkCircle" titulo="Nenhuma conta nesta área" />}
      <Contas key={a.id} area={a} vm={vm} competencia={competencia} onMes={onMes} />
    </section>
  );
}

function Topo({ vm, competencia, empresa, onMes }: DaTela & { empresa: string }) {
  const mes = vm.nomeDoMes(competencia), conferir = vm.faltam - vm.corrigir;
  const frase = [vm.corrigir && contar(vm.corrigir, 'erro para corrigir', 'erros para corrigir'), conferir && contar(conferir, 'conta para conferir', 'contas para conferir')].filter(Boolean).join(' e ');
  return (
    <header className="cg-topo">
      <div className="cg-titulo">
        <h2>{vm.concluida ? maiuscula(mes) + ' está concluído' : vm.faltam ? maiuscula(mes) + ' tem ' + frase : 'Tudo certo em ' + mes}</h2>
        <p>{vm.concluida ? 'Concluído por ' + vm.concluida.por + ' em ' + quando(vm.concluida.em) + '.' : 'Conferido pelo robô em ' + quando(vm.conferida?.geradoEm || '') + '. O que for corrigido no Alterdata sai da lista no dia seguinte.'}</p>
      </div>
      <div className="cg-acoes">
        {vm.faltam > 0 && <button type="button" className="btn btn-outline" onClick={() => vm.copiar(empresa)}><Icone nome="copiar" width={16} height={16} />Copiar correções</button>}
        {vm.concluida ? <button type="button" className="btn btn-outline" disabled={vm.guardando} onClick={() => void vm.reabrir()}>Reabrir</button>
          : <button type="button" className="btn btn-primary" disabled={!!vm.faltam || vm.cortada || !vm.podeGuardar || vm.guardando} title={vm.faltam ? 'Resolva o que falta para concluir' : undefined} onClick={() => void vm.concluir()}>Concluir a correção</button>}
      </div>
      {vm.linha.length > 1 && (
        <div className="cg-meses" role="group" aria-label="Erros em cada mês">
          {vm.linha.map(m => (
            <button key={m.mes} type="button" className={'cg-mes ' + (m.mes === competencia && vm.concluida ? 'certo' : m.erros == null ? 'sem-dado' : m.erros ? 'erro' : 'certo')} aria-current={m.mes === competencia || undefined} title={t.rotuloCompetencia(m.mes)} onClick={() => onMes(m.mes)}>
              <b>{maiuscula(vm.nomeDoMes(m.mes))}</b><span>{m.mes === competencia && vm.concluida ? 'Concluído' : m.erros == null ? 'Não conferido' : m.erros ? contar(m.erros, 'erro', 'erros') : 'Sem erro'}</span>
            </button>
          ))}
        </div>
      )}
    </header>
  );
}

export function CorrecaoGeral({ codigo, empresa, competencia, onMes }: { codigo: number; empresa: string; competencia: string; onMes: (c: string) => void }) {
  const vm = useCorrecaoGeral(codigo, competencia);
  useCarregando(vm.carregando);
  if (vm.carregando) return <Esqueleto numeros={4} linhas={8} />;
  if (vm.erro) return <Vazio icone="alert" titulo="Não consegui ler a correção" texto={vm.erro} onTentarDeNovo={vm.tentarDeNovo} />;
  if (!vm.conferida?.erros) return <Vazio icone="clock" titulo={vm.rotulo + ' ainda não foi conferido'} texto={vm.temBalancete ? 'O balancete chegou, mas o robô ainda não conferiu os erros.' : 'O robô ainda não trouxe este mês do backup do Alterdata.'} />;
  return (
    <div className="cg">
      <Topo vm={vm} competencia={competencia} empresa={empresa} onMes={onMes} />
      {vm.cortada && <p className="hint">Mostrando {vm.conferida.erros.length} de {vm.conferida.total} itens. Corrija estes, e os outros aparecem no dia seguinte.</p>}
      <div className="cg-corpo">
        <nav className="cg-areas" aria-label="Áreas do balancete">
          {vm.areas.map(a => (
            <button key={a.id} type="button" className="cg-area" aria-current={a.id === vm.areaAberta.id || undefined} onClick={() => vm.setArea(a.id)}>
              <span className={'cg-sinal ' + (a.corrigir ? 'erro' : a.faltam ? 'aviso' : 'certo')}><Icone nome={a.faltam ? 'alert' : 'checkCircle'} width={18} height={18} /></span>
              <span className="cg-area-nome"><b>{a.nome}</b><span>{resumoDaArea(a)}</span></span>
              {a.faltam > 0 && <span className="eb-item-qtd num">{a.faltam}</span>}
            </button>
          ))}
        </nav>
        <Painel vm={vm} competencia={competencia} onMes={onMes} />
      </div>
    </div>
  );
}

/** Na página da empresa: a empresa vem do endereço, e o mês fica nele (?competencia=2026-11). */
export function CorrecaoGeralDaEmpresa() {
  const { e, competencia, ir } = useMesNaEmpresa();
  if (e?.codigo == null) return <Vazio icone="briefcase" titulo="Esta empresa não tem código no Alterdata" />;
  return (
    <section className="eb">
      <div className="tarefas-barra-topo eb-barra"><SeletorMes valor={competencia} onMudar={ir} rotulo="Competência" /></div>
      <CorrecaoGeral key={e.codigo + competencia} codigo={Number(e.codigo)} empresa={e.nome} competencia={competencia} onMes={ir} />
    </section>
  );
}
