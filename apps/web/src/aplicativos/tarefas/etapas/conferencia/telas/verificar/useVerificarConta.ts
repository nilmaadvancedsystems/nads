// ViewModel do Verificar por conta (página escondida, aberta pelo "Revisar" do Relatório).
// O relatório da conta nunca é salvo: fica só em sessão.verificar e some ao sair da página.
// Origem: conferencia.html vc/vcReset/vcMulti/vcCodigos/vcRotuloContas (~L3701-3712),
// vcRenderMulti (~L3717), vcCarregarContas (~L3858), vcFaltando (~L3890), leitura do relatório
// na hora da escolha (~L3918-3943), vcMontarCfopSelect (~L3944-3977), Conferir (~L3980-4108),
// vcRenderResultado (~L4122-4205), Reimportar (~L4210-4216), Ok (~L4217), Conferido (~L4218-4224),
// Baixar resultado (~L4225-4246), Limpar (~L4247-4257), Voltar (~L1883).
import { conferencia as c } from '@nads/core';
import { useRetorno, type BotaoModal } from '@nads/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { nomeDoLote } from '../../../../../../comum/importarNoAlterdata';
import { roboDePcDoUsuario } from '../../../../dados/notasDoFiscal.firestore';
import { useSessao, VERIFICAR_VAZIO, type EstadoVerificar } from '../../casca/sessao';
import { useMarcarForaDoPadrao } from '../relatorio/useMarcarForaDoPadrao';

export const VC_LIMITE_LINHAS = 300;

/** O que aparece embaixo do campo do relatório enquanto lê / quando dá erro. */
export interface InfoRelatorio { tom: 'lendo' | 'erro'; titulo?: string; texto?: string }

/** Tudo que o original recalculava no vcEnter a partir do vc + empresa. */
function derivar(e: c.Empresa, v: EstadoVerificar) {
  const contasPlano = c.contasVerificaveis(e);
  const grupo = v.contas.map(cod => contasPlano.find(a => a.codigo === cod)).filter((a): a is c.Conta => !!a);
  const conta = grupo[0] || null;
  const multi = grupo.length > 1;
  const codigos = multi ? grupo.map(a => a.codigo) : conta ? [conta.codigo] : [];
  const servTipo = conta ? c.servicoDaContaVerificar(e, conta.codigo) : null;
  const opcoes = c.opcoesCfop(e, conta, codigos);
  const cfopGrupo = servTipo || !opcoes.chaves.length ? v.cfopGrupo
    : opcoes.vinculada || (v.cfopGrupo && opcoes.chaves.indexOf(v.cfopGrupo) > -1 ? v.cfopGrupo : null);
  const rotulo = c.rotuloContas(multi ? grupo : conta ? [conta] : []);
  return { contasPlano, grupo, conta, multi, codigos, servTipo, opcoes, cfopGrupo, rotulo };
}

