// Os bancos da empresa no Extrator: uma linha por banco (extrato + razão de cada um). Com os bancos no Cadastro
// (Tarefas › Cadastro), as linhas são as contas de lá que valem na competência. Sem cadastro, como antes: a lista
// provisória de empresas/bancos.ts e os bancos adicionados na tela (valendo de uma competência em diante).
// Arquivo sem banco, ou da linha genérica "Banco", é do primeiro banco (os importados antes de ter mais de um).
import { bancosDaEmpresa, rotuloDaConta, type BancoDaEmpresa } from '../../../empresas/bancos';
import { bancosDoCadastroNa, primeiroBancoDoCadastro } from '../../../empresas/cadastro/regras';
import type { CadastroDaEmpresa } from '../../../empresas/cadastro/tipos';
import type { ArquivoImportado, EmpresaExtrator, RegistroAuditoria } from '../tipos';

/** O banco de um arquivo (o primeiro banco da empresa, se o arquivo é de antes ou da linha genérica). */
export function bancoDoArquivo(a: ArquivoImportado, primeiro: string): string {
  return a.banco && a.banco !== 'banco' ? a.banco : primeiro;
}

/**
 * Os extratos sem banco (ou da linha genérica "Banco") que são cópia de um extrato de outro banco da empresa: os mesmos
 * lançamentos, na mesma data e no mesmo valor (Vitor, 21/12/2026, na 55: o PDF do BB de 10/2026 entrou na linha "Banco"
 * antes de o Cadastro ter os bancos; com o Sicoob em primeiro, o 10/2026 do Sicoob mostrava os 55 lançamentos do BB, e o
 * mesmo PDF já estava no BB). O que é só do primeiro banco (sem igual em outro) continua dele.
 */
export function copiasNaLinhaGenerica(e: EmpresaExtrator, primeiro: string): ArquivoImportado[] {
  const chave = (a: ArquivoImportado) => a.lancamentos.map(l => l.data + '|' + l.valor).sort().join(',');
  const deOutroBanco = new Set(e.arquivos.filter(a => a.lado === 'banco' && a.lancamentos.length && bancoDoArquivo(a, primeiro) !== primeiro).map(chave));
  return e.arquivos.filter(a => a.lado === 'banco' && (!a.banco || a.banco === 'banco') && a.lancamentos.length > 0 && deOutroBanco.has(chave(a)));
}

/** Tira as cópias da linha genérica (copiasNaLinhaGenerica), com o registro na auditoria. */
export function tirarCopiasDaLinhaGenerica(e: EmpresaExtrator, primeiro: string, agora: Date): { empresa: EmpresaExtrator; tirados: number } {
  const copias = copiasNaLinhaGenerica(e, primeiro);
  if (!copias.length) return { empresa: e, tirados: 0 };
  const ids = new Set(copias.map(a => a.id));
  const reg: RegistroAuditoria = {
    ts: agora.toISOString(), acao: 'Tirou extrato de outro banco', tom: 'ok',
    detalhe: copias.map(a => a.nome + ' (' + a.lancamentos.length + ' lançamento(s))').join(', ') + ': estava sem banco e é o mesmo extrato de outro banco da empresa',
  };
  return { empresa: { ...e, arquivos: e.arquivos.filter(a => !ids.has(a.id)), auditoria: [reg, ...e.auditoria] }, tirados: copias.length };
}

/**
 * As linhas de banco da competência e o primeiro banco (o dos arquivos sem banco). Com os bancos cadastrados,
 * vêm do Cadastro (e os adicionados na tela do Extrator, de antes, ficam de fora: o cadastro já os trouxe);
 * sem cadastro, como antes.
 */
export function bancosDaEmpresaNa(e: EmpresaExtrator, cadastro: CadastroDaEmpresa | null, codigo: number | null, competencia: string): { bancos: BancoDaEmpresa[]; primeiro: string } {
  if (cadastro?.bancos) return { bancos: bancosDoCadastroNa(cadastro, codigo, competencia), primeiro: primeiroBancoDoCadastro(cadastro, codigo) };
  const cadastrados = bancosDaEmpresa(codigo);
  return { bancos: bancosNaCompetencia(e, cadastrados, competencia), primeiro: cadastrados[0].id };
}

/**
 * As linhas da competência ('aaaa-mm'): os bancos cadastrados e os adicionados até ela. A linha genérica
 * "Banco" (empresa sem cadastro) sai quando já há banco adicionado e ela não tem arquivo nenhum.
 */
