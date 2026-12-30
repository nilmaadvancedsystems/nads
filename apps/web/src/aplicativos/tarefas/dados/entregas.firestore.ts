// A Tarefas no banco do Entregas (projeto entregas-2e5e2), pedido do escritório em 30/09/2026: o nads
// inteiro passa a gravar lá, com as contas de lá. Aqui ficam a conexão e o login:
//   - Firebase Auth do Entregas (e-mail/senha; o nome vira "nome@nilma.local", como lá);
//   - usuarios/{uid}: a leitura do próprio documento (nome, papéis, cargo, ativo) e, na Minha página (02/10/2026), a
//     troca do próprio nome (o dono pode) e da senha (Firebase Auth, pedindo a atual de novo).
// As tarefas ficam na coleção `rotinas` (tarefas.firestore.ts), que usa a mesma conexão.
// O app Firebase se chama 'entregas', o mesmo do Drive do Extratudo: no site com os dois, a sessão é uma só.
import { usuarios } from '@nads/core';
import { deleteApp, getApps, initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, getAuth, onAuthStateChanged, reauthenticateWithCredential, signInWithEmailAndPassword, signOut, updatePassword } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, updateDoc as updateDocBruto, type Firestore } from 'firebase/firestore';
import { abrirBancoDoEntregas, apagarCacheDoEntregas } from './conexaoEntregas.firestore';
import { guardar } from '../../../comum/modoDesenvolvedor';

// a trava do modo desenvolvedor (comum/modoDesenvolvedor.ts): com o modo ligado, só ver — nada é gravado
const updateDoc = guardar(updateDocBruto) as typeof updateDocBruto;

/** Configuração web pública do projeto do Entregas (a mesma das páginas de lá). */
const CONFIG_ENTREGAS = {
  apiKey: 'AIzaSyD6xg7XhX8dKTKmaYup4hRX5k9XFHEkb98',
  authDomain: 'entregas-2e5e2.firebaseapp.com',
  projectId: 'entregas-2e5e2',
  storageBucket: 'entregas-2e5e2.firebasestorage.app',
  messagingSenderId: '1009094556836',
  appId: '1:1009094556836:web:d3b6a9283e934db064fa31',
};

/** A sessão: `pronta` = já se sabe se tem alguém; `aviso` = por que a conta não entrou. */
export interface EstadoSessao { pronta: boolean; usuario: usuarios.Usuario | null; aviso: string }

export interface SessaoEntregas {
  estado(): EstadoSessao;
  entrar(login: string, senha: string): Promise<void>;
  sair(): Promise<void>;
  /** troca a senha (pede a atual de novo, como o Entregas: o Firebase exige o login recente) */
  trocarSenha(atual: string, nova: string): Promise<void>;
  /** troca o nome (usuarios/{uid}.nome; o dono pode): vale já em toda a Tarefas; o nome é único na equipe */
  trocarNome(nome: string): Promise<void>;
  /**
   * troca o próprio e-mail de entrada (12/11/2026): confere a senha, `pedir` manda o pedido ao robô e espera ele trocar, e
   * entra de novo com o e-mail novo. O Firebase derruba as sessões da conta quando o e-mail muda; sem entrar de novo, a
   * pessoa caía da Tarefas.
   */
  trocarMeuEmail(novo: string, senha: string, pedir: () => Promise<void>): Promise<void>;
  /** troca o próprio sobrenome (usuarios/{uid}.sobrenome; 12/11/2026) */
  trocarSobrenome(sobrenome: string): Promise<void>;
  /** a pessoa confirmou o e-mail principal, que é o login dela (usuarios/{uid}.emailPrincipalEm; 16/11/2026) */
  confirmarEmailPrincipal(): Promise<void>;
  assinar(aoMudar: () => void): () => void;
  versao(): number;
}

const appDoEntregas = () => getApps().find(a => a.name === 'entregas') ?? initializeApp(CONFIG_ENTREGAS, 'entregas');

/** Quem está logado no Entregas agora (uid e e-mail vão nos pedidos ao robô; as regras conferem o uid). */
/** A hora do login atual (auth_time do token, em segundos): a chave da liberação do nads. */
export async function horaDoLogin(): Promise<string> {
  const u = getAuth(appDoEntregas()).currentUser;
  if (!u) return '';
  const t = await u.getIdTokenResult();
  return String(t.claims.auth_time || '');
}

