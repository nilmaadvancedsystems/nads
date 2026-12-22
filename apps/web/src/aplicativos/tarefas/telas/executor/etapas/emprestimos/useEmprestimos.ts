// ViewModel da etapa Empréstimos e financiamentos (Vitor, 07/10/2026: "monte uma tela para o usuário upar os razões e
// selecionar o banco daquele empréstimo"): um razão por contrato (vários de uma vez), cada um com o banco dele — sugerido
// pela contrapartida das parcelas (a conta contábil do banco no Cadastro) e trocável no menu. O saldo de cada um mês a mês,
// na grade dos meses; empréstimo é passivo (fica credor ou zera): o mês devedor aparece em vermelho. O razão fica só na
// tela; o banco de cada contrato vai para o Cadastro (Vitor, 07/10/2026): nas outras competências a etapa já sabe quais
// empréstimos valem até o mês consultado e de qual banco, e o razão importado lá já vem com o banco.
import { empresas, formatos, releitura, tarefas as t } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useCadastro } from '../../../../dados/repo';
import { useContasInformadas } from '../../useContaDoTipo';
import { useOperador } from '../../../../casca/operador';
import { useChaveDaEtapa, useDadosDeTesteDaEtapa, useEtapaAberta, useRequisitosDaEtapa } from '../contexto';
import { useGuardado } from '../../../../../../comum/guardado';
import { useContabilDaEmpresa } from '../../../../../../comum/contabilDaEmpresa';
import { useEffect, useRef } from 'react';

const dataBr = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);

/** As linhas da tabela, com o saldo acumulado só delas (o saldo de um contrato, não o da conta). */
function comSaldo(ls: readonly t.LancamentoDoRazao[]) {
  let saldo = 0;
  return ls.map((l, i) => {
    saldo = Math.round((saldo + l.valor) * 100) / 100;
    return {
      id: i, data: dataBr(l.data), contrapartida: l.contrapartida + (l.nomeContrapartida ? ' — ' + l.nomeContrapartida : ''), historico: l.historico,
      debito: l.valor < 0 ? formatos.brl(-l.valor) : '', credito: l.valor > 0 ? formatos.brl(l.valor) : '',
      saldo: t.valorComLado(saldo), devedor: saldo < -0.005,
    };
  });
}

interface RazaoDoEmprestimo { id: number; arquivo: string; r: t.RazaoDaConta; banco: string | null }

