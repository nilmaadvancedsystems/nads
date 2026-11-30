// ViewModel de DP › Envios (27/10/2026: "uma aba de envios, onde vai ser enviado para o gmail do cliente arquivos que já
// foram arquivados nas pastas dos clientes, coisas como folha de pagamento, fgts, darf… com um clique de botão num formato
// padrão via VM do google"): os clientes do DP no mês, os documentos do DP que o robô achou na pasta de cada um (a pasta do
// mês do DP, a folha e a DARF do INSS), os e-mails do cadastro e o último envio. Enviar: um cliente (com os arquivos
// marcados) ou todos os prontos. O e-mail enviado marca a Entrega do mês nas Obrigações (Vitor, 27/10/2026: "marca sozinho").
import { tarefas as t } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { competenciasDoDp, guardarCompetenciaDoDp } from '../../casca/navegacao';
import { useOperador, type Operador } from '../../casca/operador';
import { useEnviosDp, useExecucoes, useGmailDoEntregas, useRepo } from '../../dados/repo';
import { MODELO_PADRAO_DO_ENVIO, type ArquivoDoDp, type EnvioDoDp } from '../../dados/enviosDp';
import { useClientesDoDp } from './useClientesDoDp';

export type SituacaoDoEnvio = 'sem-arquivos' | 'sem-email' | 'pronto' | 'fila' | 'enviando' | 'enviado' | 'erro';
export type FiltroDoEnvio = 'todos' | 'prontos' | 'enviados' | 'problemas' | 'sem-arquivos';
export type AbaDaJanela = 'arquivos' | 'enviados' | 'email';

/**
 * A situação do cliente pelo envio mais novo. Enviado só com todos os arquivos do mês já enviados (completo, somando os
 * envios do mês; 30/10/2026: "Enviar só este" com 1 de 4 deixava Enviado e marcava a Entrega): com parte, fica pronto.
 */
export function situacaoDoEnvio(e: EnvioDoDp | undefined, arquivos: number, emails: number, completo = true): SituacaoDoEnvio {
  if (e?.status === 'pendente') return 'fila';
  if (e?.status === 'processando') return 'enviando';
  if (e?.status === 'enviado' && completo) return 'enviado';
  if (!arquivos) return 'sem-arquivos';
  if (!emails) return 'sem-email';
  if (e?.status === 'erro') return 'erro';
  return 'pronto';
}

/** o responsável como nas Obrigações: HEVERTON → Heverton, GUSTAVO.P → Gustavo.P */
const nomeDe = (r: string) => (r ? r.split('.').map(p => p.charAt(0) + p.slice(1).toLowerCase()).join('.') : '');
const DO_FILTRO: Record<FiltroDoEnvio, (s: SituacaoDoEnvio) => boolean> = {
  todos: () => true,
  prontos: s => s === 'pronto',
  enviados: s => s === 'enviado',
  problemas: s => s === 'erro' || s === 'sem-email',
  'sem-arquivos': s => s === 'sem-arquivos',
};
const NADA: readonly ArquivoDoDp[] = [];

