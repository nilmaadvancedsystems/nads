// A página que a etapa "Importação" da Tarefas abre: por enquanto, só importar (a conferência saiu daqui).
// Em cima, à direita (como o "New issue" do GitHub): Pedir extrato (as contas bancárias se cadastram no Cadastro; antes havia o Adicionar banco ▾ aqui, que escolhia o banco e
// pede agência e conta). Depois, uma linha por conta da empresa:
//   ▸ setinha: abre o movimento do extrato (data, descrição, valor, entrou/saiu e o saldo acumulado);
//   logo, nome, agência e conta (o logo fica colorido quando o extrato está importado);
//   Extrato: importar à mão (vira o check verde) ou buscar no Drive (fica só o logo do Drive, colorido);
//     com o mouse em cima, vira × vermelho para excluir;
//   Razão: importar à mão (check verde / × para excluir);
//   à direita: "Não teve movimento" (trava a linha e vira "Desfazer"); com o extrato vindo do Drive, um
//     botãozinho de PDF (abre pelo link temporário). O movimento se vê pela setinha.
// Ao importar, um cartão por cima da tela com cada arquivo (lendo, a página do OCR, guardando) que vira o resultado no fim:
// some sozinho quando deu tudo certo; com erro ou aviso, fica até fechar (16/11/2026).
import { clientes as cl, creditor, demo, extrator as x, type conferencia, tarefas } from '@nads/core';
import { CancelarComProgresso, Alerta, baixarArquivo, BotaoFechar, classeDaJanela, destacarNaTela, Icone, LogoBanco, LogoDrive, LogoGmail, MensagemFlutuante, MenuSuspenso, preCarregarLogosDosApps, urlDoLogoBanco, urlDoLogoNilma, SoltarArquivos, useCarregando, type AbaDaEtapa } from '@nads/ui';
import { useAbasDaEtapa } from '../../../../telas/executor/etapas/contexto';
import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useDadosDeTesteNaTarefa, usePonteDaTarefa, useRequisitosParaATarefa, type OpcaoDeTeste } from '../../../../telas/executor/etapas/ponte';
import { useSessao } from '../../casca/sessao';
import { useImportacao, type Andamento, type ArquivoNoAndamento, type Mensagem } from '../importacao/useImportacao';
import { BotaoGoogle } from '../../../../../../comum/BotaoGoogle';
import { BotaoImportarNoAlterdata } from '../../../../../../comum/BotaoImportarNoAlterdata';
import { FaixaQueAbre } from '../../../../../../comum/FaixaQueAbre';
import { ImportacaoNaEtapa } from '../../../conferencia/ImportacaoNaEtapa';
import { implantarNotasFiscaisDeTeste, useImportadosDaConferencia } from '../../../conferencia/importadosNaEtapa';
import { JanelaHistoricoDePedidos, JanelaPedirExtratos } from './JanelaPedirExtratos';
import { useBancosOk } from './useBancosOk';
import { ConfirmarBancos } from './ConfirmarBancos';
import { ComprovantesDoBanco } from './ComprovantesNaImportacao';
import { useComprovantes } from './useComprovantes';
import { useDriveDaLinha } from './useDriveDaLinha';
import { JanelaBuscarNoEmail, useBuscarNoEmail } from './JanelaBuscarNoEmail';
import { useRecebidosPorEmail } from './useRecebidosPorEmail';
import { BotaoVer, type Puxado, chaveDoExtrato, esquecerPuxado, guardarPuxado, puxadosDe, useVersaoDosPuxados, abrirPuxado } from '../../../puxados';
import { usePedirExtratos } from './usePedirExtratos';
import { useEnviarVariosMeses } from './useEnviarVariosMeses';
import { JanelaVariosMeses } from './JanelaVariosMeses';
import { CANCELAR_LOTE_A_QUALQUER_HORA } from '../../../../../../comum/desenvolvimento';
import { modoDesenvolvedor } from '../../../../../../comum/modoDesenvolvedor';
import { roboDePcDoUsuario } from '../../../../dados/notasDoFiscal.firestore';
import { useNovidade } from '../../../../../../comum/novidades';
import { useColunaAjustavel } from '../../../../../../comum/GradeDosMeses';
import { ContabilNaImportacao } from '../../../../../../comum/ContabilNaImportacao';
import { BlocoDoRobo } from './BlocoDoRobo';
import { MarcaAlterdata } from '../../../conferencia/telas/importacao/partes/MarcaAlterdata';
import { NavegadorDoDrive } from './NavegadorDoDrive';
import { BarraDoRobo, ComRoboDoRazao, MenuDeImportar, type RoboDoImportar } from './BotaoVitorDoRazao';
import { useRazaoDoRobo } from './useRazaoDoRobo';
import { useListaAosPoucos } from '../../../../../../comum/useListaAosPoucos';
import { ROBO_NAS_ETAPAS, roboNasEtapas, useContabilDaEmpresa } from '../../../../../../comum/contabilDaEmpresa';
import { EscFecha } from '../../../../../../comum/EscFecha';

type Vm = ReturnType<typeof useImportacao>;
type Lado = { qtdArquivos: number; qtdLancamentos: number; lendo: boolean };

/** A dica do razão que ainda não pode subir: o extrato do mês vem antes (Vitor, 04/11/2026: "enquanto o PDF não for upado do mês,
 * não libera o botão de upar o razão"). */
const DICA_SEM_EXTRATO = 'Suba antes o extrato do mês';
/** O Bradesco no extrato normal, sem as aplicações e os resgates do Invest Fácil (Vitor, 09/12/2026): a célula fica laranja. */
const DICA_SEM_CONSOLIDADO = {
  bradesco: 'Extrato do Bradesco sem o consolidado: não traz as aplicações e os resgates (Invest Fácil). Puxe o Extrato Unificado do mês',
  // (28/12/2026, na 174: o outubro no extrato mensal, e cada Rende Fácil do razão como pendência)
  bb: 'Extrato mensal do Banco do Brasil: não traz as aplicações e os resgates do Rende Fácil. Puxe o de Consultas › Extrato de conta corrente',
};
const dicaSemAplicacoes = (qual: 'bradesco' | 'bb' | null) => (qual ? DICA_SEM_CONSOLIDADO[qual] : undefined);

/** Botão só de ícone de um lado (extrato ou razão): importar → check verde → (mouse em cima) × para excluir.
 *  semExtrato = o motivo de não poder importar ainda (o botão fica ofuscado, com essa dica); o check e o excluir seguem. */
function BotaoLado({ lado, titulo, aceitar, travado, semExtrato, onArquivos, onExcluir, robo }: {
  lado: Lado; titulo: string; aceitar: string; travado: boolean; semExtrato?: string;
  onArquivos: (fs: File[]) => void; onExcluir: () => void;
  /** o robô do PC do dono (o botão Vitor): o ⬆ vira o menu com "Importar do computador" e o robô (17/11/2026) */
  robo?: RoboDoImportar;
}) {
  const id = useId();
  if (lado.lendo) return <span className="icon-btn icon-btn-sm imp-btn" title="Importando…"><span className="btn-spinner" /></span>;
  if (lado.qtdArquivos) {
    return (
      <button type="button" className="icon-btn icon-btn-sm imp-btn imp-feito" onClick={onExcluir} disabled={travado}
        title={titulo + ': importado (' + lado.qtdLancamentos + ' lançamentos). Clique para excluir.'} aria-label={'Excluir ' + titulo.toLowerCase()}>
        <Icone nome="check" className="imp-feito-ok" /><Icone nome="x" className="imp-feito-x" />
      </button>
    );
  }
  // o botão desabilitado (não o rótulo): o rótulo tem pointer-events:none e não mostraria a dica
  if (semExtrato) {
    return (
      <button type="button" className="icon-btn icon-btn-sm imp-btn" disabled title={semExtrato} aria-label={'Importar ' + titulo.toLowerCase() + ': ' + semExtrato}>
        <Icone nome="upload" />
      </button>
    );
  }
  if (robo) return <MenuDeImportar titulo={titulo.toLowerCase()} aceitar={aceitar} travado={travado} onArquivos={onArquivos} robo={robo} />;
  return (
    <>
      <label htmlFor={id} className={'icon-btn icon-btn-sm imp-btn' + (travado ? ' is-locked' : '')} title={'Importar ' + titulo.toLowerCase()} aria-label={'Importar ' + titulo.toLowerCase()}>
        <Icone nome="upload" />
      </label>
      <input id={id} type="file" multiple accept={aceitar} className="sr-only" disabled={travado}
        onChange={ev => { const fs = Array.from(ev.target.files || []); ev.target.value = ''; onArquivos(fs); }} />
    </>
  );
}

/**
 * O extrato que veio do Drive (o logo colorido; com o mouse em cima, o ×): dois cliques abrem o arquivo do Drive (o PDF) para ver
 * (o link temporário); um clique exclui (pergunta antes). O clique espera um instante para saber se vem o segundo.
 */
function BotaoDoDrive({ arquivos, travado, rotulo, onExcluir, onVer }: {
  arquivos: readonly { id: string; nome: string }[]; travado: boolean; rotulo: string;
  onExcluir: () => void; onVer: (arquivo: { id: string; nome: string }) => void;
}) {
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (espera.current) clearTimeout(espera.current); }, []);
  return (
    <button type="button" className="icon-btn icon-btn-sm imp-btn imp-feito imp-feito-drive" disabled={travado}
      onClick={ev => {
        ev.stopPropagation();
        if (espera.current) clearTimeout(espera.current);
        espera.current = setTimeout(() => { espera.current = null; onExcluir(); }, 260);
      }}
      onDoubleClick={ev => {
        ev.stopPropagation();
        if (espera.current) { clearTimeout(espera.current); espera.current = null; }
        const a = arquivos[arquivos.length - 1];
        if (a) onVer(a);
      }}
      title={'Do Drive: ' + arquivos.map(a => a.nome).join(', ') + '. Dois cliques abrem o arquivo do Drive; um clique exclui.'} aria-label={'Extrato do Drive ' + rotulo + ': dois cliques abrem, um exclui'}>
      <span className="imp-feito-ok"><LogoDrive cor /></span><Icone nome="x" className="imp-feito-x" />
    </button>
  );
}

/**
 * As pendências do banco (o que corrigir no razão): uma faixa grudada embaixo da linha do banco, "Pendências  N ▾",
 * que abre a planilha — o dia, a situação, o lançamento (com o detalhe e a dica embaixo), banco, razão e diferença.
 */
/** O que o ⚡ da Tarefa implanta nesta tela (os extratos e o razão de teste do primeiro banco). */
const OPCOES_DE_TESTE: OpcaoDeTeste[] = [
  { id: 'extratos', rotulo: 'Extratos do período (1º mês com dia negativo)' },
  { id: 'bate', rotulo: 'Razão batendo' },
  { id: 'cheque', rotulo: 'Razão com o cheque especial' },
  { id: 'erros', rotulo: 'Razão com erros (para ver as pendências)' },
  // o balancete dinâmico de teste da empresa toda (a aba Balancete e razões; 16/10/2026)
  { id: 'dinamico-certo', rotulo: 'Balancete dinâmico de teste (tudo certo)' },
  { id: 'dinamico-erros', rotulo: 'Balancete dinâmico de teste (com pendências)' },
  // o arquivo para arrastar até a célula do mês (a novidade arrastar-no-mes; 16/11/2026)
  { id: 'ofx-para-arrastar', rotulo: 'Baixar um extrato OFX de teste (para arrastar até o mês)' },
  { id: 'apagar', rotulo: 'Excluir os dados de teste' },
];

