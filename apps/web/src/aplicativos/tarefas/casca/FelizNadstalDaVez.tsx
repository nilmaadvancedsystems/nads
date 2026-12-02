// O Feliz NADStal de verdade (Vitor, 01/12/2026: "a mensagem do Feliz NADStal é apenas uma vez! Não repita"): com o tema de
// Natal valendo (a classe natal no <html>), a tela aparece uma única vez por pessoa no ano. O "já viu" fica na conta
// (usuarios/{uid}.felizNadstalVisto, o ano), gravado assim que a tela abre: recarregar, outra aba, outro computador ou limpar
// o navegador não mostram de novo. Fora do modo desenvolvedor só: nele toda gravação é fingida (a tela voltaria a cada
// recarga), e quem está nele vê pelo ⚡ Dados de teste › "Ver a tela do Feliz NADStal", que não grava nada. O tema vale para
// todos no período de comum/natal.ts ("pode colocar na versão final").
import { FelizNadstal } from '@nads/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useModoDesenvolvedor } from '../../../comum/modoDesenvolvedor';
import { useAcesso } from '../dados/repo';
import { useOperador } from './operador';

export function FelizNadstalDaVez() {
  const [dev] = useModoDesenvolvedor();
  // quem entrou (não quem está sendo imitado): é na conta dele que o "já viu" grava
  const { eu } = useOperador();
  const repo = useAcesso();
  const equipe = repo.equipe();
  const email = (eu?.email || '').trim().toLowerCase();
  const pessoa = email ? equipe.lista.find(u => u.email.trim().toLowerCase() === email) : undefined;
  const doc = pessoa ? equipe.docs[pessoa.uid] : undefined;
  const [aberta, setAberta] = useState(false);
  const decidiu = useRef(false);
  useEffect(() => {
    if (decidiu.current || dev || !equipe.carregada || !pessoa || !doc) return;
    if (typeof document === 'undefined' || !document.documentElement.classList.contains('natal')) return;
    decidiu.current = true;
    const ano = new Date().getFullYear();
    if (Number(doc.felizNadstalVisto) === ano) return;
    setAberta(true);
    // grava já ao abrir: se a pessoa recarregar no meio, não vê de novo
    void repo.marcarFelizNadstalVisto(ano).catch(() => { /* sem gravar, aparece de novo na próxima entrada */ });
  }, [dev, equipe.carregada, pessoa, doc, repo]);
  const fechar = useCallback(() => setAberta(false), []);
  if (!aberta) return null;
  return <FelizNadstal apelido={pessoa?.nome.split(' ')[0]} sexo={pessoa?.sexo ?? null} onFechar={fechar} />;
}
