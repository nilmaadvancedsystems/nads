// ViewModel do Registro da Área do Cliente (12/11/2026: "a função de registro, onde o cliente vai ter acesso aos
// funcionários registrados, folha de pagamento, férias e afins"). O que vem do escritório (o robô grava no link):
//   - os funcionários, pelas guias do FGTS de cada mês (o CPF mascarado): quem está ativo, desde quando, a remuneração;
//   - os documentos do DP dos últimos meses (a folha, os recibos, o pró-labore, as férias, as rescisões, o FGTS, o INSS e o
//     cartão de ponto), da pasta da empresa no Drive, mês a mês e por categoria; o de um funcionário vai na ficha dele.
// E os pedidos de admissão, férias e desligamento (Vitor, 16/10/2026), que viram uma solicitação do tipo certo.
// 28/12/2026 (os quadros no jeito da Mercury): os valores vão como número, e a tela põe os centavos no alto.
import { areaCliente as ac, formatos } from '@nads/core';
import { formatoPeloNome, useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { baixarArquivo } from '../dados/baixar';
import { repoAreaCliente } from '../dados/repo';
import { repoSciReport } from '../dados/sciReport';
import { nomeDoZip } from '../dados/biblioteca';
import { tempoDeEmpresa } from '../dados/regras';
import { curvaDoInicio } from '../dados/painelDoInicio';
import { donoQueNaoRepete, fraseCurtaDasFerias, notaDasFerias, resumoDoRegistro } from '../dados/registroEnxuto';
import { useBaixarVarios } from './useBaixarVarios';
import { useVisualizar } from './useVisualizar';
import {
  dataBr, erroDaAdmissao, erroDaDemissao, erroDasFerias, nomeDaPessoa, textoDaAdmissao, textoDaDemissao, textoDasFerias,
  type PedidoDeAdmissao, type PedidoDeDemissao, type PedidoDeFerias,
} from '../dados/regras';
import type { DaCasca, PedidoDaTela } from './useAreaCliente';

export type Pedido = 'admissao' | 'ferias' | 'demissao';
/** a admissão em branco (com os padrões: SSP, Rua, 44 horas, não trabalha à noite) */
const criarAdmissaoVazia = (): PedidoDeAdmissao => ({
  nome: '', cpf: '', nascimento: '', pis: '', cargo: '', recebePor: 'Por mês (mensalista)', salario: '', inicio: '', contrato: 'Prazo indeterminado', observacoes: '',
  sexo: '', estadoCivil: '', racaCor: '', escolaridade: '', maeNome: '', nascCidade: '', nascUf: '', rg: '', rgOrgao: 'SSP', rgUf: '', rgEmissao: '',
  celular: '', cep: '', logradouroTipo: 'Rua', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '', horasSemana: '44', noturno: 'Não',
});

export type DadosDoPedido = PedidoDeAdmissao | PedidoDeFerias | PedidoDeDemissao;
const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** 'aaaa-mm' → '10/2026' */
const mesBr = (c: string) => (c ? c.slice(5, 7) + '/' + c.slice(0, 4) : '');

export function useDp({ token, area, hoje }: DaCasca) {
  const { toast } = useRetorno();
  // a busca geral abre esta tela com a busca já preenchida (13/11/2026)
  const { state } = useLocation();
  const [busca, setBusca] = useState(() => ((state ?? {}) as PedidoDaTela).busca ?? '');
  const [mostrarSaidas, setMostrarSaidas] = useState(false);
  // (27/11/2026: "faz puxar o recibo de pró-labore pelo sci report") os recibos de cada pessoa, publicados no SCI Report
  const [recibos, setRecibos] = useState<ac.ReciboDoSci[]>([]);
  useEffect(() => {
    let vivo = true;
    void repoSciReport.recibos(token).then(r => { if (vivo) setRecibos(r); });
    return () => { vivo = false; };
  }, [token]);
  const recibosDe = (nome: string) => recibos.filter(r => ac.reciboDaPessoa(r, nome)).map(r => ({ id: r.id, nome: r.nome, quando: mesBr(r.competencia) }));
  /** abre o recibo numa aba nova (aberta já no clique, senão o navegador bloqueia; o PDF chega depois) */
  async function abrirRecibo(id: string) {
    const aba = window.open('', '_blank');
    const pdf = await repoSciReport.pdfDoRecibo(token, id);
    if (!pdf) { aba?.close(); toast('Não deu para abrir o recibo agora. Tente de novo em alguns minutos.'); return; }
    const url = URL.createObjectURL(pdf.arquivo);
    if (aba) aba.location.href = url; else baixarArquivo(pdf.nome, pdf.arquivo);
  }
  // as abas do Registro (13/11/2026: "quero trabalhar no DP"): a equipe, as férias, a folha e o calendário
  const [abaDoRegistro, setAbaDoRegistro] = useState<'equipe' | 'ferias' | 'folha' | 'calendario'>('equipe');
  // o mês do calendário do DP (o de hoje; as setas andam)
  const [mesQueAbriu, setMesDoCalendario] = useState('');
  const vista = useVisualizar();
  const zip = useBaixarVarios();
  const meses = ac.mesesDosDocumentosDp(area.documentosDp);
  // (28/12/2026: "uma melhorada na estrutura do dp") um mês só para a aba Folha: o custo e os documentos andam juntos
  const [mesEscolhido, setMes] = useState('');
  const mesesDaAba = [...new Set([...meses, ...(area.pessoal?.historico ?? []).map(m => m.competencia)])].sort().reverse();
  const mes = mesesDaAba.includes(mesEscolhido) ? mesEscolhido : mesesDaAba[0] ?? '';
  // os documentos do mês, por categoria, na ordem da tela (as setas e o .zip andam por eles; só os que dá para baixar)
  const gruposDoMes = ac.documentosPorCategoria(area.documentosDp.filter(d => d.competencia === mes));
  const docsDoMes = gruposDoMes.flatMap(g => g.documentos).filter(d => d.partes > 0);
  const [baixando, setBaixando] = useState('');

  /** confere e manda o pedido como solicitação; devolve o erro em português, ou '' quando foi */
  async function pedir(pedido: Pedido, dados: DadosDoPedido, avisarEnvio = false, aoCriar?: (id: string) => void): Promise<string> {
    const problema = pedido === 'admissao' ? erroDaAdmissao(dados as PedidoDeAdmissao) : pedido === 'ferias' ? erroDasFerias(dados as PedidoDeFerias) : erroDaDemissao(dados as PedidoDeDemissao);
    if (problema) return problema;
    // a janela já fechou: sem este aviso, nada aparece enquanto o pedido vai
    if (avisarEnvio) toast('Enviando o pedido…');
    const texto = pedido === 'admissao' ? textoDaAdmissao(dados as PedidoDeAdmissao) : pedido === 'ferias' ? textoDasFerias(dados as PedidoDeFerias) : textoDaDemissao(dados as PedidoDeDemissao);
    const foto = pedido === 'admissao' ? (dados as PedidoDeAdmissao).foto : undefined;
    try {
      const id = await repoAreaCliente.abrirChamado(token, { tipo: pedido, texto, ...(foto ? { foto } : {}) });
      if (!id) return 'Não deu para enviar o pedido. Tente de novo.';
      aoCriar?.(id);
    } catch (e) {
      // o banco recusou (link revogado) ou caiu a internet: a frase vem pronta do repositório
      return e instanceof Error ? e.message : 'Não deu para enviar o pedido. Tente de novo.';
    }
    toast('Pedido enviado ao escritório. Acompanhe em Solicitações.');
    return '';
  }

  async function baixar(id: string) {
    setBaixando(id);
    // o mês antigo vem do escritório na hora (ficha 37): avisa que leva alguns segundos
    const antigo = area.documentosDp.find(d => d.id === id);
    if (antigo?.sobPedido && !(antigo.partes > 0)) toast('Buscando o arquivo no escritório. Leva alguns segundos.');
    try {
      const r = await repoAreaCliente.baixarDocumentoDp(token, id);
      if (r) baixarArquivo(r.nome, r.arquivo); else toast('Não achamos este arquivo agora. Tente de novo em alguns minutos ou peça ao escritório em Solicitações.');
    } finally { setBaixando(''); }
  }

  const funcionarios = area.pessoal?.funcionarios ?? [];
  const nomeDe = new Map(funcionarios.map(f => [f.id, nomeDaPessoa(f.nome)]));
  const docsDe = (id: string) => area.documentosDp.filter(d => d.funcionario === id);
  /** um documento como a tela mostra: o nome, de quem, o mês e o tamanho, o ícone e se dá para baixar */
  // sem a extensão (o ícone já diz o tipo) e, na ficha da pessoa, sem o nome dela de novo (12/11/2026)
  const linhaDoDoc = (d: ac.DocumentoDoDp, naFicha = false) => ({
    id: d.id, nome: d.nome.replace(/\.[a-z0-9]{2,5}$/i, ''), formato: formatoPeloNome(d.nome), dono: d.funcionario && !naFicha ? nomeDe.get(d.funcionario) ?? '' : '',
    detalhe: [mesBr(d.competencia), d.tamanho ? ac.tamanhoLegivel(d.tamanho) : ''].filter(Boolean).join(' · '),
    // o mês antigo também baixa: o escritório manda na hora (ficha 37, 24/11/2026)
    podeBaixar: d.partes > 0 || !!d.sobPedido,
  });
  const b = sem(busca.trim());
  // o RH NET da SCI (25/11/2026): quem não está já pelas guias do FGTS (o mesmo CPF mascarado)
  const doRh = (area.pessoal?.rhnet ?? []).filter(c => !c.cpf || !funcionarios.some(f => f.cpf === c.cpf))
    .map(c => ({ ...c, naFolha: c.situacao === 'Na folha', socio: /^Sócio/.test(c.tipo) }));
  // quem está só no sistema de folha também pode ter férias e demissão pedidas (28/12/2026)
  const nomesAtivos = funcionarios.filter(f => f.ativo).map(f => nomeDaPessoa(f.nome));
  const soNaFolha = [...new Set(doRh.filter(c => c.naFolha && !c.socio).map(c => nomeDaPessoa(c.nome)))].filter(n => !nomesAtivos.some(a => sem(a) === sem(n)));
  // a equipe: os ativos ou quem saiu (um ou outro), com a busca
  const visiveis = funcionarios.filter(f => (mostrarSaidas ? !f.ativo : f.ativo) && (!b || sem(f.nome + ' ' + f.cpf + ' ' + f.matricula).includes(b)))
    .sort((x, y) => nomeDaPessoa(x.nome).localeCompare(nomeDaPessoa(y.nome)));
  const iniciais = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();

  // as férias de cada ativo pelo tempo no registro, descontando os recibos de férias dele (os meses distintos)
  const recibosDeFerias = (id: string) => area.documentosDp.filter(d => d.categoria === 'ferias' && d.funcionario === id).map(d => d.competencia);
  // quem veio só do cadastro do DP (28/12/2026) não tem os recibos aqui: estimar diria "venceu" para quem já tirou as férias
  // e quem foi admitido antes da primeira guia lida: a conta sairia do mês da guia, não da admissão (28/12/2026)
  const estimaBem = (f: ac.FuncionarioDoRegistro) => f.fonte !== 'dp' && (!f.admissao || f.admissao.slice(0, 7) >= f.desde);
  const ativos = funcionarios.filter(f => f.ativo && f.desde && (!!f.periodosDeFerias?.length || !!f.feriasVencidas || estimaBem(f)));
  // as férias de cada um (13/11/2026: a folha de verdade): pela previsão de férias do DP quando veio; senão, a estimativa
  // pelas guias, que o holerite corrige quando marca "Férias Vencidas"
  const feriasDe = new Map(ativos.map(f => {
    const estimativa = ac.feriasDoFuncionario(f.desde, hoje, recibosDeFerias(f.id));
    const pelaPrevisao = f.periodosDeFerias?.length ? ac.feriasPelaFolha(f.periodosDeFerias, hoje) : null;
    let x: ac.FeriasDoFuncionario = pelaPrevisao ?? estimativa;
    if (!pelaPrevisao && f.feriasVencidas && x.situacao !== 'vencida') x = { ...x, situacao: 'vencida', pendentes: Math.max(1, x.pendentes), texto: 'O holerite marca férias vencidas · ' + x.texto };
    return [f.id, { ...x, pelaFolha: !!pelaPrevisao || !!f.feriasVencidas }] as const;
  }));
  const TOM_DAS_FERIAS: Record<ac.SituacaoDasFerias, string> = { vencida: 'ruim', 'vence-logo': 'atencao', tem: 'bom', 'a-adquirir': 'neutro' };
  const ROTULO_DAS_FERIAS: Record<ac.SituacaoDasFerias, string> = { vencida: 'Venceu', 'vence-logo': 'Vence logo', tem: 'Pode tirar', 'a-adquirir': 'Em dia' };
  const mesDeHoje = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0');
  // o prazo (28/12/2026): quantos meses faltam para o limite (ou para as próximas férias) e quanto do ano dele já passou
  const prazoDasFerias = (x: ac.FeriasDoFuncionario) => {
    const alvo = x.limite ?? x.aPartirDe ?? mesDeHoje;
    const n = (Number(alvo.slice(0, 4)) - Number(mesDeHoje.slice(0, 4))) * 12 + Number(alvo.slice(5, 7)) - Number(mesDeHoje.slice(5, 7));
    const meses = (k: number) => k + (k === 1 ? ' mês' : ' meses');
    return {
      falta: x.situacao === 'a-adquirir' ? 'Em dia' : x.situacao === 'vencida' ? (n < 0 ? 'Venceu há ' + meses(-n) : n ? 'Vencida' : 'Venceu este mês') : n > 0 ? (n === 1 ? 'Falta ' : 'Faltam ') + meses(n) : 'Vence este mês',
      passou: x.situacao === 'vencida' ? 100 : Math.min(97, Math.max(4, Math.round(((12 - n) / 12) * 100))),
    };
  };
  const ferias = ativos.map(f => ({ f, x: feriasDe.get(f.id)! }))
    .sort((a, b) => ac.ORDEM_DAS_FERIAS[a.x.situacao] - ac.ORDEM_DAS_FERIAS[b.x.situacao] || (a.x.limite ?? a.x.aPartirDe ?? '').localeCompare(b.x.limite ?? b.x.aPartirDe ?? '') || a.f.nome.localeCompare(b.f.nome))
    .map(({ f, x }) => ({ id: f.id, nome: nomeDaPessoa(f.nome), tom: TOM_DAS_FERIAS[x.situacao], rotulo: ROTULO_DAS_FERIAS[x.situacao], texto: x.texto, podeProgramar: x.situacao !== 'a-adquirir', pelaFolha: x.pelaFolha, ...prazoDasFerias(x),
      // (16/11/2026: "muita informação") a linha da lista só com a data; os dias e o período aquisitivo vão na ficha
      frase: /^Férias em dia/.test(x.texto) && x.aPartirDe ? 'Próximas a partir de ' + mesBr(x.aPartirDe) : fraseCurtaDasFerias(x.texto),
      resto: x.texto.split(' · ').filter(p => /(a tirar|^período)/.test(p)).join(' · ') }));
  const feriasUrgentes = ferias.filter(x => x.tom === 'ruim' || x.tom === 'atencao').length;
  const doSistema = doRh.filter(c => c.naFolha && !c.socio).length, socios = doRh.filter(c => c.naFolha && c.socio).length;
  const feriasParaTirar = ferias.filter(x => x.podeProgramar).length;
  // de onde vieram as férias: todas pela previsão do DP, algumas, ou nenhuma (a estimativa)
  const feriasFonte: 'folha' | 'misto' | 'guias' = !ferias.length || !ferias.some(x => x.pelaFolha) ? 'guias' : ferias.every(x => x.pelaFolha) ? 'folha' : 'misto';

  // o custo da folha mês a mês (as guias do FGTS): os salários (a base) e o FGTS, empilhados
  const historico = area.pessoal?.historico ?? [];
  // (28/12/2026) em lista, os 6 últimos meses com o valor de cada um; o ano só aparece no mês de outro ano
  const mesesDaFolha = historico.slice(-6).reverse();
  const maiorFolha = Math.max(1, ...mesesDaFolha.map(m => m.base + m.fgts));
  // o custo do mês da aba; sem o custo dele, o mês anterior mais perto que tem (o cartão diz de que mês é); antes do primeiro
  // mês do histórico não há custo para mostrar
  const antes = historico.filter(m => m.competencia <= mes).length;
  const iFoco = antes - 1;
  const ultimoDaFolha = historico[iFoco];
  const anteriorDaFolha = historico[iFoco - 1];

  // o calendário do DP do mês escolhido
  const doCalendario = funcionarios.map(f => ({ nome: nomeDaPessoa(f.nome).split(' ')[0], desde: f.admissao?.slice(0, 7) || f.desde, ativo: f.ativo, ferias: feriasDe.get(f.id) }));
  const mesMais = (m: string, n: number) => { const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  // abre no mês de hoje; no fim do mês, sem mais nada por vir, já abre no próximo (28/12/2026)
  const datasDeHoje = ac.calendarioDoDp(mesDeHoje, doCalendario);
  const mesDoCalendario = mesQueAbriu || (datasDeHoje.length && datasDeHoje.every(d => d.dia && d.dia < hoje.getDate()) ? mesMais(mesDeHoje, 1) : mesDeHoje);
  const calendario = mesDoCalendario === mesDeHoje ? datasDeHoje : ac.calendarioDoDp(mesDoCalendario, doCalendario);
  const DIAS_DA_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const inicioDeHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());

  return {
    aba: abaDoRegistro, escolherAba: setAbaDoRegistro,
    abas: [
      { id: 'equipe' as const, rotulo: 'Equipe', conta: 0 },
      { id: 'ferias' as const, rotulo: 'Férias', conta: feriasUrgentes },
      { id: 'folha' as const, rotulo: 'Folha', conta: 0 },
      { id: 'calendario' as const, rotulo: 'Calendário', conta: 0 },
    ],
    // as férias (13/11/2026: os avisos de férias)
    ferias,
    // os números do alto da equipe (28/12/2026)
    numeros: { ativos: funcionarios.filter(f => f.ativo).length + doSistema, vencendo: feriasUrgentes, socios },
    // quem vem primeiro para programar (a lista já vem pela urgência): o link "com férias para tirar" abre o pedido dela
    // (23/11/2026: "quando eu clicar aqui quero que abra a requisiçao de ferias")
    primeiraParaTirar: ferias.find(x => x.podeProgramar)?.nome,
    // (16/11/2026: "muita informação") a nota do pé das férias numa frase; o resumo é do quadro da equipe no Início
    notaDasFerias: notaDasFerias(feriasFonte),
    resumo: resumoDoRegistro({ ativos: funcionarios.filter(f => f.ativo).length + doSistema, paraTirar: feriasParaTirar, urgentes: feriasUrgentes, socios }),
    feriasDoFuncionario: (id: string) => { const x = feriasDe.get(id); return x ? { rotulo: ROTULO_DAS_FERIAS[x.situacao], tom: TOM_DAS_FERIAS[x.situacao], texto: x.texto } : null; },
    // o custo da folha
    // a curva dos meses (a folha que está aqui já fechou: nenhum mês fica de fora); com menos de 3, a lista em barras
    folhaCurva: curvaDoInicio(historico.map(m => ({ competencia: m.competencia, total: m.base + m.fgts })), '9999'),
    folhaLista: mesesDaFolha.map((m, i) => ({
      chave: m.competencia, foco: historico.length - 1 - i === iFoco, largura: Math.max(2, Math.round(((m.base + m.fgts) / maiorFolha) * 1000) / 10),
      mes: m.competencia.slice(0, 4) === mesesDaFolha[0].competencia.slice(0, 4) ? formatos.mesCurto(m.competencia).split('/')[0] : formatos.mesCurto(m.competencia),
      valor: formatos.reais(m.base + m.fgts),
      aria: formatos.capital(formatos.rot(m.competencia).toLowerCase()) + ': ' + formatos.reais(m.base + m.fgts) + ' (salários ' + formatos.reais(m.base) + ' + FGTS ' + formatos.reais(m.fgts) + ')',
      escolher: () => setMes(m.competencia),
    })),
    custoDoMes: ultimoDaFolha ? {
      mes: formatos.rot(ultimoDaFolha.competencia).toLowerCase(),
      salarios: ultimoDaFolha.base, fgts: ultimoDaFolha.fgts, total: ultimoDaFolha.base + ultimoDaFolha.fgts,
      variacao: anteriorDaFolha && anteriorDaFolha.base + anteriorDaFolha.fgts > 0
        ? Math.round((((ultimoDaFolha.base + ultimoDaFolha.fgts) / (anteriorDaFolha.base + anteriorDaFolha.fgts)) - 1) * 1000) / 10 : null,
      porFuncionario: ultimoDaFolha.funcionarios ? (ultimoDaFolha.base + ultimoDaFolha.fgts) / ultimoDaFolha.funcionarios : null,
      // (13/11/2026) pelos holerites do mês, quando o DP salvou a folha: o que foi descontado e o que foi pago
      holerite: ultimoDaFolha.holerites ? { descontos: ultimoDaFolha.descontos ?? 0, inss: ultimoDaFolha.inss ?? 0, irrf: ultimoDaFolha.irrf ?? 0, liquido: ultimoDaFolha.liquido ?? 0 } : null,
    } : null,
    // o calendário
    calendario: {
      titulo: formatos.capital(formatos.rot(mesDoCalendario).toLowerCase()),
      anterior: () => setMesDoCalendario(mesMais(mesDoCalendario, -1)),
      proximo: () => setMesDoCalendario(mesMais(mesDoCalendario, 1)),
      datas: calendario.map((d, k) => {
        const data = d.dia ? new Date(Number(mesDoCalendario.slice(0, 4)), Number(mesDoCalendario.slice(5, 7)) - 1, d.dia) : null;
        // a data sem dia (o aniversário de empresa) passa com o mês
        const passou = !data ? mesDoCalendario < mesDeHoje : data < inicioDeHoje;
        const faltam = data ? Math.round((data.getTime() - inicioDeHoje.getTime()) / 86400000) : 0;
        return { chave: k + d.tipo, dia: d.dia ? String(d.dia).padStart(2, '0') : '', semana: data ? DIAS_DA_SEMANA[data.getDay()].slice(0, 3) : 'no mês', diaDaSemana: data ? DIAS_DA_SEMANA[data.getDay()] : '',
          quando: !data ? '' : faltam === 0 ? 'hoje' : faltam === 1 ? 'amanhã' : 'em ' + faltam + ' dias', titulo: d.titulo, detalhe: d.detalhe, passou };
      }),
    },
    competencia: mesBr(area.pessoal?.competencia ?? ''),
    temFuncionarios: funcionarios.length > 0,
    // o cadastro no RH NET da SCI (25/11/2026; o dono: "pode mostrar do jeito que sugeriu"): sem salário, o CPF mascarado
    // o cadastro no RH NET da SCI (25/11/2026; "integra isso mais bonito"): no mesmo cartão da equipe, sem salário. Quem
    // já está pelas guias do FGTS (o mesmo CPF mascarado) não aparece duas vezes
    temRhNet: doRh.length > 0,
    rhnet: mostrarSaidas ? [] : doRh.filter(c => !b || sem(c.nome).includes(b) || c.cpf.includes(busca.trim())).map(c => ({
      id: c.id, nome: nomeDaPessoa(c.nome), tipo: c.tipo || 'Funcionário', cpf: c.cpf || '—', situacao: c.situacao || 'No sistema de folha',
      // (26/11/2026: "nao tem como abrir o funcionario com click") a ficha: o que a situação quer dizer
      explica: c.naFolha ? 'Está na folha do escritório (sistema de folha da SCI).'
        : c.situacao === 'Recusado' ? 'O departamento pessoal recusou esta admissão. Fale com o escritório para entender o motivo.'
          : c.situacao === 'Indo para a folha' ? 'O escritório liberou a admissão; ela está indo para a folha.'
            : 'A admissão chegou ao escritório e está sendo conferida pelo departamento pessoal antes de ir para a folha.',
      tempo: c.naFolha && c.entrada ? tempoDeEmpresa(c.entrada, hoje).replace(/^há /, '') : '',
      // a admissão ainda não liberada: a empresa completa o cadastro e libera (26/11/2026)
      podeCompletar: c.situacao === 'Aguardando o escritório',
      recibos: recibosDe(c.nome),
      // o selo só quando pede atenção: ainda não está na folha
      selo: c.naFolha ? null : c.situacao === 'Recusado' ? { rotulo: 'Recusada', tom: 'ruim' } : c.situacao === 'Indo para a folha' ? { rotulo: 'Liberada', tom: 'neutro' } : { rotulo: 'Em admissão', tom: 'atencao' },
      pe: {
        entrada: c.entrada ? dataBr(c.entrada) : '—',
        rotulo: c.naFolha ? 'Registrado há' : 'CPF',
        valor: c.naFolha ? (c.entrada ? tempoDeEmpresa(c.entrada, hoje).replace(/^há /, '') : '—') : c.cpf || '—',
      },
    })),
    // devolve a Promise: a ficha guarda o próprio "Abrindo…"
    abrirRecibo,
    funcionarios: visiveis.map(f => ({
      recibos: recibosDe(f.nome),
      id: f.id, nome: nomeDaPessoa(f.nome), iniciais: iniciais(nomeDaPessoa(f.nome)), cpf: f.cpf, matricula: f.matricula, desde: mesBr(f.desde), remuneracao: f.fonte === 'dp' && !f.remuneracao ? null : f.remuneracao,
      ativo: f.ativo, situacao: f.ativo ? 'Ativo' : 'Saiu em ' + mesBr(f.ultimo), documentos: docsDe(f.id).length,
      // há quanto tempo está no registro (13/11/2026: a ficha refeita)
      tempo: f.ativo && (f.admissao || f.desde) ? tempoDeEmpresa(f.admissao ?? f.desde + '-01', hoje).replace(/^há /, '') : '',
      // (13/11/2026) do holerite, quando veio: o cargo, a admissão de verdade, o salário, o líquido e o afastamento (sem o motivo)
      cargo: f.cargo ?? '', admissao: f.admissao ? dataBr(f.admissao) : '',
      salarioBase: f.salarioBase ?? null, liquido: f.liquido ?? null,
      afastado: f.ativo && f.afastadoDe ? 'Afastado ' + (f.afastadoAte ? 'de ' + dataBr(f.afastadoDe) + ' a ' + dataBr(f.afastadoAte) : 'desde ' + dataBr(f.afastadoDe)) : '',
      pelaFolha: f.fonte === 'folha',
      ferias: f.ativo ? (() => { const x = feriasDe.get(f.id); return x ? { rotulo: ROTULO_DAS_FERIAS[x.situacao], tom: TOM_DAS_FERIAS[x.situacao] } : null; })() : null,
      // o cartão da equipe mais limpo (16/11/2026: "muita informação"): uma frase (o cargo; sem ele, o tempo na empresa;
      // quem saiu, quando saiu) e um selo só quando pede atenção (afastado, férias vencidas ou vencendo); "Em dia" e
      // "Pode tirar" ficam na aba Férias
      linha: !f.ativo ? 'Saiu em ' + mesBr(f.ultimo) : f.cargo || (f.admissao || f.desde ? tempoDeEmpresa(f.admissao ?? f.desde + '-01', hoje).replace(/^há /, '') + ' na empresa' : ''),
      // embaixo do nome só o cargo; o tempo na empresa (ou quando saiu) e o salário vão nas colunas da tabela
      cargoOuFuncao: f.cargo || 'Funcionário',
      // o que veio só do cadastro do DP não traz salário: no lugar, a admissão
      pe: { ...(f.fonte === 'dp' && f.salarioBase == null && !f.remuneracao ? { rotulo: 'Admissão', salario: f.admissao ? dataBr(f.admissao) : '—' } : { rotulo: 'Salário', salario: f.salarioBase ?? f.remuneracao }),
        rotuloDoTempo: f.ativo ? 'Registrado há' : 'Saiu em',
        tempo: !f.ativo ? mesBr(f.ultimo) : f.admissao || f.desde ? tempoDeEmpresa(f.admissao ?? f.desde + '-01', hoje).replace(/^há /, '') : '—' },
      selo: f.ativo && f.afastadoDe ? { rotulo: 'Afastado', tom: 'neutro' }
        : f.ativo ? (() => { const x = feriasDe.get(f.id); return x && (x.situacao === 'vencida' || x.situacao === 'vence-logo') ? { rotulo: ROTULO_DAS_FERIAS[x.situacao], tom: TOM_DAS_FERIAS[x.situacao] } : null; })() : null,
      /** os documentos dele, o mais novo primeiro (a ficha) */
      docs: docsDe(f.id).sort((x, y) => y.competencia.localeCompare(x.competencia)).map(d => linhaDoDoc(d, true)),
    })),
    ativosN: funcionarios.filter(f => f.ativo).length,
    saidas: funcionarios.filter(f => !f.ativo).length,
    mostrarSaidas, verAtivos: () => setMostrarSaidas(false), verSaidas: () => setMostrarSaidas(true),
    vista, verDoc: (id: string) => vista.ver(id, () => repoAreaCliente.baixarDocumentoDp(token, id)),
    // o mesmo padrão da Central (13/11/2026): as setas andam pelos documentos do mês; a folha do mês num .zip
    setas: vista.setas(docsDoMes.map(d => d.id), id => repoAreaCliente.baixarDocumentoDp(token, id)),
    docsDoMesN: docsDoMes.length, juntando: zip.juntando, separados: zip.separados,
    baixarFolha: () => { void zip.baixarVarios(docsDoMes.map(d => d.id), id => repoAreaCliente.baixarDocumentoDp(token, id), nomeDoZip(area.resumo?.empresas?.[0]?.nome ?? '', mes, 'Folha')); },
    busca, mudarBusca: setBusca,
    // os documentos do mês, por categoria
    meses: mesesDaAba.map(m => ({ valor: m, rotulo: formatos.capital(formatos.rot(m).toLowerCase()) })),
    mes, mudarMes: setMes,
    // (16/11/2026: "muita informação") de quem é, só quando o nome do arquivo ainda não diz
    grupos: gruposDoMes.map(g => ({ categoria: g.categoria, rotulo: g.rotulo, docs: g.documentos.map(d => { const l = linhaDoDoc(d); return { ...l, quem: donoQueNaoRepete(l.nome, l.dono) }; }) })),
    baixar: (id: string) => { void baixar(id); }, baixando,
    // os pedidos
    pedir, nomes: [...nomesAtivos, ...soNaFolha].sort(),
    // (26/11/2026: "funcao selecionavel puxando do rh net") os cargos da empresa no RH NET, para o Cargo da admissão
    cargos: area.pessoal?.rhnetCargos ?? [],
    // quem pode sair de férias, para a janela (13/11/2026): a que vence primeiro no alto, com o selo de cada um
    equipeDasFerias: funcionarios.filter(f => f.ativo).map(f => ({ f, x: feriasDe.get(f.id) }))
      .sort((a, b) => (a.x ? ac.ORDEM_DAS_FERIAS[a.x.situacao] : 9) - (b.x ? ac.ORDEM_DAS_FERIAS[b.x.situacao] : 9) || a.f.nome.localeCompare(b.f.nome))
      .map(({ f, x }) => ({ nome: nomeDaPessoa(f.nome), rotulo: x ? ROTULO_DAS_FERIAS[x.situacao] : '', tom: x ? TOM_DAS_FERIAS[x.situacao] : 'neutro', texto: x?.texto ?? '', limite: x?.limite ?? '' }))
      .concat(soNaFolha.map(nome => ({ nome, rotulo: '', tom: 'neutro', texto: '', limite: '' }))),
    hoje,
    /** (26/11/2026: "coloca aqui para a pessoa mesmo liberar") completar a admissão que está no sistema de folha: o nome e o
     *  primeiro dia já vêm; o resto a pessoa preenche (o RH NET troca o cadastro inteiro) e vai liberado para o DP importar */
    completarAdmissao: (c: { id: string; nome: string; entrada: string }): PedidoDeAdmissao => ({
      ...criarAdmissaoVazia(), nome: c.nome, inicio: c.entrada !== '—' ? c.entrada : '', idNoRhNet: c.id.replace(/\D/g, ''),
    }),
    novaAdmissao: (): PedidoDeAdmissao => criarAdmissaoVazia(),
    novasFerias: (empregado = ''): PedidoDeFerias => ({ empregado, inicio: '', dias: '30 dias', adiantar13: false, observacoes: '' }),
    novaDemissao: (empregado = ''): PedidoDeDemissao => ({ empregado, ultimoDia: '', motivo: '', aviso: 'Trabalhado', observacoes: '' }),
    dataBr,
  };
}
