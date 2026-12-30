// O botão "Importar no Alterdata" (06/11/2026), ao lado de cada Baixar do .xls de 10 colunas: pergunta antes (a empresa,
// quantos lançamentos e o nome do lote), manda a planilha ao robô do servidor e mostra, no lugar, o andamento (a mesma
// barra da página Alterdata da empresa) e o que o Alterdata respondeu. O último pedido de cada lugar fica lembrado neste
// navegador (a pessoa volta e vê se importou).
import type { sci } from '@nads/core';
import { Icone, LogoExcel, LogoSciReport, MenuSuspenso, useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { MarcaAlterdata } from '../aplicativos/tarefas/etapas/conferencia/telas/importacao/partes/MarcaAlterdata';
import { roboDePcDoUsuario } from '../aplicativos/tarefas/dados/notasDoFiscal.firestore';
import { marcarPedidoFeito, useConexaoDoRobo } from '../aplicativos/tarefas/dados/useConexaoDoRobo';
import { acompanharImportacao, importarDesligado, MOTIVO_DESLIGADO, pedirImportacao, type ImportacaoNoAlterdata } from './importarNoAlterdata';
import { apagarPendente, destinoDoPendente, guardarPendente, lerPendente, tratarPendente } from './importacaoPendente';
import { useBaixarParaOSci, type PlanilhaDaTela } from './useBaixarParaOSci';

export interface PropsImportarNoAlterdata {
  /** o código da empresa no Alterdata (sem ele, o botão fica desligado) */
  codigo: number | null;
  empresa: string;
  /** o nome do lote no Contábil (ex.: "nads Creditor 11/2025") */
  lote: string;
  /** de onde veio: creditor, honorarios, fgts, inss… */
  origem: string;
  /**
   * a planilha (os mesmos bytes do Baixar) e quantos lançamentos ela tem; null = nada a importar. Opcionais (17/12/2026, o
   * Infinitus): as chaves das linhas que vão (voltam no aoConcluir, para o registro saber o que já foi) e o aviso das que já
   * foram e ficaram de fora (vai na pergunta antes de importar)
   */
  planilha: () => { bytes: Uint8Array; linhas: number; chaves?: readonly string[]; aviso?: string } | null;
  /**
   * opcionais (17/12/2026, o Infinitus): a planilha do "Baixar para o SCI" quando não é a mesma do Alterdata (só as linhas que
   * ainda não foram ao SCI, com o participante de cada lançamento), o plano do SCI da empresa e o motivo de o SCI não sair
   * (o do Alterdata pode ser "tudo já foi" e o SCI ainda não). Sem eles, o SCI usa a planilha, o disabled e o motivo de sempre.
   */
  planilhaDoSci?: () => PlanilhaDaTela | null;
  planoSci?: sci.PlanoSci | null;
  motivoSci?: string;
  disabled?: boolean;
  /** por que está desligado (vai no title) */
  motivo?: string;
  /** o nome de quem pede (vai no pedido) */
  quem?: string;
  /**
   * com o baixar, o botão vira um menu (Vitor, 18/11/2026: "clicando em baixar, vai aparecer a opcao, importar direto do alterdata
   * daqui ou baixar planilha (voce importa)"): as duas saídas da mesma planilha num botão só
   */
  baixar?: () => void;
  /**
   * opcional (17/12/2026): avisa a tela quando uma saída termina — a importação pedida daqui e feita pelo robô ('alterdata') ou a
   * planilha do SCI baixada ('sci') —, com quantos lançamentos foram; o Infinitus registra no mês. Sem ele, nada muda. No SCI vão também as posições
   * dos lançamentos que foram para a aba Importar (17/12/2026): a tela registra só as linhas que foram inteiras.
   */
  aoConcluir?: (destino: 'alterdata' | 'sci', lancamentos: number, chaves?: readonly string[], indicesDoSci?: readonly number[]) => void | boolean;
  /**
   * opcional (17/12/2026, pedido do dono para o Infinitus): o botão do baixar só com o ícone do Excel, sem o texto; o nome vai no
   * title e no leitor de tela, e o motivo quando está desligado. O menu que ele abre é o mesmo. Sem ele, como sempre.
   */
  soIcone?: boolean;
  /** só as marcas do Alterdata e do SCI, sem texto (o nome fica na dica) (Vitor, 21/12/2026: "coloca o icone do alterdata, e do sci" e "deixa so os icones"; os Arquivos do Vendas no cartão, fluxo novo) */
  marcas?: boolean;
  /**
   * com as marcas (Vitor, 21/12/2026: "se for o botao vitor deixa vitor na frente, ficaria 3 botoes pra mim no caso, pq as vezes a
   * pessoa nao tem o robo e tem que importar no layout alterdata"): o Excel da planilha no layout do Alterdata entre o robô e o
   * SCI. Quem tem o robô vê [Alterdata Vitor] [Excel] [SCI]; quem não tem, [Excel] [SCI].
   */
  baixarExcel?: () => void;
  /**
   * opcional (18/12/2026, TELA-2): onde o pedido com aoConcluir fica guardado até o robô terminar (no Infinitus, a empresa, o mês
   * e o banco). O nome do lote muda com as datas das linhas; sem isto, vale o lugar do lote.
   */
  lugar?: string;
}

const BAIXAR_PARA_O_ALTERDATA = 'Baixar a planilha para importar no Alterdata';

const chave = (p: PropsImportarNoAlterdata) => 'importarAlterdata|' + p.origem + '|' + p.codigo + '|' + p.lote;
function lembrado(k: string): string { try { return localStorage.getItem(k) || ''; } catch { return ''; } }
function lembrar(k: string, id: string) { try { localStorage.setItem(k, id); } catch { /* sem armazenamento */ } }
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const escaparHtml = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

export function BotaoImportarNoAlterdata(p: PropsImportarNoAlterdata) {
  const { modal, aviso } = useRetorno();
  const k = chave(p);
  // o pedido ainda não registrado vem antes do lembrado pelo lote (18/12/2026, TELA-2): o lote pode ter mudado de nome
  const lugar = p.lugar || k;
  const [id, setId] = useState(() => lerPendente(lugar)?.id || lembrado(k));
  const [estado, setEstado] = useState<ImportacaoNoAlterdata | null>(null);
  const [mandando, setMandando] = useState(false);
  // desligado para todos, menos para o dono do robô de PC (o botão Vitor)
  const IMPORTAR_DESLIGADO = importarDesligado();
  // o "Baixar para o SCI" (23/11/2026, docs/sci): para todos desde 25/11/2026 ("libera a planilha para fora do dev")
  const paraOSci = useBaixarParaOSci(p.empresa, p.origem, p.planilhaDoSci || p.planilha, p.aoConcluir ? (n, prontos) => p.aoConcluir?.('sci', n, undefined, prontos) : undefined, p.planoSci);
  // o SCI com o motivo próprio, quando a tela manda (17/12/2026); sem, o mesmo disabled do Alterdata
  const sciDesligado = p.motivoSci !== undefined ? !!p.motivoSci : !!p.disabled;
  const motivoDoSci = p.motivoSci !== undefined ? p.motivoSci : p.motivo;
  useEffect(() => { setId(lerPendente(lugar)?.id || lembrado(k)); setEstado(null); }, [k, lugar]);
  useEffect(() => {
    if (!id || IMPORTAR_DESLIGADO) return;
    return acompanharImportacao(id, setEstado, () => setEstado(null));
  }, [id, IMPORTAR_DESLIGADO]);

  const andando = !!estado && (estado.status === 'pendente' || estado.status === 'trabalhando');
  // o pedido feito com aoConcluir fica guardado pelo lugar (18/12/2026, TELA-2: antes era só a memória do botão, e sair do
  // Registro ou trocar o mês antes de o robô terminar perdia o registro). Quem montar o botão do mesmo lugar (a mesma empresa,
  // conta e período do lote) registra uma vez só; o "já estava importada" não conta. O aoConcluir que devolve false ainda não
  // pôde gravar (o mês carregando): o pendente fica para a próxima vez.
  const aoConcluir = p.aoConcluir;
  useEffect(() => {
    if (!aoConcluir) return;
    if (destinoDoPendente(lerPendente(lugar), estado) === 'esperar') return;
    // dentro da trava entre as abas (18/12/2026): duas abas do mesmo lugar não registram a mesma exportação duas vezes
    tratarPendente(lugar, pendente => {
      const destino = destinoDoPendente(pendente, estado);
      if (destino === 'esperar' || !pendente) return;
      if (destino === 'registrar' && aoConcluir('alterdata', pendente.linhas, pendente.chaves) === false) return;
      apagarPendente(lugar);
    });
  }, [estado, lugar, aoConcluir]);
  // 3 s sem o robô do PC conectar: cancela e o botão volta, com o erro (19/11/2026, "em todos os botoes vitor")
  const conexao = useConexaoDoRobo(estado && estado.id === id ? estado : null);
  const semCodigo = !p.codigo;
  const desligado = IMPORTAR_DESLIGADO || p.disabled || semCodigo || andando || mandando;
  const titulo = IMPORTAR_DESLIGADO ? MOTIVO_DESLIGADO : semCodigo ? 'A empresa não tem o código do Alterdata' : p.disabled ? p.motivo : andando ? 'O robô está importando' : (roboDePcDoUsuario() ? 'O robô do seu PC (' + roboDePcDoUsuario()!.rotulo + ') importa' : 'O robô do servidor importa') + ' estes lançamentos no Alterdata Contábil, no lote "MOVIMENTO" do ano, já existente';

  // o rótulo do botão do baixar: o ícone com o texto, ou só o do Excel (soIcone, 17/12/2026)
  const rotuloDoBaixar = (texto: string) => (p.soIcone
    ? <><LogoExcel /><span className="sr-only">{BAIXAR_PARA_O_ALTERDATA}</span></>
    : <><Icone nome="download" width={16} height={16} />{texto}</>);
  const classeDoBaixar = p.soIcone ? 'icon-btn' : 'btn btn-secondary';
  const dicaDoBaixar = (outra: string) => (p.disabled ? p.motivo : p.soIcone ? BAIXAR_PARA_O_ALTERDATA : outra);

  async function importar() {
    const pl = p.planilha();
    if (!pl || !pl.linhas || !p.codigo) return;
    // a tentativa anterior falhou depois do Concluir: pode ter entrado, e mandar de novo sem olhar lançaria em dobro
    const conferir = estado?.podeTerImportado === true;
    const ok = await modal<boolean>({
      icone: 'upload', titulo: conferir ? 'Já conferiu no Alterdata?' : 'Importar no Alterdata?',
      html: (conferir ? 'A importação anterior <b>pode ter entrado</b>. Confira o lote no Alterdata: se ela entrou, importar de novo lança em dobro.<br><br>' : '') + 'O robô vai importar <b>' + pl.linhas.toLocaleString('pt-BR') + (pl.linhas === 1 ? ' lançamento' : ' lançamentos') + '</b> na empresa <b>'
        + String(p.codigo) + '</b>, no lote <b>MOVIMENTO</b> do ano dos lançamentos, o que já existe no Alterdata (o robô não cria outro lote; sem ele, para e avisa).'
        // as linhas que já foram e ficaram de fora (17/12/2026), antes de a pessoa confirmar
        + (pl.aviso ? '<br><br>' + escaparHtml(pl.aviso.charAt(0).toUpperCase() + pl.aviso.slice(1)) + '.' : ''),
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: conferir ? 'Conferi, importar de novo' : 'Importar', valor: true, variante: 'btn-primary' }],
    });
    if (!ok) return;
    setMandando(true);
    conexao.limpar();
    try {
      const novo = await pedirImportacao({ codigo: p.codigo, empresa: p.empresa, lote: p.lote, origem: p.origem, planilha: pl.bytes, linhas: pl.linhas, ...(conferir ? { conferido: true } : {}) }, p.quem || '');
      lembrar(k, novo);
      if (p.aoConcluir) guardarPendente(lugar, { id: novo, linhas: pl.linhas, ...(pl.chaves ? { chaves: [...pl.chaves] } : {}) });
      if (!novo.startsWith('exemplo-')) marcarPedidoFeito(novo);
      setEstado(null);
      setId(novo);
    } catch (e) {
      aviso({ tom: 'erro', titulo: 'Não enviei ao robô', texto: (e as Error).message });
    } finally { setMandando(false); }
  }

  // desligado (18/11/2026: "remove importar direto do alterdata e deixa so baixar a planilha por enquanto"): some das telas; onde o
  // botão juntava as duas saídas, fica só o Baixar a planilha (as outras telas já têm o Baixar ao lado)
  if (IMPORTAR_DESLIGADO) {
    if (p.marcas && p.baixarExcel) {
      return (
        <span className="importar-alterdata">
          <BotaoDoExcel baixar={p.baixarExcel} disabled={p.disabled} motivo={p.motivo} />
          {paraOSci.ligado && (
            <button type="button" className="icon-btn" disabled={sciDesligado || paraOSci.ocupado} title={sciDesligado ? motivoDoSci : 'Baixar para o SCI'} onClick={paraOSci.baixar}>
              <MarcaDoSci /><span className="sr-only">Baixar para o SCI</span>
            </button>
          )}
        </span>
      );
    }
    if (!p.baixar) {
      if (!paraOSci.ligado) return null;
      return (
        <button type="button" className={p.marcas ? 'icon-btn' : 'btn btn-secondary'} disabled={sciDesligado || paraOSci.ocupado} title={sciDesligado ? motivoDoSci : p.marcas ? 'Baixar para o SCI' : 'A planilha que o SCI importa'} onClick={paraOSci.baixar}>
          {p.marcas ? <><MarcaDoSci /><span className="sr-only">Baixar para o SCI</span></> : <><Icone nome="download" width={16} height={16} />Baixar para o SCI</>}
        </button>
      );
    }
    if (paraOSci.ligado) {
      const baixar = p.baixar;
      return (
        <MenuSuspenso rotulo={rotuloDoBaixar('Baixar a planilha')} className={classeDoBaixar} semSeta={p.soIcone} flutuante direita largura={290}
          dica={dicaDoBaixar('Para o Alterdata ou para o SCI')}
          conteudo={fechar => (
            <>
              <button type="button" className="popover-item" role="menuitem" disabled={p.disabled} title={p.disabled ? p.motivo : undefined} onClick={() => { fechar(); baixar(); }}>
                <Icone nome="download" /><span className="popover-texto"><b>Baixar a planilha</b><br /><span className="hint">Você importa no Alterdata</span></span>
              </button>
                {paraOSci.ligado && (
                  <button type="button" className="popover-item" role="menuitem" disabled={sciDesligado || paraOSci.ocupado} title={sciDesligado ? motivoDoSci : undefined} onClick={() => { fechar(); paraOSci.baixar(); }}>
                    <Icone nome="download" /><span className="popover-texto"><b>Baixar para o SCI</b><br /><span className="hint">A planilha que o SCI importa</span></span>
                  </button>
                )}
            </>
          )} />
      );
    }
    return (
      <button type="button" className={classeDoBaixar} disabled={p.disabled} title={p.disabled ? p.motivo : BAIXAR_PARA_O_ALTERDATA} onClick={p.baixar}>
        {rotuloDoBaixar('Baixar a planilha')}
      </button>
    );
  }

  if (p.baixar) {
    const baixar = p.baixar;
    return (
      <span className="importar-alterdata">
        {mandando || andando ? (
          <button type="button" className="btn btn-secondary" disabled aria-busy="true"><span className="btn-spinner" />Importando no Alterdata</button>
        ) : (
          <MenuSuspenso rotulo={rotuloDoBaixar('Lançamentos')} className={classeDoBaixar} semSeta={p.soIcone} flutuante direita largura={290}
            dica={dicaDoBaixar('Importar no Alterdata daqui ou baixar a planilha')}
            conteudo={fechar => (
              <>
                <button type="button" className="popover-item" role="menuitem" disabled={desligado} title={titulo} onClick={() => { fechar(); void importar(); }}>
                  <Icone nome="upload" /><span className="popover-texto"><b>Importar direto no Alterdata</b><br /><span className="hint">{roboDePcDoUsuario() ? 'O robô do seu PC importa, no lote "MOVIMENTO" do ano, já existente' : 'O robô importa daqui, no lote "MOVIMENTO" do ano, já existente'}</span></span>
                </button>
                <button type="button" className="popover-item" role="menuitem" disabled={p.disabled} title={p.disabled ? p.motivo : undefined} onClick={() => { fechar(); baixar(); }}>
                  <Icone nome="download" /><span className="popover-texto"><b>Baixar a planilha</b><br /><span className="hint">Você importa no Alterdata</span></span>
                </button>
                {paraOSci.ligado && (
                  <button type="button" className="popover-item" role="menuitem" disabled={sciDesligado || paraOSci.ocupado} title={sciDesligado ? motivoDoSci : undefined} onClick={() => { fechar(); paraOSci.baixar(); }}>
                    <Icone nome="download" /><span className="popover-texto"><b>Baixar para o SCI</b><br /><span className="hint">A planilha que o SCI importa</span></span>
                  </button>
                )}
              </>
            )} />
        )}
        {conexao.erro ? <span className="badge badge-warn" role="status">{conexao.erro}</span> : estado && <SituacaoDaImportacao e={estado} />}
      </span>
    );
  }

  return (
    <span className="importar-alterdata">
      <button type="button" className="btn btn-secondary" disabled={desligado} title={p.marcas ? (desligado ? titulo : (estado?.status === 'pronto' || estado?.status === 'erro' ? 'Importar de novo no Alterdata' : 'Importar no Alterdata')) : titulo} onClick={() => void importar()} aria-busy={mandando || andando || undefined}>
        {mandando || andando ? <span className="btn-spinner" /> : p.marcas ? <MarcaAlterdata tamanho={16} /> : <Icone nome="upload" width={16} height={16} />}
        {p.marcas ? (roboDePcDoUsuario()?.rotulo || 'Robô') : estado?.status === 'pronto' || estado?.status === 'erro' ? 'Importar de novo no Alterdata' : 'Importar no Alterdata'}
      </button>
      {p.marcas && p.baixarExcel && <BotaoDoExcel baixar={p.baixarExcel} disabled={p.disabled} motivo={p.motivo} />}
      {paraOSci.ligado && (
        <button type="button" className={p.marcas ? 'icon-btn' : 'btn btn-secondary'} disabled={sciDesligado || paraOSci.ocupado} title={sciDesligado ? motivoDoSci : p.marcas ? 'Baixar para o SCI' : 'A planilha que o SCI importa'} onClick={paraOSci.baixar}>
          {p.marcas ? <><MarcaDoSci /><span className="sr-only">Baixar para o SCI</span></> : <><Icone nome="download" width={16} height={16} />Baixar para o SCI</>}
        </button>
      )}
      {conexao.erro ? <span className="badge badge-warn" role="status">{conexao.erro}</span> : estado && <SituacaoDaImportacao e={estado} />}
    </span>
  );
}

