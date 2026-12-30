// ViewModel da tarefa aberta na Central (a nova e a que já existe; 28/10/2026, o cadastro de tarefas do Toriba): as abas
// Tarefa (o título, a descrição, o cliente vinculado, o "Delegar para", a prioridade, o prazo, o status, as datas e os
// anexos), Parecer (os comentários) e Histórico (a linha do tempo das mudanças). Salvar grava e volta para a lista;
// Cancelar volta sem gravar (pergunta se mudou algo); Excluir só para quem criou (ou o admin). Na tarefa que já existe os
// anexos sobem e saem na hora; na nova, ficam esperando o Salvar.
import { empresas as emp, entregas, robos, tarefas, usuarios } from '@nads/core';
import { baixarBytes, useRetorno } from '@nads/ui';
import type { PreviaAberta } from './partes/PreviaDoAnexo';
import { useEffect, useMemo, useState } from 'react';
import { abrirWhatsapp, numerosDaTarefaDoZap } from '../../../../comum/abrirWhatsapp';
import { useNovidade } from '../../../../comum/novidades';
import { useConcluirComPergunta } from './useConcluirComPergunta';
import { ehDiretor, caminhoDoExecutor } from '../../casca/navegacao';
import { useOperador } from '../../casca/operador';
import { useAcesso, useEntregasDeDocumentos, useRepo, useTarefasDelegadas } from '../../dados/repo';
import { bytesDoAnexo, encolherAnexo } from '../../dados/encolherAnexo';
import { tamanhoDoArquivo, type ArquivoParaAnexar } from '../../dados/tarefasDelegadas';
import { useEmpresasPermitidas } from '../empresas/andamento';
import { criarAProxima } from '../inicio/useRecorrentes';
import { useChaveDoWhatsapp } from '../suporte/useClientesNoWhatsapp';
import { useAgoraDoExpediente } from './useAgoraDoExpediente';
import { ALVO_RASCUNHO, apagarRascunho, guardarRascunho, rascunhoGuardado } from './rascunhosDaTarefa';

const d = tarefas.delegadas;
type Rascunho = tarefas.delegadas.Rascunho;
type TipoDaEntrega = (typeof entregas.TIPOS_DA_ENTREGA_DA_TAREFA)[number]['valor'];
export type AbaDaTarefa = 'tarefa' | 'parecer' | 'historico';

const quando = (iso: string) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const tipoDoArquivo = (ext: string) =>
  (ext === 'pdf' ? 'application/pdf' : ext === 'txt' ? 'text/plain' : ext === 'webp' ? 'image/webp' : 'application/octet-stream');
const tipoDaImagem = (ext: string) => 'image/' + (ext === 'jpg' ? 'jpeg' : ext);

/** O print de exemplo do ⚡ Dados de teste (um comprovante desenhado na hora; nada vai para o banco). */
export async function printDeExemplo(): Promise<File> {
  const tela = new OffscreenCanvas(520, 180);
  const c = tela.getContext('2d');
  if (c) {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, tela.width, tela.height);
    c.fillStyle = '#1f2328'; c.font = 'bold 20px sans-serif'; c.fillText('Comprovante de pagamento (EXEMPLO)', 24, 56);
    c.font = '16px sans-serif'; c.fillText('Boleto · R$ 1.234,56 · vencimento 20/11/2026', 24, 100); c.fillText('Pago em 16/11/2026', 24, 132);
  }
  const blob = await tela.convertToBlob({ type: 'image/png' });
  return new File([blob], 'image.png', { type: 'image/png' });
}