export function useVerificarConta() {
  const s = useSessao();
  const acoes = useMarcarForaDoPadrao();
  const { toast, modal, aviso } = useRetorno();
  const e = s.empresa;
  const v = s.verificar;
  const d = derivar(e, v);
  // o fora do padrão da conta só de novo quando a empresa, as contas, ou o filtro mudam (19/10/2026)
  const codigosDaConta = d.codigos.join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const foraDoPadrao = useMemo(() => montarForaDoPadrao(e, s, d.codigos), [e, codigosDaConta, s.filtro]);

  const [info, setInfo] = useState<Record<string, InfoRelatorio>>({});
  const [comparando, setComparando] = useState(false);
  const [abrirArquivo, setAbrirArquivo] = useState<{ codigo: string; n: number } | null>(null);
  const [seqResultado, setSeqResultado] = useState(0);
  const reimportando = useRef(false);
  // o estado mais novo, para depois do await da leitura do arquivo
  const vRef = useRef(v);
  useEffect(() => { vRef.current = v; });
  // a volta sozinha ao Relatório: quem sai da tela antes não é puxado de volta
  const voltaSozinha = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(voltaSozinha.current), []);

  // ---------- relatório da conta: lido assim que o arquivo é escolhido ----------
  async function escolherRelatorio(codigo: string, f: File | null) {
    if (!f) return;
    const multi = d.multi;
    setInfo(i => ({ ...i, [codigo]: { tom: 'lendo' } }));
    if (!multi) { const nv = { ...vRef.current, razaoNome: { ...vRef.current.razaoNome, [codigo]: f.name } }; vRef.current = nv; s.setVerificar(nv); }
    const erro = (titulo: string, texto: string) => setInfo(i => ({ ...i, [codigo]: { tom: 'erro', titulo, texto } }));
    try {
      const tabela = c.lerPlanilha(await f.arrayBuffer());
      const linhas = c.lerRazao(tabela);
      if (!linhas.length) {
        if (reimportando.current) { reimportando.current = false; toast('Não achei lançamentos nesse arquivo.'); }
        // só o cabeçalho: o Alterdata não trouxe nada (03/12/2026: um filtro que ficou na consulta esvaziou o razão da 31001 da 237)
        const preenchidas = tabela.filter(r => (r || []).some(x => String(x ?? '').trim() !== '')).length;
        erro('Não achei lançamentos nesse arquivo', preenchidas <= 1
          ? 'O razão veio vazio, só com o cabeçalho: o Alterdata não trouxe lançamentos dessa conta no período. Peça ao robô de novo; se continuar vazio, a conta não tem movimento no período.'
          : 'Confira se o relatório tem uma coluna de histórico ou de valor.');
        return;
      }
      const atual = vRef.current;
      const nv: EstadoVerificar = { ...atual, razaoPorConta: { ...atual.razaoPorConta, [codigo]: linhas }, razaoNome: { ...atual.razaoNome, [codigo]: f.name } };
      vRef.current = nv;
      s.setVerificar(nv);
      setInfo(i => { const n = { ...i }; delete n[codigo]; return n; });
      if (reimportando.current) { reimportando.current = false; conferir(nv); }
    } catch (err) {
      if (reimportando.current) { reimportando.current = false; toast('Não deu para ler o arquivo.'); }
      erro('Não deu para ler o arquivo', err instanceof Error ? err.message : '');
    }
  }

  function escolherCfop(valor: string) {
    s.setVerificar(x => ({ ...x, cfopGrupo: valor || null }));
  }

  // ---------- comparar ----------
  function conferir(vv: EstadoVerificar = v, emp: c.Empresa = e) {
    if (comparando) return;
    const dd = derivar(emp, vv);
    const falta = c.faltaParaConferir({
      temPlano: dd.contasPlano.length > 0, conta: dd.conta, multi: dd.multi,
      algumRelatorio: dd.grupo.some(a => vv.razaoPorConta[a.codigo]),
      relatorioUnico: !!dd.conta && (vv.razaoPorConta[dd.conta.codigo] || []).length > 0,
      servTipo: dd.servTipo, qtdNotasServ: dd.servTipo ? c.notasServicoDaConta(emp, dd.servTipo, dd.codigos).length : 0,
      cfopGrupo: dd.cfopGrupo,
    });
    if (falta.length) {
      aviso({ tom: 'erro', titulo: 'Falta preencher antes de conferir', texto: falta.join(' · ') });
      return;
    }
    setComparando(true);
    // adia um instante só pra desenhar o "Comparando…" antes de travar com a conta
    setTimeout(() => {
      try {
        let r: c.ResultadoVerificacao;
        try {
          r = c.conferirConta({ empresa: emp, contas: dd.multi ? dd.grupo : [dd.conta as c.Conta], razaoPorConta: vv.razaoPorConta, cfopGrupo: dd.cfopGrupo, servTipo: dd.servTipo, periodo: s.filtro });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          toast(msg === 'Escolha o CFOP antes de conferir.' ? msg : 'Não deu para comparar: ' + msg);
          return;
        }
        const limpo = c.semPendencias(r);
        // só bem do ativo e ICMS: aponta, mas a conta fica Ok (Vitor, 13/10/2026: "dá o ok e tchau")
        const passa = c.soPendenciasQuePassam(r);
        const rotConta = (dd.multi ? 'Contas ' : 'Conta ') + dd.rotulo;
        const agora = new Date();
        s.aplicar(x => dd.codigos.reduce((y, cod) => {
          if (limpo) return c.gravarVerificacao(y, s.filtro, cod, 'ok', rotConta + ' · relatório sem pendências', agora);
          if (passa) return c.gravarVerificacao(y, s.filtro, cod, 'ok', rotConta + ' · só bens do ativo e ICMS (conferir mais adiante)', agora);
          if (c.verifEstado(y, s.filtro, cod) === 'ok') return c.gravarVerificacao(y, s.filtro, cod, null, rotConta + ' · voltou a ter pendências', agora);
          return y;
        }, x));
        const nv: EstadoVerificar = { ...vv, cfopGrupo: dd.cfopGrupo, resultado: r, abaRes: 'todas' };
        vRef.current = nv;
        s.setVerificar(nv);
        setSeqResultado(x => x + 1);
        // conferiu sem pendência (na primeira vez ou reconferindo): em 3,5s volta sozinho pro Relatório com a conta Ok. Sem o
        // "Tudo certo!" no topo (Vitor, 08/10/2026: só o verde "Nenhuma pendência nessa conta" do resultado). O "Ok" é sempre o sistema que grava (linha 114
        // acima) — não existe botão que o usuário use pra dar Ok na mão.
        if (limpo) {
          clearTimeout(voltaSozinha.current);
          voltaSozinha.current = setTimeout(() => s.irPara('movimento/relatorio'), 3500);
        }
      } finally {
        setComparando(false);
      }
    }, 30);
  }

  // ---------- resultado ----------
  function escolherAba(aba: string) {
    s.setVerificar(x => ({ ...x, abaRes: aba }));
  }

  /**
   * O Vitor no reconferir (30/11/2026: "No corrigir, quero reconferir, deixa a opcao vitor tbm"): o robô puxa o razão da conta de
   * novo e, quando ele chega (escolherRelatorio), confere na hora, como o arquivo escolhido de novo.
   */
  function reconferirPeloRobo(pedir: () => void) {
    reimportando.current = true;
    pedir();
  }
  /** As contas do reconferir pelo robô: a conta, a da aba aberta ou, em "todas", cada uma do grupo */
  const contasDoReconferir = !d.multi ? (d.conta ? [d.conta.codigo] : []) : v.abaRes && v.abaRes !== 'todas' ? [v.abaRes] : d.grupo.map(a => a.codigo);

  /** "Corrigi, quero reconferir": escolhe o relatório de novo e já confere. */
  async function reimportar() {
    const abrir = (codigo: string) => { reimportando.current = true; setAbrirArquivo({ codigo, n: Date.now() }); };
    if (!d.multi) { if (d.conta) abrir(d.conta.codigo); return; }
    if (v.abaRes && v.abaRes !== 'todas') { abrir(v.abaRes); return; }
    const botoes: BotaoModal<string | null>[] = [{ rotulo: 'Cancelar', valor: null, variante: 'btn-outline' }];
    for (const a of d.grupo) botoes.push({ rotulo: 'Conta ' + a.codigo, valor: a.codigo, variante: 'btn-primary' });
    const cod = await modal<string | null>({ icone: 'upload', titulo: 'Qual relatório você corrigiu?', botoes });
    if (cod) abrir(cod);
  }

  /**
   * A nota que não vai para o Contábil (Vitor, 22/10/2026: nos CFOPs 1949 e 2949, "a maioria das vezes é água, mas tem nota
   * que realmente não vai"): marca (ou desfaz) e confere de novo na hora.
   */
  function naoVaiParaOContabil(chave: string, nota: string, marcar: boolean) {
    const agora = new Date();
    const texto = 'NF ' + nota + (marcar ? ' · não vai para o Contábil' : ' · volta para a conferência');
    const nova = c.marcarNotaNaoContabil(e, chave, marcar, texto, agora);
    s.aplicar(x => c.marcarNotaNaoContabil(x, chave, marcar, texto, agora));
    toast(marcar ? 'NF ' + nota + ': não vai para o Contábil.' : 'NF ' + nota + ' voltou para a conferência.');
    conferir(vRef.current, nova);
  }

  function alternarConferido() {
    if (!d.conta) return;
    const rot = (d.multi ? 'Contas ' : 'Conta ') + d.rotulo;
    const on = ['conferido', 'direto'].includes(c.verifEstado(e, s.filtro, d.conta.codigo) || '');
    const agora = new Date();
    s.aplicar(x => d.codigos.reduce((y, cod) => c.gravarVerificacao(y, s.filtro, cod, on ? null : 'conferido', rot + (on ? ' · conferido desfeito' : ' · conferida com pendências'), agora), x));
    toast(on ? 'Desfeito — a conta volta a mostrar a diferença.' : 'Conta marcada como conferida.');
  }

  /**
   * O Conferido direto do formulário, sem o relatório da conta (Vitor, 07/12/2026: "deixa eu dar conferido direto daqui", "quero dar
   * check logo e ir para próxima etapa"): grava e volta para o Relatório. Já conferida, desfaz e fica na tela. Só na conta do dono do
   * robô do PC, como o botão Vitor: para os outros, a conta continua pedindo o relatório.
   */
  const podeConferirDireto = !!d.conta && !!roboDePcDoUsuario();
  const conferidaDireto = !!d.conta && c.verifEstado(e, s.filtro, d.conta.codigo) === 'direto';
  function conferirDireto() {
    if (!d.conta || !podeConferirDireto) return;
    const rot = (d.multi ? 'Contas ' : 'Conta ') + d.rotulo;
    const agora = new Date();
    s.aplicar(x => d.codigos.reduce((y, cod) => c.gravarVerificacao(y, s.filtro, cod, conferidaDireto ? null : 'direto', rot + (conferidaDireto ? ' · conferido desfeito' : ' · conferida sem o relatório da conta'), agora), x));
    toast(conferidaDireto ? 'Desfeito — a conta volta a mostrar a diferença.' : 'Conta marcada como conferida.');
    if (!conferidaDireto) s.irPara('movimento/relatorio');
  }

  /** A planilha completa do resultado (Vitor, 22/10/2026): o resumo e uma aba para cada pendência. */
  function planilha(): { bytes: Uint8Array; nome: string } | null {
    if (!v.resultado) return null;
    const p = s.filtro;
    const periodo = p.dataDe && p.dataAte ? p.dataDe + ' a ' + p.dataAte : p.dataDe ? 'desde ' + p.dataDe : p.dataAte ? 'até ' + p.dataAte : '';
    return { bytes: c.planilhaVerificacao(v.resultado, { empresa: s.nome, periodo }), nome: c.nomePlanilhaVerificacao(s.nome, v.resultado.conta.codigo) };
  }

  /**
   * Os lançamentos das notas faltando, no padrão de importação do Alterdata, copiados do razão da conta (Vitor, 22/10/2026).
   * A nota de participante sem lançamento na conta não vai: o aviso lista as que ficaram para lançar à mão.
   */
  function lancamentosFaltando(): { bytes: Uint8Array; nome: string; linhas: number } | null {
    if (!v.resultado) return null;
    const l = c.lancamentosFaltando(v.resultado);
    if (l.semConta.length) {
      aviso({
        tom: l.lancamentos.length ? 'info' : 'erro',
        titulo: (l.semConta.length === 1 ? '1 nota ficou' : l.semConta.length + ' notas ficaram') + ' fora do arquivo',
        texto: 'O participante ainda não tem lançamento nessa conta, então não sei a conta dele: ' + l.semConta.map(n => 'NF ' + n.numero + ' · ' + n.nome).join(', ') + '.',
      });
    }
    if (!l.lancamentos.length) return null;
    return { bytes: c.planilhaLancamentosFaltando(l), nome: c.nomeLancamentosFaltando(s.nome, v.resultado.conta.codigo), linhas: l.lancamentos.length };
  }

  /** O "Importar no Alterdata" dos lançamentos faltando: os mesmos bytes do Exportar lançamentos (e o mesmo aviso das notas que ficaram de fora). */
  const importacaoFaltando = {
    codigo: s.codigo ?? null, empresa: s.nome, origem: 'faltando',
    lote: nomeDoLote('Notas faltando', v.resultado ? c.lancamentosFaltando(v.resultado).lancamentos.map(l => l.data) : []),
    planilha: () => { const a = lancamentosFaltando(); return a ? { bytes: a.bytes, linhas: a.linhas } : null; },
  };

  async function limpar() {
    const ok = await modal<boolean>({
      icone: 'alert', titulo: 'Limpar a conferência?', texto: 'O relatório lido e o resultado dessa conferência serão descartados. A conta continua a mesma.',
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Limpar', valor: true, variante: 'btn-primary' }],
    });
    if (!ok) return;
    const nv = { ...VERIFICAR_VAZIO, contas: vRef.current.contas };
    vRef.current = nv;
    s.setVerificar(nv);
    setInfo({});
  }

  const voltar = () => s.irPara('movimento/relatorio');

  // ---------- o formulário ----------
  const cfop = d.servTipo ? null
    : !d.opcoes.chaves.length ? { desabilitado: true, valor: '', opcoes: [{ valor: '', rotulo: '— importe as notas de entradas/saídas primeiro —' }] }
    : d.opcoes.vinculada ? { desabilitado: true, valor: d.opcoes.vinculada, opcoes: [{ valor: d.opcoes.vinculada, rotulo: d.opcoes.rotulos[d.opcoes.vinculada] }] }
    : { desabilitado: false, valor: d.cfopGrupo || '', opcoes: [{ valor: '', rotulo: '— escolha o CFOP —' }].concat(d.opcoes.chaves.map(k => ({ valor: k, rotulo: d.opcoes.rotulos[k] }))) };

  const relatorio = (codigo: string, nome: string) => ({
    codigo, nome,
    linhas: v.razaoPorConta[codigo] ? v.razaoPorConta[codigo].length : 0,
    arquivo: v.razaoNome[codigo] || '',
    info: info[codigo] || null,
  });
  // uma conta: um campo só (sem conta escolhida, o campo fica sem dono, como no original)
  const relatorios = d.multi ? d.grupo.map(a => relatorio(a.codigo, a.nome)) : [d.conta ? relatorio(d.conta.codigo, d.conta.nome) : relatorio('', '')];

  return {
    /** para o botão Vitor do relatório da conta (17/11/2026): a empresa e os meses do período que está sendo conferido */
    empresaDoRobo: { codigo: s.codigo, nome: s.nome, meses: mesesDoFiltro(s.filtro) },
    semPlano: !d.contasPlano.length,
    contaTexto: d.rotulo,
    conta: d.conta,
    multi: d.multi,
    servico: d.servTipo ? c.resumoServicoVerificar(e, d.servTipo, d.codigos) : null,
    cfop, escolherCfop,
    relatorios, escolherRelatorio, abrirArquivo, reconferirPeloRobo, contasDoReconferir,
    comparando, conferir: () => conferir(), limpar, voltar,
    foraDoPadrao, acoes,
    resultado: montarResultado(e, s.filtro, v, d),
    seqResultado,
    escolherAba, reimportar, alternarConferido, podeConferirDireto, conferidaDireto, conferirDireto, planilha, lancamentosFaltando, importacaoFaltando, naoVaiParaOContabil,
  };
}

