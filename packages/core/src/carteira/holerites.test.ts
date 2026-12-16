import { describe, expect, it } from 'vitest';
import { lerHolerite, pessoaDoHolerite } from './holerites';

// o texto do Demonstrativo de Pagamento de Salário do Alterdata (o exemplo do Vitor, 04/12/2026), como o PDF devolve
const TEXTO = 'Código Descrição Referência Vencimentos Descontos NILMA CONTABILIDADE LTDA TV MARTINHO REGO, 30 SALA 101/105 '
  + '27.872.981/0001-13 000010 VITOR EDUARDO DIAS OLIVEIRA AUXILIAR DE ESCRITORIO EM GERAL Depto.: Contábil Ref.: 11/2026 '
  + 'Demonstrativo de Pagamento de Salário CPF: 15981202637 00284 - 001 Salario Base 014:40 180,00 Valor Líquido 159,00 03/02/2021';

const EQUIPE = [
  { uid: 'u-vitor', nome: 'Vitor', email: 'vit.edw@exemplo.com' },
  { uid: 'u-gus', nome: 'Gustavo.S' },
  { uid: 'u-felipe', nome: 'Felipe', sobrenome: 'Souza' },
  { uid: 'u-felipe2', nome: 'Felipe', sobrenome: 'Lima' },
  { uid: 'u-clara', nome: 'Clara' },
];

describe('holerites em lote', () => {
  it('lê matrícula, nome, CPF, mês e líquido', () => {
    expect(lerHolerite(TEXTO, '000010-VITOR EDUARDO DIAS OLIVEIRA.PDF')).toEqual({
      matricula: '000010', nome: 'VITOR EDUARDO DIAS OLIVEIRA', cpf: '15981202637', competencia: '2026-11', liquido: 159,
    });
  });
  it('o líquido antes do rótulo, como o PDF do navegador devolve', () => {
    expect(lerHolerite('Previna-se!  159,00 Valor Líquido 03/02/2021 Ref.: 11/2026', '000010-VITOR.PDF').liquido).toBe(159);
  });
  it('sem o nome no arquivo, pega do texto', () => {
    expect(lerHolerite(TEXTO, 'holerite.pdf').nome).toBe('VITOR EDUARDO DIAS OLIVEIRA');
  });
  it('acha a pessoa pelo primeiro nome e desempata pelo sobrenome', () => {
    expect(pessoaDoHolerite('VITOR EDUARDO DIAS OLIVEIRA', EQUIPE)).toBe('u-vitor');
    expect(pessoaDoHolerite('FELIPE SOUZA SANTOS', EQUIPE)).toBe('u-felipe');
    expect(pessoaDoHolerite('GUSTAVO SILVA', EQUIPE)).toBe('u-gus');
    expect(pessoaDoHolerite('CLÁRA MARIA', EQUIPE)).toBe('u-clara');
  });
  it('sem ninguém ou empatado, não escolhe', () => {
    expect(pessoaDoHolerite('JOAO PEREIRA', EQUIPE)).toBeNull();
    expect(pessoaDoHolerite('FELIPE ALVES', EQUIPE)).toBeNull();
  });
});
