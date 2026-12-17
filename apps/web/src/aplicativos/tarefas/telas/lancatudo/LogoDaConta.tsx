// O logo de uma conta pelo nome dela no plano (16/12/2026: "cielo tem logo e afins, icms tem logo e afins"): o banco (Santander,
// Sicoob, BB…), a operadora de cartão (Cielo, Rede, Getnet, Stone, PagBank), a bandeira (Mastercard, Visa, Elo) e o imposto (INSS,
// FGTS, Simples; ICMS pelo Governo de Minas; os federais pela Receita). Sem nada reconhecido, nada aparece.
import { lcdpr } from '@nads/core';
import { LOGOS_BANDEIRAS, LogoBanco, LogoFgts, LogoGovernoMinas, LogoInss, LogoReceitaFederal, LogoSimplesNacional } from '@nads/ui';
import type { ReactNode } from 'react';

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

type Operadora = keyof typeof LOGOS_BANDEIRAS;
const OPERADORAS: [RegExp, Operadora][] = [[/\bCIELO\b/, 'cielo'], [/\bREDE ?(SHOP|CARD)\b|\b(CARTAO|CARTOES|ADM\.?|ADMINISTRADORA)\b.*\bREDE\b(?!.*ELETRIC)|\bREDE (ITAU|ADQUIRENCIA)\b/, 'rede'], [/\bGETNET\b/, 'getnet']];
/** as operadoras que têm o logo entre os dos bancos (logos-bancos): InfinitePay, Stone/Ton, Mercado Pago, PagBank, SafraPay, Vero */
const OPERADORAS_COM_LOGO_DE_BANCO: [RegExp, string][] = [
  [/\bINFINITE ?PAY\b/, 'infinitepay'], [/\bSTONE\b|\bTON\b/, 'stone'], [/\bMERCADO ?PAGO\b/, 'mercado-pago'],
  [/\bPAG ?(BANK|SEGURO)\b/, 'pagbank'], [/\bSAFRA ?PAY\b/, 'safra'], [/\bVERO\b/, 'banrisul'],
];
const BANDEIRAS: [RegExp, string][] = [[/\bMASTER ?CARD\b|\bMAESTRO\b/, 'Mastercard'], [/\bVISA\b/, 'Visa'], [/\bELO\b/, 'Elo'], [/\bPIX\b/, 'Pix']];

/** O que reconhece no nome (para testar e para quem só quer saber se tem logo). */
export function logoDoNome(nome: string): { tipo: 'banco' | 'operadora' | 'bandeira' | 'imposto' | 'concessionaria'; qual: string } | null {
  const n = sem(nome || '');
  if (!n.trim()) return null;
  for (const [re, op] of OPERADORAS) if (re.test(n)) return { tipo: 'operadora', qual: op };
  for (const [re, marca] of OPERADORAS_COM_LOGO_DE_BANCO) if (re.test(n)) return { tipo: 'banco', qual: marca };
  // as contas de consumo de Minas (16/12/2026: "a logo da Cemig em energia elétrica e a da Copasa na conta de água")
  // fornecedor ou cliente (uma empresa: LTDA, EIRELI, DISTRIBUIDORA…) não é a conta de consumo, mesmo com "água" ou "luz" no nome
  // (16/12/2026: "fornecedor com logo de Copasa", a PICOLINO DISTRIBUIDORA DE GAS E AGUA LTD)
  const empresa = /\b(LTDA?|EIRELI|EPP|ME|MEI|S\/?A|DISTRIBUIDORA|COMERCIO|INDUSTRIA|SUPERMERCADOS?|MERCEARIA|TRANSPORTES?)\b/.test(n);
  if (/\bCEMIG\b/.test(n) || (!empresa && /\bENERGIA ELETRICA\b|\bLUZ\b/.test(n) && !/\bREDE ELETRICA\b/.test(n))) return { tipo: 'concessionaria', qual: 'cemig' };
  if (/\bCOPASA\b/.test(n) || (!empresa && /\bAGUA\b|\bESGOTO\b|\bSANEAMENTO\b/.test(n))) return { tipo: 'concessionaria', qual: 'copasa' };
  for (const [re, b] of BANDEIRAS) if (re.test(n)) return { tipo: 'bandeira', qual: b };
  if (/\bINSS\b/.test(n)) return { tipo: 'imposto', qual: 'inss' };
  if (/\bFGTS\b/.test(n)) return { tipo: 'imposto', qual: 'fgts' };
  if (/\bSIMPLES NACIONAL\b|\bDAS\b.*\bSIMPLES\b/.test(n)) return { tipo: 'imposto', qual: 'simples' };
  if (/\bICMS\b/.test(n)) return { tipo: 'imposto', qual: 'icms' };
  if (/\b(IRPJ|IRRF|CSLL|PIS|COFINS|IPI|IOF|CONTRIBUICAO SOCIAL|IMPOSTO DE RENDA)\b/.test(n)) return { tipo: 'imposto', qual: 'receita' };
  const banco = lcdpr.marcaDaConta(nome);
  if (banco) return { tipo: 'banco', qual: banco };
  return null;
}

/** O logo da conta (pequeno, ao lado do nome); nada quando o nome não diz quem é. */
export function LogoDaConta({ nome, vaga }: { nome: string; /** sem logo, deixa o espaço dele (os nomes da lista alinhados) */ vaga?: boolean }) {
  const r = logoDoNome(nome);
  if (!r) return vaga ? <span className="lt-plano-logo lt-plano-logo-vaga" aria-hidden="true" /> : null;
  let dentro: ReactNode;
  if (r.tipo === 'concessionaria') return <span className="lt-logo lt-plano-logo lt-plano-logo-largo lt-plano-logo-claro" title={nome}><LogoBanco banco={r.qual} cor /></span>;
  if (r.tipo === 'banco') dentro = <LogoBanco banco={r.qual} cor />;
  else if (r.tipo === 'operadora') dentro = <span className="lt-logo-operadora" dangerouslySetInnerHTML={{ __html: LOGOS_BANDEIRAS[r.qual as Operadora] }} />;
  else if (r.tipo === 'bandeira') return <span className="lt-plano-logo lt-plano-logo-largo"><SeloDaBandeira nome={r.qual} pequeno /></span>;
  else dentro = r.qual === 'inss' ? <LogoInss cor /> : r.qual === 'fgts' ? <LogoFgts cor /> : r.qual === 'simples' ? <LogoSimplesNacional /> : r.qual === 'icms' ? <LogoGovernoMinas /> : <LogoReceitaFederal />;
  // a maquininha sem o fundo branco (17/12/2026: "essa logo da Cielo tá feia"; "deixa sem fundo"), na largura dela
  return <span className={'lt-logo lt-plano-logo' + (r.tipo === 'operadora' ? ' lt-plano-logo-operadora' : '')} title={nome}>{dentro}</span>;
}

/**
 * O selo da bandeira de cartão: o logo oficial (os SVGs da Wikimedia Commons em @nads/ui logos-bancos, "bandeira-<nome>"; 16/12/2026:
 * "por que não coloca literalmente a logo de lá?"), num fundo claro para todas lerem igual.
 */
export function SeloDaBandeira({ nome, pequeno }: { nome: string; pequeno?: boolean }) {
  const b = nome.toLowerCase();
  return (
    <span className={'lt-bandeira lt-bandeira-oficial lt-bandeira-' + b + (pequeno ? ' pequeno' : '')} role="img" aria-label={nome}>
      <LogoBanco banco={'bandeira-' + b} cor />
    </span>
  );
}
