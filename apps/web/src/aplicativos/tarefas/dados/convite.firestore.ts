// O convite do nads (15/10/2026: "a redefinição de senha e o link de cadastro para usuários"), no banco do Entregas e
// com as regras de lá (firestore.rules, convites/{codigo}): o código é a senha — quem tem o link entra.
//   tipo 'novo'   a pessoa cria a própria conta: o login no Firebase Auth e usuarios/{uid} com exatamente os papéis
//                 do convite (a regra confere) e o cargo (departamento e nível) que o admin escolheu
//   tipo 'reset'  a pessoa troca a senha da conta dela (uidAlvo): o navegador não troca a senha de outra conta, quem
//                 troca é o serviço de contas (Apps Script do Entregas), cujo endereço vem no próprio convite
// Vale 24 horas e uma vez só. A página do convite é pública (sem login); tudo roda numa instância à parte do Firebase.
import { usuarios } from '@nads/core';
import { createUserWithEmailAndPassword, deleteUser, getAuth, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { doc, getDoc, initializeFirestore, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { bancoDoEntregas, comAppAParte, recusadoPeloBanco } from './entregas.firestore';

/** O começo do endereço do serviço de contas (Apps Script publicado como aplicativo web). */
const SERVICO_DE_CONTAS = 'https://script.google.com/macros/s/';

export interface ConviteDoNads {
  codigo: string;
  tipo: 'novo' | 'reset';
  roles: string[];
  departamento: usuarios.Departamento | null;
  nivel: usuarios.Nivel | null;
  /** reset: o nome da pessoa */
  nome: string;
  /** reset: o login da pessoa */
  email: string;
  contasUrl: string;
  usado: boolean;
  vencido: boolean;
}

/** O convite pelo código (null = não existe). */
export async function lerConvite(codigo: string): Promise<ConviteDoNads | null> {
  if (!/^[a-z0-9]{16,64}$/i.test(codigo)) return null;
  const s = await getDoc(doc(bancoDoEntregas(), 'convites', codigo));
  if (!s.exists()) return null;
  const d = s.data();
  const expira = d.expiraEm instanceof Timestamp ? d.expiraEm.toMillis() : 0;
  return {
    codigo,
    tipo: d.tipo === 'reset' ? 'reset' : 'novo',
    roles: Array.isArray(d.roles) ? d.roles.map(String) : [],
    departamento: usuarios.ehDepartamento(d.departamento) ? d.departamento : null,
    nivel: usuarios.ehNivel(d.nivel) ? d.nivel : null,
    nome: String(d.nome || ''),
    email: String(d.email || ''),
    contasUrl: String(d.contasUrl || ''),
    usado: d.usado === true,
    vencido: !expira || expira < Date.now(),
  };
}

const mensagemDoAuth = (e: unknown) => {
  const c = String((e as { code?: string })?.code || '');
  return c === 'auth/email-already-in-use' ? 'Esse e-mail já tem uma conta. Use outro.'
    : c === 'auth/weak-password' ? 'A senha é fraca demais.'
      : c === 'auth/network-request-failed' ? 'Sem internet. Tente de novo.'
        : 'Não deu certo (' + (c || String((e as Error)?.message || e)) + ').';
};

const NAO_VALE_MAIS = 'Este link venceu ou já foi usado. Peça um link novo ao administrador.';

/** O convite 'novo': cria o login e o cadastro da pessoa e queima o convite. Devolve o nome com que ela entra.
 *  O login já nasce com o e-mail pessoal (08/12/2026); o nome também entra, pelo índice loginPorNome. */
export async function aceitarCadastro(c: ConviteDoNads, nome: string, sobrenome: string, emailPessoal: string, senha: string): Promise<string> {
  const limpo = nome.trim().replace(/\s+/g, ' ');
  const email = emailPessoal.trim().toLowerCase();
  // relê antes de criar o login: o convite pode ter vencido, ou sido usado, com a página aberta
  const agoraEsta = await lerConvite(c.codigo).catch(e => { throw new Error('Não consegui conferir o convite. Tente de novo.', { cause: e }); });
  if (!agoraEsta || agoraEsta.usado || agoraEsta.vencido) throw new Error(NAO_VALE_MAIS);
  return comAppAParte(async app => {
    const auth = getAuth(app);
    const db = initializeFirestore(app, { ignoreUndefinedProperties: true });
    // o nome é único (12/11/2026): quem trocou o e-mail não ocupa mais nome@nilma.local, mas o nome continua dele
    // (loginPorNome, o índice que o robô mantém); sem o índice, o Firebase Auth recusa o nome@nilma.local repetido
    const ocupado = await getDoc(doc(db, 'loginPorNome', usuarios.chaveDoNome(limpo))).then(d => d.exists(), () => false);
    if (ocupado) throw new Error('Já existe um acesso com esse nome. Escolha outro (por exemplo, com o sobrenome).');
    let pessoa: User;
    try { pessoa = (await createUserWithEmailAndPassword(auth, email, senha)).user; } catch (e) { throw new Error(mensagemDoAuth(e), { cause: e }); }
    const agora = new Date().toISOString();
    await setDoc(doc(db, 'usuarios', pessoa.uid), {
      nome: limpo, sobrenome, email, roles: c.roles, codigoConvite: c.codigo, ativo: true, criadoEm: agora,
      ...(c.departamento ? { departamento: c.departamento } : {}), ...(c.nivel ? { nivel: c.nivel } : {}),
    }).catch(async e => {
      // recusado: o login recém-criado sai, para a pessoa poder tentar com o mesmo e-mail. Em falha de rede fica (pode ter gravado)
      if (!recusadoPeloBanco(e)) throw e;
      await deleteUser(pessoa).catch(() => undefined);
      throw new Error(NAO_VALE_MAIS, { cause: e });
    });
    await updateDoc(doc(db, 'convites', c.codigo), { usado: true, usadoEm: agora, nome: limpo }).catch(() => undefined);
    await signOut(auth).catch(() => undefined);
    return usuarios.chaveDoNome(limpo);
  });
}

/** O pedido ao serviço de contas: troca a senha da conta presa ao código do convite. */
export async function pedirTrocaDeSenha(c: Pick<ConviteDoNads, 'codigo' | 'contasUrl'>, senha: string): Promise<void> {
  // só o serviço de contas do Entregas (Apps Script): a trava de rede (scripts/conexoes.mjs) confere esta linha
  if (!c.contasUrl.startsWith(SERVICO_DE_CONTAS)) throw new Error('O convite veio sem o endereço do serviço de contas. Peça um link novo.');
  let resp: { ok?: boolean; erro?: string } | null;
  try {
    // text/plain evita o preflight de CORS, que o Apps Script não responde (como no Entregas)
    const r = await fetch(c.contasUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ acao: 'resetar', codigo: c.codigo, senha }) });
    resp = await r.json();
  } catch (e) { throw new Error('Não consegui falar com o serviço de contas. Tente de novo.', { cause: e }); }
  if (!resp || !resp.ok) throw new Error((resp && resp.erro) || 'O serviço de contas recusou a troca.');
}

/** O convite 'reset': o serviço de contas troca a senha; depois entra uma vez com ela e queima o convite. */
export async function trocarSenhaPeloConvite(c: ConviteDoNads, senha: string): Promise<void> {
  await pedirTrocaDeSenha(c, senha);
  if (!c.email) return;
  await comAppAParte(async app => {
    const auth = getAuth(app);
    await signInWithEmailAndPassword(auth, c.email, senha);
    await updateDoc(doc(initializeFirestore(app, {}), 'convites', c.codigo), { usado: true, usadoEm: new Date().toISOString() });
    await signOut(auth);
  }).catch(() => undefined);
}
