// A base de conhecimento da IA do WhatsApp (21/12/2026). O caso: o cliente perguntou "o que preciso para lançar a carta de
// balanço 2026?", a equipe apertou "Passar para a IA" e a IA inventou ("documento assinado pelo administrador..."). Agora a IA
// só explica com o que o escritório APROVOU aqui (e com a Legislação do DP, já do escritório); sem isso, diz que vai
// confirmar e passa ao setor. Fica num documento só, config/whatsappSaber {itens, atualizadoEm, atualizadoPor} (a regra de
// config deixa a equipe ler e o admin gravar); o robô da nuvem ouve esse documento. Sem o documento, vale o rascunho abaixo.
import { LEGISLACAO_DP } from '../empresas/legislacaoDp';
import type { SetorQueResponde } from './whatsappParaAPessoa';

export const DOC_DO_SABER = 'whatsappSaber';

export interface ItemDoSaber {
  id: string;
  /** como o cliente pergunta, com os sinônimos (separados por vírgula) */
  pergunta: string;
  /** o que o escritório responde: curto e certo */
  resposta: string;
  setor: SetorQueResponde | '';
  /** só o aprovado (por admin ou Diretor) vai para a IA; o rascunho não */
  aprovado: boolean;
  /** quem mexeu por último e quando (ISO, ou 'aaaa-mm-dd' no rascunho) */
  por: string;
  em: string;
}

export const MAX_ITENS_DO_SABER = 300;
export const MAX_PERGUNTA_DO_SABER = 400;
export const MAX_RESPOSTA_DO_SABER = 1200;
/** o que vai na pergunta ao Claude: no máximo tantos trechos e tantas letras */
export const MAX_TRECHOS_DO_SABER = 8;
export const MAX_LETRAS_DO_SABER = 4000;
/** de cada texto da Legislação do DP, só o pedaço mais parecido com a pergunta */
export const MAX_LETRAS_DA_LEGISLACAO = 1200;

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const SETORES: readonly string[] = ['fiscal', 'contabil', 'dp'];

/** Um item gravado → o item limpo; null se faltar a pergunta ou a resposta. */
export function lerItemDoSaber(v: unknown, i = 0): ItemDoSaber | null {
  if (!v || typeof v !== 'object') return null;
  const x = v as Record<string, unknown>;
  const pergunta = texto(x.pergunta).slice(0, MAX_PERGUNTA_DO_SABER);
  const resposta = texto(x.resposta).slice(0, MAX_RESPOSTA_DO_SABER);
  if (!pergunta || !resposta) return null;
  return {
    id: texto(x.id).slice(0, 60) || 'item-' + (i + 1), pergunta, resposta,
    setor: SETORES.includes(texto(x.setor)) ? (texto(x.setor) as SetorQueResponde) : '',
    aprovado: x.aprovado === true, por: texto(x.por).slice(0, 80), em: texto(x.em).slice(0, 30),
  };
}

/** config/whatsappSaber → os itens (sem o documento, o rascunho inicial); ids repetidos ficam com o primeiro. */
export function lerSaber(doc: unknown): ItemDoSaber[] {
  const lista = doc && typeof doc === 'object' && Array.isArray((doc as Record<string, unknown>).itens) ? ((doc as Record<string, unknown>).itens as unknown[]) : null;
  if (!lista) return [...SABER_INICIAL, ...SABER_SUGERIDO.map(i => ({ ...i, aprovado: false }))].map(i => ({ ...i }));
  const vistos = new Set<string>();
  const salvos = lista.slice(0, MAX_ITENS_DO_SABER).map(lerItemDoSaber).filter((i): i is ItemDoSaber => !!i && !vistos.has(i.id) && !!vistos.add(i.id));
  // os rascunhos que o sistema sugere depois (a reforma tributária, 23/12/2026): aparecem uma vez na Base da IA, sem aprovação, para
  // o Diretor conferir; salva a base, a lista gravada passa a mandar (o que ele apagou não volta)
  const jaSugeridos = new Set(Array.isArray((doc as Record<string, unknown>).sugeridos) ? ((doc as Record<string, unknown>).sugeridos as unknown[]).map(String) : []);
  const novos = SABER_SUGERIDO.filter(i => !vistos.has(i.id) && !jaSugeridos.has(i.id)).map(i => ({ ...i, aprovado: false }));
  return [...salvos, ...novos].slice(0, MAX_ITENS_DO_SABER);
}

/** O documento para gravar. */
export const saberParaGravar = (itens: readonly ItemDoSaber[], por: string, agora: string) =>
  ({ itens: itens.slice(0, MAX_ITENS_DO_SABER).map((i, k) => lerItemDoSaber(i, k)).filter(Boolean), sugeridos: SABER_SUGERIDO.map(i => i.id), atualizadoEm: agora, atualizadoPor: por });