export function useEmprestimos() {
  const s = useEtapaAberta();
  const { aviso } = useRetorno();
  const { cadastro, carregada, salvar } = useCadastro(s.nome, s.codigo);
  const op = useOperador().operador;
  // os empréstimos já guardados no Cadastro (número, banco, de quando até quando)
  const cadastrados = cadastro.emprestimos || [];
  const meses = s.meses;
  // as contas dos empréstimos para o botão Vitor (19/11/2026): informadas na etapa, gravadas na empresa
  const contasDoRobo = useContasInformadas(s.nome, s.codigo ?? null, 'emprestimos');
  // os razões ficam guardados (Vitor, 15/10/2026: voltou, está onde parou)
  const chave = useChaveDaEtapa('emprestimos');
  const [razoes, setRazoes] = useGuardado<RazaoDoEmprestimo[]>(chave + '|razoes', []);
  const [seq, setSeq] = useGuardado(chave + '|seq', 1);
  // os bancos da empresa no Cadastro (o nome, a agência e a conta para escolher; a conta contábil para sugerir); sem
  // bancos no Cadastro, a lista de antes (a mesma do Extrator), sem a linha genérica "Banco"
  const doCadastro = (cadastro.bancos || []).map(b => ({
    id: b.id, nome: b.apelido || b.nome, marca: b.marca as string | undefined, contaContabil: b.contaContabil as string | undefined,
    detalhe: [b.agencia && 'Ag. ' + b.agencia, b.conta && 'C/C ' + b.conta].filter(Boolean).join(' · '),
  }));
  const bancos = doCadastro.length ? doCadastro : empresas.bancosDaEmpresa(s.codigo).filter(b => b.id !== 'banco').map(b => ({
    id: b.id, nome: b.nome, marca: b.marca as string | undefined, contaContabil: undefined as string | undefined,
    detalhe: [b.agencia && 'Ag. ' + b.agencia, b.conta && 'C/C ' + b.conta].filter(Boolean).join(' · '),
  }));

  async function importar(fs: File[]) {
    const lidos: { arquivo: string; r: t.RazaoDaConta }[] = [];
    for (const f of fs) {
      try { lidos.push({ arquivo: f.name, r: releitura.lerRazao(await f.arrayBuffer(), f.name) }); }
      catch (e) { aviso({ tom: 'erro', titulo: 'Não deu para ler ' + f.name, texto: e instanceof Error ? e.message : String(e) }); }
    }
    adicionar(lidos, true);
  }

  /** Os razões lidos entram na lista (o repetido, não); avisar: o repetido avisa (o que vem da Importação, não). */
  function adicionar(lidos: readonly { arquivo: string; r: t.RazaoDaConta }[], avisar: boolean) {
    const novos: RazaoDoEmprestimo[] = [];
    let n = seq;
    for (const { arquivo, r } of lidos) {
      // o mesmo razão de novo (o mesmo arquivo, os mesmos lançamentos e o mesmo saldo): não entra duas vezes
      if ([...razoes, ...novos].some(x => x.arquivo === arquivo && x.r.lancamentos.length === r.lancamentos.length && x.r.saldoFinal === r.saldoFinal)) {
        if (avisar) aviso({ tom: 'info', titulo: 'Esse razão já está importado', texto: arquivo });
        continue;
      }
      // o banco: o dos contratos já guardados no Cadastro; senão, o da contrapartida das parcelas
      const banco = t.bancoPelosContratos(t.contratosDoRazao(r).contratos, cadastrados) ?? t.bancoDoRazao(r, bancos);
      novos.push({ id: n++, arquivo, r, banco });
      if (banco) guardar(r, banco);
    }
    setSeq(n);
    if (novos.length) setRazoes(l => [...l, ...novos]);
  }

  // o ⚡ do modo desenvolvedor: o razão de teste de um contrato (16/10/2026)
  useDadosDeTesteDaEtapa(s.dev ? [{ id: 'certo', rotulo: 'Razão de teste (credor)' }, { id: 'devedor', rotulo: 'Razão de teste (com mês devedor)' }] : [],
    id => adicionar([{ arquivo: 'TESTE razão do empréstimo' + (id === 'devedor' ? ' (devedor)' : '') + '.xls', r: t.emprestimoDeTeste(meses, id === 'devedor') }], true));
  // os razões de empréstimo da Importação (o upload único; 16/10/2026): entram sozinhos, uma vez cada
  const contabil = useContabilDaEmpresa(s.nome, s.codigo);
  const daImportacao = contabil.razoesDoTipo('emprestimo');
  const vistos = useRef(new Set<string>());
  useEffect(() => {
    if (!carregada) return;
    const novos = daImportacao.filter(x => !vistos.current.has(x.conta + '|' + x.arquivo));
    if (!novos.length) return;
    for (const x of novos) vistos.current.add(x.conta + '|' + x.arquivo);
    adicionar(novos.map(x => ({ arquivo: x.arquivo, r: x.razao })), false);
  });

  /** os contratos do razão vão para o Cadastro com o banco (o que mudou; igual, não grava) */
  function guardar(r: t.RazaoDaConta, banco: string) {
    if (!carregada) return;
    const novo = empresas.cadastro.registrarEmprestimos(cadastro, t.emprestimosParaOCadastro(t.contratosDoRazao(r).contratos, banco), op?.nome || 'Tarefas', new Date());
    if (novo !== cadastro) salvar(novo);
  }

  const lista = razoes.map(x => {
    const doPeriodo = t.mesesDoRazao(x.r, meses);
    const devedores = t.mesesDevedores(doPeriodo);
    const banco = bancos.find(b => b.id === x.banco) || null;
    // os contratos dentro do razão, até o fim do período (o número vem do histórico)
    const c = t.contratosDoRazao(x.r, meses[meses.length - 1]);
    // o banco já gravado no Cadastro para os contratos deste razão é permanente (Vitor, 07/10/2026: "uma vez colocada, só o
    // adm pode tirar"): para quem não é administrador, o Trocar trava
    const gravado = !!x.banco && t.bancoPelosContratos(t.contratosDoRazao(x.r).contratos, cadastrados) === x.banco;
    const emAberto = c.contratos.filter(k => Math.abs(k.saldo) >= 0.01 && !k.completadoSemNumero);
    return {
      id: x.id, arquivo: x.arquivo,
      resumo: c.contratos.length + (c.contratos.length === 1 ? ' contrato' : ' contratos') + ' (' + emAberto.length + ' em aberto) · saldo ' + (doPeriodo.length ? t.valorComLado(doPeriodo[doPeriodo.length - 1].saldoFinal) : '—'),
      /** os contratos: o número, a liberação, as parcelas pagas e o saldo de cada um; os em aberto primeiro */
      contratos: [...c.contratos].sort((a, b) => Number(emAberto.includes(b)) - Number(emAberto.includes(a)) || b.inicio.localeCompare(a.inicio)).map(k => ({
        numero: k.numero,
        // a liberação em duas colunas (Vitor, 07/10/2026: "separe data inicial e valor")
        liberadoEm: k.liberadoEm ? dataBr(k.liberadoEm) : '—', liberado: k.liberadoEm ? formatos.brl(k.liberado) : '—',
        parcelas: k.parcelas ? k.pagas + ' de ' + k.parcelas : k.pagas + (k.pagas === 1 ? ' paga' : ' pagas'),
        saldo: t.valorComLado(k.saldo),
        situacao: k.quitadoComSaldo ? 'quitado-com-saldo' as const : Math.abs(k.saldo) < 0.01 || k.completadoSemNumero ? 'quitado' as const : 'aberto' as const,
        /** quitado junto com os lançamentos sem número (que são dele) */
        comSemNumero: k.completadoSemNumero,
        periodo: dataBr(k.inicio) + ' a ' + dataBr(k.fim),
      })),
      /** os lançamentos sem número de contrato (implantação de saldo, histórico incompleto) */
      semNumero: c.semNumero.length ? { qtd: c.semNumero.length, soma: t.valorComLado(c.somaSemNumero), de: c.contratos.find(k => k.completadoSemNumero)?.numero || '' } : null,
      quitadosComSaldo: c.contratos.filter(k => k.quitadoComSaldo).map(k => k.numero + ' (' + t.valorComLado(k.saldo) + ')'),
      /** as pendências do empréstimo (a faixa Pendências): contrato quitado com saldo, mês devedor, sem banco */
      pendencias: [
        ...c.contratos.filter(k => k.quitadoComSaldo).map(k => ({
          titulo: 'Contrato ' + k.numero + ' quitado com saldo (' + t.valorComLado(k.saldo) + ')',
          texto: 'Pagou todas as parcelas e ainda tem saldo. Costuma ser encargo ou parcela lançada com o número de outro contrato.',
        })),
        ...(devedores.length ? [{
          titulo: 'Saldo devedor em ' + devedores.map(t.rotuloNumericoCompetencia).join(', '),
          texto: 'O empréstimo fica credor ou zera: confira a parcela paga a mais ou lançada no empréstimo errado.',
        }] : []),
        ...(banco ? [] : [{ titulo: 'Sem banco', texto: 'Escolha o banco deste empréstimo (os bancos do Cadastro).' }]),
      ],
      /**
       * Os lançamentos de cada contrato até o mês consultado (Vitor, 07/10/2026: "filtre de acordo com cada contrato"), com o
       * saldo do próprio contrato; e os sem número. A faixa Lançamentos escolhe um deles (ou os do período).
       */
      porContrato: [
        // a situação de cada contrato (Vitor, 07/10/2026: escolhido o contrato, "mostre ao invés do número de lançamentos, ele quitado")
        ...c.contratos.map(k => ({ id: k.numero, rotulo: k.numero, lancamentos: comSaldo(k.lancamentos), saldo: t.valorComLado(k.saldo), comSemNumero: k.completadoSemNumero,
          situacao: k.quitadoComSaldo ? 'quitado-com-saldo' as const : Math.abs(k.saldo) < 0.01 || k.completadoSemNumero ? 'quitado' as const : 'aberto' as const })),
        ...(c.semNumero.length ? [{ id: 'sem-numero', rotulo: 'Sem número', lancamentos: comSaldo(c.semNumero), saldo: t.valorComLado(c.somaSemNumero), comSemNumero: false, situacao: null }] : []),
      ],
      // a marca do banco: o logo dele na linha (Vitor, 07/10/2026)
      banco: banco ? { id: banco.id, rotulo: banco.nome + (banco.detalhe ? ' · ' + banco.detalhe : ''), marca: banco.marca || banco.id } : null,
      /** o banco está gravado no Cadastro e quem está trabalhando não é administrador: não dá para trocar */
      travado: gravado && !op?.admin,
      meses: doPeriodo.map(m => ({
        mes: m.mes, rotulo: t.rotuloNumericoCompetencia(m.mes), qtd: m.lancamentos.length,
        saldo: t.valorComLado(m.saldoFinal), devedor: m.saldoFinal < -0.005,
      })),
      devedores: devedores.map(t.rotuloNumericoCompetencia),
      saldoAnterior: doPeriodo.length ? t.valorComLado(doPeriodo[0].saldoInicial) : '',
      lancamentos: doPeriodo.flatMap(m => m.lancamentos).map((l, i) => ({
        id: i, data: dataBr(l.data), contrapartida: l.contrapartida + (l.nomeContrapartida ? ' — ' + l.nomeContrapartida : ''), historico: l.historico,
        // negativo = débito no Alterdata; saldo negativo = devedor
        debito: l.valor < 0 ? formatos.brl(-l.valor) : '', credito: l.valor > 0 ? formatos.brl(l.valor) : '',
        saldo: t.valorComLado(l.saldo), devedor: l.saldo < -0.005,
      })),
    };
  });

  // na Tarefa: pelo menos um razão e o banco de cada um escolhido (a empresa sem empréstimo usa o "Não se aplica")
  const semBanco = lista.filter(x => !x.banco).length;
  const faltam = !lista.length ? ['Importar o razão de cada empréstimo']
    : semBanco ? ['Escolher o banco de ' + (semBanco === 1 ? '1 empréstimo' : semBanco + ' empréstimos')] : [];
  useRequisitosDaEtapa({ pronto: !faltam.length, faltam });

  return {
    /** o botão Vitor (só o dono do robô de PC): as contas informadas, adicionar e tirar */
    robo: contasDoRobo.dono && s.nome ? { empresa: s.nome, codigo: s.codigo ?? null, meses, contas: contasDoRobo.lista, adicionar: contasDoRobo.adicionar, tirar: contasDoRobo.tirar } : null,
    periodo: t.rotuloDoPeriodo([...meses]),
    bancos: bancos.map(b => ({ id: b.id, rotulo: b.nome + (b.detalhe ? ' · ' + b.detalhe : '') })),
    importar: (fs: File[]) => { void importar(fs); },
    /** o Diário dos empréstimos: preenche a Importação (as contas do tipo), e o efeito acima põe na lista */
    usarDiario: () => { contabil.usarDiarioDoTipo('emprestimo', 'Empréstimos e financiamentos'); },
    tirar: (id: number) => {
      const x = razoes.find(z => z.id === id);
      // o que veio da Importação sai de lá também, senão volta ao reabrir a etapa
      if (x) for (const y of daImportacao.filter(y => y.arquivo === x.arquivo && y.razao.lancamentos.length === x.r.lancamentos.length && y.razao.saldoFinal === x.r.saldoFinal)) {
        contabil.tirarRazao(y.conta);
        vistos.current.delete(y.conta + '|' + y.arquivo);
      }
      setRazoes(l => l.filter(z => z.id !== id));
    },
    escolherBanco: (id: number, banco: string) => {
      const x = razoes.find(z => z.id === id);
      // gravado no Cadastro: só o administrador troca
      if (x?.banco && !op?.admin && t.bancoPelosContratos(t.contratosDoRazao(x.r).contratos, cadastrados) === x.banco) return;
      if (x) guardar(x.r, banco);
      setRazoes(l => l.map(z => (z.id === id ? { ...z, banco } : z)));
    },
    emprestimos: lista,
  };
}

export type VmEmprestimos = ReturnType<typeof useEmprestimos>;
