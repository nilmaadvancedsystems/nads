// O cadastro de caixas em lote (23/12/2026, a tela refeita): o lugar, o ano e os envelopes uma vez só, e um código por linha.
// Cada linha diz o que vai acontecer (nova, mover para cá, já está aqui ou problema) antes de gravar. Tudo puro: a gravação
// fica em apps/web (dados/arquivoFisicoLote.ts).
import { diaEmBrasilia } from '../formatos';
import { tipoNaEtiqueta } from '../tarefas/regras/etiquetasDoEnvelope';
import type { EmpresaDoArquivo } from './busca';
import { adicionarEnvelopes, codigoDaCaixa, montarCaixa, problemaDaCaixa, saiuDoEscritorio, type Caixa, type Departamento, type RascunhoDaCaixa } from './caixas';
import { procurarEnvelope } from './envelopeLido';
import { lerLugar, rotuloDoLugar, type Lugar } from './locais';
import { compararLugares, fileiraVizinha, linhasDoLugar, mapaDoArquivo, mesmoLocal, rotuloDeCaixas } from './prateleiras';
import { caixasPorEmpresa, ehParteDeUmNome, empresasQueBatem, listaEscrita, localEscrito, lugarDaCaixa, resumoDosEnvelopes } from './textos';

const anoDe = (agora: Date) => Number(diaEmBrasilia(agora).slice(0, 4));

// ---------------------------------------------------------------------------------------------------------------------
// o cabeçalho
// ---------------------------------------------------------------------------------------------------------------------

export type EnvelopesDoLote = 'ano-inteiro' | 'ate-mes-passado' | 'nenhum';
export const ROTULO_DOS_ENVELOPES: Record<EnvelopesDoLote, string> = { 'ano-inteiro': 'Janeiro a dezembro', 'ate-mes-passado': 'Até o mês passado', nenhum: 'Nenhum' };

/** O que vale para todas as linhas. */
export interface CabecalhoDoLote {
  /** null: ainda não escolhida */
  prateleira: number | null;
  fileira: number | null;
  ano: number | null;
  departamento: Departamento;
  /** 'AAAA-MM-DD' ('' enquanto a data digitada não vale) */
  arquivadaEm: string;
  envelopes: EnvelopesDoLote;
}

/** O cabeçalho ao abrir: o lugar da fileira aberta (ou null), o ano sugerido, Fiscal, hoje e os envelopes do ano. */
export function cabecalhoDoLote(caixas: readonly Caixa[], lugar: Lugar | null, agora: Date): CabecalhoDoLote {
  const ano = anoSugerido(caixas, lugar, anoDe(agora));
  return { prateleira: lugar?.prateleira ?? null, fileira: lugar?.fileira ?? null, ano, departamento: 'Fiscal', arquivadaEm: diaEmBrasilia(agora), envelopes: envelopesSugeridos(ano, agora) };
}

/** O ano mais comum entre as caixas do lugar (no empate, o mais novo); sem lugar ou vazio, o ano atual. */
export function anoSugerido(caixas: readonly Caixa[], lugar: Lugar | null, anoDeHoje: number): number {
  if (!lugar) return anoDeHoje;
  const vezes = new Map<number, number>();
  for (const c of caixas) if (!saiuDoEscritorio(c) && mesmoLocal(c.local, rotuloDoLugar(lugar))) vezes.set(c.ano, (vezes.get(c.ano) || 0) + 1);
  return [...vezes].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? anoDeHoje;
}

/** 'ano-inteiro' para ano já encerrado, 'ate-mes-passado' para o corrente, 'nenhum' para o que vem. */
export function envelopesSugeridos(ano: number, agora: Date): EnvelopesDoLote {
  const hoje = anoDe(agora);
  return ano < hoje ? 'ano-inteiro' : ano === hoje ? 'ate-mes-passado' : 'nenhum';
}