/** Quem aprova: admin ou Diretor (o dono, 21/12/2026). */
export const podeAprovarOSaber = (u: { admin?: boolean; nivel?: string } | null | undefined): boolean => !!u && (!!u.admin || u.nivel === 'diretor' || u.nivel === 'dono');

// ---------- a busca: palavras sem acento, as comuns fora, e o começo da palavra (lançar/lançamento, balanço/balanços) ----------
const COMUNS = new Set(('que para com por uma uns umas the dos das nos nas num numa pelo pela pelos pelas ele ela eles elas meu minha meus minhas seu sua seus suas voce voces '
  + 'gostaria queria quero preciso precisa precisamos pode podem posso como onde quando qual quais quanto quanta quantos quantas quem dias sobre isso esse essa este esta aqui ali mais menos muito '
  + 'tem ter tenho temos fazer faco faz feito sera seria ser estou esta estamos vou vai vamos ainda tambem entao porque pois bom boa dia tarde noite ola obrigado obrigada '
  + 'favor empresa escritorio contabilidade sim nao algum alguma tudo todo toda todos todas mesmo agora hoje ontem amanha mes ano').split(' '));

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const raiz = (p: string) => (p.length > 5 ? p.slice(0, 5) : p);

/** As raízes das palavras que contam (sem acento, sem as comuns, sem números). */
export function palavrasDoSaber(t: string): string[] {
  return [...new Set(semAcento(t).split(/[^a-z0-9]+/).filter(p => p.length >= 3 && !/^\d+$/.test(p) && !COMUNS.has(p)).map(raiz))];
}

/** A Legislação do DP como o robô lê do banco (legislacaoDp/{id}): os editados 'toriba-<n>' por cima do core; os excluídos fora. */
export interface LegislacaoParaOSaber { id: string; assunto: string; texto: string; observacoes?: string; excluida?: boolean }
export function legislacaoDoDp(doBanco: readonly LegislacaoParaOSaber[]): { id: string; assunto: string; texto: string }[] {
  const porId = new Map<string, { id: string; assunto: string; texto: string; excluida?: boolean }>();
  for (const l of LEGISLACAO_DP) porId.set('toriba-' + l.id, { id: 'toriba-' + l.id, assunto: l.assunto, texto: [l.texto, l.observacoes].filter(Boolean).join('\n\n') });
  for (const l of doBanco) {
    if (!l || !texto(l.id)) continue;
    porId.set(l.id, { id: l.id, assunto: texto(l.assunto), texto: [texto(l.texto), texto(l.observacoes)].filter(Boolean).join('\n\n'), excluida: l.excluida === true });
  }
  return [...porId.values()].filter(l => !l.excluida && l.assunto && l.texto).map(({ id, assunto, texto: t }) => ({ id, assunto, texto: t }));
}

export interface TrechoDoSaber { fonte: 'base' | 'legislacao'; id: string; titulo: string; texto: string; setor: SetorQueResponde | '' }

/** O pedaço do texto longo mais parecido com a pergunta: os parágrafos com mais palavras dela, na ordem, até o limite. */
function pedacoParecido(t: string, palavras: readonly string[], max: number): string {
  if (t.length <= max) return t;
  const pars = t.split(/\n+/).map(p => p.trim()).filter(Boolean);
  const nota = pars.map((p, i) => ({ i, p, n: palavras.filter(w => palavrasDoSaber(p).includes(w)).length }));
  const escolhidos = new Set<number>();
  let soma = 0;
  for (const x of [...nota].sort((a, b) => b.n - a.n || a.i - b.i)) {
    if (soma + x.p.length + 1 > max) continue;
    escolhidos.add(x.i);
    soma += x.p.length + 1;
  }
  const pedaco = nota.filter(x => escolhidos.has(x.i)).map(x => x.p).join('\n');
  return pedaco || t.slice(0, max - 1) + '…';
}

/**
 * Os trechos para a pergunta do cliente: os itens APROVADOS da base e a Legislação do DP mais parecidos (no máximo 8 e
 * 4000 letras, os mais parecidos primeiro). O rascunho nunca entra.
 */
export function saberParecido(pergunta: string, itens: readonly ItemDoSaber[], legislacao: readonly { id: string; assunto: string; texto: string }[] = []): TrechoDoSaber[] {
  const ws = palavrasDoSaber(pergunta);
  if (!ws.length) return [];
  const conta = (t: string) => { const p = palavrasDoSaber(t); return ws.filter(w => p.includes(w)).length; };
  const candidatos: { nota: number; t: TrechoDoSaber }[] = [];
  for (const i of itens) {
    if (!i.aprovado) continue;
    const nota = conta(i.pergunta) * 2 + conta(i.resposta) * 0.5;
    if (conta(i.pergunta) >= 1 && nota >= 2) candidatos.push({ nota, t: { fonte: 'base', id: i.id, titulo: i.pergunta, texto: i.resposta, setor: i.setor } });
  }
  for (const l of legislacao) {
    const noAssunto = conta(l.assunto), noTexto = conta(l.texto);
    const nota = noAssunto * 2 + Math.min(noTexto, 3) * 0.5;
    if (noAssunto >= 1 || noTexto >= 3) candidatos.push({ nota, t: { fonte: 'legislacao', id: l.id, titulo: l.assunto, texto: pedacoParecido(l.texto, ws, MAX_LETRAS_DA_LEGISLACAO), setor: 'dp' } });
  }
  const saida: TrechoDoSaber[] = [];
  let letras = 0;
  for (const { t } of candidatos.sort((a, b) => b.nota - a.nota)) {
    const tam = t.titulo.length + t.texto.length + 20;
    if (saida.length >= MAX_TRECHOS_DO_SABER) break;
    if (letras + tam > MAX_LETRAS_DO_SABER) continue;
    saida.push(t);
    letras += tam;
  }
  return saida;
}

