// O WhatsApp do robô no banco do Entregas (12/11/2026), sem regra nova:
//   robo/estado.whatsapp   a situação que o robô da nuvem escreve (robo/whatsapp.js); admin e contábil leem. A tela ouve o
//                          documento só enquanto a aba WhatsApp está aberta (ele muda a cada pedido da fila do Gmail)
//   solicitacoesEmail      os pedidos, na mesma fila do Gmail: tipo 'whatsapp-conectar' / 'whatsapp-desconectar' (o robô
//                          confere que é admin) e 'whatsapp' (a mensagem de teste para o número do escritório)
//   config/whatsapp        as chaves (27/11/2026): a regra geral de config deixa a equipe ler e só o admin gravar; lidas uma
//                          vez quando a aba abre (o robô é quem escuta)
//   config/whatsappSaber   a base de conhecimento da IA (21/12/2026): um documento só, lido quando a tela abre; só o admin
//                          grava (a regra geral de config); o robô da nuvem é quem escuta
//   config/whatsapp        a consultoria vendida pelo chat (23/12/2026): o campo consultoria do mesmo documento das chaves,
//                          gravado com merge (só ele muda); por isso as chaves também gravam com merge, para não apagá-lo
//   solicitacoesEmail      as conversas (28/11/2026): um documento por número (whatsapp-conversa-<número>, com ultimaEm),
//                          ao vivo só enquanto a aba Conversas está aberta, até 40; a resposta da equipe é um pedido
//                          tipo 'whatsapp' (origem 'conversa'), como o teste
//   solicitacoesEmail      as respostas: os pedidos com respondidoEm dos últimos 7 dias (e os whatsapp-recebida do
//                          autoatendimento), lidos uma vez quando a pessoa pede, até 30
//   solicitacoesEmail      o simulador (30/11/2026): um pedido tipo 'whatsapp-simulacao' por mensagem; o robô (só admin)
//                          responde no próprio pedido (saidas), ouvido só até ele responder (até 90 s)
import { robos as r } from '@nads/core';
import { addDoc as addDocBruto, collection, deleteDoc as deleteDocBruto, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc as setDocBruto, updateDoc as updateDocBruto, where, type DocumentReference } from 'firebase/firestore';
import { guardarPedido } from '../../../comum/modoDesenvolvedor';
import { bancoDoEntregas, contaDoEntregas } from '../../tarefas/dados/entregas.firestore';
import { consultoriaParaGravar, lerConsultoriaSalva } from './consultoria';
import { comAPessoa, erroDoTelefone, lerTelefone, semAsEmpresas, type TelefoneDaPessoa } from './telefoneConfiavel';
import type { RepoWhatsapp } from './whatsapp';
import { imitacaoAtual } from '../../../comum/imitacao';

const addDoc = guardarPedido(addDocBruto) as typeof addDocBruto;
const setDoc = guardarPedido(setDocBruto) as typeof setDocBruto;
const updateDoc = guardarPedido(updateDocBruto) as typeof updateDocBruto;
const deleteDoc = guardarPedido(deleteDocBruto) as typeof deleteDocBruto;
const MAX_RESPOSTAS = 30;
/** de quem são as conversas: quem entrou ou, no "Imitar…" do modo teste, a pessoa imitada (senão a tela dela mostraria as minhas) */
const quemVe = (): string => imitacaoAtual()?.uid || contaDoEntregas()?.uid || '';
const MAX_CONVERSAS = 40;
/** as conversas de uma pessoa (a busca não traz em ordem: o limite é folgado) */
const MAX_DA_PESSOA = 300;
const ESPERA_MS = 60000;
/** o ouvinte das conversas que esperam caiu: volta a ouvir depois disto (dobra até um minuto) */
const RELIGAR_MS = 5000;
const RELIGAR_NO_MAXIMO_MS = 60000;
// o simulador espera mais: o Claude do escritório pode levar uns 30 s, e a fila pode ter outro pedido na frente
const ESPERA_DA_SIMULACAO_MS = 90000;

