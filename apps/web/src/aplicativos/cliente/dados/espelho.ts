// A leitura do espelho da Área do Cliente (17/10/2026): o que o robô grava em areasCliente/{token}/... (robo/area-cliente.js;
// as guias de DAS/DAE vêm do robo/envios-do-nads.js) vira os tipos do core, campo por campo, e o que vier torto é
// descartado em vez de quebrar a tela. Também os pedidos que o cliente manda (as caixas areaClienteChamados e
// areaClienteEnvios, com as chaves exatas das regras do banco) e o que ele mandou e ainda não voltou pelo espelho (o robô
// do PC processa a caixa). Funções puras, sem Firebase: o repositório (areaCliente.firestore.ts) só lê e grava.
import { areaCliente as ac, conversor, empresas, lcdpr, type mandei, formatos } from '@nads/core';
import { formatoPeloNome } from '@nads/ui';
import { AREA_VAZIA, SECOES_DO_BANCO, type AvisoDoEscritorio, type CertificadoDigital, type DocumentoDoCliente, type EstadoDaArea, type FichaDaEmpresa, type GuiaPaga } from './areaCliente';
import type { DanfeNoEspelho } from './biblioteca';

/** O token do link: 40 letras hexadecimais minúsculas (o mesmo que as regras do banco e o robô aceitam). */
export const ehTokenDoLink = (t: string) => /^[0-9a-f]{40}$/.test(t);

type Solto = Record<string, unknown>;
const texto = (v: unknown) => (typeof v === 'string' ? v : '');
const objeto = (v: unknown): Solto | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Solto) : null);
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;

/** O instante do banco como ISO: o texto que o robô grava, ou um Timestamp do Firestore. */
export function instante(v: unknown): string {
  if (typeof v === 'string') return v;
  const o = objeto(v);
  if (o && typeof o.toDate === 'function') return (o.toDate as () => Date)().toISOString();
  return '';
}

/** O robô grava o CNPJ (ou o CPF) só com os dígitos: a tela mostra com a máscara, como no exemplo. */
export function documentoFormatado(doc: string): string {
  const d = formatos.limparDocumento(doc);
  return formatos.ehCnpj(d) || d.length === 11 ? formatos.documentoComPontuacao(d) : doc.trim();
}

// ---------------------------------- o espelho (o que o robô grava) ----------------------------------

/** resumo/atual: { empresas: [{ codigo, nome, cnpj }], escritorio: { telefone?, email?, whatsapp? }, atualizadoEm }. */
export function lerResumo(x: unknown): ac.ResumoDoCliente | null {
  const r = objeto(x);
  if (!r) return null;
  const empresas = lista(r.empresas).map(objeto).filter((e): e is Solto => !!e && !!texto(e.nome).trim())
    .map(e => ({ codigo: typeof e.codigo === 'number' ? e.codigo : Number(e.codigo) || 0, nome: texto(e.nome).trim(), cnpj: documentoFormatado(texto(e.cnpj)) }));
  const esc = objeto(r.escritorio) ?? {};
  const escritorio: ac.ResumoDoCliente['escritorio'] = {};
  for (const k of ['telefone', 'email', 'whatsapp'] as const) if (texto(esc[k]).trim()) escritorio[k] = texto(esc[k]).trim();
  return { empresas, escritorio, atualizadoEm: instante(r.atualizadoEm) };
}

/**
 * O que o holerite e a previsão de férias do DP acrescentam ao funcionário (13/11/2026, folhaLida.ts): o cargo, a
 * admissão, o salário base, o líquido, as férias vencidas, o afastamento e os períodos de férias. O que vier torto fica de fora.
 */
function daFolha(f: Solto): Partial<ac.FuncionarioDoRegistro> {
  const x: Partial<ac.FuncionarioDoRegistro> = {};
  if (texto(f.cargo).trim()) x.cargo = texto(f.cargo).trim().slice(0, 80);
  if (DIA.test(texto(f.admissao))) x.admissao = texto(f.admissao);
  if (numeroOuNulo(f.salarioBase) != null) x.salarioBase = f.salarioBase as number;
  if (numeroOuNulo(f.liquido) != null) x.liquido = f.liquido as number;
  if (f.feriasVencidas === true) x.feriasVencidas = true;
  if (DIA.test(texto(f.afastadoDe)) && DIA.test(texto(f.afastadoAte))) { x.afastadoDe = texto(f.afastadoDe); x.afastadoAte = texto(f.afastadoAte); }
  const periodos = lista(f.periodosDeFerias).map(objeto).filter((p): p is Solto => !!p && DIA.test(texto(p.inicio)) && DIA.test(texto(p.fim)) && DIA.test(texto(p.concederAte)))
    .map(p => ({ inicio: texto(p.inicio), fim: texto(p.fim), concederAte: texto(p.concederAte), direito: numeroOuNulo(p.direito) ?? 0, gozados: numeroOuNulo(p.gozados) ?? 0, aGozar: numeroOuNulo(p.aGozar) ?? 0 }));
  if (periodos.length) x.periodosDeFerias = periodos;
  if (f.fonte === 'folha' || f.fonte === 'dp') x.fonte = f.fonte;
  return x;
}

/** resumo/pessoal (o Registro): { funcionarios: [{ id, nome, cpf (mascarado), matricula, remuneracao, desde, ultimo, ativo }],
 *  competencia, total, atualizadoEm }. O CPF que não vier mascarado fica de fora. */
