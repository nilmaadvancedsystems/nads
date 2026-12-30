// O cofre liberado sozinho para a equipe (Vitor, 19/11/2026: "libere para todos os usuarios do nads o acesso as senhas, sem pedir
// permissao"; escolheu "Liberar sozinho", o cofre continua embaralhado). Em toda aba do nads de quem já tem o cofre (a cópia da
// chave na versão atual e a chave privada neste navegador), ouve só os pedidos de acesso (cofreChaves e cofreConfig, pequenos; o
// cofre em si não é baixado) e libera na hora o pedido de quem é da equipe e está ativo: tranca a chave do cofre para a chave
// pública do pedido, como o Liberar da tela de Acesso faz. Quem teve o acesso tirado fica de fora até alguém liberar de novo na tela
// (o dono, 30/12/2026).
import { cofre as c } from '@nads/core';
import { collection, doc, onSnapshot, updateDoc as mudarBruto } from 'firebase/firestore';
import { guardar } from '../../../comum/modoDesenvolvedor';
import { idDaChave, lerChavePrivada } from './chaveLocal';
import { bancoDoEntregas } from './entregas.firestore';

// só muda o pedido que ainda existe: o que alguém tirou no meio não volta
const updateDoc = guardar(mudarBruto) as typeof mudarBruto;

/**
 * Liga a liberação sozinha para quem está no nads; devolve o desligar. daEquipe: o uid é da equipe e está ativo (lido na hora,
 * a lista da equipe muda).
 */
export function liberarPedidosSozinho(eu: { uid: string; nome: string }, daEquipe: (uid: string) => boolean): () => void {
  const db = bancoDoEntregas();
  const meuId = idDaChave(eu.uid);
  let config: c.ConfigDoCofre | null = null;
  let pessoas: c.ChaveDaPessoa[] = [];
  let tirados: c.AcessoTirado[] = [];
  // a chave do cofre aberta por esta aba (uma por versão)
  let chave: { versao: number; k: CryptoKey } | null = null;
  // pela data do pedido: quem foi tirado e liberado de novo pede com outra chave, no mesmo login
  const feitos = new Set<string>();
  const marca = (p: c.ChaveDaPessoa, versao: number) => p.id + '|' + versao + '|' + p.criadaEm;
  let parado = false;
  let rodando = false;

  async function rodar() {
    if (rodando || parado || !config) return;
    rodando = true;
    try {
      const versao = config.versao;
      // quem teve o acesso tirado não libera ninguém
      if (c.acessoTirado(meuId, tirados)) { chave = null; return; }
      const minha = pessoas.find(p => p.id === meuId);
      if (!minha?.trancada || minha.versao !== versao) return;
      const pedidos = pessoas.filter(p => (!p.trancada || p.versao !== versao) && p.publica && p.id !== meuId && daEquipe(c.uidDoLogin(p.id)) && !c.acessoTirado(p.id, tirados) && !feitos.has(marca(p, versao)));
      if (!pedidos.length) return;
      if (!chave || chave.versao !== versao) {
        const privada = await lerChavePrivada(meuId);
        if (!privada) return;
        chave = { versao, k: await c.destrancar(minha.trancada, privada) };
      }
      for (const p of pedidos) {
        const trancada = await c.trancarPara(chave.k, p.publica);
        if (parado || c.acessoTirado(meuId, tirados)) return;
        // tirado enquanto trancava
        if (c.acessoTirado(p.id, tirados)) continue;
        feitos.add(marca(p, versao));
        await updateDoc(doc(db, 'cofreChaves', p.id), { trancada, versao, liberadoPor: eu.nome + ' (sozinho)', liberadoEm: new Date().toISOString() })
          .catch(() => { feitos.delete(marca(p, versao)); });
      }
    } catch { /* a cópia não abre com esta chave: não libera daqui */ } finally { rodando = false; }
  }

  const pararConfig = onSnapshot(doc(db, 'cofreConfig', 'atual'), s => { config = s.exists() ? (s.data() as c.ConfigDoCofre) : null; void rodar(); }, () => undefined);
  const pararChaves = onSnapshot(collection(db, 'cofreChaves'), s => { ({ pessoas, tirados } = c.separarChaves(s.docs.map(d => ({ id: d.id, dados: d.data() })))); void rodar(); }, () => undefined);
  return () => { parado = true; pararConfig(); pararChaves(); };
}
