// O CCMEI (o "Certificado da Condição de Microempreendedor Individual", em PDF) lido para o cadastro do MEI (Vitor, 01/12/2026:
// "o cadastro de MEI dentro do escritório, onde basta eu ir lá em empresa nova, ter um botão de upar o CCMEI, e deixar ele
// armazenado no banco"). Recebe o texto do PDF, uma linha por linha da página (o rótulo numa linha e o valor na de baixo, às
// vezes dois campos na mesma linha), e devolve o que a consulta à Receita devolveria, com o regime MEI. Diferente do cartão
// CNPJ, o PDF é guardado (cadastro/{empresa}/documentos/ccmei).
import { documentoDigitado } from '../../formatos';
import type { DadosDaReceita } from './receita';

const CNPJ = /\b([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2})\b/;
const CPF = /\b(\d{3}\.\d{3}\.\d{3}-\d{2})\b/;
const DATA = /\b(\d{2})\/(\d{2})\/(\d{4})\b/;
const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

/** o que o CCMEI traz além do que a Receita diria: o dono (nome civil e CPF) e a ocupação */
export interface DadosDoCcmei extends DadosDaReceita { nomeCivil: string; cpf: string; ocupacao: string }

/** A linha de valor logo abaixo do rótulo. */
function abaixo(linhas: string[], rotulo: string): string {
  const i = linhas.findIndex(l => norm(l).startsWith(rotulo));
  return i < 0 ? '' : (linhas[i + 1] || '').trim();
}

export function ehCcmei(texto: string): boolean {
  const t = norm(texto);
  return t.includes('CERTIFICADO DA CONDICAO DE') && t.includes('MICROEMPREENDEDOR INDIVIDUAL') && CNPJ.test(texto);
}

/** O CNAE do CCMEI ("3101-2/00") no jeito do cartão CNPJ e da Receita ("31.01-2-00"). */
const cnaeNoPadrao = (c: string) => { const m = /^(\d{2})(\d{2})-(\d)\/(\d{2})$/.exec(c); return m ? m[1] + '.' + m[2] + '-' + m[3] + '-' + m[4] : c; };

/** Lê o CCMEI; null se o texto não for de um CCMEI. */
export function lerCcmei(texto: string): DadosDoCcmei | null {
  if (!ehCcmei(texto)) return null;
  const linhas = texto.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  // "CNPJ  Data de Abertura": o CNPJ e a data
  const linhaCnpj = abaixo(linhas, 'CNPJ DATA DE ABERTURA') || linhas.find(l => CNPJ.test(l)) || '';
  const cnpj = (linhaCnpj.match(CNPJ) || [])[1] || '';
  const ab = linhaCnpj.match(DATA);
  // "Nome Civil  CPF": o nome do dono e, no fim, o CPF
  const civil = abaixo(linhas, 'NOME CIVIL');
  const cpf = (civil.match(CPF) || [])[1] || '';
  const nomeCivil = civil.replace(CPF, '').trim();
  // o nome empresarial do MEI é o começo do CNPJ e o nome civil ("70.162.470 FULANO DE TAL")
  const razaoSocial = abaixo(linhas, 'NOME EMPRESARIAL') || nomeCivil;
  const situacao = abaixo(linhas, 'SITUACAO CADASTRAL VIGENTE').replace(/\s*\d{2}\/\d{2}\/\d{4}\s*$/, '').trim().toUpperCase();
  // "CEP  Logradouro  Número" e "Bairro  Município  UF" (o bairro e o município, sem separação, ficam fora; o nome do
  // município sai da consulta à Receita, com o código do IBGE para a nota fiscal)
  const local = abaixo(linhas, 'BAIRRO MUNICIPIO UF');
  const uf = (local.match(/\s([A-Z]{2})$/) || [])[1] || '';
  const atividade = abaixo(linhas, 'ATIVIDADE PRINCIPAL (CNAE)');
  const ma = atividade.match(/^(\d{4}-\d\/\d{2})\s*-\s*(.+)$/);
  return {
    cnpj: documentoDigitado(cnpj),
    razaoSocial,
    fantasia: '',
    situacao,
    regime: 'MEI',
    cnae: ma ? cnaeNoPadrao(ma[1]) : '',
    cnaeDescricao: ma ? ma[2].trim() : atividade,
    municipio: '',
    uf,
    abertura: ab ? ab[3] + '-' + ab[2] + '-' + ab[1] : '',
    endereco: null,
    nomeCivil,
    cpf,
    ocupacao: abaixo(linhas, 'OCUPACAO PRINCIPAL'),
  };
}