/** O PDF de teste do ⚡ Dados de teste (uma página com o texto EXEMPLO; nada vai para o banco). */
export function pdfDeExemplo(): File {
  const conteudo = 'BT /F1 24 Tf 72 720 Td (Documento de teste - EXEMPLO) Tj ET';
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    '<< /Length ' + conteudo.length + ' >>\nstream\n' + conteudo + '\nendstream',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const pos: number[] = [];
  objs.forEach((o, i) => { pos.push(pdf.length); pdf += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const xref = pdf.length;
  pdf += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + pos.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')
    + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
  return new File([pdf], 'documento-de-teste.pdf', { type: 'application/pdf' });
}

/** A planilha de teste do ⚡ Dados de teste (um CSV que o Excel abre; nada vai para o banco). */
export const planilhaDeExemplo = (): File =>
  new File(['Conta;Descrição;Valor\n11101;Caixa (EXEMPLO);1.234,56\n21403;Fornecedores (EXEMPLO);789,00\n'], 'planilha-de-teste.csv', { type: 'text/csv' });

/** Lê os arquivos escolhidos, já encolhidos para gastar o mínimo no banco (a imagem em WebP, o resto em gzip). */
const lerArquivos = (fs: File[]): Promise<ArquivoParaAnexar[]> => Promise.all(fs.map(encolherAnexo));

/**
 * alvo: o id da tarefa ou 'nova'. voltar: para a lista. criada: depois de criar (paraMim: a tarefa ficou com quem criou).
 * novo: a janela do Início novo (os documentos com o fluxo de enviar, conferir e contestar; 13/11/2026).
 */
export function useTarefaAberta(alvo: string, voltar: () => void, criada: (paraMim: boolean) => void, novo = false) {
  const repo = useTarefasDelegadas();
  const acesso = useAcesso();
  const { operador } = useOperador();
  const zap = useChaveDoWhatsapp();
  const admin = !!operador?.admin;
  const { toast, modal } = useRetorno();
  const concluirComPergunta = useConcluirComPergunta();
  const eu = repo.eu();
  const uid = eu?.uid || '';
  // 'documentos': a nova já como pedido de documentos (o botão Delegar documentos do Início; 12/11/2026)
  const pedido = alvo === 'documentos';
  // o cliente vinculado: só as empresas da pessoa (29/10/2026). No Delegar documentos, todas (16/11/2026: "pode liberar
  // todas as empresas para o usuario selecionar"; no Fiscal sem nenhuma empresa marcada a lista vinha vazia e não dava
  // para enviar nem requerer). O filtro do Fiscal continua nas outras escolhas de empresa.
  const todasAsEmpresas = useRepo().listarEmpresas();
  const permitidas = useEmpresasPermitidas().filtrar(todasAsEmpresas);
  const empresas = pedido ? todasAsEmpresas : permitidas;
  // o rascunho guardado (04/12/2026, "deixa um botão de salvar, que vira rascunho"): abre como a nova, com o que estava escrito
  const rascunhoId = alvo.startsWith(ALVO_RASCUNHO) ? alvo.slice(ALVO_RASCUNHO.length) : '';
  const [daRascunho] = useState(() => (rascunhoId ? rascunhoGuardado(uid, rascunhoId) : null));
  const ehNova = alvo === 'nova' || pedido || !!rascunhoId;
  const { carregadas, tarefas: todas } = repo.lista();
  const tarefa = ehNova ? null : todas.find(t => t.id === alvo) || null;
  const relogio = useAgoraDoExpediente();
  // o Visualizado (12/11/2026): a primeira vez que quem recebeu abre a tarefa, a hora vai ao banco (sem a regra no ar, fica sem)
  const marcar = !!tarefa && d.marcaVisualizada(tarefa, uid);
  useEffect(() => {
    if (marcar && tarefa) repo.marcarVisualizada(tarefa.id).catch(() => { /* sem rede ou sem a regra: tenta na próxima vez que abrir */ });
  }, [marcar, tarefa?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // o rascunho começa da tarefa (ou vazio); o prazo fica no texto do CampoData (dd/mm/aaaa) até salvar
  const [inicial, setInicial] = useState<Rascunho>(() => (tarefa ? d.rascunhoDe(tarefa) : pedido ? { ...d.rascunhoVazio(null), titulo: d.TITULO_DO_PEDIDO, tipo: 'documentos' } : daRascunho ? daRascunho.r : d.rascunhoVazio(null)));
  const [r, setR] = useState<Rascunho>(inicial);
  const [prazoTexto, setPrazoTexto] = useState(() => daRascunho?.prazoTexto ?? d.prazoParaTela(inicial.prazo));
  const [aba, setAba] = useState<AbaDaTarefa>('tarefa');
  const [pendentes, setPendentes] = useState<ArquivoParaAnexar[]>([]);
  // o print colado nos Detalhes (a novidade 'colar-print', 16/11/2026): na nova, a miniatura embaixo do campo no lugar da
  // linha da lista de anexos; o arquivo é um anexo como os outros (as mesmas partes no banco, sem campo novo)
  const colarPrint = useNovidade('colar-print');
  const prints = useMemo(() => (colarPrint && ehNova
    ? pendentes.flatMap((a, i) => (d.ehPrintColado(a.nome) ? [{ id: 'p' + i, nome: a.nome, bytes: a.bytes, tipo: tipoDaImagem(d.extensaoDe(a.nome)) }] : []))
    : []), [colarPrint, ehNova, pendentes]);
  // os links da tarefa nova esperam o Criar, como os anexos (o Início novo; 13/11/2026)
  /** o anexo aberto só para ver (a planilha ou o PDF; 10/12/2026) e o que está abrindo */
  const [previa, setPrevia] = useState<(PreviaAberta & { id: string }) | null>(null);
  const [abrindoPrevia, setAbrindoPrevia] = useState('');
  const [linksPendentes, setLinksPendentes] = useState<string[]>(daRascunho?.links || []);
  const [parecer, setParecer] = useState('');
  const [ocupado, setOcupado] = useState<'' | 'salvar' | 'excluir' | 'anexar' | 'parecer' | 'cobranca' | 'zip'>('');
  // Iniciar, Pausar, Concluir e os botões de documentos travam enquanto gravam; separado do `ocupado`, que o contestar usa no meio
  const [agindo, setAgindo] = useState(false);
  // a resposta à cobrança, escrita na janela (13/11/2026)
  const [resposta, setResposta] = useState('');
  const [erro, setErro] = useState('');
  // o toggle Delegar (09/11/2026: "caso esteja off, não é para a tarefa ser delegada, é para o próprio usuário"): enquanto a
  // pessoa não mexe, segue a tarefa (de outra pessoa = ligado; a nova e a dela mesma = desligado)
  // (o pedido de documentos já abre delegando: é para outra pessoa anexar)
  const [delegarEscolhido, setDelegarEscolhido] = useState<boolean | null>(pedido ? true : daRascunho ? daRascunho.delegar : null);
  // a tarefa recorrente (Vitor, 18/11/2026: "ao criar a tarefa, colocar ela recorrente, se cair em um dia nao util, colocar no
  // proximo dia util"): só na nova (para todos desde 18/11/2026)
  const dev = true;
  const [repete, setRepete] = useState<tarefas.recorrencia.Repeticao | ''>(daRascunho?.repete || '');
  // quantas vezes ('' = sem fim; 18/11/2026: "as vezes a pessoa so quer colocar 12 meses ou 3 meses")
  const [vezes, setVezes] = useState(daRascunho?.vezes || '');
  // delegar documentos no Início novo (13/11/2026): pedir ou enviar, o cliente obrigatório e uma ou mais pessoas (uma tarefa
  // para cada); a janela antiga não escolhe o modo e segue como era
  const [modoDocs, setModoDocs] = useState<tarefas.delegadas.ModoDosDocumentos | null>(null);
  const [pessoasDocs, setPessoasDocs] = useState<string[]>([]);
  // o ⚡ preencheu com o exemplo: o Criar não grava nada (modo desenvolvedor)
  const [deTeste, setDeTeste] = useState(false);
  // a Entrega (a novidade 'entrega-do-office-boy', 16/11/2026): a nova delegada ao office boy ganha a parada na Rota
  // (30/11/2026: antes ia para Entregas › Solicitações em vez de virar tarefa); null = a caixinha desmarcada
  const entregaLigada = useNovidade('entrega-do-office-boy');
  const repoDasEntregas = useEntregasDeDocumentos();
  const [tipoDaEntrega, setTipoDaEntrega] = useState<TipoDaEntrega | null>(daRascunho?.tipoDaEntrega || null);

  // a Tarefa em conjunto (a novidade 'tarefa-em-conjunto', 08/12/2026): quem criou marca quem mais vê a tarefa. Enquanto não mexe
  // na caixinha, segue a tarefa; desmarcar e marcar de novo não perde as escolhas. Fora dela, os documentos (têm o fluxo deles) e
  // a etapa delegada (lá "em conjunto" é dividir as etapas da empresa)
  const conjuntoLigado = useNovidade('tarefa-em-conjunto');
  const soMarcaLigado = useNovidade('recebe-so-marca');
  const conjuntoMexe = useNovidade('conjunto-mexe');
  const varios = useNovidade('cliente-digitado');
  const participanteMarca = useNovidade('participante-marca');
  // toda tarefa com prazo e o Adicionar lembrete (a novidade 'lembrete-do-prazo', só no dev; Vitor, 10/12/2026: "Toda tarefa tem um
  // prazo... coloque um botao de adicionar lembrete, que vai aparecer em notificacoes")
  const lembreteLigado = useNovidade('lembrete-do-prazo');
  const podeConjunto = conjuntoLigado && !pedido && !(tarefa && (d.pedeDocumentos(tarefa) || tarefa.etapaDelegada));
  const [conjuntoEscolhido, setConjuntoEscolhido] = useState<boolean | null>(null);
  const emConjunto = podeConjunto && (conjuntoEscolhido ?? !!r.participantes?.length);

  // a tarefa que chega do banco depois de aberta (a lista ainda carregava, ou outra pessoa mudou; 29/10/2026: "não salva
  // nada"): o formulário acompanha o banco nos campos que a pessoa não mexeu, e o que ela mudou fica por cima (30/10/2026:
  // antes ele parava de acompanhar no primeiro toque e o Salvar regravava tudo, desfazendo o status e o responsável que
  // outra pessoa tinha mudado nesse meio-tempo)
  const [base, setBase] = useState(tarefa?.atualizadaEm ?? '');
  if (tarefa && tarefa.atualizadaEm !== base) {
    setBase(tarefa.atualizadaEm);
    const minhas = d.mudancasDoRascunho(inicial, { ...r, prazo: d.prazoDaTela(prazoTexto) ?? r.prazo });
    const novo = d.rascunhoDe(tarefa);
    setInicial(novo);
    // a descrição mudada dos dois lados junta item a item (30/12/2026: o check de quem faz se perdia no Salvar)
    setR({ ...novo, ...d.comDescricaoJunta(tarefa, minhas, inicial.descricao) });
    // o prazo que a pessoa escreveu fica (mesmo pela metade); sem mexer, vem o do banco
    if (prazoTexto === d.prazoParaTela(inicial.prazo)) setPrazoTexto(d.prazoParaTela(novo.prazo));
  }

  const mudar = (p: Partial<Rascunho>) => { setR(x => ({ ...x, ...p })); setErro(''); };
  const prazo = d.prazoDaTela(prazoTexto);
  const delegar = delegarEscolhido ?? (!!r.responsavel && r.responsavel.uid !== uid);
  // repetindo, o prazo vai para o próximo dia útil e a recorrência guarda a data escolhida (a âncora)
  const recorrente = dev && ehNova && !pedido && !!repete && !!prazo;
  const recorrencia = recorrente ? tarefas.recorrencia.novaRecorrencia(repete as tarefas.recorrencia.Repeticao, prazo as string, Number(vezes) || undefined) : null;
  const prazoUtil = recorrencia ? tarefas.recorrencia.proximoDiaUtil(prazo as string) : null;
  const final: Rascunho = {
    ...r, prazo: prazoUtil ?? prazo ?? r.prazo, responsavel: delegar || !eu ? r.responsavel : { uid: eu.uid, nome: eu.nome },
    // a nova que vai para outra pessoa nasce pendente: quem recebe é que inicia
    status: ehNova && delegar ? 'pendente' : r.status,
    ...(recorrencia ? { recorrencia } : {}),
    participantes: podeConjunto ? (emConjunto ? r.participantes || [] : []) : ehNova ? undefined : r.participantes,
  };
  const criador = tarefa?.criadaPor ?? eu;
  // quem conta como marcado (além de quem criou e de quem faz, que já veem)
  const marcados = d.participantesLimpos(final.participantes || [], criador?.uid || '', final.responsavel?.uid || '');
  // a Entrega só aparece na nova (não a de documentos) delegada a quem é office boy; marcada, o Criar põe também a parada na Rota
  const papeisDe = (u: string) => acesso.equipe().lista.find(x => x.uid === u)?.papeis || [];
  const podeEntrega = entregaLigada && ehNova && !pedido && delegar && !!r.responsavel && entregas.ehOfficeBoy(papeisDe(r.responsavel.uid));
  const emEntrega = podeEntrega && tipoDaEntrega !== null;
  const tarefaParaEntrega = { titulo: final.titulo, descricao: final.descricao, clientes: final.clientes, prioridade: final.prioridade, prazo: final.prazo, prazoHora: final.prazoHora };
  // o que a pessoa mudou desde que abriu: é só isso que o Salvar grava
  const mudancas = ehNova ? {} : d.mudancasDoRascunho(inicial, final);
  const mudou = ehNova
    ? !!(r.titulo.trim() !== inicial.titulo || r.descricao.trim() || r.clientes.length || r.responsavel || emConjunto || prazoTexto || r.prazoHora || pendentes.length || r.prioridade !== 'normal' || r.status !== 'pendente' || linksPendentes.join('\n') !== (daRascunho?.links || []).join('\n') || !!modoDocs || pessoasDocs.length)
    : !!tarefa && (Object.keys(mudancas).length > 0 || prazo === null);
  // quem criou incluiu na tarefa em conjunto: mexe nela (a novidade 'conjunto-mexe'; Vitor, 16/12/2026)
  const incluido = conjuntoMexe && !!tarefa && d.soVe(tarefa, uid);
  const podeMudar = ehNova || (!!tarefa && d.podeMudar(tarefa, uid)) || incluido;
  // os Detalhes da concluída ficam só para ler, para todos (16/11/2026)
  // quem recebe só marca o check e anexa (a novidade 'recebe-so-marca', só no dev; Vitor, 10/12/2026: "quem recebe a tarefa, so marca o
  // check onde tem o nome (se caso for compartilhada) e so pode marcar check e anexar arquivo, ele nao pode de maneira alguma editar
  // essa tarefa"): o nome, a descrição e os anexos dos outros ficam só para ler
  const recebeSoMarca = soMarcaLigado && !!tarefa && tarefa.criadaPor.uid !== uid && !incluido;
  const podeMudarDetalhes = podeMudar && !(tarefa && d.detalhesTravados(tarefa)) && !recebeSoMarca;
  // a etapa delegada a esta pessoa (Vitor, 10/11/2026): abre só ela, com o resto da empresa bloqueado
  // a tarefa que o robô abriu a pedido do cliente pelo WhatsApp (19/12/2026): o número vem na descrição, "(38) 99999-8888";
  // com o novo pedido de outra pessoa da empresa, um botão para cada número, o do pedido mais novo primeiro
  const numerosDoZap = tarefa && tarefa.id.startsWith('whatsapp-') && tarefa.criadaPor.uid === 'robo' ? numerosDaTarefaDoZap(tarefa.descricao) : [];
  const empresaDoZap = tarefa?.clientes[0];
  const caminhoDaEtapa = tarefa?.etapaDelegada && tarefa.responsavel.uid === uid && tarefa.status !== 'cancelada' ? caminhoDoExecutor(tarefa.etapaDelegada.rota, tarefa.etapaDelegada.periodo) + '?delegada=' + tarefa.id : null;

  // a equipe ativa no "Delegar para" (quem já é o responsável fica, mesmo desativado)
  // com a foto de perfil (a do Entregas, usuarios.fotoPerfil) e as iniciais para quem não tem (28/10/2026: "a escolha tem
  // que ser um dropdown com foto de perfil")
  const docs = acesso.equipe().docs;
  const pessoa = (u: { uid: string; nome: string }) => ({ uid: u.uid, nome: u.nome, voce: u.uid === uid, foto: String(docs[u.uid]?.fotoPerfil || '') || null, iniciais: usuarios.iniciais(u.nome) });
  // as contas reservadas (Fiscal Xereta, Contábil Curioso) só aparecem para o Diretor e o admin (Vitor, 09/11/2026)
  const equipe = acesso.equipe().lista.filter(u => (u.ativo && (ehDiretor(operador) || !usuarios.ehContaReservada(u.email) || u.uid === uid)) || u.uid === r.responsavel?.uid).map(pessoa);
  if (r.responsavel && !equipe.some(p => p.uid === r.responsavel?.uid)) equipe.unshift(pessoa(r.responsavel));

  /** a descrição de partida de quem mexe num item só e grava na hora: a de quando abriu, com esse item como está na tela */
  const partidaDoItem = (i: number, naTela: tarefas.checklist.ItemDoChecklist) => {
    const { texto, itens } = tarefas.checklist.separar(inicial.descricao);
    const nome = tarefas.checklist.nomeNoHistorico;
    return itens[i] && nome(itens[i].texto) === nome(naTela.texto) ? tarefas.checklist.juntar(texto, itens.map((x, k) => (k === i ? naTela : x))) : r.descricao;
  };

  const mesmaEmpresa = (a: { codigo: number | null; nome: string }, b: { codigo: number | null; nome: string }) => a.codigo === b.codigo && a.nome === b.nome;

  // o parecer escrito e ainda não gravado (29/10/2026: "o parecer não fica gravado"): quem escrevia e clicava em Salvar,
  // no ‹ Voltar ou fechava a Central perdia o texto sem aviso; agora o Salvar grava junto e o sair pergunta
  const parecerEscrito = !ehNova && !!tarefa && podeMudar && !!parecer.trim();

  /** grava o parecer escrito; false = não gravou (o motivo já foi para o toast) */
  async function gravarParecer(): Promise<boolean> {
    if (!tarefa) return false;
    const problema = d.problemaDoParecer(parecer, tarefa);
    if (problema) { toast(problema); return false; }
    setOcupado('parecer');
    try { await repo.comentar(tarefa.id, parecer); setParecer(''); return true; } catch (e) { toast('Não salvei o parecer: ' + (e instanceof Error ? e.message : String(e))); return false; } finally { setOcupado(''); }
  }

  /** o sino (13/11/2026): quem delegou cobra uma atualização; quem faz responde */
  async function cobrar() {
    if (!tarefa) return;
    setOcupado('cobranca');
    try { await repo.cobrar(tarefa.id, ''); toast('Cobrança enviada para ' + tarefa.responsavel.nome + '.'); } catch (e) { toast('Não cobrei: ' + (e instanceof Error ? e.message : String(e))); } finally { setOcupado(''); }
  }
  async function responderCobranca() {
    if (!tarefa) return;
    const problema = d.problemaDaResposta(tarefa, uid, resposta);
    if (problema) { toast(problema); return; }
    setOcupado('cobranca');
    try { await repo.responderCobranca(tarefa.id, resposta); setResposta(''); toast('Resposta enviada para ' + tarefa.criadaPor.nome + '.'); } catch (e) { toast('Não respondi: ' + (e instanceof Error ? e.message : String(e))); } finally { setOcupado(''); }
  }

  /** quem cobrou dá o ok na resposta (a novidade 'ok-na-resposta'; 24/11/2026): quem respondeu fica sabendo */
  const okNaResposta = useNovidade('ok-na-resposta');
  async function darOk() {
    if (!tarefa) return;
    setOcupado('cobranca');
    try { await repo.darOk(tarefa.id); toast(tarefa.responsavel.nome + ' vai ver que você deu ok.'); } catch (e) { toast('Não dei o ok: ' + (e instanceof Error ? e.message : String(e))); } finally { setOcupado(''); }
  }

  /** pergunta antes de largar o que mudou (e o parecer escrito); sem mudança, segue direto */
  async function largar(depois: () => void) {
    if (parecerEscrito && !mudou) {
      const r = await modal<'' | 'descartar' | 'gravar'>({ icone: 'alert', titulo: 'Enviar a mensagem?', texto: 'O que você escreveu ainda não foi enviado.',
        botoes: [{ rotulo: 'Continuar editando', valor: '', variante: 'btn-outline' }, { rotulo: 'Descartar', valor: 'descartar', variante: 'btn-outline' },
          { rotulo: 'Enviar', valor: 'gravar', variante: 'btn-primary' }] });
      if (!r || (r === 'gravar' && !(await gravarParecer()))) return;
    } else if ((mudou || parecerEscrito) && podeMudar) {
      const ok = await modal({ icone: 'alert', titulo: 'Descartar as mudanças?', texto: parecerEscrito ? 'O que você mudou nesta tarefa e o parecer não foram salvos.' : 'O que você mudou nesta tarefa não foi salvo.',
        botoes: [{ rotulo: 'Continuar editando', valor: false, variante: 'btn-outline' }, { rotulo: 'Descartar', valor: true, variante: 'btn-primary' }] });
      if (!ok) return;
    }
    depois();
  }

  return {
    caminhoDaEtapa,
    /** abrir a conversa do cliente no WhatsApp do nads, uma por número de quem pediu ([] = sem o botão). Fecha a tarefa antes (perguntando se mudou), senão a
     *  janela do WhatsApp abre escondida atrás dela (19/12/2026) */
    conversasNoZap: zap.podeIniciar && zap.ligado ? numerosDoZap.map(numero => ({
      numero, formatado: robos.numeroFormatado(numero),
      abrir: () => { void largar(() => { voltar(); abrirWhatsapp(numero, { empresa: empresaDoZap?.nome || '', codigo: empresaDoZap?.codigo == null ? '' : String(empresaDoZap.codigo) }); }); },
    })) : [],
    carregando: !ehNova && !carregadas,
    /** a tarefa saiu da lista da pessoa (apagada, ou delegada para outra pessoa por quem criou) */
    sumiu: !ehNova && carregadas && !tarefa,
    ehNova,
    numero: tarefa?.numero || null,
    // nos intervalos (11:05–13:00 e 18:05–07:00) a em andamento aparece Pausada, e volta sozinha (12/11/2026)
    status: tarefa ? { rotulo: d.rotuloNoHorario(tarefa, relogio), tom: d.tomDoStatus(d.situacaoNoHorario(tarefa, relogio).status) } : null,
    podeMudar,
    podeExcluir: !!tarefa && d.podeExcluir(tarefa, uid, admin),
    aba, setAba,
    abas: [
      { valor: 'tarefa' as const, rotulo: 'Tarefa' },
      { valor: 'parecer' as const, rotulo: 'Parecer' + (tarefa?.pareceres.length ? ' (' + tarefa.pareceres.length + ')' : '') },
      { valor: 'historico' as const, rotulo: 'Histórico' },
    ],
    erro,

    // ---- a aba Tarefa
    rascunho: r,
    setTitulo: (titulo: string) => mudar({ titulo }),
    /** os Detalhes: na concluída, só para ler (nem quem criou muda; 16/11/2026) */
    podeMudarDetalhes,
    /** quem recebe (não criou): não muda o nome, a descrição nem tira anexo; só marca o check e anexa */
    recebeSoMarca,
    /** o item do checklist que quem recebe pode marcar: na tarefa em conjunto, só o que tem o nome dele (o sem nome, quem faz) */
    podeMarcarItem: (it: { quem?: string }) => recebeSoMarca && !!tarefa && !d.detalhesTravados(tarefa)
      && (tarefa.responsavel.uid === uid || (participanteMarca && d.soVe(tarefa, uid)))
      && (!tarefa.participantes?.length ? tarefa.responsavel.uid === uid : it.quem ? it.quem === uid : tarefa.responsavel.uid === uid),
    /** marca ou desmarca o item i e grava na hora (sem o Salvar) */
    async marcarItem(i: number, feito: boolean) {
      if (!tarefa) return;
      const { texto, itens } = tarefas.checklist.separar(r.descricao);
      if (!itens[i]) return;
      const descricao = tarefas.checklist.juntar(texto, itens.map((x, k) => (k === i ? { ...x, feito } : x)));
      setR(x => ({ ...x, descricao }));
      try { await repo.salvar(tarefa.id, { descricao }, partidaDoItem(i, itens[i])); }
      catch (e) { setR(x => ({ ...x, descricao: r.descricao })); setErro('Não marquei: ' + (e instanceof Error ? e.message : String(e))); }
    },
    /** a observação da conta por quem recebe (a dele; a novidade 'observacao-por-pessoa'): grava na hora, sem o Salvar */
    async observarItem(i: number, textoDoItem: string) {
      if (!tarefa) return;
      const { texto, itens } = tarefas.checklist.separar(r.descricao);
      if (!itens[i]) return;
      const descricao = tarefas.checklist.juntar(texto, itens.map((x, k) => (k === i ? { ...x, texto: textoDoItem } : x)));
      if (descricao.length > d.MAIOR_DESCRICAO) { setErro('A observação não cabe na tarefa: encurte um pouco.'); return; }
      setR(x => ({ ...x, descricao }));
      try { await repo.salvar(tarefa.id, { descricao }, partidaDoItem(i, itens[i])); }
      catch (e) { setR(x => ({ ...x, descricao: r.descricao })); setErro('Não salvei a observação: ' + (e instanceof Error ? e.message : String(e))); }
    },
    setDescricao: (descricao: string) => { if (podeMudarDetalhes) mudar({ descricao }); },
    maiorTitulo: d.MAIOR_TITULO,
    maiorDescricao: d.MAIOR_DESCRICAO,
    prazoTexto,
    setPrazo: (v: string) => { setPrazoTexto(v); setErro(''); },
    prazoInvalido: prazo === null,
    /** a recorrência: repetir, as opções e, se o prazo cair em dia não útil, para onde ele vai */
    podeRepetir: dev && ehNova && !pedido,
    repete, setRepete: (v: tarefas.recorrencia.Repeticao | '') => { setRepete(v); setErro(''); },
    opcoesDeRepeticao: tarefas.recorrencia.REPETICOES,
    vezes, setVezes: (v: string) => setVezes(v.replace(/\D/g, '').slice(0, 3)),
    maisVezes: tarefas.recorrencia.MAIS_VEZES,
    unidadeDasVezes: repete ? tarefas.recorrencia.unidadeDaRepeticao(repete, Number(vezes) || 2) : '',
    /** a recorrência precisa da data: é a primeira vez */
    repeteSemPrazo: !!repete && !prazo,
    /** com quantidade de vezes: o prazo da última (dd/mm/aaaa) */
    prazoDaUltima: recorrencia?.vezes ? d.prazoParaTela(tarefas.recorrencia.prazoDaUltima(recorrencia)) : '',
    prazoNoDiaUtil: prazoUtil && prazoUtil !== prazo ? d.prazoParaTela(prazoUtil) : '',
    prazoHora: r.prazoHora,
    setPrazoHora: (prazoHora: string) => mudar({ prazoHora }),
    /** a criação nova (a prioridade colorida e o prazo com a data e a hora à vista), na final (Vitor, 11/12/2026); sem esperar a regra
     *  do banco, que só a tarefa em conjunto e o lembrete precisam */
    criacaoNova: varios && ehNova && !pedido,
    /** o lembrete antes do prazo (só na nova, só no dev) */
    comLembrete: lembreteLigado && ehNova && !pedido,
    lembreteMin: r.lembreteMin || 0,
    setLembrete: (lembreteMin: number) => mudar({ lembreteMin }),
    prioridades: d.PRIORIDADES,
    setPrioridade: (v: string) => { if (d.ehPrioridade(v)) mudar({ prioridade: v }); },
    opcoesDeStatus: d.STATUS.map(s => ({ valor: s.valor, rotulo: s.rotulo })),
    setStatus: (s: tarefas.delegadas.Status) => mudar({ status: s }),
    /** a tarefa nova: "Já estava fazendo" nasce em andamento; sem marcar, pendente (09/11/2026) */
    jaFazendo: r.status === 'andamento',
    setJaFazendo: (sim: boolean) => mudar({ status: sim ? 'andamento' : 'pendente' }),
    /** o seletor de status é de quem criou (o controle de quem delegou); quem recebeu usa os botões */
    mudaStatus: !!tarefa && (tarefa.criadaPor.uid === uid || admin),
    /** quem criou a tarefa (ou a nova): só ela muda o prazo, a prioridade, os clientes e para quem (o Início novo; 13/11/2026) */
    criouEu: ehNova || (!!tarefa && tarefa.criadaPor.uid === uid),
    /** Iniciar, Pausar, Retomar e Concluir: de quem vai fazer a tarefa; quem delegou tem o Pausar e o Retomar (03/12/2026) */
    acoes: !tarefa ? [] : d.acoesDeQuem(tarefa, uid, relogio, conjuntoMexe),
    /** o pedido de documentos: o aviso no alto da janela */
    pedeDocumentos: pedido || (!!tarefa && d.pedeDocumentos(tarefa)),
    souQuemFaz: !!tarefa && tarefa.responsavel.uid === uid,
    /** delegar documentos no Início novo: o passo 1 (pedir ou enviar, o cliente, para quem) e o ⚡ */
    documentos: {
      modo: modoDocs,
      escolherModo(m: tarefas.delegadas.ModoDosDocumentos) {
        setModoDocs(m);
        setR(x => d.rascunhoDosDocumentos(x, m));
        // o requerer vai para uma pessoa só; o envio não tem prazo
        if (m === 'requerer') setPessoasDocs(p => p.slice(0, 1)); else setPrazoTexto('');
        setErro('');
      },
      pessoas: pessoasDocs,
      /** o envio marca e desmarca (uma ou mais); o requerer troca a pessoa (uma só) */
      alternarPessoa(u: string) {
        setPessoasDocs(p => (modoDocs === 'requerer' ? [u] : p.includes(u) ? p.filter(x => x !== u) : [...p, u]));
        setErro('');
      },
      /** o que falta no passo 1: o modo e o cliente */
      faltaNoPasso1: d.problemaDosDocumentos({ modo: modoDocs, clientes: r.clientes.length, pessoas: 1, anexos: 1, links: 1, prazo: '-' }),
      deTeste,
      /** o ⚡ Dados de teste: preenche com o exemplo do envio ou do requerer; nada vai para o banco */
      preencherExemplo(m: tarefas.delegadas.ModoDosDocumentos) {
        setModoDocs(m);
        setR(x => ({ ...d.rascunhoDosDocumentos(x, m), clientes: [{ codigo: null, nome: 'Cliente de teste (EXEMPLO)' }], prioridade: m === 'requerer' ? 'alta' : 'normal',
          descricao: m === 'requerer' ? 'Os extratos de outubro e as notas de entrada do mês (EXEMPLO)' : 'O contrato social e a última alteração (EXEMPLO)' }));
        const outros = equipe.filter(p => !p.voce);
        setPessoasDocs((m === 'requerer' ? outros.slice(0, 1) : outros.slice(0, 2)).map(p => p.uid));
        setPrazoTexto(m === 'requerer' ? d.prazoParaTela(tarefas.agenda.somarDias(d.hojeIso(), 2)) : '');
        if (m === 'enviar' && !linksPendentes.length) setLinksPendentes(['https://exemplo.com/contrato-social']);
        setDeTeste(true);
        setErro('');
      },
      // ---- a tarefa de documentos que já existe: onde está e os botões de quem está com ela
      situacao: tarefa ? d.situacaoDosDocumentos(tarefa) : '',
      /** o envio não tem prazo nem prioridade */
      ehEnvio: !!tarefa && d.enviaDocumentos(tarefa),
      acoes: tarefa && novo ? d.acoesDosDocumentos(tarefa, uid) : [],
      /** para quem dá para repassar o requerer: a equipe, menos quem pediu e quem está com ele */
      paraRepassar: tarefa ? equipe.filter(p => p.uid !== tarefa.criadaPor.uid && p.uid !== tarefa.responsavel.uid) : [],
      async repassarPara(uidNovo: string) {
        const p = equipe.find(x => x.uid === uidNovo);
        if (!tarefa || !p) return;
        const ok = await modal({ icone: 'repeat', titulo: 'Repassar para ' + p.nome + '?', texto: 'A conversa segue entre ' + tarefa.criadaPor.nome + ' e ' + p.nome + ', com o histórico. A tarefa sai da sua lista.',
          botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Repassar', valor: true, variante: 'btn-primary' }] });
        if (!ok) return;
        try {
          await repo.salvar(tarefa.id, { responsavel: { uid: p.uid, nome: p.nome }, entrega: '' });
          toast('Repassado para ' + p.nome + '.');
          voltar();
        } catch (e) { setErro('Não repassei: ' + (e instanceof Error ? e.message : String(e))); }
      },
      async fazer(id: tarefas.delegadas.AcaoDosDocumentos) {
        if (!tarefa || agindo) return;
        setAgindo(true);
        try {
          if (id === 'confirmarRecebimento') { await repo.salvar(tarefa.id, { status: 'andamento' }); toast('Recebimento confirmado. A tarefa fica aberta até você concluir.'); }
          if (id === 'concluirEnvio') { await repo.salvar(tarefa.id, { status: 'concluida' }); toast('Tarefa concluída. Ela fica em Concluídas.'); voltar(); }
          if (id === 'enviarDocumentos') { await repo.salvar(tarefa.id, { entrega: 'enviada' }); toast('Enviado para ' + tarefa.criadaPor.nome + ' conferir.'); }
          if (id === 'confirmarTudo') { await repo.salvar(tarefa.id, { status: 'concluida' }); toast('Tarefa concluída.'); voltar(); }
          if (id === 'contestar') {
            // o que faltou vai no comentário (Vitor: "se faltou algo, pode contestar")
            if (!parecer.trim()) { setErro('Escreva o que faltou e clique em Contestar.'); return; }
            if (!(await gravarParecer())) return;
            await repo.salvar(tarefa.id, { entrega: 'contestada' });
            toast('Contestado: volta para ' + tarefa.responsavel.nome + '.');
          }
          setErro('');
        } catch (e) { setErro('Não salvei: ' + (e instanceof Error ? e.message : String(e))); } finally { setAgindo(false); }
      },
    },
    async fazerAcao(status: tarefas.delegadas.Status) {
      if (!tarefa || agindo) return;
      setAgindo(true);
      try {
        // concluir pergunta "Mais algo que eu deva saber?" (18/11/2026)
        if (status === 'concluida') { if (!(await concluirComPergunta(tarefa, () => repo.salvar(tarefa.id, { status })))) return; }
        else await repo.salvar(tarefa.id, { status });
        if (status === 'concluida' && !mudou) voltar();
      } catch (e) { setErro('Não salvei: ' + (e instanceof Error ? e.message : String(e))); } finally { setAgindo(false); }
    },
    agindo,
    equipe,
    delegar,
    /** a Tarefa em conjunto (08/12/2026): quem criou e quem faz vêm marcados e presos; os outros, quem criou marca e desmarca */
    conjunto: {
      pode: podeConjunto,
      ligado: emConjunto,
      /** os incluídos mexem e concluem (a novidade 'conjunto-mexe') */
      mexe: conjuntoMexe,
      quantos: marcados.length,
      alternar: () => { setConjuntoEscolhido(!emConjunto); setErro(''); },
      pessoas: (() => {
        const fixas = [criador, final.responsavel].filter((p): p is tarefas.delegadas.Pessoa => !!p?.uid);
        // quem já estava marcado fica, mesmo desativado depois
        const todas = [...fixas, ...marcados, ...equipe];
        return todas.filter((p, i) => todas.findIndex(x => x.uid === p.uid) === i).map(p => ({
          ...pessoa(p), papel: p.uid === criador?.uid ? 'criou' as const : p.uid === final.responsavel?.uid ? 'faz' as const : null,
          marcada: fixas.some(x => x.uid === p.uid) || marcados.some(x => x.uid === p.uid),
        }));
      })(),
      alternarPessoa(p: { uid: string; nome: string }) {
        const l = r.participantes || [];
        mudar({ participantes: l.some(x => x.uid === p.uid) ? l.filter(x => x.uid !== p.uid) : [...l, { uid: p.uid, nome: p.nome }] });
      },
    },
    /** a Entrega ao office boy (a novidade 'entrega-do-office-boy'): pode = a caixinha aparece; tipo = null, desmarcada */
    entrega: {
      pode: podeEntrega,
      marcada: emEntrega,
      tipo: tipoDaEntrega,
      tipos: entregas.TIPOS_DA_ENTREGA_DA_TAREFA,
      /** marcar já escolhe o tipo pelo nome da tarefa ("Retirada…" = Buscar) */
      alternar: () => { setTipoDaEntrega(t => (t === null ? entregas.tipoProvavelDaEntrega(r.titulo) : null)); setErro(''); },
      setTipo: (t: TipoDaEntrega) => setTipoDaEntrega(t),
    },
    /** ligar numa tarefa que era da própria pessoa pede para escolher alguém; desligar deixa a tarefa com ela (no Salvar) */
    alternarDelegar: () => {
      setDelegarEscolhido(!delegar);
      if (delegar) setErro(''); else mudar(r.responsavel?.uid === uid ? { responsavel: null } : {});
    },
    /**
     * delegar para várias pessoas de uma vez (Vitor, 10/12/2026: "ao marcar delegar, se o usuario selecionar mais de um, ja vira
     * tarefa em grupo automaticamente, deixa o proprio usuario por ultimo"; só no dev): a primeira marcada faz a tarefa, as outras
     * entram na tarefa em conjunto; tirar quem faz passa a tarefa para a próxima marcada
     */
    delegarVarios: varios && ehNova && !pedido && podeConjunto,
    escolhidos: [r.responsavel?.uid, ...(r.participantes || []).map(p => p.uid)].filter((x): x is string => !!x),
    alternarEscolhido(u: string) {
      const p = acesso.equipe().lista.find(x => x.uid === u);
      if (!p) return;
      const pessoaP = { uid: p.uid, nome: p.nome };
      const outros = (r.participantes || []);
      if (!r.responsavel) { mudar({ responsavel: pessoaP }); return; }
      if (r.responsavel.uid === u) {
        const [proximo, ...resto] = outros;
        mudar({ responsavel: proximo || null, participantes: resto });
        if (!resto.length) setConjuntoEscolhido(null);
        return;
      }
      const tem = outros.some(x => x.uid === u);
      const novos = tem ? outros.filter(x => x.uid !== u) : [...outros, pessoaP];
      mudar({ participantes: novos });
      setConjuntoEscolhido(novos.length ? true : null);
    },
    setResponsavel: (uidDoResponsavel: string) => {
      const u = acesso.equipe().lista.find(x => x.uid === uidDoResponsavel);
      mudar({ responsavel: u ? { uid: u.uid, nome: u.nome } : r.responsavel?.uid === uidDoResponsavel ? r.responsavel : null });
    },
    /** os clientes vinculados (opcional; 09/11/2026: "deixe eu colocar mais de um", com um botão "+") */
    clientes: r.clientes,
    podeMaisClientes: r.clientes.length < d.MAIS_CLIENTES,
    /** as empresas da pessoa (no Delegar documentos, todas) que a busca acha e que ainda não estão na tarefa (sem busca, as primeiras) */
    achadasPara: (q: string) => (q.trim() ? emp.buscarEmpresas(empresas, q) : empresas).filter(e => !r.clientes.some(c => mesmaEmpresa(c, e))).slice(0, 8),
    adicionarCliente: (e: { codigo: number | null; nome: string }) => { if (r.clientes.length < d.MAIS_CLIENTES) mudar({ clientes: [...r.clientes, { codigo: e.codigo, nome: e.nome }] }); },
    tirarCliente: (i: number) => mudar({ clientes: r.clientes.filter((_, n) => n !== i) }),
    // a cobrança (o sino; 13/11/2026): a aberta, a última resposta, quem cobra e quem responde
    // quem só foi marcado para ver (a tarefa em conjunto) não entra na cobrança
    cobranca: tarefa && !d.soVe(tarefa, uid) ? (() => {
      const aberta = d.cobrancaAberta(tarefa);
      const respondida = d.ultimaResposta(tarefa);
      return {
        podeCobrar: d.podeCobrar(tarefa, uid),
        responder: d.deveResponderCobranca(tarefa, uid),
        aberta: aberta ? { por: aberta.por, quando: quando(aberta.em), texto: aberta.texto } : null,
        resposta: respondida && tarefa.criadaPor.uid === uid ? { por: respondida.por, quando: quando(respondida.em), texto: respondida.texto } : null,
        /** o ok de quem cobrou na última resposta (24/11/2026); quem respondeu vê */
        ok: okNaResposta && respondida && d.okDaResposta(tarefa) ? { por: d.okDaResposta(tarefa)!.por, quando: quando(d.okDaResposta(tarefa)!.em) } : null,
        podeDarOk: okNaResposta && d.podeDarOk(tarefa, uid),
        /** quem respondeu: a resposta dela, para mostrar junto do ok */
        minhaResposta: respondida && tarefa.responsavel.uid === uid ? { quando: quando(respondida.em), texto: respondida.texto } : null,
        ocupado: ocupado === 'cobranca',
        /** o andamento da última cobrança: a cobrança, os pedidos de mais tempo e a resposta (16/11/2026) */
        andamento: d.andamentoDaCobranca(tarefa).map(n => ({ tipo: n.tipo, texto: d.textoDoPassoDaCobranca(n), quando: quando(n.em) })),
      };
    })() : null,
    cobrar, resposta, setResposta, responderCobranca, darOk,
    datas: tarefa ? [
      { rotulo: 'Criada em', valor: quando(tarefa.criadaEm) + ' por ' + tarefa.criadaPor.nome },
      { rotulo: 'Concluída em', valor: tarefa.concluidaEm ? quando(tarefa.concluidaEm) : '—' },
      // só o expediente conta: os intervalos e a noite ficam de fora
      ...(tarefa.criadaPor.uid === uid && d.rotuloDaVisualizacao(tarefa) ? [{ rotulo: 'Visualizado', valor: d.rotuloDaVisualizacao(tarefa).replace(/^Visualizada /, 'Sim, ') }] : []),
      { rotulo: 'Tempo trabalhado', valor: d.duracaoParaTela(d.minutosTrabalhados(tarefa, relogio)) },
    ] : [],

    // ---- os anexos: na nova, esperando o Salvar; na que existe, sobem na hora
    anexos: ehNova
      ? pendentes.flatMap((a, i) => (prints.some(p => p.id === 'p' + i) ? [] : [{ id: 'p' + i, nome: a.nome, detalhe: entregas.tamanhoLegivel(tamanhoDoArquivo(a)) + ' · vai ao salvar',
        // o PDF da nova com os bytes, para a capa (a miniatura quadrada; 10/12/2026)
        pdf: /\.pdf$/i.test(a.nome), planilha: /\.(xlsx?|xlsm|csv|ods)$/i.test(a.nome), arquivo: a as ArquivoParaAnexar | undefined, removido: false }]))
      : (tarefa?.anexos || []).map(a => ({ id: a.id, nome: a.nome,
        // no Drive (a novidade 'anexo-no-drive'): indo para o Drive até o robô responder; depois de 30 dias, só o nome com o aviso
        detalhe: a.removidoEm ? entregas.ANEXO_REMOVIDO : [a.extensao.toUpperCase(), entregas.tamanhoLegivel(a.tamanho), quando(a.em), a.por, a.noDrive && !a.fileId ? 'indo para o Drive' : ''].filter(Boolean).join(' · '),
        pdf: a.extensao.toLowerCase() === 'pdf' && !a.removidoEm, planilha: /^(xlsx?|xlsm|csv|ods)$/i.test(a.extensao) && !a.removidoEm, arquivo: undefined as ArquivoParaAnexar | undefined, removido: !!a.removidoEm })),
    limiteDosAnexos: 'Até ' + d.MAIS_ANEXOS + ' arquivos de ' + d.MAIOR_ANEXO / 1024 / 1024 + ' MB cada (' + d.MAIOR_TOTAL_DE_ANEXOS / 1024 / 1024 + ' MB por tarefa).',
    anexando: ocupado === 'anexar',
    /** o Ctrl+V de imagem nos Detalhes vira anexo (a novidade 'colar-print') */
    podeColarPrint: colarPrint && podeMudarDetalhes,
    /** os prints colados da nova, para a miniatura embaixo dos Detalhes (o × tira com o tirarAnexo) */
    prints,
    /** as imagens coladas com o nome "Print colado N" (o número seguinte aos que a tarefa já tem); depois vão ao anexar */
    nomearPrints(fs: File[]): File[] {
      const nomes = ehNova ? pendentes.map(a => a.nome) : (tarefa?.anexos || []).map(a => a.nome);
      return fs.map(f => { const nome = d.nomeDoPrintColado(nomes, f.type); nomes.push(nome); return new File([f], nome, { type: f.type }); });
    },
    async anexar(fs: File[]) {
      if (!fs.length) return;
      let arquivos: ArquivoParaAnexar[];
      setOcupado('anexar');
      try { arquivos = await lerArquivos(fs); } catch (e) { toast('Não consegui ler o arquivo: ' + (e instanceof Error ? e.message : String(e))); return; } finally { setOcupado(''); }
      const problema = d.problemaDosAnexos(arquivos.map(a => ({ nome: a.nome, tamanho: tamanhoDoArquivo(a) })), ehNova ? pendentes.map(a => ({ tamanho: tamanhoDoArquivo(a) })) : tarefa?.anexos || []);
      if (problema) { toast(problema); return; }
      if (ehNova) { setPendentes(p => [...p, ...arquivos]); return; }
      if (!tarefa) return;
      setOcupado('anexar');
      try {
        await repo.anexar(tarefa.id, arquivos);
        toast(arquivos.length === 1 ? 'Arquivo anexado.' : arquivos.length + ' arquivos anexados.');
      } catch (e) { toast('Não anexei: ' + (e instanceof Error ? e.message : String(e))); return; } finally { setOcupado(''); }
      // o pedido de documentos (12/11/2026: "após anexar, já dá como concluído"; o Vitor escolheu confirmar, porque às vezes são
      // vários arquivos): quem recebeu responde se já anexou tudo
      if (novo && d.requerDocumentos(tarefa) && tarefa.responsavel.uid === uid && tarefa.criadaPor.uid !== uid && d.emAberto(tarefa) && tarefa.entrega !== 'enviada') {
        const enviar = await modal({ icone: 'check', titulo: 'Enviar os documentos?', texto: tarefa.criadaPor.nome + ' confere e conclui, ou contesta o que faltou.',
          botoes: [{ rotulo: 'Ainda falta', valor: false, variante: 'btn-outline' }, { rotulo: 'Enviar para conferir', valor: true, variante: 'btn-primary' }] });
        if (!enviar) return;
        try { await repo.salvar(tarefa.id, { entrega: 'enviada' }); toast('Enviado para ' + tarefa.criadaPor.nome + ' conferir.'); } catch (e) { setErro('Não enviei: ' + (e instanceof Error ? e.message : String(e))); }
        return;
      }
      if (!novo && d.requerDocumentos(tarefa) && tarefa.responsavel.uid === uid && d.emAberto(tarefa)) {
        const tudo = await modal({ icone: 'check', titulo: 'Anexou tudo?', texto: 'Concluindo, quem delegou vê a tarefa concluída com os documentos.',
          botoes: [{ rotulo: 'Ainda falta', valor: false, variante: 'btn-outline' }, { rotulo: 'Anexei tudo, concluir', valor: true, variante: 'btn-primary' }] });
        if (!tudo) return;
        try {
          await repo.salvar(tarefa.id, { status: 'concluida' });
          toast('Tarefa concluída.');
          if (!mudou) voltar();
        } catch (e) { setErro('Não concluí: ' + (e instanceof Error ? e.message : String(e))); }
      }
    },
    async tirarAnexo(id: string) {
      if (ehNova) { setPendentes(p => p.filter((_, i) => 'p' + i !== id)); return; }
      const a = tarefa?.anexos.find(x => x.id === id);
      if (!tarefa || !a) return;
      const ok = await modal({ icone: 'alert', titulo: 'Tirar ' + a.nome + '?', texto: 'O arquivo sai da tarefa para todos.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Tirar', valor: true, variante: 'btn-primary' }] });
      if (!ok) return;
      try { await repo.tirarAnexo(tarefa.id, id); toast('Arquivo tirado.'); } catch (e) { toast('Não tirei: ' + (e instanceof Error ? e.message : String(e))); }
    },
    /**
     * Baixar tudo num .zip (Vitor, 16/11/2026: "os documentos enviados para pessoa, dê a opção de quem recebeu, baixar tudo, e
     * cair em .zip"): para quem recebe os documentos, com dois anexos ou mais
     */
    podeBaixarTudo: !ehNova && !!tarefa && (tarefa.anexos || []).length > 1 && d.recebeOsDocumentos(tarefa, uid),
    baixandoTudo: ocupado === 'zip',
    async baixarTudo() {
      if (!tarefa || ocupado) return;
      setOcupado('zip');
      try {
        const lista = tarefa.anexos || [];
        const faltaram: string[] = [];
        const achados: { nome: string; bytes: Uint8Array }[] = [];
        for (const a of lista) {
          const bytes = await repo.baixarAnexo(tarefa.id, a.id);
          if (bytes) achados.push({ nome: a.nome, bytes }); else faltaram.push(a.nome);
        }
        if (!achados.length) { toast('Os arquivos não estão mais no banco.'); return; }
        const nomes = d.nomesSemRepetir(achados.map(a => a.nome));
        baixarBytes(tarefas.zipSemCompressao(achados.map((a, i) => ({ nome: nomes[i], bytes: a.bytes }))), d.nomeDoZipDosDocumentos(tarefa), 'application/zip');
        if (faltaram.length) toast('Baixei ' + achados.length + ' de ' + lista.length + ': ' + faltaram.join(', ') + (faltaram.length === 1 ? ' não está' : ' não estão') + ' mais no banco.');
      } catch (e) { toast('Não baixei: ' + (e instanceof Error ? e.message : String(e))); } finally { setOcupado(''); }
    },
    previa,
    abrindoPrevia,
    fecharPrevia: () => setPrevia(null),
    /** abre o anexo só para ver, sem baixar (Vitor, 10/12/2026); nada muda no arquivo */
    async verAnexo(id: string) {
      if (abrindoPrevia) return;
      const daNova = ehNova ? pendentes.find((_, i) => 'p' + i === id) : undefined;
      const nome = daNova?.nome ?? tarefa?.anexos.find(x => x.id === id)?.nome;
      if (!nome) return;
      setAbrindoPrevia(id);
      try {
        const bytes = daNova ? await bytesDoAnexo(daNova.bytes, daNova.gzip) : tarefa ? await repo.baixarAnexo(tarefa.id, id) : null;
        if (!bytes) { toast('O arquivo não está mais no banco.'); return; }
        if (/\.pdf$/i.test(nome)) { setPrevia({ id, nome, pdf: bytes }); return; }
        const planilha = await entregas.lerPlanilhaNoNavegador(nome, bytes);
        if (!planilha.abas.length) throw new Error('a planilha não tem nenhuma aba visível');
        // a coluna estreita demais para o texto alarga só na tela (o arquivo do robô vem sem as larguras)
        const abas = planilha.abas.map(aba => {
          const maior: Record<string, number> = {};
          aba.linhas.forEach(l => l.celulas.forEach(c => { if (c.colunas === 1) maior[c.coluna] = Math.max(maior[c.coluna] || 0, c.texto.length); }));
          const daLetra = (letra: string) => [...letra].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1;
          return { ...aba, colunas: aba.colunas.map(c => ({ ...c, largura: Math.max(c.largura, Math.min(380, (maior[daLetra(c.letra)] || 0) * 8.5 + 14)) })) };
        });
        setPrevia({ id, nome, planilha: { ...planilha, abas } });
      } catch (e) { toast('Não consegui abrir "' + nome + '": ' + (e instanceof Error ? e.message : String(e)) + '.'); } finally { setAbrindoPrevia(''); }
    },
    async baixarAnexo(id: string) {
      if (ehNova) { const a = pendentes.find((_, i) => 'p' + i === id); if (a) baixarBytes(await bytesDoAnexo(a.bytes, a.gzip), a.nome, tipoDoArquivo(d.extensaoDe(a.nome))); return; }
      const a = tarefa?.anexos.find(x => x.id === id);
      if (!tarefa || !a) return;
      try {
        const bytes = await repo.baixarAnexo(tarefa.id, id);
        if (bytes) baixarBytes(bytes, a.nome, tipoDoArquivo(a.extensao)); else toast('O arquivo não está mais no banco.');
      } catch (e) { toast('Não baixei: ' + (e instanceof Error ? e.message : String(e))); }
    },

    // ---- salvar, cancelar e excluir
    salvando: ocupado === 'salvar',
    excluindo: ocupado === 'excluir',
    // ---- os links fixados (o Início novo): na nova, esperando o Criar; na que existe, gravam na hora
    links: ehNova ? linksPendentes.map(u => ({ url: u, rotulo: d.rotuloDoLink(u), detalhe: 'vai ao salvar' }))
      : (tarefa?.links || []).map(l => ({ url: l.url, rotulo: d.rotuloDoLink(l.url), detalhe: [l.por, quando(l.em)].filter(Boolean).join(' · ') })),
    async fixarLink(url: string): Promise<boolean> {
      const u = d.linkCompleto(url);
      const problema = d.problemaDoLink(u, ehNova ? linksPendentes.map(x => ({ url: x })) : tarefa?.links);
      if (problema) { toast(problema); return false; }
      if (ehNova) { setLinksPendentes(x => [...x, u]); return true; }
      if (!tarefa) return false;
      try { await repo.fixarLink(tarefa.id, u); toast('Link fixado.'); return true; } catch (e) { toast('Não fixei: ' + (e instanceof Error ? e.message : String(e))); return false; }
    },
    async tirarLink(url: string) {
      if (ehNova) { setLinksPendentes(x => x.filter(y => y !== url)); return; }
      if (!tarefa) return;
      try { await repo.tirarLink(tarefa.id, url); } catch (e) { toast('Não tirei: ' + (e instanceof Error ? e.message : String(e))); }
    },
    /** o Salvar rascunho: só na nova (não no pedido de documentos) */
    podeRascunho: ehNova && !pedido && !!uid,
    deRascunho: !!rascunhoId,
    salvarRascunho() {
      guardarRascunho(uid, { id: rascunhoId || undefined, r: { ...r, participantes: final.participantes }, prazoTexto, delegar: delegarEscolhido,
        ...(repete ? { repete, vezes } : {}), ...(linksPendentes.length ? { links: linksPendentes } : {}), ...(emEntrega && tipoDaEntrega ? { tipoDaEntrega } : {}) });
      toast('Rascunho salvo: fica no Início, em Rascunhos.' + (pendentes.length ? ' Os anexos não ficam no rascunho.' : ''));
      voltar();
    },
    async excluirRascunho() {
      if (!rascunhoId) return;
      const ok = await modal({ icone: 'alert', titulo: 'Excluir o rascunho?', texto: 'O que está escrito nele se perde. Não tem como desfazer.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }] });
      if (!ok) return;
      apagarRascunho(uid, rascunhoId);
      toast('Rascunho excluído.');
      voltar();
    },
    async salvar() {
      if (pedido && modoDocs) {
        if (prazo === null) { setErro('O prazo não é uma data válida (dd/mm/aaaa).'); return; }
        const problema = d.problemaDosDocumentos({ modo: modoDocs, clientes: r.clientes.length, pessoas: pessoasDocs.length, anexos: pendentes.length, links: linksPendentes.length, prazo: prazo || '' });
        if (problema) { setErro(problema); return; }
        if (deTeste) { toast('Teste: nada foi salvo no banco.'); voltar(); return; }
        const para = pessoasDocs.map(u => equipe.find(p => p.uid === u)).filter((p): p is (typeof equipe)[number] => !!p);
        const feitos: string[] = [];
        setOcupado('salvar');
        try {
          for (const p of para) {
            const id = await repo.criar({ ...r, prazo: modoDocs === 'requerer' ? prazo || '' : '', prazoHora: '', responsavel: { uid: p.uid, nome: p.nome }, status: 'pendente' }, pendentes);
            for (const u of linksPendentes) await repo.fixarLink(id, u);
            feitos.push(p.nome);
          }
          toast((modoDocs === 'requerer' ? 'Pedido delegado para ' : 'Documentos enviados para ') + feitos.join(', ') + '.');
          criada(false);
        } catch (e) {
          setErro('Não delegei' + (feitos.length ? ' para todos (já foi para ' + feitos.join(', ') + ')' : '') + ': ' + (e instanceof Error ? e.message : String(e)));
        } finally { setOcupado(''); }
        return;
      }
      if (prazo === null) { setErro('O prazo não é uma data válida (dd/mm/aaaa).'); return; }
      if (varios && ehNova && !pedido && !prazo) { setErro('Coloque o prazo da tarefa.'); return; }
      if (lembreteLigado && ehNova && !pedido && r.lembreteMin && d.horaDoLembrete({ prazo: final.prazo, prazoHora: final.prazoHora, lembreteMin: r.lembreteMin }) <= d.hojeIso() + 'T' + new Date().toTimeString().slice(0, 5)) {
        setErro('O lembrete já passou: escolha um tempo menor antes do prazo.'); return;
      }
      if (dev && ehNova && !pedido && repete && !prazo) { setErro('Para repetir, coloque o prazo (a data da primeira vez).'); return; }
      if (dev && ehNova && !pedido && repete && vezes && !(Number(vezes) >= 1 && Number(vezes) <= tarefas.recorrencia.MAIS_VEZES)) { setErro('Repetir: de 1 a ' + tarefas.recorrencia.MAIS_VEZES + ' vezes.'); return; }
      const problema = d.problemaDaTarefa(final);
      if (problema) { setErro(problema); setAba('tarefa'); return; }
      if (emConjunto && conjuntoEscolhido && !marcados.length) { setErro('Marque quem mais vai ver a tarefa em conjunto, ou desmarque a Tarefa em conjunto.'); return; }
      // a Entrega (30/11/2026: a Solicitação saiu do Entregas): a tarefa é criada como as outras e, junto, a parada na Rota
      if (emEntrega && tipoDaEntrega) {
        const problemaDaEntrega = entregas.problemaDaEntregaDaTarefa(tarefaParaEntrega);
        if (problemaDaEntrega) { setErro(problemaDaEntrega); return; }
      }
      setOcupado('salvar');
      try {
        if (ehNova) {
          const id = await repo.criar(final, pendentes);
          for (const u of linksPendentes) await repo.fixarLink(id, u);
          // virou tarefa: o rascunho sai da lista
          if (rascunhoId) apagarRascunho(uid, rascunhoId);
          const paraMim = final.responsavel?.uid === uid;
          if (emEntrega && tipoDaEntrega) {
            // a parada aponta a tarefa: confirmada na Rota (aqui ou no app do Entregas), o robô conclui a tarefa
            const numero = repo.lista().tarefas.find(x => x.id === id)?.numero ?? 0;
            try {
              const { resultado } = await repoDasEntregas.registrar(entregas.paradaDaTarefa(tarefaParaEntrega, tipoDaEntrega, repoDasEntregas.clientes().lista, { id, numero }), []);
              toast('Tarefa delegada para ' + final.responsavel?.nome + (resultado === 'aparelho' ? '. Sem conexão: a parada na Rota sobe sozinha quando a rede voltar.' : ' e posta na Rota.'));
            } catch (e) {
              toast('Tarefa delegada para ' + final.responsavel?.nome + ', mas a parada não entrou na Rota: ' + (e instanceof Error ? e.message : String(e)));
            }
          } else toast(paraMim ? 'Tarefa criada.' : 'Tarefa delegada para ' + final.responsavel?.nome + '.');
          criada(paraMim);
        } else if (tarefa) {
          // o parecer escrito vai junto (primeiro: se não gravar, a pessoa fica na tarefa com o texto)
          if (parecerEscrito) {
            const problemaDoParecer = d.problemaDoParecer(parecer, tarefa);
            if (problemaDoParecer) { setErro(problemaDoParecer); setAba('parecer'); return; }
            await repo.comentar(tarefa.id, parecer);
            setParecer('');
          }
          // sem mudança, só volta (nada a gravar nem a pôr no histórico)
          if (mudou) { await repo.salvar(tarefa.id, mudancas, inicial.descricao); toast(parecerEscrito ? 'Tarefa e parecer salvos.' : 'Tarefa salva.'); }
          else if (parecerEscrito) toast('Parecer salvo.');
          voltar();
        }
      } catch (e) { setErro('Não salvei: ' + (e instanceof Error ? e.message : String(e))); } finally { setOcupado(''); }
    },
    /** o Cancelar e o ‹ Voltar: pergunta se mudou algo */
    cancelar: () => { void largar(voltar); },
    /** sair da tarefa para outra coisa (fechar a Central, trocar de aba): pergunta se mudou algo */
    largar,
    async excluir() {
      if (!tarefa) return;
      // a recorrente que uma anterior concluída criaria de novo fica Cancelada em vez de sair do banco (30/12/2026)
      const { renasce, acaba } = d.aoExcluirRecorrente(tarefa, todas);
      if (renasce && tarefa.status === 'cancelada') { toast('Esta já está cancelada. Ela fica aqui para a repetição não criar a tarefa de novo.'); return; }
      const nome = '"' + tarefa.titulo + '"';
      const destino = renasce ? nome + ' fica em Concluídas, como Cancelada.' : nome + ' sai da Central de todos, com os anexos.';
      // só esta ou todas (30/12/2026, o dono): a próxima nasce em nome de quem criou, então só quem criou pula uma vez
      const proxima = acaba && tarefa.criadaPor.uid === uid ? d.proximaAoPular(tarefa) : null;
      const escolha = await modal<'' | 'esta' | 'todas'>({ icone: 'alert', titulo: proxima ? 'Excluir só esta ou todas?' : 'Excluir a tarefa ' + tarefa.numero + '?',
        texto: destino + (proxima ? ' Só esta: a próxima fica para ' + d.prazoParaTela(proxima.r.prazo) + '. Todas: a repetição acaba.'
          : acaba ? ' A repetição acaba: as próximas não nascem.' : '') + (renasce ? '' : ' Não tem como desfazer.'),
        botoes: [{ rotulo: 'Cancelar', valor: '', variante: 'btn-outline' }, ...(proxima ? [{ rotulo: 'Só esta', valor: 'esta' as const, variante: 'btn-outline' as const }] : []),
          { rotulo: proxima ? 'Todas' : 'Excluir', valor: 'todas', variante: 'btn-danger' }] });
      if (!escolha) return;
      const soEsta = escolha === 'esta' && !!proxima;
      setOcupado('excluir');
      try {
        // a próxima primeiro: se a gravação cair no meio, a repetição não se perde, e tentar de novo não cria outra (o id é fixo)
        if (soEsta) await criarAProxima(repo, proxima.r, proxima.id);
        if (renasce) await repo.salvar(tarefa.id, { status: 'cancelada' }); else await repo.excluir(tarefa.id);
        toast(soEsta ? 'Tarefa ' + (renasce ? 'cancelada' : 'excluída') + '. A próxima é para ' + d.prazoParaTela(proxima.r.prazo) + '.'
          : renasce ? (acaba ? 'Tarefa cancelada e repetição encerrada.' : 'Tarefa cancelada.') : 'Tarefa excluída.');
        voltar();
      } catch (e) {
        // o admin que não é da tarefa pode apagar, mas o banco não o deixa cancelar
        setErro(renasce && !d.podeMudar(tarefa, uid) ? 'Não excluí: esta se repete, e só quem criou ou quem faz encerra a repetição.' : 'Não excluí: ' + (e instanceof Error ? e.message : String(e)));
      } finally { setOcupado(''); }
    },

    // ---- o parecer
    pareceres: (tarefa?.pareceres || []).map((p, i) => ({ id: String(i), por: p.por, quando: quando(p.em), texto: p.texto })).reverse(),
    /** a conversa da tarefa, da mais velha para a mais nova, com o retorno de quem concluiu marcado (30/12/2026) */
    conversa: !tarefa ? [] : d.conversaDaTarefa(tarefa).map((m, i) => {
      const p = [tarefa.criadaPor, tarefa.responsavel, ...(tarefa.participantes || []), ...equipe].find(x => x.nome === m.por);
      return { id: m.em + '|' + i, por: m.por, pessoa: pessoa(p || { uid: '', nome: m.por }), quando: quando(m.em), texto: m.texto, retorno: m.retorno };
    }),
    parecer, setParecer,
    maiorParecer: d.MAIOR_PARECER,
    escrevendo: ocupado === 'parecer',
    async escreverParecer() { await gravarParecer(); },

    // ---- o histórico, o mais novo em cima
    /** quem marcou cada conta do checklist (11/12/2026) */
    quemMarcou: tarefas.checklist.quemMarcou(tarefa?.historico || []),
    // o marcado antes de o histórico dizer item por item foi, no mais tardar, na última mudança da descrição; o que a pessoa
    // acabou de marcar e ainda não salvou não conta
    criadorUid: tarefa?.criadaPor.uid,
    /** quando o comentário que não traz a hora foi escrito, pelo histórico ('' = não se sabe) */
    quandoComentou: (item: string, texto: string, autor: { uid: string; nome: string }) => tarefas.checklist.quandoComentou(tarefa?.historico || [],
      { item, texto, autor: autor.nome, ...(autor.uid === tarefa?.criadaPor.uid ? { criadaEm: tarefa.criadaEm } : {}) }),
    /** quem escreveu o comentário, pelo histórico (os nomes, o mais recente primeiro) */
    quemObservou: (item: string, texto: string) => tarefas.checklist.quemObservou(tarefa?.historico || [], item, texto),
    marcadoEm(item: tarefas.checklist.ItemDoChecklist) {
      const t = tarefa;
      const nome = tarefas.checklist.nomeNoHistorico(item.texto);
      if (!t || !tarefas.checklist.separar(t.descricao).itens.some(x => x.feito && tarefas.checklist.nomeNoHistorico(x.texto) === nome)) return '';
      return tarefas.checklist.quemMarcou(t.historico).get(nome)?.em ?? [...t.historico].reverse().find(h => h.texto === 'Mudou a descrição')?.em ?? '';
    },
    historico: (tarefa?.historico || []).map((h, i) => ({ id: String(i), por: h.por, quando: quando(h.em), texto: h.texto })).reverse(),
  };
}
