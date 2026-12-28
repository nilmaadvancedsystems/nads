// As contas das seções que vieram do protótipo do Vitor (16/10/2026) e ainda não estão no core: o certificado, o resumo do
// pessoal, o filtro dos documentos, os avisos do sino e o texto dos pedidos do pessoal (admissão, férias e demissão viram
// um chamado do tipo certo com os dados no texto). Funções puras, testadas em regras.test.ts.
import type { areaCliente as ac } from '@nads/core';
import { areaCliente as acValor, empresas } from '@nads/core';
const certidaoParaAvisar = acValor.certidaoParaAvisar;
import type { CertificadoDigital, DocumentoDoCliente, EstadoDaArea } from './areaCliente';

const DIA = 86_400_000;
const meioDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime();
const deIso = (iso: string) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d, 12); };
export const dataBr = (iso: string) => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '';
export const chaveDoMes = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');

/** O WhatsApp do escritório, um só para tudo: quem atende é a Sona (28/12/2026: "tudo vai ser o mesmo numero por conta da sona"). */
export const WHATSAPP_DO_ESCRITORIO = '(38) 98422-1364';

/** O link do WhatsApp do escritório (wa.me com o 55 do Brasil na frente); '' quando não tem número que sirva. */
export function linkDoWhatsapp(numero: string | undefined): string {
  const d = String(numero ?? '').replace(/\D/g, '');
  if (d.length < 10) return '';
  return 'https://wa.me/' + (d.startsWith('55') && d.length > 11 ? d : '55' + d);
}

/** Quanto falta para o certificado vencer e o tom do aviso: vencido, vence em até 30 dias, ou em ordem. */
export function situacaoDoCertificado(c: CertificadoDigital, hoje: Date): { dias: number; tom: 'ok' | 'warn' | 'bad'; texto: string } {
  const dias = Math.round((deIso(c.validoAte).getTime() - meioDia(hoje)) / DIA);
  if (dias < 0) return { dias, tom: 'bad', texto: 'Venceu em ' + dataBr(c.validoAte) + '. Sem ele o escritório não consegue entregar as declarações.' };
  if (dias <= 30) return { dias, tom: 'warn', texto: 'Vence em ' + dataBr(c.validoAte) + (dias === 0 ? ' (hoje)' : ' (faltam ' + dias + (dias === 1 ? ' dia' : ' dias') + ')') + '. Renove antes.' };
  return { dias, tom: 'ok', texto: 'Válido até ' + dataBr(c.validoAte) + '.' };
}

/** Os números do pessoal: ativos, de férias, a folha (soma dos salários) e as admissões no ano. */
export function resumoDoPessoal(p: ac.ResumoDoPessoal | null, hoje: Date) {
  const ano = String(hoje.getFullYear());
  const fs = p?.funcionarios ?? [];
  return {
    ativos: fs.filter(f => f.ativo).length,
    /** a remuneração dos ativos no mês da guia mais nova (a base do FGTS) */
    folha: p?.total ?? 0,
    competencia: p?.competencia ?? '',
    /** quem entrou no registro neste ano (a primeira guia em que aparece) */
    admissoesNoAno: fs.filter(f => f.ativo && f.desde.startsWith(ano)).length,
    /** quem estava e saiu da guia */
    saidas: fs.filter(f => !f.ativo).length,
  };
}

