// ViewModel da etapa Clientes da Tarefa (Vitor, 06/10/2026). Três telas, nas etapas de cima (o Segmentado) com o
// Próximo: Arquivos (só o balancete dinâmico: na 292, os 162 clientes têm o mesmo saldo do balancete; Vitor, 06/10/2026; com credor, o
// "Corrigi, irei reimportar" no lugar do Próximo), Clientes (todas as contas de cliente com o selo do sistema: Saldo, Conferido pelo razão ou Ok, o Ok do sistema na conta zerada, a observação do conferido e o razão da conta no fim da linha) e
// Envio (a relação dos conferidos e o Mandar pelo Mandei, para o e-mail e o WhatsApp da empresa no Cadastro).
// As marcas ficam guardadas por mês; os conferidos do mês anterior aparecem de novo para revisar.
import { clientes as cl, conferencia as c, demo, extrator as x, formatos, releitura, tarefas } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMarcasDoMes } from '../../../../dados/clientes';
import { useCadastro } from '../../../../dados/repo';
import { useExtratorDaEmpresa } from '../../../../dados/extrator';
import { useChaveDaEtapa, useDadosDeTesteDaEtapa, useEtapaAberta, useEtapaPeloBalancete, useRequisitosDaEtapa } from '../contexto';
import { useEnvioDoMes } from './useEnvioDoMes';
import { useGuardado } from '../../../../../../comum/guardado';
import { useContabilDaEmpresa } from '../../../../../../comum/contabilDaEmpresa';

export type TelaClientes = 'arquivos' | 'clientes' | 'envio';
export type FiltroClientes = 'todos' | 'pendente' | 'ok' | 'conferido';

const mesAntes = (m: string) => { const [a, mm] = m.split('-').map(Number); return mm === 1 ? (a - 1) + '-12' : a + '-' + String(mm - 1).padStart(2, '0'); };

/** As baixas aceitas de um item: os lançamentos, o que falta (o valor da linha), o aceito e se quitou. */
function baixasDoItem(i: cl.ItemDoRazao, baixas: Record<string, cl.BaixaAceita[]> | undefined) {
  const aceitas = (i.status === 'aberto' && !i.interno && baixas?.[cl.chaveDoItem(i)]) || [];
  const falta = aceitas.length ? cl.faltaDaNota(i.valor, aceitas) : null;
  return {
    baixas: aceitas.map(noBanco), quitada: falta === 0,
    ...(falta !== null ? { valor: formatos.reais(falta / 100), aceito: formatos.reais(aceitas.reduce((t, b) => t + Math.abs(b.valor), 0) / 100) } : { aceito: '' }),
  };
}

/** A nota para a sugestão: só o que falta, e as aceitas contam como parcelas pagas (o ritmo e o valor delas). */
function notaQueFalta(i: cl.ItemDoRazao, baixas: Record<string, cl.BaixaAceita[]> | undefined) {
  const aceitas = baixas?.[cl.chaveDoItem(i)] || [];
  if (!aceitas.length) return i;
  return { ...i, valor: cl.faltaDaNota(i.valor, aceitas) / 100, pagos: [...(i.pagos || []), ...aceitas.map(b => ({ data: b.data, valor: Math.abs(b.valor) / 100 }))] };
}

/** O lançamento do banco como a mini tabela da sugestão mostra (o bruto volta no aceitar). */
const noBanco = (g: cl.LancamentoDoBanco) => ({
  bruto: g, data: g.data.slice(8, 10) + '/' + g.data.slice(5, 7) + '/' + g.data.slice(0, 4), banco: g.banco, marca: g.marca || '', historico: g.historico,
  // a descrição curta, até 60 letras (Vitor, 15/10/2026: "limita mais caracteres"); a inteira vai na dica
  curto: g.historico.length > 60 ? g.historico.slice(0, 60).trimEnd() + '…' : g.historico, valor: formatos.reais(Math.abs(g.valor) / 100),
});

