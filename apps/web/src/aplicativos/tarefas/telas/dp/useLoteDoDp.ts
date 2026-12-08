// ViewModel de DP › Envios › Lote (28/10/2026: "uma opção onde eu subo um lote de arquivos, esses arquivos são lidos e
// organizados para dispará-los em lote, após a disparada eles salvam no drive e alimentam o sistema com valores de folha,
// fgts etc"): subir os arquivos, acompanhar a leitura do robô, revisar (os arquivos por cliente; o que o leitor não
// reconheceu, a pessoa escolhe o cliente, o tipo e a competência, ou tira do lote) e disparar. Depois do disparo, os
// valores de cada cliente enviado (o FGTS e a DARF do INSS) vão para a execução do DP do mês, ao lado do total da folha.
import { empresas, tarefas as t } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { useGuardado } from '../../../../comum/guardado';
import { competenciasDoDp } from '../../casca/navegacao';
import { useOperador, type Operador } from '../../casca/operador';
import { useEnviosDp, useExecucoes, useGmailDoEntregas, useLoteDp, useRepo } from '../../dados/repo';
import type { ArquivoDoLote, EscolhaDoArquivo } from '../../dados/loteDp';
import { useClientesDoDp } from './useClientesDoDp';
import { useLoteParado } from '../janela/useLoteParado';
import { useSepararPorCliente } from '../ferramentas/useSepararPorCliente';

/** os tipos que a pessoa escolhe para o arquivo que o leitor não reconheceu */
export const TIPOS_DO_LOTE = [
  { valor: 'FGTS', rotulo: 'FGTS' }, { valor: 'DARF', rotulo: 'DARF' }, { valor: 'FOLHA', rotulo: 'Folha' },
  { valor: 'PRO-LABORE', rotulo: 'Pró-labore' }, { valor: 'OUTRO', rotulo: 'Outro' },
] as const;
const MAX_ARQUIVOS = 150;
const MAX_BYTES = 25 * 1024 * 1024;
// a etapa e a chave de cada valor na execução do DP (o total da folha é o mesmo do "Folha do mês" das Obrigações)
const VALORES: Record<string, { etapa: string; rotulo: string }> = {
  fgts: { etapa: 'dp-fgts', rotulo: 'FGTS' }, darf: { etapa: 'dp-darf', rotulo: 'DARF INSS' }, folha: { etapa: 'dp-folha', rotulo: 'Folha' },
};
export const ROTULO_DO_VALOR = Object.fromEntries(Object.entries(VALORES).map(([k, v]) => [k, v.rotulo])) as Record<string, string>;

/** o que vale do arquivo: a escolha da revisão sobre a leitura do robô (cliente 0 = ainda não escolhido) */
export function efetivo(a: ArquivoDoLote) {
  const l = a.leitura;
  const e = a.escolha;
  return {
    codigo: e && e.cliente > 0 ? e.cliente : l?.cliente ?? null,
    competencia: (e && e.competencia) || l?.competencia || '',
    tipo: (e && e.tipo) || l?.tipo || '',
    escolhido: !!e,
  };
}

