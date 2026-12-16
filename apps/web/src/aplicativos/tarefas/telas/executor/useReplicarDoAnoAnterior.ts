// O "Replicar do ano anterior" na etapa (09/12/2026, Vitor: "o robô puxaria o movimento do ano anterior, veria a contrapartida
// e copiaria, replicando os lançamentos"). Para uma conta: o robô do PC puxa o razão do ano anterior inteiro e o do ano atual
// até o último mês da tarefa; o core (tarefas/regras/replicarDoAnoAnterior.ts) acha os padrões e monta o que falta, com o
// valor da guia do Controle de tributos do Fiscal quando tem; a tela mostra a prévia e, com o ok, manda a planilha ao robô,
// que importa no lote MOVIMENTO [ano] que já existe (nunca cria lote; nunca "inserir"). Importou: o robô puxa o razão do ano
// atual de novo e a tela diz se bateu. Só para o dono do robô de PC (o PC é dele).
import { creditor, formatos, releitura, tarefas as t } from '@nads/core';
import { baixarBytes, useRetorno } from '@nads/ui';
import { useEffect, useMemo, useState } from 'react';
import { useGuardado } from '../../../../comum/guardado';
import { ligadoAoBanco } from '../../../../comum/modoDesenvolvedor';
import { acompanharImportacao, pedirImportacao, type ImportacaoNoAlterdata } from '../../../../comum/importarNoAlterdata';
import { useControleTributos } from '../../dados/repo';
import { ouvirRazoesDaConta, pedirRazaoDaConta, planilhaDoFiscal, roboDePcDoUsuario, type PedidoDoRazaoDaConta } from '../../dados/notasDoFiscal.firestore';
import { contasPeloNome, usePlanoDaEmpresa } from './useContaDoTipo';

