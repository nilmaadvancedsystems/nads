// A conferência do INSS na etapa da folha, no desenho da Importação do banco (Vitor, 05/10/2026): a linha "INSS a recolher"
// com o Razão (XLS) e as Guias (PDF dos comprovantes) à direita, a grade dos meses (provisão, guia, diferença, baixa; clicar
// abre o mês) e a faixa Lançamentos sugeridos (o Grupo a grupo saiu: Vitor, 07/10/2026); embaixo, o fechamento do saldo.
import { CampoArquivo, Icone, LogoBanco, LogoInss } from '@nads/ui';
import { useId, useState } from 'react';
import { BotaoImportarNoAlterdata } from '../../../../../comum/BotaoImportarNoAlterdata';
import { FaixaQueAbre } from '../../../../../comum/FaixaQueAbre';
import type { InssDaEtapa as Inss } from '../useInssDaEtapa';
import { BotaoDeTeste, type ItemDeTeste } from '../../../../../comum/BotaoDeTeste';
import { BotaoDiario } from '../../../../../comum/BotaoDiario';
import { useColunaAjustavel, ValorNaGrade } from '../../../../../comum/GradeDosMeses';
import type { RazaoDaFolha as VmFolha } from '../useRazaoDaFolha';
import { RazaoDaFolha } from './RazaoDaFolha';
import { ImportarRazaoComRobo } from './ImportarRazaoComRobo';
import { FgtsDaEtapa } from './FgtsDaEtapa';
import type { FgtsDaEtapa as VmFgts } from '../useFgtsDaEtapa';
import { MenuDeConta } from '../../../etapas/creditor/partes/MenuDeConta';

const BAIXA: Record<Inss['meses'][number]['baixa'], string> = { ok: '✓', falta: 'Falta', 'nao-pago': 'Não pago', depois: 'Depois', fora: '—', 'sem-guia': '—', 'em-aberto': 'Em aberto' };

function Importar({ id, titulo, aceitar, varios, lendo, onArquivos }: { id: string; titulo: string; aceitar: string; varios?: boolean; lendo?: boolean; onArquivos: (fs: File[]) => void }) {
  if (lendo) return <span className="icon-btn icon-btn-sm imp-btn" title="Lendo…"><span className="btn-spinner" /></span>;
  return (
    <>
      <label htmlFor={id} className="icon-btn icon-btn-sm imp-btn" title={'Importar ' + titulo} aria-label={'Importar ' + titulo}><Icone nome="upload" /></label>
      <CampoArquivo semCaixa id={id} multiplo={varios} aceitar={aceitar} onEscolherVarios={onArquivos} onEscolher={f => onArquivos(f ? [f] : [])} />
    </>
  );
}

function Importado({ titulo, onExcluir }: { titulo: string; onExcluir: () => void }) {
  return (
    <button type="button" className="icon-btn icon-btn-sm imp-btn imp-feito" onClick={onExcluir} title={titulo + ': importado. Clique para tirar.'} aria-label={'Tirar ' + titulo}>
      <Icone nome="check" className="imp-feito-ok" /><Icone nome="x" className="imp-feito-x" />
    </button>
  );
}

/**
 * A competência trocada no histórico (09/12/2026, Vitor, na 287: "corrigindo da check no nads"): os lançamentos que a guia do mês
 * seguinte pagou com a competência do mês anterior no histórico; cada um com o botão que pede ao robô só o texto novo, um por vez.
 */