export function lerPessoal(x: unknown): ac.ResumoDoPessoal | null {
  const r = objeto(x);
  if (!r) return null;
  const funcionarios = lista(r.funcionarios).map(objeto).filter((f): f is Solto => !!f && !!texto(f.id) && !!texto(f.nome).trim())
    .map(f => ({
      id: texto(f.id), nome: texto(f.nome).trim(), cpf: /^\*{3}\.\d{3}\.\d{3}-\*{2}$/.test(texto(f.cpf)) ? texto(f.cpf) : '', matricula: texto(f.matricula),
      remuneracao: typeof f.remuneracao === 'number' ? f.remuneracao : 0, desde: COMPETENCIA.test(texto(f.desde)) ? texto(f.desde) : '',
      ultimo: COMPETENCIA.test(texto(f.ultimo)) ? texto(f.ultimo) : '', ativo: f.ativo === true,
      ...daFolha(f),
    }));
  // a folha mês a mês (13/11/2026); com as somas dos holerites quando o DP salvou a folha do mês
  const historico = lista(r.historico).map(objeto).filter((m): m is Solto => !!m && COMPETENCIA.test(texto(m.competencia)) && typeof m.base === 'number')
    .map(m => {
      const extra: Partial<ac.MesDaFolha> = {};
      for (const k of ['proventos', 'descontos', 'liquido', 'inss', 'irrf', 'holerites'] as const) if (typeof m[k] === 'number' && Number.isFinite(m[k])) extra[k] = m[k] as number;
      return { competencia: texto(m.competencia), base: m.base as number, fgts: typeof m.fgts === 'number' ? m.fgts : 0, funcionarios: typeof m.funcionarios === 'number' ? m.funcionarios : 0, ...extra };
    });
  // o cadastro no RH NET da SCI (25/11/2026): campo a campo, sem salário; o CPF só mascarado
  const rhnet = lista(r.rhnet).map(objeto).filter((c): c is Solto => !!c && /^rh\d+$/.test(texto(c.id)) && !!texto(c.nome).trim())
    .map(c => ({
      id: texto(c.id), nome: texto(c.nome).trim().slice(0, 120), cpf: /^\*{3}\.\d{3}\.\d{3}-\*{2}$/.test(texto(c.cpf)) ? texto(c.cpf) : '',
      tipo: texto(c.tipo).slice(0, 60), entrada: /^\d{4}-\d{2}-\d{2}$/.test(texto(c.entrada)) ? texto(c.entrada) : '', situacao: texto(c.situacao).slice(0, 40),
    }));
  // os cargos da empresa no RH NET (26/11/2026): só texto curto
  const rhnetCargos = lista(r.rhnetCargos).map(c => texto(c).trim().slice(0, 80)).filter(Boolean).slice(0, 300);
  return { funcionarios, competencia: COMPETENCIA.test(texto(r.competencia)) ? texto(r.competencia) : '', total: typeof r.total === 'number' ? r.total : 0,
    ...(historico.length ? { historico } : {}), ...(rhnet.length ? { rhnet } : {}), ...(rhnetCargos.length ? { rhnetCargos } : {}), atualizadoEm: instante(r.atualizadoEm) };
}

const numeroOuNulo = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const numeroOuZero = (v: unknown) => numeroOuNulo(v) ?? 0;

/** O nome que veio da nota: sem as entidades do XML ("GUEDES &amp; PAIXAO" → "GUEDES & PAIXAO"; 28/12/2026). */
const nomeDaNota = (v: unknown) => lcdpr.semEntidades(texto(v)).trim();
/** A marca do banco (o logo): a gravada, quando é de um banco conhecido; senão, a do nome da conta (28/12/2026: "sicoob sem logo"). */
const marcaDaConta = (marca: string, nome: string) => (empresas.BANCOS_CONHECIDOS.some(b => b.id === marca) ? marca : conversor.marcaDoBanco(conversor.bancoDoTexto(nome)) || marca);

/** o painel do mês dentro de cada mês do resumo/faturamento (12/11/2026): { porDia, clientes, totalClientes, outrosClientes?, cfops, servicos?, maiorVenda?, em } */
function lerNotasDoMes(x: unknown): ac.NotasDoMes | null {
  const n = objeto(x);
  if (!n || !Array.isArray(n.porDia)) return null;
  const outros = objeto(n.outrosClientes), servicos = objeto(n.servicos), maior = objeto(n.maiorVenda);
  return {
    porDia: lista(n.porDia).map(numeroOuZero),
    clientes: lista(n.clientes).map(objeto).filter((c): c is Solto => !!c).map(c => ({ nome: nomeDaNota(c.nome) || 'Cliente sem nome', valor: numeroOuZero(c.valor), notas: numeroOuZero(c.notas) })),
    totalClientes: numeroOuZero(n.totalClientes),
    ...(outros ? { outrosClientes: { clientes: numeroOuZero(outros.clientes), valor: numeroOuZero(outros.valor) } } : {}),
    cfops: lista(n.cfops).map(objeto).filter((c): c is Solto => !!c).map(c => ({ cfop: texto(c.cfop), descricao: texto(c.descricao), valor: numeroOuZero(c.valor) })),
    ...(servicos ? { servicos: { notas: numeroOuZero(servicos.notas), valor: numeroOuZero(servicos.valor) } } : {}),
    ...(maior ? { maiorVenda: { valor: numeroOuZero(maior.valor), dia: numeroOuZero(maior.dia), cliente: nomeDaNota(maior.cliente) } } : {}),
    em: texto(n.em),
  };
}

/** resumo/faturamento (12/11/2026): { empresas: [{ codigo, nome, regime, meses: [{ competencia, nfe, nfce, notas, total, variacao, receita? }] }], fonte, atualizadoEm, receitaConsultadaEm? }. */
/** o saldo de fim de mês de uma conta (ou de todas): { valor, data 'aaaa-mm-dd' } */
function lerSaldo(x: unknown): { valor: number; data: string } | null {
  const s = objeto(x);
  return s && typeof s.valor === 'number' && Number.isFinite(s.valor) && /^\d{4}-\d{2}-\d{2}$/.test(texto(s.data)) ? { valor: s.valor, data: texto(s.data) } : null;
}