/** As competências da escolha: 'ate-mes-passado' de um ano encerrado dá os 12 meses; do ano corrente em janeiro, nenhuma. */
export function competenciasDoLote(envelopes: EnvelopesDoLote, ano: number, agora: Date): string[] {
  const [anoDeHoje, mesDeHoje] = diaEmBrasilia(agora).split('-').map(Number);
  const ate = envelopes === 'nenhum' ? 0 : envelopes === 'ano-inteiro' || ano < anoDeHoje ? 12 : ano === anoDeHoje ? mesDeHoje - 1 : 0;
  return Array.from({ length: ate }, (_, i) => ano + '-' + String(i + 1).padStart(2, '0'));
}

/** "Próxima fileira": o mesmo cabeçalho, uma fileira adiante (da última passa para a primeira da prateleira seguinte), com o ano sugerido dela. */
export function proximaFileiraDoLote(cabecalho: CabecalhoDoLote, caixas: readonly Caixa[], agora: Date): CabecalhoDoLote {
  const { prateleira, fileira } = cabecalho;
  if (prateleira == null || fileira == null) return cabecalho;
  const lugar = fileiraVizinha(mapaDoArquivo(caixas), { prateleira, fileira }, 1);
  // acabou o arquivo: a pessoa escolhe
  if (!lugar) return { ...cabecalho, prateleira: null, fileira: null };
  // na fileira vazia segue o ano em que a pessoa está: quem cadastra as de 2022 costuma ter mais delas na próxima
  const ano = linhasDoLugar(caixas, lugar, agora).length ? anoSugerido(caixas, lugar, anoDe(agora)) : cabecalho.ano;
  const envelopes = ano == null || ano === cabecalho.ano || cabecalho.envelopes === 'nenhum' ? cabecalho.envelopes : envelopesSugeridos(ano, agora);
  return { ...cabecalho, ...lugar, ano, envelopes };
}

// ---------------------------------------------------------------------------------------------------------------------
// o que a pessoa digita
// ---------------------------------------------------------------------------------------------------------------------

/** Uma linha digitada; null quer dizer "o do cabeçalho" ou "o automático". É o estado que a tela guarda. */
export interface LinhaDigitada {
  /** única na janela */
  chave: string;
  codigo: number;
  ano: number | null;
  /** a pessoa disse "É outra caixa": cria uma nova em vez de mover a que existe */
  outraCaixa: boolean;
  // Mais campos
  tipo: string | null;
  numero: number | null;
  /** o lugar escrito à mão, no lugar da prateleira e fileira do cabeçalho */
  local: string | null;
  observacoes: string;
}

export interface EntradaDoLote {
  /** as linhas novas, na ordem */
  linhas: LinhaDigitada[];
  /** o que não entrou: { texto: '9999', motivo: 'Não há empresa com o código 9999.' } */
  recusados: { texto: string; motivo: string }[];
  /** o nome digitado serve a mais de uma: a pessoa escolhe nas sugestões */
  varias: EmpresaDoArquivo[];
  /** os códigos que não existem (também estão em `recusados`), sem repetir, em ordem */
  codigosRecusados: number[];
  /** os mesmos numa frase só, para não encher a janela de linhas iguais; '' sem nenhum */
  avisoDosRecusados: string;
  /** os motivos que a frase não cobre (nome que não serve): a tela mostra estes junto do aviso */
  outrosAvisos: string[];
  /** o que volta ao campo para corrigir, com o ano que foi digitado ('14 2022'): sem ele a caixa iria para o ano do cabeçalho */
  paraCorrigir: string;
}

/**
 * Lê o campo no Enter ou ao colar: um código, um nome, "565 2022", ou vários separados por linha, vírgula, ponto e vírgula ou
 * espaço. `proximaChave` dá a chave de cada linha nova (um contador da tela).
 */
