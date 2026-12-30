import { expect, it } from 'vitest';
import { MAIOR_TEXTO_DO_CHAMADO, tituloDoChamado } from './chamados';
import { ehEnvioDeDocumentos, envioDoTexto, jaRegistrados, textoDoEnvio } from './envioDeDocumentos';

const docs = [{ documento: 'Notas de entrada', arquivos: 3 }, { documento: 'Extrato: Sicoob', arquivos: 1 }, { documento: 'Saídas', arquivos: 0 }];
it('o texto vai e volta, só com o que tem arquivo', () => {
  const t = textoDoEnvio('2026-11', docs);
  expect(t).toBe('Documentos de 11/2026 enviados\n\nNotas de entrada: 3 arquivos\nExtrato: Sicoob: 1 arquivo');
  expect(envioDoTexto(t)).toEqual({ mes: '11/2026', documentos: docs.slice(0, 2), total: 4 });
  expect(ehEnvioDeDocumentos({ tipo: 'documento', titulo: tituloDoChamado('documento', t) })).toBe(true);
  expect(envioDoTexto('Recalcular guia\n\nFGTS: 1 arquivo')).toBeNull();
  expect(ehEnvioDeDocumentos({ tipo: 'duvida', titulo: 'Documentos de 11/2026 enviados' })).toBe(false);
});
it('documento demais cabe no limite, sem perder a conta', () => {
  const t = textoDoEnvio('2026-11', Array.from({ length: 200 }, (_, i) => ({ documento: 'Documento de nome bem comprido número ' + i, arquivos: 2 })));
  expect(t.length).toBeLessThanOrEqual(MAIOR_TEXTO_DO_CHAMADO);
  expect(envioDoTexto(t)?.total).toBe(400);
});
it('o que já foi registrado no mês', () => {
  const c = (competencia: string, arquivos: number) => ({ tipo: 'documento' as const, mensagens: [{ de: 'cliente' as const, autor: 'Você', em: '', texto: textoDoEnvio(competencia, [{ documento: 'X', arquivos }]) }] });
  expect(jaRegistrados([c('2026-11', 5), c('2026-11', 2), c('2026-10', 9)], '2026-11')).toBe(5);
  expect(jaRegistrados([], '2026-11')).toBe(0);
});
