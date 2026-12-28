// ViewModel do painel do SIEG na etapa do Fiscal (06/10/2026): na Inicial, quantas notas o cliente emitiu e recebeu no
// mês (a contagem da madrugada, ou o "Contar agora") e o "Baixar XMLs do SIEG" (07/10/2026: todos os XMLs do mês na pasta
// do cliente no Drive, para o Alterdata, e o resumo das notas no nads); na Conferência de Saídas, a sequência das saídas
// (os buracos e as canceladas), que o robô baixa quando pedem. O robô desligado (sem as credenciais do SIEG) aparece como
// aviso. Cada pedido abre a janela flutuante do andamento (os passos, a barra e o resultado, ou o erro).
import { tarefas as t } from '@nads/core';
import { baixarBytes, useRetorno } from '@nads/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PedidoSieg } from '../../dados/sieg';
import { useNovidade } from '../../../../comum/novidades';
import { FORMATOS_DO_SIEG, nomeDoZip, NOTAS_DO_ZIP, rotuloDoBotao, zipNoFormato, zipSoTomados, type FormatoDoSieg, type NotasDoZip } from '../../dados/siegZip';
import { useSieg } from '../../dados/repo';
import { avisoDasFalhas, comPdfs } from '../fiscal/sieg/pdfsDoZip';

const quando = (iso: string) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
const rodando = (p: PedidoSieg | null) => !!p && (p.status === 'pendente' || p.status === 'processando');

type Janela = 'contagem' | 'xmls';

// o formato do .zip (11/11/2026: "uma opção de baixar pdf ou uma de baixar os 2"): lembrado neste navegador
export const CHAVE_FORMATO = 'nads-sieg-formato';
export function formatoGuardado(): FormatoDoSieg {
  try { const v = localStorage.getItem(CHAVE_FORMATO); return v === 'xml' || v === 'pdf' || v === 'ambos' ? v : 'ambos'; } catch { return 'ambos'; }
}

/**
 * Quais notas vão no .zip (28/12/2026), lembrado neste navegador; sem escolha, só os tomados ("Deixar como padrão"). Só com o documento da empresa (o Fiscal › SIEG passa; a rotina
 * não): sem ele não dá para saber o que é tomado, e vem tudo.
 */
export function useNotasDoZip(documento: string) {
  const [escolha, setEscolha] = useState<NotasDoZip>(() => { try { return localStorage.getItem('nads-sieg-notas') === 'tudo' ? 'tudo' : 'tomados'; } catch { return 'tomados'; } });
  const podeEscolher = useNovidade('sieg-so-tomados') && !!documento;
  return {
    podeEscolher, opcoes: NOTAS_DO_ZIP,
    notas: podeEscolher ? escolha : 'tudo' as NotasDoZip,
    escolher(n: NotasDoZip) { setEscolha(n); try { localStorage.setItem('nads-sieg-notas', n); } catch { /* sem storage: vale só agora */ } },
  };
}

/** Os passos de cada pedido; o passo da vez sai do status e do andamento que o robô grava. */
function passosDe(tipo: Janela, p: PedidoSieg | null, formato: FormatoDoSieg = 'ambos'): { passos: string[]; atual: number; pct: number } {
  if (tipo === 'contagem') {
    const passos = ['Pedido enviado ao robô', 'O robô pegou o pedido', 'Contando as notas emitidas no SIEG', 'Contando as notas recebidas no SIEG', 'Pronto'];
    const atual = !p ? 0 : p.status === 'pendente' ? 1 : p.status === 'processando' ? (p.andamento === 'recebidas' ? 3 : 2) : p.status === 'concluido' ? 4 : 0;
    return { passos, atual, pct: [8, 25, 50, 78, 100][atual] };
  }
  // a ordem (08/10/2026: "seja entregue para a pessoa o zip dos XML, depois que ele introduza esses XML no sistema (nads),
  // depois que ele salve no drive"): o .zip, as notas no nads, o Drive
  const a = p ? p.andamento : '';
  const passos = ['Pedido enviado ao robô', 'O robô pegou o pedido', 'Conferindo no SIEG e baixando as notas', formato === 'xml' ? 'O .zip no seu computador' : 'Os PDFs e o .zip no seu computador', 'Lendo as notas no nads', 'Salvando na pasta do cliente no Drive', 'Pronto'];
  // a fase que o robô grava (08/10/2026); sem ela (o robô antigo), pelo texto do andamento
  const PELA_FASE = { baixando: 2, entregando: 3, nads: 4, drive: 5, pronto: 6 } as const;
  const fase = p?.fase ? PELA_FASE[p.fase] : /^Salvando/.test(a) ? 5 : /^Lendo/.test(a) ? 4 : /^Entregando/.test(a) ? 3 : 2;
  const atual = !p ? 0 : p.status === 'pendente' ? 1 : p.status === 'processando' ? fase : p.status === 'concluido' ? 6 : 0;
  // a porcentagem de verdade quando o robô manda (o download pesado pela contagem, o Drive arquivo por arquivo)
  const pct = atual === 6 ? 100 : p?.status === 'processando' && typeof p.pct === 'number' ? Math.max(2, Math.min(99, p.pct)) : [0, 1, 40, 72, 82, 90, 100][atual];
  return { passos, atual, pct };
}