export function lerEntradaDoLote(texto: string, empresas: readonly EmpresaDoArquivo[], anoDeHoje: number, proximaChave: () => string): EntradaDoLote {
  const r: EntradaDoLote = { linhas: [], recusados: [], varias: [], codigosRecusados: [], avisoDosRecusados: '', outrosAvisos: [], paraCorrigir: '' };
  const semEmpresa = new Set<number>();
  const aCorrigir: string[] = [];
  const codigos = new Set(empresas.map(e => e.codigo));
  const por = (codigo: number, ano: number | null) => { r.linhas.push({ ...linhaVazia, chave: proximaChave(), codigo, ano }); };
  const ehAno = (s: string | undefined) => !!s && /^\d{4}$/.test(s) && Number(s) >= 1950 && Number(s) <= anoDeHoje + 1;
  // noCampo: o que volta para corrigir; codigo: o que não existe (vai para a frase única em vez de um aviso por linha)
  const recusar = (texto: string, motivo: string, noCampo: string, codigo?: number) => {
    r.recusados.push({ texto, motivo });
    aCorrigir.push(noCampo);
    if (codigo == null) r.outrosAvisos.push(motivo);
    else semEmpresa.add(codigo);
  };
  const ler = (pedaco: string, sozinho: boolean) => {
    const palavras = pedaco.split(/\s+/);
    if (palavras.every(p => /^\d+$/.test(p))) {
      // só números: códigos, cada um com o ano logo depois, se houver ("565 2022 292 62")
      for (let i = 0; i < palavras.length; i++) {
        const codigo = Number(palavras[i]);
        const ano = ehAno(palavras[i + 1]) ? Number(palavras[++i]) : null;
        if (codigos.has(codigo)) por(codigo, ano);
        else recusar(String(codigo), 'Não há empresa com o código ' + codigo + '.', ano ? codigo + ' ' + ano : String(codigo), codigo);
      }
      return;
    }
    const { nome, ano } = nomeEAno(pedaco, empresas);
    let achadas = empresasQueBatem(empresas, nome);
    // a linha copiada de uma planilha, com o código na frente e o nome de outro jeito: vale o código
    if (!achadas.length && /^\d+$/.test(palavras[0])) achadas = empresas.filter(e => e.codigo === Number(palavras[0]));
    const exata = achadas.filter(e => e.nome.trim().toLowerCase() === nome.toLowerCase());
    if (exata.length === 1) achadas = exata;
    if (achadas.length === 1) por(achadas[0].codigo, ano);
    else if (!achadas.length) {
      // o código na frente do nome que não existe (coluna colada da planilha) entra na frase dos códigos
      const codigo = /^\d+$/.test(palavras[0]) && !codigos.has(Number(palavras[0])) ? Number(palavras[0]) : undefined;
      recusar(pedaco, 'Nenhuma empresa com "' + nome + '".', pedaco, codigo);
    } else if (sozinho) r.varias = achadas;
    else recusar(pedaco, 'Mais de uma empresa com "' + nome + '": digite o código.', pedaco);
  };
  const tudo = texto.trim();
  if (!tudo) return r;
  // a vírgula pode ser do nome: antes de separar, vê se o texto inteiro é uma empresa
  const pedacos = ehParteDeUmNome(tudo, empresas) ? [tudo] : tudo.split(/[\n\r,;]+/).map(p => p.trim()).filter(Boolean);
  for (const p of pedacos) ler(p, pedacos.length === 1);
  r.codigosRecusados = [...semEmpresa].sort((a, b) => a - b);
  r.avisoDosRecusados = avisoDosCodigos(r.codigosRecusados);
  r.paraCorrigir = aCorrigir.join(', ');
  return r;
}

function avisoDosCodigos(codigos: readonly number[]): string {
  if (!codigos.length) return '';
  return 'Não há empresa com ' + (codigos.length === 1 ? 'o código ' : 'os códigos ') + listaEscrita(codigos) + '.';
}

const linhaVazia: Omit<LinhaDigitada, 'chave' | 'codigo' | 'ano'> = { outraCaixa: false, tipo: null, numero: null, local: null, observacoes: '' };

/** Separa o ano do fim ("comercio 2022"), menos quando ele é do nome ("POSTO 2000"). */
function nomeEAno(texto: string, empresas: readonly { nome: string }[]): { nome: string; ano: number | null } {
  const t = texto.trim();
  const m = /^(.*\S)\s+((?:19[5-9]|20\d)\d)$/.exec(t);
  return m && !ehParteDeUmNome(t, empresas) ? { nome: m[1], ano: Number(m[2]) } : { nome: t, ano: null };
}

