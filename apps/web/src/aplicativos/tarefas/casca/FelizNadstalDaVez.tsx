// O Feliz NADStal de verdade (Vitor, 01/12/2026: "a mensagem do Feliz NADStal é apenas uma vez! Não repita"): com o tema de
// Natal valendo (a classe natal no <html>), a tela aparece uma única vez por pessoa no ano. O "já viu" fica na conta
// (usuarios/{uid}.felizNadstalVisto, o ano), gravado assim que a tela abre: recarregar, outra aba, outro computador ou limpar
// o navegador não mostram de novo. Fora do modo desenvolvedor só: nele toda gravação é fingida (a tela voltaria a cada
// recarga), e quem está nele vê pelo ⚡ Dados de teste › "Ver a tela do Feliz NADStal", que não grava nada. O tema vale para
// todos no período de comum/natal.ts ("pode colocar na versão final").
import { FelizNadstal } from '@nads/ui';
import { useFelizNadstalDaVez } from './useFelizNadstalDaVez';

export function FelizNadstalDaVez() {
  const { aberta, apelido, sexo, fechar } = useFelizNadstalDaVez();
  if (!aberta) return null;
  return <FelizNadstal apelido={apelido} sexo={sexo} onFechar={fechar} />;
}
