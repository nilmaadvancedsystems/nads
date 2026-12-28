// Os dados fixos dos testes das telas do arquivo físico (só testes importam; nenhuma tela). Os exemplos andam com o
// relógio; aqui tudo tem data escrita, contada de AGORA_DE_TESTE. Nos testes: vi.setSystemTime(AGORA_DE_TESTE) e
// criarArquivoFisicoMemoria(quem, { caixas: caixasDeTeste(), impressos: impressosDeTeste(), empresas: EMPRESAS_DE_TESTE }).
// Só empresas de mentira.
import { arquivoFisico as af } from '@nads/core';

/** 18/11/2026, meio-dia de Brasília. */
export const AGORA_DE_TESTE = new Date('2026-11-18T15:00:00.000Z');

/** 9102 não tem caixa nenhuma (cadastrar, e buscar o que não há). */
export const EMPRESAS_DE_TESTE: af.EmpresaDoArquivo[] = [
  { codigo: 14, nome: 'ALFA COMERCIO LTDA', regime: 'Simples' },
  { codigo: 27, nome: 'BETA SERVICOS LTDA', regime: 'Simples' },
  { codigo: 33, nome: 'GAMA TRANSPORTES LTDA', regime: 'Presumido' },
  { codigo: 41, nome: 'DELTA AGROPECUARIA LTDA', regime: 'Real' },
  { codigo: 901, nome: 'EXEMPLO COMERCIO DE ALIMENTOS LTDA', regime: 'Simples' },
  { codigo: 902, nome: 'EXEMPLO SERVICOS MEDICOS LTDA', regime: 'Presumido' },
  { codigo: 903, nome: 'EXEMPLO EMPRESA NOVA LTDA', regime: 'Simples' },
  { codigo: 9101, nome: 'OFICINA INVENTADA LTDA', regime: 'Simples' },
  { codigo: 9102, nome: 'PADARIA INVENTADA LTDA', regime: 'Simples' },
  { codigo: 9103, nome: 'PRODUTOR RURAL INVENTADO', regime: 'Física' },
];

const haDias = (n: number) => new Date(AGORA_DE_TESTE.getTime() - n * 86_400_000).toISOString();
const QUEM = 'Ana (teste)';
const DEPARTAMENTOS = { F: 'Fiscal', C: 'Contábil', P: 'Pessoal' } as const;

/** A caixa com os envelopes dos meses `de` a `ate` (os de anos encerrados, arquivados em dezembro do ano). */
function caixa(codigo: number, letra: keyof typeof DEPARTAMENTOS, ano: number, numero: number, local: string, de: number, ate: number): af.Caixa {
  const empresa = EMPRESAS_DE_TESTE.find(e => e.codigo === codigo)!;
  const departamento = DEPARTAMENTOS[letra];
  const arquivadaEm = ano === 2026 ? '2026-11-10' : ano + '-12-20';
  const agora = arquivadaEm + 'T15:00:00.000Z';
  const base = af.montarCaixa({
    codigo, nome: empresa.nome, tipo: (empresa.regime === 'Física' ? 'PF' : 'PJ') + '-' + letra, departamento, ano, numero, arquivadaEm, local, observacoes: '',
  }, QUEM, agora);
  const meses = Array.from({ length: ate - de + 1 }, (_, i) => ano + '-' + String(de + i).padStart(2, '0'));
  return af.adicionarEnvelopes(base, meses, departamento, '', QUEM, agora).caixa;
}

/** A retirada há `dias` dias: do envelope do mês (`mes`) ou, com null, da caixa inteira. */
function levada(c: af.Caixa, mes: number | null, quem: string, dias: number): af.Caixa {
  const envelope = mes == null ? null : c.envelopes.find(e => e.competencia === c.ano + '-' + String(mes).padStart(2, '0'))!.id;
  return af.retirar(c, { envelope }, quem, 'Conferência', haDias(dias), QUEM).caixa;
}

