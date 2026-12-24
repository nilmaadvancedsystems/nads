// ViewModel da tela de entrar da Área do Cliente (18/11/2026; o dono: "a area de cliente vai ter senha de acesso", "Uma
// por pessoa"): quando o link pede senha, a pessoa entra com o e-mail que o escritório cadastrou e a senha que ela mesma
// criou. No primeiro acesso (ou se esqueceu), "Criar ou trocar a senha" manda um e-mail do Firebase com o link para criar
// a senha, que volta para esta empresa. A tela nunca diz se o e-mail existe (ninguém descobre quem tem acesso por aqui).
import { useState } from 'react';
import { repoAreaCliente } from '../dados/repo';
import { anotarQueMexeu } from '../dados/visita';

/** `aoEntrar`: a Área assina o link de novo (useAreaCliente, reabrir): a tela troca mesmo quando ninguém mais ouvia o login. */
export function useEntrarComSenha(token: string, aoEntrar: () => void) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [fazendo, setFazendo] = useState<'' | 'entrando' | 'mandando'>('');
  const ocupado = fazendo !== '';

  async function entrar() {
    if (ocupado) return;
    if (!email.trim() || !senha) { setErro('Digite o e-mail e a senha.'); return; }
    setFazendo('entrando'); setErro(''); setAviso('');
    // deu certo: a tela troca sozinha (o banco abre a área para este login)
    // a contagem da parada (de quem está "só nesta visita") começa nesta entrada, não numa hora antiga guardada na aba
    try { await repoAreaCliente.entrar(token, email, senha); anotarQueMexeu(Date.now()); aoEntrar(); } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu para entrar agora.'); } finally { setFazendo(''); }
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
    email, mudarEmail: setEmail, senha, mudarSenha: setSenha, erro, aviso, ocupado,
    entrando: fazendo === 'entrando', mandando: fazendo === 'mandando',
    entrar: () => void entrar(),
    criarSenha: () => void criarSenha(),
  };
}
