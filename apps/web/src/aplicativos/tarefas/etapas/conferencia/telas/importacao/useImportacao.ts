// ViewModel da Importação (balancete, entradas, saídas, tomados, prestados).
// Origem: conferencia.html btPlano.onclick (~L2526), verificarBalancete (~L2579), importar
// (~L2856), importarServ (~L4311), apagarPlano/impApagarNotas/servApagar, renderImportacoes
// (~L2433), Reimportar (~L2472), switchAutoLimpar (~L1988), MSG_IMPORT (~L2625).
import { conferencia as c, formatos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useCallback, useRef, useState } from 'react';
import { useSessao } from '../../casca/sessao';
import { useNotasDoRobo } from './useNotasDoRobo';

type TipoImp = c.PaginaImportacao;

export interface ConfigImportacao {
  titulo: string;
  icone: 'landmark' | 'arrowDown' | 'arrowUp' | 'fileDown' | 'fileUp';
  dica: string;
  aceitar: string;
  /** id da mensagem flutuante (o CSS original posiciona por id) */
  idMensagem: string;
  idArquivo: string;
}

export const CONFIG: Record<TipoImp, ConfigImportacao> = {
  balancete: { titulo: 'Importar balancete', icone: 'landmark', dica: 'Excel do balancete normal (XLS Dados Arquivo) ou do dinâmico', aceitar: '.xls,.xlsx,.xlsm,.xlsb,.csv,.ods', idMensagem: 'planoMsg', idArquivo: 'fPlano' },
  entradas: { titulo: 'Importar entradas', icone: 'arrowDown', dica: 'Relatório de entradas em Excel', aceitar: '.xls,.xlsx,.csv', idMensagem: 'msgEnt', idArquivo: 'fEnt' },
  saidas: { titulo: 'Importar saídas', icone: 'arrowUp', dica: 'Relatório de saídas em Excel', aceitar: '.xls,.xlsx,.csv', idMensagem: 'msgSai', idArquivo: 'fSai' },
  tomados: { titulo: 'Importar serviços tomados', icone: 'fileDown', dica: 'Relatório de ISS de serviços tomados em Excel (data, nota, fornecedor, lançamento e valor)', aceitar: '.xls,.xlsx,.csv', idMensagem: 'msgTom', idArquivo: 'fTom' },
  prestados: { titulo: 'Importar serviços prestados', icone: 'fileUp', dica: 'Relatório de ISS de serviços prestados em Excel (data, nota, cliente, lançamento e valor)', aceitar: '.xls,.xlsx,.csv', idMensagem: 'msgPrest', idArquivo: 'fPrest' },
};

/** O que a mensagem flutuante mostra (a View desenha). */
export interface Mensagem {
  tom: 'erro' | 'ok' | 'lendo';
  titulo: string;
  textos: { texto: string; tom?: 'aviso' }[];
}

const NOME_TIPO: Record<c.TipoNotaFiscal, string> = { entradas: 'entradas', saidas: 'saídas' };

/** "08/2026" (um mês) */
const rotuloMes = (m: string) => m.slice(5, 7) + '/' + m.slice(0, 4);
/** "01/2026 a 08/2026" (o período da Tarefa) */
const rotuloDoPeriodo = (ms?: readonly string[]) => {
  const r = rotuloMes;
  const o = [...(ms || [])].sort();
  return !o.length ? '' : o.length === 1 ? r(o[0]) : r(o[0]) + ' a ' + r(o[o.length - 1]);
};

/**
 * mesesDaEtapa: os meses do período da Tarefa; as notas fora deles ficam de fora (Vitor, 19/10/2026).
 * codigoDaTarefa: o código da empresa no Alterdata (o da Tarefa), para o robô do Fiscal (16/11/2026); sem ele, o da Conferência.
 */