export function lerFaturamento(x: unknown): ac.ResumoDoFaturamento | null {
  const r = objeto(x);
  if (!r) return null;
  const empresas = lista(r.empresas).map(objeto).filter((e): e is Solto => !!e).map(e => ({
    codigo: typeof e.codigo === 'number' ? e.codigo : Number(e.codigo) || 0, nome: texto(e.nome).trim(), regime: texto(e.regime).trim(),
    meses: lista(e.meses).map(objeto).filter((m): m is Solto => !!m && COMPETENCIA.test(texto(m.competencia))).map(m => ({
      competencia: texto(m.competencia), nfe: numeroOuNulo(m.nfe), nfce: numeroOuNulo(m.nfce), notas: typeof m.notas === 'number' ? m.notas : 0,
      // as notas de serviço do mês (27/11/2026)
      ...(typeof m.nfse === 'number' && Number.isFinite(m.nfse) ? { nfse: m.nfse } : {}),
      total: numeroOuNulo(m.total), variacao: numeroOuNulo(m.variacao),
      // a receita declarada no PGDAS-D (25/11/2026): o total do mês veio da Receita
      ...(() => { const r = objeto(m.receita); return r && typeof r.valor === 'number' && Number.isFinite(r.valor) ? { receita: { valor: r.valor, rbt12: numeroOuNulo(r.rbt12), consultadoEm: instante(r.consultadoEm) } } : {}; })(),
      // o total das notas escrituradas no Alterdata (30/12/2026)
      ...(m.escriturado === true ? { escriturado: true } : {}),
      ...(typeof m.das === 'number' && m.das > 0 ? { das: m.das } : {}),
      ...(typeof m.canceladas === 'number' ? { canceladas: m.canceladas } : {}),
      ...(Array.isArray(m.series) ? { series: lista(m.series).map(objeto).filter((x): x is Solto => !!x).map(x => ({
        modelo: texto(x.modelo), serie: texto(x.serie), primeira: numeroOuNulo(x.primeira), ultima: numeroOuNulo(x.ultima),
        notas: typeof x.notas === 'number' ? x.notas : 0, canceladas: typeof x.canceladas === 'number' ? x.canceladas : 0, valor: numeroOuNulo(x.valor) ?? 0,
      })) } : {}),
      ...(() => { const n = lerNotasDoMes(m.notasDoMes); return n ? { notasDoMes: n } : {}; })(),
      // o que entrou no banco pelos extratos (13/11/2026)
      ...(() => {
        const b = objeto(m.banco);
        if (!b || typeof b.entradas !== 'number') return {};
        const porBanco = lista(b.porBanco).map(objeto).filter((x): x is Solto => !!x && !!texto(x.id) && typeof x.entradas === 'number')
          .map(x => ({ id: texto(x.id), nome: texto(x.nome) || texto(x.id), ...(() => { const m = marcaDaConta(texto(x.marca), texto(x.nome) || texto(x.id)); return m ? { marca: m } : {}; })(), entradas: x.entradas as number,
            ...(typeof x.saidas === 'number' ? { saidas: x.saidas } : {}), ...(() => { const sd = lerSaldo(x.saldo); return sd ? { saldo: sd } : {}; })() }));
        const saldo = lerSaldo(b.saldo);
        return { banco: { entradas: b.entradas, ...(typeof b.saidas === 'number' ? { saidas: b.saidas } : {}), contas: typeof b.contas === 'number' ? b.contas : 0, ...(saldo ? { saldo } : {}), ...(porBanco.length ? { porBanco } : {}) } };
      })(),
    })),
  })).filter(e => e.meses.length);
  return empresas.length ? { empresas, fonte: texto(r.fonte), atualizadoEm: instante(r.atualizadoEm), ...(instante(r.receitaConsultadaEm) ? { receitaConsultadaEm: instante(r.receitaConsultadaEm) } : {}) } : null;
}

/** resumo/marca (12/11/2026): { logo, atualizadoEm }; só a imagem PNG/JPG/WebP em data URL (erroDaLogo) passa. */
/**
 * resumo/certificado (plano do Acessórias, 17/11/2026, ficha certificado-digital; frase do dono: "Seguir"): { tipo 'A1'|'A3', titular, validoAte 'aaaa-mm-dd' }; o torto fica de
 * fora (null).
 */
export function lerCertificado(x: unknown): CertificadoDigital | null {
  const c = objeto(x);
  if (!c) return null;
  const tipo = texto(c.tipo), titular = texto(c.titular).trim(), validoAte = texto(c.validoAte);
  if ((tipo !== 'A1' && tipo !== 'A3') || !titular || !/^\d{4}-\d{2}-\d{2}$/.test(validoAte) || Number.isNaN(Date.parse(validoAte + 'T00:00:00Z'))) return null;
  return { tipo, titular: titular.slice(0, 200), validoAte };
}

/**
 * resumo/pendencias (plano do Acessórias, 17/11/2026, fichas o-que-falta-mandar e pedidos-do-mandei; frase do dono: "No sino"): { itens: [{ id, titulo, tipo, competencia }], competencia }
 * vira os avisos do sino (o que falta mandar). O item torto fica de fora.
 */
export function lerPendencias(x: unknown): AvisoDoEscritorio[] {
  const itens = objeto(x)?.itens;
  if (!Array.isArray(itens)) return [];
  return itens.map(objeto).filter((i): i is Record<string, unknown> => !!i)
    .filter(i => typeof i.id === 'string' && /^[a-z]+-\d{4}-\d{2}$/.test(i.id) && typeof i.titulo === 'string' && i.titulo.trim() !== '')
    .map(i => ({ id: i.id as string, titulo: (i.titulo as string).slice(0, 120), texto: '', ir: 'documentos' as const,
      ...(['extrato', 'nota', 'comprovante', 'outro'].includes(texto(i.tipo)) ? { tipo: texto(i.tipo) as ac.TipoDeEnvio } : {}) }));
}

/** resumo/comunicados (22/11/2026, ficha comunicados): os avisos do escritório; o torto fica de fora. */
export function lerComunicados(x: unknown): ac.ComunicadoNaArea[] {
  const itens = objeto(x)?.itens;
  if (!Array.isArray(itens)) return [];
  return itens.map(objeto).filter((i): i is Record<string, unknown> => !!i)
    .filter(i => typeof i.id === 'string' && texto(i.titulo).trim() !== '' && texto(i.texto).trim() !== '')
    .slice(0, 10).map(i => ({ id: i.id as string, titulo: texto(i.titulo).slice(0, 80), texto: texto(i.texto).slice(0, 600), ate: texto(i.ate).slice(0, 10) }));
}

/** resumo/tickets (plano do Acessórias, 17/11/2026, fichas o-que-falta-mandar e pedidos-do-mandei; frase do dono: "No sino"): os pedidos do Mandei esperando o cliente; o torto fica de fora. */
export function lerTickets(x: unknown): mandei.TicketNaArea[] {
  const lista = objeto(x)?.tickets;
  if (!Array.isArray(lista)) return [];
  const n = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : -1);
  return lista.map(objeto).filter((t): t is Record<string, unknown> => !!t)
    .filter(t => typeof t.codigo === 'string' && /^[A-Za-z0-9]{8,64}$/.test(t.codigo) && typeof t.assunto === 'string' && t.assunto.trim() !== '' && n(t.total) >= 0 && n(t.faltam) >= 0 && n(t.refazer) >= 0)
    .map(t => ({ codigo: t.codigo as string, numero: texto(t.numero).slice(0, 20), assunto: (t.assunto as string).slice(0, 200), validoAte: texto(t.validoAte).slice(0, 40), total: t.total as number, faltam: t.faltam as number, refazer: t.refazer as number }));
}

