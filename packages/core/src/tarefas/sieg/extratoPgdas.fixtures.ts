// Os textos INVENTADOS de extrato do PGDAS-D que os testes usam (extratoPgdas.test.ts e relatorioPgdas.test.ts). Nada de cliente
// de verdade: o repositório é público.
// Textos INVENTADOS, no desenho do extrato do PGDAS-D (nada de cliente de verdade: o repositório é público). Os valores
// foram escolhidos para fechar pela tabela do anexo, como o extrato fecha.

const br = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nome = (c: string) => c.slice(5) + '/' + c.slice(0, 4);

interface Atividade { descricao: string; receita: number; tributos: number[] }
export interface Dados {
  nome: string; cnpj8: string; cnpjFilial: string; municipio: string; uf: string;
  rpa: number; rbt12: [number, number, number]; fator: string; folha: boolean;
  internos: [string, number][]; externos: [string, number][];
  atividades: Atividade[]; das: { numero: string; principal: number } | null; pago?: boolean;
}

/** monta o texto do jeito que o leitor de PDF entrega: linhas quebradas no meio do rótulo, pontos soltos e rodapé de página */
export function extrato(d: Dados): string {
  const trib = (v: number[]) => v.map(br).join(' ');
  const soma = d.atividades.reduce((s, a) => s.map((x, i) => Math.round((x + a.tributos[i]) * 100) / 100), Array(9).fill(0) as number[]);
  const pares = (l: [string, number][]) => l.reduce((s, [c, v], i) => s + nome(c) + ' ' + br(v) + (i % 4 === 3 ? '\n' : ' '), '').trim();
  return `
Extrato do Simples Nacional
Gerado em 30/09/2026 17:43:54
Apuração Original
PGDAS-D 2018 Versão 2.2.30
1) Informações do Contribuinte
CNPJ Básico: ${d.cnpj8} Nome Empresarial: ${d.nome}
Data de Abertura: 30/11/2022 Regime de Apuração: Competência Optante pelo Simples Nacional: Sim
2) Informações da Apuração 11222333202609001
Período de Apuração (PA): 09/2026
2.1 Discriminativo de Receitas
Total de Receitas Brutas (R$) Mercado Interno Mercado Externo Total
Receita Bruta do PA (RPA) - Competência ${br(d.rpa)} 0,00 ${br(d.rpa)}
Receita bruta acumulada nos doze meses anteriores ao PA
(RBT12) ${br(d.rbt12[0])} ${br(d.rbt12[1])} ${br(d.rbt12[2])}
Receita bruta acumulada nos doze meses anteriores ao PA
proporcionalizada (RBT12p)
Receita bruta acumulada no ano-calendário corrente (RBA) 100.000,00 0,00 100.000,00
Receita bruta acumulada no ano-calendário anterior
(RBAA) 400.000,00 0,00 400.000,00
Limite de receita bruta proporcionalizado 4.800.000,00 4.800.000,00
.
.
2.2) Receitas Brutas Anteriores (R$)
2.2.1) Mercado Interno
${pares(d.internos)}
2.2.2) Mercado Externo
${pares(d.externos)}
.
.
2.3) Folha de Salários Anteriores (R$)
${d.folha ? '09/2025 18.000,00 10/2025 18.000,00\n2.3.1) Total de Folhas de Salários Anteriores (R$)  R$ 36.000,00 ' : 'Nenhuma'}
.
.
2.4) Fator r
Fator r = ${d.fator}
.
.
2.5) Valores Fixos
Não se aplica
Página 1

3) Informações dos Estabelecimentos - valores referentes às Receitas Informadas
CNPJ Estabelecimento: ${d.cnpj8.slice(0, 2) + '.' + d.cnpj8.slice(3)}/${d.cnpjFilial}
Município: ${d.municipio} UF: ${d.uf}
Página 2
Sublimite de Receita Anual (R$): 3.600.000,00 Impedido de recolher ICMS/ISS no DAS: Não
.
.
${d.atividades.map(a => `Valor do Débito por Tributo para a Atividade (R$):
${a.descricao}
Receita Bruta Informada: R$ ${br(a.receita)}
IRPJ CSLL COFINS PIS/Pasep INSS/CPP ICMS IPI ISS Total
${trib(a.tributos)}
Parcela 1: R$ ${br(a.receita)}
.
.`).join('\n')}
4) Total Geral da Empresa
Total do Débito Declarado (exigível + suspenso) (R$)
IRPJ CSLL COFINS PIS/Pasep INSS/CPP ICMS IPI ISS Total
${trib(soma)}
.
5) Este item não se aplica à primeira apuração do PA:
.
${d.das ? `6) Informações sobre DAS Gerado na apuração: 11222333202609001
Número: ${d.das.numero} Data de Vencimento: 20/10/2026 Data limite para acolhimento: 20/10/2026
IRPJ ${br(soma[0])} CSLL ${br(soma[1])} COFINS ${br(soma[2])} PIS/PASEP ${br(soma[3])}
INSS/CPP ${br(soma[4])} ICMS ${br(soma[5])} IPI ${br(soma[6])} ISS ${br(soma[7])}
Principal ${br(d.das.principal)} Multa 0,00 Juros 0,00 Total ${br(d.das.principal)}
6.1) Discriminação dos Valores Calculados no DAS Gerado
6.2)  Informações da Arrecadação do DAS gerado nesta apuração
${d.pago ? 'Pagamento reconhecido em 18/10/2026' : 'Não foi reconhecido pagamento até a presente data'}
Página 3` : 'Página 3'}
`;
}

