// O WhatsApp que a janela do Disparar confere antes de mandar (30/12/2026): o mesmo que o robô acha.
import { empresas, type financeiro } from '@nads/core';
import { expect, it } from 'vitest';
import { whatsappDoBoleto } from './boletos';

const contrato = (codigo: string, clienteId = ''): financeiro.ContratoDeHonorario => ({ id: 'h1', clienteId, codigo, nome: 'Alfa', cnpj: '', valor: 0, ativo: true, criadoEm: '', criadoPor: '' });
const cadastros = (whatsapp = '', mais = {}) => ({ carregada: true, falhou: false, porId: new Map([['alfa', { ...empresas.cadastro.cadastroVazio('Alfa', 901), contato: { whatsapp } }]]), ...mais });
const doEntregas = [
  { codigoOrigem: '901', telefone: '(38) 99999-0001', ativo: true },
  { codigoOrigem: '902', ativo: true },
  { codigoOrigem: '903', telefone: '(38) 99999-0003', ativo: false },
];

it('o de Empresas › Contato vem antes do telefone do Entregas', () => {
  expect(whatsappDoBoleto(contrato('901'), cadastros('38999990009'), doEntregas)).toBe('5538999990009');
  expect(whatsappDoBoleto(contrato('901'), cadastros(), doEntregas)).toBe('5538999990001');
});

it('sem telefone nem e-mail no Entregas, falta também para o contrato antigo', () => {
  expect(whatsappDoBoleto(contrato('902'), cadastros(), doEntregas)).toBe('');
  expect(whatsappDoBoleto(contrato('902', 'c2'), cadastros(), doEntregas)).toBe('');
});

it('o cliente inativo só vale para o contrato antigo, como no robô', () => {
  expect(whatsappDoBoleto(contrato('903', 'c3'), cadastros(), doEntregas)).toBe('5538999990003');
  expect(whatsappDoBoleto(contrato('903'), cadastros(), doEntregas)).toBe('');
});

it('sem conseguir conferir, não diz que falta', () => {
  expect(whatsappDoBoleto(contrato('902'), cadastros('', { carregada: false }), doEntregas)).toBeNull();
  expect(whatsappDoBoleto(contrato('902'), cadastros('', { falhou: true }), doEntregas)).toBeNull();
  expect(whatsappDoBoleto(contrato('902'), cadastros(), [])).toBeNull();
  expect(whatsappDoBoleto(contrato('999', 'c9'), cadastros(), doEntregas)).toBeNull();
  expect(whatsappDoBoleto(contrato('', 'c9'), cadastros(), doEntregas)).toBeNull();
  expect(whatsappDoBoleto(contrato(''), cadastros(), doEntregas)).toBe('');
});