/**
 * O setor do documento pelo nome (28/12/2026). O escritório manda quase tudo de uma caixa de e-mail só, e o robô grava
 * "contabil" quando não sabe o setor: a guia, o extrato do Simples e as cartas do Fiscal saíam como Contábil. null = o nome não diz.
 */
export function setorPeloNome(nome: string): 'fiscal' | 'dp' | null {
  const n = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/^(das|dae|dam|darf)[ _-]+(\d|icms|iss|inss|irrf|irpj|csll|pis|cofins)|^(pgdas|defis)|^checklist mensal de documentos|^carta de balanco/.test(n)) return 'fiscal';
  if (/^(fgts|gfd|holerites?|contracheques?|folha de pagamento|recibo de ferias|aviso de ferias)\b/.test(n)) return 'dp';
  return null;
}

/** O imposto que o robô leu na guia antiga (28/12/2026, robo/impostos-antigos.js); o código da empresa vem no id do documento. */
function lerImpostoAntigo(id: string, d: Record<string, unknown>): ac.ImpostoAntigo | null {
  const i = objeto(d.imposto);
  const codigo = Number(/^env-(\d+)-/.exec(id)?.[1] ?? 0);
  if (!i || !codigo || !['DAS', 'DARF', 'DAE', 'DAM'].includes(texto(i.tipo)) || !COMPETENCIA.test(texto(i.competencia)) || typeof i.valor !== 'number' || !(i.valor > 0)) return null;
  return { codigo, tipo: i.tipo as ac.ImpostoAntigo['tipo'], competencia: texto(i.competencia), valor: i.valor, enviadoEm: texto(d.enviadoEm), documento: id, ...(texto(i.tributo) ? { tributo: texto(i.tributo).slice(0, 20) } : {}) };
}

/**
 * documentos/{id} com tipo 'escritorio' (plano do Acessórias, 17/11/2026, ficha documentos-do-escritorio; frase do dono: "Pasta fixa"): { id, nome, area, enviadoEm, tamanho,
 * partes }; e com tipo 'enviado' (28/12/2026: o que foi ao cliente por e-mail ou WhatsApp, robo/enviado-ao-cliente.js; doCliente = foi ele que mandou; antigo = veio dos retroativos, não conta como novo). novo = o cliente ainda não baixou neste aparelho (a lista dos baixados vem de fora). O torto fica de fora.
 */
export function lerDocumentoDoEscritorio(id: string, x: unknown, baixados: ReadonlySet<string> = new Set()): (DocumentoDoCliente & { partes: number; imposto?: ac.ImpostoAntigo }) | null {
  const d = objeto(x);
  if (!d || (d.tipo !== 'escritorio' && d.tipo !== 'enviado') || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) return null;
  const nome = texto(d.nome).trim();
  const area = texto(d.area);
  const partes = typeof d.partes === 'number' && Number.isInteger(d.partes) && d.partes >= 0 ? d.partes : -1;
  if (!nome || !['fiscal', 'dp', 'contabil', 'societario'].includes(area) || partes < 0) return null;
  const imposto = lerImpostoAntigo(id, d);
  const setor = imposto ? 'fiscal' : d.tipo === 'enviado' && area === 'contabil' ? setorPeloNome(nome) ?? area : area;
  return { id, nome: nome.slice(0, 200), descricao: '', area: setor as DocumentoDoCliente['area'], competencia: '', enviadoEm: texto(d.enviadoEm), novo: d.antigo !== true && d.doCliente !== true && !baixados.has(id), formato: formatoPeloNome(nome), ...(d.doCliente === true ? { pasta: 'enviados' as const, ...(d.canal === 'whatsapp' ? { canal: 'whatsapp' as const } : {}) } : {}), partes, ...(imposto ? { imposto } : {}) };
}

/** resumo/ficha (plano do Acessórias, 18/11/2026, ficha dados-cadastrais; frase do dono: "Sim, comece assim"): a ficha cadastral, conferida campo a campo; sem razão social ou CNPJ, null. */
export function lerFicha(x: unknown): FichaDaEmpresa | null {
  const f = objeto(x);
  if (!f) return null;
  const razaoSocial = texto(f.razaoSocial).trim(), cnpj = formatos.limparDocumento(texto(f.cnpj));
  if (!razaoSocial || !formatos.ehCnpj(cnpj)) return null;
  const op = (k: string, max = 200) => { const v = texto(f[k]).trim().slice(0, max); return v ? { [k]: v } : {}; };
  return {
    razaoSocial: razaoSocial.slice(0, 200), ...op('nomeFantasia'), cnpj: formatos.documentoComPontuacao(cnpj),
    ...op('inscricaoEstadual', 30), regime: texto(f.regime).slice(0, 60), cnae: texto(f.cnae).slice(0, 250),
    ...(/^\d{4}-\d{2}-\d{2}$/.test(texto(f.abertura)) ? { abertura: texto(f.abertura) } : {}), endereco: texto(f.endereco).slice(0, 300),
    socios: (Array.isArray(f.socios) ? f.socios : []).map(objeto).filter((s): s is Record<string, unknown> => !!s && typeof s.nome === 'string' && s.nome.trim() !== '').map(s => ({ nome: (s.nome as string).trim().slice(0, 120) })).slice(0, 20),
  };
}

/**
 * documentos/{id} com tipo 'certidao' (plano do Acessórias, 18/11/2026, ficha certidoes): a última de cada órgão, com a validade.
 * Vai na lista dos documentos (o mesmo download e o mesmo "Novo"), na pasta Certidões. O torto fica de fora.
 */
export function lerCertidao(id: string, x: unknown, baixados: ReadonlySet<string> = new Set()): (DocumentoDoCliente & { partes: number }) | null {
  const d = objeto(x);
  if (!d || d.tipo !== 'certidao' || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) return null;
  const orgao = texto(d.orgao).trim().slice(0, 40);
  const partes = typeof d.partes === 'number' && Number.isInteger(d.partes) && d.partes >= 0 ? d.partes : -1;
  if (!orgao || partes < 0) return null;
  const validoAte = /^\d{4}-\d{2}-\d{2}$/.test(texto(d.validoAte)) ? texto(d.validoAte) : '';
  const br = validoAte ? validoAte.slice(8, 10) + '/' + validoAte.slice(5, 7) + '/' + validoAte.slice(0, 4) : '';
  return { id, nome: 'Certidão ' + orgao, descricao: br ? 'válida até ' + br : 'validade não informada', area: 'societario', // sem a validade no nome do arquivo, fica no mês de hoje: sem mês ela sumia da Central
    competencia: (validoAte || new Date().toISOString()).slice(0, 7),
    enviadoEm: validoAte || '', novo: !baixados.has(id), formato: 'PDF', pasta: 'certidoes', ...(validoAte ? { validoAte } : {}), partes };
}