/** Pede um token novo ao Firebase (depois de o PC dormir, o token velho chega ao banco vencido e a gravação é negada). */
export async function renovarLogin(): Promise<void> {
  await getAuth(appDoEntregas()).currentUser?.getIdToken(true).catch(() => undefined);
}

export function contaDoEntregas(): { uid: string; email: string } | null {
  const u = getAuth(appDoEntregas()).currentUser;
  return u ? { uid: u.uid, email: u.email || '' } : null;
}

/** O banco do Entregas (a mesma conexão para o login e para as rotinas; campo undefined não vai). */
/**
 * Cria o login (e-mail/senha) de uma pessoa nova no Firebase Auth do Entregas e devolve o uid — como o "Criar acesso"
 * do Entregas (criarContaEquipe): numa instância à parte, que é descartada, porque criar no app principal trocaria a
 * sessão do admin pela da pessoa nova. O cadastro (usuarios/{uid}) quem grava é a sessão do admin, em `gravar`
 * (acesso.firestore.ts): se o banco recusar, o login recém-criado sai, senão o e-mail ficava ocupado por ninguém. Em falha
 * de rede o login fica: a gravação pode ter chegado.
 */
export async function criarLoginNoEntregas(email: string, senha: string, gravar: (uid: string) => Promise<void>): Promise<string> {
  const app = initializeApp(CONFIG_ENTREGAS, 'secundario-' + Date.now());
  try {
    const auth = getAuth(app);
    const cred = await createUserWithEmailAndPassword(auth, email, senha).catch(e => { throw erroAoCriarLogin(email, e); });
    try { await gravar(cred.user.uid); } catch (e) {
      if (!recusadoPeloBanco(e)) throw e;
      await deleteUser(cred.user).catch(() => undefined);
      throw new Error('O banco recusou o cadastro. Só o Diretor ou o Dono muda a equipe.', { cause: e });
    }
    await signOut(auth).catch(() => undefined);
    return cred.user.uid;
  } finally {
    await deleteApp(app).catch(() => undefined);
  }
}

/** A regra do banco negou a gravação (certeza de que não gravou). */
export const recusadoPeloBanco = (e: unknown) => (e as { code?: string })?.code === 'permission-denied';

function erroAoCriarLogin(email: string, e: unknown): Error {
  const c = String((e as { code?: string })?.code || '');
  return new Error(c === 'auth/email-already-in-use' ? 'Já existe um acesso com esse ' + (usuarios.ehEmailDoNome(email) ? 'nome.' : 'e-mail.') : c === 'auth/weak-password' ? 'A senha é fraca demais.' : 'Não consegui criar o login (' + (c || String(e)) + ').', { cause: e });
}

/**
 * Roda `f` numa instância à parte do Firebase do Entregas, descartada no fim (o convite: a pessoa nova cria a própria
 * conta, ou entra para carimbar o convite, sem mexer na sessão de quem estiver logado nesta página).
 */
export async function comAppAParte<T>(f: (app: ReturnType<typeof initializeApp>) => Promise<T>): Promise<T> {
  const app = initializeApp(CONFIG_ENTREGAS, 'convite-' + Date.now());
  try { return await f(app); } finally { await deleteApp(app).catch(() => undefined); }
}

export function bancoDoEntregas(): Firestore {
  return abrirBancoDoEntregas(appDoEntregas());
}