export function fraseDoConferido(c: { notas: number; canceladas: number }): string {
  const partes = [c.notas ? c.notas + (c.notas === 1 ? ' nota nova' : ' notas novas') : '', c.canceladas ? c.canceladas + (c.canceladas === 1 ? ' cancelada' : ' canceladas') : ''].filter(Boolean);
  return partes.length ? 'O SIEG trouxe depois ' + partes.join(' e ') + ': baixe de novo' : '';
}

export function useSiegDaEtapa(tipo: 'contagem' | 'saidas', codigo: string, competencia: string, documento = '') {
  const repo = useSieg();
  const { toast } = useRetorno();
  const robo = repo.robo();
  const cont = repo.contagem(codigo, competencia);
  const sai = repo.saidas(codigo, competencia);
  const notas = repo.notas(codigo, competencia);
  const pedido = repo.pedido(codigo, competencia, 'saidas');
  const pedidoContagem = repo.pedido(codigo, competencia, 'contagem');
  const pedidoXmls = repo.pedido(codigo, competencia, 'xmls');
  const contando = rodando(pedidoContagem);
  const baixandoXmls = rodando(pedidoXmls);
  // a janela do andamento (Vitor, 07/10/2026: "quero uma barra de progresso/tela flutuante para a pessoa ter o feedback"):
  // abre no clique, acompanha o pedido e fica até o ×
  const [janela, setJanela] = useState<Janela | null>(null);
  // o pedido que já estava no banco no clique (31/10/2026: a janela abria como "pronta" com o resultado de antes, e o
  // .zip do pedido anterior baixava sozinho antes do novo)
  const [antesDoPedido, setAntesDoPedido] = useState('');
  // o formato do clique (11/11/2026: "apertei para puxar pdf, não xml" e a janela dizia "Baixando os XMLs")
  const [formatoDoPedido, setFormatoDoPedido] = useState<FormatoDoSieg>(formatoGuardado);
  const oQue = formatoDoPedido === 'xml' ? 'XMLs' : formatoDoPedido === 'pdf' ? 'PDFs' : 'XMLs e PDFs';
  // a nota aberta no Ver (23/10/2026: "conferir as danfe direto pelo app"; a NF-e na DANFE, o CT-e no espelho: VerANota)
  const [vendo, setVendo] = useState('');
  // o relógio da janela (o tempo passado e o que falta), de segundo em segundo enquanto o robô trabalha
  const [agora, setAgora] = useState(() => Date.now());
  const conf = useMemo(() => (sai.dados ? t.sieg.conferirSaidas(sai.dados) : null), [sai.dados]);
  const linhas = (r: Record<t.sieg.TipoDeNota, number>) => t.sieg.TIPOS_DE_NOTA.filter(x => r[x.id] > 0).map(x => ({ rotulo: x.rotulo, n: r[x.id] }));
  const pedindo = rodando(pedido);
  // com o documento da empresa, as notas por lado e tipo: "929 recebidas" juntava o frete da venda com a compra (28/12/2026)
  const lados = useMemo(() => (notas.dados && documento ? t.sieg.fraseDoPainel(t.sieg.painelDoSieg(notas.dados, true, documento)) : ''), [notas.dados, documento]);

  const doTipo = janela === 'contagem' ? pedidoContagem : janela === 'xmls' ? pedidoXmls : null;
  const pJanela = doTipo && doTipo.id !== antesDoPedido ? doTipo : null;
  const trabalhando = rodando(pJanela);
  useEffect(() => {
    if (!trabalhando) return;
    const r = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(r);
  }, [trabalhando]);
  const andamento = janela ? (() => {
    const { passos, atual, pct } = passosDe(janela, pJanela, formatoDoPedido);
    const driveAndando = janela === 'xmls' && pJanela?.status === 'concluido' && pJanela.drive && !pJanela.drive.pronto ? pJanela.drive : null;
    const pronto = atual === passos.length - 1;
    return {
      titulo: janela === 'contagem'
        ? (pronto ? 'Contagem pronta' : 'Contando no SIEG')
        : (pronto ? oQue + ' baixados' : 'Baixando os ' + oQue + ' do SIEG'),
      tituloDoErro: janela === 'contagem' ? 'A contagem não deu certo' : 'Os ' + oQue + ' não vieram',
      erro: pJanela?.status === 'erro' ? pJanela.erro || 'o robô não conseguiu' : '',
      pronto, pct,
      /** a janela do "Baixar XMLs" (mostra o "Baixar o .zip") */
      xmls: janela === 'xmls',
      // o que o robô está fazendo agora (ex.: "Recebidas · NF-e (120 XMLs até agora)")
      // pronto para a pessoa e o Drive ainda gravando por trás (09/10/2026): o passo do Drive segue andando
      // (31/10/2026) sem ter esperado a leitura do Drive, o robô ainda não sabe quantos faltam: "0 de 747" e depois "de 175"
      detalhe: driveAndando?.conferindo ? 'Conferindo com o SIEG e o Drive por trás: pode seguir'
        : driveAndando ? 'Salvando no Drive por trás (' + driveAndando.feitos + ' de ' + driveAndando.total + '): pode seguir'
        : pJanela?.drive?.erro ? 'O Drive parou (' + pJanela.drive.erro + '): o próximo pedido salva o que faltou'
          : pJanela?.status === 'processando' && pJanela.andamento && !['emitidas', 'recebidas'].includes(pJanela.andamento) ? pJanela.andamento : '',
      passos: passos.map((texto, i) => (driveAndando && texto === 'Salvando na pasta do cliente no Drive'
        ? { texto: texto + ' (por trás)', feito: false, atual: true }
        : { texto, feito: i < atual || pronto, atual: i === atual && !pronto })),
      /** o tempo: quanto já foi e, com a barra andando, quanto falta (pela velocidade até aqui) */
      tempo: (() => {
        const ini = pJanela?.em ? Date.parse(pJanela.em) : NaN;
        if (!pJanela || Number.isNaN(ini) || pronto) return '';
        const foi = Math.max(0, Math.round((agora - ini) / 1000));
        const falta = pct >= 8 && pct < 100 ? Math.round((foi * (100 - pct)) / pct) : null;
        const mmss = (s: number) => (s >= 60 ? Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s' : s + ' s');
        return mmss(foi) + (falta != null ? ' · falta uns ' + mmss(Math.max(1, falta)) : '');
      })(),
      /** os números do "Baixar XMLs": quantos XMLs, quantos vieram do Drive e quantos foram gravados agora */
      numeros: janela === 'xmls' && pJanela?.numeros && pJanela.numeros.xmls ? { ...pJanela.numeros, novos: pJanela.drive ? pJanela.drive.feitos : pJanela.numeros.novos } : null,
      resultado: !pronto ? '' : janela === 'contagem'
        ? (cont.dados ? t.sieg.totalDe(cont.dados.emitidas) + ' emitidas · ' + t.sieg.totalDe(cont.dados.recebidas) + ' recebidas' : '')
        // os números ficam nos painéis; aqui, as notas e onde estão
        : (pJanela?.resultado ? (lados || pJanela.resultado.emitidas + ' notas emitidas e ' + pJanela.resultado.recebidas + ' recebidas') + ' · na pasta ' + pJanela.resultado.pasta
          + (pJanela.numeros ? '' : ' (' + pJanela.resultado.arquivos + ' XMLs, ' + pJanela.resultado.novos + ' novos)') : ''),
    };
  })() : null;

  // o .zip dos XMLs: assim que o robô entrega, baixa sozinho para quem pediu nesta tela (uma vez por pedido); depois
  // fica o "Baixar o .zip" (o robô guarda por 1 dia)
  const zipBaixado = useRef('');
  const [baixandoZip, setBaixandoZip] = useState(false);
  /** quantos PDFs a tela já fez ('' = não está fazendo) */
  const [fazendoPdfs, setFazendoPdfs] = useState('');
  const [formato, setFormato] = useState<FormatoDoSieg>(formatoGuardado);
  const doZip = useNotasDoZip(documento);
  function escolherFormato(f: FormatoDoSieg) {
    setFormato(f);
    try { localStorage.setItem(CHAVE_FORMATO, f); } catch { /* sem storage: vale só agora */ }
  }
  // o robô entrega um .zip só (os XMLs e a pasta PDF/): aqui fica só o formato escolhido (siegZip.ts)
  async function baixarZip() {
    const z = pedidoXmls?.zip;
    if (!z || baixandoZip) return;
    setBaixandoZip(true);
    try {
      const veio = await repo.baixarZip(z);
      // o .zip pedido só com os tomados não vira "Tudo" se a escolha mudou no meio
      const soTomados = doZip.notas === 'tomados' || pedidoXmls.notas === 'tomados';
      let notas = soTomados ? await zipSoTomados(veio, documento) : veio;
      if (formato !== 'xml') {
        const c = await comPdfs(notas, (i, n) => setFazendoPdfs('Fazendo os PDFs (' + i + ' de ' + n + ')'));
        notas = c.bytes;
        if (c.falhas) toast(avisoDasFalhas(c.falhas));
      }
      const r = await zipNoFormato(notas, formato, documento || z.doc);
      if (!r.arquivos) toast(soTomados ? (formato === 'pdf' ? 'Nenhum PDF de serviço nem de CT-e tomado neste mês.' : 'Nenhum serviço nem CT-e tomado neste mês.') : formato === 'pdf' ? 'Nenhuma nota deste mês tem PDF no nads (a NFS-e da prefeitura só vem em XML). Escolha XML.' : 'Este .zip não tem XMLs.');
      else baixarBytes(r.bytes, nomeDoZip(z.nome, formato, soTomados ? 'tomados' : 'tudo'), 'application/zip');
    }
    catch (err) { toast('Não consegui baixar o .zip: ' + (err instanceof Error ? err.message : String(err))); }
    finally { setBaixandoZip(false); setFazendoPdfs(''); }
  }
  const zipDaVez = janela === 'xmls' && pJanela?.zip && pJanela.id ? pJanela.id : '';
  useEffect(() => {
    if (!zipDaVez || zipBaixado.current === zipDaVez) return;
    zipBaixado.current = zipDaVez;
    void baixarZip();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zipDaVez]);

  // o "Baixar" sempre confere no SIEG (28/12/2026: "e quando tiver coisa nova?"): o robô junta o que já está no Drive com o que entrou
  async function pedir(qual: Janela) {
    if (!codigo || (qual === 'contagem' ? contando : baixandoXmls)) return;
    setAntesDoPedido((qual === 'contagem' ? pedidoContagem : pedidoXmls)?.id || '');
    setJanela(qual);
    if (qual === 'xmls') setFormatoDoPedido(formato);
    try { await (qual === 'contagem' ? repo.pedirContagem(codigo, competencia) : repo.pedirXmls(codigo, competencia, doZip.notas)); }
    catch (err) { setJanela(null); toast('Não consegui pedir ao SIEG: ' + (err instanceof Error ? err.message : String(err))); }
  }

  const todasAsNotas = [...(notas.dados?.emitidas || []), ...(notas.dados?.recebidas || [])];
  return {
    /** o espelho da nota (a divergente com a SEFAZ, aberta pela chave) */
    vendo: vendo ? todasAsNotas.find(n => n.chave === vendo) || null : null,
    podeVer: (c: string) => todasAsNotas.some(n => n.chave === c),
    verNota: (c: string) => setVendo(c),
    fecharNota: () => setVendo(''),
    tipo,
    exemplos: repo.exemplos,
    desligado: robo.carregado && !robo.ligado ? (robo.motivo === 'sem acesso' ? 'Sem acesso aos dados do SIEG.' : 'O robô do SIEG ainda não está ligado (' + (robo.motivo || 'sem credenciais') + ').') : '',
    contagem: cont.dados ? {
      emitidas: t.sieg.totalDe(cont.dados.emitidas), recebidas: t.sieg.totalDe(cont.dados.recebidas),
      linhasEmitidas: linhas(cont.dados.emitidas), linhasRecebidas: linhas(cont.dados.recebidas),
      quando: quando(cont.dados.em),
    } : null,
    contagemCarregada: cont.carregada,
    /** o último "Baixar XMLs": quantos, quando e em que pasta */
    xmls: notas.dados ? {
      arquivos: notas.dados.arquivos, quando: quando(notas.dados.em), pasta: notas.dados.pasta,
      notas: lados || notas.dados.emitidas.length + ' notas emitidas, ' + notas.dados.recebidas.length + ' recebidas',
    } : null,
    saidas: conf ? {
      ...conf,
      quando: quando(sai.dados!.em),
      series: conf.series.map(x => ({ ...x, faltandoTexto: t.sieg.emFaixas(x.faltando), canceladasTexto: t.sieg.emFaixas(x.canceladas) })),
      /** os cupons (NFC-e) do mês: quantidade, valor, numeração (15/10/2026) */
      cupons: t.sieg.resumoDosCupons(conf),
    } : null,
    saidasCarregadas: sai.carregadas,
    pedido: pedido ? { ...pedido, pedindo } : null,
    pedindo,
    /** o "Contar agora" e o "Baixar XMLs do SIEG" (o painel atualiza sozinho quando chega) */
    contando,
    baixandoXmls,
    erroDaContagem: pedidoContagem?.status === 'erro' ? pedidoContagem.erro : '',
    andamento,
    fecharAndamento: () => setJanela(null),
    /** o .zip do último "Baixar XMLs" (enquanto o robô guarda) */
    // o tamanho é o do .zip inteiro: só vale com os dois formatos e todas as notas
    zip: pedidoXmls?.zip ? { nome: pedidoXmls.zip.nome, tamanho: formato === 'ambos' && doZip.notas === 'tudo' && pedidoXmls.notas !== 'tomados' ? (pedidoXmls.zip.bytes / 1048576).toFixed(1).replace('.', ',') + ' MB' : '' } : null,
    baixandoZip,
    fazendoPdfs,
    baixarZip,
    /** o .zip mudou depois de entregue: o que o SIEG trouxe a mais ('' = nada) */
    chegouDepois: pedidoXmls?.zip && pedidoXmls.conferido ? fraseDoConferido(pedidoXmls.conferido) : '',
    /** o formato do .zip: XML, PDF ou os dois (o texto do botão acompanha) */
    formato,
    formatos: FORMATOS_DO_SIEG,
    escolherFormato,
    /** todas as notas ou só os tomados */
    doZip,
    rotuloDoBotao: rotuloDoBotao(formato),
    contar: () => pedir('contagem'),
    baixarXmls: () => pedir('xmls'),
    /** a situação das notas na SEFAZ pela VM (15/10/2026: "verifique o cupom ou nfce via vm para ter o feedback do status") */
    situacao: (() => {
      const x = codigo ? repo.situacao(codigo, competencia) : null;
      if (!x) return null;
      const r = x.resultado;
      return {
        ...x,
        trabalhando: x.status === 'pendente' || x.status === 'processando',
        pct: x.total ? Math.round((x.feitas / x.total) * 100) : 0,
        quando: quando(x.em),
        resumo: r ? ([['autorizada', 'Autorizadas', 'ok'], ['cancelada', 'Canceladas', 'neutro'], ['denegada', 'Denegadas', 'aviso'], ['nao-encontrada', 'Não constam', 'aviso'], ['erro', 'Sem resposta', 'aviso'], ['outro-estado', 'Outro estado', 'neutro']] as const)
          .map(([id, rotulo, tom]) => ({ id, rotulo, tom, n: r.contagem[id] })).filter(z => z.n > 0 || z.id === 'autorizada') : [],
      };
    })(),
    async consultarSituacao() {
      try { await repo.pedirSituacao(codigo, competencia); toast('Pedido à VM: ela consulta cada nota do mês na SEFAZ (uns segundos por nota).'); }
      catch (err) { toast('Não consegui pedir: ' + (err instanceof Error ? err.message : String(err))); }
    },
    async baixar() {
      if (pedindo) return;
      try { await repo.pedirSaidas(codigo, competencia); toast('Pedido ao SIEG: o robô baixa as saídas do mês (alguns minutos).'); }
      catch (err) { toast('Não consegui pedir ao SIEG: ' + (err instanceof Error ? err.message : String(err))); }
    },
  };
}

export type VmSiegDaEtapa = ReturnType<typeof useSiegDaEtapa>;