/** O tipo do arquivo pelo nome (o Blob do download). */
export function mimeDoArquivo(nome: string): string {
  const ext = (/\.([a-z0-9]{2,5})$/i.exec(nome)?.[1] || '').toLowerCase();
  return ({ pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel',
    doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', txt: 'text/plain' } as Record<string, string>)[ext] || 'application/octet-stream';
}

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Os documentos que passam no filtro (busca no nome e na descrição, área e mês), os mais novos primeiro. */
export function filtrarDocumentos(docs: DocumentoDoCliente[], f: { busca: string; area: string; mes: string }): DocumentoDoCliente[] {
  const b = sem(f.busca.trim());
  return docs
    .filter(d => (!f.area || d.area === f.area) && (!f.mes || d.competencia === f.mes) && (!b || sem(d.nome + ' ' + d.descricao).includes(b)))
    .sort((a, z) => z.enviadoEm.localeCompare(a.enviadoEm));
}

/** Os meses que têm documento, o mais novo primeiro (para o filtro). */
export function mesesDosDocumentos(docs: DocumentoDoCliente[]): string[] {
  return [...new Set(docs.map(d => d.competencia).filter(Boolean))].sort().reverse();
}

const MESES_POR_EXTENSO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** 'aaaa-mm' → "outubro" */
export const mesPorExtenso = (competencia: string) => MESES_POR_EXTENSO[Number(competencia.slice(5, 7)) - 1] ?? competencia;

export interface Notificacao {
  /** o pedido de documento que o aviso já abre preenchido (28/12/2026) */
  pedir?: { documento: string; detalhe: string };
  id: string; titulo: string; texto: string; ir: 'documentos' | 'guias' | 'chamados' | 'mandei';
  /** o pedido do Mandei: o código do link do formulário (plano do Acessórias, 17/11/2026, fichas o-que-falta-mandar e pedidos-do-mandei; frase do dono: "No sino") */
  codigo?: string;
  /** o que falta mandar: a janela de envio abre neste tipo */
  enviar?: ac.TipoDeEnvio;
  /** o recusado: o prefixo que o nome do reenvio leva de novo (a aplicação, a guia do comprovante) */
  prefixo?: string;
  /** "O escritório respondeu": a solicitação que o aviso abre */
  chamado?: string;
  /** a entrega que o cliente confirma que recebeu (plano do Acessórias, 18/11/2026, ficha confirmar-entrega) */
  confirmarEntrega?: string;
  /** o comunicado do escritório (22/11/2026, ficha comunicados): abre o texto inteiro */
  comunicado?: { titulo: string; texto: string };
  /** o documento do mês que falta (22/11/2026, Documentos do cliente): a janela tem o envio e o "Não tive movimento" */
  pendencia?: { tipo: ac.TipoDeEnvio; prefixo?: string; competencia: string; mes: string };
}

/** O que o sino mostra: guias vencidas ou que vencem hoje, documentos novos, chamados respondidos e o certificado perto de vencer. */
export function notificacoes(e: Pick<EstadoDaArea, 'guias' | 'documentos' | 'chamados' | 'certificado'> & Partial<Pick<EstadoDaArea, 'avisos' | 'tickets' | 'entregas' | 'envios' | 'comunicados'>>, hoje: Date, rotuloDaGuia: (g: ac.GuiaDoCliente) => string): Notificacao[] {
  const lista: Notificacao[] = [];
  for (const g of e.guias) {
    if (g.situacao === 'vencida') lista.push({ id: 'g-' + g.id, titulo: rotuloDaGuia(g) + ' vencida', texto: 'Venceu em ' + g.vencimento, ir: 'guias' });
    else if (g.situacao === 'vence hoje') lista.push({ id: 'g-' + g.id, titulo: rotuloDaGuia(g) + ' vence hoje', texto: 'Vencimento ' + g.vencimento, ir: 'guias' });
  }
  const novos = e.documentos.filter(d => d.novo);
  if (novos.length) lista.push({ id: 'docs-' + novos.map(d => d.id).join('.'), titulo: novos.length === 1 ? 'Documento novo' : novos.length + ' documentos novos', texto: novos.map(d => d.nome).slice(0, 2).join(', ') + (novos.length > 2 ? ' e mais ' + (novos.length - 2) : ''), ir: 'documentos' });
  for (const c of e.chamados) {
    if (c.situacao === 'respondido') lista.push({ id: 'c-' + c.id + '-' + c.mensagens.length, titulo: 'O escritório respondeu', texto: c.titulo, ir: 'chamados', chamado: c.id });
  }
  // o que o escritório espera do cliente (plano do Acessórias, 17/11/2026, fichas o-que-falta-mandar e pedidos-do-mandei; frase do dono: "No sino"): o documento do mês que falta (abre o
  // envio no tipo certo) e o pedido do Mandei (abre o formulário). Mandou ou respondeu, o aviso some sozinho.
  for (const a of e.avisos ?? []) {
    const pend = acValor.envioDaPendencia(a.id);
    lista.push({ id: 'p-' + a.id, titulo: 'Falta enviar', texto: a.titulo, ir: a.ir === 'chamados' ? 'chamados' : 'documentos', ...(a.tipo ? { enviar: a.tipo } : {}),
      ...(pend ? { pendencia: { tipo: pend.tipo, ...(pend.prefixo ? { prefixo: pend.prefixo } : {}), competencia: pend.competencia, mes: mesPorExtenso(pend.competencia) } } : {}) });
  }
  for (const t of e.tickets ?? []) {
    const ate = /^\d{4}-\d{2}-\d{2}/.test(t.validoAte) ? ' · até ' + t.validoAte.slice(8, 10) + '/' + t.validoAte.slice(5, 7) : '';
    lista.push({ id: 't-' + t.codigo + '-' + t.faltam + '-' + t.refazer, titulo: t.refazer ? 'O escritório pediu de novo' : 'O escritório pediu', texto: t.assunto + ate, ir: 'mandei', codigo: t.codigo });
  }
  // os comunicados do escritório (22/11/2026, ficha comunicados): o título no sino; o texto inteiro ao abrir
  for (const c of e.comunicados ?? []) lista.push({ id: 'com-' + c.id, titulo: 'Comunicado do escritório', texto: c.titulo, ir: 'documentos', comunicado: { titulo: c.titulo, texto: c.texto } });
  // o documento recusado pelo escritório, com o motivo (22/11/2026, Documentos do cliente): até 30 dias depois da recusa;
  // abre o envio no mesmo tipo para mandar de novo
  for (const r of e.envios ?? []) {
    if (!r.recusa) continue;
    const quando = Date.parse(r.recusa.em || r.recebidoEm);
    if (Number.isFinite(quando) && hoje.getTime() - quando > 30 * 864e5) continue;
    const prefixo = acValor.prefixoDoReenvio(r.tipo, r.nome);
    lista.push({ id: 'rec-' + r.id, titulo: 'Documento recusado', texto: r.nome + ': ' + r.recusa.motivo, ir: 'documentos', enviar: r.tipo, ...(prefixo ? { prefixo } : {}) });
  }
  // a entrega que espera o cliente confirmar (plano do Acessórias, 18/11/2026, ficha confirmar-entrega)
  for (const en of e.entregas ?? []) lista.push({ id: 'ent-' + en.id, titulo: 'Entrega para confirmar', texto: en.titulo + ': toque para confirmar que recebeu', ir: 'documentos', confirmarEntrega: en.id });
  // a certidão vencida ou que vence em até 15 dias (plano do Acessórias, 18/11/2026, ficha certidoes)
  const hojeIso = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0') + '-' + String(hoje.getDate()).padStart(2, '0');
  for (const d of e.documentos) {
    const s = d.pasta === 'certidoes' ? certidaoParaAvisar(d.validoAte, hojeIso) : null;
    if (s) lista.push({ id: 'cnd-' + d.id + '-' + d.validoAte, titulo: d.nome + (s === 'vencida' ? ' vencida' : ' perto de vencer'), texto: (s === 'vencida' ? 'Venceu em ' : 'Vale até ') + (d.validoAte ?? '').split('-').reverse().join('/') + '. Peça uma nova ao escritório.', ir: 'chamados', pedir: { documento: documentoDaCertidao(d.nome), detalhe: d.nome + ' nova.' } });
  }
  if (e.certificado) {
    const s = situacaoDoCertificado(e.certificado, hoje);
    if (s.tom !== 'ok') lista.push({ id: 'cert-' + e.certificado.validoAte, titulo: 'Certificado digital ' + (s.tom === 'bad' ? 'vencido' : 'perto de vencer'), texto: s.texto, ir: 'chamados', pedir: { documento: 'Outro documento', detalhe: 'Quero renovar o certificado digital.' } });
  }
  return lista;
}

// ---------------------------------- os pedidos do pessoal ----------------------------------

export interface PedidoDeAdmissao {
  nome: string; cpf: string; cargo: string; salario: string; inicio: string; contrato: string; observacoes: string;
  /** (26/11/2026) o que a pré-admissão do SCI pede a mais: o nascimento (obrigatório), o PIS (opcional) e como recebe
   *  (mensalista, horista...). Opcionais no tipo porque o rascunho antigo de um pedido não tem. */
  nascimento?: string; pis?: string; recebePor?: string;
  /** (26/11/2026: "quero verificacao na tela de registro, que nao deixa nem passar") o cadastro completo que o RH NET exige
   *  para liberar: a pessoa, o documento, o endereço e a jornada (as opções vêm do core, sci.integracao.OPCOES_DA_ADMISSAO) */
  sexo?: string; estadoCivil?: string; racaCor?: string; escolaridade?: string; maeNome?: string; nascCidade?: string; nascUf?: string;
  rg?: string; rgOrgao?: string; rgUf?: string; rgEmissao?: string;
  celular?: string; cep?: string; logradouroTipo?: string; logradouro?: string; numero?: string; complemento?: string; bairro?: string; cidade?: string; uf?: string;
  horasSemana?: string; noturno?: string;
  /** (26/11/2026) completar uma admissão que já está no sistema de folha (o número dela lá): vai liberada para o DP importar */
  idNoRhNet?: string;
  /** a foto do funcionário, opcional (o JPEG 256×256 em base64, sem o prefixo data:) */
  foto?: string;
}
export interface PedidoDeFerias { empregado: string; inicio: string; dias: string; adiantar13: boolean; observacoes: string }
export interface PedidoDeDemissao { empregado: string; ultimoDia: string; motivo: string; aviso: string; observacoes: string }

const DATA = /^\d{2}\/\d{2}\/\d{4}$/;
const linhas = (titulo: string, campos: [string, string][]) => [titulo, '', ...campos.filter(([, v]) => v.trim()).map(([k, v]) => k + ': ' + v.trim())].join('\n');

/** Confere o pedido de admissão; devolve o erro em português, ou '' se está bom. */
export function erroDaAdmissao(p: PedidoDeAdmissao): string {
  if (!p.nome.trim()) return 'Escreva o nome do novo funcionário.';
  // (25/11/2026) o CPF é obrigatório: o pedido vai direto para o sistema de folha (RH NET), que não aceita sem ele
  if (!empresas.cadastro.cpfValido(p.cpf)) return p.cpf.trim() ? 'Confira o CPF: os números não batem.' : 'Escreva o CPF do novo funcionário.';
  const nascimento = deBr(p.nascimento ?? '');
  if (!nascimento) return 'Escreva a data de nascimento (dd/mm/aaaa).';
  const inicio = deBr(p.inicio);
  if (inicio && nascimento.getFullYear() > inicio.getFullYear() - 14) return 'Confira a data de nascimento: a pessoa precisa ter pelo menos 14 anos.';
  // o cadastro completo, na ordem da tela (o RH NET não libera sem isto)
  const vazio = (v?: string) => !(v ?? '').trim();
  if (vazio(p.sexo)) return 'Escolha o sexo.';
  if (vazio(p.estadoCivil)) return 'Escolha o estado civil.';
  if (vazio(p.racaCor)) return 'Escolha a raça/cor (pode ser "Não quero informar").';
  if (vazio(p.escolaridade)) return 'Escolha a escolaridade.';
  if ((p.maeNome ?? '').trim().length < 3) return 'Escreva o nome da mãe.';
  if (vazio(p.nascCidade) || vazio(p.nascUf)) return 'Escreva a cidade e a UF de nascimento.';
  if (vazio(p.rg)) return 'Escreva o número do RG.';
  if (vazio(p.rgOrgao) || vazio(p.rgUf)) return 'Escreva o órgão emissor e a UF do RG.';
  const emissao = deBr(p.rgEmissao ?? '');
  if (!emissao || emissao.getTime() > Date.now()) return 'Escreva a data de emissão do RG (dd/mm/aaaa).';
  if ((p.pis ?? '').trim() && (p.pis ?? '').replace(/\D/g, '').length !== 11) return 'Confira o PIS: são 11 números.';
  const cel = (p.celular ?? '').replace(/\D/g, '');
  if (cel.length < 10 || cel.length > 11) return 'Escreva o celular com DDD.';
  if ((p.cep ?? '').replace(/\D/g, '').length !== 8) return 'Confira o CEP: são 8 números.';
  if (vazio(p.logradouro)) return 'Escreva a rua (o logradouro) do endereço.';
  if (vazio(p.numero)) return 'Escreva o número do endereço (ou S/N).';
  if (vazio(p.bairro)) return 'Escreva o bairro.';
  if (vazio(p.cidade) || vazio(p.uf)) return 'Escreva a cidade e a UF do endereço.';
  if (!p.cargo.trim()) return 'Escolha o cargo.';
  if (!(valorDoSalario(p.salario) > 0)) return 'Escreva o salário.';
  if (!DATA.test(p.inicio)) return 'Escreva a data de início (dd/mm/aaaa).';
  const horas = Number((p.horasSemana ?? '').replace(',', '.'));
  if (!(horas > 0 && horas <= 44)) return 'Escreva as horas por semana (até 44).';
  return '';
}
/** '2500.00' vira '2500,00' (o ponto nos centavos ia como 250 mil para a folha); '2.500' continua dois mil e quinhentos */
const comVirgula = (t: string) => { const s = String(t ?? ''); return s.includes(',') ? s : s.replace(/\.(\d{1,2})(?!\d)/, ',$1'); };
/** '2.000,50' ou 'R$ 2000' em número (0 quando não dá) */
const valorDoSalario = (t: string) => { const n = Number(comVirgula(t).replace(/[^\d,]/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
export function textoDaAdmissao(p: PedidoDeAdmissao): string {
  return linhas((p.idNoRhNet ? 'Completar admissão: ' : 'Admissão: ') + p.nome.trim() + ' (' + p.cargo.trim() + ')', [
    ['ID no RH NET', p.idNoRhNet ?? ''],
    ['Nome completo', p.nome], ['CPF', p.cpf], ['Nascimento', p.nascimento ?? ''],
    ['Sexo', p.sexo ?? ''], ['Estado civil', p.estadoCivil ?? ''], ['Raça/cor', p.racaCor ?? ''], ['Escolaridade', p.escolaridade ?? ''],
    ['Nome da mãe', p.maeNome ?? ''], ['Cidade de nascimento', p.nascCidade && p.nascUf ? p.nascCidade.trim() + '/' + p.nascUf : ''],
    ['RG', p.rg ?? ''], ['Órgão emissor', p.rgOrgao ?? ''], ['UF do RG', p.rgUf ?? ''], ['Emissão do RG', p.rgEmissao ?? ''], ['PIS', p.pis ?? ''],
    ['Celular', p.celular ?? ''], ['CEP', p.cep ?? ''], ['Tipo de logradouro', p.logradouroTipo ?? ''], ['Logradouro', p.logradouro ?? ''],
    ['Número', p.numero ?? ''], ['Complemento', p.complemento ?? ''], ['Bairro', p.bairro ?? ''], ['Cidade', p.cidade && p.uf ? p.cidade.trim() + '/' + p.uf : ''],
    ['Cargo', p.cargo], ['Salário', comVirgula(p.salario)], ['Recebe por', p.recebePor ?? ''], ['Início', p.inicio], ['Contrato', p.contrato],
    ['Horas por semana', p.horasSemana ?? ''], ['Trabalha à noite', p.noturno ?? ''], ['Observações', p.observacoes],
  ]);
}

export function erroDasFerias(p: PedidoDeFerias): string {
  if (!p.empregado) return 'Escolha o funcionário.';
  if (!DATA.test(p.inicio)) return 'Marque no calendário o primeiro dia das férias.';
  // as partes (art. 134 da CLT): cada uma com pelo menos 5 dias; no máximo os 30 do período
  const dias = Number(/\d+/.exec(p.dias)?.[0] ?? 30);
  if (dias < 5) return 'Cada parte das férias tem pelo menos 5 dias.';
  if (dias > 30) return 'As férias têm no máximo 30 dias.';
  return '';
}
// ------------------------------------------------------------------ as contas que a janela mostra enquanto preenche
// (13/11/2026: "melhore visualmente esses dois, principalmente a parte de programar férias")
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const deBr = (br: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br); if (!m) return null; const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 12); return d.getDate() === Number(m[1]) ? d : null; };
const maisDias = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const brCurto = (d: Date) => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
const comSemana = (d: Date) => SEMANA[d.getDay()] + ', ' + brCurto(d) + '/' + d.getFullYear();

/** As férias pedidas, contadas: de quando a quando, a volta, o pagamento (até 2 dias antes, art. 145 da CLT; no fim de semana, na sexta), os dias
 *  vendidos e os avisos (a data que já passou, menos de 30 dias de aviso, começar na sexta ou no sábado). Sem a data, null. */
export function contaDasFerias(p: Pick<PedidoDeFerias, 'inicio' | 'dias'>, hoje: Date, limite = ''): { de: string; ate: string; dias: number; vende: number; volta: string; pagarAte: string; avisos: string[] } | null {
  const inicio = deBr(p.inicio);
  if (!inicio) return null;
  const dias = Number(/\d+/.exec(p.dias)?.[0] ?? 30);
  const vende = Number(/vender (\d+)/.exec(p.dias)?.[1] ?? 0);
  const fim = maisDias(inicio, dias - 1), volta = maisDias(inicio, dias);
  // o pagamento até 2 dias antes; caindo no fim de semana, na sexta antes
  let pagar = maisDias(inicio, -2);
  while (pagar.getDay() === 0 || pagar.getDay() === 6) pagar = maisDias(pagar, -1);
  const avisos: string[] = [];
  const faltam = Math.round((meioDia(inicio) - meioDia(hoje)) / DIA);
  if (faltam < 0) avisos.push('Essa data já passou.');
  else if (faltam < 30) avisos.push('Faltam ' + faltam + (faltam === 1 ? ' dia' : ' dias') + ': a lei pede o aviso de férias 30 dias antes. O escritório confere se dá.');
  // (13/11/2026: "e se o cliente quiser dar só 7 dias?") pode, como uma das partes: até 3, uma com 14 ou mais e as outras com 5 ou mais
  if (dias < 5) avisos.push('Menos de 5 dias não pode: cada parte das férias tem pelo menos 5 dias.');
  else if (dias > 30) avisos.push('Passa de 30 dias: as férias de um período têm no máximo 30.');
  else if (dias < 14) avisos.push('Com ' + dias + ' dias, esta é uma das partes: a lei deixa dividir as férias em até 3, uma com pelo menos 14 dias e as outras com pelo menos 5.');
  if (inicio.getDay() === 5 || inicio.getDay() === 6) avisos.push((inicio.getDay() === 5 ? 'Começa na sexta' : 'Começa no sábado') + ': para quem folga no domingo, as férias não podem começar nos dois dias antes da folga.');
  // o limite do período da pessoa ('aaaa-mm'): o que passar do fim desse mês é pago em dobro (art. 137 da CLT)
  if (/^\d{4}-\d{2}$/.test(limite) && fim > new Date(Number(limite.slice(0, 4)), Number(limite.slice(5, 7)), 0, 23)) avisos.push('Termina depois de ' + limite.slice(5, 7) + '/' + limite.slice(0, 4) + ', o limite do período: os dias que passarem são pagos em dobro.');
  return { de: brCurto(inicio), ate: brCurto(fim) + '/' + fim.getFullYear(), dias, vende, volta: comSemana(volta), pagarAte: comSemana(pagar), avisos };
}

/** A admissão pedida, contada: o prazo do eSocial (o dia antes do primeiro dia), o fim da experiência (45 + 45) e o aviso
 *  quando está em cima da hora. Sem a data, null. */
export function contaDaAdmissao(p: Pick<PedidoDeAdmissao, 'inicio' | 'contrato'>, hoje: Date): { registrarAte: string; experiencia: string; aviso: string } | null {
  const inicio = deBr(p.inicio);
  if (!inicio) return null;
  const faltam = Math.round((meioDia(inicio) - meioDia(hoje)) / DIA);
  const experiencia = /experi/i.test(p.contrato) ? 'Experiência até ' + brCurto(maisDias(inicio, 44)) + ', prorrogável até ' + comSemana(maisDias(inicio, 89)) : '';
  const aviso = faltam < 0 ? 'Essa data já passou: o registro fica atrasado no eSocial.' : faltam < 2 ? 'Em cima da hora: envie hoje para dar tempo de registrar.' : '';
  return { registrarAte: comSemana(maisDias(inicio, -1)), experiencia, aviso };
}

export function textoDasFerias(p: PedidoDeFerias): string {
  return linhas('Férias: ' + p.empregado + ' a partir de ' + p.inicio, [
    ['Funcionário', p.empregado], ['Início', p.inicio], ['Dias', p.dias], ['Adiantar metade do 13º', p.adiantar13 ? 'Sim' : 'Não'], ['Observações', p.observacoes],
  ]);
}

/**
 * Os motivos da demissão explicados (23/11/2026: "se a pessoa nao entender, como ela vai preencher isso?"): cada um com uma
 * frase do que é e do que acontece, e os avisos prévios que cabem nele ([] = não tem aviso, ou o escritório decide). Os
 * valores são os mesmos de antes (o texto que chega ao escritório não muda).
 */
export const MOTIVOS_DA_DEMISSAO: readonly { valor: string; titulo: string; explica: string; avisos: readonly string[] }[] = [
  { valor: 'Dispensa sem justa causa', titulo: 'A empresa quer desligar', explica: 'Sem falta grave, o caso mais comum. A empresa paga o aviso e a multa de 40% do FGTS.', avisos: ['Trabalhado', 'Indenizado'] },
  { valor: 'O funcionário pediu demissão', titulo: 'O funcionário pediu para sair', explica: 'Foi ele quem quis sair. Não tem multa do FGTS e ele não saca o saldo.', avisos: ['Trabalhado', 'Dispensado'] },
  { valor: 'Acordo entre as partes', titulo: 'Os dois combinaram a saída', explica: 'A empresa e o funcionário concordam. A multa do FGTS cai para 20% e ele saca parte do saldo.', avisos: ['Trabalhado', 'Indenizado'] },
  { valor: 'Fim do contrato de experiência', titulo: 'Acabou a experiência', explica: 'O contrato de experiência (até 90 dias) terminou e a empresa não vai continuar. Sem aviso e sem multa.', avisos: [] },
  { valor: 'Dispensa com justa causa', titulo: 'Justa causa', explica: 'Só por falta grave e comprovada (abandono, furto, agressão). Fale antes com o escritório.', avisos: [] },
  { valor: 'Ainda não sei', titulo: 'Ainda não sei', explica: 'O escritório entra em contato para entender o caso e dizer o melhor caminho.', avisos: [] },
];

/** Os avisos prévios explicados. */
export const AVISOS_DA_DEMISSAO: Record<string, string> = {
  Trabalhado: 'O funcionário continua trabalhando durante o aviso (30 dias, e mais 3 por ano de casa) e sai no fim.',
  Indenizado: 'O funcionário sai já, e a empresa paga os dias do aviso junto com a rescisão.',
  Dispensado: 'A empresa libera o funcionário de cumprir o aviso, sem descontar nada dele.',
  'Não sei': 'O escritório diz qual é o melhor na resposta.',
};

/** Os avisos que cabem no motivo, com o "Não sei" no fim ([] = o campo some). */
export function avisosDoMotivo(motivo: string): string[] {
  const m = MOTIVOS_DA_DEMISSAO.find(x => x.valor === motivo);
  return m && m.avisos.length ? [...m.avisos, 'Não sei'] : [];
}

export function erroDaDemissao(p: PedidoDeDemissao): string {
  if (!p.empregado) return 'Escolha o funcionário.';
  if (!DATA.test(p.ultimoDia)) return 'Escreva o último dia de trabalho (dd/mm/aaaa).';
  if (!p.motivo) return 'Escolha o motivo.';
  return '';
}
export function textoDaDemissao(p: PedidoDeDemissao): string {
  // o aviso só vai quando cabe no motivo (na justa causa e no fim da experiência não tem)
  const aviso = avisosDoMotivo(p.motivo).includes(p.aviso) ? p.aviso : '';
  return linhas('Demissão: ' + p.empregado + ' (último dia ' + p.ultimoDia + ')', [
    ['Funcionário', p.empregado], ['Último dia', p.ultimoDia], ['Motivo', p.motivo], ['Aviso prévio', aviso], ['Observações', p.observacoes],
  ]);
}

/**
 * O texto do chamado aberto pela tela de Solicitações: o título resumido na primeira linha (o core tira o título do chamado
 * dela), depois o pedido; a prioridade e o anexo vão no fim.
 */
/** Os documentos que o cliente pede em Solicitações › Pedir um documento (23/11/2026: "cada solicitação tenha uma tela
 *  diferente"). */
export const DOCUMENTOS_PARA_PEDIR = [
  'Certidão negativa federal', 'Certidão negativa estadual', 'Certidão negativa municipal', 'Certidão do FGTS', 'Certidão trabalhista',
  'Guia nova (segunda via)', 'Declaração de faturamento', 'Outro documento',
] as const;

/** "Certidão Federal" -> o item da lista de documentos para pedir. */
export function documentoDaCertidao(nome: string): (typeof DOCUMENTOS_PARA_PEDIR)[number] {
  return /fgts|crf/i.test(nome) ? 'Certidão do FGTS' : /trabalh|cndt/i.test(nome) ? 'Certidão trabalhista' : /estadual/i.test(nome) ? 'Certidão negativa estadual'
    : /municipal/i.test(nome) ? 'Certidão negativa municipal' : /federal/i.test(nome) ? 'Certidão negativa federal' : 'Outro documento';
}

/** O texto do pedido de documento: o documento na primeira linha (vira o título), o prazo e os detalhes. */
export function textoDoPedidoDeDocumento(documento: string, prazo: string, detalhes: string, prioridade: string, anexo: string): string {
  const corpo = [prazo ? 'Preciso até: ' + prazo : '', detalhes.trim()].filter(Boolean).join('\n');
  return textoDoChamado(documento, corpo, prioridade, anexo);
}

/** Confere o pedido de documento; '' quando está bom. */
export function erroDoPedidoDeDocumento(documento: string, detalhes: string): string {
  if (!documento) return 'Escolha o documento.';
  if (documento === 'Outro documento' && !detalhes.trim()) return 'Conte qual documento você precisa.';
  return '';
}

export function textoDoChamado(titulo: string, texto: string, prioridade: string, anexo: string): string {
  const extras = [prioridade && prioridade !== 'Normal' ? 'Prioridade: ' + prioridade : '', anexo ? 'Anexo enviado: ' + anexo : ''].filter(Boolean);
  const corpo = [titulo.trim(), texto.trim()].filter(Boolean).join('\n\n');
  return corpo + (extras.length ? '\n\n' + extras.join('\n') : '');
}

// ---------------------------------- o PDF da guia em pedaços ----------------------------------

/** Um pedaço do PDF como o robô grava em areasCliente/{token}/guias/{id}/pdf/{n}: n começa em 0, de 0 a total-1. */
export interface PedacoDoPdf { base64: string; n: number; total: number }

/**
 * Junta os pedaços do PDF na ordem (n = 0 até total-1). Devolve null se falta algum, se sobram pedaços ou se o total não
 * bate entre eles (o PDF ficaria quebrado). Para o repositório do banco, quando a Área do Cliente ler o espelho de verdade.
 */
export function juntarPedacosDoPdf(pedacos: PedacoDoPdf[], tipo = 'application/pdf'): Blob | null {
  if (!pedacos.length) return null;
  const total = pedacos[0].total;
  if (!Number.isInteger(total) || total < 1 || pedacos.length !== total || pedacos.some(p => p.total !== total)) return null;
  const ordem = [...pedacos].sort((a, b) => a.n - b.n);
  if (ordem.some((p, i) => p.n !== i)) return null;
  const partes = ordem.map(p => Uint8Array.from(atob(p.base64), c => c.charCodeAt(0)));
  return new Blob(partes, { type: tipo });
}

// ─── as solicitações sem chat (11/11/2026) ──────────────────────────────────
// "Por existir o WhatsApp, não precisa de um chat; um sistema de requisições já serve; o chat só fica bom no PC". A
// solicitação mostra o pedido, a situação em passos e a resposta do escritório; para conversar, o WhatsApp com o assunto.

/** Os passos da solicitação: Recebida › Em andamento › Respondida (ou Concluída). */
export const PASSOS_DA_SOLICITACAO = ['Recebida', 'Em andamento', 'Pronta'] as const;

/** Em que passo a solicitação está (0, 1 ou 2) e o rótulo do último: Respondida ou Concluída. */
export function passoDaSolicitacao(situacao: ac.SituacaoDoChamado): { passo: number; rotulo: string } {
  if (situacao === 'aberto') return { passo: 0, rotulo: 'Recebida' };
  if (situacao === 'em andamento') return { passo: 1, rotulo: 'Em andamento' };
  return { passo: 2, rotulo: situacao === 'concluido' ? 'Concluída' : 'Respondida' };
}

/** O pedido do cliente (as mensagens dele, na ordem) e as respostas do escritório, sem o formato de conversa. */
export function partesDaSolicitacao(c: Pick<ac.ChamadoDoCliente, 'mensagens'>): { pedido: string; complementos: string[]; respostas: { texto: string; em: string; autor: string }[] } {
  const doCliente = c.mensagens.filter(m => m.de === 'cliente');
  return {
    pedido: doCliente[0]?.texto ?? '',
    complementos: doCliente.slice(1).map(m => m.texto),
    respostas: c.mensagens.filter(m => m.de === 'escritorio').map(m => ({ texto: m.texto, em: m.em, autor: m.autor && m.autor !== 'Escritório' ? m.autor : '' })),
  };
}

/**
 * A mensagem que abre a conversa com a Sona já no assunto (28/12/2026): "Olá! Quero falar da guia DAS de novembro de 2026, da
 * empresa Mercado Sul." Ela lê o mês e o nome da empresa; com várias empresas no link, só vai o nome quando se sabe qual é.
 */
export const mensagemParaSona = (assunto: string, empresa = ''): string => 'Olá! Quero falar ' + assunto + (empresa ? ', da empresa ' + empresa : '') + '.';
export const assuntoDaGuia = (g: Pick<ac.GuiaDoCliente, 'tipo' | 'competencia' | 'tributo' | 'nome'>): string =>
  (g.tipo === 'HON' ? 'do boleto dos honorários' : 'da guia' + (g.tipo === 'outra' ? (g.nome ? ' ' + g.nome : '') : ' ' + g.tipo + (g.tributo ? ' (' + g.tributo + ')' : ''))) + deMes(g.competencia);
/** o documento do RH vai sem o nome do arquivo, que costuma ter o nome do funcionário */
export const assuntoDoDocumento = (d: { nome: string; doRh: boolean; mes: string }): string =>
  (d.doRh ? 'de um documento do RH' + deMes(d.mes) : 'do documento "' + d.nome + '"');
const deMes = (c: string) => (/^\d{4}-\d{2}$/.test(c) ? ' de ' + mesPorExtenso(c) + ' de ' + c.slice(0, 4) : '');
/** a empresa para a mensagem: a do código no fim do id da guia, ou a única do link */
export function empresaDaMensagem(empresas: readonly { codigo?: number | string; nome: string }[] | undefined, idDaGuia = ''): string {
  const lista = empresas ?? [];
  if (lista.length === 1) return lista[0].nome;
  const codigo = /-(\d+)$/.exec(idDaGuia)?.[1];
  return (codigo && lista.find(e => String(e.codigo) === codigo)?.nome) || '';
}

/** O WhatsApp do escritório já com o assunto da solicitação; '' sem número que sirva. */
export function whatsappDaSolicitacao(numero: string | undefined, titulo: string, empresa = ''): string {
  const link = linkDoWhatsapp(numero);
  return link ? link + '?text=' + encodeURIComponent(mensagemParaSona('do pedido "' + titulo + '"', empresa)) : '';
}

/**
 * O nome da pessoa como a gente escreve (12/11/2026: o Registro vem das guias do FGTS, em maiúsculas):
 * "MARIA DA SILVA" → "Maria da Silva". As partículas (da, de, do, das, dos, e) ficam minúsculas.
 */
export function nomeDaPessoa(nome: string): string {
  const miudas = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
  return nome.trim().toLowerCase().split(/\s+/).filter(Boolean)
    .map((p, i) => (i > 0 && miudas.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))).join(' ');
}

/** A linha que a solicitação ganha quando o cliente anexa arquivos nela (12/11/2026): "Enviei os arquivos: rg.pdf, cpf.pdf". */
export function textoDosAnexos(nomes: readonly string[]): string {
  const lista = nomes.map(n => n.trim()).filter(Boolean);
  return (lista.length === 1 ? 'Enviei o arquivo: ' : 'Enviei os arquivos: ') + lista.join(', ') + '.';
}

// ---------- o painel das guias do mês (12/11/2026: "quero melhora nessa aba também") ----------

/** Uma marca na linha do tempo do mês: a guia (pelo vencimento) ou a entrega do escritório (a agenda). */
/** rotulo: o texto inteiro (a dica); curto: o que cabe na etiqueta do dia no calendário (DAS, FGTS, o nome da entrega) */
export interface MarcaDoMes { dia: number; tipo: 'guia' | 'paga' | 'entrega'; tom: 'vencida' | 'hoje' | 'aberta' | 'feita'; rotulo: string; curto: string; /** o nome inteiro (a lista da agenda) */ nome: string; /** a guia e a paga */ valor?: number }

export interface PainelDasGuias {
  aPagar: { valor: number; guias: number };
  vencidas: { valor: number; guias: number };
  pagas: { valor: number; guias: number };
  /** o calendário do mês: os dias, o dia da semana do dia 1 (0 = domingo), o dia de hoje (só no mês de hoje) e as marcas */
  linha: { dias: number; primeiroDia: number; hoje: number | null; marcas: MarcaDoMes[] };
}

const centavosDe = (n: number) => Math.round(n * 100) / 100;
const diaDe = (br: string) => Number(br.slice(0, 2)) || 0;

/** Os números do mês das guias e o calendário do mês (as guias, as pagas e as entregas do escritório). */
export function painelDasGuias(guias: readonly ac.GuiaDoCliente[], pagas: readonly { nome: string; valor: number; pagoEm: string }[],
  agenda: readonly ac.ItemDaAgenda[], mes: string, hoje: Date, rotulo: (g: ac.GuiaDoCliente) => string): PainelDasGuias {
  const soma = (xs: readonly { valor: number }[]) => centavosDe(xs.reduce((t, x) => t + x.valor, 0));
  const vencidas = guias.filter(g => g.situacao === 'vencida');
  const aPagar = soma(guias), pago = soma(pagas);
  const vVencidas = soma(vencidas);
  const ano = Number(mes.slice(0, 4)), m = Number(mes.slice(5, 7));
  const ehHoje = hoje.getFullYear() === ano && hoje.getMonth() + 1 === m;
  const marcas: MarcaDoMes[] = [
    ...guias.map(g => ({ dia: diaDe(g.vencimento), tipo: 'guia' as const, tom: (g.situacao === 'vencida' ? 'vencida' : g.situacao === 'vence hoje' ? 'hoje' : 'aberta') as MarcaDoMes['tom'], rotulo: rotulo(g) + ' · ' + g.vencimento.slice(0, 5), curto: g.tipo === 'outra' ? 'Guia' : g.tipo, nome: rotulo(g), valor: g.valor })),
    ...pagas.map(p => ({ dia: diaDe(p.pagoEm), tipo: 'paga' as const, tom: 'feita' as const, rotulo: p.nome + ' · pago em ' + p.pagoEm.slice(0, 5), curto: p.nome, nome: p.nome, valor: p.valor })),
    ...agenda.filter(i => i.vence.startsWith(mes)).map(i => ({ dia: Number(i.vence.slice(8, 10)) || 0, tipo: 'entrega' as const, tom: (i.situacao === 'feito' ? 'feita' : 'aberta') as MarcaDoMes['tom'], rotulo: i.nome + ' · ' + i.vence.slice(8, 10) + '/' + i.vence.slice(5, 7), curto: i.nome.replace(/\s*\(.*\)$/, ''), nome: i.nome })),
  ].filter(x => x.dia >= 1).sort((a, b) => a.dia - b.dia || a.tipo.localeCompare(b.tipo));
  return {
    aPagar: { valor: aPagar, guias: guias.length },
    vencidas: { valor: vVencidas, guias: vencidas.length },
    pagas: { valor: pago, guias: pagas.length },
    linha: { dias: new Date(ano, m, 0).getDate(), primeiroDia: new Date(ano, m - 1, 1).getDay(), hoje: ehHoje ? hoje.getDate() : null, marcas },
  };
}

// ---------- a troca de empresa (12/11/2026: "uma troca de perfil para pessoas que tenham mais de uma empresa") ----------

/** Uma empresa que a pessoa já abriu neste aparelho: o link (o token), o nome e o documento, e quando abriu por último. */
export interface PerfilGuardado { token: string; nome: string; documento: string; logo?: string; usadoEm: string }

/** quantas empresas o aparelho guarda (as mais usadas ficam) */
export const MAIS_PERFIS = 12;

/** A lista guardada com a empresa aberta agora: ela entra (ou atualiza) no alto; o resto pela última vez que abriu. */
export function perfisComEste(lista: readonly PerfilGuardado[], atual: PerfilGuardado): PerfilGuardado[] {
  const outros = lista.filter(p => p && typeof p.token === 'string' && p.token && p.token !== atual.token && typeof p.nome === 'string');
  return [atual, ...outros.sort((a, b) => String(b.usadoEm).localeCompare(String(a.usadoEm)))].slice(0, MAIS_PERFIS);
}

/**
 * As empresas da conta no menu de troca (19/11/2026, senha parte 2; o dono: "as 3"): quem entrou com a senha vê também as
 * empresas que o login dele abre, mesmo as que nunca abriu neste aparelho. As do aparelho vêm primeiro (com logo, documento
 * e quando foi usada); as da conta que faltam entram no fim, sem data e marcadas (não dá para tirar: o login traz de volta).
 * A empresa aberta fica de fora.
 */
export function comAsDaConta(lista: readonly PerfilGuardado[], daConta: readonly { token: string; nome: string }[], aberta: string): (PerfilGuardado & { daConta?: true })[] {
  const tem = new Set(lista.map(p => p.token));
  const faltam = daConta.filter(e => e.token && e.token !== aberta && !tem.has(e.token)).map(e => ({ token: e.token, nome: e.nome, documento: '', usadoEm: '', daConta: true as const }));
  return [...lista.filter(p => p.token !== aberta), ...faltam];
}

/**
 * A empresa para abrir quando o site abre sem link (13/11/2026: o app instalado na tela inicial abre pela raiz): a última
 * aberta neste aparelho; sem nenhuma, '' (fica o aviso para usar o link do escritório).
 */
export function ultimaEmpresa(lista: readonly PerfilGuardado[]): string {
  const validos = lista.filter(p => p && typeof p.token === 'string' && p.token && p.usadoEm);
  return [...validos].sort((a, b) => String(b.usadoEm).localeCompare(String(a.usadoEm)))[0]?.token ?? '';
}

/**
 * As abas da barra de baixo do celular (13/11/2026: "cara de app no celular"): a Visão geral, as Guias, os Documentos (se a
 * área tem) e as Solicitações; o resto fica no "Mais", que abre o menu inteiro.
 */
export function abasDoCelular<T extends string>(abas: readonly T[]): T[] {
  // (17/11/2026: a tela inicial virou "Guias e documentos") Guias e Documentos saíram da barra: ficam no Mais
  const fixas = ['inicio', 'chamados'] as const;
  return fixas.filter(f => abas.includes(f as T)) as T[];
}

/** Há quanto tempo a empresa abriu ("há 7 anos", "há 5 meses", "este mês"), pela data 'aaaa-mm-dd'. */
export function tempoDeEmpresa(abertura: string, hoje: Date): string {
  const m = /^(\d{4})-(\d{2})/.exec(abertura);
  if (!m) return '';
  const meses = (hoje.getFullYear() - Number(m[1])) * 12 + (hoje.getMonth() + 1 - Number(m[2]));
  if (meses < 1) return 'este mês';
  if (meses < 12) return 'há ' + meses + (meses === 1 ? ' mês' : ' meses');
  const anos = Math.floor(meses / 12);
  return 'há ' + anos + (anos === 1 ? ' ano' : ' anos');
}

/** Os dados cadastrais num texto só, um por linha, para colar num formulário ou num e-mail. */
export function dadosParaCopiar(f: { razaoSocial: string; nomeFantasia?: string; cnpj: string; inscricaoEstadual?: string; inscricaoMunicipal?: string; regime?: string; cnae?: string; endereco?: string }): string {
  return [
    ['Razão social', f.razaoSocial], ['Nome fantasia', f.nomeFantasia], ['CNPJ', f.cnpj], ['Inscrição estadual', f.inscricaoEstadual],
    ['Inscrição municipal', f.inscricaoMunicipal], ['Regime', f.regime], ['Atividade principal', f.cnae], ['Endereço', f.endereco],
  ].filter(([, v]) => v).map(([r, v]) => r + ': ' + v).join('\n');
}

/**
 * O token da área num link colado (13/11/2026: abrir outra empresa pela troca): aceita o link inteiro
 * (https://…/cliente/<token>/guias) ou só o token; devolve '' se não parece um.
 */
export function tokenDoLink(texto: string): string {
  const t = texto.trim();
  const doLink = /\/cliente\/([^/?#\s]+)/.exec(t)?.[1];
  const token = doLink ? decodeURIComponent(doLink) : t;
  return /^[A-Za-z0-9_-]{6,}$/.test(token) ? token : '';
}

/** "hoje", "ontem" ou "dd/mm", pela data ISO (a última vez que a empresa foi aberta). */
export function diaRelativo(iso: string, hoje: Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dias = Math.round((dia(hoje) - dia(d)) / 86_400_000);
  if (dias === 0) return 'hoje';
  if (dias === 1) return 'ontem';
  return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
}

/** O selo do regime (13/11/2026: "simples nacional verde"): o Simples e o MEI em verde; o Presumido em azul (28/12/2026); os outros, neutros. */
export function seloDoRegime(regime: string): string {
  if (/simples|mei\b|microempreendedor/i.test(regime)) return 'badge badge-ok';
  return /presumido/i.test(regime) ? 'badge badge-info' : 'badge badge-neutral';
}

/** As iniciais do nome para o quadradinho da empresa sem logo ("Personaly Company Ltda" → "PC"). */
export function iniciaisDaEmpresa(nome: string): string {
  const palavras = nome.replace(/\b(ltda|me|epp|eireli|s\/?a|sa|do|da|de|dos|das|e)\b\.?/gi, ' ').trim().split(/\s+/).filter(Boolean);
  return ((palavras[0]?.[0] ?? '') + (palavras[1]?.[0] ?? '')).toUpperCase() || '?';
}

// ------------------------------------------------------------------- o calendário da janela de férias (13/11/2026)
const brLongo = (d: Date) => brCurto(d) + '/' + d.getFullYear();
const mesmoDia = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** A primeira data boa para começar as férias: a segunda-feira com pelo menos 30 dias de aviso ('dd/mm/aaaa'). */
export function primeiraDataDasFerias(hoje: Date): string {
  let d = maisDias(hoje, 30);
  while (d.getDay() !== 1) d = maisDias(d, 1);
  return brLongo(d);
}

/** Um dia no calendário das férias: o que ele é para o pedido (o pagamento, as férias, a volta) e se dá para escolher. */
export interface DiaDasFerias {
  br: string; dia: number; doMes: boolean; passou: boolean; hoje: boolean;
  ferias: boolean; inicio: boolean; fim: boolean; volta: boolean; pagamento: boolean;
  /** sexta e sábado: as férias não podem começar nos dois dias antes da folga do domingo */
  evitar: boolean;
}

/** O mês ('aaaa-mm') do calendário das férias, em semanas inteiras de domingo a sábado, com o pedido marcado. */
export function mesDasFerias(mes: string, p: Pick<PedidoDeFerias, 'inicio' | 'dias'>, hoje: Date, previaAte = ''): DiaDasFerias[] {
  const ano = Number(mes.slice(0, 4)), m0 = Number(mes.slice(5, 7)) - 1;
  const primeiro = new Date(ano, m0, 1, 12), ultimo = new Date(ano, m0 + 1, 0, 12);
  const comeco = maisDias(primeiro, -primeiro.getDay()), semanas = Math.ceil((primeiro.getDay() + ultimo.getDate()) / 7);
  const inicio = deBr(p.inicio);
  const dias = Number(/\d+/.exec(p.dias)?.[0] ?? 30);
  // a prévia enquanto escolhe o último dia (o mouse em cima de um dia depois do começo)
  const previa = deBr(previaAte);
  const fim = inicio ? (previa && meioDia(previa) > meioDia(inicio) ? previa : maisDias(inicio, dias - 1)) : null, volta = fim ? maisDias(fim, 1) : null;
  let pagar = inicio ? maisDias(inicio, -2) : null;
  while (pagar && (pagar.getDay() === 0 || pagar.getDay() === 6)) pagar = maisDias(pagar, -1);
  return Array.from({ length: semanas * 7 }, (_, k) => {
    const d = maisDias(comeco, k);
    return {
      br: brLongo(d), dia: d.getDate(), doMes: d.getMonth() === m0, passou: meioDia(d) < meioDia(hoje), hoje: mesmoDia(d, hoje),
      ferias: !!inicio && !!fim && meioDia(d) >= meioDia(inicio) && meioDia(d) <= meioDia(fim),
      inicio: !!inicio && mesmoDia(d, inicio), fim: !!fim && mesmoDia(d, fim), volta: !!volta && mesmoDia(d, volta), pagamento: !!pagar && mesmoDia(d, pagar),
      evitar: d.getDay() === 5 || d.getDay() === 6,
    };
  });
}

/** Os dias como o pedido guarda: o do botão pronto (30, 15, 10) ou "N dias corridos" quando marcado no calendário. */
export function textoDosDias(n: number): string {
  return n === 30 ? '30 dias' : n === 15 ? '15 dias (primeira parte)' : n === 10 ? '10 dias (uma parte)' : n + ' dias corridos';
}

/**
 * Marcar no calendário, como numa reserva de hotel (13/11/2026: "coloca para poder marcar no calendário para selecionar os
 * dias, tipo de um hotel"): o primeiro toque escolhe o começo (e mantém os dias, para a conta já aparecer); o segundo, o
 * último dia, e os dias saem da conta. Tocar antes do começo (ou nele) recomeça dali.
 */
export function marcarNoCalendario(p: Pick<PedidoDeFerias, 'inicio' | 'dias'>, clicado: string, fase: 'inicio' | 'fim'): { inicio: string; dias: string; fase: 'inicio' | 'fim' } {
  const ini = deBr(p.inicio), c = deBr(clicado);
  if (!c) return { inicio: p.inicio, dias: p.dias, fase };
  if (fase === 'inicio' || !ini || meioDia(c) <= meioDia(ini)) return { inicio: clicado, dias: p.dias, fase: 'fim' };
  return { inicio: p.inicio, dias: textoDosDias(Math.round((meioDia(c) - meioDia(ini)) / DIA) + 1), fase: 'inicio' };
}

// ---------- Guias e obrigações refeita (13/11/2026: "refaça esses 3") ----------

/** Um pedaço da linha de resumo embaixo do título das Guias: [antes] <b>valor</b> [depois]; o tom pinta o valor. */
export interface TrechoDoResumo { antes?: string; valor: string; depois?: string; tom?: 'perigo' }

/**
 * A linha de resumo das Guias (13/11/2026: no lugar dos três cartões grandes do alto): quanto há a pagar no mês e em
 * quantas guias, as vencidas (o valor) e o próximo vencimento. Sem nada a pagar, diz isso (e quantas foram pagas).
 * Os valores já chegam formatados (R$).
 */
export function resumoDasGuias(r: {
  nomeDoMes: string; aPagar: { valor: string; guias: number }; vencidas: { valor: string; guias: number };
  proxima: { data: string; nome: string; faltam: string } | null; pagas: number;
}): TrechoDoResumo[] {
  const qtas = (n: number, um: string, varios: string) => n + ' ' + (n === 1 ? um : varios);
  if (!r.aPagar.guias) {
    return [{ valor: 'Nada a pagar', depois: 'em ' + r.nomeDoMes }, ...(r.pagas ? [{ valor: qtas(r.pagas, 'guia paga', 'guias pagas'), depois: 'no mês' }] : [])];
  }
  return [
    { valor: r.aPagar.valor, depois: 'a pagar em ' + r.nomeDoMes + ' (' + qtas(r.aPagar.guias, 'guia', 'guias') + ')' },
    ...(r.vencidas.guias ? [{ valor: qtas(r.vencidas.guias, 'vencida', 'vencidas'), depois: '(' + r.vencidas.valor + ')', tom: 'perigo' as const }] : []),
    ...(r.proxima ? [{ antes: 'próximo vencimento', valor: r.proxima.data, depois: '(' + r.proxima.nome + ', ' + (r.proxima.faltam || 'hoje') + ')' }] : []),
  ];
}

/**
 * A aba que o clique num dia da agenda abre (13/11/2026): a das guias a pagar se o dia tem uma; senão a das pagas se o dia
 * tem uma paga; senão fica a aba de agora (o dia só tem entregas do escritório).
 */
export function abaDoDia<A extends string>(dia: number, diasAPagar: readonly number[], diasPagos: readonly number[], atual: A, aPagar: A, pagas: A): A {
  if (diasAPagar.includes(dia)) return aPagar;
  if (diasPagos.includes(dia)) return pagas;
  return atual;
}

/**
 * A linha menor de cada guia a pagar (13/11/2026, revisão: "A pagar" se repetia em todas as linhas da aba A pagar e a
 * vencida dizia "Vencida · venceu em"): a palavra em cor só quando a guia pede atenção (Vencida, Vence hoje) e o
 * vencimento numa frase só. `dias` é quantos dias faltam (negativo: já venceu; null: data que não deu para ler).
 */
export function vencimentoDaGuia(situacao: string, vencimento: string, dias: number | null): { palavra: string; texto: string } {
  const data = vencimento.slice(0, 5);
  const plural = (n: number) => n + (n === 1 ? ' dia' : ' dias');
  if (!/^\d\d\/\d\d$/.test(data)) return situacao === 'vencida' ? { palavra: 'Vencida', texto: '' } : situacao === 'vence hoje' ? { palavra: 'Vence hoje', texto: '' } : { palavra: '', texto: 'A pagar' };
  if (situacao === 'vencida') return { palavra: 'Vencida', texto: 'em ' + data + (dias != null && dias < 0 ? ', há ' + plural(-dias) : '') };
  if (situacao === 'vence hoje') return { palavra: 'Vence hoje', texto: '' };
  if (dias === 1) return { palavra: '', texto: 'Vence amanhã, ' + data };
  return { palavra: '', texto: 'Vence em ' + data + (dias != null && dias > 1 ? ', daqui a ' + plural(dias) : '') };
}

/**
 * A legenda do calendário das Guias (13/11/2026, revisão): só as cores que aparecem no mês, na ordem fixa (a legenda
 * mostrava "a pagar" num mês só com a vencida, e o ponto de "vence hoje" ficava sem legenda). `classe` é a do ponto.
 */
export function legendaDoCalendario(marcas: readonly Pick<MarcaDoMes, 'tipo' | 'tom'>[]): { classe: string; rotulo: string }[] {
  const tem = new Set(marcas.map(m => m.tipo === 'entrega' ? 'entrega-aberta' : m.tipo + '-' + m.tom));
  return ([['guia-aberta', 'a pagar'], ['guia-hoje', 'vence hoje'], ['guia-vencida', 'vencida'], ['paga-feita', 'paga'], ['entrega-aberta', 'do escritório']] as const)
    .filter(([c]) => tem.has(c)).map(([classe, rotulo]) => ({ classe, rotulo }));
}