/** Espera o robô responder a simulação no próprio pedido (o resultado, erro com o motivo, ou 'na-fila'). */
function esperarASimulacao(ref: DocumentReference): Promise<r.ResultadoDaSimulacao | 'na-fila'> {
  return new Promise((ok, falha) => {
    const fim = setTimeout(() => { parar(); ok('na-fila'); }, ESPERA_DA_SIMULACAO_MS);
    const parar = onSnapshot(ref, d => {
      const s = d.data() || {};
      if (s.status === 'concluido') { clearTimeout(fim); parar(); ok(r.lerResultadoDaSimulacao(s)); }
      if (s.status === 'erro') { clearTimeout(fim); parar(); falha(new Error(String(s.erro || 'o robô não simulou'))); }
    }, e => { clearTimeout(fim); falha(e); });
  });
}

/** Espera o robô responder no próprio pedido (feito, erro com o motivo, ou 'na-fila' depois de 1 minuto). */
function esperarORobo(ref: DocumentReference, espera = ESPERA_MS): Promise<'feito' | 'na-fila'> {
  return new Promise((ok, falha) => {
    const fim = setTimeout(() => { parar(); ok('na-fila'); }, espera);
    const parar = onSnapshot(ref, d => {
      const s = d.data() || {};
      if (s.status === 'enviado' || s.status === 'concluido') { clearTimeout(fim); parar(); ok('feito'); }
      if (s.status === 'erro') { clearTimeout(fim); parar(); falha(new Error(String(s.erro || 'o robô não fez'))); }
    }, e => { clearTimeout(fim); falha(e); });
  });
}

