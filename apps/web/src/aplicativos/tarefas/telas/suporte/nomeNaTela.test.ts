import { describe, expect, it } from 'vitest';
import { contatoDaConversa, empresaDaConversa, nomeNaLista, nomeNormal, tituloDaConversa } from './nomeNaTela';

describe('nomeNormal', () => {
  it('maiúsculas do cadastro viram o nome normal, com as ligações minúsculas e as siglas', () => {
    expect(nomeNormal('POUSADA, RESTAURANTE E PANIFICADORA JM-')).toBe('Pousada, Restaurante e Panificadora JM');
    expect(nomeNormal('LIZZ SHOW\'S LTDA')).toBe('Lizz Show\'s Ltda');
    expect(nomeNormal('COMERCIO DE MADEIRAS SAO JOAO EPP')).toBe('Comercio de Madeiras Sao Joao EPP');
    expect(nomeNormal('DA SILVA TRANSPORTES ME')).toBe('Da Silva Transportes ME');
    expect(nomeNormal('ÓTICA ÁGUIA DOURADA')).toBe('Ótica Águia Dourada');
  });
  it('o que já tem minúscula, o curto e o vazio ficam como estão', () => {
    expect(nomeNormal('Andriele Ferreira')).toBe('Andriele Ferreira');
    expect(nomeNormal('iFood LTDA')).toBe('iFood LTDA');
    expect(nomeNormal('ABC')).toBe('ABC');
    expect(nomeNormal('  ')).toBe('');
  });
});

const pousada = { nome: 'Andriele Ferreira', empresa: 'POUSADA, RESTAURANTE E PANIFICADORA JM-', razao: 'POUSADA, RESTAURANTE E PANIFICADORA JM-', numeroFormatado: '(33) 9873-3145' };

describe('o nome da conversa', () => {
  it('primeiro o contato, depois a empresa', () => {
    expect(tituloDaConversa(pousada)).toBe('Andriele Ferreira');
    expect(empresaDaConversa(pousada)).toBe('Pousada, Restaurante e Panificadora JM');
    expect(nomeNaLista(pousada)).toBe('Andriele Ferreira · Pousada, Restaurante e Panificadora JM');
  });
  it('sem nome de pessoa (igual à empresa, o número, grupo), fica a empresa', () => {
    const semNome = { ...pousada, nome: pousada.empresa };
    expect(contatoDaConversa(semNome)).toBe('');
    expect(tituloDaConversa(semNome)).toBe('Pousada, Restaurante e Panificadora JM');
    expect(nomeNaLista(semNome)).toBe('Pousada, Restaurante e Panificadora JM');
    expect(tituloDaConversa({ ...pousada, nome: '(33) 9873-3145' })).toBe('Pousada, Restaurante e Panificadora JM');
    expect(nomeNaLista({ nome: 'Clientes VIP', empresa: 'Clientes VIP', numeroFormatado: '', grupo: true })).toBe('Clientes VIP');
  });
  it('contato sem empresa (nome em maiúsculas também vira normal)', () => {
    expect(nomeNaLista({ nome: 'MARIA SOUZA', empresa: '', numeroFormatado: '(38) 9999-0000' })).toBe('Maria Souza');
  });
});