/** resumo/parcelamentos (plano do Acessórias, 18/11/2026, ficha parcelamentos; frase do dono: "Serve, seguir"): o item torto fica de fora. */
export function lerParcelamentos(x: unknown): ac.ParcelamentoNaArea[] {
  const itens = objeto(x)?.itens;
  if (!Array.isArray(itens)) return [];
  return itens.map(objeto).filter((i): i is Record<string, unknown> => !!i).flatMap(i => {
    const parcela = Number(i.parcela), parcelas = Number(i.parcelas), valor = Number(i.valorParcela);
    if (!texto(i.orgao).trim() || !ac.dataDoVencimento(texto(i.vencimento)) || !Number.isInteger(parcela) || !Number.isInteger(parcelas) || parcela < 1 || parcela > parcelas || !(valor > 0)) return [];
    return [{ id: texto(i.id).slice(0, 40), orgao: texto(i.orgao).slice(0, 60), modalidade: texto(i.modalidade).slice(0, 60), parcela, parcelas, valorParcela: valor, vencimento: texto(i.vencimento) }];
  }).slice(0, 10);
}

/** resumo/entregas (plano do Acessórias, 18/11/2026, ficha confirmar-entrega): as que esperam o cliente confirmar; o item torto fica de fora. */
export function lerEntregas(x: unknown): ac.EntregaParaConfirmar[] {
  const itens = objeto(x)?.itens;
  if (!Array.isArray(itens)) return [];
  return itens.map(objeto).filter((i): i is Record<string, unknown> => !!i && typeof i.id === 'string' && /^[A-Za-z0-9_-]{6,40}$/.test(i.id) && typeof i.titulo === 'string' && i.titulo.trim() !== '')
    .map(i => ({ id: i.id as string, titulo: (i.titulo as string).slice(0, 120), competencia: /^\d{4}-\d{2}$/.test(texto(i.competencia)) ? texto(i.competencia) : '' }));
}

export function lerMarca(x: unknown): string | null {
  const logo = objeto(x)?.logo;
  return typeof logo === 'string' && !ac.erroDaLogo(logo) ? logo : null;
}

const TIPOS_DE_NOTA = new Set(['NF-e', 'NFC-e', 'NFS-e']);
/** a chave de 44 (NF-e, NFC-e) ou a de 50 (NFS-e nacional), inteira mesmo com letras no CNPJ */
function chaveDaLista(v: unknown): string {
  const c = texto(v).trim().toUpperCase();
  return /^\d{9}[A-Z\d]{12}\d{29}$/.test(c) ? c : formatos.limparChave(c);
}

/** documentos/danfe-<chave> (12/11/2026): { tipo: 'danfe', id, nome, chave, partes, erro?, atualizadoEm }; só a pronta (sem erro, com pedaços). */
export function lerDanfe(id: string, x: unknown): DanfeNoEspelho | null {
  const d = objeto(x);
  // a nota de entrada se abre na destinação dela; na pasta Notas ficam só as que a empresa emitiu
  if (!d || d.tipo !== 'danfe' || d.erro || d.entrada || !(typeof d.partes === 'number' && d.partes > 0)) return null;
  const chave = ac.chaveDoDocumentoFiscal(d.chave);
  return chave ? { id, nome: texto(d.nome) || 'DANFE.pdf', chave, atualizadoEm: instante(d.atualizadoEm) } : null;
}

/** resumo/extrato-{código}-{mês} (13/11/2026): { codigo, competencia, lancamentos: [{ dia, historico, valor, conta }], cortados }. */
export function lerExtratoDoMes(x: unknown): { lancamentos: ac.LancamentoDoCliente[]; cortados: number } | null {
  const r = objeto(x);
  if (!r || !Array.isArray(r.lancamentos)) return null;
  return {
    lancamentos: lista(r.lancamentos).map(objeto).filter((l): l is Solto => !!l && typeof l.dia === 'number' && typeof l.valor === 'number' && Number.isFinite(l.valor))
      .map(l => ({ dia: l.dia as number, historico: texto(l.historico), valor: l.valor as number, conta: texto(l.conta) })),
    cortados: typeof r.cortados === 'number' ? r.cortados : 0,
  };
}

/** resumo/notas-{código}-{mês} (12/11/2026, o relatório do dia): { codigo, competencia, notas: [{ dia, tipo, numero, serie, cliente, cfop, valor, cancelada?, chave }], cortadas }. */
export function lerListaDeNotas(x: unknown): ac.NotaDoRelatorio[] | null {
  const r = objeto(x);
  if (!r || !Array.isArray(r.notas)) return null;
  return lista(r.notas).map(objeto).filter((n): n is Solto => !!n && TIPOS_DE_NOTA.has(texto(n.tipo)) && typeof n.dia === 'number').map(n => ({
    dia: n.dia as number, tipo: texto(n.tipo) as ac.NotaDoRelatorio['tipo'], numero: texto(n.numero), serie: texto(n.serie),
    cliente: nomeDaNota(n.cliente) || ac.CONSUMIDOR_FINAL, cfop: texto(n.cfop), valor: numeroOuNulo(n.valor) ?? 0,
    ...(n.cancelada === true ? { cancelada: true } : {}), chave: chaveDaLista(n.chave),
  }));
}

const CATEGORIAS_DP = new Set<string>(ac.ORDEM_DAS_CATEGORIAS_DP);

/** documentos/{id} com tipo 'dp' (o Registro): { tipo, id, nome, categoria, competencia, tamanho, funcionario, partes }. */
export function lerDocumentoDp(id: string, x: unknown): ac.DocumentoDoDp | null {
  const d = objeto(x);
  if (!d || d.tipo !== 'dp' || !texto(d.nome).trim() || !COMPETENCIA.test(texto(d.competencia))) return null;
  return {
    tipo: 'dp', id, nome: texto(d.nome).trim(), categoria: (CATEGORIAS_DP.has(texto(d.categoria)) ? texto(d.categoria) : 'outro') as ac.CategoriaDoDp,
    competencia: texto(d.competencia), tamanho: typeof d.tamanho === 'number' ? d.tamanho : 0, funcionario: texto(d.funcionario),
    partes: typeof d.partes === 'number' && d.partes >= 0 ? Math.floor(d.partes) : 0,
    // o mês antigo, sob pedido (ficha 37, 24/11/2026)
    ...(d.sobPedido === true ? { sobPedido: true } : {}),
    ...(typeof d.valor === 'number' && d.valor > 0 ? { valor: d.valor } : {}),
    ...(/^\d{2}\/\d{2}\/\d{4}$/.test(texto(d.vencimento)) ? { vencimento: texto(d.vencimento) } : {}),
  };
}