export function criarWhatsappFirestore(): RepoWhatsapp {
  const db = bancoDoEntregas();
  let w: r.WhatsappDoRobo = r.WHATSAPP_DESLIGADO;
  let ver = 0;
  let quantos = 0;
  let parar: (() => void) | null = null;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };

  // o telefone confiável: o contato do número (um documento por número), com o e-mail da pessoa da Área do Cliente
  const contatoDo = (numero: string) => doc(db, 'solicitacoesEmail', r.idDoContato(r.numeroDoWhatsapp(numero)));
  async function telefoneGuardado(numero: string): Promise<TelefoneDaPessoa | null> {
    const s = await getDoc(contatoDo(numero));
    return s.exists() ? lerTelefone(s.data()) : null;
  }
  async function gravarTelefone(t: TelefoneDaPessoa, por: string): Promise<void> {
    const conta = contaDoEntregas();
    if (!conta) throw new Error('Entre com a conta do Entregas primeiro.');
    await setDoc(contatoDo(t.numero), { ...r.contatoParaGravar(t, { nome: por, uid: conta.uid }, new Date().toISOString()), emailDaPessoa: t.email }, { merge: true });
  }

  async function pedir(dados: Record<string, unknown>, por: string, espera?: number) {
    const conta = contaDoEntregas();
    if (!conta) throw new Error('Entre com a conta do Entregas primeiro.');
    const ref = await addDoc(collection(db, 'solicitacoesEmail'), {
      ...dados, status: 'pendente', criadoEm: serverTimestamp(), criadoPor: por || 'Central dos robôs', criadoPorEmail: conta.email, criadoPorUid: conta.uid, origem: 'nads',
    });
    return esperarORobo(ref, espera);
  }

  return {
    exemplos: false,
    situacao: () => w,
    acompanhar() {
      quantos++;
      if (!parar) {
        parar = onSnapshot(doc(db, 'robo', 'estado'), s => { w = r.lerWhatsappDoRobo((s.data() || {}).whatsapp, new Date()); mudou(); },
          () => {
            // 18/12/2026: o Firestore encerra a escuta depois do erro; sem zerar, o próximo acompanhar() não assinava de novo
            parar = null;
            w = { ...r.WHATSAPP_DESLIGADO, motivo: 'sem acesso à situação do robô' }; mudou();
          });
      }
      return () => {
        quantos--;
        if (quantos <= 0 && parar) { parar(); parar = null; quantos = 0; }
      };
    },
    comandar: (c, por) => pedir({ tipo: c === 'conectar' ? r.TIPOS_DO_WHATSAPP.conectar : r.TIPOS_DO_WHATSAPP.desconectar }, por),
    testar: (numero, texto, por) => pedir({ tipo: r.TIPOS_DO_WHATSAPP.enviar, para: numero, texto, clienteNome: 'Teste do escritório' }, por),
    async chaves() {
      const s = await getDoc(doc(db, 'config', 'whatsapp'));
      return r.lerChaves(s.exists() ? s.data() : null);
    },
    async gravarChaves(c, por) {
      // com merge (23/12/2026): o documento também guarda a consultoria (e o zerar), que as chaves não podem apagar
      await setDoc(doc(db, 'config', 'whatsapp'), r.chavesParaGravar(c, por || 'Central dos robôs', new Date().toISOString()), { merge: true });
    },
    async consultoria() {
      const s = await getDoc(doc(db, 'config', 'whatsapp'));
      return lerConsultoriaSalva(s.exists() ? s.data().consultoria : null);
    },
    async gravarConsultoria(o, por) {
      const conta = contaDoEntregas();
      if (!conta) throw new Error('Entre com a conta do Entregas primeiro.');
      await setDoc(doc(db, 'config', 'whatsapp'), consultoriaParaGravar(o, { nome: por || 'Central dos robôs', uid: conta.uid }, new Date().toISOString()), { merge: true });
    },
    async saber() {
      const s = await getDoc(doc(db, 'config', r.DOC_DO_SABER));
      return r.lerSaber(s.exists() ? s.data() : null);
    },
    async gravarSaber(itens, por) {
      await setDoc(doc(db, 'config', r.DOC_DO_SABER), r.saberParaGravar(itens, por || 'nads', new Date().toISOString()));
    },
    ouvirConversas(aoMudar, aoErrar, quantas = MAX_CONVERSAS) {
      const q = query(collection(db, 'solicitacoesEmail'), where('ultimaEm', '>=', r.desdeDasConversas(new Date())), orderBy('ultimaEm', 'desc'), limit(quantas));
      return onSnapshot(q, snap => aoMudar(snap.docs.filter(d => d.get('tipo') === 'whatsapp-conversa').map(d => r.lerConversa(d.id, d.data()))),
        e => aoErrar(/permission|insufficient/i.test(e.message) ? 'Sem acesso às conversas.' : e.message));
    },
    ouvirMinhas(so, aoMudar) {
      const conta = contaDoEntregas();
      if (!conta) return () => {};
      // só as que esperam esta pessoa (quem responde todos: as que esperam alguém); a busca não tem ordem, então o limite é
      // folgado (ordenar pediria um índice novo)
      const q = query(collection(db, 'solicitacoesEmail'), so === null ? where('espera', '==', true) : where('esperaDe', 'array-contains', quemVe()), limit(MAX_DA_PESSOA));
      // o Firestore encerra a escuta no erro: fica a última lista (vazia, o aviso de cliente esperando sumia) e volta a ouvir
      let parar = () => {};
      let relogio: ReturnType<typeof setTimeout> | undefined;
      let fim = false, espera = RELIGAR_MS;
      const ouvir = () => {
        if (fim) return;
        parar = onSnapshot(q, snap => {
          espera = RELIGAR_MS;
          aoMudar(r.conversasDaPessoa(snap.docs.map(d => r.lerConversa(d.id, d.data())).sort((a, b) => b.ultimaEm.localeCompare(a.ultimaEm)), so === null ? null : { uid: quemVe(), nome: so }));
        }, () => {
          if (fim) return;
          relogio = setTimeout(ouvir, espera);
          espera = Math.min(espera * 2, RELIGAR_NO_MAXIMO_MS);
        });
      };
      ouvir();
      return () => { fim = true; clearTimeout(relogio); parar(); };
    },
    ouvirRecentes(so, quantas, aoMudar, aoErrar) {
      if (so === null) return this.ouvirConversas(aoMudar, aoErrar, quantas);
      // cada um só as suas (10/12/2026): só elas saem do banco, e delas só a parte da pessoa
      const uid = quemVe();
      if (!uid) return () => {};
      const desde = r.desdeDasConversas(new Date());
      return onSnapshot(query(collection(db, 'solicitacoesEmail'), where('pessoas', 'array-contains', uid), limit(MAX_DA_PESSOA)),
        snap => aoMudar(r.conversasDaPessoa(snap.docs.filter(d => d.get('tipo') === 'whatsapp-conversa').map(d => r.lerConversa(d.id, d.data())).filter(c => c.ultimaEm >= desde), { uid, nome: so })),
        e => aoErrar(/permission|insufficient/i.test(e.message) ? 'Sem acesso às conversas.' : e.message));
    },
    async baixarArquivo(conversa, mensagem, por) {
      const conta = contaDoEntregas();
      if (!conta) throw new Error('Entre com a conta do Entregas primeiro.');
      const ref = await addDoc(collection(db, 'solicitacoesEmail'), {
        tipo: r.TIPO_DO_ARQUIVO_DA_CONVERSA, status: 'pendente', conversa, mensagem, criadoEm: serverTimestamp(), criadoPor: por, criadoPorEmail: conta.email, criadoPorUid: conta.uid, origem: 'nads',
      });
      if (await esperarORobo(ref, ESPERA_DA_SIMULACAO_MS) === 'na-fila') throw new Error('o robô está ocupado, tente de novo daqui a pouco');
      const url = String((await getDoc(ref)).get('url') || '');
      if (!url.startsWith('https://')) throw new Error('o robô não devolveu o arquivo');
      return url;
    },
    agir: (conversa, acao, por) => pedir({ tipo: r.TIPO_DA_ACAO, conversa, ...acao }, por),
    async salvarContato(c, conversa, por) {
      const conta = contaDoEntregas();
      if (!conta) throw new Error('Entre com a conta do Entregas primeiro.');
      const d = r.contatoParaGravar(c, { nome: por, uid: conta.uid }, new Date().toISOString());
      // merge: o e-mail da pessoa da Área do Cliente (o telefone confiável, 29/12/2026) fica
      await setDoc(doc(db, 'solicitacoesEmail', r.idDoContato(String(d.numero))), d, { merge: true });
      // a conversa já aberta muda na hora; as próximas mensagens o robô grava com o contato
      if (conversa) await updateDoc(doc(db, 'solicitacoesEmail', conversa), { nome: d.nome, codigo: c.empresas[0]?.codigo || '', empresa: c.empresas[0]?.nome || '', outras: c.empresas.slice(1), clienteId: '' });
    },
    async contatos() {
      return (await getDocs(query(collection(db, 'solicitacoesEmail'), where('tipo', '==', r.TIPO_DO_CONTATO)))).docs.map(d => r.lerContato(d.data())).filter(c => c.numero);
    },
    async telefonesDe(emails) {
      if (!emails.length) return [];
      return (await getDocs(query(collection(db, 'solicitacoesEmail'), where('emailDaPessoa', 'in', emails.slice(0, 30))))).docs.map(d => lerTelefone(d.data())).filter(t => t.numero);
    },
    async confiarNoTelefone(p, por) {
      const erro = erroDoTelefone(p.numero);
      if (erro) throw new Error(erro);
      const novo = comAPessoa(await telefoneGuardado(p.numero), p);
      await gravarTelefone(novo, por);
      return novo;
    },
    async deixarDeConfiar(numero, codigos, por) {
      const atual = await telefoneGuardado(numero);
      if (atual) await gravarTelefone(semAsEmpresas(atual, codigos), por);
    },
    async excluirConversa(id) {
      if (!id.startsWith('whatsapp-conversa-')) throw new Error('não é uma conversa');
      await deleteDoc(doc(db, 'solicitacoesEmail', id));
    },
    passarParaAIa: (id, por) => pedir({ tipo: r.TIPO_DA_IA, conversa: id }, por, ESPERA_DA_SIMULACAO_MS),
    async dispensar(id) {
      await updateDoc(doc(db, 'solicitacoesEmail', id), r.espera([]));
    },
    async responder(c, texto, por, arquivo, mais) {
      const conta = contaDoEntregas();
      if (!conta) throw new Error('Entre com a conta do Entregas primeiro.');
      const p = r.pedidoDaEquipe(c, texto, { nome: por || 'Equipe', email: conta.email || '', uid: conta.uid, setor: mais?.setor }, arquivo?.nome);
      // o arquivo em pedaços, como o PDF do Pedir extratos: o pedido nasce "subindo" e só vira pendente com ele inteiro
      const pedacos = arquivo ? r.pedacosDoAnexo(arquivo.bytes) : [];
      if (arquivo && !pedacos.length) throw new Error('O arquivo está vazio.');
      const ref = await addDoc(collection(db, 'solicitacoesEmail'), {
        ...p, ...(mais || {}), criadoEm: serverTimestamp(),
        ...(arquivo ? { status: 'subindo', anexo: { nome: arquivo.nome.slice(-120), mime: r.tipoDoArquivoDaConversa(arquivo.nome), partes: pedacos.length } } : {}),
      });
      if (arquivo) {
        for (let i = 0; i < pedacos.length; i++) await setDoc(doc(ref, 'partes', String(i)), { dados: pedacos[i] });
        await updateDoc(ref, { status: 'pendente' });
      }
      return esperarORobo(ref);
    },
    async cobrar(d, por) {
      const conta = contaDoEntregas();
      if (!conta) throw new Error('Entre com a conta do Entregas primeiro.');
      const ref = await addDoc(collection(db, 'solicitacoesEmail'), { ...r.pedidoDeCobranca(d, { nome: por || 'Central dos robôs', email: conta.email || '', uid: conta.uid }), criadoEm: serverTimestamp() });
      // o resumo do robô (o que cobrou) volta no próprio pedido
      return new Promise((ok, falha) => {
        const fim = setTimeout(() => { parar(); ok('na-fila'); }, ESPERA_MS);
        const parar = onSnapshot(ref, s => {
          const x = s.data() || {};
          if (x.status === 'concluido') { clearTimeout(fim); parar(); ok(String(x.resumo || 'cobrou')); }
          if (x.status === 'erro') { clearTimeout(fim); parar(); falha(new Error(String(x.erro || 'o robô não cobrou'))); }
        }, e => { clearTimeout(fim); falha(e); });
      });
    },
    async simular(d, por) {
      const conta = contaDoEntregas();
      if (!conta) throw new Error('Entre com a conta do Entregas primeiro.');
      const p = r.pedidoDeSimulacao({ ...d, comAudio: !!d.audio }, { nome: por || 'Central dos robôs', email: conta.email || '', uid: conta.uid });
      // o áudio (30/11/2026): em pedaços base64 em partes/{n}, como o PDF do WhatsApp; o pedido nasce "subindo" (o robô só
      // pega "pendente") e vira pendente quando o áudio subiu inteiro
      const pedacos = d.audio ? r.pedacosDoAnexo(d.audio) : [];
      const ref = await addDoc(collection(db, 'solicitacoesEmail'), {
        ...p, criadoEm: serverTimestamp(),
        ...(pedacos.length ? { status: 'subindo', anexo: { nome: 'audio.wav', mime: 'audio/wav', partes: pedacos.length } } : {}),
      });
      if (pedacos.length) {
        for (let i = 0; i < pedacos.length; i++) await setDoc(doc(ref, 'partes', String(i)), { dados: pedacos[i] });
        await updateDoc(ref, { status: 'pendente' });
      }
      return esperarASimulacao(ref);
    },
    async respostas() {
      const q = query(collection(db, 'solicitacoesEmail'), where('respondidoEm', '>=', r.desdeDasRespostas(new Date())), orderBy('respondidoEm', 'desc'), limit(MAX_RESPOSTAS));
      const snap = await getDocs(q);
      return snap.docs.map(d => r.lerRespostaRecebida(d.id, d.data()));
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