/** As empresas para mostrar enquanto digita (até 8), sem contar o ano do fim ("comercio 2022"). */
export function sugestoesDoLote(texto: string, empresas: readonly EmpresaDoArquivo[]): EmpresaDoArquivo[] {
  const { nome } = nomeEAno(texto, empresas);
  if (!nome) return [];
  if (!/^\d+$/.test(nome)) return empresasQueBatem(empresas, nome).slice(0, 8);
  // enquanto digita o código: o exato e os que começam com ele
  return empresas.filter(e => String(e.codigo).startsWith(nome)).sort((a, b) => a.codigo - b.codigo).slice(0, 8);
}

/** A linha de uma empresa escolhida nas sugestões, com o ano que estava digitado. */
export function linhaDaEmpresa(e: EmpresaDoArquivo, texto: string, chave: string): LinhaDigitada {
  return { ...linhaVazia, chave, codigo: e.codigo, ano: nomeEAno(texto, [e]).ano };
}

// ---------------------------------------------------------------------------------------------------------------------
// o lote montado
// ---------------------------------------------------------------------------------------------------------------------

export type SituacaoDaLinha = 'nova' | 'mover' | 'ja-esta' | 'problema';

export interface LinhaDoLote {
  chave: string;
  digitada: LinhaDigitada;
  situacao: SituacaoDaLinha;
  /** 'nova', 'Já está na Prateleira 2 · Fileira 4: mover para cá', 'Já está aqui' ou o problema */
  texto: string;
  codigo: number;
  nome: string;
  ano: number;
  tipo: string;
  /** '001': o da caixa nova (contando as linhas de cima) ou o da que já existe */
  numero: string;
  /** o lugar em que ela vai ficar */
  local: string;
  /** os envelopes da nova ('12 · jan–dez' ou 'nenhum'); '' nas outras */
  envelopes: string;
  /** a caixa que já existe (mover e ja-esta) */
  existente: Caixa | null;
  /** a saída da linha que casou com uma que existe: 'É outra caixa (002)' ou '' */
  outraCaixa: string;
}

/** O que gravar de uma linha (vai para gravarLote). */
export type ItemDoLote =
  | { chave: string; tipo: 'criar'; rotulo: string; rascunho: RascunhoDaCaixa; competencias: string[] }
  | { chave: string; tipo: 'mover'; rotulo: string; caixa: string; local: string };

export interface LoteMontado {
  linhas: LinhaDoLote[];
  novas: number;
  mover: number;
  jaEstao: number;
  problemas: number;
  /** o que falta no cabeçalho ('Escolha a prateleira e a fileira.') ou '' */
  problemaDoCabecalho: string;
  /** 'Cadastrar 12 caixas e mover 2', 'Cadastrar 1 caixa', 'Mover 2' ou 'Cadastrar' (nada a gravar) */
  botao: string;
  podeGravar: boolean;
  /** só as novas e as de mover: as com problema ficam na janela */
  itens: ItemDoLote[];
}

/**
 * Monta as linhas contra as caixas que existem e as linhas de cima (o próximo código conta as do próprio lote). A mesma
 * empresa, ano e departamento duas vezes no lote é problema, com a saída "É outra caixa". A linha de outro ano segue os
 * envelopes sugeridos do ano dela (menos com 'nenhum'), e o mês que já está em outra caixa da empresa não entra de novo.
 */