function CompetenciaNoHistorico({ h }: { h: Inss['historicos'] }) {
  return (
    <FaixaQueAbre titulo="Competência no histórico" qtd={h.itens.length} aviso={!h.todosFeitos}>
      <div className="imp-mov-caixa">
        <p className="hint">
          {h.todosFeitos
            ? 'O robô corrigiu o histórico no Alterdata: puxe o razão de novo para a grade conferir.'
            : 'A guia do mês seguinte pagou estes lançamentos, mas o histórico tem a competência do mês anterior. Só o texto do histórico muda: o valor e as contas ficam.'}
        </p>
        <div className="imp-mov">
          <table className="table-compact">
            <thead><tr><th>Data</th><th>Débito</th><th className="num">Valor</th><th>Histórico</th><th><span className="sr-only">Corrigir</span></th></tr></thead>
            <tbody>
              {h.itens.map(i => (
                <tr key={i.chave}>
                  <td>{i.data}</td>
                  <td title={i.nomeDaDevedora}>{i.devedora}</td>
                  <td className="num">{i.valor}</td>
                  <td className="wrap">{i.historico}<span className="hint" style={{ display: 'block', marginTop: 2 }}>{i.de} → {i.para}</span></td>
                  <td>
                    {i.situacao === 'feito' ? <span title="Corrigido no Alterdata" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}><Icone nome="check" width={14} height={14} />Corrigido</span>
                      : i.situacao === 'andando' ? <span className="hint"><span className="btn-spinner" /> {h.rotulo} corrigindo…</span>
                        : h.disponivel && i.aceito ? (
                          <button type="button" className="btn btn-outline btn-sm" disabled={h.ocupado} onClick={() => { void i.pedir(); }}
                            title={h.ocupado ? 'Espere o pedido que está no robô' : 'Pedir ao robô: o histórico fica "' + i.historicoNovo + '"'}>
                            Corrigir a competência no histórico
                          </button>
                        ) : <span className="hint">{h.disponivel ? 'O robô não aceita este histórico' : 'Corrija no Alterdata'}</span>}
                    {i.erro && <span className="ext-neg" style={{ display: 'block' }} title={i.erro}>{i.erro}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {h.erro && <p className="ext-neg">{h.erro}</p>}
      </div>
    </FaixaQueAbre>
  );
}

export function InssDaEtapa({ inss, conferir, teste = [], folha, so, conferenciaFgts }: {
  /** só uma parte (as abas Salários / INSS / FGTS da tela; Vitor, 07/10/2026); sem isso, tudo junto */
  so?: 'salarios' | 'inss' | 'fgts';
  inss: Inss; conferir?: string[]; teste?: ItemDeTeste[];
  /** as linhas de Salários a pagar e FGTS a recolher (a tela da etapa; Vitor, 07/10/2026) */
  folha?: { salarios: VmFolha; fgts: VmFolha };
  /** a conferência do FGTS (razão × guias do FGTS Digital; Vitor, 16/10/2026), embaixo da linha do FGTS */
  conferenciaFgts?: VmFgts;
}) {
  const idRazao = useId();
  const idGuias = useId();
  const [aberta, setAberta] = useState(true);
  const grade = useColunaAjustavel('inss', '96px', inss.meses.length);
  const salarios = folha?.salarios;
  const fgts = folha?.fgts;
  // o ⚡ de cada coisa a importar: o razão e as guias do INSS separados (para testar as guias também)
  const dev = teste.length > 0;
  const testeRazao: ItemDeTeste[] = dev ? [{ rotulo: 'Razão do INSS de teste', onClick: inss.implantarRazaoDeTeste }] : [];
  const testeGuias: ItemDeTeste[] = dev ? [{ rotulo: 'Guias do INSS de teste', onClick: inss.implantarGuiasDeTeste }] : [];
  return (
    <div className="executor-razao">
      <div className="imp-lista">
        {/* na ordem do nome da etapa: Salários, INSS e FGTS */}
        {salarios && (!so || so === 'salarios') && <RazaoDaFolha vm={salarios} dev={dev} />}
        {(!so || so === 'inss') && <div className="imp-bloco">
          <div className="imp-linha">
            <button type="button" className={'imp-seta' + (aberta ? ' aberta' : '')} aria-expanded={aberta} disabled={!inss.pronto}
              title={aberta ? 'Recolher a conferência' : 'Abrir a conferência'} aria-label="A conferência do INSS" onClick={() => setAberta(a => !a)}>
              <Icone nome="caretDown" />
            </button>
            {/* o logo do INSS (Vitor, 07/10/2026): cinza até importar */}
            <span className="imp-ico imp-logo"><LogoInss cor={inss.temRazao || inss.temGuias} /></span>
            <div className="imp-txt imp-txt-larga">
              <span><b>INSS a recolher</b>{inss.arquivoRazao && <span className="imp-conta">{inss.arquivoRazao}</span>}</span>
              <div className="imp-resumo">{inss.resumo.length > 0 && <div>{inss.resumo.map(x => <span key={x}>{x}</span>)}</div>}</div>
            </div>
            <div className="imp-grupos">
              <div className="imp-grupo" aria-label="Razão do INSS a recolher">
                <span className="imp-rotulo">Razão</span>
                {inss.temRazao ? <Importado titulo="o razão do INSS" onExcluir={inss.removerRazao} />
                  : <><BotaoDeTeste itens={testeRazao} /><BotaoDiario onClick={inss.usarDiarioRazao} /><ImportarRazaoComRobo robo={inss.robo} titulo="o razão do INSS a recolher" importar={f => inss.importarRazao(f)}><Importar id={idRazao} titulo="o razão do INSS a recolher (XLS da conciliação do Alterdata)" aceitar=".xls,.xlsx,.ods" onArquivos={fs => { void inss.importarRazao(fs[0] || null); }} /></ImportarRazaoComRobo></>}
              </div>
              <div className="imp-grupo" aria-label="Guias do INSS">
                <span className="imp-rotulo">Guias</span>
                {inss.temGuias ? <Importado titulo="as guias do INSS" onExcluir={inss.removerGuias} />
                  : <><BotaoDeTeste itens={testeGuias} /><Importar id={idGuias} titulo="as guias do INSS (PDF dos comprovantes de arrecadação)" aceitar=".pdf" varios lendo={inss.lendo} onArquivos={fs => { void inss.importarGuias(fs); }} /></>}
              </div>
            </div>
          </div>
          {inss.pronto && aberta && (
            <>
              <div className="imp-periodo-linha">
                <table className="imp-meses" style={grade.tabela}>
                  <colgroup><col style={{ width: grade.largura }} /></colgroup>
                  <thead>
                    <tr>
                      <th scope="col"><span className="sr-only">Mês</span>{grade.alca}</th>
                      {inss.meses.map(m => (
                        <th key={m.mes} scope="col" className={m.mes === inss.mesAberto ? 'atual' : undefined}>
                          <button type="button" className="imp-meses-mes" aria-current={m.mes === inss.mesAberto ? 'true' : undefined} onClick={() => inss.abrirMes(m.mes)}
                            title={m.mes === inss.mesAberto ? 'Voltar para o período todo' : 'Ver só ' + m.rotulo}>{m.rotulo}</button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {/* o saldo do fim do mês, da coluna Saldo do razão (Vitor, 10/11/2026) */}
                    <tr><th scope="row">Saldo</th>{inss.meses.map(m => <td key={m.mes} className={'num' + (m.mes === inss.mesAberto ? ' atual' : '')} title={m.foraDoRazao ? 'O razão começa depois deste mês' : 'Saldo da conta no fim do mês, da coluna Saldo do razão'}>{m.foraDoRazao ? 'fora do razão' : <ValorNaGrade texto={m.saldo} />}</td>)}</tr>
                    <tr><th scope="row">Guia</th>{inss.meses.map(m => <td key={m.mes} className={'num' + (m.mes === inss.mesAberto ? ' atual' : '')}>{m.guia ? <ValorNaGrade texto={m.guia} /> : '—'}</td>)}</tr>
                    {/* o total do DARF (Vitor, 15/10/2026: "coloque o total da guia"): o INSS e o que vem junto; é o que sai do banco (Vitor,
                        26/10/2026: "ao invés de total da guia, coloca: No banco") */}
                    <tr><th scope="row">No banco</th>{inss.meses.map(m => <td key={m.mes} className={'num' + (m.mes === inss.mesAberto ? ' atual' : '')} title={m.totalDaGuia && m.totalDaGuia !== m.guia ? 'O que sai do banco: o DARF inteiro, com o INSS e o IRRF/retenções que vêm junto' : undefined}>{m.totalDaGuia ? <ValorNaGrade texto={m.totalDaGuia} /> : m.guia ? <span className="hint" title="Tire e importe de novo o PDF das guias para ler o total">reimportar</span> : '—'}</td>)}</tr>
                    <tr><th scope="row">Diferença</th>{inss.meses.map(m => <td key={m.mes} className={'num' + (m.mes === inss.mesAberto ? ' atual' : '') + (m.diferenca && !m.bate ? ' ext-neg' : '')}>{m.diferenca ? <ValorNaGrade texto={m.diferenca} /> : '—'}</td>)}</tr>
                    <tr><th scope="row">Baixa</th>{inss.meses.map(m => (
                      <td key={m.mes} className={m.mes === inss.mesAberto ? 'atual' : undefined}
                        title={m.baixa === 'em-aberto' ? 'Provisão de ' + m.provisao + ' no razão sem o comprovante: falta a guia paga de ' + m.rotulo : m.baixa === 'falta' ? 'Guia paga em ' + m.pagaEm + ' sem a baixa no razão' : m.baixa === 'nao-pago' ? 'Marcada como não paga: sem baixa, o valor continua a recolher' : m.baixa === 'depois' ? 'Paga em ' + (m.pagaEm || '?') + ', depois do período' : m.pagaEm ? 'Paga em ' + m.pagaEm + (m.baixaComOutroValor ? '; a baixa no razão é de ' + m.baixaComOutroValor + ' (o saldo da conta, com a diferença da guia no mesmo lançamento)' : '') : undefined}>
                        {/* no Falta, passar o mouse mostra o "Não pago"; marcado, o Desfazer */}
                        {m.baixa === 'falta' || m.baixa === 'nao-pago' ? (
                          <button type="button" className={'btn btn-outline inss-baixa' + (m.baixa === 'falta' ? ' inss-baixa-falta' : '')} onClick={() => inss.alternarNaoPago(m.mes)}>
                            <span className="inss-baixa-ver">{BAIXA[m.baixa]}</span>
                            <span className="inss-baixa-acao">{m.baixa === 'falta' ? 'Não pago' : 'Desfazer'}</span>
                          </button>
                        ) : m.baixa === 'em-aberto' ? <span className="ext-neg">{BAIXA[m.baixa]}</span> : BAIXA[m.baixa]}
                      </td>
                    ))}</tr>
                    {/* o banco em que a guia foi paga, pelo comprovante do PDF (Vitor, 15/10/2026) */}
                    {inss.meses.some(m => m.banco) && (
                      <tr><th scope="row">Banco</th>{inss.meses.map(m => (
                        <td key={m.mes} className={m.mes === inss.mesAberto ? 'atual' : undefined} title={m.banco?.nome}>
                          {/* só a logo (Vitor, 03/11/2026); o nome fica no título do passe do mouse. Sem logo cadastrada, mostra o nome curto */}
                          {m.banco ? (
                            m.banco.marca
                              ? <span className="drive-candidato-logo" style={{ display: 'inline-flex' }}><LogoBanco banco={m.banco.marca} cor /></span>
                              : m.banco.curto
                          ) : '—'}
                        </td>
                      ))}</tr>
                    )}
                  </tbody>
                </table>
              </div>
              {inss.historicos.itens.length > 0 && <CompetenciaNoHistorico h={inss.historicos} />}
              <FaixaQueAbre titulo="Lançamentos sugeridos" qtd={inss.sugestoes.length} aviso={inss.sugestoes.length > 0}>
                <div className="imp-mov-caixa">
                  {/* numa linha só (Vitor, 08/10/2026): o período, a conta do INSS a recolher (o mesmo menu de conta da tabela;
                      travada quando vem do balancete) e o Importar no meu Sistema (o .xls do Alterdata, o padrão de 10 colunas do Alterdata) */}
                  <div className="tarefas-barra-topo">
                    <span className="seletor-travado" aria-disabled="true" title="O período da tarefa (escolhido na Importação)"><span className="imp-mov-periodo">{inss.mostrando}</span></span>
                    {inss.sugestoes.length > 0 && (
                      <>
                        <span className="hint">Crédito</span>
                        <MenuDeConta valor={inss.contaInss} contas={inss.contas} onEscolher={inss.setContaInss} travado={inss.contaTravada} />
                        {inss.nomeDaContaInss && <span className="hint" title={inss.contaTravada ? 'Do balancete da empresa' : undefined}>{inss.nomeDaContaInss}</span>}
                        <span className="tarefas-barra-espaco" />
                        {inss.faltaContrapartida > 0 && <span className="hint">Falta a contrapartida de {inss.faltaContrapartida} {inss.faltaContrapartida === 1 ? 'lançamento' : 'lançamentos'}</span>}
                        <BotaoImportarNoAlterdata {...inss.importacao} disabled={!inss.podeExportar} motivo="Informe a conta do INSS a recolher e a contrapartida de cada lançamento" />
                        <button type="button" className="btn btn-primary" disabled={!inss.podeExportar} onClick={inss.baixarXls}
                          title={inss.podeExportar ? 'Baixar o .xls de importação do Alterdata com todos os lançamentos do período' : 'Informe a conta do INSS a recolher e a contrapartida de cada lançamento'}>
                          <Icone nome="download" />Importar no meu Sistema
                        </button>
                      </>
                    )}
                  </div>
                  {!inss.sugestoes.length ? <p className="hint">Nada a lançar: o razão bate com as guias.</p> : (
                    <div className="imp-mov">
                      <table className="table-compact">
                        <thead><tr><th>Mês</th><th>Débito</th><th className="num">Valor</th><th>Histórico</th></tr></thead>
                        <tbody>
                          {inss.sugestoes.map(s => (
                            <tr key={s.id}>
                              <td>{s.mes}</td>
                              {/* só o Débito (Vitor, 07/10/2026: sem Tipo e sem Crédito — o crédito é o INSS a recolher, a conta de cima):
                                  a contrapartida de cada lançamento; quando ela é o crédito (provisão a maior), o aviso embaixo */}
                              <td>
                                <MenuDeConta valor={s.contrapartida} contas={inss.contas} onEscolher={c => inss.escolherContrapartida(s.chave, c)} />
                                <span className="hint" style={{ display: 'block', marginTop: 2 }}>{s.nomeDaContrapartida}{s.lado === 'credito' ? ' · vai a crédito (o INSS a recolher a débito)' : ''}</span>
                              </td>
                              <td className="num">{s.valor}</td>
                              <td className="wrap">{s.historico}</td>
                            </tr>
                          ))}
                          <tr className="imp-mov-anterior"><td colSpan={2}>Total</td><td className="num">{inss.totalSugerido}</td><td /></tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                  {inss.pagamentosSemGuia.length > 0 && (
                    <p className="hint">Pagamentos no razão sem guia com o mesmo valor: {inss.pagamentosSemGuia.join(' · ')}</p>
                  )}
                </div>
              </FaixaQueAbre>
              {inss.fechamento && (
                <div className="imp-faixa">
                  <div className="imp-faixa-corpo imp-mov-caixa">
                    <p>
                      <b>Fechamento em {inss.fechamento.fim}:</b> o razão está em {inss.fechamento.razao}; com os lançamentos sugeridos, fica em {inss.fechamento.ajustado}.
                      O certo é {inss.fechamento.esperado} ({inss.temNaoPagas ? 'as guias não pagas e as pagas depois do período' : 'as guias pagas depois do período'}{inss.temEmAberto ? ' e os meses em aberto, sem o comprovante' : ''}).
                    </p>
                    {inss.fechamento.antes
                      ? <p className="hint">Sobram {inss.fechamento.antes} que vêm de antes de {inss.fechamento.inicio}: importe o razão desde o mês anterior para achar.</p>
                      : <p className="hint">Com os lançamentos sugeridos, o saldo fecha.</p>}
                  </div>
                </div>
              )}
            </>
          )}
        </div>}
        {fgts && (!so || so === 'fgts') && <RazaoDaFolha vm={fgts} dev={dev} />}
        {conferenciaFgts && (!so || so === 'fgts') && <FgtsDaEtapa vm={conferenciaFgts} />}
      </div>
      {(so === 'inss' ? !inss.temRazao && !inss.temGuias : !so && !inss.pronto && !inss.temRazao && !inss.temGuias && !salarios?.temRazao && !fgts?.temRazao) && (
        <div className="gh-blank">
          <Icone nome="checklist" />
          <h4>O que conferir</h4>
          {conferir && <ul className="executor-conferir">{conferir.map(x => <li key={x}>{x}</li>)}</ul>}
          <p>Importe nos ícones acima o razão de Salários a pagar e do FGTS a recolher (fica credor ou zera) e, para conferir o INSS, o razão do INSS a recolher e o PDF das guias pagas. {folha ? 'Só o FGTS é opcional.' : 'Todos são opcionais.'}</p>
        </div>
      )}
    </div>
  );
}
