// O Feliz NADStal de verdade (Vitor, 01/12/2026: "a mensagem do Feliz NADStal é apenas uma vez! Não repita"): com o tema de
// Natal valendo (a classe natal no <html>), a tela aparece uma única vez por pessoa no ano. O "já viu" fica na conta
// (usuarios/{uid}.felizNadstalVisto, o ano), gravado assim que a tela abre: recarregar, outra aba, outro computador ou limpar
// o navegador não mostram de novo. Fora do modo desenvolvedor só: nele toda gravação é fingida (a tela voltaria a cada
// recarga), e quem está nele vê pelo ⚡ Dados de teste › "Ver a tela do Feliz NADStal", que não grava nada. O tema vale para
// todos no período de comum/natal.ts ("pode colocar na versão final").
// (02/12/2026) a lógica no hook, a tela só desenha (a regra das camadas: a View não fala com o repositório)
import { useCallback, useEffect, useRef, useState } from 'react';
import { useModoDesenvolvedor } from '../../../comum/modoDesenvolvedor';
import { natalNaTela } from '../../../comum/natal';
import { useAcesso } from '../dados/repo';
import { useOperador } from './operador';

/** A tela do Feliz NADStal da vez: aberta (uma vez por pessoa no ano), o apelido e o sexo de quem entrou, e fechar. */
export function useFelizNadstalDaVez() {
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
    // com os dados de exemplo nada é gravado (a tela voltaria a cada recarga): não abre sozinha (16/12/2026: "toda vez
    // aparecendo esses avisos")
    if (decidiu.current || dev || repo.exemplos || !equipe.carregada || !pessoa || !doc) return;
    // o tema de Natal na tela (a mesma regra que põe a classe natal no <html>: comum/natal.ts)
    if (!natalNaTela()) return;
    decidiu.current = true;
    const ano = new Date().getFullYear();
    // também fica neste navegador: o cadastro guardado pode ser o de antes de marcar, ou a gravação falhar
    const chave = 'nads|feliz-nadstal|' + email;
    let aqui = false;
    try { aqui = localStorage.getItem(chave) === String(ano); } catch { /* sem armazenamento: vale o da conta */ }
    if (aqui || Number(doc.felizNadstalVisto) === ano) return;
    setAberta(true);
    try { localStorage.setItem(chave, String(ano)); } catch { /* idem */ }
    // grava já ao abrir: se a pessoa recarregar no meio, não vê de novo
    void repo.marcarFelizNadstalVisto(ano).catch(() => { /* sem gravar, aparece de novo na próxima entrada */ });
  }, [dev, equipe.carregada, pessoa, doc, repo, email]);
  const fechar = useCallback(() => setAberta(false), []);
  return { aberta, apelido: pessoa?.nome.split(' ')[0], sexo: pessoa?.sexo ?? null, fechar };
}
