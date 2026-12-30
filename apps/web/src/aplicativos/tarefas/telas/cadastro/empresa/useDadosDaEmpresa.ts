// ViewModel de Cadastro › Empresa: as regras da empresa que os aplicativos seguem. Hoje, "presta serviços?"
// (Vitor, 30/09/2026: a regra fica no Cadastro): decide a aba Prestados na Importação e os serviços prestados
// na Conferência. Grava na hora, com o registro no histórico.
import { areaCliente, demo, empresas, robos, sci, tarefas, formatos } from '@nads/core';
import { useEffect, useMemo, useState } from 'react';
import { ehDiretor, podeMexerNoCadastro, podeTrocarRazaoSocial } from '../../../casca/navegacao';
import { useRetorno } from '@nads/ui';
import { abrirWhatsapp } from '../../../../../comum/abrirWhatsapp';
import { useNovidade } from '../../../../../comum/novidades';
import { ponteDaAreaDeExemplo } from '../../../../../comum/ponteDaAreaDeExemplo';
import { useOperador } from '../../../casca/operador';
import { ativarEmpresaNoEntregas, nomearEmpresaNoEntregas, bytesDoCcmei, ccmeiDaEmpresa, empresasNovas, noBanco, regimeNoEntregas, type CcmeiNoBanco } from '../../../dados/fonte';
import { abrirBytes } from '../../carteira/comum';
import { useChaveDoWhatsapp } from '../../suporte/useClientesNoWhatsapp';
import { useAcesso, useDadosDaEmpresaNoEntregas, useRegimesDoEntregas } from '../../../dados/repo';
import { competenciaDeHoje, rotuloCompetencia, useCadastroAberto } from '../useCadastroAberto';
import { somarMeses } from '../obrigacoes/useObrigacoesDaEmpresa';
import { useConsultaNaReceita } from './useConsultaNaReceita';