export function useImportacao(tipo: TipoImp, mesesDaEtapa?: readonly string[], codigoDaTarefa?: number | null) {
  const s = useSessao();
  const { toast, modal } = useRetorno();
  const e = s.empresa;
  const cfg = CONFIG[tipo];
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [reimportando, setReimportando] = useState(false);
  const [abrirArquivo, setAbrirArquivo] = useState(0);
  const [carregando, setCarregando] = useState(false);
  const [mensagem, setMensagemBruta] = useState<Mensagem | null>(null);
  const [seqMensagem, setSeq] = useState(0);
  const [filtroGrupos, setFiltroGrupos] = useState<c.Grupo[]>([]);

  const setMensagem = (m: Mensagem | null) => { setMensagemBruta(m); setSeq(x => x + 1); };
  const fecharMensagem = useCallback(() => setMensagemBruta(null), []);
  const erro = (titulo: string, texto: string) => setMensagem({ tom: 'erro', titulo, textos: texto ? [{ texto }] : [] });

  const ja = c.jaImportado(e)[tipo];
  // a empresa sem notas daquele tipo no período da Tarefa (Clara, 29/10/2026): marca "sem movimento" e a etapa segue
  const tipoNotas = tipo !== 'balancete' && mesesDaEtapa?.length ? tipo : null;
  const semMovimento = !!tipoNotas && !ja && c.semNotasDoPeriodo(e, mesesDaEtapa)[tipoNotas];
  const mostrarCaixa = (!ja || reimportando) && !semMovimento;
  // os meses marcados um a um sem notas deste tipo (o aviso do mês faltando não os acusa)
  const marcadosSemNota: readonly string[] = (tipoNotas && e.mesesSemNotas?.[tipoNotas]) || [];

  function limparArquivo() { setArquivo(null); }
  /** o mês do período que o arquivo não trouxe: o aviso na mensagem da importação */
  function avisarMesesSemNota(textos: Mensagem['textos'], notas: readonly { comp: string }[]) {
    const sem = c.mesesSemNotas(notas, mesesDaEtapa).filter(m => !marcadosSemNota.includes(m));
    if (sem.length) textos.push({ texto: 'Nenhuma nota em ' + sem.map(rotuloMes).join(', ') + ': confira se o arquivo saiu com o período todo (' + rotuloDoPeriodo(mesesDaEtapa) + ').', tom: 'aviso' });
  }
  function terminar() { setCarregando(false); }

  async function lerArquivo(f: File): Promise<c.Linhas> {
    return c.lerPlanilha(await f.arrayBuffer());
  }

  // ---------- importar ----------
  function importar() { return importarArquivo(arquivo); }
  /** f: o arquivo escolhido ou a planilha que o robô do Fiscal trouxe (useNotasDoRobo, 16/11/2026) */
  // a planilha veio do robô do Alterdata (16/11/2026): sem nota nenhuma, o aviso diz que o Alterdata não tem, não "confira o arquivo"
  const doRobo = useRef(false);
  const semNadaNoAlterdata = () => erro('Nada no Alterdata', 'O Alterdata não tem ' + nomeDoTipo + ' em ' + rotuloDoPeriodo(mesesDaEtapa) + '. Se a empresa não teve, marque sem movimento no período.');
  async function importarDoRobo(f: File) { doRobo.current = true; try { await importarArquivo(f); } finally { doRobo.current = false; } }
  async function importarArquivo(f: File | null) {
    setMensagemBruta(null);
    if (!f) { erro('Escolha o arquivo', tipo === 'balancete' ? 'Selecione o balancete em Excel antes de continuar.' : 'Selecione o relatório em Excel antes de importar.'); return; }
    setCarregando(true);
    try {
      const rows = await lerArquivo(f);
      if (tipo === 'balancete') await importarBalancete(rows);
      else if (tipo === 'entradas' || tipo === 'saidas') await importarNotas(tipo, rows);
      else await importarServicos(tipo, rows);
    } catch (err) {
      terminar();
      erro('Não deu para ler o arquivo', err instanceof Error ? err.message : '');
    }
  }

  async function importarBalancete(rows: c.Linhas) {
    // o normal ou o dinâmico (Vitor, 08/10/2026); do dinâmico, o saldo do último mês com movimento
    const lido = c.lerBalanceteDoArquivo(rows);
    const lista = c.ordenarBalancete(lido.contas);
    if (!lista.length) { terminar(); erro('Não achei contas nesse arquivo', 'Use o balancete do Alterdata: o normal (XLS Dados Arquivo, com o código da conta entre colchetes) ou o dinâmico (uma coluna por mês).'); return; }
    const doMes = lido.dinamico ? ' (balancete dinâmico, saldo de ' + lido.dinamico.mes.slice(5) + '/' + lido.dinamico.mes.slice(0, 4) + ')' : '';
    const v = c.verificarBalancete(e, lista);
    const concluir = (forcado: boolean) => {
      s.aplicar(x => c.importarBalancete(x, lista, new Date(), forcado ? v.problemas.map(p => p.replace(/<[^>]+>/g, '')).join(' ') : undefined));
      setReimportando(false); limparArquivo(); terminar();
      toast(lista.length + ' contas lidas' + doMes + '.');
    };
    if (!v.problemas.length) { concluir(false); return; }
    const ok = await modal<boolean>({
      icone: 'alert', titulo: 'Esse balancete parece ser de outra empresa',
      html: 'Confira se o arquivo é mesmo de <b>' + escapar(s.nome) + '</b>:<br><br>' + v.problemas.map(p => '• ' + p).join('<br>') +
        '<br><br>Importar o balancete de outra empresa desfaz a lógica do Cadastro (CFOP × conta) já configurado aqui.',
      botoes: [{ rotulo: 'Cancelar importação', valor: false, variante: 'btn-outline' }, { rotulo: 'Importar mesmo assim', valor: true, variante: 'btn-danger' }],
    });
    if (ok) { concluir(true); return; }
    terminar(); limparArquivo();
    toast('Importação cancelada — nada foi alterado.');
  }

  async function importarNotas(t: c.TipoNotaFiscal, rows: c.Linhas) {
    const lidas = c.lerNotas(rows);
    if (!lidas.length && doRobo.current) { terminar(); semNadaNoAlterdata(); return; }
    const sep = c.separarPorTipo(lidas, t);
    if (sep.todasForaDoTipo) {
      terminar();
      erro('Esse arquivo não parece ser de ' + NOME_TIPO[t], 'Todos os CFOPs dele são de ' + (t === 'entradas' ? 'saída (5, 6 e 7)' : 'entrada (1, 2 e 3)') + '. Confira se escolheu o arquivo certo.');
      return;
    }
    // só as do período da Tarefa (Vitor, 19/10/2026: "se eu colocar o período até 31/08, só importe até aquelas datas")
    const per = c.soDoPeriodo(sep.validas, mesesDaEtapa);
    if (!per.dentro.length && per.fora.length) {
      terminar();
      erro('Nenhuma nota do período', 'As ' + per.fora.length + ' notas do arquivo são de fora do período da Tarefa (' + rotuloDoPeriodo(mesesDaEtapa) + ').');
      return;
    }
    const novas = per.dentro;
    const qtdAntes = e[t].length;
    let modo: c.ModoImportacao = 'novas';
    if (qtdAntes) {
      const escolha = await modal<c.ModoImportacao | null>({
        icone: 'upload', titulo: 'Como importar as ' + NOME_TIPO[t] + '?',
        html: 'Já existem <b>' + qtdAntes + ' nota(s)</b> de ' + NOME_TIPO[t] + ' salva(s); o arquivo tem <b>' + novas.length + '</b>.<br><br>' +
          '<b>Importar apenas novas</b> — mantém o que já está salvo e só acrescenta as notas que ainda não existem (e corrige lançamento/nome das que mudaram).<br><br>' +
          '<b>Sobrepor o movimento</b> — exclui as ' + qtdAntes + ' nota(s) salva(s) e fica só com as do arquivo.',
        botoes: [{ rotulo: 'Cancelar', valor: null, variante: 'btn-outline' }, { rotulo: 'Sobrepor o movimento', valor: 'sobrepor', variante: 'btn-danger' }, { rotulo: 'Importar apenas novas', valor: 'novas', variante: 'btn-primary' }],
      });
      if (!escolha) { terminar(); toast('Importação cancelada — nada foi alterado.'); return; }
      modo = escolha;
    }
    const m = c.mesclarNotas(e[t], novas, modo);
    // a mescla é com o que está salvo agora: o que entrou enquanto a janela perguntava não se perde (28/12/2026)
    s.aplicar(x => { const n = c.mesclarNotas(x[t], novas, modo); return c.importarNotas(x, t, n.notas, n.adicionadas, modo, new Date()); });
    const textos: Mensagem['textos'] = [{
      texto: (modo === 'sobrepor' ? 'As ' + qtdAntes + ' nota(s) que estavam salvas foram substituídas'
        : m.semMudanca + ' já estavam aqui sem mudança' + (m.atualizadas ? ', ' + m.atualizadas + ' tiveram lançamento/nome corrigido' : '')) + '. Total salvo: ' + m.notas.length + '.',
    }];
    if (sep.foraDoTipo.length) {
      const cfops = sep.foraDoTipo.map(n => n.cfop).filter((x, i, l) => l.indexOf(x) === i).join(', ');
      textos.push({ texto: sep.foraDoTipo.length + ' nota(s) com CFOP de ' + (t === 'entradas' ? 'saída' : 'entrada') + ' ficaram de fora (' + cfops + ').', tom: 'aviso' });
    }
    if (per.fora.length) textos.push({ texto: per.fora.length + ' nota(s) de fora do período (' + rotuloDoPeriodo(mesesDaEtapa) + ') ficaram de fora.', tom: 'aviso' });
    avisarMesesSemNota(textos, m.notas);
    setMensagem({ tom: 'ok', titulo: modo === 'sobrepor' ? m.adicionadas + ' nota(s) importada(s) — movimento sobreposto' : m.adicionadas + ' nota(s) nova(s) salva(s)', textos });
    setReimportando(false); limparArquivo(); terminar();
  }

  async function importarServicos(t: c.TipoServico, rows: c.Linhas) {
    const cfgS = c.SV[t];
    let lido: { notas: c.NotaServico[]; canceladas: number };
    try {
      lido = c.lerServicos(rows, t);
    } catch (err) {
      terminar();
      if (err instanceof c.ErroTipoErrado) {
        const outro = c.SV[err.tipoCerto];
        erro('Esse arquivo não parece ser de ' + cfgS.rotulo.toLowerCase(), 'O relatório é de ' + outro.rotulo.toLowerCase() + ' (tem ' + outro.part + ', não ' + cfgS.part + '). Confira se escolheu o arquivo certo.');
        return;
      }
      throw err;
    }
    if (!lido.notas.length && doRobo.current) { terminar(); semNadaNoAlterdata(); return; }
    if (!lido.notas.length) { terminar(); erro('Não achei notas nesse arquivo', 'Confira se é o relatório de ISS com data, nome do participante e valor base.'); return; }
    // só as do período da Tarefa (19/10/2026)
    const perS = c.soDoPeriodo(lido.notas, mesesDaEtapa);
    if (!perS.dentro.length) { terminar(); erro('Nenhuma nota do período', 'As ' + perS.fora.length + ' notas do arquivo são de fora do período da Tarefa (' + rotuloDoPeriodo(mesesDaEtapa) + ').'); return; }
    lido = { ...lido, notas: perS.dentro };
    const existentes = e[cfgS.campo];
    const qtdAntes = existentes.length;
    let modo: c.ModoImportacao = 'novas';
    if (qtdAntes) {
      const nomeTipo = cfgS.rotulo.toLowerCase();
      const escolha = await modal<c.ModoImportacao | null>({
        icone: 'upload', titulo: 'Como importar os ' + nomeTipo + '?',
        html: 'Já existem <b>' + qtdAntes + ' nota(s)</b> de ' + nomeTipo + ' salva(s); o arquivo tem <b>' + lido.notas.length + '</b>.<br><br>' +
          '<b>Importar apenas novas</b> — mantém o que já está salvo e só acrescenta as notas que ainda não existem (e corrige o lançamento das que mudaram).<br><br>' +
          '<b>Sobrepor o movimento</b> — exclui as ' + qtdAntes + ' nota(s) salva(s) e fica só com as do arquivo.',
        botoes: [{ rotulo: 'Cancelar', valor: null, variante: 'btn-outline' }, { rotulo: 'Sobrepor o movimento', valor: 'sobrepor', variante: 'btn-danger' }, { rotulo: 'Importar apenas novas', valor: 'novas', variante: 'btn-primary' }],
      });
      if (!escolha) { terminar(); toast('Importação cancelada — nada foi alterado.'); return; }
      modo = escolha;
    }
    const m = c.mesclarServicos(existentes, lido.notas, modo);
    s.aplicar(x => { const n = c.mesclarServicos(x[cfgS.campo], lido.notas, modo); return c.importarServicos(x, t, n.notas, n.adicionadas, modo, new Date()); });
    const textos: Mensagem['textos'] = [{
      texto: (modo === 'sobrepor' ? 'As ' + qtdAntes + ' nota(s) que estavam salvas foram substituídas'
        : m.semMudanca + ' já estavam aqui sem mudança' + (m.atualizadas ? ', ' + m.atualizadas + ' tiveram lançamento corrigido' : '')) + '. Total salvo: ' + m.notas.length + '.',
    }];
    if (lido.canceladas) textos.push({ texto: lido.canceladas + ' nota(s) cancelada(s) ficaram de fora.' });
    if (m.repetidas) textos.push({ texto: m.repetidas + ' nota(s) repetida(s) com outro número (a mesma nota, do mesmo fornecedor, dia e valor) ficaram uma só.', tom: 'aviso' });
    if (perS.fora.length) textos.push({ texto: perS.fora.length + ' nota(s) de fora do período (' + rotuloDoPeriodo(mesesDaEtapa) + ') ficaram de fora.', tom: 'aviso' });
    avisarMesesSemNota(textos, m.notas);
    setMensagem({ tom: 'ok', titulo: modo === 'sobrepor' ? m.adicionadas + ' nota(s) importada(s) — movimento sobreposto' : m.adicionadas + ' nota(s) nova(s) salva(s)', textos });
    setReimportando(false); limparArquivo(); terminar();
  }

  // ---------- excluir ----------
  async function excluir() {
    setMensagemBruta(null);
    if (tipo === 'balancete') {
      if (!e.contas.length) { toast('Não há balancete lido para excluir.'); return; }
      const ok = await modal<boolean>({ icone: 'alert', titulo: 'Excluir o balancete?', html: 'As <b>' + e.contas.length + ' contas lidas</b> desta empresa serão excluídas.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }] });
      if (!ok) return;
      s.aplicar(x => c.apagarBalancete(x, new Date()));
      limparArquivo(); toast('Balancete excluído.');
      return;
    }
    if (tipo === 'entradas' || tipo === 'saidas') {
      const nome = NOME_TIPO[tipo];
      if (!e[tipo].length) { toast('Não há notas de ' + nome + ' para excluir.'); return; }
      const ok = await modal<boolean>({ icone: 'alert', titulo: 'Excluir as notas de ' + nome + '?', html: 'Todas as <b>' + e[tipo].length + ' notas de ' + nome + '</b> salvas desta empresa serão excluídas. O plano de contas continua.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }] });
      if (!ok) return;
      s.aplicar(x => c.apagarNotas(x, tipo, new Date()));
      limparArquivo(); toast('Notas excluídas.');
      return;
    }
    const cfgS = c.SV[tipo];
    const lista = e[cfgS.campo];
    if (!lista.length) { toast('Não há notas de ' + cfgS.rotulo.toLowerCase() + ' para excluir.'); return; }
    const ok = await modal<boolean>({ icone: 'alert', titulo: 'Excluir as notas de ' + cfgS.rotulo.toLowerCase() + '?', html: 'Todas as <b>' + lista.length + ' notas</b> de ' + cfgS.rotulo.toLowerCase() + ' salvas desta empresa serão excluídas. O cadastro de contas continua.',
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }] });
    if (!ok) return;
    s.aplicar(x => c.apagarServicos(x, tipo, new Date()));
    limparArquivo(); toast('Notas excluídas.');
  }

  // ---------- Reimportar (no topo): traz a caixa de volta e já abre a escolha de arquivo ----------
  // quem tem o robô no PC vê o botão dele primeiro, sem o seletor abrir por cima (Vitor, 07/12/2026)
  function alternarReimportar() {
    setReimportando(r => {
      if (!r && !robo.disponivel) setAbrirArquivo(x => x + 1);
      return !r;
    });
  }

  // ---------- sem movimento no período (as notas) ----------
  const nomeDoTipo = tipoNotas ? CONFIG[tipoNotas].titulo.replace(/^Importar /, '') : tipo === 'balancete' ? 'o balancete' : '';
  function marcarSemMovimento(sem: boolean) {
    if (!tipoNotas || !mesesDaEtapa) return;
    s.aplicar(x => c.marcarSemNotas(x, tipoNotas, mesesDaEtapa, sem));
    setMensagemBruta(null); limparArquivo();
    toast(sem ? 'Marcado: sem ' + nomeDoTipo + ' em ' + rotuloDoPeriodo(mesesDaEtapa) + '.' : 'Desmarcado: importe as ' + nomeDoTipo + ' do período.');
  }
  /** um mês do período sem nenhuma nota de verdade (Vitor, 05/11/2026): sai do aviso do mês faltando */
  function marcarMesSemNota(mes: string, sem: boolean) {
    if (!tipoNotas) return;
    s.aplicar(x => c.marcarMesSemNotas(x, tipoNotas, mes, sem));
    toast(sem ? 'Marcado: sem ' + nomeDoTipo + ' em ' + rotuloMes(mes) + '.' : 'Desmarcado: ' + rotuloMes(mes) + ' volta a pedir as ' + nomeDoTipo + '.');
  }

  // ---------- Apagar ao sair (balancete) ----------
  const autoLimpar = e.autoLimparBalancete !== false;
  function definirAutoLimpar(ligado: boolean) {
    s.aplicar(x => c.definirAutoLimpar(x, ligado));
    toast(ligado ? 'Ligado: o balancete desta empresa será excluído ao sair.' : 'Desligado: o balancete desta empresa não será mais excluído ao sair.');
  }

  // ---------- o que foi importado ----------
  const plano = tipo === 'balancete' ? montarPlano(e.contas, filtroGrupos) : null;
  const notas = tipo === 'entradas' || tipo === 'saidas' ? resumoNotas(e[tipo]) : null;
  // o mês do período sem nenhuma nota no que está guardado: o aviso fica na tela até reimportar (ou marcar sem movimento)
  const guardadas: readonly { comp: string }[] = tipo === 'entradas' || tipo === 'saidas' ? e[tipo] : tipo === 'tomados' || tipo === 'prestados' ? e[c.SV[tipo].campo] : [];
  const semNotaNoGuardado = ja && tipoNotas ? c.mesesSemNotas(guardadas, mesesDaEtapa) : [];
  const mesDaTela = (m: string) => ({ valor: m, rotulo: rotuloMes(m) });
  // os que faltam (o aviso, com o marcar sem movimento de cada um) e os já marcados (o aviso verde, com o desfazer)
  const mesesSemNota = semNotaNoGuardado.filter(m => !marcadosSemNota.includes(m)).map(mesDaTela);
  const mesesMarcadosSemNota = semNotaNoGuardado.filter(m => marcadosSemNota.includes(m)).map(mesDaTela);
  const servicos = tipo === 'tomados' || tipo === 'prestados' ? resumoServicos(e[c.SV[tipo].campo], tipo) : null;

  // o robô do servidor puxa a planilha no Alterdata Fiscal e ela entra pela mesma importação (16/11/2026)
  const robo = useNotasDoRobo({ tipo, codigo: codigoDaTarefa ?? s.codigo, empresa: s.nome, meses: mesesDaEtapa, importar: importarDoRobo });

  return {
    robo,
    cfg, ja, mostrarCaixa, reimportando, alternarReimportar, abrirArquivo,
    arquivo, setArquivo, carregando, importar, excluir,
    mensagem, seqMensagem, fecharMensagem,
    boasVindas: tipo === 'balancete' && e.avisoBalPendente === true, autoLimpar, definirAutoLimpar, alternarAutoLimpar: () => definirAutoLimpar(!autoLimpar),
    plano, alternarGrupo: (g: c.Grupo) => setFiltroGrupos(f => (f.indexOf(g) > -1 ? f.filter(x => x !== g) : f.concat(g))),
    notas, servicos,
    podeMarcarSemMovimento: !!tipoNotas && !ja, semMovimento, nomeDoTipo, periodo: rotuloDoPeriodo(mesesDaEtapa), mesesSemNota, mesesMarcadosSemNota,
    marcarSemMovimento: () => marcarSemMovimento(true), desfazerSemMovimento: () => marcarSemMovimento(false),
    marcarMesSemMovimento: (mes: string) => marcarMesSemNota(mes, true), desfazerMesSemMovimento: (mes: string) => marcarMesSemNota(mes, false),
  };
}

function montarPlano(contas: c.Conta[], filtro: c.Grupo[]) {
  if (!contas.length) return null;
  const porGrupo: Partial<Record<c.Grupo, c.Conta[]>> = {};
  for (const a of contas) { const g = a.grupo || 'Outros'; (porGrupo[g] = porGrupo[g] || []).push(a); }
  const ordem = c.GRUPOS_ORDEM.filter(g => porGrupo[g]?.length);
  const mostrar = filtro.length ? ordem.filter(g => filtro.indexOf(g) > -1) : ordem;
  return {
    resumo: ordem.map(g => ({ grupo: g, qtd: (porGrupo[g] as c.Conta[]).length, ativo: filtro.indexOf(g) > -1 })),
    grupos: mostrar.map(g => ({
      grupo: g,
      contas: (porGrupo[g] as c.Conta[]).slice().sort((a, b) => (!!a.sintetica !== !!b.sintetica ? (a.sintetica ? -1 : 1) : a.nome.localeCompare(b.nome, 'pt-BR'))),
    })),
    comTitulo: mostrar.length > 1,
  };
}

export const LIMITE_LINHAS = 400;

function resumoNotas(todas: c.Nota[]) {
  if (!todas.length) return null;
  const datas = todas.map(n => n.data).filter(Boolean).sort((a, b) => formatos.dataOrdem(a) - formatos.dataOrdem(b));
  return { qtd: todas.length, total: todas.reduce((s, n) => s + n.valor, 0), periodo: datas.length ? datas[0] + ' a ' + datas[datas.length - 1] : '—', linhas: todas.slice(0, LIMITE_LINHAS) };
}

function resumoServicos(todas: c.NotaServico[], tipo: c.TipoServico) {
  if (!todas.length) return null;
  const cfg = c.SV[tipo];
  const parts: Record<string, 1> = {};
  let total = 0;
  for (const n of todas) { total += n.valor; parts[formatos.nomeNorm(n.nome)] = 1; }
  const datas = todas.map(n => n.data).sort((a, b) => formatos.dataOrdem(a) - formatos.dataOrdem(b));
  return {
    qtd: todas.length, total, rotValor: cfg.rotValor, qtdParticipantes: Object.keys(parts).length, rotParticipantes: formatos.capital(cfg.parts),
    rotParticipante: formatos.capital(cfg.part), comIss: todas.some(n => n.iss != null), periodo: datas[0] + ' a ' + datas[datas.length - 1], linhas: todas.slice(0, LIMITE_LINHAS),
  };
}

function escapar(t: string): string {
  return t.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch] as string));
}
