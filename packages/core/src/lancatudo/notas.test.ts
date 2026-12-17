// As notas associadas às linhas do extrato (17/12/2026): associar, trocar, tirar e voltar do banco igual.
import { describe, expect, it } from 'vitest';
import { associarNota, documentoDoMes, linhasDasNotas, mesDoDocumento, mesVazio, notaDaLinha, type NotaAssociada } from './index';

const nota: NotaAssociada = {
  chave: '31261212345678000199550010000077801000077806', numero: '7780', modelo: 'NF-e 55', empresa: 'ALFA LTDA', cnpj: '12345678000199',
  tipo: 'Venda', parcela: 1, parcelas: 1, valor: 850000, vencimento: '2026-11-02', em: '2026-12-17T10:00:00Z', por: 'Vitor',
};

describe('notas associadas', () => {
  it('associa, troca e tira a nota da linha', () => {
    let m = associarNota(mesVazio('2026-11'), 'b1', 'linha1', nota);
    expect(notaDaLinha(m, 'b1', 'linha1')?.numero).toBe('7780');
    m = associarNota(m, 'b1', 'linha1', { ...nota, numero: '7781' });
    expect(notaDaLinha(m, 'b1', 'linha1')?.numero).toBe('7781');
    expect(linhasDasNotas(m, 'b1').get(nota.chave + '|1')).toBe('linha1');
    m = associarNota(m, 'b1', 'linha1', null);
    expect(notaDaLinha(m, 'b1', 'linha1')).toBeNull();
    expect(notaDaLinha(m, 'b2', 'linha1')).toBeNull();
  });

  it('volta do banco igual, com as retenções; a nota sem chave não entra', () => {
    const comRet = { ...nota, tipo: 'Serviço tomado', retencoes: [{ imposto: 'ISS', valor: 4250 }] };
    const m = associarNota(mesVazio('2026-11'), 'b1', 'l1', comRet);
    const doc = documentoDoMes(m) as unknown as Record<string, unknown>;
    (doc.notas as Record<string, Record<string, unknown>>).b1.l2 = { numero: '1' };
    const lido = mesDoDocumento(doc, '2026-11');
    expect(notaDaLinha(lido, 'b1', 'l1')).toEqual(comRet);
    expect(notaDaLinha(lido, 'b1', 'l2')).toBeNull();
  });

  it('o comprovante volta do banco com a página e os juros', () => {
    const doc = { competencia: '2026-11', decisoes: {}, exportacoes: [], comprovantes: { b1: [{ id: 'c1', nome: 'a.pdf', data: '2026-11-02', valor: 100, favorecido: '', documento: '', tipo: 'pix', em: '', por: '', pagina: 2, juros: 150 }] } };
    const c = mesDoDocumento(doc, '2026-11').comprovantes!.b1[0];
    expect(c.pagina).toBe(2);
    expect(c.juros).toBe(150);
  });
});

describe('baixas das notas', () => {
  it('uma aba por tipo, só as linhas com nota', async () => {
    const XLSX = await import('xlsx');
    const { planilhaDasBaixas, quantasBaixas } = await import('./index');
    const linha = (chave: string, valor: number) => ({ chave, data: '2026-11-02', valor, historicoDoBanco: 'PIX ' + chave } as never);
    const linhas = [linha('l1', 850000), linha('l2', -120000), linha('l3', -5000)];
    const notas = { l1: nota, l2: { ...nota, tipo: 'Serviço tomado', numero: '55', valor: 125000, retencoes: [{ imposto: 'ISS', valor: 5000 }] } };
    expect(quantasBaixas(linhas, notas)).toBe(2);
    const wb = XLSX.read(planilhaDasBaixas(linhas, notas), { type: 'array' });
    expect(wb.SheetNames).toEqual(['NF-e saida', 'NFS-e tomado']);
    const tomado = XLSX.utils.sheet_to_json<(string | number)[]>(wb.Sheets['NFS-e tomado'], { header: 1 });
    expect(tomado[1][1]).toBe('55');
    expect(tomado[1][8]).toBe(1200);
    expect(String(tomado[1][13])).toContain('ISS 50,00');
  });
});
