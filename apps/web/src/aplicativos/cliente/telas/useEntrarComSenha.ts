// ViewModel da tela de entrar da Área do Cliente (18/11/2026; o dono: "a area de cliente vai ter senha de acesso", "Uma
// por pessoa"): quando o link pede senha, a pessoa entra com o e-mail que o escritório cadastrou e a senha que ela mesma
// criou. No primeiro acesso (ou se esqueceu), "Criar ou trocar a senha" manda um e-mail do Firebase com o link para criar
// a senha, que volta para esta empresa. A tela nunca diz se o e-mail existe (ninguém descobre quem tem acesso por aqui).
import { useState } from 'react';
import { repoAreaCliente } from '../dados/repo';
import { mostrarQueEntrou, mostrarQueErrou, type FaseDaSenha } from '../partes/movimento';
import { anotarQueMexeu, esquecerQueMexeu, mexeuEm } from '../dados/visita';

/** `aoEntrar`: a Área assina o link de novo (useAreaCliente, reabrir): a tela troca mesmo quando ninguém mais ouvia o login.
 *  `segurar`: o banco avisa a conta no meio do entrar; enquanto true, a Área não troca de tela (29/12/2026). */
export function useEntrarComSenha(token: string, aoEntrar: () => void, segurar?: (entrando: boolean) => void) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [fazendo, setFazendo] = useState<'' | 'entrando' | 'mandando'>('');
  const [fase, setFase] = useState<FaseDaSenha>('parada');
  const ocupado = fazendo !== '';

  async function entrar() {
    if (ocupado) return;
    if (!email.trim() || !senha) { setErro('Digite o e-mail e a senha.'); return; }
    const desde = Date.now();
    segurar?.(true); setFase('conferindo');
    setFazendo('entrando'); setErro(''); setAviso('');
    // a contagem da parada (de quem está "só nesta visita") começa nesta entrada, não numa hora antiga guardada na aba. A hora
    // é anotada ANTES do pedido, como na Porta: o banco avisa a conta no meio do entrar e o relógio da parada (useAreaCliente)
    // lê a hora nesse instante; anotada só depois, a Área ficava aberta sem fechar por parada (revisão de 24/12/2026)
    const horaAntes = mexeuEm();
    anotarQueMexeu(Date.now());
    // deu certo: a Área assina o link de novo e a tela troca (aoEntrar)
    try { await repoAreaCliente.entrar(token, email, senha); await mostrarQueEntrou(desde, setFase); aoEntrar(); } catch (e) {
      segurar?.(false);
      // não entrou: a aba fica com a hora que tinha (ou sem hora: a parada só conta para quem entrou aqui)
      if (horaAntes) anotarQueMexeu(horaAntes); else esquecerQueMexeu();
      // o aviso desce junto com o balanço, e fica
      const porque = e instanceof Error ? e.message : 'Não deu para entrar agora.';
      await mostrarQueErrou(desde, f => { setFase(f); setErro(porque); });
      setErro(porque);
    } finally { setFazendo(''); setFase('parada'); }
  }

  async function criarSenha() {
    if (ocupado) return;
    if (!email.trim()) { setErro('Digite o seu e-mail primeiro.'); return; }
    setFazendo('mandando'); setErro(''); setAviso('');
    try {
      await repoAreaCliente.criarSenha(token, email);
      setAviso('Se este e-mail tiver acesso, chega em instantes um e-mail para você criar a senha. Confira também o lixo eletrônico.');
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu para enviar agora.'); } finally { setFazendo(''); }
  }

  return {
    email, mudarEmail: (v: string) => { setEmail(v); setErro(''); }, senha, mudarSenha: (v: string) => { setSenha(v); setErro(''); }, erro, aviso, ocupado, fase,
    entrando: fazendo === 'entrando', mandando: fazendo === 'mandando',
    entrar: () => void entrar(),
    criarSenha: () => void criarSenha(),
  };
}