/** quantos itens do assunto que já vinha entram junto, e até quantas letras no total */
const DO_ASSUNTO_DE_ANTES = 2;
const LETRAS_COM_O_DE_ANTES = 3000;
/**
 * O mesmo, com o assunto da conversa (22/12/2026): "esse prazo é só pra empresa grande?" não tem palavra nenhuma da carta de
 * balanço, e a IA, sem o trecho, chamava a equipe por um prazo que ela tinha acabado de responder. As últimas falas do cliente
 * trazem os itens da base que faltarem, depois dos da pergunta.
 */
export function saberDaConversa(pergunta: string, antes: readonly { de: string; texto: string }[], itens: readonly ItemDoSaber[], legislacao: readonly { id: string; assunto: string; texto: string }[] = []): TrechoDoSaber[] {
  const saida = saberParecido(pergunta, itens, legislacao);
  let letras = saida.reduce((n, t) => n + t.titulo.length + t.texto.length + 20, 0), entraram = 0;
  for (const f of antes.filter(x => x.de === 'cliente').slice(-2).reverse()) for (const t of saberParecido(f.texto, itens)) {
    const tam = t.titulo.length + t.texto.length + 20;
    if (entraram >= DO_ASSUNTO_DE_ANTES || saida.length >= MAX_TRECHOS_DO_SABER) return saida;
    if (letras + tam > LETRAS_COM_O_DE_ANTES || saida.some(x => x.id === t.id)) continue;
    saida.push(t);
    letras += tam;
    entraram++;
  }
  return saida;
}

const NOME_DO_SETOR_NO_SABER: Record<string, string> = { fiscal: 'Fiscal', contabil: 'Contábil', dp: 'DP' };

/**
 * A regra dura (21/12/2026, o dono): vai no TEXTO DA PERGUNTA, que a nuvem monta (as instruções ficam no PC do escritório,
 * que não se atualiza sozinho). Vale no texto livre do cliente e no "Passar para a IA".
 */
export const REGRA_DO_SABER = 'REGRA DO ESCRITÓRIO (vale mais que qualquer outra): para dúvidas do cliente (o que é, como fazer, o que precisa mandar, prazos, regras), responda SÓ com o SABER DO ESCRITÓRIO e com as INFORMAÇÕES e a LISTA DE DOCUMENTOS da empresa, acima. Pode resumir, mas não acrescente nada. Se a resposta não está aí, NÃO explique "em geral" nem complete com o que você sabe: escreva só uma frase curta dizendo que vai confirmar (ex.: "Vou confirmar isso para você.") e ponha o assunto em "equipe", com o "setor" certo.';

/** As linhas do saber na pergunta ao Claude (sem trecho, diz que não há nada aprovado sobre o assunto). */
export function saberNaPergunta(trechos: readonly TrechoDoSaber[]): string[] {
  const linhas = trechos.map(t => t.fonte === 'legislacao'
    ? '• Legislação do DP — ' + t.titulo + ':\n' + t.texto
    : '• ' + (t.setor ? '[' + NOME_DO_SETOR_NO_SABER[t.setor] + '] ' : '') + 'Quando perguntam: ' + t.titulo + '\n  O escritório responde: ' + t.texto);
  return ['SABER DO ESCRITÓRIO (aprovado pelo escritório; para explicar, só isto vale):', ...(linhas.length ? linhas : ['(nada aprovado sobre este assunto)'])];
}

// ---------- o rascunho inicial (21/12/2026): para o dono revisar e aprovar; só a carta de balanço já vem aprovada ----------
const R = (id: string, setor: ItemDoSaber['setor'], pergunta: string, resposta: string, aprovado = false): ItemDoSaber => ({ id, pergunta, resposta, setor, aprovado, por: aprovado ? 'Modelo do escritório' : '', em: '2026-12-21' });