export function useEnviosDoDp() {
  const repo = useEnviosDp();
  const tarefas = useRepo();
  const gmail = useGmailDoEntregas();
  const op = useOperador().operador as Operador;
  const { toast, modal } = useRetorno();
  const { lista: competencias, padrao } = competenciasDoDp(12);
  const [competencia, setCompetencia] = useState(padrao);
  const [filtro, setFiltro] = useState<FiltroDoEnvio>('todos');
  const [busca, setBusca] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [aberto, setAberto] = useState<number | null>(null);
  // a aba da janela do cliente: os arquivos do mês ou o que já foi enviado (28/10/2026: "ver o que já foi enviado")
  const [aba, setAba] = useState<AbaDaJanela>('arquivos');
  // o histórico do cliente aberto, de todos os meses (null = lendo)
  const [historico, setHistorico] = useState<{ codigo: number; lista: EnvioDoDp[] } | null>(null);
  useEffect(() => {
    if (aberto == null) return;
    return repo.historico(aberto, lista => setHistorico({ codigo: aberto, lista }));
  }, [aberto, repo]);
  const [enviandoTodos, setEnviandoTodos] = useState(false);
  // o que cada linha está fazendo ("enviar:<código>"): o botão dela mostra que trabalha e trava
  const [fazendo, setFazendo] = useState<ReadonlySet<string>>(new Set());
  const comLinha = async (chave: string, f: () => Promise<void>) => {
    if (fazendo.has(chave)) return;
    setFazendo(s => new Set(s).add(chave));
    try { await f(); } finally { setFazendo(s => { const n = new Set(s); n.delete(chave); return n; }); }
  };
  // os clientes marcados para o lote (28/10/2026: "com seleção de quais vou enviar, no estilo do fgts")
  const [selecionadas, setSelecionadas] = useState<ReadonlySet<number>>(new Set());
  // a janela do modelo do e-mail (28/10/2026: "que nem o de emissão do financeiro")
  const [editandoModelo, setEditandoModelo] = useState(false);
  // os arquivos desmarcados de cada cliente (por padrão vão todos os do mês)
  const [fora, setFora] = useState<ReadonlyMap<number, ReadonlySet<string>>>(new Map());

  const doDp = useClientesDoDp(competencia);
  const { execucoes, carregada } = useExecucoes(competencia, 'dp');
  const lista = repo.arquivos(competencia);
  const envios = repo.envios(competencia);
  // o que foi tirado da lista do mês (06/11/2026: "excluir o arquivo em anexo assim como no fiscal e remover da lista de envios")
  const foraDoMes = repo.fora(competencia);
  const clientesDoEntregas = gmail.clientes();
  const emailsDe = new Map(clientesDoEntregas.lista.map(c => [c.codigo, [...new Set([c.email, ...c.emails].filter(Boolean))]]));
  const porNome = new Map(execucoes.map(e => [e.empresa, e]));

  // o WhatsApp do DP (a chave documentosDp): ligado, o cliente sem e-mail vai só por ele (30/11/2026, "Só pelo WhatsApp")
  const whatsapp = repo.whatsappDoDp();
  const comTirados = doDp.clientes
    // os clientes com alguma obrigação do DP no mês (os mesmos das Obrigações)
    .filter(c => c.obrigacoes.length > 0)
    .map(c => {
      const cod = String(c.codigo);
      // só o que é do setor do DP (11/11/2026: nada da pasta FISCAL, nem na lista que o robô gravou antes da regra)
      const doMes = (lista.porCodigo.get(cod) || NADA).filter(a => t.arquivoDoSetorDoDp(a.pasta));
      // os arquivos tirados não contam: nem para enviar, nem para o Enviado (a Entrega marca com os que ficaram)
      const tirado = foraDoMes.porCodigo.get(cod);
      const idsFora = new Set(tirado?.arquivos || []);
      const arquivos = idsFora.size ? doMes.filter(a => !idsFora.has(a.id)) : doMes;
      const arquivosFora = idsFora.size ? doMes.filter(a => idsFora.has(a.id)) : NADA;
      // o e-mail do Cadastro do nads manda (28/10/2026: "quando eu altero no cadastro da empresa o gmail não altera lá no
      // envios"), como o regime; o do Entregas só sem ele (o robô escolhe igual: robo/envios-do-dp.js paraQuem)
      const doCadastro = (c.cadastro?.contato?.email || '').trim().toLowerCase();
      const doEntregas = emailsDe.get(cod) || (repo.exemplos ? ['financeiro@exemplo.com.br'] : []);
      // o principal do Cadastro e os outros (contato.outrosEmails): todos recebem (05/11/2026)
      const outros = (c.cadastro?.contato?.outrosEmails || []).map(e => e.trim().toLowerCase());
      const emails = doCadastro ? [...new Set([doCadastro, ...outros])] : doEntregas;
      const origemDoEmail: '' | 'cadastro' | 'entregas' = doCadastro ? 'cadastro' : doEntregas.length ? 'entregas' : '';
      const envio = envios.porCodigo.get(cod);
      // os arquivos do mês que já foram, somando os envios do mês (o mais novo pode ter levado só um)
      const jaEnviados = t.arquivosJaEnviados(arquivos.map(a => a.id), envios.todosPorCodigo.get(cod) || []);
      const desmarcados = fora.get(c.codigo);
      const escolhidos = desmarcados ? arquivos.filter(a => !desmarcados.has(a.id)) : arquivos;
      return {
        codigo: c.codigo, nome: c.nomeNaTela, responsavel: nomeDe(c.responsavel), arquivos, arquivosFora, tirado: !!tirado?.tudo, escolhidos, emails, origemDoEmail, emailDoCadastro: doCadastro, emailsDoEntregas: doEntregas, envio, jaEnviados,
        situacao: situacaoDoEnvio(envio, arquivos.length, emails.length || (whatsapp.ligado ? 1 : 0), jaEnviados.completo), ex: porNome.get(c.nomeNaTela) || null,
        soWhatsapp: !emails.length && whatsapp.ligado,
      };
    })
    // marcar para o lote: tem arquivo e e-mail e não está com o robô
    .map(l => ({ ...l, podeMarcar: l.arquivos.length > 0 && (l.emails.length > 0 || l.soWhatsapp) && l.situacao !== 'fila' && l.situacao !== 'enviando' }))
    .sort((a, b) => a.codigo - b.codigo);
  type Linha = (typeof comTirados)[number];
  // o cliente tirado sai da lista (e do lote, do progresso e da contagem); fica no cartão Fora da lista, para pôr de volta
  const todas = comTirados.filter(l => !l.tirado);
  const q = busca.trim().toLowerCase();
  const daBusca = (l: Linha) => !q || l.nome.toLowerCase().includes(q) || String(l.codigo).includes(q) || l.emails.some(e => e.includes(q));
  const doResponsavel = responsavel ? todas.filter(l => l.responsavel === responsavel) : todas;
  const linhas = doResponsavel.filter(l => daBusca(l) && DO_FILTRO[filtro](l.situacao));
  const tirados = comTirados.filter(l => l.tirado && (!responsavel || l.responsavel === responsavel) && daBusca(l));
  const prontos = doResponsavel.filter(l => l.situacao === 'pronto' && l.escolhidos.length > 0);
  const marcadasValidas = todas.filter(l => l.podeMarcar && selecionadas.has(l.codigo) && l.escolhidos.length > 0);
  // o robô agora (como o do FGTS): com quem está e a fila
  const comORobo = todas.find(l => l.situacao === 'enviando') || null;
  const naFila = todas.filter(l => l.situacao === 'fila').sort((a, b) => (a.envio?.criadoEm || '').localeCompare(b.envio?.criadoEm || ''));
  const comArquivos = doResponsavel.filter(l => l.arquivos.length > 0).length;
  const modelo = repo.modelo();

  // O envio feito marca a Entrega do mês (quem pediu, quando o robô mandou), quando todos os arquivos do mês já foram. Só
  // uma vez: quem desfez a Entrega depois do envio decide (a etapa mexida ou desfeita depois do envio fica como está; o
  // desfazer apaga a etapa e guarda quando foi, em reabertas: t.envioMarcaAEtapa). Só com a lista dos arquivos e os envios
  // lidos (sem a lista, zero arquivos pareceria tudo enviado).
  const entreguesMarcadas = useRef(new Set<string>());
  useEffect(() => {
    if (!carregada || !doDp.carregado || !lista.carregados || !envios.carregados) return;
    for (const l of todas) {
      const e = l.envio;
      if (!e || l.situacao !== 'enviado' || !e.enviadoEm || entreguesMarcadas.current.has(e.id)) continue;
      entreguesMarcadas.current.add(e.id);
      if (!t.envioMarcaAEtapa(l.ex, 'dp-envio', e.enviadoEm)) continue;
      const ex = l.ex || t.execucaoNova(l.nome, l.codigo, competencia, 'dp');
      const r = t.fazer(ex, 'dp-envio', e.criadoPor || op.nome, new Date(e.enviadoEm));
      tarefas.gravar(r.execucao, r.evento);
    }
  });

  async function pedir(l: Linha, arquivos: readonly ArquivoDoDp[] = l.escolhidos) {
    if (!arquivos.length) return;
    await repo.enviar({ codigo: l.codigo, empresa: l.nome, competencia, arquivos: arquivos.map(a => a.id) });
  }
  const podeEnviar = (l: Linha) => (l.emails.length > 0 || l.soWhatsapp) && l.situacao !== 'fila' && l.situacao !== 'enviando';
  /** um lote (os prontos ou os marcados), depois de confirmar: são e-mails para muitos clientes de uma vez */
  async function enviarLote(lote: readonly Linha[], depois?: () => void) {
    if (enviandoTodos || !lote.length) return;
    const ok = await modal({
      icone: 'envelope', titulo: 'Enviar para ' + lote.length + (lote.length === 1 ? ' cliente?' : ' clientes?'),
      texto: 'Cada cliente recebe, no e-mail do cadastro, os documentos do DP de ' + t.rotuloCompetencia(competencia) + ' que estão na pasta dele' +
        (whatsapp.ligado ? ', e os PDFs pelo WhatsApp (no limite do chip, o resto sai depois, sozinho).' : '.'),
      botoes: [{ rotulo: 'Enviar', valor: true, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }],
    });
    if (!ok) return;
    setEnviandoTodos(true);
    try {
      for (const l of lote) await pedir(l);
      toast(lote.length + (lote.length === 1 ? ' envio pedido' : ' envios pedidos') + ' ao robô.');
      depois?.();
    } catch (e) { toast('Parou no meio: ' + (e instanceof Error ? e.message : String(e))); } finally { setEnviandoTodos(false); }
  }
  const exemplo = prontos[0] || todas[0];
  const camposDoExemplo: Record<string, string> = { cliente: exemplo?.nome || 'EMPRESA EXEMPLO LTDA', competencia: competencia.slice(5) + '/' + competencia.slice(0, 4), mes: t.rotuloCompetencia(competencia).toLowerCase().replace('/', ' de ') };
  const encher = (m: string) => m.replace(/\{(\w+)\}/g, (tudo, nome: string) => camposDoExemplo[nome] ?? tudo);

  return {
    exemplos: repo.exemplos,
    carregando: !lista.carregados || !envios.carregados || !foraDoMes.carregados || !clientesDoEntregas.carregados || !doDp.carregado,
    competencia,
    competencias: competencias.map(c => ({ valor: c, rotulo: t.rotuloCompetencia(c) })),
    /** a competência do DP é a mesma em todas as páginas (21/10/2026) */
    setCompetencia: (c: string) => { guardarCompetenciaDoDp(c); setCompetencia(c); setFora(new Map()); setSelecionadas(new Set()); },
    filtro, setFiltro, busca, setBusca,
    responsavel, setResponsavel,
    responsaveis: [...new Set(todas.map(l => l.responsavel).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    contagem: Object.fromEntries((Object.keys(DO_FILTRO) as FiltroDoEnvio[]).map(f => [f, doResponsavel.filter(l => DO_FILTRO[f](l.situacao)).length])) as Record<FiltroDoEnvio, number>,
    linhas,
    prontos: prontos.length,
    enviandoTodos,
    /** a linha está trabalhando (o botão dela mostra a rodinha e trava) */
    fazendo: (chave: string) => fazendo.has(chave),
    async enviar(codigo: number) {
      const l = todas.find(x => x.codigo === codigo);
      if (!l) return;
      await comLinha('enviar:' + codigo, async () => {
        try { await pedir(l); toast('Pedido ao robô: ' + l.escolhidos.length + (l.escolhidos.length === 1 ? ' arquivo' : ' arquivos') + ' para ' + l.nome + '.'); }
        catch (e) { toast('Não consegui pedir: ' + (e instanceof Error ? e.message : String(e))); }
      });
    },
    /** um documento só (28/10/2026: "a opção de enviar um único documento") */
    async enviarArquivo(codigo: number, id: string) {
      const l = todas.find(x => x.codigo === codigo);
      const a = l?.arquivos.find(x => x.id === id);
      if (!l || !a || !podeEnviar(l)) return;
      await comLinha('enviar:' + codigo + ':' + id, async () => {
        try { await pedir(l, [a]); toast('Pedido ao robô: ' + a.nome + ' para ' + l.nome + '.'); }
        catch (e) { toast('Não consegui pedir: ' + (e instanceof Error ? e.message : String(e))); }
      });
    },
    /** o cliente pode receber agora (tem e-mail e não está com o robô) */
    podeEnviar: (codigo: number) => { const l = todas.find(x => x.codigo === codigo); return !!l && podeEnviar(l); },
    /** todos os prontos (com arquivo e e-mail, ainda não enviados), depois de confirmar */
    enviarTodos: () => enviarLote(prontos),
    /** os marcados na tabela (como o "Emitir marcadas" do FGTS) */
    enviarMarcadas: () => enviarLote(marcadasValidas, () => setSelecionadas(new Set())),
    marcadas: marcadasValidas.length,
    marcada: (codigo: number) => selecionadas.has(codigo),
    alternarMarca: (codigo: number) => setSelecionadas(m => { const n = new Set(m); if (n.has(codigo)) n.delete(codigo); else n.add(codigo); return n; }),
    /** todas as que dá para marcar, na tela (com os filtros), ou nenhuma */
    marcarTodas: (sim: boolean) => setSelecionadas(sim ? new Set(linhas.filter(l => l.podeMarcar).map(l => l.codigo)) : new Set()),
    todasMarcadas: linhas.some(l => l.podeMarcar) && linhas.filter(l => l.podeMarcar).every(l => selecionadas.has(l.codigo)),
    /** o robô agora: a empresa com ele e a fila; o progresso do mês */
    roboAgora: comORobo ? { codigo: comORobo.codigo, nome: comORobo.nome, desde: comORobo.envio?.criadoEm || '' } : null,
    fila: naFila.map(l => ({ codigo: l.codigo, nome: l.nome })),
    progresso: { enviados: doResponsavel.filter(l => l.situacao === 'enviado').length, total: comArquivos },
    /** o aviso pelo WhatsApp depois do e-mail (30/11/2026): ligado ou não; só o admin muda */
    whatsapp: {
      carregado: whatsapp.carregado, ligado: whatsapp.ligado, podeMudar: op.admin,
      mudar: async (v: boolean) => {
        try { await repo.ligarWhatsappDoDp(v); toast(v ? 'Ligado: cada envio do DP também manda os PDFs pelo WhatsApp.' : 'Desligado: o DP só manda por e-mail.'); }
        catch (e) { toast('Não consegui mudar: ' + (e instanceof Error ? e.message : String(e))); }
      },
    },
    /** o modelo do e-mail (vazio = o padrão), a janela de editar e a prévia com um cliente da lista */
    modelo: { carregado: modelo.carregado, assunto: modelo.assunto, texto: modelo.texto, padrao: MODELO_PADRAO_DO_ENVIO },
    editandoModelo, setEditandoModelo,
    previa: { assunto: encher(modelo.assunto || MODELO_PADRAO_DO_ENVIO.assunto), texto: encher(modelo.texto || MODELO_PADRAO_DO_ENVIO.texto) },
    gravarModelo: async (m: { assunto: string; texto: string }) => {
      try { await repo.gravarModelo(m); toast('Modelo do e-mail salvo.'); }
      catch (e) { toast('Não consegui salvar: ' + (e instanceof Error ? e.message : String(e))); }
    },
    /** os clientes tirados da lista do mês (com a busca e o responsável), para pôr de volta */
    tirados: tirados.map(l => ({ codigo: l.codigo, nome: l.nome, arquivos: l.arquivos.length })),
    /** dá para tirar o cliente (não está com o robô agora) */
    podeTirar: (codigo: number) => { const l = comTirados.find(x => x.codigo === codigo); return !!l && l.situacao !== 'fila' && l.situacao !== 'enviando'; },
    /** tira o cliente inteiro da lista do mês (ou põe de volta) */
    async tirarCliente(codigo: number, tirar: boolean) {
      const l = comTirados.find(x => x.codigo === codigo);
      if (!l) return;
      await comLinha('tirar:' + codigo, async () => {
        try {
          await repo.tirar({ competencia, codigo, tirar });
          if (tirar) { setSelecionadas(m => { const n = new Set(m); n.delete(codigo); return n; }); if (aberto === codigo) setAberto(null); }
          toast(l.nome + (tirar ? ' saiu da lista de envios de ' : ' voltou para a lista de envios de ') + t.rotuloCompetencia(competencia) + '.');
        } catch (e) { toast('Não consegui: ' + (e instanceof Error ? e.message : String(e))); }
      });
    },
    /** tira um arquivo da lista do mês do cliente (ou põe de volta): o robô não manda o que foi tirado */
    async tirarArquivo(codigo: number, id: string, tirar: boolean) {
      const l = comTirados.find(x => x.codigo === codigo);
      const a = l && [...l.arquivos, ...l.arquivosFora].find(x => x.id === id);
      if (!l || !a) return;
      await comLinha('tirar:' + codigo + ':' + id, async () => {
        try { await repo.tirar({ competencia, codigo, arquivo: id, tirar }); toast(a.nome + (tirar ? ' saiu da lista de envios.' : ' voltou para a lista de envios.')); }
        catch (e) { toast('Não consegui: ' + (e instanceof Error ? e.message : String(e))); }
      });
    },
    /** o cliente aberto na janela (os arquivos para marcar e o último envio) */
    aberto: aberto != null ? todas.find(l => l.codigo === aberto) || null : null,
    abrir: (codigo: number, na: AbaDaJanela = 'arquivos') => { setAba(na); setAberto(codigo); },
    fechar: () => { setAberto(null); setHistorico(null); },
    aba, setAba,
    /** grava o e-mail no Cadastro da empresa (o mesmo de Cadastro › Dados da empresa); devolve o erro ('' = ok) */
    definirEmail: (codigo: number, email: string) => doDp.definirEmail(codigo, email),
    /** o que já foi pedido para o cliente aberto, de todos os meses (null = lendo) */
    historico: historico && historico.codigo === aberto ? historico.lista : null,
    marcado: (codigo: number, id: string) => !fora.get(codigo)?.has(id),
    alternarArquivo: (codigo: number, id: string) => setFora(m => {
      const n = new Map(m);
      const s = new Set(n.get(codigo) || []);
      if (s.has(id)) s.delete(id); else s.add(id);
      n.set(codigo, s);
      return n;
    }),
  };
}

export type VmEnviosDoDp = ReturnType<typeof useEnviosDoDp>;
