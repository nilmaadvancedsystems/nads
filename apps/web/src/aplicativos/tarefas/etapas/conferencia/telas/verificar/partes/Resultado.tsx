// Card do resultado do Verificar por conta: abas por conta, resumo (.vc-resumo), "O que explica a
// diferença" (.vc-comp), pendências (.vc-pend) e os botões. Origem: conferencia.html ~L1299-1308;
// vcRenderResultado (~L4122-4205), vcComposicao (~L4110).
import { conferencia as c, formatos } from '@nads/core';
import { baixarBytes, Icone, Segmentado } from '@nads/ui';
import { useEffect, useRef } from 'react';
import { BotaoImportarNoAlterdata } from '../../../../../../../comum/BotaoImportarNoAlterdata';
import { BarraDoRobo, ComRoboDoRazao } from '../../../../extrator/telas/tarefa/BotaoVitorDoRazao';
import { MarcaAlterdata } from '../../importacao/partes/MarcaAlterdata';
import { VC_LIMITE_LINHAS, type useVerificarConta } from '../useVerificarConta';
import { AlertaVerde, SecaoVc, TabelaFaltando, TabelaVc } from './Tabelas';

type Vm = ReturnType<typeof useVerificarConta>;
type Res = NonNullable<Vm['resultado']>;
const { reais } = formatos;
const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function Numero({ rotulo, valor, cls }: { rotulo: string; valor: string; cls?: 'ok' | 'bad' }) {
  return <div className={'vc-num' + (cls ? ' ' + cls : '')}><p className="vc-num-rot">{rotulo}</p><p className="vc-num-val">{valor}</p></div>;
}

function Conta({ conta, fonte }: { conta: { codigo: string; nome: string }; fonte: string }) {
  return (
    <div className="vc-resumo-conta">
      <p className="vc-resumo-rot">Conta contábil</p>
      <p className="vc-resumo-nome"><b>{conta.codigo}</b> — {conta.nome}</p>
      {fonte && <p className="vc-resumo-fonte">{fonte}</p>}
    </div>
  );
}

export function Resultado({ vm, r }: { vm: Vm; r: Res }) {
  // conferiu: rola até o resultado (scrollIntoView do original)
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (vm.seqResultado) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [vm.seqResultado]);
  // tudo certo: a conta já está Ok e a tela volta sozinha pro Relatório; até lá os botões e as abas ficam apagados
  // (Vitor, 14/10/2026: "deixe ele apagado e as ações da interface desabilitadas")
  const fechado = r.limpo;
  const abas = r.abas && (fechado ? r.abas.map(o => ({ ...o, travada: 'A conta está Ok: voltando para o Relatório' })) : r.abas);
  return (
    <div className="card" id="vcResultadoCard" ref={ref}>
      {abas && <Segmentado id="vcAbas" valor={r.aba} opcoes={abas} onMudar={a => { if (!fechado) vm.escolherAba(a); }} />}
      {r.porConta ? <PorConta r={r} p={r.porConta} /> : r.todas && <Todas vm={vm} r={r} t={r.todas} />}
      <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
        {/* os lançamentos das notas faltando, para importar no Alterdata (Vitor, 22/10/2026) */}
        {r.todas && !r.todas.multi && r.todas.faltando.length > 0 && (
          <>
          <BotaoImportarNoAlterdata {...vm.importacaoFaltando} disabled={fechado} motivo="A conta está Ok: voltando para o Relatório" />
          <button className="btn btn-outline" id="vcBtLancamentos" type="button" disabled={fechado} title="As notas faltando no padrão de importação do Alterdata, com a conta e o histórico dos lançamentos que já estão no relatório"
            onClick={() => { const a = vm.lancamentosFaltando(); if (a) baixarBytes(a.bytes, a.nome, c.TIPO_XLS); }}><Icone nome="download" />Baixar lançamentos</button>
          </>
        )}
        {/* a planilha completa (Vitor, 22/10/2026): o resumo e uma aba para cada pendência, no lugar do CSV */}
        <button className="btn btn-outline" id="vcBtCsv" type="button" disabled={fechado} onClick={() => { const a = vm.planilha(); if (a) baixarBytes(a.bytes, a.nome, TIPO_XLSX); }}><Icone nome="download" />Baixar resultado</button>
        {/* Sem pendência, o "Ok" quem dá é o sistema (aviso automático que redireciona sozinho —
            ver conferir() no ViewModel). Não existe botão de Ok manual: o usuário só reconfere. */}
        {/* sobrou só bem do ativo e ICMS: a conta já está Ok; o botão só volta (Vitor, 13/10/2026: "Conferir mais adiante...") */}
        {r.passa
          ? <button className="btn btn-primary" id="vcBtReimportar" type="button" onClick={vm.voltar}>Conferir mais adiante...</button>
          : (
            <>
              {/* o Vitor também (30/11/2026: "No corrigir, quero reconferir, deixa a opcao vitor tbm"): o robô puxa o razão de novo e confere */}
              {vm.contasDoReconferir.map(conta => <ReconferirPeloRobo key={conta} vm={vm} conta={conta} varias={vm.contasDoReconferir.length > 1} travado={fechado} />)}
              <button className="btn btn-primary" id="vcBtReimportar" type="button" disabled={fechado} onClick={vm.reimportar}>Corrigi, quero reconferir</button>
            </>
          )}
      </div>
    </div>
  );
}

