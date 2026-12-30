// O lugar da logo da guia na Área do Cliente (Vitor, 16 e 17/10/2026: "a logo de cada guia no quadradinho", depois "deixe
// sem fundo"): a logo do órgão solta, sem fundo, sem borda e sem sombra, numa área de ~40 px; no tema escuro a Receita
// fica em azul claro (--logo-receita), porque o azul oficial some no fundo escuro. DAS → Simples Nacional,
// DAE → Governo de Minas, FGTS → FGTS, DARF/INSS/DCTFWeb → Receita Federal, honorários → o N da Nilma; sem logo (a
// "outra" guia), a sigla. Peça do catálogo (Logos).
import { areaCliente as ac } from '@nads/core';
import { Icone, LogoFgts, LogoGovernoMinas, LogoReceitaFederal, LogoSimplesNacional, MarcaN } from '@nads/ui';
import type { ReactNode } from 'react';
import type { TipoDoQuadradinho } from '../dados/areaCliente';
import { siglaDaGuia } from './guia';

const LOGO: Partial<Record<TipoDoQuadradinho, { logo: ReactNode; /** a fração do quadradinho que a logo ocupa */ escala: number }>> = {
  DAS: { logo: <LogoSimplesNacional />, escala: 0.86 },
  DAE: { logo: <LogoGovernoMinas />, escala: 0.86 },
  FGTS: { logo: <LogoFgts cor />, escala: 0.95 },
  DARF: { logo: <LogoReceitaFederal />, escala: 0.92 },
  INSS: { logo: <LogoReceitaFederal />, escala: 0.92 },
  DCTFWeb: { logo: <LogoReceitaFederal />, escala: 0.92 },
  HON: { logo: <MarcaN />, escala: 0.8 },
  // o ISS é do município (cada um com o seu brasão) e a guia avulsa não tem órgão: um ícone (29/12/2026: "icones de todos os impostos")
  DAM: { logo: <Icone nome="predio" width="100%" height="100%" />, escala: 0.62 },
  outra: { logo: <Icone nome="recibo" width="100%" height="100%" />, escala: 0.62 },
};
// a DARF virou um tipo da guia (17/11/2026, ficha todas-as-guias): o nome dela vem do ROTULO_DA_GUIA
const NOME: Record<Exclude<TipoDoQuadradinho, ac.TipoDeGuia>, string> = { INSS: 'INSS (Receita Federal)', DCTFWeb: 'DCTFWeb (Receita Federal)' };

export function SiglaDaGuia({ tipo, tamanho = 44 }: { tipo: TipoDoQuadradinho; /** em px */ tamanho?: number }) {
  const l = LOGO[tipo];
  const nome = tipo in NOME ? NOME[tipo as keyof typeof NOME] : ac.ROTULO_DA_GUIA[tipo as ac.TipoDeGuia];
  const lado = Math.round(tamanho * (l?.escala ?? 1));
  return (
    <span className={'cli-sigla' + (l ? ' com-logo' : '')} style={{ width: tamanho, height: tamanho }} title={nome}>
      {l ? <span className="cli-sigla-logo" style={{ width: lado, height: lado }}>{l.logo}</span> : siglaDaGuia(tipo as ac.TipoDeGuia)}
    </span>
  );
}

/** os tipos que já têm logo (o resto mostra a sigla) */
export const TIPOS_COM_LOGO = Object.keys(LOGO) as TipoDoQuadradinho[];