export function montarLote(cabecalho: CabecalhoDoLote, digitadas: readonly LinhaDigitada[], caixas: readonly Caixa[], empresas: readonly EmpresaDoArquivo[], agora: Date): LoteMontado {
  const anoDeHoje = anoDe(agora);
  const porEmpresa = caixasPorEmpresa(caixas);
  const cadastro = new Map(empresas.map(e => [e.codigo, e]));
  const { prateleira, fileira, departamento } = cabecalho;
  const localDoCabecalho = prateleira != null && fileira != null ? rotuloDoLugar({ prateleira, fileira }) : '';
  const dataVale = dataExiste(cabecalho.arquivadaEm);
  /** o que as linhas de cima já ocuparam, por empresa, ano e departamento */
  const doLote = new Map<string, { numeros: Set<number>; meses: Set<string> }>();
  const itens: ItemDoLote[] = [];

  const linhas = digitadas.map((d): LinhaDoLote => {
    const empresa = cadastro.get(d.codigo);
    const dela = porEmpresa.get(d.codigo) || [];
    const ano = d.ano ?? cabecalho.ano ?? anoDeHoje;
    const local = d.local?.trim() || localDoCabecalho;
    const nome = empresa?.nome || dela[0]?.nome || '';
    const tipo = d.tipo?.trim() || tipoDaEmpresa(empresa?.regime, dela, departamento);
    const chaveDoAno = d.codigo + '/' + ano;
    const doAno = dela.filter(c => c.ano === ano && c.departamento === departamento);
    const aqui = doAno.filter(c => !saiuDoEscritorio(c)).sort((a, b) => a.numero - b.numero);
    const deCima = doLote.get(chaveDoAno);
    const ocupar = (numero: number, meses: readonly string[] = []) => {
      const x = doLote.get(chaveDoAno) || { numeros: new Set<number>(), meses: new Set<string>() };
      x.numeros.add(numero);
      for (const m of meses) x.meses.add(m);
      doLote.set(chaveDoAno, x);
    };
    // o próximo código conta também as que já saíram do escritório e as linhas de cima
    const proximo = Math.max(0, ...doAno.map(c => c.numero), ...(deCima?.numeros || [])) + 1;
    const saida = 'É outra caixa (' + codigoDaCaixa(proximo) + ')';
    const linha = (situacao: SituacaoDaLinha, texto: string, mais: Partial<LinhaDoLote> = {}): LinhaDoLote => ({
      chave: d.chave, digitada: d, situacao, texto, codigo: d.codigo, nome, ano, tipo, numero: codigoDaCaixa(d.numero ?? proximo), local, envelopes: '', existente: null, outraCaixa: '', ...mais,
    });

    if (!empresa && !dela.length) return linha('problema', 'Não há empresa com o código ' + d.codigo + '.');
    if (!d.outraCaixa) {
      // com o código da caixa em Mais campos, a linha fala daquela; sem ele, a repetida pode ser engano de digitação
      if (deCima && (d.numero == null || deCima.numeros.has(d.numero))) return linha('problema', d.codigo + ' de ' + ano + ' já está na lista.', { outraCaixa: saida });
      const candidatas = d.numero == null ? aqui : aqui.filter(c => c.numero === d.numero);
      const noLugar = candidatas.find(c => mesmoLocal(c.local, local));
      if (!noLugar && candidatas.length > 1) {
        return linha('problema', 'Há ' + candidatas.length + ' caixas de ' + ano + ' em outro lugar (' + listaEscrita(candidatas.map(c => codigoDaCaixa(c.numero))) + '): diga o código da caixa em Mais campos.', { outraCaixa: saida });
      }
      const existente = noLugar || candidatas[0];
      if (existente) {
        ocupar(existente.numero);
        const daExistente = { numero: codigoDaCaixa(existente.numero), tipo: existente.tipo, existente, outraCaixa: saida };
        if (noLugar) return linha('ja-esta', 'Já está aqui', daExistente);
        itens.push({ chave: d.chave, tipo: 'mover', rotulo: d.codigo + ' · Caixa ' + daExistente.numero + ' · ' + ano, caixa: existente.id, local });
        const onde = !existente.local.trim() ? 'Já existe, sem prateleira' : 'Já está ' + (lerLugar(existente.local) ? 'na ' : 'em ') + localEscrito(existente.local);
        return linha('mover', onde + ': mover para cá', daExistente);
      }
    }

    const numero = d.numero ?? proximo;
    const rascunho: RascunhoDaCaixa = { codigo: d.codigo, nome, tipo, departamento, ano, numero, arquivadaEm: cabecalho.arquivadaEm, local, observacoes: d.observacoes.trim() };
    // a data errada é do cabeçalho: não se repete em cada linha
    const problema = problemaDaCaixa(dataVale ? rascunho : { ...rascunho, arquivadaEm: diaEmBrasilia(agora) }, dela, null, anoDeHoje)
      || (deCima?.numeros.has(numero) ? 'A caixa ' + codigoDaCaixa(numero) + ' já está na lista.' : '');
    if (problema) return linha('problema', problema);
    const escolha = cabecalho.envelopes === 'nenhum' || d.ano == null || d.ano === cabecalho.ano ? cabecalho.envelopes : envelopesSugeridos(ano, agora);
    const competencias = competenciasDoLote(escolha, ano, agora)
      .filter(m => !deCima?.meses.has(m) && procurarEnvelope(dela, { codigo: d.codigo, departamento, competencia: m }).situacao === 'solto');
    ocupar(numero, competencias);
    const item: Extract<ItemDoLote, { tipo: 'criar' }> = { chave: d.chave, tipo: 'criar', rotulo: d.codigo + ' · Caixa ' + codigoDaCaixa(numero) + ' · ' + ano, rascunho, competencias };
    itens.push(item);
    return linha('nova', 'nova', { envelopes: resumoDosEnvelopes(caixaDoItem(item, '', '')) });
  });

  const quantas = (s: SituacaoDaLinha) => linhas.filter(l => l.situacao === s).length;
  const novas = quantas('nova'), mover = quantas('mover');
  const problemaDoCabecalho = problemaDe(cabecalho, digitadas, dataVale, anoDeHoje);
  const botao = mover ? (novas ? rotuloDeCadastrar(novas) + ' e mover ' : 'Mover ') + mover : rotuloDeCadastrar(novas);
  return {
    linhas, novas, mover, jaEstao: quantas('ja-esta'), problemas: quantas('problema'), problemaDoCabecalho, botao,
    podeGravar: !problemaDoCabecalho && itens.length > 0, itens: problemaDoCabecalho ? [] : itens,
  };
}

