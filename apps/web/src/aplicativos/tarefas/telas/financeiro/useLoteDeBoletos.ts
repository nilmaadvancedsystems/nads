// ViewModel de Financeiro › Boletos (10/11/2026): a competência, os PDFs que sobem (lidos no navegador, como no Contas a pagar), a
// conferência de cada linha, a revisão cliente a cliente e o disparo, que só um Diretor pede e que sempre pergunta antes.
import { empresas, financeiro, formatos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { createElement, useMemo, useRef, useState } from 'react';
import { temNivelDiretor } from '../../casca/navegacao';
import { useOperador } from '../../casca/operador';
import { useBoletos, useHonorarios } from '../../dados/repo';
import type { BoletoNovo } from '../../dados/boletos';
import { dadosDaEmpresaNoEntregas, empresasNovas, repoDoCadastro } from '../../dados/fonte';
import { EscolhaDaViaDoBoleto } from './EscolhaDaViaDoBoleto';
import { hoje } from './formatosDaNota';
import { textoDoPdf } from './useJanelaDaContaAPagar';

export type FiltroDoLote = 'todos' | 'pendentes' | 'prontos' | 'enviados';
export const FILTROS_DO_LOTE: { valor: FiltroDoLote; rotulo: string }[] = [
  { valor: 'todos', rotulo: 'Todos' }, { valor: 'pendentes', rotulo: 'Pendentes' }, { valor: 'prontos', rotulo: 'Prontos' }, { valor: 'enviados', rotulo: 'Enviados' },
];
const NO_FILTRO: Record<Exclude<FiltroDoLote, 'todos'>, financeiro.SituacaoDoBoleto[]> = {
  pendentes: ['pendente', 'erro'], prontos: ['pronto', 'conferir'], enviados: ['fila', 'enviando', 'enviado'],
};
export const CLASSE_DA_SITUACAO: Record<financeiro.SituacaoDoBoleto, string> = {
  pronto: 'badge badge-ok', conferir: 'badge badge-warn', pendente: 'badge badge-bad', fora: 'badge badge-neutral', fila: 'badge badge-neutral', enviando: 'badge badge-warn', enviado: 'badge badge-ok', erro: 'badge badge-bad',
};
const MAX_ARQUIVOS = 150;
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface LinhaDoLote {
  boleto: financeiro.BoletoDoLote;
  contrato: financeiro.ContratoDeHonorario | null;
  conferencia: financeiro.ConferenciaDoBoleto;
}

export function useLoteDeBoletos() {
  const repo = useBoletos();
  const honorarios = useHonorarios();
  const operador = useOperador().operador;
  const { toast, modal } = useRetorno();
  const dia = hoje();
  const [competencia, setCompetenciaBruta] = useState(() => financeiro.competenciaAnterior(dia));
  const [filtro, setFiltro] = useState<FiltroDoLote>('todos');
  const [busca, setBusca] = useState('');
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set());
  const [aberto, setAberto] = useState<string | null>(null);
  const [lendo, setLendo] = useState<{ feitos: number; total: number; gravando?: boolean } | null>(null);
  const [disparando, setDisparando] = useState(false);

  const boletos = repo.boletos(competencia);
  const contratos = honorarios.contratos();
  const recebimentos = honorarios.recebimentos();
  const todas = useMemo<LinhaDoLote[]>(() => {
    const ctx = { contratos: contratos.lista, recebimentos: recebimentos.lista, boletos: boletos.lista, hoje: dia };
    const codigo = (l: LinhaDoLote) => l.contrato?.codigo || '';
    return boletos.lista
      .map(b => ({ boleto: b, contrato: contratos.lista.find(c => c.id === b.contratoId) ?? null, conferencia: financeiro.conferirBoleto(b, ctx) }))
      .sort((a, b) => Number(!a.contrato) - Number(!b.contrato) || codigo(a).localeCompare(codigo(b), 'pt-BR', { numeric: true }) || a.boleto.arquivo.localeCompare(b.boleto.arquivo, 'pt-BR'));
  }, [boletos.lista, contratos.lista, recebimentos.lista, dia]);

  const q = norm(busca.trim());
  const linhas = todas.filter(l => (filtro === 'todos' || NO_FILTRO[filtro].includes(l.conferencia.situacao))
    && (!q || norm(`${l.contrato?.nome ?? ''} ${l.contrato?.codigo ?? ''} ${l.boleto.arquivo} ${l.boleto.destinatarios.join(' ')}`).includes(q)));
  const resumo = financeiro.resumoDoLote(todas);
  /** pode mexer: o que já foi pedido ao robô ou saiu não se troca nem se apaga */
  const solto = (l: LinhaDoLote) => !['fila', 'enviando', 'enviado'].includes(l.conferencia.situacao);
  /** pode apagar: tudo, menos o que o robô está mandando agora (10/11/2026: "excluir os de teste", os já enviados também) */
  const apagavel = (l: LinhaDoLote) => !['fila', 'enviando'].includes(l.conferencia.situacao);
  const disparaveis = todas.filter(l => l.conferencia.podeDisparar);
  const marcadasValidas = disparaveis.filter(l => marcadas.has(l.boleto.id));
  // a caixinha marca qualquer boleto que ainda não saiu (10/11/2026: "um botão para poder excluir em lote"): o Disparar
  // leva só os prontos entre os marcados; o Excluir, todos os marcados
  const marcadasSoltas = todas.filter(l => marcadas.has(l.boleto.id) && apagavel(l));
  const marcaveis = linhas.filter(apagavel);
  const podeDisparar = temNivelDiretor(operador);
  // as marcas continuam quando o filtro ou a busca mudam: a confirmação diz quantos boletos estão fora da tela
  const avisoDosEscondidos = (vao: readonly LinhaDoLote[]) => {
    const n = vao.filter(l => !linhas.includes(l)).length;
    return n ? ` ${n} ${n === 1 ? 'deles não está' : 'deles não estão'} na tela agora, por causa do filtro ou da busca.` : '';
  };

  /** os clientes do escritório com o CNPJ/CPF (o do Cadastro do nads, senão o do Entregas), para achar o dono do boleto */
  async function clientesDoEscritorio(): Promise<financeiro.ClienteParaOBoleto[]> {
    const doEntregas = await dadosDaEmpresaNoEntregas();
    const cad = repoDoCadastro().todos().porId;
    const lista = new Map<number, financeiro.ClienteParaOBoleto>();
    for (const e of [...empresas.EMPRESAS_COM_DP, ...empresasNovas()]) {
      if (e.codigo == null || lista.has(e.codigo)) continue;
      lista.set(e.codigo, { codigo: e.codigo, nome: e.nome, documento: formatos.limparDocumento(cad.get(formatos.slug(e.nome))?.cnpj || doEntregas.get(e.codigo)?.documento) });
    }
    return [...lista.values()];
  }

  /**
   * De quem é o boleto: o contrato de honorários pelo CNPJ ou pelo nome; sem ele, o cliente do escritório pelo CNPJ do
   * sacado, pelo código no nome do arquivo ou pelo nome do sacado (10/11/2026: "ta lendo errado o cliente, nao ta lendo o
   * cnpj e o cliente"), com o contrato dele. Sem contrato de honorários ainda, cria um, com o valor do boleto; `lista` são os
   * contratos desta leitura (dois boletos do mesmo cliente não criam dois).
   */
  async function contratoDoBoleto(texto: string, arquivo: string, valor: number | null, lista: financeiro.ContratoDeHonorario[], clientes: readonly financeiro.ClienteParaOBoleto[]) {
    const doContrato = financeiro.acharContratoDoBoleto(texto, arquivo, lista);
    if (doContrato) return { ...doContrato, criado: false };
    const achado = financeiro.acharClienteDoBoleto(texto, arquivo, clientes);
    if (!achado) return null;
    const cliente = clientes.find(c => c.codigo === achado.codigo);
    if (!cliente) return null;
    let c = lista.find(x => x.codigo === String(cliente.codigo));
    const criado = !c;
    if (!c) {
      const novo = { clienteId: '', codigo: String(cliente.codigo), nome: cliente.nome, cnpj: cliente.documento, valor: valor ?? 0, ativo: true };
      const id = await honorarios.salvarContrato(novo, operador?.nome || '');
      c = { ...novo, id, criadoEm: new Date().toISOString(), criadoPor: operador?.nome || '' };
      lista.push(c);
    }
    return { contratoId: c.id, achadoPor: achado.achadoPor, criado };
  }
  const boletosSemCliente = todas.filter(l => !l.boleto.contratoId && solto(l));
  const [achando, setAchando] = useState<{ feitos: number; total: number } | null>(null);
  const falhou = (e: unknown, o: string) => toast(o + ' ' + (e instanceof Error ? e.message : ''));
  const whatsapp = repo.whatsappLigado();
  // a última via escolhida volta escolhida no próximo disparo (17/12/2026); sem o WhatsApp ligado, o e-mail
  const [ultimaVia, setUltimaVia] = useState<financeiro.ViaDoBoleto>('email');
  // a conferência do WhatsApp vem antes da janela: o segundo clique nesse meio-tempo não abre outra
  const perguntando = useRef(false);
  /**
   * A janela do disparo com a escolha da via: devolve a via e os que vão, ou null se desistiu. Quem está sem WhatsApp no
   * cadastro aparece antes de mandar e, só pelo WhatsApp, fica de fora (30/12/2026: ia para a fila e voltava com erro).
   */
  async function perguntarVia(titulo: string, texto: string, rotulo: string, pedidas: readonly LinhaDoLote[]): Promise<{ via: financeiro.ViaDoBoleto; vao: LinhaDoLote[] } | null> {
    if (perguntando.current) return null;
    perguntando.current = true;
    const sem = new Set<LinhaDoLote>();
    // não conseguir conferir (null ou erro) não trava: o robô confere de novo
    if (whatsapp.ligado) await Promise.all(pedidas.map(async l => { if (l.contrato && await repo.whatsappDoContrato(l.contrato).catch(() => null) === '') sem.add(l); }));
    const semWhatsapp = pedidas.filter(l => sem.has(l)).map(l => l.contrato?.nome || l.boleto.arquivo);
    let via: financeiro.ViaDoBoleto = whatsapp.ligado ? ultimaVia : 'email';
    const ok = await modal<boolean>({
      icone: 'envelope', titulo, texto,
      corpo: createElement(EscolhaDaViaDoBoleto, { inicial: via, whatsapp, semWhatsapp, aoMudar: v => { via = v; } }),
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo, valor: true, variante: 'btn-primary' }],
    }).finally(() => { perguntando.current = false; });
    if (!ok) return null;
    setUltimaVia(via);
    const vao = pedidas.filter(l => via !== 'whatsapp' || !sem.has(l));
    if (!vao.length) { toast(`${semWhatsapp.length === 1 ? semWhatsapp[0] + ' está' : 'Todos estão'} sem WhatsApp no cadastro (Empresas › Contato): nada foi enviado.`); return null; }
    return { via, vao };
  }

  return {
    carregando: !boletos.carregada || !contratos.carregada || !recebimentos.carregada,
    erro: boletos.erro || contratos.erro || recebimentos.erro,
    exemplos: repo.exemplos,
    competencia, filtro, setFiltro, busca, setBusca, linhas, resumo, lendo, disparando, podeDisparar,
    temLinhas: todas.length > 0,
    /** os clientes que já têm boleto no lote do mês (o Emitir pelo Efí não emite outro para eles) */
    contratosNoLote: new Set(todas.map(l => l.boleto.contratoId).filter(Boolean)),
    /** trocar de mês limpa as marcas: "Disparar marcadas" nunca pega o mês errado */
    setCompetencia(c: string) { setCompetenciaBruta(c); setMarcadas(new Set()); },
    limparFiltros() { setBusca(''); setFiltro('todos'); },
    clientes: contratos.lista.filter(c => c.ativo).sort((a, b) => (a.codigo || '').localeCompare(b.codigo || '', 'pt-BR', { numeric: true })),

    aberta: todas.find(l => l.boleto.id === aberto) ?? null,
    abrir: setAberto,
    fechar: () => setAberto(null),

    marcada: (id: string) => marcadas.has(id),
    alternar(id: string) { setMarcadas(m => { const n = new Set(m); if (!n.delete(id)) n.add(id); return n; }); },
    todasMarcadas: marcaveis.length > 0 && marcaveis.every(l => marcadas.has(l.boleto.id)),
    marcarTodas(sim: boolean) { setMarcadas(sim ? new Set(marcaveis.map(l => l.boleto.id)) : new Set()); },
    /** há marcados: o Disparar leva só os prontos entre eles (nunca todos os prontos do mês) */
    algumaMarcada: marcadasSoltas.length > 0,
    quantasMarcadas: marcadasValidas.length,
    quantasParaExcluir: marcadasSoltas.length,
    quantasProntas: disparaveis.length,

    /** lê os PDFs escolhidos e põe no lote da competência; o que não der para ler entra como pendente */
    async subir(arquivos: File[]) {
      if (!arquivos.length || lendo) return;
      if (arquivos.length > MAX_ARQUIVOS) { toast(`No máximo ${MAX_ARQUIVOS} boletos de uma vez.`); return; }
      const novos: BoletoNovo[] = [];
      setLendo({ feitos: 0, total: arquivos.length });
      // os contratos desta subida: os de agora e os criados pelo cliente achado (dois boletos do mesmo cliente não criam dois)
      const lista = [...contratos.lista];
      let criados = 0, pulados = 0, entraram = 0, gravando = false;
      // subir de novo o mesmo arquivo não põe o boleto em dobro: vale a linha digitável, contra os do mês ainda não enviados (o
      // já enviado pode subir outra vez, e o que saiu do lote também; e o que deu erro ou ficou sem o PDF inteiro, para consertar)
      const noLote = new Set<string>();
      const antigos = repo.boletos(competencia).lista.filter(b => b.linha && !b.fora && b.envio?.status !== 'enviado' && b.envio?.status !== 'erro');
      try {
        const clientes = await clientesDoEscritorio();
        for (const [i, f] of arquivos.entries()) {
          const bytes = new Uint8Array(await f.arrayBuffer());
          const texto = await textoDoPdf(bytes);
          const leitura = texto ? financeiro.lerBoleto(texto, dia) : null;
          for (const b of antigos) if (b.linha === leitura?.linha && !noLote.has(b.linha) && await repo.pdfInteiro(b.id)) noLote.add(b.linha);
          if (leitura?.linha && noLote.has(leitura.linha)) { pulados++; setLendo({ feitos: i + 1, total: arquivos.length }); continue; }
          if (leitura?.linha) noLote.add(leitura.linha);
          const achado = await contratoDoBoleto(texto, f.name, leitura?.valor ?? null, lista, clientes);
          if (achado?.criado) criados++;
          const contrato = achado ? lista.find(c => c.id === achado.contratoId) : undefined;
          novos.push({
            bytes,
            competencia, arquivo: f.name, contratoId: achado?.contratoId ?? '', achadoPor: achado?.achadoPor ?? '',
            linha: leitura?.linha ?? '', valor: leitura?.valor ?? null, vencimento: leitura?.vencimento ?? null,
            destinatarios: contrato ? await repo.emailsDoContrato(contrato) : [],
          });
          setLendo({ feitos: i + 1, total: arquivos.length });
        }
        const jaEstavam = pulados ? `${pulados} já ${pulados === 1 ? 'estava' : 'estavam'} no lote` : '';
        if (!novos.length) { toast(`Nenhum boleto novo: ${jaEstavam}.`); return; }
        gravando = true;
        setLendo({ feitos: 0, total: novos.length, gravando: true });
        await repo.adicionar(novos, (feitos, total) => { entraram = feitos; setLendo({ feitos, total, gravando: true }); });
        const semCliente = novos.filter(n => !n.contratoId).length;
        toast(`${novos.length} ${novos.length === 1 ? 'boleto lido' : 'boletos lidos'}${semCliente ? `, ${semCliente} sem cliente` : ''}${criados ? `; ${criados} ${criados === 1 ? 'cliente entrou' : 'clientes entraram'} nos honorários` : ''}${jaEstavam ? `; ${jaEstavam}` : ''}.`);
      } catch (e) {
        falhou(e, gravando ? `Entraram ${entraram} de ${novos.length} boletos${entraram ? `, até ${novos[entraram - 1].arquivo}` : ''}.` : 'Não consegui ler os boletos.');
      } finally { setLendo(null); }
    },

    /** os boletos do mês que ficaram sem cliente (os que subiram antes da leitura nova) */
    quantosSemCliente: boletosSemCliente.length,
    achando,
    /** lê de novo o PDF guardado de cada boleto sem cliente e acha o cliente, como na subida */
    async acharClientes() {
      if (!boletosSemCliente.length || achando || lendo) return;
      const lista = [...contratos.lista];
      let achados = 0, criados = 0;
      setAchando({ feitos: 0, total: boletosSemCliente.length });
      try {
        const clientes = await clientesDoEscritorio();
        for (const [i, l] of boletosSemCliente.entries()) {
          const bytes = await repo.pdf(l.boleto.id);
          const texto = bytes ? await textoDoPdf(bytes) : '';
          const achado = await contratoDoBoleto(texto, l.boleto.arquivo, l.boleto.valor, lista, clientes);
          const contrato = achado ? lista.find(c => c.id === achado.contratoId) : undefined;
          if (achado && contrato) {
            await repo.alterar(l.boleto.id, { contratoId: achado.contratoId, achadoPor: achado.achadoPor, destinatarios: await repo.emailsDoContrato(contrato) });
            achados++;
            if (achado.criado) criados++;
          }
          setAchando({ feitos: i + 1, total: boletosSemCliente.length });
        }
        const faltam = boletosSemCliente.length - achados;
        toast(`${achados} de ${boletosSemCliente.length} ${boletosSemCliente.length === 1 ? 'boleto ganhou' : 'boletos ganharam'} o cliente${criados ? `; ${criados} ${criados === 1 ? 'cliente entrou' : 'clientes entraram'} nos honorários` : ''}${faltam ? `. ${faltam} ainda sem: escolha em Revisar` : ''}.`);
      } catch (e) { falhou(e, 'Não consegui achar os clientes.'); } finally { setAchando(null); }
    },
    /** a lixeira da linha: só o que ainda não foi pedido ao robô */
    podeExcluir: apagavel,
    /** o Enviar de novo: o boleto já enviado volta para a fila do robô, para os mesmos e-mails da linha (só o Diretor) */
    podeReenviar: (l: LinhaDoLote) => podeDisparar && l.conferencia.situacao === 'enviado' && !!l.boleto.contratoId && l.boleto.destinatarios.length > 0 && !l.boleto.fora,
    async reenviar(l: LinhaDoLote) {
      if (!podeDisparar || disparando) return;
      const escolha = await perguntarVia('Enviar este boleto de novo?',
        `${l.contrato?.nome || l.boleto.arquivo} recebe o mesmo boleto outra vez.` + (repo.exemplos ? ' Estes são dados de exemplo: nada sai.' : ''), 'Enviar de novo', [l]);
      if (!escolha) return;
      setDisparando(true);
      try { await repo.disparar([l.boleto], escolha.via); toast('Boleto na fila para sair de novo.'); }
      catch (e) { falhou(e, 'Não consegui pôr o boleto na fila de novo.'); } finally { setDisparando(false); }
    },

    async escolherCliente(id: string, contratoId: string) {
      const contrato = contratos.lista.find(c => c.id === contratoId);
      if (!contrato) return;
      try { await repo.alterar(id, { contratoId, achadoPor: 'mao', destinatarios: await repo.emailsDoContrato(contrato) }); } catch (e) { falhou(e, 'Não consegui trocar o cliente.'); }
    },
    async definirDestinatarios(id: string, texto: string) {
      try { await repo.alterar(id, { destinatarios: financeiro.separarEmails(texto) }); } catch (e) { falhou(e, 'Não consegui salvar o e-mail.'); }
    },
    async tirar(id: string, fora: boolean) {
      setMarcadas(m => { const n = new Set(m); n.delete(id); return n; });
      try { await repo.alterar(id, { fora }); } catch (e) { falhou(e, 'Não consegui mudar o lote.'); }
    },

    /** apaga o boleto e o PDF, depois de perguntar (só o que não saiu: as regras também conferem) */
    async excluir(l: LinhaDoLote) {
      const ok = await modal<boolean>({
        icone: 'lixeira', titulo: 'Excluir este boleto?',
        texto: `${l.boleto.arquivo}${l.contrato ? ' · ' + l.contrato.nome : ''}. O boleto e o PDF saem do lote${l.conferencia.situacao === 'enviado' ? ', e o envio já feito sai da lista (o e-mail que saiu continua com o cliente)' : ''}; para enviar, suba o PDF de novo.`,
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }],
      });
      if (!ok) return false;
      setMarcadas(m => { const n = new Set(m); n.delete(l.boleto.id); return n; });
      try { await repo.excluir(l.boleto.id); toast('Boleto excluído.'); return true; } catch (e) { falhou(e, 'Não consegui excluir o boleto.'); return false; }
    },

    /** apaga de uma vez os boletos marcados (os já enviados também; não o que o robô está mandando), depois de perguntar */
    async excluirMarcados() {
      const vao = marcadasSoltas;
      if (!vao.length) return;
      const n = vao.length;
      const ok = await modal<boolean>({
        icone: 'lixeira', titulo: `Excluir ${n} ${n === 1 ? 'boleto' : 'boletos'}?`,
        texto: `Os boletos e os PDFs saem do lote de ${financeiro.competenciaBr(competencia)}; para enviar, suba os PDFs de novo.` + avisoDosEscondidos(vao),
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }],
      });
      if (!ok) return;
      const { feitos, erro } = await repo.excluirVarios(vao.map(l => l.boleto));
      setMarcadas(new Set());
      toast(`${feitos} ${feitos === 1 ? 'boleto excluído' : 'boletos excluídos'}${feitos < n ? `; ${n - feitos} não ${n - feitos === 1 ? 'saiu' : 'saíram'}` : ''}.${erro ? ' ' + erro : ''}`);
    },

    /** abre o PDF do boleto numa aba nova */
    async verPdf(id: string) {
      const aba = window.open('', '_blank');
      try {
        const bytes = await repo.pdf(id);
        if (!bytes) { aba?.close(); toast('Este boleto não tem o PDF guardado.'); return; }
        const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
        if (aba) aba.location.href = url; else window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } catch (e) { aba?.close(); falhou(e, 'Não consegui abrir o PDF.'); }
    },

    /** dispara as marcadas ou, sem marca, todas as prontas: confere quem pode e sempre pergunta */
    async disparar() {
      if (!podeDisparar || disparando) return;
      const vao = marcadasSoltas.length ? marcadasValidas : disparaveis;
      if (!vao.length) return;
      const soma = vao.reduce((t, l) => t + Math.round((l.boleto.valor ?? 0) * 100), 0) / 100;
      const n = vao.length;
      const escolha = await perguntarVia(`Disparar ${n} ${n === 1 ? 'boleto' : 'boletos'}?`,
        `${formatos.reais(soma)} em boletos de ${financeiro.competenciaBr(competencia)}. Cada cliente recebe o boleto dele.` + avisoDosEscondidos(vao) + (repo.exemplos ? ' Estes são dados de exemplo: nada sai.' : ''), 'Disparar', vao);
      if (!escolha) return;
      setDisparando(true);
      try {
        await repo.disparar(escolha.vao.map(l => l.boleto), escolha.via);
        setMarcadas(new Set());
        const fora = vao.length - escolha.vao.length;
        if (fora) toast(`${fora} ${fora === 1 ? 'boleto não foi' : 'boletos não foram'}: sem WhatsApp no cadastro (Empresas › Contato).`);
      }
      catch (e) { falhou(e, 'Não consegui disparar.'); } finally { setDisparando(false); }
    },
  };
}

export type VmLoteDeBoletos = ReturnType<typeof useLoteDeBoletos>;