export const SABER_INICIAL: readonly ItemDoSaber[] = [
  R('carta-de-balanco', 'fiscal', 'carta de balanço, inventário de estoque, levantamento do balanço, estoque em 31/12, declaração de inventário, o que mandar do estoque no fim do ano',
    'A carta de balanço é o pedido do inventário do estoque em 31/12 (o levantamento do balanço). Mande ao escritório até 10/01 do ano seguinte, em arquivo eletrônico (txt ou Excel). Se a empresa não usa sistema de estoque, peça ao escritório o modelo em Excel padronizado. Junto, assine a declaração de inventário com o valor total do estoque em 31/12, dizendo que o detalhamento foi entregue em formato digital e corresponde ao valor declarado.', true),
  R('guia-do-mes', 'fiscal', 'guia do mês, DAS, imposto do mês, Simples Nacional, quando chega a guia, cadê a guia, o imposto vence que dia, vencimento',
    'As guias do mês saem pelo escritório e chegam por aqui e na Área do Cliente quando ficam prontas. O vencimento está na própria guia; se ela ainda não saiu, o Fiscal manda quando ficar pronta. Para ver as do mês, digite *menu* e escolha Guias do mês.'),
  R('das-subiu', 'fiscal', 'por que o DAS subiu, DAS veio maior, imposto aumentou, alíquota do Simples',
    'A alíquota do Simples depende do faturamento dos últimos 12 meses e da faixa da empresa, por isso muda de um mês para outro. Se o valor está certo, só o Fiscal confere.'),
  R('imposto-da-nota', 'fiscal', 'quanto de imposto vai dar essa nota, imposto sobre a nota, simular imposto',
    'O Fiscal simula o imposto da nota com a alíquota do mês. Mande o valor e o que é a nota (venda ou serviço) por aqui.'),
  R('onde-pagar', 'fiscal', 'onde pagar a guia, como pagar o DAS, pagar pelo banco, código de barras, pix da guia',
    'A guia pode ser paga no aplicativo ou no internet banking do seu banco, pelo código de barras (ou pelo QR code Pix, quando a guia tiver). Guarde o comprovante; se quiser, mande por aqui.'),
  R('guia-vencida', 'fiscal', 'guia vencida, perdi o vencimento, pagar atrasado, recalcular guia, nova guia com juros',
    'A guia vencida precisa ser atualizada: pagar a vencida deixa juros pendentes depois. Diga qual guia e para qual data vai pagar, que o Fiscal manda a guia atualizada.'),
  R('prazo-dos-documentos', '', 'prazo para mandar notas, extratos, documentos do mês, até quando enviar os documentos',
    'Mande as notas, os extratos e os outros documentos do mês assim que o mês fechar. O dia combinado com a sua empresa: confirmar com a equipe.'),
  R('como-enviar', '', 'como mandar documentos, enviar notas, onde mandar, pode mandar por aqui, foto, PDF, planilha',
    'Pode mandar por aqui mesmo (PDF, foto legível ou planilha) ou pela Área do Cliente. Um arquivo por documento ajuda; diga a que mês ele se refere.'),
  R('extrato-bancario', 'contabil', 'extrato bancário, extrato do banco, OFX, conta da empresa, extrato da conta, quais meses do extrato, formato do extrato, comprovantes',
    'O extrato da conta da empresa deve ser do mês inteiro (do dia 1 ao último dia), em PDF, OFX ou Excel tirado do internet banking; os comprovantes podem ir em PDF ou foto legível. Se tiver mais de uma conta, mande o de todas, inclusive as sem movimento. Quais meses faltam: confirmar com a equipe.'),
  R('certidao', 'fiscal', 'certidão negativa, CND, certidão de débitos, certidão de regularidade, certidão do FGTS, certidão trabalhista',
    'As certidões da empresa ficam na Área do Cliente. Se precisar de uma nova ou de outra que não está lá, peça por aqui dizendo qual (federal, estadual, municipal, FGTS ou trabalhista) que a equipe emite.'),
  R('certidao-positiva', 'fiscal', 'certidão não sai, CND não sai, certidão positiva, certidão com débito, pendência na certidão',
    'A certidão não sai enquanto houver débito em aberto (DAS, parcela, IPVA, taxa da Prefeitura) ou outra pendência no órgão. Depois do pagamento, leva alguns dias para baixar no sistema do órgão; quando sai: confirmar com a equipe.'),
  R('emitir-nota', 'fiscal', 'como emitir nota fiscal, NF-e, NFS-e, nota de serviço, nota de venda, emissor de nota',
    'A nota é emitida no emissor da sua empresa (o da Prefeitura para serviço; o da SEFAZ ou um sistema próprio para venda). Se ainda não tem acesso ou não sabe qual usar, o Fiscal orienta: confirmar com a equipe.'),
  R('cancelar-nota', 'fiscal', 'cancelar nota fiscal, nota errada, emiti nota errada, cancelamento de nota',
    'O cancelamento da NF-e tem prazo curto; depois dele, o caminho pode ser uma nota de devolução ou outro procedimento, e o Fiscal avalia. Mande o número da nota e o motivo do cancelamento.'),
  R('carta-de-correcao', 'fiscal', 'carta de correção, corrigir nota, CC-e, dado errado na nota',
    'A carta de correção corrige alguns dados da nota (como CFOP, CSOSN ou natureza da operação), mas não valor nem quantidade. Mande o número da nota e o que está errado, que o Fiscal diz se cabe e o que pôr; depois, mande o evento da carta.'),
  R('data-retroativa', 'fiscal', 'emitir nota com data retroativa, nota com data antiga, voltar a data da nota',
    'Não dá: a nota sai sempre com a data em que é emitida.'),
  R('nota-rejeitada', 'fiscal', 'nota rejeitada, nota não transmitida, nota não autorizada, inutilizar numeração',
    'Se a nota não foi transmitida, a numeração precisa ser inutilizada. Mande o número e a mensagem de rejeição por aqui, que o Fiscal confere.'),
  R('codigos-da-nota', 'fiscal', 'qual CFOP usar, CSOSN, NCM, monofásico, código de serviço, qual código pôr na nota',
    'Esses códigos o Fiscal escolhe, conforme a nota de origem, o NCM e a finalidade. Mande a descrição do produto ou serviço e o NCM, se tiver.'),
  R('nota-de-entrada', 'fiscal', 'lançar nota de entrada, nota de compra, data da nota de entrada, finalidade da compra',
    'A nota de entrada vai com a data em que a mercadoria chegou. Diga também a finalidade da compra (revenda, uso e consumo, serviço ou brinde).'),
  R('nfse-pelo-escritorio', 'fiscal', 'emitir NFS-e para mim, o escritório emite a nota, pedir nota de serviço',
    'Para o escritório emitir a nota de serviço, mande: nome do tomador, CPF ou CNPJ, descrição do serviço, valor e e-mail para envio. A nota vai por e-mail quando for emitida.'),
  R('emissor-nacional', 'fiscal', 'emissor nacional, portal da NFS-e, erro no portal, não consigo entrar no emissor',
    'O emissor nacional da NFS-e entra com certificado digital, gov.br ou usuário cadastrado. Se o portal estiver instável, tente mais tarde. Nunca mande senha por aqui.'),
  R('arquivos-do-mes', 'fiscal', 'falta XML, arquivos do mês, checklist do mês, o que falta mandar',
    'O Fiscal diz o que falta do mês pelo checklist. O dia de entregar: confirmar com a equipe.'),
  R('boleto-suspeito', 'fiscal', 'boleto de imposto por e-mail, guia estranha, boleto suspeito, é de vocês',
    'Se a guia não veio do escritório, não pague antes de o Fiscal conferir. Mande a foto ou o PDF por aqui.'),
  R('mei-das', 'fiscal', 'MEI, DAS do MEI, guia do MEI, boleto do MEI, microempreendedor',
    'O DAS do MEI vence todo dia 20 (se não for dia útil, no próximo) e é pago mesmo no mês sem faturamento. Dá para emitir no Portal do Empreendedor ou no app MEI. Se o escritório cuida do seu MEI, a guia vem por aqui; se não chegou, peça por aqui.'),
  R('mei-declaracao', 'fiscal', 'declaração anual do MEI, DASN-SIMEI, faturamento anual do MEI',
    'Todo ano, até 31 de maio, o MEI declara o faturamento do ano anterior (a DASN-SIMEI), mesmo se não faturou nada. Se o escritório cuida do seu MEI, mande o total faturado no ano, separando venda e serviço, e diga se teve funcionário.'),
  R('mei-limite', 'fiscal', 'MEI passou do limite, faturou mais que o limite, desenquadrar do MEI, virar ME, qual o limite do MEI',
    'O limite do MEI é de R$ 81 mil em 2026 e passa para R$ 110 mil em 2027. Quem abriu o MEI no meio do ano tem um limite menor, proporcional aos meses. Se passou ou está perto de passar, mande o faturamento mês a mês do ano, que a equipe avalia se precisa mudar de enquadramento.'),
  R('mei-abrir', 'fiscal', 'abrir MEI, virar MEI, posso ser MEI, como fazer o MEI',
    'Antes de abrir o MEI, é preciso ver se a atividade é permitida, se o faturamento cabe no limite e se você não é sócio ou titular de outra empresa. Conte por aqui o que pretende fazer e quanto espera faturar, que a equipe confere e orienta. Nunca mande a senha do gov.br por aqui.'),
  R('extrato-do-simples', 'fiscal', 'faturamento do mês, extrato do Simples, PGDAS, quanto paguei de imposto, receita do mês',
    'O faturamento e o imposto do mês ficam no extrato do Simples (PGDAS-D). Peça por aqui o extrato do mês que quiser, que a equipe manda.'),
  R('parcelamento', 'fiscal', 'parcelar dívida, parcelamento, imposto atrasado, débito em atraso',
    'Débitos em atraso podem, em muitos casos, ser parcelados; o Fiscal simula. A primeira parcela precisa ser paga no vencimento, incluir um débito novo exige refazer o parcelamento, e atrasar parcelas pode fazer perder. Número de parcelas e valores: confirmar com a equipe.'),
  R('intimacao', 'fiscal', 'termo de intimação, notificação, Cadin, carta da Receita, cobrança do governo',
    'Mande a foto ou o PDF da intimação por aqui. O Fiscal informa os débitos e o prazo, e pode atualizar as guias.'),
  R('planilha-de-retiradas', 'fiscal', 'retirada de lucros, planilha de retiradas, Reinf, extratos todo mês',
    'Todo mês, mande os extratos e a planilha das retiradas de lucros dos sócios. Imposto e limites sobre os lucros: confirmar com a equipe.'),
  R('regime-tributario', 'contabil', 'mudar para o Simples, lucro presumido, qual regime tributário, trocar de regime',
    'A troca de regime tributário tem época certa e precisa de análise. Fale por aqui que a equipe avalia o caso: confirmar com a equipe.'),
  R('abrir-empresa', 'contabil', 'abrir empresa, abertura de CNPJ, quero abrir uma empresa, documentos para abrir empresa',
    'Para abrir a empresa, a equipe precisa conversar antes sobre a atividade, onde vai funcionar, os sócios e o capital. Conte por aqui o que pretende fazer, que o Contábil marca a conversa e passa a lista de documentos.'),
  R('alteracao', 'contabil', 'alterar contrato social, mudar endereço da empresa, entrar ou sair sócio, mudar atividade, alteração contratual',
    'Mudança de endereço, sócios, atividade ou capital é feita por alteração contratual na Junta Comercial. Diga por aqui o que quer mudar, que o Contábil passa os documentos e o valor.'),
  R('baixa', 'contabil', 'fechar empresa, baixar CNPJ, encerrar a empresa, dar baixa na empresa',
    'Para encerrar a empresa, antes é preciso conferir as pendências (impostos, funcionários, declarações). Diga por aqui que quer encerrar, que o Contábil avalia o caso e passa o caminho.'),
  R('alvara', 'contabil', 'alvará, licença de funcionamento, bombeiros, vigilância sanitária',
    'Alvará e licenças dependem da Prefeitura e de outros órgãos (bombeiros, vigilância sanitária). Diga por aqui qual precisa, que a equipe orienta o caminho: confirmar com a equipe.'),
  R('balanco-anual', 'contabil', 'balanço anual, demonstrações contábeis, DRE, balanço para o banco, balanço no Simples, balanço para licitação',
    'O balanço e a DRE são feitos pelo Contábil, também para empresa do Simples. Se precisar de um para banco ou licitação, peça por aqui dizendo o período e para que é.'),
  R('licitacao', 'contabil', 'documentos para licitação, edital, habilitação, participar de licitação',
    'Para licitação, mande por aqui o edital (ou a parte da habilitação), que a equipe confere o que o escritório precisa preparar e quais certidões entram.'),
  R('taxas', 'fiscal', 'taxa, taxa de alvará, taxa ambiental, taxa de registro, boleto de taxa, o que é essa taxa',
    'Essas taxas são cobranças de órgãos públicos (a Prefeitura pelo alvará, o órgão ambiental, a Junta pelo registro), e não imposto do mês. Mande a foto ou o PDF da cobrança por aqui, que a equipe confirma o que é e se precisa pagar.'),
  R('certificado-digital', 'fiscal', 'certificado digital, onde fica o certificado, certificado vencendo, renovar certificado, assinatura gov.br, conta gov.br, token, e-CNPJ',
    'O uso do certificado digital ou da assinatura gov.br da empresa é combinado com a equipe. Certificado vencendo: renove e mande ao escritório do jeito que o Fiscal combinar. Nunca mande senha nem código do gov.br por aqui.'),
  R('cfop-devolucao', 'fiscal', 'CFOP de devolução, nota de devolução, devolver mercadoria, CFOP para devolver',
    'A nota de devolução cita a chave da nota original, e o imposto é abatido no mês da devolução. O CFOP depende de como a mercadoria entrou (com substituição tributária ou tributada): mande a nota de compra por aqui, que o Fiscal confirma antes de emitir.'),
  R('declaracao-de-faturamento', 'contabil', 'declaração de faturamento, relação de faturamento, faturamento para banco, financiamento',
    'A declaração de faturamento é feita pelo escritório. Peça por aqui dizendo o período e para quem é.'),
  R('irpf-socio', 'contabil', 'imposto de renda pessoa física, IRPF, declaração do sócio, imposto de renda do dono',
    'O escritório faz a declaração do imposto de renda dos sócios que contratam o serviço. Os documentos e o período de entrega: confirmar com a equipe, que manda a lista quando abrir a temporada.'),
  R('informe-de-rendimentos', 'contabil', 'informe de rendimentos, comprovante de rendimentos, pró-labore no imposto de renda',
    'O informe de rendimentos da empresa (pró-labore, lucros e salários) sai pelo escritório no começo do ano. Peça por aqui dizendo de qual pessoa e de qual ano.'),
  R('pro-labore', 'contabil', 'pró-labore, retirada do sócio, distribuição de lucros, quanto posso retirar',
    'Pró-labore é o pagamento do sócio que trabalha na empresa: tem desconto de INSS e, conforme o valor, de imposto de renda. A distribuição de lucros é a parte do lucro que a empresa apurou, e tem regras próprias. Para saber quanto dá para retirar, ou para mudar o valor do pró-labore, diga por aqui o que precisa, que o Contábil avalia a sua empresa. Evite retirar valor alto sem falar antes com o Contábil.'),
  R('honorarios', '', 'honorários, mensalidade do escritório, boleto do escritório, segunda via do boleto',
    'O boleto dos honorários vem por aqui e fica na Área do Cliente. Para a 2ª via, digite *menu* e escolha Boleto de honorários.'),
  R('area-do-cliente', '', 'área do cliente, site do escritório, senha, acessar documentos, login',
    'Na Área do Cliente ficam as guias, as certidões, os documentos e os boletos da empresa. Ela fica em https://nilmacontabilidade.com/cliente e abre com o e-mail e a senha. Para criar ou trocar a senha, digite o e-mail e toque em Primeiro acesso ou esqueceu a senha: o link chega no e-mail. Se não chegar, a equipe ajuda.'),
  R('fim-de-ano', '', 'fim de ano, fechamento do ano, recesso do escritório, o que mandar no fim do ano',
    'No fim do ano, além do de sempre, o escritório pede o inventário do estoque em 31/12 (a carta de balanço), até 10/01. No dia 24 de dezembro o atendimento vai até as 11h, no dia 31 até as 13h, e nos dias 25 de dezembro e 1º de janeiro não há expediente.'),
  R('endereco-e-horario', '', 'endereço do escritório, onde fica o escritório, localização, horário de atendimento, que horas abre, que horas fecha',
    'O escritório atende de segunda a quinta, das 7h30 às 18h, e na sexta, das 7h30 às 17h30. Não abre em fim de semana nem feriado. O endereço: confirmar com a equipe.'),
  // o DP: só o processo do escritório (o que mandar, com quem falar); a lei está na Legislação do DP, que já vai junto
  R('dp-admissao', 'dp', 'contratar funcionário, admissão, registrar empregado, documentos do funcionário novo',
    'Fale com o DP antes do primeiro dia de trabalho: o registro precisa estar enviado até o dia anterior ao início. Mande nome, cargo, salário, horário e data de início, e a foto ou o PDF de: RG e CPF, comprovante de endereço, título de eleitor, certidão de nascimento ou casamento, certidão e CPF dos filhos, se tiver, e dados da carteira de trabalho digital. O exame admissional é feito antes de começar. Se faltar algum documento, o DP avisa.'),
  R('dp-ferias', 'dp', 'marcar férias, programar férias do funcionário, aviso de férias',
    'Mande ao DP o nome do funcionário e as datas de início e fim. O funcionário precisa ser avisado com pelo menos 30 dias de antecedência, e as férias são pagas até 2 dias antes de começar. Elas não podem começar nos 2 dias antes de feriado ou da folga semanal. O DP confere, calcula e manda o aviso e o recibo para assinar.'),
  R('dp-rescisao', 'dp', 'demitir funcionário, desligamento, rescisão, mandar embora, pedido de demissão',
    'Antes de comunicar o funcionário, fale com o DP: diga o nome, se é pedido de demissão ou dispensa, com ou sem justa causa, se o aviso é trabalhado ou indenizado e o último dia. O DP calcula a rescisão e manda os documentos. O pagamento é feito em até 10 dias depois do fim do contrato.'),
  R('dp-folha', 'dp', 'folha de pagamento, o que mandar para a folha, horas extras, faltas, adiantamento, comissão',
    'Para a folha do mês, mande ao DP as variáveis: horas extras, faltas, atestados, adiantamentos, comissões e quem entrou ou saiu. O dia de enviar: confirmar com o DP.'),
  R('dp-holerite', 'dp', 'holerite, contracheque, recibo de pagamento do funcionário',
    'Os holerites saem pelo DP depois de fechar a folha e chegam por aqui e na Área do Cliente. Para pedir, digite *menu* e escolha Documentos do DP.'),
  R('dp-13', 'dp', 'décimo terceiro, 13º salário, primeira parcela, segunda parcela do 13',
    'O 13º é pago em duas parcelas: a primeira até 30 de novembro e a segunda até 20 de dezembro (se cair em dia sem banco, paga antes). O DP calcula e manda os recibos e as guias. Mande as variáveis do ano que faltarem (horas extras e comissões).'),
  R('dp-atestado', 'dp', 'atestado médico do funcionário, funcionário afastado, mandar atestado',
    'Mande ao DP a foto ou o PDF do atestado (legível, com a data, os dias e o médico) assim que receber. Afastamento longo tem procedimento próprio: o DP orienta.'),
  R('dp-guias-da-folha', 'dp', 'guia do FGTS, FGTS Digital, INSS da folha, DCTFWeb, guias da folha',
    'As guias da folha (FGTS e INSS) saem pelo DP depois de fechar a folha e chegam por aqui. Para ver, digite *menu* e escolha Guias do mês.'),
];