/**
 * O tipo da etiqueta. Sem regime (a empresa que só existe nas caixas), vale o que já está escrito nas dela: a do mesmo
 * departamento; senão o PF ou PJ de qualquer uma, com a letra do departamento. Senão gravaria PJ onde a etiqueta diz PF.
 */
function tipoDaEmpresa(regime: string | undefined, dela: readonly Caixa[], departamento: Departamento): string {
  const padrao = tipoNaEtiqueta(regime, departamento);
  if (regime?.trim()) return padrao;
  const doDepartamento = dela.find(c => c.departamento === departamento && c.tipo.trim());
  if (doDepartamento) return doDepartamento.tipo.trim();
  const pessoa = dela.map(c => /^\s*(PF|PJ)\b/i.exec(c.tipo)?.[1]).find(Boolean);
  return pessoa ? pessoa.toUpperCase() + padrao.slice(2) : padrao;
}

/** O botão de quem só cadastra: 'Cadastrar 12 caixas'; sem nada, 'Cadastrar'. */
export function rotuloDeCadastrar(quantas: number): string {
  return quantas > 0 ? 'Cadastrar ' + rotuloDeCaixas(quantas) : 'Cadastrar';
}

/** O que falta em cima. Se todas as linhas têm o lugar (ou o ano) delas, o do cabeçalho não faz falta. */
function problemaDe(c: CabecalhoDoLote, digitadas: readonly LinhaDigitada[], dataVale: boolean, anoDeHoje: number): string {
  if (!digitadas.length || digitadas.some(d => !d.local?.trim())) {
    if (c.prateleira == null && c.fileira == null) return 'Escolha a prateleira e a fileira.';
    if (c.prateleira == null) return 'Escolha a prateleira.';
    if (c.fileira == null) return 'Escolha a fileira.';
  }
  if (!digitadas.length || digitadas.some(d => d.ano == null)) {
    if (c.ano == null) return 'Escolha o ano.';
    if (!Number.isInteger(c.ano) || c.ano < 1950 || c.ano > anoDeHoje + 1) return 'O ano da caixa não vale.';
  }
  return dataVale ? '' : 'A data do arquivamento não vale.';
}

/** 'AAAA-MM-DD' de um dia que existe (31/02 não). */
function dataExiste(iso: string): boolean {
  const t = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? Date.parse(iso + 'T00:00:00Z') : NaN;
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === iso;
}