export function useDadosDaEmpresa(rota: string) {
  const c = useCadastroAberto(rota);
  const operador = useOperador().operador;
  const zap = useChaveDoWhatsapp();
  const comSci = useNovidade('sci-no-cadastro');
  // configurar o que a empresa manda é só do desenvolvedor (30/12/2026: "para que o desenvolvedor configure"); a equipe só confere
  const comRelacao = useNovidade('relacao-de-documentos') && !!operador?.desenvolvedor;
  // nos exemplos (só com o modo dev), o papel do robô da Área do Cliente: a relação do cadastro da empresa de teste vai para o
  // cliente de exemplo, pela mesma função que o robô usa (null = o checklist está desligado nela)
  const paraOExemplo = !noBanco && !c.carregando && c.cadastro.codigo === demo.EMPRESA_DEMO.codigo ? JSON.stringify(areaCliente.relacaoDoCadastro(c.cadastro, new Date())) : '';
  useEffect(() => {
    if (paraOExemplo) ponteDaAreaDeExemplo.levarRelacao(JSON.parse(paraOExemplo) as areaCliente.RelacaoNoEspelho | null);
  }, [paraOExemplo]);
  // o regime com "a partir de" (plano do Acessórias, ficha E10; novidade em teste, junto com as Obrigações)
  const regimeComData = useNovidade('obrigacoes-por-empresa');
  const hoje = competenciaDeHoje();
  const [regimeDesde, setRegimeDesde] = useState(hoje);
  // a troca de responsável vale da competência em trabalho em diante, se não escolher outra (08/12/2026)
  const [responsavelDesde, setResponsavelDesde] = useState(() => empresas.cadastro.competenciaEmTrabalho(new Date()));
  useRegimesDoEntregas();
  const codigo = c.empresa?.codigo ?? null;
  const { modal, toast } = useRetorno();
  const doEntregas = regimeNoEntregas(codigo);
  const padraoEntregas = empresas.cadastro.regimeDoEntregas(doEntregas);
  // os dados da empresa que o Entregas tem (o CNPJ, o cadastro de lá e a Receita; 14/10/2026)
  const identificacao = useDadosDaEmpresaNoEntregas(codigo);
  const regimeQueVale = (c.cadastro.regime as string | undefined) || padraoEntregas || tarefas.regimeDaLista(codigo) || c.empresa?.regime || '';
  const cnpj = c.cadastro.cnpj || identificacao.dados?.documento || '';
  // o que a Receita diz (17/11/2026): campo a campo, o gravado no nads pelo Consultar na Receita; sem ele, o do Entregas
  const daReceitaNoEntregas = useMemo(() => empresas.cadastro.retratoDoEntregas(identificacao.dados, doEntregas), [identificacao.dados, doEntregas]);
  const consulta = useConsultaNaReceita({
    cadastro: c.cadastro, nomeDaLista: c.empresa?.nome || '', cnpj, doEntregas: daReceitaNoEntregas, regimeQueVale,
    carregando: c.carregando, por: c.por, operador, salvar: c.salvar,
  });
  const planilhaDoFiscal = empresas.parametrosFiscaisDaPlanilha(codigo);
  const fiscal = empresas.parametrosFiscaisQueValem(codigo, c.cadastro.fiscal);
  // quem cuida da empresa no Fiscal e no Contábil (17/11/2026: trocar aqui, pelo Dados da empresa): o escolhido no
  // cadastro; no Fiscal, sem escolha, o da planilha do Checklist Folha (como em Empresas por responsável)
  const acesso = useAcesso();
  const ativos = acesso.equipe().lista;
  const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const daPlanilhaBruto = empresas.clienteDoDp(codigo)?.responsavel || '';
  const daPlanilha = daPlanilhaBruto ? ativos.find(p => p.ativo && igual(p.nome, daPlanilhaBruto))?.nome || daPlanilhaBruto.charAt(0) + daPlanilhaBruto.slice(1).toLowerCase() : '';
  const podeTrocarResponsavel = !!operador?.admin;
  const responsaveis = empresas.cadastro.DEPARTAMENTOS_DO_RESPONSAVEL.map(d => {
    const opcoes = empresas.cadastro.quemPodeSerResponsavel(ativos, d.id);
    const escolhido = c.cadastro.responsaveis?.[d.id] || '';
    const valeNaEquipe = !!escolhido && opcoes.some(n => igual(n, escolhido) || igual(n.split('.')[0], escolhido));
    const doFiscalDaPlanilha = d.id === 'fiscal' && !escolhido ? daPlanilha : '';
    const t = c.cadastro.transferencias?.[d.id];
    return {
      dep: d.id, rotulo: d.rotulo, opcoes,
      /** quem cuida hoje ('' = ninguém) */
      atual: valeNaEquipe ? escolhido : doFiscalDaPlanilha,
      /** de onde veio: o escolhido no nads, a planilha do Fiscal ou ninguém; fora = o escolhido saiu da equipe */
      origem: valeNaEquipe ? 'cadastro' as const : doFiscalDaPlanilha ? 'planilha' as const : escolhido ? 'fora' as const : 'nenhum' as const,
      foraDaEquipe: !valeNaEquipe ? escolhido : '',
      /** no Fiscal, o da planilha (o que volta a valer se tirar o escolhido) */
      daPlanilha: d.id === 'fiscal' ? daPlanilha : '',
      /** quem cuidava antes e até quando (08/12/2026) */
      antes: (c.cadastro.responsaveisAntes?.[d.id] || []).map(a => a.nome + ' até ' + rotuloCompetencia(a.ate)),
      /** a transferência pedida (a troca daqui passa por cima dela) */
      transferencia: t ? { de: t.de, para: t.para, faltam: empresas.cadastro.faltamAceitar(t) } : null,
    };
  });
  function definirFiscal<K extends keyof empresas.cadastro.ParametrosDoFiscal>(campo: K, valor: NonNullable<empresas.cadastro.ParametrosDoFiscal[K]>) {
    if (c.carregando) return;
    // o mesmo valor da planilha (o texto vazio, sem nada na planilha) volta a seguir a planilha
    const limpo = typeof valor === 'string' ? valor.trim() : valor;
    const daPlanilha = planilhaDoFiscal?.[campo] ?? (typeof valor === 'string' ? '' : undefined);
    const igual = JSON.stringify(daPlanilha) === JSON.stringify(limpo);
    const novo = empresas.cadastro.definirParametrosFiscais(c.cadastro, { [campo]: igual ? null : valor }, c.por, new Date());
    if (novo !== c.cadastro) c.salvar(novo);
  }
  // a situação na Receita (o motivo do Desativar, 02/12/2026): ATIVA, BAIXADA, INAPTA… e desde quando (dd/mm/aaaa)
  const retratoReceita = empresas.cadastro.retratoQueVale(c.cadastro.receita, daReceitaNoEntregas);
  const situacaoNaReceita = (retratoReceita.situacao || '').toUpperCase();
  const desdeIso = retratoReceita.situacaoDesde || '';
  const desdeNaReceita = /^\d{4}-\d{2}-\d{2}/.test(desdeIso) ? desdeIso.slice(8, 10) + '/' + desdeIso.slice(5, 7) + '/' + desdeIso.slice(0, 4) : '';
  // os dados que a tela mostra (26/11/2026: "queria cadastrar a empresa manualmente tbm"): o digitado à mão vale primeiro;
  // sem ele, o da Receita; sem ela, o do Entregas
  const dados = (() => {
    const nr = empresas.cadastro.retratoQueVale(c.cadastro.receita, daReceitaNoEntregas);
    const d = identificacao.dados;
    const m = c.cadastro.manual || {};
    const daReceita = {
      fantasia: nr.fantasia || d?.nomeFantasia || '',
      inscricaoEstadual: d?.inscricaoEstadual || '',
      endereco: (nr.endereco ? [nr.endereco, nr.complemento, nr.cep ? 'CEP ' + nr.cep : ''] : [d?.endereco, d?.cidade]).filter(Boolean).join(' · '),
    };
    const campo = (k: keyof typeof daReceita) => ({ valor: m[k] || daReceita[k], manual: !!m[k], deLa: daReceita[k] });
    return { fantasia: campo('fantasia'), inscricaoEstadual: campo('inscricaoEstadual'), endereco: campo('endereco') };
  })();
  return {
    empresa: c.empresa,
    /** muda os dados do cadastro (a identificação, os sócios e o regime); o júnior só vê (30/12/2026) */
    podeMexer: podeMexerNoCadastro(operador),
    /** a identificação (Entregas) e o CNPJ do cadastro do nads (as empresas novas, pela Receita) */
    entregas: identificacao,
    cnpj,
    /** o Consultar na Receita: a consulta na hora, o antes × depois e o gravar só o escolhido */
    consulta,
    /**
     * os dados que a tela mostra (26/11/2026: "queria cadastrar a empresa manualmente tbm"): o digitado à mão vale primeiro;
     * sem ele, o da Receita; sem ela, o do Entregas. origem diz de onde veio cada um.
     */
    dados,
    /**
     * grava o que foi digitado: o CNPJ (o mesmo do Cadastro, que confere os números) e os dados à mão; devolve o erro do CNPJ,
     * ou null quando gravou
     */
    gravarDadosManuais(t: { cnpj: string; fantasia: string; inscricaoEstadual: string; endereco: string }): string | null {
      if (c.carregando) return null;
      if (!podeMexerNoCadastro(operador)) return 'Você não muda os dados do cadastro.';
      let novo = c.cadastro;
      if (formatos.limparDocumento(t.cnpj) !== (c.cadastro.cnpj || '') && formatos.limparDocumento(t.cnpj) !== formatos.limparDocumento(cnpj)) {
        const r = empresas.cadastro.definirDocumento(novo, t.cnpj, c.por, new Date());
        if ('erro' in r) return r.erro;
        novo = r;
      }
      const daLa = (k: 'fantasia' | 'inscricaoEstadual' | 'endereco', v: string) => {
        // o mesmo que já vem da Receita ou do Entregas não vira dado à mão
        const atual = dados[k];
        return v.trim() === (atual.manual ? '' : atual.deLa).trim() && !atual.manual ? '' : v;
      };
      novo = empresas.cadastro.definirDadosManuais(novo, { fantasia: daLa('fantasia', t.fantasia), inscricaoEstadual: daLa('inscricaoEstadual', t.inscricaoEstadual), endereco: daLa('endereco', t.endereco) }, c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
      return null;
    },
    /** o que a Receita diz, para mostrar: o gravado no nads; sem ele, o que o Entregas sabe */
    naReceita: empresas.cadastro.retratoQueVale(c.cadastro.receita, daReceitaNoEntregas),
    /** quando e por quem foi conferido (o do nads; sem ele, o vigia do Entregas) */
    conferidoNaReceita: c.cadastro.receita
      ? { em: c.cadastro.receita.conferidoEm, por: c.cadastro.receita.por }
      : identificacao.dados?.receita?.conferidoEm ? { em: identificacao.dados.receita.conferidoEm, por: 'o Entregas' } : null,
    /** os sócios que a Receita lista e o cadastro ainda não tem (pelo nome) */
    sociosDaReceita: (identificacao.dados?.receita?.socios || []).filter((n: string) => !(c.cadastro.socios || []).some(so => so.nome.trim().toUpperCase() === n.trim().toUpperCase())),
    importarSociosDaReceita(nomes: string[]) {
      if (c.carregando || !nomes.length) return;
      const novo = empresas.cadastro.definirSocios(c.cadastro, [...(c.cadastro.socios || []), ...nomes.map(nome => ({ nome, cpf: '' }))], c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
    },
    carregando: c.carregando,
    /**
     * a razão social (13/11/2026: trocar pelo próprio sistema): a trocada no nads; sem ela, a da Receita (pelo Entregas)
     * ou o nome da lista. A chave da empresa continua o nome da lista: trocar não tira nada dela.
     */
    razaoSocial: c.cadastro.razaoSocial?.atual || identificacao.dados?.receita?.razaoSocial || c.empresa?.nome || '',
    /** quem trocou, quando e as anteriores (sem = nunca foi trocada no nads) */
    trocaDaRazao: c.cadastro.razaoSocial || null,
    /** a da Receita, quando é outra (para trocar com um clique) */
    razaoDaReceita: (() => {
      const daReceita = empresas.cadastro.razaoSocialLimpa(identificacao.dados?.receita?.razaoSocial || '');
      return daReceita && daReceita !== empresas.cadastro.razaoSocialDoCadastro(c.cadastro, c.empresa?.nome) ? daReceita : '';
    })(),
    /** só o nível Diretor (e o Dono) troca a razão social; o admin sem esse nível, não (13/11/2026: "só diretor") */
    podeTrocarRazao: podeTrocarRazaoSocial(operador),
    /** troca a razão social; devolve o erro (null = trocou ou não mudou) */
    trocarRazaoSocial(nova: string): string | null {
      if (c.carregando || !podeTrocarRazaoSocial(operador)) return 'Só o diretor troca a razão social.';
      const outras = [...empresas.EMPRESAS_COM_DP, ...empresasNovas()].map(e => ({ codigo: e.codigo, nome: e.nome, razaoSocial: empresas.nomeParaMostrar(e) }));
      const r = empresas.cadastro.trocarRazaoSocial(c.cadastro, nova, outras, c.por, new Date());
      if ('erro' in r) return r.erro;
      if (r !== c.cadastro) {
        // o Entregas mostra o nome do cliente dele: a razão nova vai para lá também (30/12/2026)
        const razao = r.razaoSocial?.atual || '';
        void Promise.resolve(c.salvar(r)).then(salvo => {
          if (salvo === false || codigo == null || !razao) return;
          nomearEmpresaNoEntregas(codigo, razao).catch(() => toast('Razão social trocada no nads; no Entregas não deu. Troque o nome lá pela janela do cliente.'));
        });
      }
      return null;
    },
    /** quem cuida da empresa no Fiscal e no Contábil */
    responsaveis,
    /** só o Diretor (o admin) troca, como em Empresas por responsável */
    podeTrocarResponsavel,
    /** a competência em que a troca passa a valer ('' = em todos os meses) */
    responsavelDesde,
    setResponsavelDesde,
    // (os 3 meses à frente também: quem sai só no fim do ano, Fabiana → Matheus a partir de 01/2027, 15/12/2026)
    opcoesResponsavelDesde: [...Array.from({ length: 16 }, (_, i) => somarMeses(hoje, 3 - i)).map(v => ({ valor: v, rotulo: rotuloCompetencia(v) })), { valor: '', rotulo: 'Todos os meses' }],
    /** troca direto, sem pedir o aceite; a transferência pedida no departamento cai (fica no histórico) */
    trocarResponsavel(dep: empresas.cadastro.DepartamentoDoResponsavel, nome: string) {
      if (c.carregando || !podeTrocarResponsavel) return;
      const novo = empresas.cadastro.trocarResponsavelDireto(c.cadastro, dep, nome, c.por, new Date(), responsavelDesde, responsaveis.find(x => x.dep === dep)?.atual || '');
      if (novo === c.cadastro) return;
      c.salvar(novo);
      // no Registro de alterações (ficha M02 com a E20)
      const rotulo = empresas.cadastro.DEPARTAMENTOS_DO_RESPONSAVEL.find(d => d.id === dep)?.rotulo || dep;
      acesso.registrarAlteracao('responsavel-trocado', rotulo + ' · ' + c.empresa.nome + ': ' + (c.cadastro.responsaveis?.[dep] || 'sem responsável') + ' → ' + nome + (responsavelDesde ? ', a partir de ' + rotuloCompetencia(responsavelDesde) : ''));
    },
    /** o regime (13/10/2026): o escolhido no cadastro (null = vale o da lista do escritório) e o da lista */
    regime: (c.cadastro.regime as empresas.cadastro.Regime | undefined) ?? null,
    /** sem escolher no nads: o do Entregas (o enquadramento; sem ele, a Receita) ou o da lista do escritório */
    regimePadrao: padraoEntregas || tarefas.regimeDaLista(codigo) || c.empresa?.regime || '',
    origemDoPadrao: !padraoEntregas ? 'da lista do escritório' : doEntregas?.enquadramento ? 'do Entregas' : 'da Receita (pelo Entregas)',
    /** o que a Receita diz, quando discorda do regime que vale (ex.: Simples aqui e fora do Simples lá) */
    receitaDiscorda: empresas.cadastro.receitaDiscorda(regimeQueVale, doEntregas) ? doEntregas!.receita : '',
    regimes: empresas.cadastro.REGIMES,
    definirRegime(regime: empresas.cadastro.Regime) {
      if (c.carregando) return;
      // com a data (ficha E10): o regime novo vale da competência escolhida em diante; os meses antes ficam no anterior
      if (regimeComData && c.cadastro.regime !== regime) {
        const novo = empresas.cadastro.mudarRegime(c.cadastro, regime, regimeDesde, regimeQueVale, c.por, new Date());
        if (novo !== c.cadastro) c.salvar(novo);
        return;
      }
      // clicar no que já está marcado volta para o da lista
      const novo = empresas.cadastro.definirRegime(c.cadastro, c.cadastro.regime === regime ? null : regime, c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
    },
    /** o regime com data (ficha E10): a competência em que a troca passa a valer e as trocas gravadas */
    regimeComData,
    regimeDesde,
    setRegimeDesde,
    opcoesRegimeDesde: [-3, -2, -1, 0, 1, 2, 3].map(n => {
      const v = somarMeses(hoje, n);
      return { valor: v, rotulo: rotuloCompetencia(v) + (n === 0 ? ' (este mês)' : '') };
    }),
    trocasDeRegime: (c.cadastro.regimes || []).map((x, i, l) => ({
      desde: x.desde,
      texto: x.regime + (x.desde ? ' desde ' + rotuloCompetencia(x.desde) : '') + (l[i + 1] ? ' até ' + rotuloCompetencia(somarMeses(l[i + 1].desde, -1)) : ''),
    })),
    tirarTrocaDeRegime(desde: string) {
      if (c.carregando) return;
      const novo = empresas.cadastro.tirarMudancaDeRegime(c.cadastro, desde, c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
    },
    /** true, false ou null (não informado) */
    prestaServico: c.cadastro.prestaServico ?? null,
    definirPrestaServico(sim: boolean) {
      if (c.carregando) return;
      const atual = c.cadastro.prestaServico ?? null;
      // clicar no que já está marcado volta para "não informado"
      const novo = empresas.cadastro.definirPrestaServico(c.cadastro, atual === sim ? null : sim, c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
    },
    /**
     * os parâmetros do Fiscal (29/10/2026): os que valem e de onde veio cada um (mudado no Cadastro ou da planilha do
     * Fiscal). Mudar para o mesmo valor da planilha volta a seguir a planilha.
     */
    fiscal: fiscal.valores,
    origemDoFiscal: fiscal.origem,
    abaDoFiscal: fiscal.aba,
    parametrosFiscais: empresas.cadastro.PARAMETROS_FISCAIS,
    segmentosFiscais: empresas.cadastro.SEGMENTOS_FISCAIS,
    maxTextoDoFiscal: empresas.cadastro.MAX_TEXTO_DO_FISCAL,
    definirFiscal,
    /** o que o cliente manda por mês (só o desenvolvedor vê): os itens pelo segmento e pelos bancos, marcados menos os tirados */
    relacao: comRelacao
      ? areaCliente.opcoesDaRelacao({ segmentos: fiscal.valores.segmentos || [], prestaServico: c.cadastro.prestaServico === true, bancos: c.bancos || [], extras: c.cadastro.relacaoExtras, nomes: c.cadastro.relacaoNomes }, c.cadastro.relacaoDesmarcados || [], competenciaDeHoje())
      : null,
    /** o checklist do mês ligado na Área do Cliente desta empresa: só então o robô leva a relação ao cliente */
    relacaoNaArea: empresas.cadastro.relacaoLigada(c.cadastro),
    ligarRelacaoNaArea(ligada: boolean) {
      if (c.carregando) return;
      const novo = empresas.cadastro.ligarRelacaoNaArea(c.cadastro, ligada, c.bancos || [], c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
    },
    marcarNaRelacao(id: string, rotulo: string, marcado: boolean) {
      if (c.carregando) return;
      const novo = (areaCliente.ehExtraDaRelacao(id) ? empresas.cadastro.marcarExtraNaRelacao : empresas.cadastro.marcarNaRelacao)(c.cadastro, { id, rotulo }, marcado, c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
    },
    alternarSegmento(s: empresas.cadastro.SegmentoFiscal) {
      const atual = fiscal.valores.segmentos || [];
      definirFiscal('segmentos', atual.includes(s) ? atual.filter(x => x !== s) : [...atual, s]);
    },
    async voltarFiscalAPlanilha() {
      if (c.carregando) return;
      const ok = await modal<boolean>({
        icone: 'alert', titulo: 'Voltar à planilha?', texto: 'Tudo o que foi mudado aqui nos parâmetros do Fiscal sai, e volta a valer o que está na planilha.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Voltar à planilha', valor: true, variante: 'btn-primary' }],
      });
      if (!ok) return;
      const novo = empresas.cadastro.voltarFiscalAPlanilha(c.cadastro, c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
    },
    /** os cartões (Vitor, 07/10/2026): true, false ou null (não informado); ligam a etapa Cartões na Tarefas */
    cartaoEmpresarial: c.cadastro.cartaoEmpresarial ?? null,
    vendeNoCartao: c.cadastro.vendeNoCartao ?? null,
    /** a liquidação de cobrança no caixa (Vitor, 08/10/2026): Sim põe o Creditor em todos os meses da Tarefa */
    credLiquidacao: c.cadastro.credLiquidacao ?? null,
    definirCartao(campo: 'cartaoEmpresarial' | 'vendeNoCartao' | 'credLiquidacao', sim: boolean) {
      if (c.carregando) return;
      const atual = c.cadastro[campo] ?? null;
      // clicar no que já está marcado volta para "não informado"
      const novo = empresas.cadastro.definirCartao(c.cadastro, campo, atual === sim ? null : sim, c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
    },
    /** de quais bancos vem o relatório de liquidação (Vitor, 14/10/2026): o importar automático do Creditor procura esses */
    relatoriosDeLiquidacao: c.cadastro.relatoriosDeLiquidacao || [],
    marcarRelatorioDeLiquidacao(banco: empresas.cadastro.BancoDoRelatorio, marcado: boolean) {
      if (c.carregando) return;
      const novo = empresas.cadastro.definirRelatorioDeLiquidacao(c.cadastro, banco, marcado, c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
    },
    /** as bandeiras da maquininha (Vitor, 21/12/2026): a etapa Vendas no cartão pede o extrato de cada uma */
    bandeirasDoCartao: c.cadastro.bandeirasDoCartao || [],
    marcarBandeiraDoCartao(bandeira: empresas.cadastro.BandeiraDoCartao, marcada: boolean) {
      if (c.carregando) return;
      const novo = empresas.cadastro.definirBandeiraDoCartao(c.cadastro, bandeira, marcada, c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
    },
    /** a conta contábil de cada bandeira (21/12/2026): a etapa Vendas no cartão usa esta, sem adivinhar pelo balancete */
    contasDasBandeiras: c.cadastro.contasDasBandeiras || {},
    definirContaDaBandeira(bandeira: empresas.cadastro.BandeiraDoCartao, conta: string) {
      if (c.carregando) return;
      const novo = empresas.cadastro.definirContaDaBandeira(c.cadastro, bandeira, conta, c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
    },
    /** o escritório emite nota de honorário para a empresa (Vitor, 07/10/2026): decide o que a etapa Honorários pede */
    emiteNotaHonorario: c.cadastro.emiteNotaHonorario ?? null,
    definirNotaDeHonorario(sim: boolean) {
      if (c.carregando) return;
      const atual = c.cadastro.emiteNotaHonorario ?? null;
      // clicar no que já está marcado volta para "não informado"
      const novo = empresas.cadastro.definirNotaDeHonorario(c.cadastro, atual === sim ? null : sim, c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
    },
    /** a empresa está no SCI (24/11/2026): só as ligadas aparecem no minimum; o interruptor tem a novidade
     *  dele ('sci-no-cadastro', para todos), à parte da do minimum ('shadersci', modo desenvolvedor) */
    comSci,
    noSci: c.cadastro.noSci === true,
    /** o plano de contas do SCI (24/11/2026: "colocar o plano de contas, referenciar para nao ficar selecionando"); null = falta escolher */
    planoSci: c.cadastro.planoSci ?? null,
    /** os planos do SCI: os que vêm no nads e os adicionados em Integração SCI (26/11/2026) */
    planosDoSci: sci.planosDoSci().map(p => p.id),
    /** a competência (AAAA-MM) em que a empresa entrou no SCI (26/11/2026); '' = não informada */
    sciDesde: c.cadastro.sciDesde ?? '',
    definirSciDesde(competencia: string) {
      if (c.carregando) return;
      const novo = empresas.cadastro.definirSciDesde(c.cadastro, competencia, c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
    },
    definirNoSci(sim: boolean, plano?: empresas.cadastro.PlanoDoSci) {
      if (c.carregando) return;
      const novo = empresas.cadastro.definirNoSci(c.cadastro, sim, c.por, new Date(), plano);
      if (novo !== c.cadastro) c.salvar(novo);
    },
    /** o lembrete de vencimento desta empresa (17/11/2026, o dono: "quero que a parte de vencimento tenha como escolher por cliente"): 'padrao' = como o escritório */
    lembrete: { modo: (c.cadastro.lembreteVencimento?.modo ?? 'padrao') as 'padrao' | 'sim' | 'nao', diasAntes: c.cadastro.lembreteVencimento?.diasAntes ?? null },
    definirLembrete(modo: 'padrao' | 'sim' | 'nao', diasAntes: number | null = null) {
      if (c.carregando) return;
      const escolha = modo === 'padrao' ? null : { modo, ...(modo === 'sim' && diasAntes != null ? { diasAntes } : {}) };
      const novo = empresas.cadastro.definirLembreteDeVencimento(c.cadastro, escolha, c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
    },
    /** o e-mail e o WhatsApp da empresa (Vitor, 07/10/2026): para onde o Mandei manda as perguntas de Clientes e Fornecedores */
    email: c.cadastro.contato?.email || '',
    whatsapp: c.cadastro.contato?.whatsapp || '',
    /** abrir a conversa no WhatsApp do nads (19/12/2026); null = sem o botão (não usa o WhatsApp ou sem número no cadastro) */
    abrirNoZap: zap.podeIniciar && zap.ligado && robos.numeroDoWhatsapp(c.cadastro.contato?.whatsapp) ? () => abrirWhatsapp(c.cadastro.contato?.whatsapp || '') : null,
    /** grava ao sair do campo; inválido não grava e devolve o aviso (null = gravou ou não mudou) */
    definirContato(campo: 'email' | 'whatsapp', valor: string): string | null {
      if (c.carregando) return null;
      const novo = empresas.cadastro.definirContato(c.cadastro, campo, valor, c.por, new Date());
      if (novo !== c.cadastro) { c.salvar(novo); return null; }
      const igual = (c.cadastro.contato?.[campo] || '') === (campo === 'whatsapp' ? empresas.cadastro.whatsappLimpo(valor) : valor.trim());
      return igual || !valor.trim() ? null : campo === 'email' ? 'E-mail inválido.' : 'WhatsApp inválido: o número com o DDD (10 ou 11 dígitos).';
    },
    /** os outros e-mails (o DP Envios manda para eles também); separados por vírgula, espaço ou quebra de linha */
    outrosEmails: c.cadastro.contato?.outrosEmails || [],
    definirOutrosEmails(texto: string): string | null {
      if (c.carregando) return null;
      const valores = texto.split(/[\s,;]+/).filter(Boolean);
      const novo = empresas.cadastro.definirOutrosEmails(c.cadastro, valores, c.por, new Date());
      if (novo !== c.cadastro) { c.salvar(novo); return null; }
      return valores.some(e => !empresas.cadastro.emailValido(e)) ? 'Algum e-mail está inválido.' : null;
    },
    /** os sócios, com o nome e o CPF (a etapa Bancos acha a transferência para o sócio no extrato) */
    socios: c.cadastro.socios || [],
    /** grava a lista inteira (a linha vazia some) */
    definirSocios(lista: { nome: string; cpf: string }[]) {
      if (c.carregando) return;
      const novo = empresas.cadastro.definirSocios(c.cadastro, lista, c.por, new Date());
      if (novo !== c.cadastro) c.salvar(novo);
    },
    /**
     * Desativar a empresa (02/12/2026: "preciso de um botão para desativar uma empresa que já foi baixada"): só o admin e o
     * diretor; sai das listas e das rotinas do nads (o Cadastro continua com ela, marcada) e do Entregas (os robôs, a rota).
     * O motivo é a situação na Receita, quando ela não está ativa. Reativar faz o caminho de volta.
     */
    desativacao: {
      pode: ehDiretor(operador),
      inativa: c.cadastro.inativa || null,
      /** a Receita diz que a empresa não está ativa (o botão aparece em destaque) */
      sugerida: !!situacaoNaReceita && situacaoNaReceita !== 'ATIVA',
      async desativar() {
        if (c.carregando || c.cadastro.inativa) return;
        const motivo = situacaoNaReceita && situacaoNaReceita !== 'ATIVA'
          ? situacaoNaReceita + (desdeNaReceita ? ' desde ' + desdeNaReceita : '') + ' na Receita'
          // ativa na Receita: a empresa que saiu da cartela de clientes (Vitor, 11/12/2026: "desabilita a empresa 521… saiu da cartela
          // de clientes… mas deixa os historicos")
          : 'Saiu da cartela de clientes';
        const ok = await modal<boolean>({ icone: 'alert', titulo: 'Desativar ' + (c.empresa?.nome || 'a empresa') + '?',
          texto: 'Ela sai das listas, das rotinas e dos robôs (o Entregas também). O cadastro e o histórico ficam, e dá para reativar aqui.',
          botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Desativar', valor: true, variante: 'btn-danger' }] });
        if (!ok) return;
        const salvo = await c.salvar(empresas.cadastro.definirInativa(c.cadastro, motivo, c.por, new Date()));
        if (!salvo) return;
        try {
          if (codigo != null) await ativarEmpresaNoEntregas(codigo, false);
          toast('Empresa desativada.');
        } catch { toast('Desativada no nads; no Entregas não deu. Desative lá pela janela do cliente.'); }
      },
      async reativar() {
        if (c.carregando || !c.cadastro.inativa) return;
        const salvo = await c.salvar(empresas.cadastro.definirInativa(c.cadastro, null, c.por, new Date()));
        if (!salvo) return;
        try {
          if (codigo != null) await ativarEmpresaNoEntregas(codigo, true);
          toast('Empresa reativada.');
        } catch { toast('Reativada no nads; no Entregas não deu. Reative lá pela janela do cliente.'); }
      },
    },
  };
}

/** O CCMEI guardado na Empresa nova (01/12/2026), com o Abrir; null quando a empresa não tem. (02/12/2026: saiu da tela, a View não fala com o repositório) */
export function useCcmeiDaEmpresa(nome: string): { ccmei: CcmeiNoBanco | null; abrir: () => void } {
  const { toast } = useRetorno();
  const [ccmei, setCcmei] = useState<CcmeiNoBanco | null>(null);
  useEffect(() => {
    let vale = true;
    setCcmei(null);
    if (nome) void ccmeiDaEmpresa(nome).then(c => { if (vale) setCcmei(c); }).catch(() => undefined);
    return () => { vale = false; };
  }, [nome]);
  return { ccmei, abrir: () => { if (ccmei) void abrirBytes(() => bytesDoCcmei(nome), ccmei.arquivo, toast); } };
}