const ANDANDO = ['pendente', 'pendentePc', 'trabalhando'];
const reais = formatos.reais;
const limpo = (erro: string) => erro.replace(/\s*\(tela \d+x\d+;[\s\S]*$/, '');
const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// a conta de cada etapa, pelo nome no plano (as etapas do Passivo com conta própria)
const TIPO_DA_ETAPA: Record<string, string> = { simples: 'simples', honorarios: 'honorarios', 'pro-labore': 'prolabore', emprestimos: 'emprestimos', folha: 'salarios' };
// as contas que costumam se repetir todo ano: os atalhos da tela, quando a empresa tem
const COSTUMEIRAS = /\b(pis|cofins|icms|irpj|csll|iss|simples( nacional)?)\b.*\b(recolher|pagar)\b|\blucros?\b.*\bdistribuir\b/i;
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

interface Razao { id: string; razao: t.RazaoDaConta | null; vazio?: boolean }
interface Estado {
  anterior: Razao | null;
  atual: Razao | null;
  /** a importação mandada e os lançamentos dela */
  importacao: { id: string; mandados: t.LancamentoReplicado[] } | null;
  /** o razão do ano atual puxado de novo depois da importação, e o que não apareceu */
  conferencia: { id: string; faltaram: t.LancamentoReplicado[] | null } | null;
}
const VAZIO: Estado = { anterior: null, atual: null, importacao: null, conferencia: null };

export function useReplicarDoAnoAnterior(o: { empresa: string; codigo: number | null; meses: readonly string[]; etapa: string }) {
  const { modal } = useRetorno();
  const doPc = roboDePcDoUsuario();
  // nos exemplos (sem banco), com os razões de teste: a tela inteira anda, a importação de mentira e a conferência também
  const exemplo = !ligadoAoBanco();
  const disponivel = (!!doPc || exemplo) && !!o.codigo && !!o.empresa;
  const plano = usePlanoDaEmpresa(disponivel ? o.empresa : '', o.codigo);
  const periodos = t.periodosDaReplicacao(o.meses);
  const ano = periodos ? periodos.atual.de.slice(0, 4) : '';
  const sugerida = TIPO_DA_ETAPA[o.etapa] ? contasPeloNome(TIPO_DA_ETAPA[o.etapa], plano)[0]?.codigo || '' : '';
  const [escolhida, setConta] = useGuardado<string>('replicar-conta|' + o.codigo + '|' + o.etapa, '');
  const conta = escolhida || sugerida;
  const nomeDaConta = (c: string) => plano.find(x => x.codigo === c)?.nome || '';
  const [estado, setEstado] = useGuardado<Estado>('replicar|' + o.codigo + '|' + conta + '|' + ano, VAZIO);
  // a escolha de cada linha (marcada ou não) e o valor digitado, pela chave da linha
  const [marcas, setMarcas] = useGuardado<Record<string, boolean>>('replicar-marcas|' + o.codigo + '|' + conta + '|' + ano, {});
  const [digitados, setDigitados] = useGuardado<Record<string, string>>('replicar-valores|' + o.codigo + '|' + conta + '|' + ano, {});
  const [documentos, setDocumentos] = useGuardado<Record<string, string>>('replicar-documentos|' + o.codigo + '|' + conta + '|' + ano, {});
  const [doBanco, setDoBanco] = useState<PedidoDoRazaoDaConta[]>([]);
  const [importacao, setImportacao] = useState<ImportacaoNoAlterdata | null>(null);
  const [falha, setFalha] = useState('');
  // o razão que o robô trouxe e o nads não leu (veio vazio, 11/12/2026, a 66): é erro, e o Puxar volta a funcionar
  const [naoLidos, setNaoLidos] = useState<readonly string[]>([]);
  const [pedindo, setPedindo] = useState(false);
  const controle = useControleTributos();

  useEffect(() => {
    if (!disponivel || !o.codigo || exemplo) return;
    return ouvirRazoesDaConta(o.codigo, setDoBanco, e => setFalha(e.message));
  }, [disponivel, o.codigo, exemplo]);
  const pedido = (r: { id: string } | null) => (r ? doBanco.find(x => x.id === r.id) || null : null);

  // o razão que voltou do robô: lido uma vez e guardado (sem movimento = o razão vazio)
  useEffect(() => {
    const ler = (qual: 'anterior' | 'atual' | 'conferencia') => {
      const r = estado[qual];
      if (!r || ('razao' in r && r.razao) || ('vazio' in r && r.vazio) || ('faltaram' in r && r.faltaram)) return;
      const p = pedido(r);
      if (!p) return;
      const usar = (razao: t.RazaoDaConta | null) => setEstado(e => {
        if (qual !== 'conferencia') return { ...e, [qual]: { id: r.id, razao, vazio: !razao } };
        // a conferência: o razão novo passa a ser o do ano atual, e o que foi mandado e não apareceu fica à vista
        const faltaram = e.importacao ? (razao ? t.naoApareceram(e.importacao.mandados, razao) : e.importacao.mandados) : [];
        return { ...e, atual: { id: r.id, razao, vazio: !razao }, conferencia: { id: r.id, faltaram } };
      });
      if (p.status === 'erro' && p.semMovimento) { usar(null); return; }
      if (p.status !== 'pronto' || !p.arquivo) return;
      planilhaDoFiscal(p)
        .then(async f => usar(releitura.lerRazao(await f.arrayBuffer(), f.name)))
        .catch((e: unknown) => { setNaoLidos(l => [...l, r.id]); setFalha('Não consegui ler o razão do robô: ' + (e instanceof Error ? e.message : String(e)) + ' Puxe de novo.'); });
    };
    ler('anterior'); ler('atual'); ler('conferencia');
  }, [doBanco, estado]); // eslint-disable-line react-hooks/exhaustive-deps

  // a importação mandada: acompanha; pronta, o robô puxa o razão do ano atual de novo (a conferência)
  useEffect(() => {
    if (!estado.importacao) { setImportacao(null); return; }
    return acompanharImportacao(estado.importacao.id, setImportacao, e => setFalha(e.message));
  }, [estado.importacao?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (importacao?.status !== 'pronto' || !estado.importacao || estado.conferencia || !periodos || !o.codigo) return;
    if (exemplo) { setEstado(e => ({ ...e, conferencia: { id: 'exemplo', faltaram: [] } })); return; }
    void pedirRazaoDaConta({ codigo: o.codigo, empresa: o.empresa, conta, competencia: periodos.atual.de, ate: periodos.atual.ate })
      .then(id => setEstado(e => ({ ...e, conferencia: { id, faltaram: null } })))
      .catch((e: unknown) => setFalha(e instanceof Error ? e.message : String(e)));
  }, [importacao?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const situacao = (r: Razao | null) => {
    if (!r) return null;
    const p = pedido(r);
    if (r.razao || r.vazio) return { tom: 'ok' as const, texto: r.razao ? r.razao.lancamentos.length.toLocaleString('pt-BR') + ' lançamentos' : 'sem movimento' };
    if (!p || ANDANDO.includes(p.status)) return { tom: 'andando' as const, texto: p?.status === 'trabalhando' ? (p.etapa || 'puxando') + (p.pct ? ' (' + Math.round(p.pct) + '%)' : '') : 'na fila do robô' };
    if (p.status === 'erro') return { tom: 'erro' as const, texto: limpo(p.erro) || 'o robô não puxou' };
    if (naoLidos.includes(r.id)) return { tom: 'erro' as const, texto: 'veio vazio' };
    if (p.status === 'pronto') return { tom: 'andando' as const, texto: 'lendo' };
    return { tom: 'erro' as const, texto: 'cancelado' };
  };
  const anterior = situacao(estado.anterior);
  const atual = situacao(estado.atual);
  const conferindo = situacao(estado.conferencia ? { id: estado.conferencia.id, razao: null, vazio: !!estado.conferencia.faltaram } : null);
  const importando = !!estado.importacao && (!importacao || ['pendente', 'trabalhando'].includes(importacao.status));
  const ocupado = pedindo || anterior?.tom === 'andando' || atual?.tom === 'andando' || importando || conferindo?.tom === 'andando';

  // o valor da guia: a coluna do Controle de tributos pelo nome da conta (PIS, COFINS, ICMS…); os lucros não têm
  // (sem o nome ainda, o plano carregando: pelos históricos das provisões do razão do ano anterior)
  const nome = nomeDaConta(conta);
  const pelosHistoricos = useMemo(() => (estado.anterior?.razao ? t.colunaPeloRazao(estado.anterior.razao) : ''), [estado.anterior?.razao]);
  const coluna = nome ? t.colunaDoControleDaConta(nome) : pelosHistoricos;
  const valorDoMes = (competencia: string): number | null => {
    if (!coluna || !o.codigo) return null;
    return formatos.numeroDigitado(controle.doMes(competencia).linhas.get(o.codigo)?.valores[coluna] || '');
  };
  const prontos = !!(estado.anterior?.razao && (estado.atual?.razao || estado.atual?.vazio));
  const replicacao = useMemo(() => {
    if (!prontos || !periodos || !estado.anterior?.razao) return null;
    const meses = t.competenciasDoAno(Number(ano)).filter(m => m <= periodos.atual.ate);
    return t.replicarDoAnoAnterior({ conta, anterior: estado.anterior.razao, atual: estado.atual?.razao || null, meses, valorDoMes });
  }, [prontos, estado.anterior, estado.atual, conta, ano, periodos?.atual.ate, controle.versao(), coluna]); // eslint-disable-line react-hooks/exhaustive-deps

  const linhas = (replicacao?.faltam || []).map(l => {
    const digitado = digitados[l.chave];
    const valor = digitado != null && digitado.trim() ? t.valorDigitado(digitado) : l.valor;
    return { ...l, valor, documento: documentos[l.chave] ?? l.documento, digitado: digitado ?? (l.valor != null ? t.valorDoLancamento(l.valor) : ''), marcada: marcas[l.chave] ?? !l.banco };
  });
  // o pré-controle (Vitor, 09/12/2026: "um pre controle do usuario evitaria erros"): só vai o que está marcado, e nada vai ao robô
  // enquanto uma linha marcada estiver sem valor (preencha ou desmarque)
  const escolhidas = linhas.filter(l => l.marcada && l.valor != null);
  const semValor = linhas.filter(l => l.marcada && l.valor == null).length;
  const planilha = () => creditor.planilhaDeImportacao(t.linhasDaReplicacao(escolhidas));

  async function puxar() {
    if (!disponivel || !o.codigo || !periodos || ocupado) return;
    if (!/^\d{1,10}$/.test(conta)) { setFalha('Escolha a conta (o código).'); return; }
    setFalha('');
    if (exemplo) {
      const d = t.razoesDeTeste(Number(ano));
      setEstado({ ...VAZIO, anterior: { id: 'exemplo-anterior', razao: d.anterior }, atual: { id: 'exemplo-atual', razao: d.atual } });
      return;
    }
    setPedindo(true);
    try {
      const idAnt = await pedirRazaoDaConta({ codigo: o.codigo, empresa: o.empresa, conta, competencia: periodos.anterior.de, ate: periodos.anterior.ate });
      const idAtual = await pedirRazaoDaConta({ codigo: o.codigo, empresa: o.empresa, conta, competencia: periodos.atual.de, ate: periodos.atual.ate });
      setEstado({ ...VAZIO, anterior: { id: idAnt, razao: null }, atual: { id: idAtual, razao: null } });
    } catch (e) { setFalha(e instanceof Error ? e.message : String(e)); } finally { setPedindo(false); }
  }

  async function importar() {
    if (!disponivel || !o.codigo || ocupado || !escolhidas.length) return;
    if (semValor) { setFalha('Preencha o valor ou desmarque ' + (semValor === 1 ? 'a linha sem valor' : 'as ' + semValor + ' linhas sem valor') + ' antes de importar.'); return; }
    const total = escolhidas.reduce((n, l) => n + (l.valor || 0), 0);
    const ok = await modal<boolean>({
      icone: 'robo', titulo: 'Importar no Alterdata?',
      html: [
        '<b>Empresa</b> ' + esc(o.codigo + ' · ' + o.empresa), '<b>Conta</b> ' + esc(conta + (nomeDaConta(conta) ? ' · ' + nomeDaConta(conta) : '')),
        '<b>Lançamentos</b> ' + escolhidas.length + ' · ' + esc(reais(total)),
        ...escolhidas.slice(0, 12).map(l => esc(l.data + ' · D ' + l.debito + ' / C ' + l.credito + ' · ' + reais(l.valor || 0) + ' · ' + l.historico + (l.documento ? ' · doc. ' + l.documento : ''))),
        ...(escolhidas.length > 12 ? ['… e mais ' + (escolhidas.length - 12)] : []),
        '', esc('O robô do PC' + (doPc?.rotulo ? ' (' + doPc.rotulo + ')' : '') + ' importa a planilha no lote MOVIMENTO ' + ano + ' que já existe e depois puxa o razão de novo para conferir.'),
      ].join('<br>'),
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Importar', valor: true, variante: 'btn-primary' }],
    });
    if (!ok) return;
    setFalha(''); setPedindo(true);
    try {
      const bytes = planilha();
      const id = await pedirImportacao({ codigo: o.codigo, empresa: o.empresa, lote: 'MOVIMENTO ' + ano, origem: 'replicar', planilha: bytes, linhas: escolhidas.length }, '');
      setEstado(e => ({ ...e, importacao: { id, mandados: escolhidas.map(({ digitado: _d, marcada: _m, ...l }) => l) }, conferencia: null }));
    } catch (e) { setFalha(e instanceof Error ? e.message : String(e)); } finally { setPedindo(false); }
  }

  const ultimoAtual = estado.atual?.razao?.lancamentos.at(-1) || null;
  return {
    disponivel, rotulo: doPc?.rotulo || '', ano, anoAnterior: ano ? String(Number(ano) - 1) : '', ateMes: periodos ? t.rotuloNumericoCompetencia(periodos.atual.ate) : '',
    conta, setConta: (c: string) => { setConta(c.replace(/\D/g, '').slice(0, 10)); },
    nomeDaConta: nomeDaConta(conta),
    /** as contas do plano para escolher (as costumeiras primeiro) e os atalhos */
    contas: plano, atalhos: plano.filter(c => COSTUMEIRAS.test(semAcento(c.nome)) && !/parcelament|antecip/i.test(semAcento(c.nome))).slice(0, 8),
    temGuia: !!coluna,
    anterior, atual, ocupado, erro: falha, limparErro: () => setFalha(''),
    puxar: () => { void puxar(); }, importar: () => { void importar(); },
    replicacao, linhas, escolhidas: escolhidas.length, semValor,
    totalEscolhido: reais(escolhidas.reduce((n, l) => n + (l.valor || 0), 0)),
    saldoAtual: ultimoAtual ? t.valorComLado(ultimoAtual.saldo) : '',
    marcar: (chave: string, v: boolean) => setMarcas(m => ({ ...m, [chave]: v })),
    digitar: (chave: string, v: string) => setDigitados(d => ({ ...d, [chave]: v.replace(/[^\d.,]/g, '').slice(0, 15) })),
    documentar: (chave: string, v: string) => setDocumentos(d => ({ ...d, [chave]: v.replace(/[^\d.\-/]/g, '').slice(0, 25) })),
    /** pode importar: alguma marcada e nenhuma marcada sem valor */
    podeImportar: escolhidas.length > 0 && !semValor,
    baixar: () => { if (escolhidas.length) baixarBytes(planilha(), 'replicar-' + o.codigo + '-' + conta + '-' + ano + '.xls', creditor.TIPO_XLS); },
    /** a importação e a conferência depois dela */
    importacao: estado.importacao ? {
      status: importacao?.status || 'pendente', etapa: importacao?.etapa || '', pct: importacao?.pct || 0, erro: importacao?.erro || '', resultado: importacao?.resultado || '',
      mandados: estado.importacao.mandados.length,
      conferindo: conferindo?.tom === 'andando' ? conferindo.texto : '',
      erroDaConferencia: conferindo?.tom === 'erro' ? conferindo.texto : '',
      faltaram: estado.conferencia?.faltaram || null,
    } : null,
    /** o razão do ano atual (o puxado de novo depois da importação, quando houver): o "Dar F7 nos zerados" usa */
    razaoAtual: estado.atual?.razao || null, codigo: o.codigo, empresa: o.empresa,
    /** recomeçar (outra conta, ou puxar de novo) */
    limpar: () => { setEstado(VAZIO); setFalha(''); },
  };
}

export type ReplicarDoAnoAnterior = ReturnType<typeof useReplicarDoAnoAnterior>;