/** A caixa nova de um item, com os envelopes dentro. */
export function caixaDoItem(item: Extract<ItemDoLote, { tipo: 'criar' }>, quem: string, agora: string): Caixa {
  const c = montarCaixa(item.rascunho, quem, agora);
  return adicionarEnvelopes(c, item.competencias, c.departamento, '', quem, agora).caixa;
}

// ---------------------------------------------------------------------------------------------------------------------
// copiar do ano passado
// ---------------------------------------------------------------------------------------------------------------------

/** O mesmo teto da gravação em lote (apps/web, dados/arquivoFisicoLote.ts). */
const MAXIMO_DE_UMA_VEZ = 200;

export interface EmpresasDoAno {
  /** as que entram na lista, em ordem */
  codigos: number[];
  /** ficaram de fora porque já têm caixa no ano novo */
  jaTem: number;
  /** passaram do teto */
  ficaramDeFora: number;
  /** 'Copiar 40 empresas', 'Copiar 1 empresa' ou 'Nada a copiar' */
  rotuloDoBotao: string;
  /** o que ficou de fora e por quê, ou '' */
  aviso: string;
}

/** As caixas daquele ano e departamento que ainda estão no escritório. */
const doEscritorio = (caixas: readonly Caixa[], ano: number, departamento: Departamento) =>
  caixas.filter(c => c.ano === ano && c.departamento === departamento && !saiuDoEscritorio(c));

/** As empresas com caixa de `ano` naquele lugar (null: o arquivo todo) que ainda não têm caixa de `anoNovo` no departamento. */
export function empresasDoAno(caixas: readonly Caixa[], { ano, departamento, lugar, anoNovo }: { ano: number; departamento: Departamento; lugar: Lugar | null; anoNovo: number }): EmpresasDoAno {
  const temNoNovo = new Set(caixas.filter(c => c.ano === anoNovo && c.departamento === departamento).map(c => c.codigo));
  const noLugar = doEscritorio(caixas, ano, departamento).filter(c => !lugar || mesmoLocal(c.local, rotuloDoLugar(lugar)));
  const todas = [...new Set(noLugar.map(c => c.codigo))].sort((a, b) => a - b);
  const faltam = todas.filter(c => !temNoNovo.has(c));
  const codigos = faltam.slice(0, MAXIMO_DE_UMA_VEZ);
  const jaTem = todas.length - faltam.length;
  const ficaramDeFora = faltam.length - codigos.length;
  const aviso = [
    jaTem ? jaTem + (jaTem === 1 ? ' já tem caixa de ' + anoNovo + ' e não entrou.' : ' já têm caixa de ' + anoNovo + ' e não entraram.') : '',
    ficaramDeFora ? 'Vieram as ' + MAXIMO_DE_UMA_VEZ + ' primeiras; ' + (ficaramDeFora === 1 ? 'faltou 1.' : 'faltaram ' + ficaramDeFora + '.') : '',
  ].filter(Boolean).join(' ');
  return { codigos, jaTem, ficaramDeFora, rotuloDoBotao: codigos.length ? 'Copiar ' + codigos.length + (codigos.length === 1 ? ' empresa' : ' empresas') : 'Nada a copiar', aviso };
}

/** As opções do seletor: o arquivo todo e, em ordem, só as fileiras com caixa daquele ano e departamento. */
export function lugaresDoAno(caixas: readonly Caixa[], ano: number, departamento: Departamento): { lugar: Lugar | null; rotulo: string; caixas: number }[] {
  const dasCaixas = doEscritorio(caixas, ano, departamento);
  const fileiras = new Map<string, { lugar: Lugar; rotulo: string; caixas: number }>();
  for (const c of dasCaixas) {
    const lugar = lugarDaCaixa(c.local);
    if (!lugar) continue;
    const rotulo = rotuloDoLugar(lugar);
    const f = fileiras.get(rotulo) || { lugar, rotulo, caixas: 0 };
    f.caixas++;
    fileiras.set(rotulo, f);
  }
  return [{ lugar: null, rotulo: 'Todas as fileiras', caixas: dasCaixas.length }, ...[...fileiras.values()].sort((a, b) => compararLugares(a.lugar, b.lugar))];
}
