// @vitest-environment jsdom
// As rotas da Área do Cliente e as regras de hospedagem são duas listas do mesmo assunto (24/12/2026). A Área fica em dois
// endereços (scripts/sites.mjs): sozinha, em cliente.nilmacontabilidade.com (o site nilma-cliente, que entrega a Área em
// qualquer caminho), e junto do site da contabilidade, em nilmacontabilidade.com (o site nilma-contabilidade). No segundo a
// raiz é do site e NÃO existe a regra "**": cada começo de rota da Área precisa da sua reescrita para a página dela
// (area.html, scripts/site-contabilidade.mjs) e do aviso de "não indexar". Rota nova que entrar só no código abriria num
// endereço e daria "página não encontrada" no outro: este teste segura as duas listas juntas.
import { describe, expect, it } from 'vitest';
import bruto from '../../../../firebase.json?raw';
import { rotasCliente } from '../rotas';
import { rotasMandei } from '../../mandei/rotas';
import { rotasSimulador } from '../../simulador/rotas';

interface Regra { source: string; destination?: string; headers?: { key: string; value: string }[] }
interface Site { site: string; rewrites?: Regra[]; headers?: Regra[] }

const sites = (JSON.parse(bruto) as { hosting: Site[] }).hosting;
const site = (nome: string): Site => {
  const achado = sites.find(s => s.site === nome);
  if (!achado) throw new Error('o apps/web/firebase.json não tem o site ' + nome);
  return achado;
};
/** "/cliente/:token/:aba?" → "/cliente" */
const comecos = [...new Set([...rotasCliente, ...rotasMandei, ...rotasSimulador].map(r => '/' + String(r.path).split('/')[1]))];

describe('as regras de hospedagem da Área do Cliente', () => {
  it('as rotas da Área começam por /cliente, /mandei e /simulador-jornada', () => {
    expect(comecos.sort()).toEqual(['/cliente', '/mandei', '/simulador-jornada']);
  });

  it('no site junto, cada começo de rota vai para a página da Área, com e sem o resto do caminho', () => {
    const reescritas = new Map((site('nilma-contabilidade').rewrites ?? []).map(r => [r.source, r.destination]));
    for (const comeco of comecos) {
      expect(reescritas.get(comeco), comeco).toBe('/area.html');
      expect(reescritas.get(comeco + '/**'), comeco + '/**').toBe('/area.html');
    }
  });

  it('no site junto, a raiz é do site: nada de regra geral entregando a Área', () => {
    expect((site('nilma-contabilidade').rewrites ?? []).some(r => r.source === '**')).toBe(false);
  });

  it('no site junto, os caminhos da Área e a página dela não vão para buscador', () => {
    const semBusca = new Set((site('nilma-contabilidade').headers ?? [])
      .filter(h => (h.headers ?? []).some(c => c.key === 'X-Robots-Tag' && c.value.includes('noindex')))
      .map(h => h.source));
    for (const comeco of comecos) {
      expect(semBusca.has(comeco), comeco).toBe(true);
      expect(semBusca.has(comeco + '/**'), comeco + '/**').toBe(true);
    }
    expect(semBusca.has('/area.html')).toBe(true);
    // o site em si é para o buscador achar: a regra de tudo o que não é peça não pode levar o aviso
    expect(semBusca.has('!/assets/**')).toBe(false);
  });

  it('a entrada com senha não abre dentro de moldura de outro site, nos dois endereços', () => {
    const travadas = (nome: string) => new Set((site(nome).headers ?? [])
      .filter(h => (h.headers ?? []).some(c => c.key === 'X-Frame-Options' && c.value === 'DENY'))
      .map(h => h.source));
    for (const fonte of ['/cliente', '/cliente/**', '/area.html']) expect(travadas('nilma-contabilidade').has(fonte), fonte).toBe(true);
    expect(travadas('nilma-cliente').has('!/assets/**')).toBe(true);
  });

  it('no endereço só da Área, qualquer caminho continua abrindo a Área (os links já mandados aos clientes são de lá)', () => {
    const daArea = site('nilma-cliente');
    expect((daArea.rewrites ?? []).some(r => r.source === '**' && r.destination === '/index.html')).toBe(true);
    const semBusca = (daArea.headers ?? []).find(h => h.source === '!/assets/**')?.headers ?? [];
    expect(semBusca.some(c => c.key === 'X-Robots-Tag' && c.value.includes('noindex'))).toBe(true);
  });
});