/** O a mais que é nota de outra operação (Vitor, 14/10/2026: o serviço prestado lançado na conta de tomados). */
function SecaoIncorreta({ linhas, valor, daConta }: { linhas: c.LinhaTabela[]; valor: number; daConta: string[] }) {
  return (
    <SecaoVc titulo={'Operação incorreta (' + linhas.length + ')'} valor={valor}>
      {daConta.length > 0 && <p className="hint">Notas de outra operação lançadas numa conta de {daConta.join(' / ')}.</p>}
      <TabelaVc linhas={linhas} />
    </SecaoVc>
  );
}

/** As notas lançadas por menos (28/12/2026): o número está na conta, o valor não chega no da nota. */
function SecaoPorMenos({ linhas }: { linhas: c.ValorMenor[] }) {
  return (
    <SecaoVc titulo={'Lançadas por menos (' + linhas.length + ')'} valor={linhas.reduce((s, v) => s + v.falta, 0)}>
      <div className="table-wrap">
        <table className="vc-tabela">
          <thead><tr><th>Nota</th><th>Participante</th><th className="num">Valor da nota</th><th className="num">Lançado</th><th className="num">Falta</th></tr></thead>
          <tbody>
            {linhas.slice(0, VC_LIMITE_LINHAS).map(v => (
              <tr key={v.numero} className="bad">
                <td className="vc-nw">{v.numero}</td><td className="vc-nome">{[...new Set(v.notas.map(n => n.nome))].join(', ') || '—'}</td>
                <td className="num">{reais(v.lancado + v.falta)}</td><td className="num">{reais(v.lancado)}</td><td className="num">{reais(v.falta)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {linhas.length > VC_LIMITE_LINHAS && <p className="hint">Mostrando {VC_LIMITE_LINHAS} de {linhas.length}. Use o Baixar resultado para ver tudo.</p>}
    </SecaoVc>
  );
}

/** Uma conta (várias contas): o relatório dela e o que sobrou nela; faltando fica em Todas. */
function PorConta({ r, p }: { r: Res; p: NonNullable<Res['porConta']> }) {
  return (
    <>
      <div className="vc-resumo" id="vcStats">
        <Conta conta={p.conta} fonte={r.fonte} />
        <div className="vc-resumo-nums">
          <Numero rotulo="Relatório da conta" valor={reais(p.somaConta)} />
          <Numero rotulo="Pendências na conta" valor={reais(p.pendencias)} cls={p.pendZero ? 'ok' : 'bad'} />
        </div>
      </div>
      <div id="vcResultado">
        {!p.dups.length && !p.mais.length && !p.incorretas.length && !p.porMenos.length ? <AlertaVerde titulo="Nenhuma pendência nessa conta" margem="16px 0 0" /> : (
          <div className="vc-pend">
            <div className="vc-pend-head"><h3>Pendências</h3></div>
            {p.porMenos.length > 0 && <SecaoPorMenos linhas={p.porMenos} />}
            {p.dups.length > 0 && <SecaoVc titulo={'Duplicadas na conta (' + p.dups.length + ')'} valor={p.somaDups}><TabelaVc linhas={p.dups} /></SecaoVc>}
            {p.incorretas.length > 0 && <SecaoIncorreta linhas={p.incorretas} valor={p.somaIncorretas} daConta={p.operacoesDaConta} />}
            {p.mais.length > 0 && <SecaoVc titulo={'A mais na conta (' + p.mais.length + ')'} valor={p.somaMais}><TabelaVc linhas={p.mais} /></SecaoVc>}
          </div>
        )}
      </div>
    </>
  );
}

/**
 * As notas que não vão para o Contábil (Vitor, 22/10/2026): no "Faltando na conta", o botão nas notas dos CFOPs 1949 e 2949;
 * as marcadas ficam na seção delas, fora da soma das notas, com o Desfazer.
 */
function NaoVai({ vm, l, desfazer = false, travado }: { vm: Vm; l: c.LinhaTabela; desfazer?: boolean; travado: boolean }) {
  if (!l.chave || (!desfazer && !c.podeNaoIrParaOContabil(l.cfop))) return null;
  return desfazer
    ? <button type="button" className="btn btn-ghost" disabled={travado} title="Volta para a conferência" onClick={() => vm.naoVaiParaOContabil(l.chave as string, l.nota, false)}>Desfazer</button>
    : <button type="button" className="btn btn-outline" disabled={travado} title="A nota não é lançada no Contábil: sai da conferência (dá para desfazer)" onClick={() => vm.naoVaiParaOContabil(l.chave as string, l.nota, true)}>Não vai para o Contábil</button>;
}

function Todas({ vm, r, t }: { vm: Vm; r: Res; t: NonNullable<Res['todas']> }) {
  const secaoIcms = t.icms.length > 0 && (
    <SecaoVc className="vc-secao vc-secao-icms" titulo={'ICMS (' + t.icms.length + ')'} valor={t.somaIcms}><TabelaVc linhas={t.icms} cls="" /></SecaoVc>
  );
  const secaoHonorario = t.honorarioSemNota.length > 0 && (
    <SecaoVc className="vc-secao vc-secao-icms" titulo={'Honorário sem nota (' + t.honorarioSemNota.length + ')'} valor={t.somaHonorarioSemNota}>
      <p className="hint">Lançado na conta sem nota nos tomados: não é pendência.</p>
      <TabelaVc linhas={t.honorarioSemNota} cls="" />
    </SecaoVc>
  );
  return (
    <>
      <div className="vc-resumo" id="vcStats">
        <Conta conta={t.conta} fonte={r.fonte} />
        <div className="vc-resumo-nums">
          {t.soNotas ? (
            // só as notas (Vitor, 05/11/2026: "procure apenas a nota e dê um check"): a conta tem outros assuntos, o total não vale
            <>
              <Numero rotulo="Notas fiscais" valor={reais(t.somaFiscal)} />
              <Numero rotulo="Na conta" valor={(t.soNotas.encontradas === t.soNotas.total ? '✓ ' : '') + t.soNotas.encontradas + ' de ' + t.soNotas.total + (t.soNotas.total === 1 ? ' nota' : ' notas')}
                cls={t.soNotas.encontradas === t.soNotas.total ? 'ok' : 'bad'} />
              <Numero rotulo="Outros lançamentos" valor={t.soNotas.outros + ' (não entram)'} />
            </>
          ) : (
            <>
              <Numero rotulo={t.multi ? 'Relatório das contas' : 'Relatório da conta'} valor={reais(t.somaRazao)} />
              <Numero rotulo="Notas fiscais" valor={reais(t.somaFiscal)} />
              <Numero rotulo="Diferença" valor={reais(t.diferenca)} cls={t.zero ? 'ok' : 'bad'} />
            </>
          )}
        </div>
        {t.composicao && (
          <div className="vc-comp">
            <p className="vc-comp-tit">O que explica a diferença</p>
            <div className="vc-comp-grid">
              {t.composicao.map(it => (
                <div key={it.rotulo} className={'vc-comp-item' + (it.zero ? ' zero' : '')}>
                  <p className="vc-num-rot">{it.rotulo}</p><p className="vc-comp-val">{it.zero ? '—' : reais(it.valor)}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <div id="vcResultado">
        {r.limpo ? (
          <>
            <AlertaVerde titulo={'Nenhuma pendência ' + (t.multi ? 'nessas contas' : 'nessa conta')} margem="16px 0 0">
              <p className="alert-text">{t.soNotas
                ? <>Todas as notas estão na conta. Os outros lançamentos dela são de outro assunto e não entram. A conta fica <b>Ok</b> no Relatório.</>
                : <>Todas as notas bateram com {t.multi ? 'os relatórios. As contas ficam' : 'o relatório. A conta fica'} <b>Ok</b> no Relatório.</>}</p>
            </AlertaVerde>
            {secaoIcms && <div className="vc-pend vc-icms">{secaoIcms}</div>}
            {secaoHonorario && <div className="vc-pend vc-icms">{secaoHonorario}</div>}
          </>
        ) : (
          <div className="vc-pend">
            <div className="vc-pend-head">
              <h3>Pendências</h3>
              {r.passa && <span className="badge badge-ok" title="Só ficaram notas de bem do ativo e ICMS, que costumam ir para outra conta: a conta fica Ok">Ok · bens e ICMS</span>}
              {t.podeConferir && !r.passa && (t.conferido
                ? <button type="button" className="btn vc-conferido-on" title="Marcada como conferida com pendências — clique pra desfazer" onClick={vm.alternarConferido}><Icone nome="check" />Conferido</button>
                : <button type="button" className="btn btn-outline" title="Seguir com essas pendências e marcar a conta como conferida" onClick={vm.alternarConferido}>Marcar como conferido</button>)}
            </div>
            {t.faltando.length > 0 && <SecaoVc titulo={'Faltando na conta (' + t.faltando.length + ')'} valor={t.somaFaltando}>
              <TabelaFaltando linhas={t.faltando} acao={t.faltando.some(l => c.podeNaoIrParaOContabil(l.cfop)) ? l => <NaoVai vm={vm} l={l} travado={r.limpo} /> : undefined} />
            </SecaoVc>}
            {t.porMenos.length > 0 && <SecaoPorMenos linhas={t.porMenos} />}
            {t.semExplicacao !== 0 && <SecaoVc titulo="Diferença sem explicação" valor={t.semExplicacao}>
              <p className="hint">As notas e o relatório não fecham por este valor, e nenhuma das listas explica.</p>
            </SecaoVc>}
            {t.qtdDuplicadas > 0 && <SecaoVc titulo={'Duplicadas na conta (' + t.qtdDuplicadas + ')'} valor={t.somaDuplicadas}><TabelaVc linhas={t.duplicadas} /></SecaoVc>}
            {t.incorretas.length > 0 && <SecaoIncorreta linhas={t.incorretas} valor={t.somaIncorretas} daConta={t.operacoesDaConta} />}
            {t.aMais.length > 0 && <SecaoVc titulo={'A mais na conta (' + t.aMais.length + ')'} valor={t.somaAMais}><TabelaVc linhas={t.aMais} /></SecaoVc>}
            {secaoIcms}
            {secaoHonorario}
          </div>
        )}
        {t.foraDoContabil.length > 0 && (
          <div className="vc-pend">
            <SecaoVc titulo={'Não vão para o Contábil (' + t.foraDoContabil.length + ')'} valor={t.somaForaDoContabil}>
              <p className="hint">Fora da conferência e da soma das notas fiscais.</p>
              <TabelaFaltando linhas={t.foraDoContabil} cls="" acao={l => <NaoVai vm={vm} l={l} desfazer travado={false} />} />
            </SecaoVc>
          </div>
        )}
      </div>
    </>
  );
}

/** O botão Vitor do reconferir: puxando, o × com o andamento em volta; o erro do robô ao lado (só para o dono do robô). */
function ReconferirPeloRobo({ vm, conta, varias, travado }: { vm: Vm; conta: string; varias: boolean; travado: boolean }) {
  const emp = vm.empresaDoRobo;
  return (
    <ComRoboDoRazao codigo={emp.codigo} empresa={emp.nome} conta={conta} meses={emp.meses} importar={f => vm.escolherRelatorio(conta, f as File)}>
      {robo => robo && (robo.andando ? (
        <BarraDoRobo robo={robo} titulo={'o razão da conta ' + conta + ' para reconferir'} />
      ) : (
        <button type="button" className="btn btn-outline btn-icone-alterdata" disabled={travado} onClick={() => vm.reconferirPeloRobo(robo.pedir)}
          title={'Puxar o razão da conta ' + conta + ' de novo do Alterdata e reconferir'} aria-label={'Reconferir a conta ' + conta + ' pelo robô de ' + robo.rotulo}>
          <MarcaAlterdata />{robo.rotulo}{varias ? ' · ' + conta : ''}
        </button>
      ))}
    </ComRoboDoRazao>
  );
}