export function useLoteDoDp() {
  const repo = useLoteDp();
  const tarefas = useRepo();
  const gmail = useGmailDoEntregas();
  const op = useOperador().operador as Operador;
  const { toast, modal } = useRetorno();
  const separarPorCliente = useSepararPorCliente();
  const doDp = useClientesDoDp();
  const lotes = repo.lotes();
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const atual = (escolhido ? lotes.lista.find(l => l.id === escolhido) : null) || lotes.lista[0] || null;
  const idAtual = atual?.id || '';
  const [arquivos, setArquivos] = useState<{ lote: string; lista: ArquivoDoLote[] } | null>(null);
  useEffect(() => {
    if (!idAtual) return;
    return repo.arquivos(idAtual, lista => setArquivos({ lote: idAtual, lista }));
  }, [idAtual, repo]);
  const lista = arquivos && arquivos.lote === idAtual ? arquivos.lista : [];
  const [subindo, setSubindo] = useState<{ feitos: number; total: number } | null>(null);
  const [disparando, setDisparando] = useState(false);
  // o lote que parou no meio (UHRKH7): o envio, a fila, a leitura ou o disparo
  const { parado, envio, podeLerDeNovo } = useLoteParado(atual, lista, !!atual && repo.enviandoAqui(atual.id), 'arquivos');

  // o Excluir do que está fora do lote, como no Fiscal (08/12/2026: "coloca o botao de remover que nem do fiscal"): some da
  // lista neste navegador; já não vai no disparo, e o robô apaga o lote inteiro em 3 dias
  const [escondidos, setEscondidos] = useGuardado<string[]>(idAtual ? 'dp-lote-escondidos|' + idAtual : null, []);

  // os clientes do DP para escolher e para mostrar (o nome e o e-mail: o do Cadastro do nads, senão o do Entregas)
  const emailsDoEntregas = new Map(gmail.clientes().lista.map(c => [c.codigo, [c.email, ...c.emails].filter(Boolean)]));
  const clientes = doDp.clientes.map(c => ({
    codigo: c.codigo, nome: c.nomeNaTela,
    email: (c.cadastro?.contato?.email || '').trim().toLowerCase() || (emailsDoEntregas.get(String(c.codigo)) || [])[0] || (repo.exemplos ? 'financeiro@exemplo.com.br' : ''),
  }));
  const doCodigo = new Map(clientes.map(c => [c.codigo, c]));
  // por onde vai cada cliente (08/12/2026: "cade a opcao de whatsapp no dp?"): a escolha da revisão ou, sem ela, a Entrega
  // dele na competência do lote
  const whatsappLigado = useEnviosDp().whatsappDoDp().ligado;
  const entregaDe = (codigo: number, competencia: string) => { const c = doDp.clientes.find(x => x.codigo === codigo); return c ? empresas.clienteDoDpNoCadastro(c.base, c.cadastro, competencia).entrega || '' : ''; };

  // a revisão: os lidos por cliente e competência; os que faltam escolher; os tirados; os que deram erro
  const porChave = new Map<string, { codigo: number; competencia: string; arquivos: ArquivoDoLote[] }>();
  const faltam: ArquivoDoLote[] = [];
  const tirados: ArquivoDoLote[] = [];
  const comErro: ArquivoDoLote[] = [];
  for (const a of lista) {
    if (escondidos.includes(a.id) && (a.fora || a.status !== 'lido')) continue;
    // o envio que seguiu só com os que chegaram: o que ficou pela metade aparece em "Fora do lote"
    if (a.status === 'enviando' && atual && atual.status !== 'enviando') { comErro.push({ ...a, erro: 'não chegou inteiro ao banco: suba de novo' }); continue; }
    if (a.status === 'erro') { comErro.push(a); continue; }
    if (a.status !== 'lido') continue;
    if (a.fora) { tirados.push(a); continue; }
    const x = efetivo(a);
    if (x.codigo == null || !x.competencia) { faltam.push(a); continue; }
    const chave = x.codigo + '_' + x.competencia;
    if (!porChave.has(chave)) porChave.set(chave, { codigo: x.codigo, competencia: x.competencia, arquivos: [] });
    porChave.get(chave)!.arquivos.push(a);
  }
  // a competência do lote: a mais comum entre os lidos (senão, a do DP); vale para o arquivo em que o leitor não a achou
  const contagem = new Map<string, number>();
  for (const g of porChave.values()) contagem.set(g.competencia, (contagem.get(g.competencia) || 0) + g.arquivos.length);
  const competenciaDoLote = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || competenciasDoDp(12).padrao;
  const resultadoDe = new Map((atual?.resultados || []).map(r => [r.chave, r]));
  const grupos = [...porChave.entries()].map(([chave, g]) => ({
    chave, ...g, nome: doCodigo.get(g.codigo)?.nome || '', email: doCodigo.get(g.codigo)?.email || '',
    via: t.viaDoLote(g.arquivos.map(a => a.via), entregaDe(g.codigo, g.competencia), whatsappLigado), resultado: resultadoDe.get(chave) || null,
  })).sort((a, b) => a.codigo - b.codigo || a.competencia.localeCompare(b.competencia));

  const paraEnviar = grupos.filter(g => g.resultado?.status !== 'enviado');

  // os valores de cada cliente enviado vão para a execução do DP do mês (uma vez por lote e cliente; o valor que já está
  // igual não grava de novo). Abrir um lote antigo não regrava o valor de um lote mais novo nem o corrigido à mão
  // (30/10/2026): cada valor guarda o envio de onde veio (valoresEm) e só o envio mais novo troca (t.valoresDoLoteQueVao)
  useExecucoes(grupos[0]?.competencia || atual?.resultados[0]?.competencia || '2026-01', 'dp');
  const gravados = useRef(new Set<string>());
  useEffect(() => {
    if (!atual || (atual.status !== 'disparado' && atual.status !== 'erro')) return;
    const deTodosOsLotes = lotes.lista.flatMap(l => l.resultados);
    for (const r of atual.resultados) {
      const marca = atual.id + ':' + r.chave;
      if (r.status !== 'enviado' || !Object.keys(r.valores).length || gravados.current.has(marca)) continue;
      if (!tarefas.carregada(r.competencia, 'dp')) { tarefas.execucoes(r.competencia, 'dp'); continue; }
      const nome = doCodigo.get(r.codigo)?.nome;
      if (!nome) continue;
      gravados.current.add(marca);
      let ex = tarefas.execucoes(r.competencia, 'dp').find(x => x.empresa === nome) || t.execucaoNova(nome, r.codigo, r.competencia, 'dp');
      // o instante do valor é o do envio do lote (sem ele, agora)
      const doEnvio = r.enviadoEm && !isNaN(Date.parse(r.enviadoEm)) ? new Date(r.enviadoEm) : new Date();
      for (const [chave, valor] of Object.entries(t.valoresDoLoteQueVao(r, deTodosOsLotes, ex))) {
        const v = VALORES[chave];
        if (!v) continue;
        const g = t.informarValor(ex, v.etapa, chave, valor, op.nome, doEnvio);
        tarefas.gravar(g.execucao, g.evento);
        ex = g.execucao;
      }
    }
  });

  // os salvos para enviar depois (29/10/2026: "tenha a opção só de salvar para enviar posteriormente"): os lotes que
  // subiram e nunca foram disparados. Já ficam no banco com os pedaços dos arquivos (o robô só apaga os pedaços depois de
  // enviar), e o robô só dispara o que a pessoa pediu (status 'disparar'), então salvar é só não disparar agora.
  const salvos = lotes.lista.filter(l => ['pendente', 'lendo', 'lido'].includes(l.status) && !l.resultados.length);

  return {
    exemplos: repo.exemplos,
    carregando: !lotes.carregados,
    lotes: lotes.lista,
    salvos,
    /** o lote aberto ainda não foi disparado (dá para salvar para depois) */
    podeSalvar: !!atual && salvos.some(l => l.id === atual.id),
    atual,
    escolherLote: setEscolhido,
    arquivos: lista,
    grupos,
    faltam,
    tirados,
    comErro,
    clientes,
    /** a competência que vale para o arquivo sem ela (a mais comum do lote) */
    competenciaDoLote,
    subindo,
    disparando,
    parado,
    envio,
    podeLerDeNovo,
    excluirDeFora: (a: ArquivoDoLote) => setEscondidos(x => (x.includes(a.id) ? x : [...x, a.id])),
    /** dá para excluir o lote parado (lido, disparado ou com erro) e o que travou antes do disparo, como no Fiscal */
    podeExcluir: !!atual && (['lido', 'disparado', 'erro'].includes(atual.status) || (!!parado && parado.fase !== 'disparo')),
    async excluirLote() {
      if (!atual) return;
      const enviados = atual.resultados.filter(r => r.status === 'enviado').length;
      const ok = await modal({
        icone: 'lixeira', titulo: 'Excluir este lote?',
        texto: 'O lote e os arquivos dele somem daqui e nada mais é enviado.' + (enviados ? ' Os ' + enviados + ' clientes que já receberam continuam no histórico de envios.' : ''),
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }],
      });
      if (!ok) return;
      try { await repo.excluir(atual.id); setEscolhido(null); toast('Lote excluído.'); }
      catch (e) { toast('Não consegui excluir: ' + (e instanceof Error ? e.message : String(e))); }
    },
    async seguirComOsQueChegaram() {
      if (!atual) return;
      try { await repo.seguirComOsQueChegaram(atual.id); toast('O robô vai ler os arquivos que chegaram.'); }
      catch (e) { toast('Não consegui seguir: ' + (e instanceof Error ? e.message : String(e))); }
    },
    async lerDeNovo() {
      if (!atual) return;
      try { await repo.lerDeNovo(atual.id); toast('O lote voltou para a fila do robô.'); }
      catch (e) { toast('Não consegui pedir de novo: ' + (e instanceof Error ? e.message : String(e))); }
    },
    /** quantos clientes vão no disparo (os ainda não enviados) */
    paraDisparar: paraEnviar.length,
    /** muda a via (e-mail ou WhatsApp) de um cliente do lote ou, sem ele, de todos os que ainda não receberam */
    async enviarPor(via: t.ViaDoLote, chave?: string) {
      if (!atual) return;
      if (via === 'whatsapp' && !whatsappLigado) { toast('O WhatsApp do DP está desligado. Ligue em DP › Configurações › Envio pelo WhatsApp.'); return; }
      const ids = paraEnviar.filter(g => !chave || g.chave === chave).flatMap(g => g.arquivos.map(a => a.id));
      try { await repo.enviarPor(atual.id, ids, via); } catch (e) { toast('Não consegui mudar: ' + (e instanceof Error ? e.message : String(e))); }
    },
    /** sobe os arquivos escolhidos e entrega o lote ao robô */
    async subir(escolhidos: FileList | File[]) {
      const lista = Array.from(escolhidos);
      if (!lista.length || subindo) return;
      if (lista.length > MAX_ARQUIVOS) { toast('No máximo ' + MAX_ARQUIVOS + ' arquivos por lote.'); return; }
      const grande = lista.find(f => f.size > MAX_BYTES);
      if (grande) { toast(grande.name + ' passa de 25 MB.'); return; }
      setSubindo({ feitos: 0, total: lista.length });
      try {
        const escolhidos = await Promise.all(lista.map(async f => ({ nome: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
      // o PDF com guias de vários clientes vira um arquivo por cliente, se a pessoa confirmar (plano do Acessórias,
      // 17/11/2026, ficha E16; frase do dono: "Separar PDF (E16)"); cancelou, nada sobe
        const lidos = await separarPorCliente(escolhidos);
        if (!lidos) return;
        if (lidos.length > MAX_ARQUIVOS) { toast('No máximo ' + MAX_ARQUIVOS + ' arquivos por lote.'); return; }
        setSubindo({ feitos: 0, total: lidos.length });
        const id = await repo.subir(lidos, (feitos, total) => setSubindo({ feitos, total }));
        setEscolhido(id);
        toast(lidos.length + (lidos.length === 1 ? ' arquivo enviado' : ' arquivos enviados') + ' ao robô para ler.');
      } catch (e) { toast('Não consegui subir: ' + (e instanceof Error ? e.message : String(e))); } finally { setSubindo(null); }
    },
    /** a escolha da revisão: o que mudar (cliente, tipo ou competência) vale sobre o que o robô leu */
    async escolher(arquivo: ArquivoDoLote, mudar: Partial<EscolhaDoArquivo>) {
      if (!atual) return;
      const x = efetivo(arquivo);
      const escolha: EscolhaDoArquivo = {
        cliente: mudar.cliente ?? (x.codigo || 0),
        tipo: mudar.tipo ?? (x.tipo || 'OUTRO'),
        competencia: mudar.competencia ?? (x.competencia || competenciaDoLote),
      };
      // a via é do cliente no mês: mudou só o tipo, ela fica
      if (arquivo.via && escolha.cliente === x.codigo && escolha.competencia === x.competencia) escolha.via = arquivo.via;
      try { await repo.escolher(atual.id, arquivo.id, escolha); }
      catch (e) { toast('Não consegui gravar: ' + (e instanceof Error ? e.message : String(e))); }
    },
    async desfazerEscolha(arquivo: ArquivoDoLote) {
      if (!atual) return;
      try { await repo.escolher(atual.id, arquivo.id, null); } catch (e) { toast('Não consegui desfazer: ' + (e instanceof Error ? e.message : String(e))); }
    },
    async tirar(arquivo: ArquivoDoLote, fora: boolean) {
      if (!atual) return;
      try { await repo.tirar(atual.id, arquivo.id, fora); } catch (e) { toast('Não consegui: ' + (e instanceof Error ? e.message : String(e))); }
    },
    /** guarda o lote aberto para disparar depois: nada sai agora */
    salvar() {
      if (!atual) return;
      toast('Lote salvo. Ele fica em "Salvos" com os arquivos; nada é enviado até você abrir e disparar.');
    },
    /** dispara o lote (os clientes ainda não enviados), depois de confirmar */
    async disparar(agendar?: { data: string; hora: string }) {
      if (!atual || disparando) return;
      // o envio agendado (plano do Acessórias, 17/11/2026, ficha E17; frase do dono: "Seguir"): o dia e a hora de Brasília; nada sai antes
      const agendadoPara = agendar ? t.agendadoParaIso(agendar.data, agendar.hora) : '';
      if (agendar) { const erro = t.erroDoAgendamento(agendadoPara, new Date()); if (erro) { toast(erro); return; } }
      const venceAntes = agendadoPara ? t.venceAntesDoEnvio(agendadoPara, (arquivos?.lista || []).map(a => a.leitura?.vencimento || '')) : null;
      const quando = agendadoPara ? 'Sai ' + t.rotuloDoAgendamento(agendadoPara) + ' (na primeira vez que o robô passar depois dessa hora). '
        + (venceAntes ? 'Atenção: tem guia que vence em ' + venceAntes + ', antes do envio. ' : '') : '';
      const n = paraEnviar.length;
      if (!n) return;
      const noZap = paraEnviar.filter(g => g.via === 'whatsapp').length;
      const semEmail = paraEnviar.filter(g => g.via === 'email' && !g.email).length;
      const como = !noZap ? 'Cada cliente recebe os arquivos dele no e-mail do cadastro'
        : noZap === n ? 'Os arquivos vão só pelo WhatsApp do cadastro, sem o e-mail'
          : noZap + (noZap === 1 ? ' cliente recebe' : ' clientes recebem') + ' só pelo WhatsApp do cadastro, e ' + (n - noZap) + ' por e-mail';
      const ok = await modal({
        icone: 'envelope', titulo: (agendadoPara ? 'Agendar para ' : 'Disparar para ') + n + (n === 1 ? ' cliente?' : ' clientes?'),
        texto: quando + como + '; o robô também grava cada arquivo na pasta do cliente no Drive.' +
          (semEmail ? ' ' + semEmail + (semEmail === 1 ? ' cliente está' : ' clientes estão') + ' sem e-mail e vai dar erro.' : '') +
          (faltam.length ? ' ' + faltam.length + (faltam.length === 1 ? ' arquivo sem cliente fica' : ' arquivos sem cliente ficam') + ' de fora.' : ''),
        botoes: [{ rotulo: agendadoPara ? 'Agendar' : 'Disparar', valor: true, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }],
      });
      if (!ok) return;
      setDisparando(true);
      try { await repo.disparar(atual.id, agendadoPara || undefined); } catch (e) { toast('Não consegui ' + (agendadoPara ? 'agendar' : 'disparar') + ': ' + (e instanceof Error ? e.message : String(e))); } finally { setDisparando(false); }
    },
    /** o lote está agendado (ainda não chegou a hora): o selo e o Cancelar agendamento (ficha E17) */
    agendado: atual && atual.status === 'disparar' && t.aindaAgendado(atual.agendadoPara, Date.now()) ? t.rotuloDoAgendamento(atual.agendadoPara) : '',
    async cancelarAgendamento() {
      if (!atual) return;
      try { await repo.cancelarAgendamento(atual.id); toast('Agendamento cancelado. O lote espera você enviar.'); }
      catch (e) { toast('Não consegui cancelar: ' + (e instanceof Error ? e.message : String(e))); }
    },

  };
}

export type VmLoteDoDp = ReturnType<typeof useLoteDoDp>;