function PendenciasDoBanco({ itens, onGerar, importar }: { itens: x.CorrecaoDoRazao[]; onGerar?: () => void; importar?: ReactNode }) {
  if (!itens.length) return null;
  const faltas = itens.filter(c => c.tipo === 'falta').length;
  const valor = (n: number | null) => (n == null ? '' : x.reaisBR(Math.abs(n)));
  return (
    <FaixaQueAbre titulo="Pendências" qtd={itens.length} aviso acoes={onGerar && faltas > 0 ? (
      // gerar os lançamentos do que falta no razão (Vitor, 13/10/2026): o .xls para o Alterdata, para analisar
      <>
        {importar}
        <button type="button" className="icon-btn icon-btn-sm imp-btn" onClick={onGerar}
          title={'Gerar os lançamentos do que está no banco e não no razão (' + faltas + '), no .xls do Alterdata'} aria-label="Gerar os lançamentos do que falta no razão">
          <Icone nome="download" />
        </button>
      </>
    ) : undefined}>
        <>
          <div className="table-wrap">
            <table className="table-compact imp-planilha">
              <thead><tr>
                <th>Data</th><th>Situação</th><th>Lançamento</th>
                <th className="num">Banco</th><th className="num">Razão</th><th className="num">Diferença</th>
              </tr></thead>
              <tbody>
                {itens.map((c, i) => {
                  // o lote quebrado: a linha do lote com os totais, cada lançamento numa linha embaixo e a dica no fim
                  const partes = c.partes || [];
                  // a dica só vira linha própria no lote quebrado; sem partes ela vai dentro da célula (Vitor, 13/10/2026:
                  // contar a linha a mais puxava a pendência seguinte para dentro desta)
                  const linhas = 1 + partes.length + (partes.length && c.dica ? 1 : 0);
                  return (
                    <Fragment key={i}>
                      <tr className={partes.length ? 'imp-planilha-grupo' : undefined}>
                        <td className="imp-planilha-dia" rowSpan={linhas}>{x.dataBR(c.data)}</td>
                        <td className="imp-planilha-sit" rowSpan={linhas} title={x.ROTULO_CORRECAO[c.tipo]}>{c.situacao}</td>
                        <td className="imp-planilha-lanc">
                          <b>{c.lancamento}</b>
                          {!partes.length && c.detalhe && <span className="hint">{c.detalhe}</span>}
                          {!partes.length && c.dica && <span className="hint imp-planilha-dica">{c.dica}</span>}
                        </td>
                        <td className="num"><b>{valor(c.noBanco)}</b></td>
                        <td className="num"><b>{valor(c.noRazao)}</b></td>
                        <td className={'num' + (c.diferenca ? ' ext-neg' : '')}>{c.diferenca ? (c.diferenca > 0 ? '+' : '−') + x.reaisBR(Math.abs(c.diferenca)) : ''}</td>
                      </tr>
                      {partes.map((p, j) => (
                        <tr key={j} className="imp-planilha-parte">
                          <td>{p.historico}</td>
                          <td className="num">{p.lado === 'banco' ? valor(p.valor) : ''}</td>
                          <td className="num">{p.lado === 'razao' ? valor(p.valor) : ''}</td>
                          <td />
                        </tr>
                      ))}
                      {partes.length > 0 && c.dica && (
                        <tr className="imp-planilha-parte"><td colSpan={4} className="imp-planilha-dica">{c.dica}</td></tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
    </FaixaQueAbre>
  );
}

type ColunaMov = 'data' | 'historico' | 'valor' | 'tipo' | 'saldo';
const COMPARAR_MOV: Record<ColunaMov, (a: x.LinhaDoMovimento, b: x.LinhaDoMovimento) => number> = {
  data: (a, b) => a.data.localeCompare(b.data),
  historico: (a, b) => a.historico.localeCompare(b.historico, 'pt-BR'),
  valor: (a, b) => Math.abs(a.valor) - Math.abs(b.valor),
  tipo: (a, b) => Number(b.valor > 0) - Number(a.valor > 0),
  saldo: (a, b) => a.saldo - b.saldo,
};
const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * O movimento do extrato da conta na competência (abre pela setinha): o saldo acumula os meses importados.
 * Ao lado da busca, o olho: o PDF do Drive do mês (link temporário, sem baixar). Grudado nele, o mês mostrado
 * ("Mostrando Janeiro/2026"). A linha do saldo anterior fica sempre em cima. Busca (data, descrição ou valor) e ordem por
 * coluna (clicar no título; clicar de novo inverte; a setinha só aparece depois do clique).
 */
function Movimento({ m, pdf, onPdf, competencia }: {
  m: x.MovimentoDoExtrato;
  /** o mês aberto ('aaaa-mm'): ao lado do olho, qual mês a tabela mostra */
  competencia: string;
  /** o extrato do mês veio do Drive: o olho ao lado da busca abre o PDF de lá */
  pdf?: { id: string; nome: string } | null; onPdf?: (arquivo: { id: string; nome: string }) => void;
}) {
  const [busca, setBusca] = useState('');
  const [ordem, setOrdem] = useState<{ coluna: ColunaMov; dir: 'asc' | 'desc' } | null>(null);
  const lista = useListaAosPoucos(m.linhas.length);
  if (!m.linhas.length) return <p className="hint imp-mov-vazio">Nenhum lançamento do extrato nesta competência.</p>;
  const q = semAcento(busca.trim());
  const achadas = q ? m.linhas.filter(l => semAcento([x.dataBR(l.data), l.historico, x.valorBR(Math.abs(l.valor)), x.valorBR(l.saldo)].join(' ')).includes(q)) : m.linhas;
  const linhas = ordem ? achadas.slice().sort((a, b) => (ordem.dir === 'asc' ? 1 : -1) * COMPARAR_MOV[ordem.coluna](a, b)) : achadas;
  // o total do que a busca achou: quantos, quanto entrou, quanto saiu e o saldo (negativo em vermelho, sem sinal)
  const entrou = achadas.filter(l => l.valor > 0).reduce((t, l) => t + l.valor, 0);
  const saiu = achadas.filter(l => l.valor < 0).reduce((t, l) => t - l.valor, 0);
  const saldoBusca = entrou - saiu;
  const ordenar = (c: ColunaMov) => setOrdem(o => (o?.coluna === c && o.dir === 'asc' ? { coluna: c, dir: 'desc' } : { coluna: c, dir: 'asc' }));
  const titulo = (c: ColunaMov, rotulo: string, num?: boolean) => (
    <th className={'th-sort' + (num ? ' num' : '')} onClick={() => ordenar(c)} title="Ordenar por esta coluna"
      aria-sort={ordem?.coluna === c ? (ordem.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
      {rotulo}{ordem?.coluna === c && <Icone nome="caretDown" className={'th-seta' + (ordem.dir === 'asc' ? ' cima' : '')} />}
    </th>
  );
  return (
    <div className="imp-mov-caixa">
      <div className="imp-mov-topo">
        <label className="busca-curta imp-mov-busca">
          <Icone nome="search" />
          <input type="text" placeholder="Buscar no extrato" aria-label="Buscar no extrato (data, descrição ou valor)" value={busca}
            onChange={e => setBusca(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setBusca(''); }} />
        </label>
        {pdf && onPdf && (
          <button type="button" className="icon-btn imp-mov-pdf" title={'Ver o PDF no Drive (link temporário, sem baixar): ' + pdf.nome} aria-label="Ver o PDF no Drive" onClick={() => onPdf(pdf)}>
            <Icone nome="olho" />
          </button>
        )}
        {/* grudado à direita do olho: o mês que a tabela mostra */}
        <span className="imp-mov-periodo" aria-live="polite">Mostrando {tarefas.rotuloCompetencia(competencia)}</span>
        {q && (
          <div className="imp-mov-total" aria-live="polite">
            <span><b>{achadas.length}</b> {achadas.length === 1 ? 'lançamento' : 'lançamentos'}</span>
            <span>Entrou <b className="ext-pos">{x.reaisBR(entrou)}</b></span>
            <span>Saiu <b className="ext-neg">{x.reaisBR(saiu)}</b></span>
            <span>Saldo <b className={saldoBusca < 0 ? 'ext-neg' : 'imp-mov-saldo'}>{x.reaisBR(Math.abs(saldoBusca))}</b></span>
          </div>
        )}
      </div>
    <div className="imp-mov">
      <table className="table-compact">
        <thead><tr>
          {titulo('data', 'Data')}{titulo('historico', 'Descrição')}{titulo('valor', 'Valor', true)}
          {titulo('tipo', 'Entrou/Saiu')}{titulo('saldo', 'Saldo atual', true)}
        </tr></thead>
        <tbody>
          <tr className="imp-mov-anterior">
            <td colSpan={4}>Saldo anterior <span className="hint">{m.mesesAntes ? '(dos meses já importados)' : m.abertura != null ? '(do extrato)' : '(o extrato não trouxe)'}</span></td>
            <td className="num">{x.reaisBR(m.saldoAnterior)}</td>
          </tr>
          {!linhas.length && <tr><td colSpan={5} className="hint">Nada com essa busca.</td></tr>}
          {linhas.slice(0, lista.quantas).map((l, i) => (
            <tr key={i}>
              <td style={{ whiteSpace: 'nowrap' }}>{x.dataBR(l.data)}</td>
              <td className="wrap">{l.historico}</td>
              <td className="num">{x.reaisBR(Math.abs(l.valor))}</td>
              <td><span className={l.valor > 0 ? 'ext-pos' : 'ext-neg'}>{l.valor > 0 ? 'Entrou' : 'Saiu'}</span></td>
              <td className={'num' + (l.saldo < 0 ? ' ext-neg' : '')}>{x.reaisBR(l.saldo)}</td>
            </tr>
          ))}
          {lista.quantas < linhas.length && <tr ref={lista.fim}><td colSpan={5} className="hint">Carregando mais…</td></tr>}
        </tbody>
      </table>
    </div>
    </div>
  );
}

/** O que já entrou do banco, no meio da linha: "Extrato: 12 lançamentos", "Razão: 13 lançamentos" (só o que foi importado). */
function resumo(b: Vm['bancos'][number]): string[] {
  const parte = (nome: string, l: Lado) => (l.qtdArquivos ? nome + ': ' + l.qtdLancamentos + (l.qtdLancamentos === 1 ? ' lançamento' : ' lançamentos') : '');
  return [parte('Extrato', b.extrato), parte('Razão', b.razao)].filter(Boolean);
}

/**
 * A Etapa com vários meses, embaixo de cada banco: uma tabela só (Vitor, 02/10/2026: "tá muito feio") — os meses em
 * cima (clicar abre o mês), Extrato e Razão nas linhas, um ícone por mês: ✓ importado (× para excluir), o Drive
 * colorido quando veio de lá, "s/ mov." quando o mês não teve movimento. Faltando o extrato, só o ícone de importar,
 * que abre as opções (do computador, do Drive, sem movimento); faltando o razão, o ícone abre a escolha do arquivo.
 */
/** O extrato subindo para o Drive (Vitor, 19/10/2026): o logo do Drive com a rodinha, à esquerda do check, até o robô gravar. */
function SubindoAoDrive() {
  return (
    // do tamanho dos outros botões da grade, com a rodinha pequena no canto (Vitor, 19/10/2026: "tá meio desproporcional")
    <span className="icon-btn icon-btn-sm imp-btn imp-subindo" title="Arquivando no Drive… (quando o robô salvar, vira o ícone do Drive com o olhinho)" aria-label="Arquivando no Drive">
      <LogoDrive /><span className="btn-spinner" />
    </span>
  );
}

/** O extrato sem movimento no Drive (Vitor, 09/11/2026: "faltou o feedback se tá upado no drive, mesmo que sem movimento"): o Drive girando enquanto o robô grava; gravado, o logo do Drive. */
function DriveDoSemMovimento({ subindo, arquivo }: { subindo: boolean; arquivo: { nome: string } | null }) {
  if (subindo) return <SubindoAoDrive />;
  if (!arquivo) return null;
  return <span className="icon-btn icon-btn-sm imp-btn imp-drive" title={'Arquivado no Drive: ' + arquivo.nome} aria-label="Arquivado no Drive"><LogoDrive cor /></span>;
}

function MesesDoBanco({ meses, competencia, soltar, buscandoMes, travado, aceitarExtrato, aceitarRazao, onMes, onArquivos, onExcluir, onDrive, onSelecionar, onEmail, onVer, onVerImportado, onSemMovimento, naTarefa, puxados, subindo, semMovimentoDoDrive , roboDoRazao}: {
  meses: ReturnType<Vm['mesesDoBanco']>;
  /** o mês que o "Todos pelo Drive" está buscando agora: a célula do extrato gira */
  buscandoMes?: string | null;
  /** o extrato arrastado até a célula do mês entra nele (a novidade arrastar-no-mes; Vitor, 16/11/2026: "Da a opção de arrastar, até o campo do mes, o extrato tbm") */
  soltar?: boolean;
  competencia: string; travado: boolean; aceitarExtrato: string; aceitarRazao: string; naTarefa: boolean;
  onMes: (m: string) => void; onArquivos: (lado: 'banco' | 'sistema', fs: File[], mes: string) => void; onExcluir: (lado: 'banco' | 'sistema', mes: string) => void;
  onDrive: (mes: string) => void; onSelecionar?: (mes: string) => void; onEmail?: (mes: string) => void; onVer: (arquivo: { id: string; nome: string }) => void; onSemMovimento: (mes: string, marcado: boolean) => void;
  /** o olhinho do mês importado sem o Drive ligado: o arquivo (do computador nesta aba, ou o do Drive) ou os lançamentos;
   *  semMovimento = o olhinho do "s/ mov." sem o arquivo à mão */
  onVerImportado: (lado: 'banco' | 'sistema', mes: string, semMovimento?: boolean) => void;
  /** o que veio do e-mail no mês (o olhinho; puxados.tsx) */
  puxados: (mes: string) => Puxado[];
  /** o extrato do mês está subindo para o Drive */
  subindo: (mes: string) => boolean;
  /** o arquivo do Drive do mês sem movimento (o olhinho do "s/ mov.") */
  semMovimentoDoDrive: (mes: string) => { id: string; nome: string } | null;
  /** o robô do PC do dono no ⬆ do razão de cada mês (Vitor, 17/11/2026: "coloca o vitor so no mes individual tbm") */
  roboDoRazao?: { codigo: number | null; empresa: string; conta: string; importar: (f: File) => unknown };
}) {
  const grade = useColunaAjustavel('importacao', '96px', meses.length);
  const celula = (m: ReturnType<Vm['mesesDoBanco']>[number], lado: 'banco' | 'sistema', n: number) => {
    const info = lado === 'banco' ? m.ladoExtrato : m.ladoRazao;
    const trava = travado || m.semMovimento;
    if (m.semMovimento) {
      // o olhinho ao lado (Vitor, 19/10/2026: "para ver se é isso mesmo"): o extrato do Drive, ou o que veio do e-mail. O mês
      // marcado à mão não tem olho (Vitor, 11/11/2026: "sem movimento marcado manualmente, é proibido ter o olho"; antes, 21/10:
      // "todos os s/ mov. tem que ter o olhinho")
      const doDrive = lado === 'banco' ? semMovimentoDoDrive(m.mes) : null;
      const doEmail = lado === 'banco' && !doDrive ? puxados(m.mes) : [];
      const olho = lado === 'sistema' ? null // o razão não tem o olhinho (Vitor, 06/11/2026: "o razão não precisa do olho")
        : doDrive ? <BotaoVer titulo={'Ver o extrato sem movimento: ' + doDrive.nome} onVer={() => onVer(doDrive)} />
        : doEmail.length > 0 ? <BotaoVer titulo={'Ver o extrato sem movimento: ' + doEmail.map(p => p.nome).join(', ')} onVer={() => doEmail.forEach(abrirPuxado)} />
        : null;
      const pilula = <button type="button" className="imp-mes-sem" disabled={travado || !naTarefa} onClick={() => onSemMovimento(m.mes, false)} title="Não teve movimento — clique para desfazer">s/ mov.</button>;
      if (!olho && !(lado === 'banco' && subindo(m.mes))) return pilula;
      // o Drive e o olhinho em cima, o "s/ mov." embaixo: na mesma linha não cabiam na coluna do mês e o olhinho ficava coberto
      // pelo mês do lado (Vitor, 14/12/2026: "os sem movimento tbm tem que ter o olho pra eu ver")
      return (
        <div className="imp-mes-semver">
          <span><DriveDoSemMovimento subindo={subindo(m.mes)} arquivo={doDrive} />{olho}</span>
          {pilula}
        </div>
      );
    }
    if (info.lendo || (lado === 'banco' && buscandoMes === m.mes)) return <span className="icon-btn icon-btn-sm imp-btn" title={'Buscando o extrato de ' + m.rotulo + ' no Drive'}><span className="btn-spinner" /></span>;
    // só a ponta de um PDF de outro mês (o "10-2026.pdf" com os primeiros dias de novembro): o mês não fecha, e o menu de importar
    // fica ao lado para trazer o do mês sem excluir o outro (17/12/2026)
    const faltaODoMes = lado === 'banco' && info.qtdArquivos > 0 && !m.extrato
      ? <FaltaExtratoDoMes rotulo={m.rotulo} aceitar={aceitarExtrato} travado={trava} naTarefa={naTarefa} direita={n >= meses.length / 2}
          onArquivos={fs => onArquivos(lado, fs, m.mes)} onDrive={() => onDrive(m.mes)} onSelecionar={onSelecionar ? () => onSelecionar(m.mes) : undefined} onEmail={onEmail ? () => onEmail(m.mes) : undefined} onSemMovimento={() => onSemMovimento(m.mes, true)} />
      : null;
    // veio do Drive: o olhinho ao lado abre o PDF de lá (Vitor, 14/10/2026)
    if (lado === 'banco' && info.doDrive.length) {
      const ultimo = info.doDrive[info.doDrive.length - 1];
      return <><BotaoDoDrive arquivos={info.doDrive} travado={trava} rotulo={'de ' + m.rotulo} onExcluir={() => onExcluir(lado, m.mes)} onVer={onVer} />{faltaODoMes || <BotaoVer titulo={'Ver o que foi puxado do Drive: ' + ultimo.nome} onVer={() => onVer(ultimo)} />}</>;
    }
    if (lado === 'banco' && !info.qtdArquivos) {
      return <FaltaExtratoDoMes rotulo={m.rotulo} aceitar={aceitarExtrato} travado={trava} naTarefa={naTarefa} direita={n >= meses.length / 2}
        onArquivos={fs => onArquivos(lado, fs, m.mes)} onDrive={() => onDrive(m.mes)} onSelecionar={onSelecionar ? () => onSelecionar(m.mes) : undefined} onEmail={onEmail ? () => onEmail(m.mes) : undefined} onSemMovimento={() => onSemMovimento(m.mes, true)} />;
    }
    // o olhinho em todo mês importado (Vitor, 19/10/2026: "deixa eu visualizar o importado, não somente deixe o check"): o
    // arquivo que veio do e-mail ou do computador (só nesta aba); senão, onVerImportado (o do Drive, ou os lançamentos)
    const nomeLado = lado === 'banco' ? 'extrato' : 'razão';
    // o razão do mês só sobe com o extrato dele (do computador, do e-mail ou do Drive)
    const semExtrato = lado === 'sistema' && !m.extrato && !m.ladoExtrato.doDrive.length ? DICA_SEM_EXTRATO : undefined;
    // subindo para o Drive, só o Drive, sem o check (Vitor, 12/11/2026: "tira o certinho e deixa só o ícone do drive")
    if (lado === 'banco' && subindo(m.mes)) {
      return <><SubindoAoDrive />{info.qtdArquivos > 0 && <BotaoVer titulo={'Ver o ' + nomeLado + ' importado de ' + m.rotulo} onVer={() => onVerImportado(lado, m.mes)} />}</>;
    }
    if (lado === 'sistema' && roboDoRazao && !info.qtdArquivos) {
      return (
        <ComRoboDoRazao codigo={roboDoRazao.codigo} empresa={roboDoRazao.empresa} conta={roboDoRazao.conta} meses={[m.mes]} importar={roboDoRazao.importar}>
          {robo => <BotaoLado lado={info} titulo={'Razão de ' + m.rotulo} aceitar={aceitarRazao} travado={trava} semExtrato={semExtrato} robo={robo}
            onArquivos={fs => onArquivos(lado, fs, m.mes)} onExcluir={() => onExcluir(lado, m.mes)} />}
        </ComRoboDoRazao>
      );
    }
    return <><BotaoLado lado={info} titulo={(lado === 'banco' ? 'Extrato' : 'Razão') + ' de ' + m.rotulo} aceitar={lado === 'banco' ? aceitarExtrato : aceitarRazao} travado={trava} semExtrato={semExtrato}
      onArquivos={fs => onArquivos(lado, fs, m.mes)} onExcluir={() => onExcluir(lado, m.mes)} />
      {faltaODoMes || (lado === 'banco' && info.qtdArquivos > 0 && <BotaoVer titulo={'Ver o ' + nomeLado + ' importado de ' + m.rotulo} onVer={() => onVerImportado(lado, m.mes)} />)}</>;
  };
  return (
    <div className="imp-periodo-linha">
      <table className="imp-meses" style={grade.tabela}>
        <colgroup><col style={{ width: grade.largura }} /></colgroup>
        <thead>
          <tr>
            <th scope="col"><span className="sr-only">Mês</span>{grade.alca}</th>
            {meses.map(m => (
              <th key={m.mes} scope="col" className={m.mes === competencia ? 'atual' : undefined}>
                <button type="button" className="imp-meses-mes" aria-current={m.mes === competencia ? 'true' : undefined} onClick={() => onMes(m.mes)} title={'Abrir ' + m.rotulo}>{m.rotulo}</button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr><th scope="row">Extrato</th>{meses.map((m, n) => (
            <td key={m.mes} className={[m.mes === competencia ? 'atual' : '', m.semConsolidado && !m.semMovimento ? 'imp-mes-sem-consolidado' : ''].filter(Boolean).join(' ') || undefined}
              title={m.semMovimento ? undefined : dicaSemAplicacoes(m.semConsolidado)}>
              {/* o mês sem movimento não recebe: desmarca primeiro */}
              {soltar && !travado && !m.semMovimento
                ? <SoltarArquivos multiplo aceitar={aceitarExtrato} className="imp-mes-soltar" onArquivos={fs => onArquivos('banco', fs, m.mes)}>{celula(m, 'banco', n)}</SoltarArquivos>
                : celula(m, 'banco', n)}
            </td>
          ))}</tr>
          <tr><th scope="row">Razão</th>{meses.map((m, n) => <td key={m.mes} className={m.mes === competencia ? 'atual' : undefined}>{celula(m, 'sistema', n)}</td>)}</tr>
        </tbody>
      </table>
    </div>
  );
}

/** O extrato que falta num mês: só o ícone de importar; clicou, as opções (do computador, do Drive, sem movimento). */
function FaltaExtratoDoMes({ rotulo, aceitar, travado, naTarefa, direita, onArquivos, onDrive, onSelecionar, onEmail, onSemMovimento }: {
  rotulo: string; aceitar: string; travado: boolean; naTarefa: boolean; direita: boolean;
  onArquivos: (fs: File[]) => void; onDrive: () => void; onSelecionar?: () => void; onEmail?: () => void; onSemMovimento: () => void;
}) {
  const arquivo = useRef<HTMLInputElement>(null);
  if (travado) return <span className="icon-btn icon-btn-sm imp-btn is-locked" aria-disabled="true" title={'Extrato de ' + rotulo}><Icone nome="upload" /></span>;
  return (
    <>
      <MenuSuspenso rotulo="" icone="upload" className="gh-topo-btn gh-topo-menu imp-mes-menu" direita={direita} dica={'Importar o extrato de ' + rotulo}
        conteudo={fechar => (
          <>
            <button type="button" className="popover-item" role="menuitem" onClick={() => { fechar(); arquivo.current?.click(); }}>
              <Icone nome="upload" /><span className="popover-texto">Importar do computador</span>
            </button>
            <button type="button" className="popover-item" role="menuitem" onClick={() => { fechar(); onDrive(); }}>
              <LogoDrive cor /><span className="popover-texto">Buscar no Drive</span>
            </button>
            {/* a pessoa escolhe o arquivo do mês na pasta da empresa (Vitor, 17/11/2026) */}
            {onSelecionar && (
              <button type="button" className="popover-item" role="menuitem" onClick={() => { fechar(); onSelecionar(); }}>
                <LogoDrive cor /><span className="popover-texto">Selecionar no Drive</span>
              </button>
            )}
            {/* o extrato que chegou por e-mail (Vitor, 13/10/2026): os filtros e o Buscar ficam na janela */}
            {onEmail && (
              <button type="button" className="popover-item" role="menuitem" onClick={() => { fechar(); onEmail(); }}>
                <LogoGmail /><span className="popover-texto">Buscar no e-mail</span>
              </button>
            )}
            {naTarefa && (
              <button type="button" className="popover-item" role="menuitem" onClick={() => { fechar(); onSemMovimento(); }}>
                <Icone nome="x" /><span className="popover-texto">Não teve movimento</span>
              </button>
            )}
          </>
        )} />
      <input ref={arquivo} type="file" multiple accept={aceitar} className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={ev => { const fs = Array.from(ev.target.files || []); ev.target.value = ''; onArquivos(fs); }} />
    </>
  );
}

/** "Remover todos" (vários meses): com todos os meses importados, exclui o lado do banco no período (pergunta antes). */
function RemoverTodos({ titulo, travado, onRemover }: { titulo: string; travado: boolean; onRemover: () => void }) {
  return (
    <button type="button" className="btn btn-outline imp-todos" disabled={travado} onClick={onRemover}
      title={'Todos os meses importados. Excluir ' + titulo + ' de todos os meses'}>
      <Icone nome="x" />Excluir todos
    </button>
  );
}

/**
 * Importar o razão de todos os meses (vários meses): só o ícone (Vitor, 02/10/2026). Clicou, escolhe os arquivos (normalmente
 * o razão do período inteiro, de uma vez); o sistema vê de que mês é cada lançamento, e os meses que não vieram ficam
 * vazios embaixo, para importar um a um.
 */
function ImportarTodos({ titulo, aceitar, travado, onArquivos, restantes, onRemover, semExtrato, robo }: { titulo: string; aceitar: string; travado: boolean; onArquivos: (fs: File[]) => void; restantes?: boolean; onRemover?: () => void;
  /** o motivo de não poder importar (algum mês que falta ainda não tem o extrato): o importar fica ofuscado; remover segue */
  semExtrato?: string;
  /** o robô do PC do dono (o botão Vitor) no menu do ⬆ (17/11/2026) */
  robo?: RoboDoImportar }) {
  const id = useId();
  const arquivo = useRef<HTMLInputElement>(null);
  // com o robô rodando: o andamento e o Cancelar, como no MenuDeImportar
  if (robo?.andando) return <BarraDoRobo robo={robo} titulo={titulo} />;
  // algum mês já tem (Vitor, 02/10/2026): o ícone abre as opções — importar os restantes ou remover todos
  if (restantes && onRemover && !travado) {
    return (
      <>
        <MenuSuspenso rotulo="" icone="upload" className="gh-topo-btn gh-topo-menu" direita dica={'Importar ' + titulo + ' dos meses que faltam, ou excluir todos'}
          conteudo={fechar => (
            <>
              <button type="button" className="popover-item" role="menuitem" disabled={!!semExtrato} title={semExtrato} onClick={() => { fechar(); arquivo.current?.click(); }}>
                <Icone nome="upload" /><span className="popover-texto">Importar os restantes do computador</span>
              </button>
              {robo && (
                <button type="button" className="popover-item" role="menuitem" disabled={!!semExtrato} title={semExtrato || robo.titulo} onClick={() => { fechar(); robo.pedir(); }}>
                  <MarcaAlterdata /><span className="popover-texto">{robo.rotulo}</span>
                </button>
              )}
              <hr className="popover-sep" />
              <button type="button" className="popover-item perigo" role="menuitem" onClick={() => { fechar(); onRemover(); }}>
                <Icone nome="x" /><span className="popover-texto">Excluir todos</span>
              </button>
            </>
          )} />
        <input ref={arquivo} type="file" multiple accept={aceitar} className="sr-only" tabIndex={-1} aria-hidden="true"
          onChange={ev => { const fs = Array.from(ev.target.files || []); ev.target.value = ''; onArquivos(fs); }} />
      </>
    );
  }
  if (robo && !semExtrato) return <MenuDeImportar titulo={titulo} aceitar={aceitar} travado={travado} onArquivos={onArquivos} robo={robo} grande />;
  // sem o extrato de algum mês que falta: o botão ofuscado, com o motivo (o rótulo teria pointer-events: none)
  if (semExtrato && !travado) {
    return (
      <button type="button" className="icon-btn imp-btn" disabled title={semExtrato} aria-label={'Importar ' + titulo + ': ' + semExtrato}>
        <Icone nome="upload" />
      </button>
    );
  }
  return (
    <>
      <label htmlFor={id} className={'icon-btn' + (travado ? ' is-locked' : '')} title={(restantes ? 'Importar ' + titulo + ' dos meses que faltam' : 'Importar ' + titulo + ' de todos os meses de uma vez') + ' (cada lançamento cai no seu mês)'}
        aria-label={restantes ? 'Importar ' + titulo + ' dos meses que faltam' : 'Importar ' + titulo + ' de todos os meses'}>
        <Icone nome="upload" />
      </label>
      <input id={id} type="file" multiple accept={aceitar} className="sr-only" disabled={travado}
        onChange={ev => { const fs = Array.from(ev.target.files || []); ev.target.value = ''; onArquivos(fs); }} />
    </>
  );
}

/**
 * Importar o extrato de todos os meses (vários meses): só o ícone, e ao clicar as duas opções (Vitor, 02/10/2026):
 * do computador (vários arquivos; cada lançamento cai no seu mês) ou do Drive (os meses que faltam).
 */
function ImportarExtratoTodos({ aceitar, travado, restantes, onArquivos, onDrive, onVarios, onRemover }: { aceitar: string; travado: boolean; restantes: boolean; onArquivos: (fs: File[]) => void; onDrive: () => void; onVarios: () => void; onRemover?: () => void }) {
  const arquivo = useRef<HTMLInputElement>(null);
  return (
    <>
      <MenuSuspenso rotulo="" icone="upload" className="gh-topo-btn gh-topo-menu" direita
        dica={restantes ? 'Importar o extrato dos meses que faltam' : 'Importar o extrato de todos os meses'}
        conteudo={fechar => (
          <>
            <button type="button" className="popover-item" role="menuitem" disabled={travado} onClick={() => { fechar(); arquivo.current?.click(); }}>
              <Icone nome="upload" /><span className="popover-texto">{restantes ? 'Importar os restantes do computador' : 'Importar do computador'}</span>
            </button>
            {/* vários arquivos, cada um no seu mês, vendo antes arquivo → mês (Vitor, 12/11/2026) */}
            <button type="button" className="popover-item" role="menuitem" disabled={travado} onClick={() => { fechar(); onVarios(); }}>
              <Icone nome="fileUp" /><span className="popover-texto">Enviar vários meses</span>
            </button>
            <button type="button" className="popover-item" role="menuitem" disabled={travado} onClick={() => { fechar(); onDrive(); }}>
              <LogoDrive cor /><span className="popover-texto">{restantes ? 'Adicionar restantes do Drive' : 'Todos pelo Drive'}</span>
            </button>
            {restantes && onRemover && (
              <>
                <hr className="popover-sep" />
                <button type="button" className="popover-item perigo" role="menuitem" disabled={travado} onClick={() => { fechar(); onRemover(); }}>
                  <Icone nome="x" /><span className="popover-texto">Excluir todos</span>
                </button>
              </>
            )}
          </>
        )} />
      <input ref={arquivo} type="file" multiple accept={aceitar} className="sr-only" disabled={travado} tabIndex={-1} aria-hidden="true"
        onChange={ev => { const fs = Array.from(ev.target.files || []); ev.target.value = ''; onArquivos(fs); }} />
    </>
  );
}

/**
 * O seletor de competência, com duas abas (como o "Code ▾" do GitHub: Local | Codespaces):
 *   Competência — os meses (a partir de 01/2026); nos vários meses, só os do período (cada um abre o seu aqui);
 *   Vários meses — (dentro da Tarefas) de / até (MM/AAAA) e Iniciar: a empresa abre nos meses juntos e fica neles
 *   (prometido); no período, os meses e "Encerrar", que só funciona com todos os meses 100% concluídos.
 */
function SeletorDeCompetencia({ vm, naTarefa, trocar, periodoDaTarefa, encerrar }: {
  vm: ReturnType<typeof useImportacao>;
  naTarefa: boolean;
  trocar: (c: string) => void;
  periodoDaTarefa: { meses: string[]; concluido: boolean } | null;
  encerrar: () => void;
}) {
  const periodo = vm.periodo.length > 1 ? vm.periodo : [];
  const mmaaaa = tarefas.rotuloNumericoCompetencia;
  const [aba, setAba] = useState<'mes' | 'varios'>('mes');
  const cs = vm.competencias.map(c => c.valor);
  const [de, setDe] = useState(cs[Math.min(2, cs.length - 1)] || vm.competencia);
  const [ate, setAte] = useState(cs[0] || vm.competencia);
  const qtd = tarefas.competenciasDoPeriodo(tarefas.rotaDoPeriodo(de, ate)).length;
  const rotulo = periodo.length
    // sem a quantidade de meses (Vitor, 02/10/2026): só o período
    ? <>{mmaaaa(periodo[0])} a {mmaaaa(periodo[periodo.length - 1])}</>
    : vm.rotuloCompetencia;
  const lista = periodo.length ? periodo.map(c => ({ valor: c, rotulo: tarefas.rotuloCompetencia(c) })) : vm.competencias;
  const concluido = !!periodoDaTarefa?.concluido;
  return (
    <MenuSuspenso icone="calendar" rotulo={rotulo} largura={300}
      dica={periodo.length ? 'Em lote: ' + periodo.map(mmaaaa).join(', ') : 'Trocar a competência'}
      className={'btn btn-primary' + (periodo.length ? ' imp-periodo-ativo' : '')}
      conteudo={fechar => (
        <div className="comp-pop">
          {naTarefa && (
            <div className="iniciar-abas comp-abas" role="tablist">
              <button type="button" role="tab" className="iniciar-aba" aria-selected={aba === 'mes'} onClick={() => setAba('mes')}>Competência</button>
              <button type="button" role="tab" className="iniciar-aba" aria-selected={aba === 'varios'} onClick={() => setAba('varios')}>
                Em Lote{periodo.length > 0 && <span className="imp-periodo-qtd">{periodo.length}</span>}
              </button>
            </div>
          )}
          {aba === 'mes' || !naTarefa ? (
            <div className="comp-lista">
              {lista.map(c => (
                <button key={c.valor} type="button" className="popover-item" role="menuitem"
                  onClick={() => { fechar(); if (periodo.length || !naTarefa) vm.setCompetencia(c.valor); else trocar(c.valor); }}>
                  <span className="popover-marca">{c.valor === vm.competencia && <Icone nome="check" />}</span>
                  <span className="popover-texto">{c.rotulo}</span>
                </button>
              ))}
            </div>
          ) : periodo.length ? (
            <div className="comp-varios">
              <p className="comp-varios-texto">A empresa está nos meses <b>{mmaaaa(periodo[0])} a {mmaaaa(periodo[periodo.length - 1])}</b> ({periodo.length} meses).</p>
              <div className="imp-mes-chips">{periodo.map(m => <span key={m} className="imp-mes-chip">{mmaaaa(m)}</span>)}</div>
              {concluido
                ? <p className="comp-varios-texto ok"><Icone nome="checkCircle" />Todos os meses concluídos: já dá para cancelar a função.</p>
                : CANCELAR_LOTE_A_QUALQUER_HORA
                  ? <p className="hint">Em desenvolvimento: dá para cancelar mesmo sem os meses concluídos. O que já foi feito em cada mês continua.</p>
                  : <p className="hint">Para cancelar a função, os {periodo.length} meses precisam estar 100% concluídos (todas as etapas). Até lá, a empresa abre sempre nesses meses.</p>}
              <button type="button" className="btn btn-primary comp-varios-botao" disabled={!concluido && !CANCELAR_LOTE_A_QUALQUER_HORA} onClick={() => { fechar(); encerrar(); }}>Cancelar função</button>
            </div>
          ) : (
            <div className="comp-varios">
              <p className="hint">A empresa abre nesses meses juntos e fica neles até todos estarem concluídos.</p>
              <div className="varios-de-ate">
                <label>De
                  <select value={de} onChange={e => setDe(e.target.value)}>
                    {vm.competencias.map(c => <option key={c.valor} value={c.valor}>{mmaaaa(c.valor)}</option>)}
                  </select>
                </label>
                <label>Até
                  <select value={ate} onChange={e => setAte(e.target.value)}>
                    {vm.competencias.map(c => <option key={c.valor} value={c.valor}>{mmaaaa(c.valor)}</option>)}
                  </select>
                </label>
              </div>
              <button type="button" className="btn btn-primary comp-varios-botao" disabled={qtd < 2} onClick={() => { fechar(); trocar(tarefas.rotaDoPeriodo(de, ate)); }}>
                {qtd > 1 ? 'Iniciar ' + qtd + ' meses' : 'Escolha dois meses ou mais'}
              </button>
            </div>
          )}
        </div>
      )} />
  );
}

/**
 * As abas da Importação (Vitor, 30/09/2026: "separe em menu superior"): os bancos (extrato e razão) e, da
 * Conferência, as notas e os serviços. Dentro da Tarefas, ficam no cabeçalho dela, por cima do checklist; aberta
 * sozinha, em cima da página. O balancete foi para a Conferência fiscal, o primeiro passo dela (Vitor, 13/10/2026).
 */
type AbaImportacao = 'bancos' | 'contabil' | conferencia.PaginaImportacao;
const ABAS_DA_IMPORTACAO: { id: AbaImportacao; rotulo: string; icone: AbaDaEtapa['icone'] }[] = [
  { id: 'bancos', rotulo: 'Bancos', icone: 'landmark' },
  // o balancete dinâmico (o primeiro passo: monta a Tarefa) e os razões das contas de uma vez (Vitor, 16/10/2026)
  { id: 'contabil', rotulo: 'Balancete e razões', icone: 'scale' },
  // o balancete normal pelo robô do PC do Vitor (17/11/2026: testado no modo desenvolvedor, "pode publicar pra todos"): a aba só
  // para quem tem o robô no PC (o botão Vitor); os outros importam o balancete na Conferência fiscal
  { id: 'balancete', rotulo: 'Balancete', icone: 'landmark' },
  { id: 'entradas', rotulo: 'Entradas', icone: 'arrowDown' },
  { id: 'saidas', rotulo: 'Saídas', icone: 'arrowUp' },
  { id: 'tomados', rotulo: 'Tomados', icone: 'fileDown' },
  { id: 'prestados', rotulo: 'Prestados', icone: 'fileUp' },
];

/** A aba Balancete e razões saiu da Importação (Vitor, 10/11/2026: "remove isso daqui"); o que já foi importado continua valendo nas etapas. Para voltar, é só pôr true. */
const BALANCETE_NA_IMPORTACAO: boolean = false;

/** As abas da Importação no Alterdata do Fiscal (?etapa=fiscal): só as notas, sem os bancos e o balancete. */
const ABAS_DAS_NOTAS: AbaImportacao[] = ['entradas', 'saidas', 'tomados', 'prestados'];

export function TarefaExtratos() {
  const vm = useImportacao();
  // o ⚡ do modo desenvolvedor na Tarefa (Vitor, 06/10/2026): os dados de teste de cada tela que importa
  const ehTeste = vm.ehEmpresaDeTeste || modoDesenvolvedor();
  const primeiroBanco = vm.bancos[0]?.id;
  // na Importação do Fiscal (?etapa=fiscal), o ⚡ põe as notas de teste do Fiscal (Vitor, 06/10/2026: "para os parâmetros do fiscal")
  useDadosDeTesteNaTarefa(!ehTeste ? [] : vm.etapaFiscal ? [...demo.OPCOES_FISCAIS_DE_TESTE] : primeiroBanco ? OPCOES_DE_TESTE : [], tipo => {
    if (vm.etapaFiscal) { implantarNotasFiscaisDeTeste(s.nome, vm.periodo.length > 1 ? vm.periodo : [vm.competencia], tipo); return; }
    if (tipo === 'apagar') { vm.apagarDadosDeTeste(); return; }
    if (tipo === 'ofx-para-arrastar') { const m = mesesDaEtapa[0]; baixarArquivo(demo.ofxDeTeste([m]), 'TESTE extrato ' + m + '.ofx', 'text/plain'); return; }
    if (tipo === 'dinamico-certo' || tipo === 'dinamico-erros') { contabil.usarDinamico('TESTE balancete dinâmico.xls', cl.dinamicoCompletoDeTeste(mesesDaEtapa, tipo === 'dinamico-erros')); return; }
    if (primeiroBanco && (tipo === 'extratos' || tipo === 'bate' || tipo === 'cheque' || tipo === 'erros')) void vm.implantarDadosDeTeste(primeiroBanco, tipo);
  });
  const s = useSessao();
  // o "Resolver" da Tarefas: vai até o banco (abre a linha) ou a aba da importação e destaca
  const ponte = usePonteDaTarefa(vm.competencia, alvo => {
    if (alvo.startsWith('banco:')) {
      const id = alvo.slice(6);
      setAba('bancos');
      setRecolhidas(v => v.filter(a => a !== id));
      setAbertas(v => (v.includes(id) ? v : [...v, id]));
      void destacarNaTela('[data-banco="' + CSS.escape(id) + '"]');
    } else if (alvo.startsWith('aba:')) {
      const id = alvo.slice(4);
      if (ABAS_DA_IMPORTACAO.some(a => a.id === id)) { setAba(id as AbaImportacao); void destacarNaTela('[data-destaque="importacao"]'); }
    }
  });
  const d = useDriveDaLinha(vm, s.codigo);
  // o extrato do computador: importa e, o que não está no Drive, manda para lá (Vitor, 09/10/2026)
  // o extrato importado sem movimento marca o mês como sem movimento no banco (Vitor, 13/10/2026)
  useEffect(() => { vm.aoSemMovimento((banco, meses) => { for (const m of meses) ponte.marcarSemMovimento(banco, true, m); }); });
  // meses: de onde o extrato veio (a coluna do mês, a busca no e-mail), para o sem movimento que não diz o mês
  const importarExtrato = (b: (typeof vm.bancos)[number], fs: File[], depois?: () => void, meses?: string[]) => { void vm.importarArquivos(b.id, 'banco', fs, meses).then(ok => { if (ok) { d.subirAoDrive(b, fs, s.nome, meses); depois?.(); } }); };
  // "Enviar vários meses": cada arquivo no seu mês, igual ao enviar de um mês (importa, vai para o Drive e fica para o olhinho)
  const importarAoSoltar = useNovidade('importar-ao-soltar');
  const soltarNoMes = useNovidade('arrastar-no-mes');
  const varios = useEnviarVariosMeses(vm.periodo.length > 1 ? vm.periodo : [vm.competencia],
    (conta, mes) => vm.mesesDoBanco(conta, ponte.semMovimentoPorMes).some(m => m.mes === mes && (m.extrato || m.ladoExtrato.doDrive.length > 0)),
    async (conta, f, meses, soOsMeses, deTeste) => {
      const b = vm.bancos.find(x => x.id === conta);
      if (!b || !(await vm.importarArquivos(b.id, 'banco', [f], meses, soOsMeses ? meses : undefined))) return false;
      // o do ⚡ Dados de teste não vai para o Drive
      if (deTeste) return true;
      d.subirAoDrive(b, [f], s.nome, meses, soOsMeses);
      guardarPuxado(chaveDoExtrato(s.codigo, b.id), f.name, f, 'computador', meses);
      return true;
    },
    // desfazer o que entrou (a novidade importar-ao-soltar): o sem movimento desmarca o mês; o extrato sai dos meses dele,
    // igual ao × da célula (pergunta antes; o arquivo no Drive fica)
    async (conta, a) => {
      if (a.semMovimento) { for (const m of a.meses) ponte.marcarSemMovimento(conta, false, m); return true; }
      const ok = a.meses.length === 1 ? await vm.excluirDoBanco(conta, 'banco', a.meses[0]) : await vm.excluirDoPeriodo(conta, 'banco', a.meses);
      if (ok) for (const m of a.meses) esquecerPuxado(chaveDoExtrato(s.codigo, conta), m);
      return ok;
    },
    importarAoSoltar);
  // "Buscar no e-mail": o anexo escolhido entra como se viesse do computador (Vitor, 13/10/2026); fica para o olhinho dos meses dele
  const em = useBuscarNoEmail((linha, fs, meses) => {
    const b = vm.bancos.find(x => x.id === linha.id);
    if (b) importarExtrato(b, fs, () => {
      const ch = chaveDoExtrato(s.codigo, b.id);
      for (const m of meses) esquecerPuxado(ch, m);
      for (const f of fs) guardarPuxado(ch, f.name, f, 'email', meses);
    }, meses);
  }, d.pedirLogin, s.codigo);
  // o olhinho do que veio do e-mail (puxados.tsx): redesenha quando muda
  useVersaoDosPuxados();
  // os extratos que chegaram por e-mail (08/10/2026): entram sozinhos na linha certa; os outros ficam no aviso
  const rec = useRecebidosPorEmail(vm, s.codigo);
  const pe = usePedirExtratos(vm, s.codigo, s.nome, ponte.semMovimento, d.pedirLogin, { logo: urlDoLogoNilma(), logoDoBanco: urlDoLogoBanco });
  // os logos do Pedir extrato (Gmail/WhatsApp) já vêm com a página: no clique, aparecem na hora
  useEffect(preCarregarLogosDosApps, []);
  // qualquer operação rodando (importar, ler, buscar no Drive): a barra do topo e todos os botões travados até acabar
  // (o botão que está girando no Drive vira "Cancelar")
  const ocupadoGeral = vm.ocupado || !!d.buscando || vm.bancos.some(b => b.extrato.lendo || b.razao.lendo);
  useCarregando(ocupadoGeral);
  // extrato e razão batendo no período: a linha vira só o selo Ok (sem botões, a setinha não abre)
  const { ok: bancosOk, correcoes, situacoes, exportarFaltas, planilhaDasFaltas, loteDasFaltas } = useBancosOk(vm, ponte, ocupadoGeral);
  // os requisitos para seguir (o botão de avançar da Tarefas só aparece com tudo pronto): cada banco Ok e, na
  // Conferência, Balancete, Entradas, Saídas, Tomados e (se presta serviço) Prestados importados
  // o balancete dinâmico é obrigatório na Importação (16/10/2026): ele monta a Tarefa
  const contabil = useContabilDaEmpresa(s.nome, s.codigo);
  const mesesDaEtapa = vm.periodo.length > 1 ? vm.periodo : [vm.competencia];
  const importados = useImportadosDaConferencia(s.nome, mesesDaEtapa);
  // os razões pelo robô do Alterdata (06/11/2026): na Importação da Tarefa ainda não concluída, pede sozinho os meses
  // o pedido sozinho ao abrir só com o robô ligado para todos; quem tem o robô no PC pede pelo botão (Vitor, 17/11/2026: abrir a
  // Tarefa em lote mandou os nove meses para a fila)
  const razaoDoRobo = useRazaoDoRobo({ nome: s.nome, codigo: s.codigo, meses: ROBO_NAS_ETAPAS ? mesesDaEtapa : [], automatico: ROBO_NAS_ETAPAS && ponte.naTarefa && !ponte.etapaConcluida && !vm.etapaCheque });
  const semMovimentoNoPeriodo = (banco: string) => mesesDaEtapa.every(m => (vm.periodo.length > 1 ? ponte.semMovimentoPorMes[m] || [] : ponte.semMovimento).includes(banco));
  const diasSemCheque = (banco: string) => { const t = situacoes[banco]; return t && t.tipo === 'falta-cheque' ? t.faltam.length : 0; };
  // algum banco fecha negativo no período: a etapa Cheque especial aparece; sem nenhum, a Tarefas a pula (Vitor, 02/10/2026)
  const diasNegativosAgora = vm.bancos.reduce((n, b) => { const st = situacoes[b.id]; return n + (st && st.tipo !== 'pendente' ? st.negativos.length : 0); }, 0);
  // só dá para dizer "não precisa" com todos os bancos conferidos (ou sem movimento); antes disso, não diz nada
  const chequeConhecido = vm.bancos.every(b => semMovimentoNoPeriodo(b.id) || (situacoes[b.id] && situacoes[b.id].tipo !== 'pendente'));
  const precisaChequeEspecial = chequeConhecido ? diasNegativosAgora > 0 : undefined;
  // na etapa Cheque especial: todo banco Ok (o cheque dos dias negativos no razão); na Importação, "falta o cheque" passa
  useRequisitosParaATarefa(!ponte.naTarefa ? null : vm.etapaFiscal
    ? importados ? x.requisitosDasNotas(importados, vm.prestaServico) : null
    : vm.semBancosCadastrados
    ? { pronto: false, faltam: ['Confirmar os bancos da empresa e a conta contábil de cada um'], alvos: [null] }
    : vm.etapaCheque
    ? { precisaChequeEspecial, ...x.requisitosDoChequeEspecial(vm.bancos.map(b => ({ id: b.id, nome: b.nome, ok: !!bancosOk[b.id], semMovimento: semMovimentoNoPeriodo(b.id), diasSemCheque: diasSemCheque(b.id) }))) }
    : importados ? { ...x.requisitosDaImportacao(vm.bancos.map(b => ({
      id: b.id, nome: b.nome, ok: !!bancosOk[b.id], faltaCheque: diasSemCheque(b.id) > 0, semMovimento: semMovimentoNoPeriodo(b.id),
    })), importados, vm.prestaServico, !BALANCETE_NA_IMPORTACAO || !!contabil.dinamico), precisaChequeEspecial } : null);
  const bancosSemCheque = vm.bancos.filter(b => diasSemCheque(b.id) > 0);
  // "Pedir os que faltam" (08/10/2026): os bancos sem extrato no mês, fora os sem movimento e os que já têm extrato na fila
  const faltamPedir = vm.bancos.filter(b => b.id !== 'banco' && b.extrato.qtdArquivos === 0 && !semMovimentoNoPeriodo(b.id) && !rec.linhasComRecebido.has(b.id)).length;
  // todos batem com o razão, mesmo os que só faltam o cheque especial: nada mais a pedir (Vitor, 13/10/2026)
  const bancosTodosBatem = vm.bancos.length > 0 && vm.bancos.every(b => !!bancosOk[b.id] || situacoes[b.id]?.tipo === 'falta-cheque' || semMovimentoNoPeriodo(b.id));
  // os dias que fecham negativos (somando os bancos), para o aviso da etapa Cheque especial
  const diasNegativosNoPeriodo = vm.bancos.reduce((t, b) => { const x = situacoes[b.id]; return t + (x && x.tipo !== 'pendente' ? x.negativos.length : 0); }, 0);
  const [cxExtrato, cxRazao] = vm.caixas;
  // os comprovantes de cada banco, na faixa opcional acima dos Lançamentos (Vitor, 06/11/2026: saiu da aba Comprovantes)
  const comp = useComprovantes(mesesDaEtapa, vm.bancos.filter(b => b.id !== 'banco'), d.pedirLogin, vm.avisar, vm.avisarErro);
  const [abertas, setAbertas] = useState<string[]>([]);
  const [abaEscolhida, setAba] = useState<AbaImportacao>(vm.etapaFiscal ? 'entradas' : 'bancos');
  // Prestados só para quem presta serviço (a regra do Cadastro; sem informar, aparece); no Fiscal, só as notas
  // "presta serviços?" quando o Cadastro ainda não diz (Vitor, 21/10/2026: saiu da Conferência fiscal e veio para cá)
  const perguntarServicos = vm.perguntarServicos;
  const perguntaServicos = ponte.naTarefa && !vm.etapaCheque && vm.cadastroCarregado && vm.prestaServico === null;
  useEffect(() => { if (perguntaServicos) void perguntarServicos(); }, [perguntaServicos]); // eslint-disable-line react-hooks/exhaustive-deps
  const visiveis = ABAS_DA_IMPORTACAO.filter(a => (a.id !== 'contabil' || BALANCETE_NA_IMPORTACAO || roboNasEtapas()) && (a.id !== 'balancete' || !!roboDePcDoUsuario()) && (a.id !== 'prestados' || vm.prestaServico !== false) && (!vm.etapaFiscal || ABAS_DAS_NOTAS.includes(a.id)));
  const aba = visiveis.some(a => a.id === abaEscolhida) ? abaEscolhida : visiveis[0].id;
  const abas = visiveis.map(a => ({ ...a, ativa: a.id === aba }));
  useAbasDaEtapa(vm.etapaCheque ? [] : abas, id => { if (ABAS_DA_IMPORTACAO.some(a => a.id === id)) setAba(id as AbaImportacao); });
  const alternar = (id: string) => setAbertas(v => (v.includes(id) ? v.filter(a => a !== id) : [...v, id]));
  // Em Lote: os bancos com a grade dos meses recolhida (pela setinha)
  const [recolhidas, setRecolhidas] = useState<string[]>([]);
  const alternarGrade = (id: string) => setRecolhidas(v => (v.includes(id) ? v.filter(a => a !== id) : [...v, id]));
  // o banco que bate mas falta o cheque especial ("Ok" + Cheque especial) abre recolhido, como o Ok (Vitor, 13/10/2026):
  // a seta abre só quando a pessoa quer
  const [abertasBatendo, setAbertasBatendo] = useState<string[]>([]);
  const alternarBatendo = (id: string) => setAbertasBatendo(v => (v.includes(id) ? v.filter(a => a !== id) : [...v, id]));

  /** Visualizar o que veio do Drive: abre a janela já (senão o navegador bloqueia) e põe o link temporário quando o robô responder. */
  // o olhinho do mês importado (Vitor, 19/10/2026: "no olhinho do upado, abra o PDF no Drive"): o PDF do Drive daquele mês;
  // senão o arquivo que veio nesta aba (do computador ou do e-mail, ainda subindo); senão (e no razão), os lançamentos
  const [importado, setImportado] = useState<{ titulo: string; linhas: x.Lancamento[]; semPdf: boolean; semMovimento: boolean } | null>(null);
  async function verImportado(b: (typeof vm.bancos)[number], lado: 'banco' | 'sistema', mes: string, semMovimento = false) {
    if (lado === 'banco') {
      // a janela abre no clique (o arquivo é lido para conferir o mês, e depois disso o navegador já bloquearia)
      const janela = d.entrou ? janelaDoDrive('o extrato') : null;
      const arq = await d.arquivoNoDrive(b, mes).catch(() => null);
      if (arq) { visualizarDoDrive(arq, janela); return; }
      janela?.close();
      const aqui = puxadosDe(chaveDoExtrato(s.codigo, b.id), mes);
      if (aqui.length) { aqui.forEach(abrirPuxado); return; }
    }
    const rotulo = mes.slice(5) + '/' + mes.slice(0, 4);
    setImportado({ titulo: (lado === 'banco' ? 'Extrato' : 'Razão') + ' do ' + b.nome + ' · ' + rotulo, linhas: vm.lancamentosImportados(b.id, lado, mes), semPdf: lado === 'banco', semMovimento });
  }

  function janelaDoDrive(nome: string): Window | null {
    const janela = window.open('', '_blank');
    janela?.document.write('<p style="font:14px sans-serif;padding:24px;color:#555">Buscando ' + nome.replace(/</g, '') + ' no Drive…</p>');
    return janela;
  }
  function visualizarDoDrive(arquivo: { id: string; nome: string }, aberta?: Window | null) {
    if (!d.entrou) { d.pedirLogin(() => visualizarDoDrive(arquivo)); return; }
    const janela = aberta || janelaDoDrive(arquivo.nome);
    d.link(arquivo).then(url => { if (janela) janela.location.href = url; else window.open(url, '_blank'); },
      e => { janela?.close(); vm.avisarErro('Não consegui abrir do Drive', e instanceof Error ? e.message : String(e)); });
  }

  return (
    <section className="tarefa-extratos">
      {!ponte.naTarefa && !vm.etapaCheque && (
        <nav className="menu imp-abas" aria-label="Importação">
          {abas.map(a => (
            <button key={a.id} type="button" className={'menu-item' + (a.ativa ? ' active' : '')} aria-current={a.ativa ? 'page' : undefined} onClick={() => setAba(a.id)}>
              <Icone nome={a.icone} /><span>{a.rotulo}</span>
            </button>
          ))}
        </nav>
      )}
      {aba === 'contabil' ? <div data-destaque="contabil"><ContabilNaImportacao nome={s.nome} codigo={s.codigo} meses={mesesDaEtapa} soDiario={ponte.naTarefa && !ponte.etapaConcluida} blocoDoRobo={ROBO_NAS_ETAPAS ? <BlocoDoRobo robo={razaoDoRobo} /> : null} /></div>
        : aba !== 'bancos' ? <div data-destaque="importacao"><ImportacaoNaEtapa nome={s.nome} tipo={aba} prestaServico={vm.prestaServico} meses={mesesDaEtapa} codigo={s.codigo} /></div> : (<>
      <div className={'imp-topo' + (ocupadoGeral ? ' travado' : '')} aria-busy={ocupadoGeral}>
        {/* à esquerda, como o "⎇ main ▾  6 Branches" do GitHub: a competência e o número de bancos */}
        {/* o Em lote (escolher, alterar, cancelar): dentro da Tarefa, no cabeçalho dela (Vitor, 04/11/2026: "o em lote deixa no
            cabeçalho"); aqui, só com a ferramenta aberta sozinha. No Cheque especial, só a informação do período */}
        {ponte.naTarefa && vm.etapaCheque ? (
          // o mesmo botão da Importação, só mostrando o período (Vitor, 07/10/2026: em todas as etapas; só a Importação troca)
          <PeriodoSoMostra meses={vm.periodo.length > 1 ? vm.periodo : [vm.competencia]} />
          // dentro da Tarefa, o período fica no cabeçalho dela (Vitor, 04/11/2026: "o em lote deixa no cabeçalho"); aqui, só fora dela
        ) : !ponte.naTarefa && <SeletorDeCompetencia vm={vm} naTarefa={ponte.naTarefa} trocar={ponte.trocarCompetencia} periodoDaTarefa={ponte.periodo} encerrar={ponte.encerrarPeriodo} />}
        <span className="imp-topo-num"><Icone nome="landmark" /><b>{vm.bancos.length}</b> {vm.bancos.length === 1 ? 'banco' : 'bancos'}</span>
        <span className="imp-topo-meio" />
        {/* a empresa de teste (Personaly Company) e o modo desenvolvedor: implanta dados fictícios, só nesta tela */}
        {ehTeste && vm.bancos.length > 0 && (
          <MenuSuspenso rotulo="Dados de teste" icone="zap" className="btn btn-outline" direita largura={300} titulo={vm.ehEmpresaDeTeste ? 'Personaly Company · só neste navegador' : 'Modo desenvolvedor · nada vai para o banco'}
            itens={[
              { rotulo: 'Extratos do período (1º mês com dia negativo)', icone: 'landmark', onClick: () => { void vm.implantarDadosDeTeste(vm.bancos[0].id, 'extratos'); } },
              'separador',
              { rotulo: 'Razão batendo', icone: 'check', onClick: () => { void vm.implantarDadosDeTeste(vm.bancos[0].id, 'bate'); } },
              { rotulo: 'Razão com o cheque especial', icone: 'checkCircle', onClick: () => { void vm.implantarDadosDeTeste(vm.bancos[0].id, 'cheque'); } },
              { rotulo: 'Razão com erros (para ver as pendências)', icone: 'alert', onClick: () => { void vm.implantarDadosDeTeste(vm.bancos[0].id, 'erros'); } },
              'separador',
              { rotulo: 'Excluir os dados de teste', icone: 'x', onClick: vm.apagarDadosDeTeste },
            ]} />
        )}
        {/* Pedir extratos só na Importação (Vitor, 02/10/2026) e só enquanto falta banco (Vitor, 08/10/2026: "se tiver tudo certo, pode
            remover o botão pedir extratos") */}
        {!vm.etapaCheque && !bancosTodosBatem && <MenuSuspenso rotulo={faltamPedir ? 'Pedir os que faltam · ' + faltamPedir : 'Pedir extratos'} setaAntes className="btn btn-outline" direita
          conteudo={fechar => (
            <>
              <button type="button" className="popover-item" role="menuitem" onClick={() => { fechar(); pe.abrir(); }}>
                <span className="popover-marca-app"><LogoGmail /></span><span className="popover-texto">E-mail</span>
              </button>
              <button type="button" className="popover-item" role="menuitem" onClick={() => { fechar(); pe.abrirHistorico(); }}>
                <Icone nome="clock" /><span className="popover-texto">Histórico</span>
                {pe.pedidos.length > 0 && <span className="popover-dica">{pe.pedidos.length}</span>}
              </button>
            </>
          )} />}
        {/* "Adicionar banco" saiu daqui (Vitor, 02/10/2026): as contas bancárias se cadastram no Cadastro */}
      </div>

      {/* a etapa Cheque especial: o que fazer (ou que está tudo certo) */}
      {vm.etapaCheque && (bancosSemCheque.length ? (
        <div className="alert imp-cheque">
          <Icone nome="alert" />
          <div>
            <p className="alert-title">Saldo negativo: faça o cheque especial</p>
            <p className="alert-text">
              {bancosSemCheque.map(b => b.nome).join(', ')} {bancosSemCheque.length === 1 ? 'fecha' : 'fecham'} negativo em alguns dias (clique em <b>Cheque especial</b>, no banco, para ver).
              Gere os lançamentos no Cheque especial, lance no Alterdata e importe o razão de novo: a conferência confere o saldo final ignorando os lançamentos do cheque especial.
            </p>
          </div>
        </div>
      ) : vm.bancos.length > 0 && vm.bancos.every(b => bancosOk[b.id] || semMovimentoNoPeriodo(b.id)) ? (
        // sem dia negativo em nenhum banco, nada a fazer; com dia negativo e o cheque no razão, conferido
        <p className="hint imp-cheque-ok">{diasNegativosNoPeriodo === 0
          ? 'Nenhum dia com saldo negativo no período: não precisa de cheque especial. Pode seguir.'
          : 'Cheque especial conferido (' + diasNegativosNoPeriodo + (diasNegativosNoPeriodo === 1 ? ' dia negativo' : ' dias negativos') + '): o saldo final bate sem os lançamentos dele. Pode seguir.'}</p>
      ) : null)}

      {/* sem conta bancária no Cadastro: confirmar os bancos e a conta contábil de cada um aqui mesmo (Vitor, 21/10/2026; antes,
          05/10/2026, pedia ao administrador), no lugar da linha "Banco"; confirmado, as linhas de cada banco aparecem */}
      {vm.bancosNaoCadastrados && !vm.etapaCheque && <ConfirmarBancos />}
      {/* os extratos que chegaram por e-mail e não entraram sozinhos (08/10/2026): escolher a linha e importar, ou ignorar */}
      {!vm.semBancosCadastrados && rec.pendentes.length > 0 && (
        <Alerta naLinha titulo={rec.pendentes.length === 1 ? '1 extrato esperando o banco' : rec.pendentes.length + ' extratos esperando o banco'}
          texto="Escolha em qual banco entra cada um. Se o banco já tiver extrato no mês, o Extrator pergunta se importa só o que é novo.">
          <ul className="imp-recebidos">
            {rec.pendentes.map(p => (
              <li key={p.id}>
                <span className="imp-recebidos-nome"><b>{p.nome}</b><span className="hint">{p.doDrive ? 'do Drive' : 'por e-mail'} · {p.em}{p.remetente ? ' · ' + p.remetente : ''}{p.jaTemExtrato ? ' · o banco já tem extrato no mês' : ''}</span></span>
                <select className="select-compact" value={p.escolhida} onChange={e => rec.escolher(p.id, e.target.value)} aria-label={'Banco do ' + p.nome}>
                  <option value="">Escolha o banco…</option>
                  {p.candidatas.map(c => <option key={c.id} value={c.id}>{c.nome}{c.conta ? ' · ' + c.conta : ''}</option>)}
                </select>
                <button type="button" className="btn btn-primary" disabled={!p.escolhida || p.importando || ocupadoGeral} onClick={() => rec.importar(p.id)}><Icone nome="upload" />{p.importando ? 'Importando…' : 'Importar'}</button>
                <button type="button" className="btn btn-ghost" disabled={p.importando} onClick={() => { void rec.ignorar(p.id); }}>Ignorar</button>
              </li>
            ))}
          </ul>
        </Alerta>
      )}
      {/* as janelas do andamento: os extratos que entram sozinhos e o "Todos pelo Drive" (08/10/2026) */}
      <div className="imp-lista">
        {!vm.semBancosCadastrados && vm.bancos.map(b => {
          // sem movimento (Vitor, 14/10/2026): em lote, só quando todos os meses do período estão sem movimento (um mês com
          // movimento já deixa a linha normal, colorida); mês a mês, o mês aberto sem movimento apaga a linha
          const semMov = vm.periodo.length > 1 ? semMovimentoNoPeriodo(b.id) : ponte.semMovimento.includes(b.id);
          const buscando = d.buscando === b.id;
          // sem movimento: a linha toda trava (só o Desfazer fica)
          const travado = semMov || ocupadoGeral;
          const temExtrato = b.extrato.qtdArquivos > 0;
          const doDrive = b.extrato.doDrive;
          // o mês só com a ponta de um PDF de outro mês (17/12/2026: o "10-2026.pdf" da Caixa em novembro): ao lado do que veio, o
          // importar e o Buscar no Drive do extrato do mês, sem precisar excluir o outro
          const buscarODoMes = temExtrato && b.ponta && !buscando && !b.extrato.lendo ? (
            <>
              <BotaoLado lado={{ qtdArquivos: 0, qtdLancamentos: 0, lendo: false }} titulo="Extrato do mês" aceitar={cxExtrato.aceitar} travado={travado}
                onArquivos={fs => importarExtrato(b, fs)} onExcluir={() => undefined} />
              <button type="button" className="icon-btn icon-btn-sm imp-btn imp-drive" disabled={travado}
                title={'O extrato importado só vai até ' + x.dataBR(b.ponta) + ': buscar no Drive o extrato do mês'} aria-label="Buscar no Drive o extrato do mês"
                onClick={() => d.buscar(b)}><LogoDrive /></button>
            </>
          ) : null;
          // Em Lote: os meses do banco — completo (todo mês importado ou sem movimento) e os que faltam
          const meses = vm.periodo.length > 1 ? vm.mesesDoBanco(b.id, ponte.semMovimentoPorMes) : [];
          const lote = {
            extratoCompleto: meses.length > 0 && meses.every(m => m.extrato || m.semMovimento) && meses.some(m => m.extrato),
            razaoCompleto: meses.length > 0 && meses.every(m => m.razao || m.semMovimento) && meses.some(m => m.razao),
            faltamExtrato: meses.filter(m => !m.extrato && !m.semMovimento).map(m => m.mes),
            comExtrato: meses.filter(m => m.extrato).map(m => m.mes),
            comRazao: meses.filter(m => m.razao).map(m => m.mes),
          };
          const ok = bancosOk[b.id];
          // batendo, mas com dia negativo sem o cheque especial: "Conferido" (o clique explica); o razão fica para reimportar
          const situacao = situacoes[b.id];
          const faltaCheque = situacao?.tipo === 'falta-cheque';
          const aberta = abertas.includes(b.id) && !ok;
          // Em Lote: a setinha abre ou recolhe tudo junto — a grade dos meses e os lançamentos do mês (começa aberta)
          const emLote = vm.periodo.length > 1;
          const gradeAberta = faltaCheque ? abertasBatendo.includes(b.id) : !recolhidas.includes(b.id) && !ok;
          const verLancamentos = (emLote ? gradeAberta : aberta) && !semMov;
          return (
            <div key={b.id} data-banco={b.id} className={'imp-bloco' + (semMov ? ' sem-movimento' : '') + (ok ? ' imp-ok' : '')}>
              <div className="imp-linha">
                {ok ? (
                  <span className="imp-seta" aria-hidden="true"><Icone nome="caretDown" /></span>
                ) : emLote ? (
                  <button type="button" className={'imp-seta' + (gradeAberta ? ' aberta' : '')} aria-expanded={gradeAberta}
                    title={gradeAberta ? 'Recolher os meses e os lançamentos' : 'Abrir os meses e os lançamentos'} aria-label="Os meses e os lançamentos do banco" onClick={() => (faltaCheque ? alternarBatendo(b.id) : alternarGrade(b.id))}>
                    <Icone nome="caretDown" />
                  </button>
                ) : (
                  <button type="button" className={'imp-seta' + (aberta ? ' aberta' : '')} aria-expanded={aberta} disabled={semMov}
                    title={aberta ? 'Fechar o movimento' : 'Ver o movimento do extrato'} aria-label="Movimento do extrato" onClick={() => alternar(b.id)}>
                    <Icone nome="caretDown" />
                  </button>
                )}
                <span className="imp-ico imp-logo"><LogoBanco banco={b.marca} cor={(emLote ? lote.comExtrato.length > 0 : temExtrato) && !semMov} /></span>
                <div className="imp-txt">
                  <span><b>{b.nome}</b>{b.conta && <span className="imp-conta">{b.conta}</span>}</span>
                </div>
                {/* no meio da linha, uma parte embaixo da outra: Extrato: 12 lançamentos / Razão: 13 lançamentos */}
                <div className="imp-resumo">
                  {!semMov && vm.periodo.length <= 1 && resumo(b).length > 0 && <div>{resumo(b).map(t => <span key={t}>{t}</span>)}</div>}
                </div>
                {ok ? (
                  // extrato e razão batem no período: só o Ok
                  <div className="imp-grupos">
                    <span className="badge badge-ok" title="O extrato e o razão batem em todos os meses do período">Ok</span>
                  </div>
                ) : faltaCheque ? (
                  // o banco certo (extrato e razão batem): o Ok no lugar do Razão / Remover todos, e o Cheque especial ao lado (Vitor,
                  // 13/10/2026); o razão de cada mês continua na grade (a setinha), para importar de novo depois do cheque
                  <div className="imp-grupos">
                    {/* só a cápsula laranja, no lugar do Ok (Vitor, 13/10/2026: ela só aparece quando o razão bate com o banco, então
                        já quer dizer "ok", mas falta corrigir; resolve na etapa seguinte). Não é clicável (Vitor, 13/10/2026: sem a janela) */}
                    <span className="badge badge-conferido" title="Bate com o razão, mas fecha negativo em algum dia: o cheque especial é na etapa seguinte">Cheque especial</span>
                  </div>
                ) : vm.periodo.length > 1 ? (
                  // vários meses: os botões de um mês ficam embaixo (por mês); aqui, o de todos de uma vez.
                  // Todos os meses importados (à mão ou pelo Drive; sem movimento conta): vira "Remover todos".
                  // Faltando algum mês: no extrato, só o ícone de importar (abre: do computador ou do Drive); no razão, só o
                  // ícone (abre a escolha dos arquivos).
                  <div className="imp-grupos">
                    <div className="imp-grupo" aria-label="Extrato do banco (todos os meses)">
                      <span className="imp-rotulo">Extrato</span>
                      {lote.extratoCompleto ? (
                        <RemoverTodos titulo="o extrato" travado={ocupadoGeral} onRemover={() => { void vm.excluirDoPeriodo(b.id, 'banco', lote.comExtrato); }} />
                      ) : (
                        // buscando no Drive: no lugar do ícone, o "Cancelar" (para depois do mês que está baixando)
                        buscando ? (
                          <CancelarComProgresso conectando disabled={d.cancelando} onCancelar={() => d.cancelar()}
                            titulo={d.cancelando ? 'Cancelando…' : 'Cancelar: para depois do mês que está baixando (os meses que já vieram ficam)'} rotulo="Cancelar a busca no Drive" />
                        ) : (
                          <ImportarExtratoTodos restantes={lote.comExtrato.length > 0} aceitar={cxExtrato.aceitar} travado={ocupadoGeral}
                            onArquivos={fs => importarExtrato(b, fs)} onDrive={() => d.buscarNoPeriodo(b, lote.faltamExtrato)}
                            onVarios={() => varios.abrir({ id: b.id, nome: b.nome, marca: b.marca })}
                            onRemover={() => { void vm.excluirDoPeriodo(b.id, 'banco', lote.comExtrato); }} />
                        )
                      )}
                    </div>
                    <div className="imp-grupo" aria-label="Razão da conta (todos os meses)">
                      <span className="imp-rotulo">Razão</span>
                      {lote.razaoCompleto
                        ? <RemoverTodos titulo="o razão" travado={ocupadoGeral} onRemover={() => { void vm.excluirDoPeriodo(b.id, 'sistema', lote.comRazao); }} />
                        // o razão de todos de uma vez cai nos meses que faltam: enquanto algum deles não tem o extrato, não sobe
                        : <ComRoboDoRazao codigo={s.codigo ?? null} empresa={s.nome} conta={vm.contaContabilDe(b.id)} meses={mesesDaEtapa}
                            importar={f => vm.importarArquivos(b.id, 'sistema', [f])}>
                            {robo => (
                              <ImportarTodos titulo="o razão" restantes={lote.comRazao.length > 0} aceitar={cxRazao.aceitar} travado={ocupadoGeral} onArquivos={fs => { void vm.importarArquivos(b.id, 'sistema', fs); }}
                                semExtrato={meses.some(m => !m.razao && !m.semMovimento && !m.extrato && !m.ladoExtrato.doDrive.length) ? DICA_SEM_EXTRATO : undefined}
                                onRemover={() => { void vm.excluirDoPeriodo(b.id, 'sistema', lote.comRazao); }} robo={robo} />
                            )}
                          </ComRoboDoRazao>
                        }
                    </div>
                  </div>
                ) : (
                  <div className="imp-grupos">
                    <div className={'imp-grupo' + (vm.semConsolidado(b.id, vm.competencia) ? ' imp-mes-sem-consolidado' : '')} aria-label="Extrato do banco"
                      title={dicaSemAplicacoes(vm.semConsolidado(b.id, vm.competencia))}>
                      <span className="imp-rotulo">Extrato</span>
                      {buscando || b.extrato.lendo ? (
                        <span className="icon-btn icon-btn-sm imp-btn" title="Trazendo o extrato…"><span className="btn-spinner" /></span>
                      ) : doDrive.length ? (
                        // veio do Drive: fica só o Drive, colorido (dois cliques abrem o PDF; um clique, com o ×, exclui)
                        <>
                          <BotaoDoDrive arquivos={doDrive} travado={travado} rotulo="" onExcluir={() => { void vm.excluirDoBanco(b.id, 'banco'); }} onVer={visualizarDoDrive} />
                          <BotaoVer titulo={'Ver o que foi puxado do Drive: ' + doDrive[doDrive.length - 1].nome} onVer={() => visualizarDoDrive(doDrive[doDrive.length - 1])} />
                          {buscarODoMes}
                        </>
                      ) : temExtrato ? (
                        // importado à mão: fica só o check (do e-mail, com o olhinho); subindo para o Drive, só o Drive girando, sem o
                        // check (Vitor, 12/11/2026: "tira o certinho e deixa só o ícone do drive")
                        <>
                          {d.subindoAoDrive(b.id, vm.competencia) ? <SubindoAoDrive /> : (
                            <BotaoLado lado={b.extrato} titulo="Extrato" aceitar={cxExtrato.aceitar} travado={travado}
                              onArquivos={() => undefined} onExcluir={() => { const mesDaTela = vm.competencia; void vm.excluirDoBanco(b.id, 'banco').then(ok => { if (ok) esquecerPuxado(chaveDoExtrato(s.codigo, b.id), mesDaTela); }); }} />
                          )}
                          {puxadosDe(chaveDoExtrato(s.codigo, b.id), vm.competencia).length > 0 && (
                            <BotaoVer titulo={'Ver o que foi puxado do e-mail: ' + puxadosDe(chaveDoExtrato(s.codigo, b.id), vm.competencia).map(p => p.nome).join(', ')}
                              onVer={() => puxadosDe(chaveDoExtrato(s.codigo, b.id), vm.competencia).forEach(abrirPuxado)} />
                          )}
                          {buscarODoMes}
                        </>
                      ) : (
                        <>
                          {semMov && <DriveDoSemMovimento subindo={d.subindoAoDrive(b.id, vm.competencia)} arquivo={vm.arquivoSemMovimento(b.id, vm.competencia)} />}
                          <BotaoLado lado={b.extrato} titulo="Extrato" aceitar={cxExtrato.aceitar} travado={travado}
                            onArquivos={fs => importarExtrato(b, fs)} onExcluir={() => undefined} />
                          <button type="button" className="icon-btn icon-btn-sm imp-btn imp-drive" disabled={travado} title="Buscar no Drive" aria-label="Buscar no Drive"
                            onClick={() => d.buscar(b)}><LogoDrive /></button>
                          {/* o ⚡ só no modo desenvolvedor e na empresa de teste (Vitor, 06/10/2026) */}
                          {ehTeste && (
                            <button type="button" className="icon-btn icon-btn-sm imp-btn" disabled={travado} title="Dados de teste: um extrato de teste" aria-label="Extrato de teste"
                              onClick={() => { void vm.importarTeste('banco', b.id); }}><Icone nome="zap" /></button>
                          )}
                        </>
                      )}
                    </div>
                    <div className="imp-grupo" aria-label="Razão da conta">
                      <span className="imp-rotulo">Razão</span>
                      {/* o ⬆ do razão com o robô do PC do Vitor no menu (17/11/2026) */}
                      <ComRoboDoRazao codigo={s.codigo ?? null} empresa={s.nome} conta={vm.contaContabilDe(b.id)} meses={mesesDaEtapa}
                        importar={f => vm.importarArquivos(b.id, 'sistema', [f])}>
                        {robo => (
                          <BotaoLado lado={b.razao} titulo="Razão" aceitar={cxRazao.aceitar} travado={travado} robo={robo}
                            semExtrato={!b.extrato.qtdArquivos ? DICA_SEM_EXTRATO : undefined}
                            onArquivos={fs => { void vm.importarArquivos(b.id, 'sistema', fs); }} onExcluir={() => { void vm.excluirDoBanco(b.id, 'sistema'); }} />
                        )}
                      </ComRoboDoRazao>
                      {ehTeste && !b.razao.qtdArquivos && (
                        <button type="button" className="icon-btn icon-btn-sm imp-btn" disabled={travado} title="Dados de teste: um razão de teste" aria-label="Razão de teste"
                          onClick={() => { void vm.importarTeste('sistema', b.id); }}><Icone nome="zap" /></button>
                      )}
                    </div>
                    {/* importado: o movimento se vê pela setinha; do Drive, um botãozinho de PDF (link temporário, não guardado) */}
                    {temExtrato ? doDrive.length > 0 && (
                      <button type="button" className="btn btn-outline imp-pdf" title={'Abrir o PDF do Drive: ' + doDrive[doDrive.length - 1].nome}
                        aria-label="Abrir o PDF do Drive" onClick={() => visualizarDoDrive(doDrive[doDrive.length - 1])}>
                        <Icone nome="fileText" />PDF
                      </button>
                    ) : ponte.naTarefa && (
                      <button type="button" className={'btn btn-outline imp-sem-mov' + (semMov ? ' marcado' : '')} aria-pressed={semMov}
                        disabled={!semMov && ocupadoGeral}
                        onClick={() => ponte.marcarSemMovimento(b.id, !semMov)}>{semMov ? 'Desfazer' : 'Não teve movimento'}</button>
                    )}
                  </div>
                )}
              </div>
              {emLote && gradeAberta && <MesesDoBanco meses={meses} competencia={vm.competencia} naTarefa={ponte.naTarefa} soltar={soltarNoMes} buscandoMes={d.buscando === b.id ? d.mesAtual : null}
                travado={ocupadoGeral} aceitarExtrato={cxExtrato.aceitar} aceitarRazao={cxRazao.aceitar}
                onMes={vm.setCompetencia} onArquivos={(lado, fs, mes) => {
                  if (lado === 'banco') importarExtrato(b, fs, () => { for (const f of fs) guardarPuxado(chaveDoExtrato(s.codigo, b.id), f.name, f, 'computador', [mes]); }, [mes]);
                  else void vm.importarArquivos(b.id, lado, fs);
                }}
                onVerImportado={(lado, mes, semMov) => { void verImportado(b, lado, mes, semMov); }}
                onExcluir={(lado, mes) => { void vm.excluirDoBanco(b.id, lado, mes).then(ok => { if (ok && lado === 'banco') esquecerPuxado(chaveDoExtrato(s.codigo, b.id), mes); }); }}
                onDrive={mes => d.buscarNoPeriodo(b, [mes])}
                onSelecionar={mes => d.selecionar(b, mes)}
                onEmail={em.existe ? mes => em.abrir(b, mes) : undefined}
                onVer={visualizarDoDrive}
                puxados={mes => puxadosDe(chaveDoExtrato(s.codigo, b.id), mes)}
                subindo={mes => d.subindoAoDrive(b.id, mes)}
                semMovimentoDoDrive={mes => vm.arquivoSemMovimento(b.id, mes)}
                onSemMovimento={(mes, marcado) => ponte.marcarSemMovimento(b.id, marcado, mes)}
                roboDoRazao={{ codigo: s.codigo ?? null, empresa: s.nome, conta: vm.contaContabilDe(b.id), importar: f => vm.importarArquivos(b.id, 'sistema', [f]) }} />}
              {(emLote ? gradeAberta : aberta) && <ComprovantesDoBanco vm={comp} id={b.id} competencia={vm.competencia} avisarErro={vm.avisarErro} />}
              {verLancamentos && (emLote ? (
                <FaixaQueAbre titulo="Lançamentos" qtd={vm.movimentoDe(b.id).linhas.length}>
                  <Movimento m={vm.movimentoDe(b.id)} pdf={doDrive.length ? doDrive[doDrive.length - 1] : null} onPdf={visualizarDoDrive} competencia={vm.competencia} />
                </FaixaQueAbre>
              ) : <Movimento m={vm.movimentoDe(b.id)}
                pdf={doDrive.length ? doDrive[doDrive.length - 1] : null} onPdf={visualizarDoDrive} competencia={vm.competencia} />)}
              {!ok && <PendenciasDoBanco itens={correcoes[b.id] || []} onGerar={() => exportarFaltas(b)}
                importar={<BotaoImportarNoAlterdata codigo={s.codigo ?? null} empresa={s.nome} origem="bancos"
                  lote={loteDasFaltas(b)}
                  planilha={() => { const p = planilhaDasFaltas(b); return p ? { bytes: creditor.planilhaDeImportacao(p.map(g => g.linha)), linhas: p.length } : null; }} />} />}
            </div>
          );
        })}
      </div>

      {/* o resultado: uma barrinha por cima da tela; o que deu certo some em 2,7 s, erro fica até o × */}


      {d.navegador && (
        <NavegadorDoDrive n={d.navegador} abrirPasta={d.abrirPasta} voltar={d.voltarPasta} escolher={d.escolherNoDrive} fechar={d.fecharNavegador}
          irParaRaiz={() => { const raiz = d.navegador?.caminho[0]?.p; if (raiz) d.abrirPasta(raiz); }} />
      )}
      {d.escolha && (
        <div className="modal-overlay" role="presentation" onClick={d.fecharEscolha}>
          <div className={classeDaJanela({}) + ' drive-escolha'} role="dialog" aria-modal="true" aria-labelledby="tituloEscolha" onClick={e => e.stopPropagation()}>
            <BotaoFechar canto onClick={d.fecharEscolha} />
            <EscFecha fechar={d.fecharEscolha} />
            <h3 id="tituloEscolha">{d.escolha.titulo || 'Extrato do ' + d.escolha.linha.nome + ' no Drive'}</h3>
            <p>{d.escolha.texto}</p>
            {d.escolha.candidatos.length > 0 && (
              <div className="drive-candidatos">
                {d.escolha.candidatos.slice(0, d.escolha.mes ? 60 : 12).map(a => {
                  // o nome do arquivo em cima e a pasta embaixo (o caminho inteiro numa linha embolava)
                  const partes = a.caminho.split(' › ');
                  return (
                    <button key={a.id} type="button" className="drive-candidato" onClick={() => d.usar(a)}>
                      <span className="drive-candidato-logo"><LogoDrive cor /></span>
                      <span className="drive-candidato-txt"><b>{partes[partes.length - 1]}</b><span className="hint">{partes.slice(0, -1).join(' › ')}</span></span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
      </>)}
      {importado && (
        <div className="modal-overlay" role="presentation" onClick={() => setImportado(null)}>
          <div className={classeDaJanela({}) + ' imp-importado'} role="dialog" aria-modal="true" aria-labelledby="tituloImportado" onClick={e => e.stopPropagation()}>
            <BotaoFechar canto onClick={() => setImportado(null)} />
            <EscFecha fechar={() => setImportado(null)} />
            <h3 id="tituloImportado">{importado.titulo}</h3>
            {importado.semMovimento ? (
              // o olhinho do "s/ mov." sem o arquivo à mão (Vitor, 21/10/2026)
              <p className="hint">Mês marcado sem movimento: nenhum lançamento.
                {importado.semPdf ? ' O PDF do extrato deste mês não está no Drive.' : ' O arquivo do razão não fica salvo.'}</p>
            ) : (
              <p className="hint">{importado.linhas.length} lançamento{importado.linhas.length === 1 ? '' : 's'} importado{importado.linhas.length === 1 ? '' : 's'} no mês.
                {importado.semPdf ? ' O PDF não está no Drive (o extrato entrou antes de subir para lá): importe o PDF de novo neste mês e ele vai para o Drive.' : ' O arquivo do razão não fica salvo.'}</p>
            )}
            {importado.linhas.length > 0 && <div className="table-wrap scroll-list">
              <table className="table-compact">
                <thead><tr><th>Data</th><th>Histórico</th><th className="num">Valor</th></tr></thead>
                <tbody>
                  {importado.linhas.map((l, i) => (
                    <tr key={i}>
                      <td style={{ whiteSpace: 'nowrap' }}>{x.dataBR(l.data)}</td>
                      <td className="wrap">{l.complemento ? l.historico + ' · ' + l.complemento : l.historico}</td>
                      <td className={'num' + (l.valor < 0 ? ' ext-neg' : '')}>{x.valorBR(l.valor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>}
          </div>
        </div>
      )}
      <JanelaBuscarNoEmail vm={comp.em} />
      {/* o aviso do topo (Bancos e Comprovantes) */}
      {vm.andamento && vm.andamento.etapa !== 'perguntando' ? (
        <div className="imp-aviso"><CartaoDoAndamento a={vm.andamento} /></div>
      ) : (
        <MensagemFlutuante id="impAviso" className="imp-aviso" chave={vm.seqMensagem} onFechar={vm.fecharMensagem} duracao={vm.mensagem && ficaNaTela(vm.mensagem) ? null : 4500}>
          {vm.mensagem && <Aviso m={vm.mensagem} onFechar={vm.fecharMensagem} />}
        </MensagemFlutuante>
      )}
      {/* o login do Drive (Bancos e Comprovantes) */}
      {d.login.aberto && (
        <div className="modal-overlay" role="presentation" onClick={d.login.fechar}>
          <div className="modal drive-login" role="dialog" aria-modal="true" aria-labelledby="tituloDrive" onClick={e => e.stopPropagation()}>
            <h3 id="tituloDrive">Entrar no Entregas</h3>
            <p className="drive-login-texto">Com a conta Google do escritório. Fica salvo neste computador: é só uma vez.</p>
            <div className="drive-login-google">
              <BotaoGoogle entrando={d.login.entrando} onClick={d.login.entrar} />
            </div>
            {d.login.erro && <p className="hint drive-login-erro">{d.login.erro}</p>}
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={d.login.fechar}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
      <JanelaBuscarNoEmail vm={em} />
      <JanelaVariosMeses vm={varios} aceitar={cxExtrato.aceitar} teste={ehTeste} />
      <JanelaPedirExtratos p={pe} />
      <JanelaHistoricoDePedidos p={pe} />
    </section>
  );
}

/** O erro e o aviso ficam até a pessoa fechar; o que deu tudo certo some sozinho. */
const ficaNaTela = (m: Mensagem) => m.tom === 'erro' || m.textos.some(t => t.tom === 'aviso') || !!m.arquivos?.some(a => a.situacao === 'erro' || a.situacao === 'aviso');

const ICONE_DO_ARQUIVO = { ok: 'checkCircle', aviso: 'alert', erro: 'alert', esperando: 'clock', lendo: 'clock' } as const;

/** Os arquivos, um por linha: o ícone (ou o girando), o nome e o que deu. */
function ListaDeArquivos({ arquivos }: { arquivos: ArquivoNoAndamento[] }) {
  return (
    <ul className="imp-cartao-arquivos">
      {arquivos.map((a, i) => (
        <li key={i} className={a.situacao}>
          {a.situacao === 'lendo' ? <span className="btn-spinner" aria-hidden="true" /> : <Icone nome={ICONE_DO_ARQUIVO[a.situacao]} />}
          <span className="imp-cartao-nome" title={a.nome}>{a.nome}</span>
          {a.detalhe && <span className="imp-cartao-detalhe">{a.detalhe}</span>}
        </li>
      ))}
    </ul>
  );
}

/**
 * O andamento da importação (16/11/2026: "para um feedback visual melhor"): o título com o banco, a barra (os arquivos lidos
 * e a página do OCR), o que está fazendo agora e cada arquivo.
 */
function CartaoDoAndamento({ a }: { a: Andamento }) {
  const total = a.arquivos.length;
  const prontos = a.arquivos.filter(x => x.situacao !== 'esperando' && x.situacao !== 'lendo').length;
  const doOcr = a.ocr && a.ocr.total ? a.ocr.feitas / a.ocr.total : 0;
  const pct = a.etapa === 'gravando' ? 100 : Math.max(4, Math.round(((prontos + doOcr) / Math.max(1, total)) * 100));
  const lendo = a.arquivos.find(x => x.situacao === 'lendo');
  const agora = a.etapa === 'gravando' ? 'Salvando os lançamentos…'
    : a.ocr ? 'O arquivo é escaneado: lendo pelo OCR, página ' + Math.min(a.ocr.feitas + 1, a.ocr.total) + ' de ' + a.ocr.total + ' (demora um pouco)'
    : lendo ? 'Lendo ' + (total > 1 ? 'o arquivo ' + (a.arquivos.indexOf(lendo) + 1) + ' de ' + total : 'o arquivo') + '…' : 'Preparando…';
  return (
    <div className="imp-cartao" role="status" aria-live="polite">
      <div className="imp-cartao-topo">
        <span className="btn-spinner" aria-hidden="true" />
        <b>Importando: {a.titulo}</b>
      </div>
      <div className="imp-cartao-barra" aria-hidden="true"><i style={{ width: pct + '%' }} /></div>
      <p className="imp-cartao-agora">{agora}</p>
      {total > 1 && <ListaDeArquivos arquivos={a.arquivos} />}
    </div>
  );
}

/** O resultado: o título (quantos entraram, ou o que deu errado), os avisos um por linha e cada arquivo. */
function Aviso({ m, onFechar }: { m: Mensagem; onFechar: () => void }) {
  const avisos = m.textos.some(t => t.tom === 'aviso') || !!m.arquivos?.some(a => a.situacao === 'aviso' || a.situacao === 'erro');
  const tom = m.tom === 'ok' && avisos ? 'aviso' : m.tom;
  const temCorpo = m.textos.length > 0 || !!m.arquivos?.length;
  return (
    <div className={'imp-cartao imp-cartao-fim ' + tom + (temCorpo ? '' : ' so-titulo')} role={m.tom === 'erro' ? 'alert' : 'status'}>
      <div className="imp-cartao-topo">
        <Icone nome={m.tom === 'erro' || tom === 'aviso' ? 'alert' : m.tom === 'info' ? 'clock' : 'checkCircle'} />
        <b>{m.titulo}</b>
        <button type="button" className="imp-cartao-fechar" aria-label="Fechar" title="Fechar" onClick={onFechar}>×</button>
      </div>
      {m.textos.length > 0 && (
        <ul className="imp-cartao-textos">{m.textos.map((t, i) => <li key={i} className={t.tom}>{t.texto}</li>)}</ul>
      )}
      {m.arquivos && m.arquivos.length > 0 && <ListaDeArquivos arquivos={m.arquivos} />}
    </div>
  );
}

/** O botão do período fora da Importação (o Cheque especial na Tarefa): o mesmo desenho do seletor, só mostrando os meses. */
function PeriodoSoMostra({ meses }: { meses: string[] }) {
  const mmaaaa = tarefas.rotuloNumericoCompetencia;
  const emLote = meses.length > 1;
  const rotulo = emLote ? mmaaaa(meses[0]) + ' a ' + mmaaaa(meses[meses.length - 1]) : tarefas.rotuloCurtoCompetencia(meses[0]);
  return (
    <MenuSuspenso icone="calendar" rotulo={rotulo} largura={300} dica={emLote ? 'Em lote: ' + meses.map(mmaaaa).join(', ') : 'A competência da tarefa'}
      className={'btn btn-primary' + (emLote ? ' imp-periodo-ativo' : '')}
      conteudo={() => (
        <div className="comp-pop">
          <div className="comp-varios">
            {emLote ? (
              <>
                <p className="comp-varios-texto">A empresa está nos meses <b>{rotulo}</b> ({meses.length} meses).</p>
                <div className="imp-mes-chips">{meses.map(m => <span key={m} className="imp-mes-chip">{mmaaaa(m)}</span>)}</div>
              </>
            ) : (
              <div className="comp-lista">
                <span className="popover-item" role="menuitem" aria-disabled="true">
                  <span className="popover-marca"><Icone nome="check" /></span>
                  <span className="popover-texto">{tarefas.rotuloCompetencia(meses[0])}</span>
                </span>
              </div>
            )}
            <p className="hint">{emLote ? 'O período' : 'A competência'} se troca na Importação, a primeira etapa.</p>
          </div>
        </div>
      )} />
  );
}