// Serviços, Anexo III, 3ª faixa, fator r de 40%: RBT12 de R$ 540.000,00 → efetiva de 10,2333%; a atividade com ISS retido
// perde a parte do ISS (32,5%) → 6,9075%
const COMPETENCIAS = Array.from({ length: 20 }, (_, i) => { const m = i + 1; return (m <= 12 ? '2025-' : '2026-') + String(m <= 12 ? m : m - 12).padStart(2, '0'); });
const internosA = COMPETENCIAS.map((c, i): [string, number] => [c, i < 8 ? 20000 : 45000]);
const externosZero = COMPETENCIAS.map((c): [string, number] => [c, 0]);

export const SERVICO = 'Prestação de Serviços, exceto para o exterior - Sujeitos ao fator “r”, sem retenção/substituição\ntributária de ISS, com ISS devido ao próprio Município do estabelecimento';
const SERVICO_ISS_RETIDO = 'Prestação de Serviços, exceto para o exterior - Sujeitos ao fator “r”, com retenção/substituição\ntributária de ISS';
export const A: Dados = {
  nome: 'EMPRESA FICTICIA DE SERVICOS LTDA', cnpj8: '11.222.333', cnpjFilial: '0001-81', municipio: 'CIDADE EXEMPLO', uf: 'MG',
  rpa: 50000, rbt12: [540000, 0, 540000], fator: '0,40 - Anexo III', folha: true, internos: internosA, externos: externosZero,
  atividades: [
    { descricao: SERVICO, receita: 40000, tributos: [163.73, 143.27, 558.33, 121.16, 1776.51, 0, 0, 1330.33, 4093.33] },
    { descricao: SERVICO_ISS_RETIDO, receita: 10000, tributos: [40.93, 35.82, 139.58, 30.29, 444.13, 0, 0, 0, 690.75] },
  ],
  das: { numero: '07202600000000001', principal: 4784.08 },
};

// Indústria com exportação nos 12 meses: Anexo II, 3ª faixa. O DAS é calculado com o RBT12 do mercado INTERNO (480.000,00):
// 7,1125% de 30.000,00 = 2.133,75 (com o total, 500.000,00, daria 2.168,40)
const externosB = COMPETENCIAS.map((c): [string, number] => [c, c === '2025-11' || c === '2026-06' ? 10000 : 0]);
export const B: Dados = {
  nome: 'INDUSTRIA FICTICIA LTDA', cnpj8: '44.555.666', cnpjFilial: '0001-09', municipio: 'OUTRA CIDADE', uf: 'MG',
  rpa: 30000, rbt12: [480000, 20000, 500000], fator: 'Não se aplica', folha: false,
  internos: COMPETENCIAS.map((c, i): [string, number] => [c, i < 8 ? 10000 : 40000]), externos: externosB,
  atividades: [{
    descricao: 'Venda de mercadorias industrializadas pelo contribuinte, exceto para o exterior - Sem substituição\ntributária/tributação monofásica/antecipação com encerramento de tributação (o substituto tributário\ndo ICMS deve utilizar essa opção)',
    receita: 30000, tributos: [117.36, 74.68, 245.59, 53.13, 800.16, 682.8, 160.03, 0, 2133.75],
  }],
  das: { numero: '07202600000000002', principal: 2133.75 },
};