// a DARF e o DAM do ISS (17/11/2026, ficha todas-as-guias do plano do Acessórias)
// HON: o boleto dos honorários (24/11/2026, ficha 50), separado das guias em estadoDoEspelho
const TIPOS_DE_GUIA = new Set<string>(['FGTS', 'DAS', 'DAE', 'DARF', 'DAM', 'HON', 'outra']);
const SITUACOES_DA_GUIA = new Set<string>(['a vencer', 'vence hoje', 'vencida']);

/** guias/{id}: { id, tipo, competencia, vencimento 'dd/mm/aaaa', valor, numero?, situacao, temPdf }. O id é o do documento. */
export function lerGuia(id: string, x: unknown): ac.GuiaDoCliente | null {
  const g = objeto(x);
  if (!g) return null;
  const competencia = texto(g.competencia);
  const vencimento = texto(g.vencimento);
  const valor = g.valor;
  if (!COMPETENCIA.test(competencia) || !ac.dataDoVencimento(vencimento) || typeof valor !== 'number' || !Number.isFinite(valor)) return null;
  const numero = texto(g.numero).trim();
  // o tributo da DARF: texto curto, só letras, espaço e barra ("INSS", "PIS/COFINS"); o resto não passa
  const tributo = texto(g.tributo).trim().toUpperCase();
  const situacao = texto(g.situacao);
  return {
    id,
    tipo: (TIPOS_DE_GUIA.has(texto(g.tipo)) ? g.tipo : 'outra') as ac.TipoDeGuia,
    competencia, vencimento, valor,
    ...(numero ? { numero } : {}),
    ...(/^[A-Z][A-Z /]{0,19}$/.test(tributo) ? { tributo } : {}),
    // quem mostra recalcula pela data de hoje (guiasDeHoje); aqui só não deixa passar um valor estranho
    situacao: (SITUACOES_DA_GUIA.has(situacao) ? situacao : 'a vencer') as ac.SituacaoDaGuia,
    temPdf: g.temPdf === true,
    // paga pelo extrato (plano do Acessórias, 18/11/2026, ficha guia-paga-confirmada; frase do dono: "Seguir")
    ...(ac.dataDoVencimento(texto(g.pagoEm)) ? { pagoEm: texto(g.pagoEm) } : {}),
    // a linha digitável do boleto dos honorários: só dígitos, ponto e espaço
    ...(/^[\d. ]{20,60}$/.test(texto(g.linha).trim()) ? { linha: texto(g.linha).trim() } : {}),
    // o Pix copia e cola do boleto dos honorários (24/11/2026)
    ...(ac.pixValido(g.pix) ? { pix: ac.pixValido(g.pix) } : {}),
  };
}

const SITUACOES_DO_ITEM = new Set<string>(['feito', 'a fazer', 'nao se aplica']);

/** agenda/{AAAA-MM}: { mes, itens: [{ id, nome, vence 'aaaa-mm-dd', situacao, feitoEm? }], atualizadoEm }. */
export function lerAgenda(id: string, x: unknown): ac.AgendaDoMes | null {
  const a = objeto(x);
  if (!a) return null;
  const mes = COMPETENCIA.test(texto(a.mes)) ? texto(a.mes) : id;
  if (!COMPETENCIA.test(mes)) return null;
  const itens: ac.ItemDaAgenda[] = [];
  for (const i of lista(a.itens).map(objeto)) {
    if (!i || !texto(i.id) || !texto(i.nome) || !DIA.test(texto(i.vence)) || !SITUACOES_DO_ITEM.has(texto(i.situacao))) continue;
    const feitoEm = instante(i.feitoEm);
    itens.push({ id: texto(i.id), nome: texto(i.nome), vence: texto(i.vence), situacao: texto(i.situacao) as ac.SituacaoDoItem, ...(feitoEm ? { feitoEm } : {}) });
  }
  return { mes, itens };
}

/** envios/{id}: o recibo { id, nome, tipo, tamanho, recebidoEm }. */
export function lerRecibo(id: string, x: unknown): ac.ReciboDeEnvio | null {
  const e = objeto(x);
  if (!e || !texto(e.nome)) return null;
  const tamanho = typeof e.tamanho === 'number' && Number.isFinite(e.tamanho) ? e.tamanho : 0;
  // a recusa do escritório, com o motivo (22/11/2026, Documentos do cliente)
  const recusa = objeto(e.recusa);
  // a aprovação do escritório (27/11/2026: "Conferido e cliente vê"), que o robô da nuvem anota no recibo
  const aprovado = objeto(e.aprovado);
  return ac.reciboDoEnvio({ id, nome: texto(e.nome), tipo: texto(e.tipo), tamanho, recebidoEm: instante(e.recebidoEm), ...(Array.isArray(e.distribuicao) ? { distribuicao: e.distribuicao.map(l => ({ data: texto(objeto(l)?.data), valor: texto(objeto(l)?.valor), banco: texto(objeto(l)?.banco) })) } : {}), ...(recusa ? { recusa: { motivo: texto(recusa.motivo), em: instante(recusa.em) } } : {}), ...(aprovado ? { aprovado: { em: instante(aprovado.em) } } : {}) });
}

/** chamados/{id}: { id, tipo, titulo, situacao, mensagens: [{ de, autor, texto, em }] } (do escritório, o primeiro nome de quem respondeu ou "Escritório"). */
export function lerChamado(id: string, x: unknown): ac.ChamadoDoCliente | null {
  const c = objeto(x);
  if (!c) return null;
  const mensagens = lista(c.mensagens).map(objeto).filter((m): m is Solto => !!m && !!texto(m.texto))
    .map(m => ({ de: texto(m.de), autor: texto(m.autor), texto: texto(m.texto), em: instante(m.em) }));
  // a mesma lista branca do robô (chamadoDoCliente): tipo e situação desconhecidos viram "outro" e "aberto"
  const ch = ac.chamadoDoCliente({ id, tipo: texto(c.tipo), titulo: texto(c.titulo) || 'Chamado', situacao: texto(c.situacao), mensagens });
  // o passo atual do pedido do DP, como o robô projetou (23/11/2026, ficha processos-visiveis): só um
  const p = objeto(c.passo);
  const n = Number(p?.n), total = Number(p?.total);
  return p && texto(p.nome) && Number.isInteger(n) && Number.isInteger(total) && n >= 1 && n <= total && total <= 10 ? { ...ch, passo: { nome: texto(p.nome).slice(0, 60), n, total } } : ch;
}

