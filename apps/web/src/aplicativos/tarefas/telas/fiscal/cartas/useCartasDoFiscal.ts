// ViewModel de Fiscal › Cartas (12/11/2026: "preciso de um envio de carta de balanco para varios clientes para o final do
// ano, e todo mês enviar mandar um cheklist do que ele tem que enviar"). Duas abas:
//   - Carta de balanço: o ano, o prazo do inventário e as empresas da pessoa com caixinha (o Fiscal marca quem tem
//     estoque); "Ver a carta" abre o PDF de um cliente (sem a assinatura, que o robô põe), "Mandar teste" manda a carta do
//     1º marcado só para o escritório e "Enviar" põe um pedido por cliente na fila do robô, depois de confirmar;
//   - Checklist do mês: quando sai (o último dia útil), o prazo do cliente (2º dia útil do mês seguinte), o que o robô já
//     mandou neste mês, pausar e tirar clientes.
// As regras são do core (cartasFiscal); a tela só desenha.
import { cartasFiscal as cf, formatos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { caminhoDoCadastro, podeMexerNoCadastro } from '../../../casca/navegacao';
import { useOperador } from '../../../casca/operador';
import { useCartasDoFiscal, useRepo, useTodosOsCadastros } from '../../../dados/repo';
import { useEmpresasDaPessoa, useEmpresasPermitidas } from '../../empresas/andamento';

/** O rótulo das empresas sem responsável do Fiscal no filtro (30/11/2026). */
export const SEM_RESPONSAVEL = 'Sem responsável';
/** 'GUSTAVO' -> 'Gustavo' (o nome todo em maiúsculas, como vem da planilha do DP); o resto fica como está. */
const nomeBonito = (n: string) => (n && n === n.toUpperCase() ? n.charAt(0) + n.slice(1).toLowerCase() : n);

export type AbaDasCartas = 'balanco' | 'checklist';

export interface LinhaDasCartas {
  codigo: number;
  nome: string;
  regime: string;
  /** o responsável do Fiscal da empresa ('' = ninguém), o mesmo das outras telas do Fiscal */
  responsavel: string;
  email: string;
  situacao: cf.SituacaoDoCliente | undefined;
  /** o selo da coluna da carta (30/11/2026: no mesmo estilo do checklist) */
  selo: SeloDoChecklist;
}

/** O selo da coluna do checklist do mês (30/11/2026: no lugar do "—"): enviado, enviando, não deu, aguardando ou pausado. */
export interface SeloDoChecklist { tom: 'ok' | 'fila' | 'erro' | 'aguarda' | 'pausado' | 'neutro'; rotulo: string; quando: string; dica: string }

/** Os números do alto da Carta de balanço, das empresas da tela. */
export interface NumerosDaCarta { comEmail: number; semEmail: number; enviadas: number; naFila: number; naoDeu: number }

/** Os números do alto do checklist, das empresas da tela (com a busca e o regime). */
export interface NumerosDoChecklist { recebem: number; semEmail: number; tirados: number; enviados: number; naFila: number; naoDeu: number }

const hora = (iso: string) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
const isoDeHoje = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const diaEMes = (iso: string) => cf.dataBr(iso).slice(0, 5);

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const VAZIO: { carregados: boolean; lista: cf.RegistroDoEnvio[] } = { carregados: false, lista: [] };
const CONFIG_VAZIA: { carregado: boolean } & cf.ConfigDoChecklist = { carregado: false, ligado: true, fora: [] };
const mesDeHoje = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };

