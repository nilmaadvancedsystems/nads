import { describe, expect, it } from 'vitest';
import { caminhoDoLinkDoApp, tokenDoLinkColado } from './appDoCliente';

const T = '0123456789abcdef0123456789abcdef01234567';
// os links mais antigos: letras maiúsculas e minúsculas, "_" e "-" (como o tokenDoLink da Área aceita)
const ANTIGO = 'Xy7_kP-q2LmN8rT4vB';

describe('o token no link colado', () => {
  it('o link inteiro, com ou sem https e com a aba', () => {
    expect(tokenDoLinkColado('https://cliente.nilmacontabilidade.com/cliente/' + T)).toBe(T);
    expect(tokenDoLinkColado('cliente.nilmacontabilidade.com/cliente/' + T + '/guias')).toBe(T);
  });
  it('o link antigo, com maiúsculas, "_" e "-": fica como veio', () => {
    expect(tokenDoLinkColado('https://cliente.nilmacontabilidade.com/cliente/' + ANTIGO)).toBe(ANTIGO);
    expect(tokenDoLinkColado('https://nilma-cliente.web.app/cliente/' + ANTIGO + '/inicio?x=1')).toBe(ANTIGO);
  });
  it('no meio de uma mensagem do WhatsApp', () => {
    expect(tokenDoLinkColado('Olá! Segue o link da sua área: https://cliente.nilmacontabilidade.com/cliente/' + T + ' qualquer dúvida é só chamar')).toBe(T);
  });
  it('o link antigo do Entregas e o token sozinho', () => {
    expect(tokenDoLinkColado('https://entregas-2e5e2.web.app/cliente.html?portal=' + ANTIGO)).toBe(ANTIGO);
    expect(tokenDoLinkColado('  ' + T + ' ')).toBe(T);
    expect(tokenDoLinkColado(ANTIGO)).toBe(ANTIGO);
  });
  it('o que não é link da área', () => {
    expect(tokenDoLinkColado('')).toBeNull();
    expect(tokenDoLinkColado(null)).toBeNull();
    expect(tokenDoLinkColado('https://cliente.nilmacontabilidade.com/cliente/abc')).toBeNull();
    expect(tokenDoLinkColado('https://cliente.nilmacontabilidade.com/cliente/senha?oobCode=x')).toBeNull();
    expect(tokenDoLinkColado('bom dia')).toBeNull();
  });
});

describe('o link que abre o app', () => {
  it('a área da empresa, com a aba', () => {
    expect(caminhoDoLinkDoApp('https://cliente.nilmacontabilidade.com/cliente/' + T)).toBe('/cliente/' + T);
    expect(caminhoDoLinkDoApp('https://cliente.nilmacontabilidade.com/cliente/' + T + '/guias')).toBe('/cliente/' + T + '/guias');
    expect(caminhoDoLinkDoApp('https://nilma-cliente.web.app/cliente/' + ANTIGO + '/')).toBe('/cliente/' + ANTIGO);
  });
  it('a página de criar a senha, com o código do e-mail', () => {
    expect(caminhoDoLinkDoApp('https://cliente.nilmacontabilidade.com/cliente/senha?mode=resetPassword&oobCode=x')).toBe('/cliente/senha?mode=resetPassword&oobCode=x');
  });
  it('outro endereço ou sem token', () => {
    expect(caminhoDoLinkDoApp('https://exemplo.com/cliente/' + T)).toBeNull();
    expect(caminhoDoLinkDoApp('https://cliente.nilmacontabilidade.com/')).toBeNull();
    expect(caminhoDoLinkDoApp('https://cliente.nilmacontabilidade.com/cliente/abc')).toBeNull();
    expect(caminhoDoLinkDoApp('não é endereço')).toBeNull();
  });
});
