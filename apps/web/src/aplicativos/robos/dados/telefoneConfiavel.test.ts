// O telefone confiável da pessoa da Área do Cliente, guardado no contato do WhatsApp (29/12/2026).
import { describe, expect, it } from 'vitest';
import { comAPessoa, erroDoTelefone, lerTelefone, semAsEmpresas, type TelefoneDaPessoa } from './telefoneConfiavel';

const A = { codigo: '1', nome: 'Padaria' }, B = { codigo: '2', nome: 'Oficina' }, C = { codigo: '3', nome: 'Mercado' };
const pedido = { numero: '(38) 99999-0000', nome: 'Maria', email: 'maria@x.com', empresas: [A], doCadastro: [] };
const contato = (x: Partial<TelefoneDaPessoa> = {}): TelefoneDaPessoa => ({ numero: '5538999990000', nome: 'Dona Maria', email: '', empresas: [B], ...x });

describe('o telefone confiável', () => {
  it('número novo: entra com as empresas da pessoa e as que já o reconheciam pelo cadastro', () => {
    expect(comAPessoa(null, { ...pedido, doCadastro: [C] })).toEqual({ numero: '5538999990000', nome: 'Maria', email: 'maria@x.com', empresas: [C, A] });
  });
  it('contato que já existe: soma a empresa, sem tirar as outras nem trocar o nome', () => {
    expect(comAPessoa(contato(), { ...pedido, doCadastro: [C] })).toMatchObject({ nome: 'Dona Maria', email: 'maria@x.com', empresas: [B, A] });
    expect(comAPessoa(contato({ empresas: [A] }), pedido).empresas).toEqual([A]);
  });
  it('número de outra pessoa não troca de dono', () => {
    expect(() => comAPessoa(contato({ email: 'joao@x.com', nome: 'João' }), pedido)).toThrow('Este número já é de João.');
  });
  it('mais de 9 empresas dá erro, em vez de cortar calado', () => {
    const nove = Array.from({ length: 9 }, (_, i) => ({ codigo: 'x' + i, nome: 'E' }));
    expect(() => comAPessoa(contato({ empresas: nove }), pedido)).toThrow('9 empresas');
  });
  it('confere o número: sem DDD e o do escritório não valem', () => {
    expect(erroDoTelefone('99999-0000')).toContain('DDD');
    expect(erroDoTelefone('(38) 9138-3638')).toContain('escritório');
    expect(erroDoTelefone('(38) 99999-0000')).toBe('');
  });
  it('tirar o acesso: sai a empresa; sem nenhuma, o número fica sem pessoa', () => {
    expect(semAsEmpresas(contato({ email: 'maria@x.com', empresas: [A, B] }), ['1'])).toMatchObject({ email: 'maria@x.com', empresas: [B] });
    expect(semAsEmpresas(contato({ email: 'maria@x.com', empresas: [A] }), ['1'])).toMatchObject({ email: '', empresas: [], nome: 'Dona Maria' });
  });
  it('lê o contato antigo, sem e-mail', () => {
    expect(lerTelefone({ numero: '38999990000', nome: 'X', empresas: [A] })).toEqual({ numero: '5538999990000', nome: 'X', email: '', empresas: [A] });
  });
});
