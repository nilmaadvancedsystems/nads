import { describe, expect, it } from 'vitest';
import { errosDaFrase, vozDaSona } from './whatsappJeitoDaSona';
import * as R from './whatsappRepasse';

const TARDE = Date.UTC(2026, 11, 22, 18), NOITE = Date.UTC(2026, 11, 23, 1);
const sorteios = Array.from({ length: 20 }, (_, i) => i / 20);

describe('o repassar do atendimento', () => {
  it('para o colega do mesmo setor, só antes de aceitar; para outro setor, sempre', () => {
    const aceitoPor = { uid: 'u1', nome: 'Vitor', em: '' };
    expect([R.podeRepassar({ setor: 'contabil' }, 'contabil'), R.podeRepassar({ setor: 'contabil', aceitoPor }, 'contabil')]).toEqual([true, false]);
    expect([R.podeRepassar({ setor: 'contabil' }, 'fiscal'), R.podeRepassar({ setor: 'contabil', aceitoPor }, 'fiscal')]).toEqual([true, true]);
    expect([R.quemCuidaSozinho({ responsaveis: ['u1'] }), R.quemCuidaSozinho({ responsaveis: ['u1', 'u2'] }), R.quemCuidaSozinho({ responsaveis: ['u1', 'u2'], aceitoPor })]).toEqual(['u1', '', 'u1']);
  });
  it('o cliente fica tranquilo: quem não pode, quem vem, sem setor e no jeito da Sona', () => {
    expect(R.textoDoRepasse({ de: 'Vitor', para: 'Felipe', mudouDeSetor: false })).toBe('*Vitor* não consegue te atender agora, mas não se preocupe, já chamei *Felipe* para cuidar disso com você. 😊');
    for (const s of sorteios) for (const de of ['Vitor', '']) for (const para of ['Felipe', '']) for (const mudouDeSetor of [true, false]) for (const agora of [TARDE, NOITE]) {
      const t = R.textoDoRepasse({ de, para, mudouDeSetor }, vozDaSona(s), agora);
      expect(errosDaFrase(t), t).toBe('');
      expect(t).not.toMatch(/\*\*|\b(ele|ela|ocupado|ocupada)\b/i);
      expect(t).toContain(para ? '*Felipe*' : 'equipe');
      if (agora === NOITE) expect(t).toContain('abrir');
    }
  });
});