/** os lançamentos livres sem os recusados da nota (sem recusa, a mesma lista: nada de copiar milhares por nota; 19/10/2026) */
function semAsRecusadas<L extends cl.LancamentoDoBanco>(livres: L[], recusadas: readonly cl.LancamentoDoBanco[] | undefined): L[] {
  return recusadas?.length ? livres.filter(x => !recusadas.some(r => cl.mesmoLancamento(r, x))) : livres;
}

export function useClientes() {
  const s = useEtapaAberta();
  const { aviso } = useRetorno();
  const mes = s.meses[s.meses.length - 1] || '';
  // onde parou (Vitor, 15/10/2026): a tela, até onde chegou e o dinâmico ficam guardados; voltou, está tudo lá
  const chave = useChaveDaEtapa('clientes');
  const [tela, setTelaDaVez] = useGuardado<TelaClientes>(chave + '|tela', 'arquivos');
  // até onde a pessoa já chegou: as abas depois disso ficam apagadas (Vitor, 07/10/2026: "deixar ofuscado as próximas tarefas")
  const [alcancada, setAlcancada] = useGuardado(chave + '|alcancada', 0);
  const ORDEM: TelaClientes[] = ['arquivos', 'clientes', 'envio'];
  const setTela = (t: TelaClientes) => { setTelaDaVez(t); setAlcancada(a => Math.max(a, ORDEM.indexOf(t))); };
  const [dinamicoProprio, setDinamico] = useGuardado<{ nome: string; d: cl.BalanceteDinamico } | null>(chave + '|dinamico', null);
  // o dinâmico da Importação (o primeiro passo; 16/10/2026) vale aqui também; o importado aqui vai para lá
  const contabil = useContabilDaEmpresa(s.nome, s.codigo);
  const dinamico = dinamicoProprio || contabil.dinamico;
  const [filtro, setFiltro] = useState<FiltroClientes>('todos');
  const [busca, setBusca] = useState('');
  const vivo = useCadastro(s.nome, s.codigo);
  // os lançamentos dos extratos importados (todos os bancos), para a sugestão de baixa das notas em aberto (Vitor, 15/10/2026)
  const ext = useExtratorDaEmpresa(s.nome);
  const cadastroVivo = vivo.carregada ? vivo.cadastro : null;
  const lancsDoBanco = useMemo(() => {
    const { bancos, primeiro } = x.bancosDaEmpresaNa(ext, cadastroVivo, s.codigo, s.meses[s.meses.length - 1] || s.competencia);
    const doBanco = new Map(bancos.map(b => [b.id, b]));
    return ext.arquivos.filter(a => a.lado === 'banco').flatMap(a => {
      const b = x.bancoDoArquivo(a, primeiro);
      const banco = doBanco.get(b);
      return a.lancamentos.map(l => ({ data: l.data, valor: l.valor, historico: l.historico, banco: banco?.nome || b, marca: banco?.marca || b }));
    });
  }, [ext, cadastroVivo, s.codigo, s.meses, s.competencia]);
  const avisar = (m: string) => aviso({ tom: 'erro', titulo: 'Clientes', texto: m });
  const marcas = useMarcasDoMes(s.nome, mes, avisar);
  const anterior = useMarcasDoMes(s.nome, mes ? mesAntes(mes) : '');

  /**
   * Põe o dinâmico na tela. Tudo certo (com contas e nenhum credor no mês), já segue para a lista, sem o Próximo (Vitor,
   * 07/10/2026: "quando importar o dinâmico e estiver tudo certo, já pode prosseguir"); com credor, fica nos Arquivos.
   */
  function entrarComDinamico(nome: string, d: cl.BalanceteDinamico, deTeste = false) {
    // o de verdade vai para a Importação (vale para as outras etapas); o de teste fica só aqui
    if (deTeste) setDinamico({ nome, d });
    else { setDinamico(null); contabil.usarDinamico(nome, d); }
    const doMes = cl.clientesDoDinamico(d, mes);
    if (doMes.length && !cl.credores(doMes).length) setTela('clientes');
  }

  async function importar(f: File | undefined) {
    if (!f) return;
    try {
      const rows = c.lerPlanilha(await f.arrayBuffer());
      const d = releitura.lerDinamico(rows);
      if (!d.meses.includes(mes)) throw new Error('O balancete dinâmico não tem o mês ' + tarefas.rotuloNumericoCompetencia(mes) + '.');
      entrarComDinamico(f.name, d);
      aviso({ tom: 'ok', titulo: 'Balancete dinâmico importado', texto: f.name });
    } catch (e) { aviso({ tom: 'erro', titulo: 'Não deu para ler ' + f.name, texto: e instanceof Error ? e.message : String(e) }); }
  }

  // o ⚡ do modo desenvolvedor na Tarefa: um balancete dinâmico fictício do mês (com ou sem credores), como se importado
  const teste = useDadosDeTesteDaEtapa(mes && (s.dev || demo.ehEmpresaDemo(s.nome)) && tela !== 'envio' ? [
    { id: 'dinamico', rotulo: 'Balancete dinâmico (sem credores)' },
    { id: 'dinamico-credores', rotulo: 'Balancete dinâmico (com saldo credor)' },
  ] : [], id => {
    const d = cl.dinamicoDeTeste(mes, id === 'dinamico-credores');
    entrarComDinamico('balancete-dinamico-de-teste.xls', d, true);
    aviso({ tom: 'ok', titulo: 'Balancete dinâmico de teste', texto: 'Só nesta tela: nada vai para o banco.' });
  });

  const contas = useMemo(() => (dinamico && mes ? cl.clientesDoDinamico(dinamico.d, mes) : []), [dinamico, mes]);
  const credores = cl.credores(contas);
  // os credores em algum mês do dinâmico até o da etapa (Vitor, 07/10/2026), com o saldo mês a mês
  const credoresNoPeriodo = useMemo(() => (dinamico && mes ? cl.credoresNoPeriodo(dinamico.d, mes) : []), [dinamico, mes]);
  // (10/12/2026, o nads travando) as contas e as sugestões de baixa só se refazem quando muda o que entra nelas, não a cada tecla
  const passam = useMemo(() => cl.conferidosQuePassam(anterior.doc, marcas.doc), [anterior.doc, marcas.doc]);
  const linhas = useMemo(() => contas.map(k => {
    const marca = marcas.doc.contas[k.codigo] || passam[k.codigo];
    const situacao = cl.situacaoDe(k, marca);
    return { codigo: k.codigo, nome: k.nome, saldo: k.saldo, situacao, obs: marca?.obs || '', razao: marca?.razao, perguntar: marca?.perguntar, baixas: marca?.baixas, recusadas: marca?.recusadas, doMesAnterior: !marcas.doc.contas[k.codigo] && !!passam[k.codigo] };
  }), [contas, marcas.doc, passam]);

  // os lançamentos do banco já aceitos como baixa de alguma nota não são sugeridos de novo
  const livres = useMemo(() => {
    const aceitas = linhas.flatMap(l => Object.values(l.baixas || {}).flat());
    return aceitas.length ? cl.lancamentosLivres(lancsDoBanco, aceitas) : lancsDoBanco;
  }, [linhas, lancsDoBanco]);

  const atualDe = (l: (typeof linhas)[number]): cl.MarcaDoCliente => ({ nome: l.nome, saldo: l.saldo, situacao: l.situacao, ...(l.obs ? { obs: l.obs } : {}), ...(l.razao ? { razao: l.razao } : {}), ...(l.perguntar ? { perguntar: l.perguntar } : {}), ...(l.baixas ? { baixas: l.baixas } : {}), ...(l.recusadas ? { recusadas: l.recusadas } : {}) });
  function marcar(codigo: string, mudar: (m: cl.MarcaDoCliente) => cl.MarcaDoCliente) {
    const l = linhas.find(x => x.codigo === codigo);
    if (!l || !marcas.carregado) return;
    marcas.salvar({ ...marcas.doc, contas: { ...marcas.doc.contas, [codigo]: mudar(atualDe(l)) } });
  }

  // os razões da Importação (o upload único; 16/10/2026): cada conta sem razão recebe o dela, uma vez, todas de uma vez
  const aplicados = useRef(new Set<string>());
  useEffect(() => {
    if (!marcas.carregado || !anterior.carregado || !mes) return;
    const novas: [string, cl.RazaoDaMarca][] = [];
    for (const l of linhas) {
      const g = contabil.razaoDaConta(l.codigo);
      // o conferido que passou do mês anterior traz o razão de lá: o importado com movimento deste mês vale mais (28/12/2026)
      const razaoVelho = l.doMesAnterior && !!g?.razao.lancamentos.some(x => x.data.startsWith(mes));
      if (!g || (l.razao && !razaoVelho)) continue;
      const k = l.codigo + '|' + g.arquivo;
      if (aplicados.current.has(k)) continue;
      aplicados.current.add(k);
      novas.push([l.codigo, cl.razaoDaMarca(g.arquivo, cl.conferirRazaoDoCliente(g.razao, mes))]);
    }
    if (!novas.length) return;
    const contas = { ...marcas.doc.contas };
    for (const [codigo, razao] of novas) {
      const l = linhas.find(x => x.codigo === codigo);
      if (!l) continue;
      const n: cl.MarcaDoCliente = { ...atualDe(l), situacao: cl.razaoComPendencia(razao) ? 'conferido' : 'pendente', razao };
      delete n.perguntar;
      contas[codigo] = n;
    }
    marcas.salvar({ ...marcas.doc, contas });
  });

  /**
   * O razão da conta do cliente (Vitor, 06/10/2026): acha as notas que o pagamento não fechou; com nota em aberto, o
   * cliente vai para a relação (Conferido) com os números. O saldo achado tem de bater com o do balancete dinâmico.
   */
  async function importarRazao(codigo: string, f: File | undefined) {
    if (!f) return;
    try { aplicarRazao(codigo, f.name, releitura.lerRazao(await f.arrayBuffer(), f.name)); }
    catch (e) { aviso({ tom: 'erro', titulo: 'Não deu para ler ' + f.name, texto: e instanceof Error ? e.message : String(e) }); }
  }

  /** o razão de uma conta, do .xls ou do Diário: as notas em aberto vão para a relação; o saldo tem de bater com o dinâmico */
  function aplicarRazao(codigo: string, arquivo: string, lido: tarefas.RazaoDaConta) {
    const l = linhas.find(x => x.codigo === codigo);
    if (!l || !marcas.carregado) return;
    const r = cl.conferirRazaoDoCliente(lido, mes);
    const razao = cl.razaoDaMarca(arquivo, r);
      // com nota em aberto, a observação já vem escrita (Vitor, 07/10/2026): "No meu sistema, está em aberto…"
      marcar(codigo, m => { const n = { ...m, situacao: cl.razaoComPendencia(razao) ? 'conferido' as const : 'pendente' as const, razao }; delete n.perguntar; return n; });
      const bate = Math.abs(r.saldo - l.saldo) < 0.005;
      const partes = [
        razao.notas.length ? (razao.notas.length === 1 ? '1 nota em aberto' : razao.notas.length + ' notas em aberto') : 'Nenhuma nota em aberto',
        ...(razao.duplicadas.length ? ['recebimento em duplicidade: NF ' + razao.duplicadas.join(', ')] : []),
      ];
      // zerado no razão: o Ok do sistema (Vitor, 07/10/2026)
      const zerado = Math.abs(r.saldo) < 0.005 && !razao.notas.length;
      aviso(zerado ? { tom: 'ok', titulo: l.nome, texto: 'Zerado no razão: Ok' } : bate
        ? { tom: 'ok', titulo: l.nome, texto: partes.join(' · ') }
        : { tom: 'erro', titulo: 'O razão não bate com o balancete', texto: l.nome + ': o razão fecha ' + rotuloMes + ' em ' + reais(r.saldo) + '; o balancete dinâmico, ' + reais(l.saldo) + '. Confira se é o razão desta conta.' });
  }

  /** o botão Diário da conta: o razão dela do Diário (a mais recente vence: troca o que estava) */
  function usarDiarioNaConta(codigo: string) {
    const l = linhas.find(x => x.codigo === codigo);
    const lido = contabil.razaoDoDiarioDeConta(codigo, l?.nome || codigo);
    if (lido) aplicarRazao(codigo, contabil.diario?.arquivo ?? 'Robô', lido);
  }

  const arquivosProntos = !!dinamico;
  // sem a etapa Saldo credor (Vitor, 07/10/2026: "remove esse saldo credor e deixe só arquivos"): o credor fica na grade dos
  // Arquivos e, no lugar do Próximo travado, o "Corrigi, irei reimportar" (tira o dinâmico para importar o corrigido)
  const telas: TelaClientes[] = ['arquivos', 'clientes', 'envio'];
  const i = telas.indexOf(tela);
  const podeSeguir = tela === 'arquivos' ? arquivosProntos && contas.length > 0 && !credores.length : tela === 'clientes';
  // na Tarefa: os arquivos e nenhum credor (a pessoa pode dar o check normal depois; os conferidos passam para o mês seguinte)

  const conferidos = linhas.filter(l => l.situacao === 'conferido');
  const faltamDosArquivos = !arquivosProntos ? ['Importar o balancete dinâmico'] : credores.length ? ['Corrigir ' + credores.length + (credores.length === 1 ? ' cliente' : ' clientes') + ' com saldo credor'] : [];
  // o Envio do mês (11/11/2026): o que foi marcado no "+" de Clientes e de Fornecedores vai num ticket só, pelo Envio de
  // qualquer uma das duas; o que ainda não foi mandado trava o avançar em Fornecedores, a última das duas (Vitor,
  // 08/10/2026: "a partir do momento que a pessoa upa e quer questionar, bloqueie o avançar")
  const envio = useEnvioDoMes();
  const temQuestao = envio.questoes.length > 0;
  const faltam = [...faltamDosArquivos];
  useRequisitosDaEtapa({ pronto: !faltam.length, faltam });
  // o dinâmico diz se o Adiantamento a fornecedores e o de clientes entram (Vitor, 15/10/2026: "a 58 não tem, então não
  // coloque como etapa"; "faz no adiantamento de clientes também")
  const adtoFornecedores = useMemo(() => (dinamico ? cl.adiantamentoNoDinamico(dinamico.d, s.meses, 'fornecedores') : null), [dinamico, s.meses]);
  const adtoClientes = useMemo(() => (dinamico ? cl.adiantamentoNoDinamico(dinamico.d, s.meses, 'clientes') : null), [dinamico, s.meses]);
  useEtapaPeloBalancete(adtoFornecedores && { etapa: 'adiantamento-fornecedores', ...adtoFornecedores, motivo: adtoFornecedores.com.length ? 'Adiantamento a fornecedores com saldo no balancete dinâmico' : 'Sem adiantamento a fornecedores no balancete dinâmico' });
  useEtapaPeloBalancete(adtoClientes && { etapa: 'adiantamento-clientes', ...adtoClientes, motivo: adtoClientes.com.length ? 'Adiantamento de clientes com saldo no balancete dinâmico' : 'Sem adiantamento de clientes no balancete dinâmico' });
  const rotuloMes = mes ? tarefas.rotuloNumericoCompetencia(mes) : '';
  const q = busca.trim().toLowerCase();
  const reais = formatos.reais;

  // as sugestões de baixa ficam fora do filtro: digitar na busca não as refaz
  const linhasProntas = useMemo(() => linhas
    .map(l => ({
      ...l, valor: reais(l.saldo),
      // o resumo do razão importado, embaixo do nome
      razao: l.razao ? {
        arquivo: l.razao.arquivo,
        notas: cl.textoDasNotas(l.razao.notas),
        devolucoes: l.razao.devolucoes ? reais(l.razao.devolucoes) : '',
        duplicadas: l.razao.duplicadas.map(nf => 'NF ' + nf).join(', '),
        // é desta conta? pelo nome do participante nos históricos, não pelo saldo (Vitor, 15/10/2026)
        deOutro: cl.participanteDeOutraConta(l.razao.participantes, l.nome) || '',
        zerado: Math.abs(l.razao.saldo) < 0.005 && !l.razao.notas.length,
        // a mini tabela embaixo do cliente: as notas em aberto e o que ficou solto
        itens: l.razao.itens.map(i => ({ chave: i.interno ? '' : cl.chaveDoItem(i), marcado: !i.interno && cl.itensEscolhidos(l.razao, l.perguntar).includes(i), data: i.data ? i.data.slice(8, 10) + '/' + i.data.slice(5, 7) + '/' + i.data.slice(0, 4) : '', nf: i.nf || '—', descricao: i.descricao, valor: reais(i.valor), abate: i.valor < 0, status: i.status, rotulo: cl.ROTULO_DO_STATUS[i.status], digitado: !!i.digitado,
          // a nota em aberto: os lançamentos do banco que podem ser a baixa dela (o mesmo valor, ou o nome no histórico)
          // a baixa aceita (Vitor, 15/10/2026: "um botãozinho para, quando o usuário mudar ou aceitar a sugestão, ficar Ok")
          // com saldo ainda, não fica Ok: só diminui o valor aceito (Vitor, 15/10/2026)
          ...baixasDoItem(i, l.baixas),
          // sem sugestão na nota quitada ou que vai para o cliente (Vitor, 15/10/2026: "oculte a sugestão quando o usuário clicar em perguntar")
          // as recusadas ficam no fim, apagadas, para desfazer (Vitor, 15/10/2026)
          recusadas: i.status === 'aberto' && !i.interno && !baixasDoItem(i, l.baixas).quitada && !cl.itensEscolhidos(l.razao, l.perguntar).includes(i) ? (l.recusadas?.[cl.chaveDoItem(i)] || []).map(noBanco) : [],
          sugestoes: i.status === 'aberto' && !i.interno && !baixasDoItem(i, l.baixas).quitada && !cl.itensEscolhidos(l.razao, l.perguntar).includes(i)
            ? cl.sugestoesDeBaixa(notaQueFalta(i, l.baixas), l.nome, semAsRecusadas(livres, l.recusadas?.[cl.chaveDoItem(i)]), 1).map(g => ({ ...noBanco(g), selos: cl.selosDaSugestao(g, 'cliente') })) : [] })),
      } : null,
      // o que vai para o cliente (o que foi adicionado no "+" de cada linha da relação; nada = não vai)
      perguntar: l.razao ? cl.itensEscolhidos(l.razao, l.perguntar).map(cl.rotuloDoItem).join(' · ') : '',
    })), [linhas, livres, reais]);
  const linhasNaTela = useMemo(() => linhasProntas
    .filter(l => filtro === 'todos' || l.situacao === filtro)
    .filter(l => !q || (l.codigo + ' ' + l.nome).toLowerCase().includes(q)), [linhasProntas, filtro, q]);

  return {
    mes: rotuloMes,
    // sem questionamento, o Envio fica travado (Vitor, 15/10/2026): quem estava nele volta para a lista
    tela: telas.includes(tela) ? (tela === 'envio' && !temQuestao ? 'clientes' : tela) : 'arquivos',
    telas: telas.map((t, k) => ({ valor: t, rotulo: t === 'arquivos' ? 'Arquivos' : t === 'clientes' ? 'Clientes' : 'Envio', oculta: t === 'envio' && !temQuestao, travada: t === 'envio' && !temQuestao ? 'Nada para questionar' : k > alcancada ? 'Chega aqui pelo Próximo' : false as const })),
    irPara: (t: TelaClientes) => { if (telas.indexOf(t) <= alcancada && (t !== 'envio' || temQuestao)) setTela(t); },
    // sem questionamento, sem o Próximo para o Envio (Vitor, 15/10/2026)
    temProxima: i < telas.length - 1 && (telas[i] !== 'clientes' || temQuestao),
    /** na lista, tudo certo e nada para questionar: segue pela seta da próxima etapa, lá em cima */
    semQuestionamento: tela === 'clientes' && !faltam.length,
    /** a dica no lugar do Próximo: nada para questionar, segue pela seta da próxima etapa */
    dicaDoFim: temQuestao ? '' : 'Nada para questionar: siga para a próxima etapa pela seta acima',
    podeSeguir,
    proximo: () => { if (podeSeguir && i < telas.length - 1) setTela(telas[i + 1]); },
    /** nos Arquivos com cliente credor no mês: o "Corrigi, irei reimportar" no lugar do Próximo (deu tudo ok, volta o Próximo) */
    corrigir: (telas.includes(tela) ? tela : 'arquivos') === 'arquivos' && arquivosProntos && credores.length > 0,
    // Arquivos
    dinamico: dinamico ? { nome: dinamico.nome, resumo: contas.length + ' clientes · ' + rotuloMes } : null,
    importar: (f: File | undefined) => { void importar(f); },
    /** para o botão Vitor (18/11/2026): a empresa e os meses da Tarefa */
    // o botão Vitor puxa o período da Tarefa lá em cima (19/11/2026: "respeite o periodo! 01 ao 09")
    robo: { codigo: s.codigo, empresa: s.nome, meses: s.periodo?.length ? s.periodo : s.meses },
    tirar: () => { setDinamico(null); if (!dinamicoProprio) contabil.tirarDinamico(); },
    /** o ⚡ do modo desenvolvedor na linha */
    teste,
    // Arquivos: os credores em algum mês, mês a mês
    mesesDosCredores: (credoresNoPeriodo[0]?.saldos || []).map(x => tarefas.rotuloNumericoCompetencia(x.mes)),
    credoresNoPeriodo: credoresNoPeriodo.map(c => ({
      codigo: c.codigo, nome: c.nome,
      // sem sinal (Vitor, 07/10/2026): o certo (devedor) em branco; o errado (credor) em vermelho
      saldos: c.saldos.map(x => ({ mes: x.mes, valor: x.saldo ? reais(Math.abs(x.saldo)) : '—', credor: x.saldo < -0.005, cor: x.saldo < -0.005 ? 'ext-neg' : '' })),
    })),
    // Clientes
    carregado: marcas.carregado,
    filtro, setFiltro, busca, setBusca,
    contagem: { todos: linhas.length, pendente: linhas.filter(l => l.situacao === 'pendente').length, ok: linhas.filter(l => l.situacao === 'ok').length, conferido: conferidos.length },
    /** todas as contas, sem filtro: as que dá para delegar */
    // o saldo na janela do Delegar (04/12/2026, Vitor: "deixa listado, bonito, com os saldos pra eu saber"); cliente: positivo = devedor
    todasAsContas: linhas.map(l => ({ codigo: l.codigo, nome: l.nome, saldo: Math.abs(l.saldo), dc: (l.saldo >= 0 ? 'D' : 'C') as 'D' | 'C' })),
    linhas: linhasNaTela,
    // sem campo vazio (o banco não aceita undefined)
    /** o "+" de uma linha da relação: adiciona ao que vai para o cliente, ou tira (Vitor, 07/10/2026) */
    /** aceita a sugestão de baixa de uma nota em aberto (fica Ok; sai do que vai para o cliente) ou desfaz (null) */
    aceitarBaixa: (codigo: string, chave: string, l: cl.LancamentoDoBanco, sim: boolean) => marcar(codigo, m => {
      const n = { ...m };
      const baixas = cl.comBaixa(m.baixas, chave, l, sim, (m.baixas?.[chave] || []).filter(b => cl.mesmoLancamento(b, l)).length + livres.filter(b => cl.mesmoLancamento(b, l)).length);
      // quitada, sai do que vai para o cliente
      const item = m.razao?.itens.find(i => !i.interno && cl.chaveDoItem(i) === chave);
      const quitada = !!item && !!baixas?.[chave] && cl.faltaDaNota(item.valor, baixas[chave]) === 0;
      const perguntar = quitada && m.perguntar ? m.perguntar.filter(c => c !== chave) : m.perguntar;
      delete n.baixas; delete n.perguntar;
      return { ...n, ...(baixas ? { baixas } : {}), ...(perguntar && (perguntar.length || !quitada) ? { perguntar } : {}) };
    }),
    /** recusa a sugestão: não é a baixa desta nota, sai da lista dela (Vitor, 15/10/2026) */
    recusarSugestao: (codigo: string, chave: string, l: cl.LancamentoDoBanco) => marcar(codigo, m => {
      const n = { ...m };
      const recusadas = cl.comBaixa(m.recusadas, chave, l, true);
      delete n.recusadas;
      return { ...n, ...(recusadas ? { recusadas } : {}) };
    }),
    /** desfaz a recusa: a sugestão volta para a lista da nota (Vitor, 15/10/2026) */
    desfazerRecusa: (codigo: string, chave: string, l: cl.LancamentoDoBanco) => marcar(codigo, m => {
      const n = { ...m };
      const recusadas = cl.comBaixa(m.recusadas, chave, l, false);
      delete n.recusadas;
      return { ...n, ...(recusadas ? { recusadas } : {}) };
    }),
    definirEnvio: (codigo: string, chave: string, sim: boolean) => marcar(codigo, m => {
      const n = { ...m };
      const novo = cl.definirItem(m.razao, m.perguntar, chave, sim);
      delete n.perguntar;
      return novo ? { ...n, perguntar: novo } : n;
    }),
    /** o razão da conta: importar (acha as notas em aberto) e tirar */
    importarRazao: (codigo: string, f: File | undefined) => { void importarRazao(codigo, f); },
    usarDiarioNaConta,
    // tirou o razão: sai o conferido e o que ia ser questionado; volta ao saldo e não trava o avançar (Vitor, 08/10/2026)
    /** o lançamento digitado à mão (sem upar o razão, ou junto dele): entra na relação e já vai para o questionar */
    digitarLancamento: (codigo: string, l: cl.LancamentoDigitado) => marcar(codigo, m => {
      const razao = cl.comLancamentoDigitado(m.razao, l, m.saldo);
      const novo = razao.itens.find(i => !m.razao?.itens.includes(i));
      const perguntar = novo ? cl.definirItem(razao, m.perguntar, cl.chaveDoItem(novo), true) : m.perguntar;
      const n = { ...m, razao, situacao: cl.razaoComPendencia(razao) ? 'conferido' as const : 'pendente' as const };
      delete n.perguntar;
      return perguntar ? { ...n, perguntar } : n;
    }),
    /** tira um lançamento digitado (o último da relação só de digitados tira a relação: volta ao saldo) */
    tirarDigitado: (codigo: string, chave: string) => marcar(codigo, m => {
      const razao = cl.semLancamentoDigitado(m.razao, chave);
      const perguntar = (m.perguntar || []).filter(c => c !== chave);
      const n = { ...m, situacao: razao && cl.razaoComPendencia(razao) ? 'conferido' as const : 'pendente' as const };
      delete n.razao; delete n.perguntar;
      return { ...n, ...(razao ? { razao } : {}), ...(perguntar.length ? { perguntar } : {}) };
    }),
    tirarRazao: (codigo: string) => marcar(codigo, m => { const n = { ...m, situacao: 'pendente' as const }; delete n.razao; delete n.perguntar; delete n.baixas; delete n.recusadas; return n; }),
    // Envio: os dois lados num ticket só (useEnvioDoMes)
    envio,
  };
}
