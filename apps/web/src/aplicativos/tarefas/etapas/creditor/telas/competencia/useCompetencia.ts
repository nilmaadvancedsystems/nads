// ViewModel da etapa Competência (a primeira), no visual da Importação (Vitor, 05/10/2026): a competência no seletor de
// cima (um mês, ou vários: o Em lote) e uma linha de relatório de liquidação por mês, com o ícone de importar (do
// computador ou do Drive). Aberto pela Tarefas, já vem nos meses em que o caixa teve CRÉD.LIQ.COBRANÇA (os meses do
// Creditor). Do Drive, procura na pasta da empresa (CONTÁBIL › RECEBIMENTO DE CLIENTES), baixa pelo robô do Entregas
// e lê; sem achar, mostra os arquivos da pasta para escolher. Sem o login do Drive, pede antes. Com o relatório de
// todos os meses, o Próximo segue para o Relatório de Recebimento (os meses juntos).
import { creditor as cr, tarefas } from '@nads/core';
import { useCarregando, useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { useDadosDeTesteNaTarefa } from '../../../../telas/executor/etapas/ponte';
import { modoDesenvolvedor } from '../../../../../../comum/modoDesenvolvedor';
import { useSessao } from '../../casca/sessao';
import { useParametrosDaEtapa } from '../../../../telas/executor/etapas/ponte';
import { useDrive } from '../../dados/repo';
import { lerRelatorio, mensagemDeErro } from '../../leitura';
import { useBuscarNoEmail } from '../../../extrator/telas/tarefa/JanelaBuscarNoEmail';
import { abrirPuxado, esquecerPuxado, guardarPuxado, usePuxados } from '../../../puxados';
import { useCadastroDaEmpresa } from '../../../extrator/dados/repo';
import { useGuardado } from '../../../../../../comum/guardado';

/** O arquivo que veio do Drive ou do e-mail, para o olhinho do mês (puxados.tsx). */
interface DeOnde { nome: string; conteudo: Blob; origem: 'drive' | 'email' }

type Fase = 'parado' | 'procurando' | 'baixando' | 'lendo' | 'problema';
interface Busca { mes: string; fase: Fase; texto: string; candidatos: cr.ArquivoAchado[] }
const PARADO: Busca = { mes: '', fase: 'parado', texto: '', candidatos: [] };

// o mês sem movimento (Vitor, 11/11/2026: "dá a opção de marcar sem movimento aqui"): um relatório vazio, com esta origem
const SEM_MOVIMENTO = 'Sem movimento';
const relatorioVazio = (): cr.RelatorioBanco => ({
  grupos: [], totalGeral: { valor: 0, mora: 0, desconto: 0, outros: 0, cobrado: 0 }, registrosGeral: 0, ignorados: 0, avisos: [],
});

/** Os meses com que a tela abre: os já escolhidos; senão, os que a Tarefa mandou (os do Creditor); senão, o mês passado. */
function mesesIniciais(daSessao: string, params: URLSearchParams): string[] {
  const s = cr.mesesDaCompetencia(daSessao);
  if (s.length) return s;
  const daTarefa = cr.mesesDaCompetencia(params.get('meses') || '');
  if (daTarefa.length) return daTarefa;
  const c = params.get('competencia') || '';
  return cr.mesValido(c) ? [c] : [cr.competenciaPadrao(new Date())];
}

export function useCompetencia() {
  const s = useSessao();
  const { drive, acesso } = useDrive();
  const { modal, aviso } = useRetorno();
  const params = useParametrosDaEtapa();
  const maximo = new Date().toISOString().slice(0, 7);
  // aberto pela Tarefa: os meses vêm prontos (os do período com CRÉD.LIQ.COBRANÇA no caixa) e ficam travados — o
  // período só se escolhe na primeira etapa da Tarefa (Vitor, 05/10/2026: "automático e bloqueado pro usuário não mexer")
  const daTarefa = cr.mesesDaCompetencia(params.get('meses') || '');
  const travada = daTarefa.length > 0;
  const [meses, setMeses] = useState(() => (travada ? daTarefa : mesesIniciais(s.estado.competencia, params)));
  const competencia = cr.competenciaDosMeses(meses);
  // a sessão guardada com outros meses (de antes): passa para os da Tarefa
  const daTarefaJuntos = cr.competenciaDosMeses(daTarefa);
  useEffect(() => {
    if (travada && s.estado.competencia && s.estado.competencia !== daTarefaJuntos) s.definirCompetencia(daTarefaJuntos);
  }, [travada, daTarefaJuntos, s]);
  const [entrando, setEntrando] = useState(false);
  const [erroLogin, setErroLogin] = useState('');
  // a janela de entrar no Drive: para buscar um mês, ou todos os que faltam ('*')
  const [loginPara, setLoginPara] = useState<string | null>(null);
  const [busca, setBusca] = useState<Busca>(PARADO);
  const lote = meses.length > 1;
  // o relatório anexado inteiro na etapa do banco (sem mês) vale para todos os meses
  const inteiro = !!s.estado.relatorio && !Object.keys(s.estado.porMes).length && s.estado.competencia === competencia;
  const doMes = (m: string) => s.estado.porMes[m] || (inteiro ? { origem: s.estado.origemBanco } : null);
  const faltam = meses.filter(m => !doMes(m));

  /** Guarda a competência (é ela que libera a etapa seguinte). */
  const fixar = () => s.definirCompetencia(competencia);

  // o que foi puxado do Drive ou do e-mail, por mês (o olhinho ao lado do ícone; só na memória desta aba)
  const chavePuxados = 'creditor|' + s.empresa.nome;
  // os bancos do relatório de liquidação marcados no Cadastro da empresa (Vitor, 14/10/2026: "Bradesco e Sicoob")
  const { cadastro } = useCadastroDaEmpresa(s.empresa.nome, s.empresa.codigo);
  const bancosDoRelatorio = cadastro?.relatoriosDeLiquidacao || [];
  const puxados = usePuxados(chavePuxados);

  // o feedback do Drive, como no banco (Vitor, 11/11/2026: "tá sem o feedback se tá no Drive ou não"): o relatório do mês
  // no Drive (o logo e o olhinho), o que está subindo (o Drive girando, até o robô gravar) e o check simples (não está lá)
  const [noDrive, setNoDrive] = useState<Record<string, { id: string; nome: string } | null>>({});
  const [subindo, setSubindo] = useGuardado<Record<string, { envio: string; em: number }>>('creditor-subindo|' + (s.empresa.codigo ?? ''), {});
  const [releDrive, setReleDrive] = useState(0);

  /** Leu o relatório do mês: guarda e fica aqui (o resumo na linha); o Continuar segue (Vitor, 05/10/2026: a Competência e o Relatório do banco eram a mesma tela). */
  function guardar(mes: string, rel: cr.RelatorioBanco, origem: string, deOnde: readonly DeOnde[] = []) {
    fixar();
    s.relatorioDoMes(mes, rel, origem);
    esquecerPuxado(chavePuxados, mes);
    for (const d of deOnde) guardarPuxado(chavePuxados, d.nome, d.conteudo, d.origem, [mes]);
    setBusca(PARADO);
  }

  async function usarDoDrive(mes: string, a: cr.ArquivoAchado, candidatos: cr.ArquivoAchado[]): Promise<boolean> {
    setBusca({ mes, fase: 'baixando', texto: 'Baixando ' + a.nome + '…', candidatos });
    try {
      const buf = await drive.baixar(a.id, a.nome, passo => setBusca(b => ({ ...b, texto: a.nome + ': ' + passo + '…' })));
      // a cópia antes de ler (o leitor de PDF consome o buffer)
      const copia = new Blob([buf.slice(0)]);
      guardar(mes, await lerRelatorio(a.nome, buf), 'Drive · ' + a.caminho, [{ nome: a.nome, conteudo: copia, origem: 'drive' }]);
      return true;
    } catch (e) {
      setBusca({ mes, fase: 'problema', texto: mensagemDeErro(e), candidatos });
      return false;
    }
  }

  /** Procura o relatório de um mês na pasta da empresa (já com o login do Drive). Devolve se veio. */
  async function procurar(mes: string): Promise<boolean> {
    fixar();
    setBusca({ mes, fase: 'procurando', texto: 'Procurando no Drive…', candidatos: [] });
    try {
      const pasta = await drive.pastaDoCliente(s.empresa.codigo, [mes]);
      const b = cr.acharRelatorioNoDrive(pasta?.itens || [], pasta?.raiz || null, mes);
      if (b.situacao === 'achou' && b.arquivo) return await usarDoDrive(mes, b.arquivo, b.candidatos);
      setBusca({ mes, fase: 'problema', texto: cr.mensagemDaBusca(b, cr.rotuloCompetencia(mes)), candidatos: b.candidatos });
    } catch (e) {
      setBusca({ mes, fase: 'problema', texto: mensagemDeErro(e), candidatos: [] });
    }
    return false;
  }

  /** Os que faltam, um atrás do outro; parou num (não achou), mostra a escolha dele. */
  const parar = useRef(false);
  async function procurarTodos() {
    parar.current = false;
    const lista = [...faltam];
    for (const m of lista) {
      if (parar.current) return;
      if (!(await procurar(m))) return;
    }
  }

  function buscarNoDrive(mes: string) {
    if (!acesso.entrou) { setErroLogin(''); setLoginPara(mes); return; }
    if (mes === '*') void procurarTodos(); else void procurar(mes);
  }

  async function entrar() {
    setEntrando(true);
    setErroLogin('');
    try { await drive.entrarComGoogle(); }
    catch (e) { setErroLogin(mensagemDeErro(e)); return; }
    finally { setEntrando(false); }
    const para = loginPara;
    setLoginPara(null);
    if (para === 'email') { const f = depoisDoLogin.current; depoisDoLogin.current = null; f?.(); return; }
    if (para === '*') await procurarTodos(); else if (para) await procurar(para);
  }

  // o "Buscar no e-mail" (Vitor, 14/10/2026: "cadê a função buscar no Gmail?"), a mesma janela da Importação: o anexo
  // escolhido entra como se viesse do computador; a prévia mostra os títulos do relatório
  const depoisDoLogin = useRef<(() => void) | null>(null);
  const email = useBuscarNoEmail(
    (linha, arquivos) => {
      const f = arquivos[0];
      void importarDoComputador(linha.id, f, 'email').then(ok => { if (ok && f) void arquivarNoDrive(linha.id, f); });
    },
    depois => { depoisDoLogin.current = depois; setErroLogin(''); setLoginPara('email'); },
    s.empresa.codigo,
    async (nome, conteudo) => {
      try {
        // uma cópia: o leitor de PDF consome o buffer (sem ela, o "Importar este" chegava com 0 bytes)
        const ts = (await lerRelatorio(nome, conteudo.slice(0))).grupos.flatMap(g => g.titulos);
        const isoDe = (d: string) => d.slice(6, 10) + '-' + d.slice(3, 5) + '-' + d.slice(0, 2);
        return {
          lancamentos: ts.length, meses: [...new Set(ts.map(t => isoDe(t.liquidacao).slice(0, 7)))].sort(), erro: ts.length ? null : 'Não achei títulos neste arquivo.',
          primeiros: ts.slice(0, 8).map(t => ({ data: isoDe(t.liquidacao), valor: t.valor, historico: (t.nf ? 'NF ' + t.nf + ' · ' : '') + t.sacado })),
        };
      } catch (e) { return { lancamentos: 0, meses: [], erro: mensagemDeErro(e), primeiros: [] }; }
    },
  );

  /** Do computador (ou o escolhido no e-mail): lê o arquivo aqui mesmo. Devolve se entrou. */
  async function importarDoComputador(mes: string, f: File | undefined, origem?: 'email'): Promise<boolean> {
    if (!f) return false;
    setBusca({ mes, fase: 'lendo', texto: 'Lendo ' + f.name + '…', candidatos: [] });
    try { guardar(mes, await lerRelatorio(f.name, await f.arrayBuffer()), f.name, origem ? [{ nome: f.name, conteudo: f, origem }] : []); return true; }
    catch (e) { setBusca({ mes, fase: 'problema', texto: mensagemDeErro(e), candidatos: [] }); return false; }
  }

  /**
   * O relatório trazido do e-mail vai para o Drive (Vitor, 14/10/2026: "esses e-mails e arquivos que seleciono, é para
   * arquivar no Drive"), como o extrato no Bancos: para o Claudio Secretario, de onde o arquivamento põe em CONTÁBIL ›
   * RECEBIMENTO DE CLIENTES (decide pelo título do relatório). O mês que já tem relatório na pasta não vai de novo.
   */
  async function arquivarNoDrive(mes: string, f: File) {
    // o acesso de agora (não o do desenho): depois do login pedido aqui, o da tela ainda diz que não entrou
    if (!drive.enviarAoDrive || !drive.acesso().entrou) return;
    try {
      const pasta = await drive.pastaDoCliente(s.empresa.codigo, [mes]);
      const b = cr.acharRelatorioNoDrive(pasta?.itens || [], pasta?.raiz || null, mes);
      if (b.situacao === 'achou' || b.situacao === 'varios') return;
      const envio = await drive.enviarAoDrive({ nome: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }, { competencia: mes, codigo: s.empresa.codigo, cliente: s.empresa.nome });
      if (envio) setSubindo(x => ({ ...x, [mes]: { envio, em: Date.now() } }));
    } catch (e) {
      aviso({ tom: 'erro', titulo: 'Não enviei para o Drive', texto: f.name + ': ' + mensagemDeErro(e) });
    }
  }

  /**
   * O relatório que a pessoa sobe do computador também vai para o Drive (Vitor, 11/11/2026: "os cred liquidação upados pelo
   * usuário é para upar diretamente no Drive"), como o do e-mail. Sem o login do Drive, pede e manda depois; acoplado no
   * Entregas (o login é o de lá) ou com os dados de exemplo, não manda.
   */
  function mandarAoDrive(lista: readonly { mes: string; f: File }[]) {
    if (!lista.length || !drive.enviarAoDrive || drive.exemplos) return;
    const enviar = async () => { for (const x of lista) await arquivarNoDrive(x.mes, x.f); };
    if (acesso.entrou) { void enviar(); return; }
    if (drive.loginDeFora) return;
    depoisDoLogin.current = () => { void enviar(); };
    setErroLogin('');
    setLoginPara('email');
  }

  /**
   * Vários arquivos de uma vez (o menu de cima, como na Importação: "Importar os restantes do computador"): cada relatório
   * cai no mês das liquidações dele (o que mais aparece); fora do período, avisa e não entra.
   */
  async function importarVarios(arquivos: File[]) {
    const fora: string[] = [];
    const entraram: { mes: string; f: File }[] = [];
    for (const f of arquivos) {
      try {
        const rel = await lerRelatorio(f.name, await f.arrayBuffer());
        const conta = new Map<string, number>();
        for (const t of rel.grupos.flatMap(g => g.titulos)) {
          const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(t.liquidacao);
          if (m) conta.set(m[3] + '-' + m[2], (conta.get(m[3] + '-' + m[2]) || 0) + 1);
        }
        const mes = [...conta].sort((a, b) => b[1] - a[1])[0]?.[0];
        if (!mes || !meses.includes(mes)) { fora.push(f.name); continue; }
        guardar(mes, rel, f.name);
        entraram.push({ mes, f });
      } catch (e) { aviso({ tom: 'erro', titulo: 'Não deu para ler ' + f.name, texto: mensagemDeErro(e) }); }
    }
    if (fora.length) aviso({ tom: 'erro', titulo: 'Fora do período', texto: fora.join(', ') + ': as liquidações não são de nenhum mês do período.' });
    mandarAoDrive(entraram);
  }

  /**
   * O "Importar automático" (Vitor, 14/10/2026: "se possível já procura no e-mail sem eu precisar selecionar"): para cada mês
   * que falta, abre os arquivos do mês no Drive e os anexos do e-mail que parecem o relatório (regras/automatico.ts) e fica
   * com os que estão num dos dois formatos, são da empresa e têm títulos no mês (vários: juntos). O que veio do e-mail vai
   * para o Drive. Sem nada, o mês fica para importar à mão. O "Buscar no e-mail" do mês é este, só no e-mail e só nele.
   */
  async function importarAutomatico(lista: readonly string[] = faltam, fontes = { drive: true, email: true }) {
    // o acesso de agora, não o do desenho
    if (!drive.acesso().entrou) { depoisDoLogin.current = () => { void importarAutomatico(lista, fontes); }; setErroLogin(''); setLoginPara('email'); return; }
    fixar();
    parar.current = false;
    const codigo = s.empresa.codigo;
    const [contato, pasta] = await Promise.all([
      drive.contatoDoCliente && codigo != null ? drive.contatoDoCliente(codigo).catch(() => null) : Promise.resolve(null),
      drive.pastaDoCliente(codigo, lista).catch(() => null),
    ]);
    const emails = contato?.emails || [];
    // os e-mails do cliente no "remetente" do robô (from:(a OR b)), até o limite de 120 letras
    const remetente = emails.reduce((acc, e) => { const n = acc ? acc + ' OR ' + e : e; return n.length <= 120 ? n : acc; }, '');
    const achados: string[] = [];
    const vazios: string[] = [];
    for (const m of [...lista]) {
      if (parar.current) break;
      const passo = (texto: string) => setBusca({ mes: m, fase: 'procurando', texto, candidatos: [] });
      // os que servem (formato, empresa e mês); no fim, juntos sem repetir título
      const rels: { rel: cr.RelatorioBanco; origem: string; deOnde: DeOnde; paraODrive?: File }[] = [];
      // de cada arquivo, só os títulos liquidados no mês (Vitor, 11/11/2026: o anexo de outro período entrava inteiro)
      const usar = (rel: cr.RelatorioBanco, origem: string, deOnde: DeOnde, paraODrive?: File) => {
        if (cr.relatorioServeNoMes(rel, m, s.empresa.nome, bancosDoRelatorio)) rels.push({ rel: cr.soOsTitulosDoMes(rel, m), origem, deOnde, paraODrive });
      };
      // 1. o Drive: os arquivos do mês na RECEBIMENTO DE CLIENTES
      if (fontes.drive) passo('Procurando no Drive…');
      const b = cr.acharRelatorioNoDrive(pasta?.itens || [], pasta?.raiz || null, m);
      for (const a of fontes.drive ? b.candidatos.filter(c => c.daCompetencia).slice(0, cr.MAX_CANDIDATOS) : []) {
        try {
          const buf = await drive.baixar(a.id, a.nome);
          const copia = new Blob([buf.slice(0)]);
          usar(await lerRelatorio(a.nome, buf), 'Drive · ' + a.caminho, { nome: a.nome, conteudo: copia, origem: 'drive' });
        }
        catch { /* outro formato: fica de fora */ }
      }
      // 2. o e-mail: os do contato do cliente e os que falam de liquidação no período
      if (fontes.email && drive.buscarNoEmail && drive.trazerDoEmail) {
        passo('Procurando no e-mail…');
        const per = cr.periodoDaBuscaAutomatica(m, new Date());
        const buscar = drive.buscarNoEmail.bind(drive);
        const listas = await Promise.all([
          remetente ? buscar({ remetente, ...per }).catch(() => []) : Promise.resolve([]),
          buscar({ remetente: '', ...per }).catch(() => []),
        ]);
        for (const a of cr.candidatosDoEmail(listas.flat(), m, emails, bancosDoRelatorio)) {
          if (parar.current) break;
          passo('Abrindo ' + a.nome + '…');
          try {
            const buf = await drive.trazerDoEmail(a);
            // uma cópia: o leitor de PDF consome o buffer (a outra vai para o Drive)
            usar(await lerRelatorio(a.nome, buf.slice(0)), 'E-mail · ' + a.nome, { nome: a.nome, conteudo: new Blob([buf.slice(0)]), origem: 'email' }, new File([buf], a.nome, { type: 'application/pdf' }));
          } catch { /* outro formato ou outra empresa: fica de fora */ }
        }
      }
      if (rels.length) {
        // dois arquivos com títulos em comum ("SICOOB" e "SICOOB TV"): cada título uma vez só; o que não trouxe nada novo fica de fora
        const j = cr.juntarSemRepetir(rels.map(r => r.rel));
        const usados = j.usados.map(i => rels[i]);
        guardar(m, j.relatorio, usados.map(r => r.origem).join(' · '), usados.map(r => r.deOnde));
        for (const r of usados) if (r.paraODrive) await arquivarNoDrive(m, r.paraODrive);
        // o banco marcado no Cadastro que ficou sem relatório
        const falta = cr.bancosSemRelatorio(usados.map(r => r.rel), bancosDoRelatorio);
        achados.push(cr.rotuloCompetencia(m) + (falta.length ? ' (falta o do ' + falta.join(' e do ') + ')' : ''));
      }
      else vazios.push(cr.rotuloCompetencia(m));
    }
    setBusca(PARADO);
    if (achados.length) aviso({ tom: 'ok', titulo: 'Importado automaticamente', texto: achados.join(', ') });
    if (vazios.length) aviso({ tom: 'erro', titulo: 'Não achei o relatório', texto: vazios.join(', ') + ': ' + (fontes.drive ? 'nem no Drive nem no e-mail' : 'nada no e-mail') + ', no formato do Creditor.' + ' Importe à mão.' });
  }

  // o relatório de cada mês importado no mapa do Drive (sem pedir ao robô para reler)
  const chaveDosMeses = meses.filter(m => doMes(m) && doMes(m)?.origem !== SEM_MOVIMENTO).join(',');
  useEffect(() => {
    if (!chaveDosMeses || !acesso.entrou || drive.exemplos) return;
    let vivo = true;
    void drive.pastaDoCliente(s.empresa.codigo, chaveDosMeses.split(',')).then(pasta => {
      if (!vivo) return;
      const n: Record<string, { id: string; nome: string } | null> = {};
      for (const m of chaveDosMeses.split(',')) {
        const b = cr.acharRelatorioNoDrive(pasta?.itens || [], pasta?.raiz || null, m);
        const a = b.arquivo || b.candidatos.find(c => c.daCompetencia) || null;
        n[m] = a ? { id: a.id, nome: a.nome } : null;
      }
      setNoDrive(n);
    }).catch(() => undefined);
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveDosMeses, acesso.entrou, releDrive]);

  // acompanha os envios, como no banco: gravou, relê o mapa da pasta; erro ou 15 minutos sem aparecer, desiste e avisa
  const chavesSubindo = Object.keys(subindo).join(',');
  useEffect(() => {
    if (!chavesSubindo || !drive.situacaoDosEnvios || !acesso.entrou) return;
    let vivo = true;
    async function conferir() {
      const lista = Object.entries(subindo);
      const sit = await drive.situacaoDosEnvios!(lista.map(([, v]) => v.envio));
      const prontos = lista.filter(([, v]) => sit[v.envio]?.status === 'pronto').map(([m]) => m);
      const falharam = lista.filter(([, v]) => sit[v.envio]?.status === 'erro' || Date.now() - v.em > 15 * 60e3).map(([m]) => m);
      if (prontos.length) {
        const antes = await drive.pastaDoCliente(s.empresa.codigo, prontos);
        if (antes?.raiz && drive.atualizarMapaDoCliente) await drive.atualizarMapaDoCliente(antes.raiz);
      }
      if (!vivo) return;
      const sair = [...prontos, ...falharam];
      if (sair.length) setSubindo(x => { const n = { ...x }; for (const m of sair) delete n[m]; return n; });
      if (prontos.length) { setReleDrive(v => v + 1); aviso({ tom: 'ok', titulo: 'Arquivado no Drive', texto: 'Relatório de liquidação ' + prontos.map(cr.rotuloCompetencia).join(', ') }); }
      if (falharam.length) aviso({ tom: 'erro', titulo: 'Não foi para o Drive', texto: falharam.map(cr.rotuloCompetencia).join(', ') + ': o robô não salvou (erro ou mais de 15 minutos). Importe o PDF de novo no mês.' });
    }
    void conferir().catch(() => undefined);
    const t = setInterval(() => { void conferir().catch(() => undefined); }, 10000);
    return () => { vivo = false; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chavesSubindo, acesso.entrou]);

  /** abre o arquivo do Drive numa aba nova */
  function verNoDrive(a: { id: string; nome: string }) {
    const janela = window.open('', '_blank');
    janela?.document.write('<p style="font:14px sans-serif;padding:24px;color:#555">Buscando ' + a.nome.replace(/</g, '') + ' no Drive…</p>');
    drive.link(a.id, a.nome).then(url => { if (janela) janela.location.href = url; else window.open(url, '_blank'); },
      e => { janela?.close(); aviso({ tom: 'erro', titulo: 'Não consegui abrir do Drive', texto: mensagemDeErro(e) }); });
  }

  /** Marca o mês (ou todos os que faltam) sem movimento: conta como importado, sem títulos. */
  function marcarSemMovimento(lista: readonly string[]) {
    for (const m of lista) guardar(m, relatorioVazio(), SEM_MOVIMENTO);
  }

  /** "Remover todos" (como na Importação): tira os relatórios de todos os meses (pergunta antes). */
  async function removerTodos() {
    const ok = await modal<boolean>({
      icone: 'alert', titulo: 'Excluir todos os relatórios?',
      botoes: [{ rotulo: 'Excluir todos', valor: true, variante: 'btn-danger' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }],
    });
    if (!ok) return;
    s.mudar(e => ({ ...e, relatorio: null, porMes: {}, origemBanco: '', decisoes: {}, passosFiscal: [], baixado: false, bancoConferido: false, razaoDaExclusao: undefined, alcancada: 0 }));
    esquecerPuxado(chavePuxados);
    aviso({ tom: 'ok', titulo: 'Relatórios excluídos', texto: 'Relatório de liquidação · todos os meses' });
  }

  /** O check da linha (como na Importação): exclui o relatório do mês (pergunta antes); as decisões das contas vão junto. */
  async function excluir(mes: string) {
    const ok = await modal<boolean>({
      icone: 'alert', titulo: 'Excluir a importação?',
      botoes: [{ rotulo: 'Excluir', valor: true, variante: 'btn-danger' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }],
    });
    if (!ok) return;
    if (inteiro) s.mudar(e => ({ ...e, relatorio: null, porMes: {}, origemBanco: '', decisoes: {}, passosFiscal: [], baixado: false, bancoConferido: false, razaoDaExclusao: undefined, alcancada: 0 }));
    else s.relatorioDoMes(mes, null);
    esquecerPuxado(chavePuxados, inteiro ? undefined : mes);
    aviso({ tom: 'ok', titulo: 'Importação excluída', texto: 'Relatório de liquidação' + (lote ? ' · ' + cr.rotuloCompetencia(mes) : '') });
  }

  /** Troca os meses (o seletor): os relatórios dos meses que saíram saem junto. */
  function trocar(novos: string[]) {
    if (travada) return;
    const ms = cr.mesesDaCompetencia(novos.join(','));
    if (!ms.length) return;
    parar.current = true;
    setMeses(ms);
    setBusca(PARADO);
    if (s.estado.competencia) s.definirCompetencia(cr.competenciaDosMeses(ms));
  }

  // o ⚡ do modo desenvolvedor na Tarefa: o relatório de exemplo nos meses que faltam (como se importado; nada vai para o banco)
  useDadosDeTesteNaTarefa((modoDesenvolvedor() || drive.exemplos) && faltam.length ? [{ id: 'relatorio', rotulo: 'Relatório de liquidação de exemplo' + (faltam.length > 1 ? ' (' + faltam.length + ' meses)' : '') }] : [], () => {
    for (const m of faltam) guardar(m, cr.lerRelatorioTexto(cr.exemploDoRelatorioNoMes(m)), 'exemplo');
  });

  // os meses do seletor: os recentes (sem mês que ainda não começou) e os já escolhidos, o mais novo em cima
  const recentes = tarefas.competenciasRecentes(new Date(), 24).filter(c => c <= maximo);
  const opcoes = [...new Set([...meses, ...recentes])].sort().reverse();
  const ocupado = busca.fase === 'procurando' || busca.fase === 'baixando' || busca.fase === 'lendo';
  useCarregando(ocupado);
  // os avisos do que foi lido: os da leitura e os títulos liquidados fora da competência
  const lido = s.estado.relatorio && s.estado.competencia === competencia ? s.estado.relatorio : null;
  const fora = lido ? cr.titulosForaDaCompetencia(lido.grupos.flatMap(g => g.titulos), competencia) : [];
  const avisos = lido ? [
    ...lido.avisos,
    // lido diferente do impresso (28/12/2026)
    ...cr.avisosDoImpresso(lido),
    ...(fora.length ? [fora.length + ' título(s) liquidado(s) fora de ' + cr.rotuloCompetencia(competencia) + ' (ex.: NF ' + fora[0].nf + ' em ' + fora[0].liquidacao + '). Confira se é o relatório certo.'] : []),
  ] : [];
  return {
    meses, lote,
    /** os meses vieram da Tarefa: o seletor não abre */
    travada,
    rotulo: lote ? cr.rotuloCompetencia(competencia) : tarefas.rotuloCurtoCompetencia(meses[0]),
    competencias: opcoes.map(c => ({ valor: c, rotulo: tarefas.rotuloCompetencia(c), curto: cr.rotuloCompetencia(c) })),
    escolherMes: (c: string) => trocar([c]),
    /** o Em lote: de um mês até outro (em qualquer ordem) */
    escolherPeriodo: (de: string, ate: string) => {
      const [a, b] = de < ate ? [de, ate] : [ate, de];
      trocar(opcoes.filter(c => c >= a && c <= b));
    },
    /** as linhas: uma por mês */
    linhas: meses.map(m => {
      const r = doMes(m);
      // o relatório do mês (o anexado inteiro vale para todos: o resumo fica só nele)
      const rel = s.estado.porMes[m]?.relatorio || (inteiro && m === meses[0] ? s.estado.relatorio : null);
      const ts = rel ? rel.grupos.flatMap(g => g.titulos) : [];
      return {
        resumo: r?.origem === SEM_MOVIMENTO ? [SEM_MOVIMENTO] : rel ? [ts.length + (ts.length === 1 ? ' título' : ' títulos'), 'Liquidado ' + cr.reais(cr.somar(ts.map(t => t.valor)))] : [],
        titulos: ts.map(t => ({ id: t.id, liquidacao: t.liquidacao, sacado: t.sacado, nf: t.nf, valor: t.valor, juros: t.mora + t.outros, desconto: t.desconto, cobrado: t.cobrado })),
        mes: m, rotulo: cr.rotuloCompetencia(m), carregado: !!r, semMovimento: r?.origem === SEM_MOVIMENTO, origem: r?.origem || '', doDrive: !!r?.origem.startsWith('Drive'),
        ocupado: ocupado && busca.mes === m, texto: ocupado && busca.mes === m ? busca.texto : '',
        /** o que foi puxado do Drive ou do e-mail neste mês (o olhinho abre) */
        /** o relatório do mês no Drive (o logo e o olhinho) e o que está subindo para lá */
        noDrive: r && r.origem !== SEM_MOVIMENTO ? noDrive[m] ?? null : null,
        subindo: !!subindo[m],
        puxados: r ? puxados.filter(p => p.meses.includes(m)).map(p => ({ nome: p.nome, origem: p.origem, abrir: () => abrirPuxado(p) })) : [],
      };
    }),
    faltam: faltam.length,
    todos: faltam.length === 0,
    /** acoplado no Entregas: o Drive é o de lá (sem login aqui) */
    driveDeFora: !!drive.loginDeFora && !acesso.entrou,
    exemplos: drive.exemplos,
    ocupado,
    busca,
    /** um mês, ou '*' para todos os que faltam */
    buscarNoDrive,
    importarDoComputador: (mes: string, f: File | undefined) => { void importarDoComputador(mes, f).then(ok => { if (ok && f) mandarAoDrive([{ mes, f }]); }); },
    /** o "Buscar no e-mail" (a janela da Importação; existe = o robô do Gmail ligado) */
    email,
    /** o "Buscar no e-mail" do mês: procura e importa sozinho (Vitor, 14/10/2026) */
    buscarNoEmail: (mes: string) => { void importarAutomatico([mes], { drive: false, email: true }); },
    /** o menu de cima: vários arquivos (cada um no mês dele) e remover todos */
    importarVarios: (arquivos: File[]) => { void importarVarios(arquivos); },
    /** o Importar automático: Drive e e-mail, sem escolher (os meses que faltam) */
    importarAutomatico: () => { void importarAutomatico(); },
    removerTodos: () => { void removerTodos(); },
    /** o "Não teve movimento" do mês, ou dos que faltam ('*') */
    semMovimento: (mes: string) => marcarSemMovimento(mes === '*' ? faltam : [mes]),
    /** desfaz o sem movimento (sem perguntar: não tem arquivo para perder) */
    desfazerSemMovimento: (mes: string) => s.relatorioDoMes(mes, null),
    /** abre o relatório do mês no Drive (o olhinho ao lado do logo) */
    verNoDrive,
    /** o olhinho do "s/ mov.": o relatório do mês no Drive */
    usar: (a: cr.ArquivoAchado) => { void usarDoDrive(busca.mes, a, busca.candidatos); },
    fecharProblema: () => setBusca(PARADO),
    excluir: (mes: string) => { void excluir(mes); },
    /** os avisos do que foi lido (os da leitura e os títulos fora da competência) */
    avisos,
    /** o exemplo (só sem o banco: dados de exemplo) */
    exemplo: (mes: string) => guardar(mes, cr.lerRelatorioTexto(cr.exemploDoRelatorioNoMes(mes)), 'exemplo'),
    /** o ⚡ do modo desenvolvedor na linha do mês */
    teste: modoDesenvolvedor(),
    login: { aberto: loginPara !== null, entrando, erro: erroLogin, entrar: () => { void entrar(); }, fechar: () => setLoginPara(null) },
  };
}