/** a última mensagem (ou a primeira, se não tem hora): a ordem do histórico, o mais recente em cima */
const ultimaHora = (c: ac.ChamadoDoCliente) => c.mensagens.reduce((m, x) => (x.em > m ? x.em : m), '');
export const maisRecentePrimeiro = (a: ac.ChamadoDoCliente, b: ac.ChamadoDoCliente) => ultimaHora(b).localeCompare(ultimaHora(a));

// ---------------------------------- o que o cliente mandou e ainda não voltou ----------------------------------

/** Um chamado aberto agora (o id é o do pedido na caixa: o robô usa o mesmo id no chamado). */
export interface ChamadoPendente { id: string; tipo: ac.TipoDeChamado; titulo: string; texto: string; em: string }
/** Uma resposta mandada agora num chamado que já existe. */
export interface RespostaPendente { chamadoId: string; texto: string; em: string }

/** dá uma folga de 10 min no relógio do computador do cliente (a hora da mensagem no espelho é a do robô) */
const FOLGA_MS = 10 * 60 * 1000;

/** A resposta já está no espelho? (uma mensagem do cliente com o mesmo texto, de depois que ela saiu) */
export function respostaVoltou(r: RespostaPendente, chamados: ac.ChamadoDoCliente[]): boolean {
  const c = chamados.find(x => x.id === r.chamadoId);
  const desde = new Date(r.em).getTime() - FOLGA_MS;
  return !!c && c.mensagens.some(m => m.de === 'cliente' && m.texto.trim() === r.texto.trim() && !(new Date(m.em).getTime() < desde));
}

/**
 * Os chamados do espelho com o que o cliente mandou e o robô ainda não processou: o chamado novo aparece "aberto" com a
 * mensagem dele, e a resposta entra no fim da conversa (o chamado volta para "aberto", como o robô faz). Some daqui
 * quando o espelho traz o de verdade.
 */
export function comPendentes(chamados: ac.ChamadoDoCliente[], novos: ChamadoPendente[], respostas: RespostaPendente[]): ac.ChamadoDoCliente[] {
  const ids = new Set(chamados.map(c => c.id));
  const abertos: ac.ChamadoDoCliente[] = novos.filter(p => !ids.has(p.id)).map(p => ({
    id: p.id, tipo: p.tipo, titulo: p.titulo, situacao: 'aberto',
    mensagens: [{ de: 'cliente', autor: 'Você', texto: p.texto, em: p.em }],
  }));
  const comRespostas = chamados.map(c => {
    const minhas = respostas.filter(r => r.chamadoId === c.id && !respostaVoltou(r, chamados));
    if (!minhas.length) return c;
    return {
      ...c, situacao: c.situacao === 'respondido' ? 'aberto' as const : c.situacao,
      mensagens: [...c.mensagens, ...minhas.map(r => ({ de: 'cliente' as const, autor: 'Você', texto: r.texto, em: r.em }))],
    };
  });
  return [...abertos, ...comRespostas].sort(maisRecentePrimeiro);
}

// ---------------------------------- o estado da tela ----------------------------------

export interface PartesDoEspelho {
  resumo: ac.ResumoDoCliente | null;
  /** o Registro (12/11/2026): resumo/pessoal e os documentos do DP (opcionais: o link antigo, ou sem DP, não tem) */
  pessoal?: ac.ResumoDoPessoal | null;
  documentosDp?: ac.DocumentoDoDp[];
  faturamento?: ac.ResumoDoFaturamento | null;
  /** a logo (resumo/marca) */
  logo?: string | null;
  /** os parcelamentos ativos (resumo/parcelamentos; ficha parcelamentos, 18/11/2026) */
  parcelamentos?: ac.ParcelamentoNaArea[];
  /** as entregas a confirmar (resumo/entregas; ficha confirmar-entrega, 18/11/2026) */
  entregas?: ac.EntregaParaConfirmar[];
  /** a ficha cadastral (resumo/ficha; ficha dados-cadastrais, 18/11/2026) */
  ficha?: FichaDaEmpresa | null;
  /** o acervo do escritório (documentos/* com tipo 'escritorio'; ficha documentos-do-escritorio, 17/11/2026) */
  documentos?: (DocumentoDoCliente & { partes?: number; imposto?: ac.ImpostoAntigo })[];
  /** o certificado A1 do cofre (resumo/certificado; ficha certificado-digital, 17/11/2026) */
  certificado?: CertificadoDigital | null;
  /** a relação de documentos do mês (resumo/relacao, 29/12/2026): só a empresa com o checklist ligado no cadastro do nads tem */
  relacao?: ac.RelacaoNoEspelho | null;
  /** o que falta mandar (resumo/pendencias) e os pedidos do Mandei (resumo/tickets), no sino (17/11/2026) */
  avisos?: AvisoDoEscritorio[];
  /** os comunicados do escritório (22/11/2026, ficha comunicados) */
  comunicados?: ac.ComunicadoNaArea[];
  tickets?: mandei.TicketNaArea[];
  /** resumo/atendimentos (28/12/2026) */
  atendimentosDoWhatsapp?: ac.AtendimentoNaArea[];
  /** as DANFEs prontas (documentos com tipo 'danfe') */
  danfes?: DanfeNoEspelho[];
  /** o nome do link (o documento areasCliente/{token}): só para o topo enquanto o robô não gravou o resumo */
  nomeDoLink: string;
  guias: ac.GuiaDoCliente[];
  agenda: ac.AgendaDoMes[];
  envios: ac.ReciboDeEnvio[];
  chamados: ac.ChamadoDoCliente[];
}

/** A guia paga pelo extrato como a aba Pagas mostra (plano do Acessórias, 18/11/2026, ficha guia-paga-confirmada; frase do dono: "Seguir"). */
function guiaPaga(g: ac.GuiaDoCliente): GuiaPaga {
  return { id: g.id, tipo: g.tipo, nome: ac.rotuloDaGuia(g), competencia: g.competencia, valor: g.valor, pagoEm: g.pagoEm ?? '', vencimento: g.vencimento, temPdf: g.temPdf, temComprovante: false };
}