export function useTelaDasCartas() {
  const repo = useCartasDoFiscal();
  const cadastros = useTodosOsCadastros();
  const { toast, modal } = useRetorno();
  const navegar = useNavigate();
  const op = useOperador().operador;
  const [aba, setAba] = useState<AbaDasCartas>('balanco');
  const [ano, setAnoBruto] = useState(() => cf.anoSugeridoDoBalanco(new Date()));
  const [prazo, setPrazoIso] = useState(() => cf.prazoPadraoDoBalanco(cf.anoSugeridoDoBalanco(new Date())));
  // o prazo como a pessoa digita (dd/mm/aaaa), no campo com calendário do nads (30/11/2026: era o seletor do navegador);
  // a data só vale quando está inteira: no meio da digitação o prazo fica vazio e os botões esperam
  const [prazoTexto, setPrazoTextoBruto] = useState(() => cf.dataBr(prazo));
  function setPrazo(iso: string) { setPrazoIso(iso); setPrazoTextoBruto(cf.dataBr(iso)); }
  function setPrazoTexto(v: string) {
    setPrazoTextoBruto(v);
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
    setPrazoIso(m ? m[3] + '-' + m[2] + '-' + m[1] : '');
  }
  const [busca, setBusca] = useState('');
  const [regime, setRegime] = useState('');
  // o filtro pelo responsável do Fiscal (30/11/2026: "quero que tenha filtro por responsavel do fiscal"), nas duas abas;
  // mais de um de uma vez ("coloca para marcar mais de um"); vazio = todos
  const [escolhidos, setEscolhidos] = useState<ReadonlySet<string>>(new Set());
  function alternarResponsavel(nome: string) {
    setEscolhidos(s => { const n = new Set(s); if (n.has(nome)) n.delete(nome); else n.add(nome); return n; });
  }
  const [marcados, setMarcados] = useState<ReadonlySet<number>>(new Set());
  const [pedindo, setPedindo] = useState('');

  // só as empresas da pessoa (12/11/2026: "quero apenas as empresas da pessoa"), como nas outras telas do Fiscal: a lista
  // do escritório filtrada pelo responsável do Fiscal (o admin e o diretor veem todas); o e-mail vem do Cadastro
  const permitidas = useEmpresasPermitidas();
  const responsaveis = useEmpresasDaPessoa();
  const empresasDaPessoa = permitidas.filtrar(useRepo().listarEmpresas());
  const porCodigo = useMemo(() => new Map([...cadastros.porId.values()].filter(c => c.codigo != null).map(c => [Number(c.codigo), c])), [cadastros.porId]);
  const clientes = empresasDaPessoa
    .filter(e => e.codigo != null)
    .map(e => {
      const c = cadastros.porId.get(formatos.slug(e.nome)) || porCodigo.get(e.codigo as number);
      return {
        codigo: e.codigo as number, nome: e.nome, regime: e.regime || c?.regime || '', email: (c?.contato?.email || '').trim(),
        responsavel: nomeBonito(responsaveis.responsavel({ nome: e.nome, codigo: e.codigo }, 'fiscal').trim()),
      };
    })
    .sort((a, b) => a.codigo - b.codigo);
  const regimes = [...new Set(clientes.map(c => c.regime).filter(Boolean))].sort();
  // os responsáveis das empresas da tela, em ordem; o "Sem responsável" no fim, se houver
  const nomesDosResponsaveis = [...new Set(clientes.map(c => c.responsavel).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const responsaveisDaTela = clientes.some(c => !c.responsavel) ? [...nomesDosResponsaveis, SEM_RESPONSAVEL] : nomesDosResponsaveis;
  const filtra = (c: { codigo: number; nome: string; regime: string; responsavel: string }) =>
    (!regime || c.regime === regime) && (!escolhidos.size || escolhidos.has(c.responsavel || SEM_RESPONSAVEL)) && (!busca.trim() || sem(c.nome).includes(sem(busca.trim())) || String(c.codigo) === busca.trim());

  // ── a Carta de balanço ── (cada aba só ouve o banco quando é aberta: menos leituras)
  const cartas = aba === 'balanco' ? repo.cartas(ano) : VAZIO;
  const situacaoDaCarta = useMemo(() => cf.situacaoPorCliente(cartas.lista, 'cartaBalanco', { ano }), [cartas.lista, ano]);
  const linhas: LinhaDasCartas[] = clientes.filter(filtra).map(c => {
    const situacao = situacaoDaCarta[String(c.codigo)];
    return { ...c, situacao, selo: seloDaCarta(situacao, !!c.email) };
  });
  const numerosDaCarta: NumerosDaCarta = { comEmail: 0, semEmail: 0, enviadas: 0, naFila: 0, naoDeu: 0 };
  for (const l of linhas) {
    if (l.email) numerosDaCarta.comEmail++; else numerosDaCarta.semEmail++;
    if (l.situacao?.situacao === 'enviada') numerosDaCarta.enviadas++;
    else if (l.situacao?.situacao === 'fila') numerosDaCarta.naFila++;
    else if (l.situacao?.situacao === 'erro') numerosDaCarta.naoDeu++;
  }
  const problema = cf.problemaDaCarta(ano, prazo);
  const marcadosDaTela = linhas.filter(l => marcados.has(l.codigo));
  const podeMarcar = (l: LinhaDasCartas) => cf.podeMandarDeNovo(l.situacao);
  const contagem = Object.values(situacaoDaCarta).reduce((c, s) => ({ ...c, [s.situacao]: (c[s.situacao] || 0) + 1 }), {} as Partial<Record<cf.SituacaoDoEnvio, number>>);

  function setAno(n: number) {
    setAnoBruto(n);
    setPrazo(cf.prazoPadraoDoBalanco(n));
    setMarcados(new Set());
  }
  function alternar(codigo: number) {
    setMarcados(m => { const n = new Set(m); if (n.has(codigo)) n.delete(codigo); else n.add(codigo); return n; });
  }
  function marcarTodos(sim: boolean) {
    setMarcados(m => {
      const n = new Set(m);
      for (const l of linhas) { if (sim && podeMarcar(l)) n.add(l.codigo); else n.delete(l.codigo); }
      return n;
    });
  }

  async function enviar() {
    const lista = marcadosDaTela.filter(podeMarcar);
    if (!lista.length || pedindo) return;
    if (problema) { toast('Não dá: ' + problema + '.'); return; }
    const ok = await modal({
      icone: 'envelope', titulo: 'Mandar a carta de balanço para ' + lista.length + (lista.length === 1 ? ' cliente?' : ' clientes?'),
      texto: 'Cada cliente recebe, no e-mail do cadastro, a Carta de balanço de ' + ano + ' e a Declaração de inventário, assinadas com o certificado do escritório, com o prazo até ' + cf.dataBr(prazo) + '.',
      botoes: [{ rotulo: 'Mandar', valor: true, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }],
    });
    if (!ok) return;
    setPedindo('enviar');
    try {
      const n = await repo.pedirCartas({ ano, prazo, clientes: lista.map(l => ({ codigo: l.codigo, empresa: l.nome })) });
      toast(n + (n === 1 ? ' carta pedida' : ' cartas pedidas') + ' ao robô.');
      setMarcados(new Set());
    } catch (e) { toast('Não consegui pedir: ' + (e instanceof Error ? e.message : String(e))); } finally { setPedindo(''); }
  }

  /** a carta do 1º marcado (ou do 1º da lista) só para o escritório */
  async function mandarTeste() {
    const l = marcadosDaTela[0] || linhas[0];
    if (!l || pedindo) return;
    if (problema) { toast('Não dá: ' + problema + '.'); return; }
    setPedindo('teste');
    try {
      await repo.pedirCartas({ ano, prazo, clientes: [{ codigo: l.codigo, empresa: l.nome }], teste: true });
      toast('Teste pedido: a carta de ' + l.nome + ' vai só para o e-mail do escritório.');
    } catch (e) { toast('Não consegui pedir: ' + (e instanceof Error ? e.message : String(e))); } finally { setPedindo(''); }
  }

  /**
   * as cartas dos marcados num PDF só, para imprimir (02/12/2026: "coloca um botao para imprimir a carta de balanco, pq tem
   * empresas que sao entregues em maos impressos"): a Declaração e a Carta de cada um, sem a assinatura digital (no papel,
   * quem assina é o escritório, à mão); abre numa aba nova, com a impressão do navegador
   */
  async function imprimirCartas() {
    const lista = marcadosDaTela;
    if (!lista.length || pedindo) return;
    if (problema) { toast('Não dá: ' + problema + '.'); return; }
    const aba = window.open('', '_blank');
    setPedindo('imprimir');
    try {
      const { desenharCartaDeBalanco } = await import('./cartaDeBalancoPdf');
      const { PDFDocument } = await import('pdf-lib');
      const junto = await PDFDocument.create();
      const hoje = new Date();
      for (const l of lista) {
        const uma = await PDFDocument.load(await desenharCartaDeBalanco(cf.dadosDaCarta({ empresa: l.nome, ano, prazo, hoje })));
        for (const pagina of await junto.copyPages(uma, uma.getPageIndices())) junto.addPage(pagina);
      }
      junto.setTitle('Cartas de balanço ' + ano);
      const bytes = await junto.save();
      const url = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: 'application/pdf' }));
      if (aba && !aba.closed) aba.location.href = url; else window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
      toast(lista.length + (lista.length === 1 ? ' carta pronta' : ' cartas prontas') + ' para imprimir: use a impressora na aba que abriu.');
    } catch (e) {
      try { aba?.close(); } catch { /* já fechou */ }
      toast('Não consegui montar as cartas: ' + (e instanceof Error ? e.message : String(e)));
    } finally { setPedindo(''); }
  }

  /** abre o PDF da carta de um cliente numa aba nova (sem a assinatura digital: o robô assina no envio) */
  async function verCarta(l: { codigo: number; nome: string }) {
    if (problema) { toast('Não dá: ' + problema + '.'); return; }
    const aba = window.open('', '_blank');
    try {
      const { desenharCartaDeBalanco } = await import('./cartaDeBalancoPdf');
      const bytes = await desenharCartaDeBalanco(cf.dadosDaCarta({ empresa: l.nome, ano, prazo, hoje: new Date() }));
      const url = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: 'application/pdf' }));
      if (aba && !aba.closed) aba.location.href = url; else window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
    } catch (e) {
      try { aba?.close(); } catch { /* já fechou */ }
      toast('Não consegui abrir a carta: ' + (e instanceof Error ? e.message : String(e)));
    }
  }

  // ── o Checklist do mês ──
  const carregandoDaTela = !cadastros.carregada || !permitidas.carregada;
  const competencia = mesDeHoje();
  const registros = aba === 'checklist' ? repo.checklist(competencia) : VAZIO;
  const situacaoDoChecklist = useMemo(() => cf.situacaoPorCliente(registros.lista, 'checklistMensal', { competencia }), [registros.lista, competencia]);
  const config = aba === 'checklist' ? repo.config() : CONFIG_VAZIA;
  const fora = new Set(config.fora);
  const diaIso = cf.diaDoChecklist(competencia);
  const saiHoje = isoDeHoje() === diaIso;
  const linhasDoChecklist = clientes.filter(filtra).map(c => {
    const situacao = situacaoDoChecklist[String(c.codigo)];
    const tirado = fora.has(String(c.codigo));
    return { ...c, situacao, fora: tirado, selo: seloDoChecklist(situacao, { fora: tirado, comEmail: !!c.email, ligado: config.ligado, dia: saiHoje ? 'hoje' : diaEMes(diaIso) }) };
  });
  const doChecklist = Object.values(situacaoDoChecklist).reduce((c, s) => ({ ...c, [s.situacao]: (c[s.situacao] || 0) + 1 }), {} as Partial<Record<cf.SituacaoDoEnvio, number>>);
  const numerosDoChecklist: NumerosDoChecklist = { recebem: 0, semEmail: 0, tirados: 0, enviados: 0, naFila: 0, naoDeu: 0 };
  for (const l of linhasDoChecklist) {
    if (l.fora) numerosDoChecklist.tirados++;
    else if (!l.email) numerosDoChecklist.semEmail++;
    else numerosDoChecklist.recebem++;
    if (l.situacao?.situacao === 'enviada') numerosDoChecklist.enviados++;
    else if (l.situacao?.situacao === 'fila') numerosDoChecklist.naFila++;
    else if (l.situacao?.situacao === 'erro') numerosDoChecklist.naoDeu++;
  }

  // só depois de ler o Recebe (config) e os registros do mês (02/12/2026: antes de chegar a config, a lista de fora estava
  // vazia e o botão contava todos os clientes da tela: saíram 217 pedidos no lugar dos 37 da Adivania)
  const prontoParaMandar = config.carregado && registros.carregados && !carregandoDaTela;
  const paraMandarAgora = prontoParaMandar ? linhasDoChecklist.filter(l => !l.fora && !!l.email && cf.podeMandarDeNovo(l.situacao)) : [];
  async function mandarAgora() {
    const lista = paraMandarAgora;
    if (!lista.length || pedindo) return;
    const ok = await modal({
      icone: 'envelope', titulo: 'Mandar o checklist de ' + cf.mesPorExtenso(competencia) + ' agora para ' + lista.length + (lista.length === 1 ? ' cliente?' : ' clientes?'),
      texto: 'Cada cliente da tela com o Recebe ligado recebe agora, no e-mail do Cadastro (em todos, quando tem mais de um), o checklist com o PDF anexo e o prazo até ' +
        cf.dataBr(cf.prazoDoChecklist(competencia)) + '. Quem já recebeu neste mês não recebe de novo.',
      botoes: [{ rotulo: 'Mandar agora', valor: true, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }],
    });
    if (!ok) return;
    setPedindo('checklist');
    try {
      const n = await repo.pedirChecklist(competencia, lista.map(l => ({ codigo: l.codigo, empresa: l.nome })));
      toast(n ? n + (n === 1 ? ' checklist pedido' : ' checklists pedidos') + ' ao robô.' : 'Nenhum pedido novo: esses clientes já receberam ou estão na fila.');
    } catch (e) { toast('Não consegui pedir: ' + (e instanceof Error ? e.message : String(e))); } finally { setPedindo(''); }
  }

  /** true = gravou; false = não deu (o aviso já saiu) */
  async function gravarConfig(c: cf.ConfigDoChecklist): Promise<boolean> {
    // a lista de fora vai inteira: antes de ler a do banco, gravar apagaria a dos outros (02/12/2026)
    if (!config.carregado) { toast('Espere a lista do Recebe carregar.'); return false; }
    setPedindo('config');
    // sem aviso de "feito" (30/11/2026: o aviso de cada clique cobria as linhas da tabela): a chave da linha e o alerta de
    // pausado, dentro do cartão, já mostram; o erro avisa sempre
    try { await repo.gravarConfig(c); return true; }
    catch (e) { toast('Não consegui gravar: ' + (e instanceof Error ? e.message : String(e))); return false; } finally { setPedindo(''); }
  }

  return {
    exemplos: repo.exemplos, aba, setAba, busca, setBusca, regime, setRegime, regimes, pedindo,
    responsaveis: responsaveisDaTela,
    // os escolhidos que ainda existem na tela (o rótulo do botão), na ordem da lista
    responsaveisEscolhidos: responsaveisDaTela.filter(r => escolhidos.has(r)),
    responsavelEscolhido: (nome: string) => escolhidos.has(nome), alternarResponsavel,
    todosOsResponsaveis: () => setEscolhidos(new Set()),
    carregando: !cadastros.carregada || !permitidas.carregada,
    // as duas abas só com as empresas da pessoa (30/11/2026: "quero que a pessoa só veja suas empresas"); o selo avisa
    soAsSuas: permitidas.filtra,
    // a carta
    ano, setAno, prazo, prazoTexto, setPrazoTexto, problema, linhas, carregandoCartas: !cartas.carregados, contagem,
    marcado: (codigo: number) => marcados.has(codigo), podeMarcar, alternar, marcarTodos,
    todosMarcados: linhas.some(podeMarcar) && linhas.filter(podeMarcar).every(l => marcados.has(l.codigo)),
    quantosMarcados: marcadosDaTela.filter(podeMarcar).length, enviar, mandarTeste, verCarta, imprimirCartas,
    // para imprimir vale qualquer marcado (a carta já enviada também: o cliente pode querer o papel)
    quantosParaImprimir: marcadosDaTela.length,
    // o resumo do alto da carta (30/11/2026, como no checklist)
    numerosDaCarta, prazoDaCartaCurto: prazo ? diaEMes(prazo) : '—',
    // o checklist
    competencia, mes: cf.mesPorExtenso(competencia), diaDoChecklist: cf.dataBr(cf.diaDoChecklist(competencia)),
    prazoDoChecklist: cf.dataBr(cf.prazoDoChecklist(competencia)), config, linhasDoChecklist, carregandoChecklist: !registros.carregados, doChecklist,
    // o resumo do alto (30/11/2026: no lugar do parágrafo): o dia e o prazo curtos, e os números da tela
    saiHoje, diaCurto: diaEMes(diaIso), prazoCurto: diaEMes(cf.prazoDoChecklist(competencia)), numerosDoChecklist,
    pausar: (ligado: boolean) => gravarConfig({ ligado, fora: config.fora }),
    // a pausa do mês inteiro é do admin; o Recebe de cada empresa, o Fiscal também (02/12/2026: "libera permissão para poder
    // ativar ou desativar o envio para as empresas dela")
    podePausar: !!op?.admin,
    // o Mandar agora (02/12/2026: "libera para eles poderem disparar logo com algum botão"): os da tela com o Recebe ligado,
    // com e-mail e que ainda não receberam neste mês (o que deu erro vai de novo)
    paraMandarAgora: paraMandarAgora.length,
    mandarAgora,
    // os sem e-mail que ainda estão com o "Recebe" ligado, dos filtros da tela (30/11/2026: "coloca um botao para desmarcar os sem gmail")
    semEmailLigados: linhasDoChecklist.filter(l => !l.email && !l.fora).length,
    desligarOsSemEmail: async () => {
      if (pedindo === 'config') return;
      const codigos = linhasDoChecklist.filter(l => !l.email && !l.fora).map(l => String(l.codigo));
      if (!codigos.length) return;
      const ok = await modal({
        icone: 'envelope', titulo: 'Desligar o checklist de ' + codigos.length + (codigos.length === 1 ? ' cliente sem e-mail?' : ' clientes sem e-mail?'),
        texto: 'O "Recebe" fica desligado para quem não tem e-mail no Cadastro (só os da tela, com a busca e os filtros). Depois dá para ligar de novo um por um.',
        botoes: [{ rotulo: 'Desligar', valor: true, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }],
      });
      if (!ok) return;
      if (!(await gravarConfig({ ligado: config.ligado, fora: [...config.fora, ...codigos] }))) return;
      toast(codigos.length + (codigos.length === 1 ? ' cliente sem e-mail desligado.' : ' clientes sem e-mail desligados.'));
    },
    // a chave no título da coluna Recebe (30/11/2026: "coloca um botao de desmarcar rapido na checklist"): ligada se todos
    // os da tela recebem; o clique desliga todos os da tela (ou liga todos, se já estavam desligados), numa gravação só
    todosRecebem: linhasDoChecklist.length > 0 && linhasDoChecklist.every(l => !l.fora),
    alternarTodos: async () => {
      if (pedindo === 'config' || !linhasDoChecklist.length) return;
      const daTela = linhasDoChecklist.map(l => String(l.codigo));
      const desligar = linhasDoChecklist.every(l => !l.fora);
      // desligar a tela toda num clique pede confirmação; ligar não
      if (desligar) {
        const ok = await modal({
          icone: 'envelope', titulo: 'Desligar o checklist de ' + daTela.length + (daTela.length === 1 ? ' cliente?' : ' clientes?'),
          texto: 'O "Recebe" fica desligado para todos os clientes da tela (com a busca e os filtros). Depois dá para ligar de novo.',
          botoes: [{ rotulo: 'Desligar', valor: true, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }],
        });
        if (!ok) return;
      }
      const naTela = new Set(daTela);
      const fora = desligar ? [...config.fora, ...daTela] : config.fora.filter(x => !naTela.has(x));
      if (!(await gravarConfig({ ligado: config.ligado, fora }))) return;
      toast((desligar ? 'Desligados: ' : 'Ligados: ') + daTela.length + (daTela.length === 1 ? ' cliente.' : ' clientes.'));
    },
    alternarFora: async (codigo: number, tirar: boolean) => {
      if (pedindo === 'config') return; // um de cada vez: a lista de fora vai inteira
      await gravarConfig({ ligado: config.ligado, fora: tirar ? [...config.fora, String(codigo)] : config.fora.filter(x => x !== String(codigo)) });
    },
    // o atalho do "Sem e-mail": a aba Contato do Cadastro da empresa, para quem mexe no Cadastro
    podeAbrirContato: podeMexerNoCadastro(op),
    abrirContato: (codigo: number) => navegar(caminhoDoCadastro(String(codigo), 'contato')),
  };
}