/** O lançamento fora do padrão das notas dessa(s) conta(s), de cada tipo que tiver (Vitor, 14/10/2026). */
function montarForaDoPadrao(e: c.Empresa, s: ReturnType<typeof useSessao>, codigos: string[]) {
  if (!codigos.length) return { fiscais: [], servicos: [] };
  const fiscais = (['entradas', 'saidas'] as const)
    .map(tipo => ({ tipo, r: c.foraDoPadraoFiscalDaConta(e, tipo, 'cfop', codigos) }))
    .filter(x => x.r.temDivergencias);
  const servicos = (['tomados', 'prestados'] as const)
    .filter(tipo => tipo === 'tomados' || !c.semPrest(e))
    .map(tipo => ({ tipo, r: c.foraDoPadraoServDaConta(e, tipo, s.filtro, 'nome', codigos) }))
    .filter(x => x.r.temDivergencias);
  return { fiscais, servicos };
}

/** O que o card do resultado desenha (vcRenderResultado). */
function montarResultado(e: c.Empresa, p: c.FiltroMovimento, v: EstadoVerificar, d: ReturnType<typeof derivar>) {
  const r = v.resultado;
  if (!r) return null;
  const soma = (ls: { valor: number }[]) => ls.reduce((t, l) => t + l.valor, 0);
  const multi = !!(r.contas && r.contas.length > 1);
  const contas = r.contas || [];
  const aba = multi && contas.some(x => x.codigo === v.abaRes) ? v.abaRes : 'todas';
  const limpo = c.semPendencias(r);
  const passa = c.soPendenciasQuePassam(r);
  const abas = multi ? [{ valor: 'todas', rotulo: 'Todas' }].concat(contas.map(x => ({ valor: x.codigo, rotulo: x.codigo }))) : null;
  const base = { aba, abas, limpo, passa, fonte: r.fonte };

  if (aba !== 'todas') {
    // uma conta: o relatório dela e o que sobrou nela; faltando fica em Todas
    const conta = contas.find(x => x.codigo === aba) as { codigo: string; nome: string };
    const rc = c.resultadoDaConta(r, aba);
    return {
      ...base,
      porConta: { conta, somaConta: rc.somaConta, pendencias: rc.pendencias, pendZero: c.diferencaZerada(rc.pendencias), dups: rc.dups, somaDups: soma(rc.dups), mais: rc.mais, somaMais: soma(rc.mais), incorretas: rc.incorretas, somaIncorretas: soma(rc.incorretas), operacoesDaConta: r.operacoesDaConta || [] },
      todas: null,
    };
  }
  const t = c.totaisVerificacao(r);
  const zero = c.diferencaZerada(t.diferenca);
  return {
    ...base,
    porConta: null,
    todas: {
      conta: r.conta, multi, somaRazao: r.somaRazao, somaFiscal: r.somaFiscal, diferenca: t.diferenca, zero,
      /** só as notas (5922/6922 e as contas de adiantamento): as encontradas, o total e os outros lançamentos da conta */
      soNotas: r.soNotas || null,
      composicao: zero || r.soNotas ? null : c.composicaoDiferenca(r),
      faltando: c.linhasFaltando(r), somaFaltando: t.faltando,
      /** lançadas por menos (o número está na conta, o valor não chega no da nota) */
      porMenos: c.valorMenorDe(r), somaPorMenos: t.valorMenor,
      semExplicacao: c.temDiferencaSemExplicacao(r) ? t.semExplicacao : 0,
      duplicadas: c.linhasDuplicadas(r), qtdDuplicadas: r.duplicada.length, somaDuplicadas: t.duplicadas,
      aMais: r.aMais.map(c.linhaDaTabela), somaAMais: t.aMais,
      incorretas: c.operacaoIncorretaDe(r).map(c.linhaDaTabela), somaIncorretas: t.operacaoIncorreta, operacoesDaConta: r.operacoesDaConta || [],
      icms: r.icms.map(c.linhaDaTabela), somaIcms: t.icms,
      honorarioSemNota: c.honorarioSemNotaDe(r).map(c.linhaDaTabela), somaHonorarioSemNota: t.honorarioSemNota,
      /** as notas marcadas "Não vai para o Contábil" (fora da soma das notas; Desfazer) */
      foraDoContabil: c.linhasForaDoContabil(r), somaForaDoContabil: (r.foraDoContabil || []).reduce((t2, n) => t2 + n.valor, 0),
      conferido: !!d.conta && ['conferido', 'direto'].includes(c.verifEstado(e, p, d.conta.codigo) || ''),
      podeConferir: c.podeConferir(e, d.codigos, [r.fonte || '']),
    },
  };
}

/** Os meses (aaaa-mm) do período conferido: os marcados ou, sem eles, os de dataDe a dataAte (dd/mm/aaaa). */
function mesesDoFiltro(f: c.FiltroMovimento): string[] {
  if (f.meses.length) return [...f.meses].sort();
  const mes = (d: string) => (/^\d{2}\/\d{2}\/\d{4}$/.test(d) ? d.slice(6) + '-' + d.slice(3, 5) : '');
  const de = mes(f.dataDe), ate = mes(f.dataAte);
  if (!de || !ate || ate < de) return [];
  const r: string[] = [];
  for (let [a, m] = de.split('-').map(Number); a * 100 + m <= Number(ate.replace('-', '')) && r.length < 24; m === 12 ? (a++, m = 1) : m++) r.push(a + '-' + String(m).padStart(2, '0'));
  return r;
}