export function caixasDeTeste(): af.Caixa[] {
  const P1F1 = 'Prateleira 1 · Fileira 1';
  return [
    // a fileira cheia: 8 caixas de 2026, de empresas diferentes, PJ-F e PJ-C
    // 14: o envelope 03/2026 retirado há 2 dias
    levada(caixa(14, 'F', 2026, 1, P1F1, 1, 10), 3, 'Clara (teste)', 2),
    // 27: vai até setembro; o 10/2026 está impresso esperando (caixa única)
    caixa(27, 'F', 2026, 1, P1F1, 1, 9),
    caixa(33, 'F', 2026, 1, P1F1, 1, 10),
    caixa(41, 'F', 2026, 1, P1F1, 1, 10),
    caixa(901, 'F', 2026, 1, P1F1, 1, 10),
    caixa(902, 'F', 2026, 1, P1F1, 1, 10),
    caixa(903, 'C', 2026, 1, P1F1, 1, 10),
    caixa(9101, 'C', 2026, 1, P1F1, 1, 10),

    // a fileira de uma caixa só
    caixa(33, 'P', 2026, 1, 'Prateleira 2 · Fileira 1', 1, 10),

    // a fileira com dois anos (2025 e 2024); a de 2024 é a caixa inteira retirada há 12 dias
    caixa(27, 'C', 2025, 1, 'Prateleira 3 · Fileira 2', 1, 12),
    levada(caixa(902, 'F', 2024, 1, 'Prateleira 3 · Fileira 2', 1, 12), null, 'Vitor (teste)', 12),

    // 001 e 002 da mesma empresa, ano e tipo; o 10/2025 está impresso esperando (duas caixas para escolher)
    caixa(14, 'F', 2025, 1, 'Prateleira 4 · Fileira 3', 1, 5),
    caixa(14, 'F', 2025, 2, 'Prateleira 4 · Fileira 3', 6, 9),

    // sem prateleira
    caixa(901, 'P', 2025, 1, '', 1, 12),
    // o lugar escrito à mão (e a de pessoa física, PF-F)
    caixa(9103, 'F', 2025, 1, 'Sala dos fundos', 1, 12),

    // de 2022, já podem voltar para o cliente (41); a PJ-C tem um envelope retirado há 5 dias, que impede a entrega
    caixa(41, 'F', 2022, 1, 'Prateleira 6 · Fileira 1', 1, 12),
    levada(caixa(41, 'C', 2022, 1, 'Prateleira 6 · Fileira 1', 1, 12), 8, 'Marina (teste)', 5),

    // já entregue ao cliente (com quem recebeu e a data)
    af.devolverAoCliente(caixa(33, 'F', 2021, 1, 'Prateleira 6 · Fileira 2', 1, 12), QUEM, 'Sr. Exemplo (teste)', '2026-10-20', '2026-10-20T15:00:00.000Z').caixa,
    // descartada (de antes da entrega ao cliente existir)
    { ...caixa(9101, 'F', 2019, 1, 'Prateleira 6 · Fileira 3', 1, 12), descartadaEm: '2025-02-10', descartadaPor: QUEM, atualizadaEm: '2025-02-10T15:00:00.000Z' },
  ];
}

/** As etiquetas impressas esperando quem arquive. */
export function impressosDeTeste(): af.EnvelopeImpresso[] {
  const caixas = caixasDeTeste();
  const impresso = (codigo: number, departamento: af.Departamento, competencia: string, dias: number) => af.novosImpressos(
    [{ ref: { codigo, departamento, competencia }, nome: EMPRESAS_DE_TESTE.find(e => e.codigo === codigo)!.nome }], caixas, 'Clara (teste)', haDias(dias),
  );
  return [
    // nenhuma caixa: 903 não tem caixa de Pessoal (há 8 dias)
    ...impresso(903, 'Pessoal', '2026-10', 8),
    // duas caixas para escolher: a 001 e a 002 do 14 em 2025 (há 3 dias)
    ...impresso(14, 'Fiscal', '2025-10', 3),
    // caixa única: a do 27 na Prateleira 1 · Fileira 1 (há 1 dia)
    ...impresso(27, 'Fiscal', '2026-10', 1),
  ];
}