/** O selo de um cliente na coluna do checklist do mês. null: sem selo (o cliente tirado ou sem e-mail, que as outras colunas já mostram). */
export function seloDoChecklist(s: cf.SituacaoDoCliente | undefined, o: { fora: boolean; comEmail: boolean; ligado: boolean; dia: string }): SeloDoChecklist | null {
  if (s?.situacao === 'enviada') return { tom: 'ok', rotulo: 'Enviado', quando: hora(s.em), dica: s.para.length ? 'Para ' + s.para.join(', ') : '' };
  if (s?.situacao === 'fila') return { tom: 'fila', rotulo: 'Enviando', quando: hora(s.em), dica: 'O robô está mandando' };
  if (s?.situacao === 'erro') return { tom: 'erro', rotulo: 'Não deu', quando: hora(s.em), dica: s.erro };
  if (o.fora || !o.comEmail) return null;
  if (!o.ligado) return { tom: 'pausado', rotulo: 'Pausado', quando: '', dica: 'O envio automático está desligado' };
  return { tom: 'aguarda', rotulo: 'Aguardando', quando: o.dia === 'hoje' ? 'sai hoje, 8h' : 'sai ' + o.dia + ', 8h', dica: 'O robô manda no último dia útil do mês, a partir das 8h' };
}

/** O selo de um cliente na coluna da Carta de balanço: enviada (com a hora), na fila, não deu ou ainda não enviada. */
export function seloDaCarta(s: cf.SituacaoDoCliente | undefined, comEmail: boolean): SeloDoChecklist {
  if (s?.situacao === 'enviada') return { tom: 'ok', rotulo: 'Enviada', quando: hora(s.em), dica: s.para.length ? 'Para ' + s.para.join(', ') : '' };
  if (s?.situacao === 'fila') return { tom: 'fila', rotulo: 'Na fila', quando: hora(s.em), dica: 'O robô vai mandar' };
  if (s?.situacao === 'erro') return { tom: 'erro', rotulo: 'Não deu', quando: hora(s.em), dica: s.erro };
  return { tom: 'neutro', rotulo: 'Não enviada', quando: '', dica: comEmail ? 'Marque e clique em Enviar marcados' : 'Falta o e-mail no Cadastro' };
}