export function criarSessaoEntregas(): SessaoEntregas {
  const auth = getAuth(appDoEntregas());
  const db = bancoDoEntregas();

  /**
   * O e-mail de entrada do que foi digitado (Vitor, 12/11/2026: "deixe logar com o usuário ou e-mail"). Com "@", é o
   * e-mail. Pelo nome: loginPorNome/{chave do nome}, o índice que o robô da nuvem mantém a partir da equipe (quem trocou
   * o nome ou o e-mail não é mais nome@nilma.local); sem o índice, o nome@nilma.local de sempre.
   */
  async function emailParaEntrar(login: string): Promise<string> {
    if (login.indexOf('@') !== -1) return login.trim();
    for (const chave of usuarios.chavesDoLoginPeloNome(login)) {
      try {
        const d = await getDoc(doc(db, 'loginPorNome', chave));
        const email = String(d.data()?.email || '');
        if (usuarios.ehEmailDeLogin(email)) return email;
      } catch { /* sem o índice (regra ainda não publicada, sem rede): segue pelo nome */ }
    }
    return usuarios.emailDoLogin(login);
  }
  let estado: EstadoSessao = { pronta: false, usuario: null, aviso: '' };
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudar = (e: EstadoSessao) => { estado = e; ver++; for (const f of ouvintes) f(); };

  onAuthStateChanged(auth, async u => {
    if (!u) { mudar({ pronta: true, usuario: null, aviso: estado.aviso }); return; }
    try {
      const d = await getDoc(doc(db, 'usuarios', u.uid));
      const lido = d.exists() ? usuarios.lerUsuario(u.uid, d.data() as usuarios.DocUsuario) : null;
      // conta sem cadastro na equipe, ou desativada: não entra (o Entregas faz o mesmo)
      if (!lido || !lido.ativo || !lido.papeis.length) {
        await signOut(auth);
        mudar({ pronta: true, usuario: null, aviso: lido && !lido.ativo ? 'Esta conta está desativada.' : 'Esta conta não é da equipe.' });
        return;
      }
      mudar({ pronta: true, usuario: lido, aviso: '' });
    } catch (e) {
      mudar({ pronta: true, usuario: null, aviso: 'Não consegui ler o seu cadastro no Entregas (' + ((e as Error)?.message || e) + ').' });
    }
  });

  return {
    estado: () => estado,
    async entrar(login, senha) {
      mudar({ ...estado, aviso: '' });
      try {
        await signInWithEmailAndPassword(auth, await emailParaEntrar(login), senha);
      } catch (e) {
        throw new Error(usuarios.mensagemDeErroDeLogin(String((e as { code?: string })?.code || ''), login), { cause: e });
      }
    },
    async sair() { await signOut(auth); await apagarCacheDoEntregas(db); },
    async trocarSenha(atual, nova) {
      const u = auth.currentUser;
      if (!u || !u.email) throw new Error('Sem login.');
      try {
        await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, atual));
      } catch (e) {
        const c = String((e as { code?: string })?.code || '');
        throw new Error(c === 'auth/wrong-password' || c === 'auth/invalid-credential' ? 'Senha atual incorreta.' : 'Não consegui conferir a senha atual (' + c + ').', { cause: e });
      }
      await updatePassword(u, nova);
    },
    async trocarNome(nome) {
      const u = auth.currentUser;
      if (!u || !estado.usuario) throw new Error('Sem login.');
      // o nome é único (Vitor, 12/11/2026): ele também é o login de quem entra pelo nome
      const equipe = await getDocs(collection(db, 'usuarios'));
      if (equipe.docs.some(d => d.id !== u.uid && usuarios.mesmoNome(String(d.data().nome || ''), nome))) throw new Error('Já existe alguém com esse nome na equipe. Escolha outro (por exemplo, com o sobrenome).');
      await updateDoc(doc(db, 'usuarios', u.uid), { nome });
      mudar({ ...estado, usuario: { ...estado.usuario, nome } });
    },
    async trocarSobrenome(sobrenome) {
      const u = auth.currentUser;
      if (!u || !estado.usuario) throw new Error('Sem login.');
      await updateDoc(doc(db, 'usuarios', u.uid), { sobrenome });
      mudar({ ...estado, usuario: { ...estado.usuario, sobrenome } });
    },
    async confirmarEmailPrincipal() {
      const u = auth.currentUser;
      if (!u || !estado.usuario) throw new Error('Sem login.');
      const emailPrincipalEm = new Date().toISOString();
      await updateDoc(doc(db, 'usuarios', u.uid), { emailPrincipalEm });
      // o e-mail que vale é o do login de agora (depois da troca, o novo)
      mudar({ ...estado, usuario: { ...estado.usuario, email: u.email || estado.usuario.email, emailPrincipalEm } });
    },
    async trocarMeuEmail(novo, senha, pedir) {
      const u = auth.currentUser;
      if (!u || !u.email) throw new Error('Sem login.');
      try {
        await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, senha));
      } catch (e) {
        const c = String((e as { code?: string })?.code || '');
        throw new Error(c === 'auth/wrong-password' || c === 'auth/invalid-credential' ? 'Senha incorreta.' : 'Não consegui conferir a senha (' + c + ').', { cause: e });
      }
      await pedir();
      await signInWithEmailAndPassword(auth, novo, senha);
    },
    assinar(f) {
      ouvintes.add(f);
      return () => { ouvintes.delete(f); };
    },
    versao: () => ver,
  };
}