function SituacaoDaImportacao({ e }: { e: ImportacaoNoAlterdata }) {
  // o robô do PC ainda não viu o pedido: a barra carregando (19/11/2026); visto, na fila
  if (e.status === 'pendente' && !e.recebido && roboDePcDoUsuario()) {
    return (
      <span className="importar-alterdata-andamento" role="status" aria-live="polite">
        <span className="imp-robo-barra conectando" style={{ width: 120 }}><span /></span>
        <span className="hint">Conectando ao robô de {roboDePcDoUsuario()!.rotulo}…</span>
      </span>
    );
  }
  if (e.status === 'pendente') return <span className="hint" role="status">Na fila do robô do Alterdata…</span>;
  if (e.status === 'trabalhando') {
    return (
      <span className="importar-alterdata-andamento" role="status" aria-live="polite">
        <span className="tarefas-barra fgts-barra andando"><span style={{ width: e.pct + '%' }} /></span>
        <span className="hint">{e.pct}% · {e.etapa && e.etapa !== 'começando' ? maiuscula(e.etapa) : 'Começando…'}{e.clique ? ' · clicando em: ' + e.clique : ''}</span>
      </span>
    );
  }
  if (e.status === 'pronto') {
    return <span className="badge badge-ok" role="status" title={e.resultado}><Icone nome="check" width={13} height={13} />{e.mesmoQue ? 'Já estava importada' : 'Importado no Alterdata'}</span>;
  }
  if (e.podeTerImportado) return <span className="badge badge-warn" role="status" title={e.erro}>Pode ter importado: confira o lote no Alterdata</span>;
  if (e.status === 'cancelado') return <span className="hint">Cancelado</span>;
  return <span className="badge badge-warn" role="status" title={e.erro}>Não importou: {e.erro.replace(/^o Alterdata não importou:\s*/i, '').slice(0, 160)}</span>;
}

/** A logo do SCI (a do SCI Report) no tamanho do ícone do botão. */
function MarcaDoSci() {
  return <span aria-hidden="true" style={{ width: 16, height: 16, display: 'inline-flex' }}><LogoSciReport /></span>;
}

/** O Excel da planilha no layout do Alterdata, só o ícone (o nome na dica). */
function BotaoDoExcel({ baixar, disabled, motivo }: { baixar: () => void; disabled?: boolean; motivo?: string }) {
  return (
    <button type="button" className="icon-btn" disabled={disabled} title={disabled ? motivo : BAIXAR_PARA_O_ALTERDATA} onClick={baixar}>
      <LogoExcel /><span className="sr-only">{BAIXAR_PARA_O_ALTERDATA}</span>
    </button>
  );
}