export function bancosNaCompetencia(e: EmpresaExtrator, cadastrados: readonly BancoDaEmpresa[], competencia: string): BancoDaEmpresa[] {
  const adicionados = (e.bancos || []).filter(b => b.desde <= competencia && !cadastrados.some(c => c.id === b.id)).map(({ desde: _desde, ...b }) => b);
  const primeiro = cadastrados[0]?.id;
  const semArquivo = (id: string) => !e.arquivos.some(a => primeiro && bancoDoArquivo(a, primeiro) === id);
  const base = cadastrados.length === 1 && cadastrados[0].id === 'banco' && adicionados.length && semArquivo('banco') ? [] : cadastrados;
  return [...base, ...adicionados];
}

/** Até que dia do mês um extrato de outro período ainda é só a ponta da virada. */
const ULTIMO_DIA_DA_PONTA = 10;

/**
 * O mês em que o extrato é só a ponta de um PDF de antes (Vitor, 10/11/2026, na 581: o "10.2025 a 02.2026" vai até 03/03 e o
 * março aparecia importado, com os outros lançamentos do mês "apenas no razão"): todo arquivo do mês começa antes dele e termina
 * nos primeiros dias, e o razão do mês, se já veio, continua depois disso.
 */
export function soAPontaDoMes(extratos: readonly Pick<ArquivoImportado, 'lancamentos'>[], razoes: readonly Pick<ArquivoImportado, 'lancamentos'>[], mes: string): boolean {
  let ultimo = '';
  for (const a of extratos) {
    const datas = a.lancamentos.map(l => l.data).sort();
    const fim = datas[datas.length - 1];
    if (!fim || datas[0] >= mes || !fim.startsWith(mes) || Number(fim.slice(8, 10)) > ULTIMO_DIA_DA_PONTA) return false;
    if (fim > ultimo) ultimo = fim;
  }
  if (!ultimo) return false;
  const doRazao = razoes.flatMap(a => a.lancamentos).filter(l => l.data.startsWith(mes));
  return !doRazao.length || doRazao.some(l => l.data > ultimo);
}

/** Os arquivos de um banco e lado com lançamento na competência. */
export function arquivosDoBanco(e: EmpresaExtrator, banco: string, primeiro: string, lado: ArquivoImportado['lado'], competencia: string): ArquivoImportado[] {
  return e.arquivos.filter(a => a.lado === lado && bancoDoArquivo(a, primeiro) === banco && a.lancamentos.some(l => l.data.startsWith(competencia)));
}

/**
 * O mesmo que o arquivosDoBanco, num índice montado uma vez (banco, lado e mês → os arquivos, na ordem da empresa): a tela
 * dos bancos chamava o arquivosDoBanco para cada banco × mês × lado a cada desenho, e cada chamada varria todos os
 * lançamentos (19/10/2026: "o nads está lerdo em outras máquinas").
 */
export function indiceDosArquivos(e: EmpresaExtrator, primeiro: string): (banco: string, lado: ArquivoImportado['lado'], competencia: string) => ArquivoImportado[] {
  const m = new Map<string, ArquivoImportado[]>();
  for (const a of e.arquivos) {
    const b = bancoDoArquivo(a, primeiro);
    for (const mes of new Set(a.lancamentos.map(l => l.data.slice(0, 7)))) {
      const k = b + '|' + a.lado + '|' + mes;
      const lista = m.get(k);
      if (lista) lista.push(a); else m.set(k, [a]);
    }
  }
  return (banco, lado, competencia) => m.get(banco + '|' + lado + '|' + competencia) || [];
}

/** Adiciona um banco à empresa, valendo desta competência em diante (fica na auditoria). */
export function adicionarBanco(e: EmpresaExtrator, banco: BancoDaEmpresa, desde: string, agora: Date): EmpresaExtrator {
  if ((e.bancos || []).some(b => b.id === banco.id)) return e;
  const conta = rotuloDaConta(banco);
  const reg: RegistroAuditoria = { ts: agora.toISOString(), acao: 'Adicionou banco', detalhe: banco.nome + (conta ? ' · ' + conta : '') + ' · a partir de ' + desde.slice(5) + '/' + desde.slice(0, 4), tom: 'ok' };
  return { ...e, bancos: [...(e.bancos || []), { ...banco, desde }], auditoria: [reg, ...e.auditoria] };
}