/**
 * Os rascunhos da reforma tributária (23/12/2026, o Vitor: "coloca algo sobre a reforma tributária também, para tirar dúvidas disso").
 * Entram na base como RASCUNHO: a Sona só usa depois que um Diretor conferir e aprovar na tela Base da IA. O primeiro jeito de
 * perguntar é o nome do tema na enquete dela (whatsappDuvida.ts); a resposta vai em mensagens curtas, uma por linha.
 */
export const SABER_DA_REFORMA: readonly ItemDoSaber[] = [
  R('reforma-o-que-muda', 'fiscal', 'O que muda com a reforma, o que é a reforma tributária, o que muda com a reforma tributária, como funciona a reforma tributária, o que muda para a minha empresa',
    'A reforma troca cinco tributos por dois. PIS e Cofins viram a CBS, que é federal, e ICMS e ISS viram o IBS, dos estados e municípios. Tem também o Imposto Seletivo, para produtos que fazem mal à saúde ou ao meio ambiente.\nA mudança é aos poucos, começou em 2026 com um período de teste e vai até 2033.\nO imposto passa a ser cobrado no destino, e o que a empresa paga nas compras vira crédito.'),
  R('reforma-quando', 'fiscal', 'Quando começa a valer, calendário da reforma, quando começa a reforma, prazo da reforma, datas da reforma, cronograma da reforma, quando muda o imposto',
    '2026 é o ano de teste, as notas já saem com a CBS e o IBS destacados, com alíquotas simbólicas.\nEm 2027 a CBS passa a valer de verdade e o PIS e a Cofins acabam.\nDe 2029 a 2032 o ICMS e o ISS vão diminuindo e o IBS vai subindo, e em 2033 fica só o modelo novo.'),
  R('reforma-simples', 'fiscal', 'Simples Nacional na reforma, o Simples vai acabar, como fica o Simples na reforma, reforma e Simples Nacional, sou do Simples o que muda, Simples por fora',
    'O Simples Nacional continua existindo.\nO que muda é que a empresa do Simples vai poder escolher pagar a CBS e o IBS por fora do DAS. Isso pode valer a pena para quem vende para outras empresas, porque o cliente aproveita um crédito maior.\nSe compensa ou não depende de para quem você vende e de quanto compra, por isso vale fazer a conta com os números da empresa.'),
  R('reforma-mei', 'fiscal', 'MEI na reforma, o MEI vai acabar, como fica o MEI na reforma, reforma e MEI, sou MEI o que muda',
    'O MEI continua, com a guia mensal em valor fixo.\nA CBS e o IBS entram dentro dessa guia, sem cálculo separado.\nO que merece atenção é a nota fiscal, que ganha campos novos, e o limite de faturamento do ano.'),
  R('reforma-nota-fiscal', 'fiscal', 'Nota fiscal na reforma, o que muda na nota fiscal, campos novos da nota, CBS e IBS na nota, nota fiscal com IBS e CBS, minha nota vai mudar',
    'As notas ganham campos novos para a CBS e o IBS, com o código de classificação de cada produto ou serviço.\nO sistema emissor precisa estar atualizado para preencher esses campos.\nSe você emite pelo seu sistema, vale confirmar com o fornecedor dele se já está pronto.'),
  R('reforma-split-payment', 'fiscal', 'Split payment, o que é split payment, pagamento dividido, imposto separado na hora do pagamento',
    'No split payment o imposto é separado na hora em que o cliente paga. O valor do tributo vai direto para o governo e a empresa recebe o líquido.\nIsso mexe no caixa, porque o dinheiro do imposto não passa mais pela conta da empresa.\nA implantação é aos poucos e começa pelas vendas entre empresas.'),
  R('reforma-preco', 'fiscal', 'Meu imposto vai aumentar, vou pagar mais imposto, a reforma aumenta o imposto, como fica o meu preço, preciso mudar o meu preço, imposto vai subir',
    'Depende do que a empresa vende e do regime dela. Alguns setores têm alíquota reduzida, como saúde, educação e alimentos, e outros podem pagar mais.\nComo o imposto passa a ser cobrado por fora do preço, vale rever a formação de preço e os contratos longos.\nO jeito certo de saber é simular com os números da sua empresa.'),
];

/** o que entra na Base da IA como rascunho para quem já tem a base gravada (lerSaber) */
export const SABER_SUGERIDO: readonly ItemDoSaber[] = SABER_DA_REFORMA;