/** O que a tela recebe de um link do banco: o que o espelho tem; as seções sem fonte ficam vazias e escondidas. */
export function estadoDoEspelho(p: PartesDoEspelho, novos: ChamadoPendente[] = [], respostas: RespostaPendente[] = []): EstadoDaArea {
  const resumo = p.resumo ?? (p.nomeDoLink ? { empresas: [{ codigo: 0, nome: p.nomeDoLink, cnpj: '' }], escritorio: {}, atualizadoEm: '' } : null);
  const pessoal = p.pessoal ?? null;
  const documentosDp = p.documentosDp ?? [];
  // os honorários (24/11/2026, ficha 50) saem das guias de imposto: quadro próprio, nunca "pago" nem "vencida"
  const impostos = p.guias.filter(g => g.tipo !== 'HON');
  const honorarios = p.guias.filter(g => g.tipo === 'HON').map(({ pagoEm: _pagoEm, ...g }) => g).sort((a, b) => b.competencia.localeCompare(a.competencia));
  return {
    ...AREA_VAZIA, carregado: true, valido: true, exemplos: false,
    // a Central de documentos só aparece quando o escritório pôs algo na pasta (ficha documentos-do-escritorio)
    // a aba Pagas só aparece quando o robô achou alguma paga pelo extrato (ficha guia-paga-confirmada, 18/11/2026)
    secoes: { ...SECOES_DO_BANCO, documentos: (p.documentos ?? []).length > 0, pagas: impostos.some(g => g.pagoEm) },
    documentos: (p.documentos ?? []).map(({ partes: _partes, imposto, ...d }) => (imposto ? { ...d, valor: imposto.valor } : d)),
    resumo, pessoal, documentosDp, faturamento: p.faturamento ?? null, logo: p.logo ?? null, danfes: p.danfes ?? [], certificado: p.certificado ?? null, relacao: p.relacao ?? null, avisos: p.avisos ?? [], comunicados: p.comunicados ?? [], tickets: p.tickets ?? [], atendimentosDoWhatsapp: p.atendimentosDoWhatsapp ?? [], ficha: p.ficha ?? null, entregas: p.entregas ?? [], parcelamentos: p.parcelamentos ?? [],
    // a paga sai de "a pagar" e vai para Pagas (o comprovante para baixar ainda não tem fonte)
    guias: impostos.filter(g => !g.pagoEm),
    pagas: impostos.filter(g => g.pagoEm).map(guiaPaga),
    emitidas: ac.guiasDoQuadro(impostos, (p.documentos ?? []).flatMap(d => (d.imposto ? [d.imposto] : [])), p.faturamento?.empresas ?? []),
    honorarios,
    agenda: [...p.agenda].sort((a, b) => a.mes.localeCompare(b.mes)),
    envios: [...p.envios].sort((a, b) => b.recebidoEm.localeCompare(a.recebidoEm)),
    chamados: comPendentes(p.chamados, novos, respostas),
  };
}

// ---------------------------------- as caixas de entrada (o que o cliente cria) ----------------------------------

/** areaClienteChamados sem o criadoEm (o repositório põe a hora do servidor): as chaves que a regra aceita. */
export interface PedidoDeChamado { token: string; tipo: ac.TipoDeChamado; texto: string; titulo?: string; chamadoId?: string }

/**
 * O pedido de chamado: o novo leva o título (a primeira linha, até 60 letras; a regra aceita até 120); a resposta leva o
 * id do chamado e o tipo dele (a regra exige o tipo). Devolve o erro em português, ou o pedido.
 */
export function pedidoDeChamado(token: string, dados: { tipo: string; texto: string; chamadoId?: string }): { erro: string } | { pedido: PedidoDeChamado } {
  if (!ehTokenDoLink(token)) return { erro: 'Este link não vale mais. Peça um novo ao escritório.' };
  const texto = dados.texto.trim();
  const erro = ac.erroDoNovoChamado(dados.tipo, texto);
  if (erro) return { erro };
  const tipo = dados.tipo as ac.TipoDeChamado;
  if (dados.chamadoId != null) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(dados.chamadoId)) return { erro: 'Não achamos este chamado.' };
    return { pedido: { token, chamadoId: dados.chamadoId, tipo, texto } };
  }
  return { pedido: { token, tipo, titulo: ac.tituloDoChamado(tipo, texto).slice(0, 120), texto } };
}

/** areaClienteEnvios sem o criadoEm: as chaves que a regra aceita. */
export interface PedidoDeEnvio { token: string; nome: string; tipo: ac.TipoDeEnvio; mime: string; tamanho: number; base64: string }

/** 700 KB em base64 dão ~956 mil letras: o teto da regra é 960 mil */
const MAIOR_BASE64 = 960_000;
const TIPOS_DE_ENVIO = new Set<string>(ac.TIPOS_DE_ENVIO.map(t => t.valor));

/** O pedido de envio de um arquivo (o mime pela extensão, como a regra e o robô esperam). Devolve o erro, ou o pedido. */
export function pedidoDeEnvio(token: string, tipo: string, arquivo: { nome: string; tamanho: number }, base64: string): { erro: string } | { pedido: PedidoDeEnvio } {
  if (!ehTokenDoLink(token)) return { erro: 'Este link não vale mais. Peça um novo ao escritório.' };
  if (!TIPOS_DE_ENVIO.has(tipo)) return { erro: 'Escolha o que é o arquivo.' };
  const erro = ac.erroDoEnvio(arquivo);
  if (erro) return { erro };
  if (arquivo.nome.length > 200) return { erro: arquivo.nome.slice(0, 40) + '…: o nome do arquivo é grande demais. Troque por um nome mais curto.' };
  if (!Number.isInteger(arquivo.tamanho) || !base64 || base64.length > MAIOR_BASE64) return { erro: arquivo.nome + ': não deu para ler o arquivo.' };
  return { pedido: { token, nome: arquivo.nome, tipo: tipo as ac.TipoDeEnvio, mime: ac.mimeDoEnvio(arquivo.nome), tamanho: arquivo.tamanho, base64 } };
}

/** Os bytes do arquivo em base64 (em blocos, para não estourar a pilha com 700 KB). */
export function base64DosBytes(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** O nome do PDF da guia que desce para o cliente (o mesmo do exemplo). */
export const nomeDoPdfDaGuia = (g: Pick<ac.GuiaDoCliente, 'tipo' | 'competencia' | 'tributo'> | null) =>
  (g ? `guia-${[g.tipo, g.tributo].filter(Boolean).join('-').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${g.competencia}.pdf` : 'guia.pdf');
