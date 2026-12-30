import { expect, it } from 'vitest';
import { contaDasFerias } from '../dados/regras';
import { gruposDasFerias, type PessoaDasFerias } from './EscolhaDaPessoa';

const p = (nome: string, tom: string, aPartirDe = ''): PessoaDasFerias => ({ nome, tom, aPartirDe, rotulo: '', texto: '', limite: '', frase: '' });

it('separa quem pode, quem ainda não pode (o que completa primeiro no alto) e quem está sem data', () => {
  const g = gruposDasFerias([p('Ana', 'ruim'), p('Bia', 'bom'), p('Caio', 'neutro', '2027-08'), p('Davi', 'neutro', '2027-03'), p('Eva', 'neutro')]);
  expect(g.map(x => [x.titulo, x.pessoas.map(y => y.nome)])).toEqual([['Já pode tirar', ['Ana', 'Bia']], ['Ainda não pode', ['Davi', 'Caio']], ['Sem data das férias', ['Eva']]]);
  expect(gruposDasFerias([p('Ana', 'bom')])).toHaveLength(1);
});
it('avisa quando o começo é antes de completar o período', () => {
  const hoje = new Date(2026, 11, 29, 12);
  const avisos = (inicio: string) => contaDasFerias({ inicio, dias: '30 dias' }, hoje, '', '2027-03')?.avisos ?? [];
  expect(avisos('01/02/2027')).toContain('Ainda não pode nessa data: as férias desta pessoa são a partir de 03/2027.');
  expect(avisos('01/03/2027')).toEqual([]);
});
