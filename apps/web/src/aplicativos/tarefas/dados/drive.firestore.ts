// O Drive do escritório na Tarefas, pelo robô do Entregas (o mesmo das Pendências), no banco do Entregas com o
// login de lá. O navegador não fala com o Drive:
//   driveIndice/raiz e driveIndice/{pasta}/partes   SÓ LEITURA: o mapa das pastas que o robô mantém (admin/contábil)
//   driveIndice/raiz-AAAA                           SÓ LEITURA: o mapa de um ano anterior (lido quando escolhido no seletor)
//   aberturasDrive                                   o pedido de abrir, baixar ou juntar num .zip; o robô responde
//                                                    no próprio pedido com um link temporário (30 min). Cada um lê só o seu.
//   pedidosMapaDrive                                 "Atualizar o mapa": o robô relê na hora uma pasta (ou tudo) e responde
//   enviosSecretario (+ partes)                      o arquivo mandado para a pasta Claudio Secretario, em pedaços; o
//                                                    robô grava no Drive, apaga os pedaços e responde no próprio envio.
// As partes de uma pasta só são lidas de novo quando o robô atualiza a pasta (atualizadoEm), como nas Pendências.
import { entregas as e } from '@nads/core';
import { addDoc as addDocBruto, Bytes, collection, doc, getDoc, getDocs, onSnapshot, query, setDoc as setDocBruto, updateDoc as updateDocBruto, where } from 'firebase/firestore';
import { bancoDoEntregas } from './entregas.firestore';
import { guardar, guardarPedido, modoDesenvolvedor } from '../../../comum/modoDesenvolvedor';
import { subirAoDrive } from './subirAoDrive';

// a trava do modo desenvolvedor (comum/modoDesenvolvedor.ts): com o modo ligado, só ver — nada é gravado
const setDoc = guardar(setDocBruto) as typeof setDocBruto;
const addDoc = guardarPedido(addDocBruto) as typeof addDocBruto;
const updateDoc = guardar(updateDocBruto) as typeof updateDocBruto;

interface Pasta { carregados: boolean; itens: e.ItemDoDrive[]; atualizadoEm: string }

export function criarDriveFirestore(quem: () => e.Quem | null): e.RepoDriveDoEntregas {
  const db = bancoDoEntregas();
  let mapa: e.MapaDoDrive = e.MAPA_VAZIO;
  let ouvindoMapa = false;
  // os meus envios ao Claudio Secretario (só os da pessoa: a regra só deixa ler os próprios)
  let envios: { carregados: boolean; lista: e.EnvioFeito[] } = { carregados: false, lista: [] };
  let enviosDe = '';
  let pararEnvios = () => {};
  const pastas = new Map<string, Pasta>();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };

  function ouvirMapa() {
    if (ouvindoMapa) return;
    ouvindoMapa = true;
    onSnapshot(doc(db, 'driveIndice', 'raiz'), s => { mapa = e.mapaDaRaiz(s.exists() ? s.data() : null); mudou(); },
      err => { mapa = { ...e.MAPA_VAZIO, carregado: true, erro: err.message }; mudou(); });
  }

  // os anos anteriores (o seletor de ano): cada um no seu driveIndice/raiz-AAAA, ouvido só depois que alguém o escolhe
  // (1 leitura ao escolher; o robô só regrava quando alguém pede o mapa daquele ano)
  const anteriores = new Map<string, e.MapaDoDrive>();
  function mapaDoAno(ano: string): e.MapaDoDrive {
    const pronto = anteriores.get(ano);
    if (pronto) return pronto;
    anteriores.set(ano, e.MAPA_VAZIO);
    onSnapshot(doc(db, 'driveIndice', 'raiz-' + ano), s => { anteriores.set(ano, e.mapaDaRaiz(s.exists() ? s.data() : null)); mudou(); },
      err => { anteriores.set(ano, { ...e.MAPA_VAZIO, carregado: true, erro: err.message }); mudou(); });
    return e.MAPA_VAZIO;
  }

  function ouvirPasta(id: string): Pasta {
    const pronta = pastas.get(id);
    if (pronta) return pronta;
    const p: Pasta = { carregados: false, itens: [], atualizadoEm: '' };
    pastas.set(id, p);
    onSnapshot(doc(db, 'driveIndice', id), s => {
      const em = String((s.data() || {}).atualizadoEm || '');
      if (p.carregados && em === p.atualizadoEm) return;
      p.atualizadoEm = em;
      getDocs(collection(db, 'driveIndice', id, 'partes')).then(ps => {
        p.itens = e.itensDasPartes(ps.docs.map(d => d.data()));
        p.carregados = true;
        mudou();
      }, () => { p.carregados = true; mudou(); });
    }, () => { p.carregados = true; mudou(); });
    return p;
  }

  const repo: e.RepoDriveDoEntregas = {
    exemplos: false,
    mapa: ano => {
      ouvirMapa();
      if (!ano || !mapa.carregado || e.documentoDoAno(ano, mapa.pastaAno?.nome || '') === 'raiz') return mapa;
      return mapaDoAno(ano);
    },
    itens: id => { const p = ouvirPasta(id); return { carregados: p.carregados, itens: p.itens }; },
    pedir(pedido, aoMudar) {
      const q = quem();
      let parar = () => {};
      let vivo = true;
      if (!q) { aoMudar({ status: 'erro', erro: 'entre com a conta do Entregas' }); return parar; }
      const dados: Record<string, unknown> = { status: 'pendente', fileId: pedido.fileId, nome: pedido.nome, criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorUid: q.uid };
      if (pedido.modo !== 'abrir') dados.modo = pedido.modo;
      if (pedido.fileIds) dados.fileIds = pedido.fileIds;
      if (pedido.pastaId) dados.pastaId = pedido.pastaId;
      if (pedido.nomeZip) dados.nomeZip = pedido.nomeZip;
      addDoc(collection(db, 'aberturasDrive'), dados).then(ref => {
        if (!vivo) return;
        parar = onSnapshot(ref, s => aoMudar(e.andamentoDoDocumento(s.data())), err => aoMudar({ status: 'erro', erro: err.message }));
      }, (err: Error) => aoMudar({ status: 'erro', erro: err.message }));
      return () => { vivo = false; parar(); };
    },
    async lerArquivo(item) {
      const q = quem();
      if (!q) throw new Error('entre com a conta do Entregas');
      // o modo 'ler' do robô: o conteúdo volta em partes/, pelo banco (o bucket só libera leitura por script para um site)
      const ref = await addDoc(collection(db, 'aberturasDrive'), { status: 'pendente', fileId: item.i, nome: item.n, modo: 'ler', criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorUid: q.uid });
      const partes = await new Promise<number>((ok, falha) => {
        const fim = setTimeout(() => { parar(); falha(new Error('o robô não respondeu a tempo. Confira se ele está online e tente de novo')); }, 120000);
        const parar = onSnapshot(ref, s => {
          const p = s.data() || {};
          if (p.status === 'erro') { clearTimeout(fim); parar(); falha(new Error(String(p.erro || 'erro do robô'))); }
          if (p.status === 'pronto') { clearTimeout(fim); parar(); if (p.partes) ok(Number(p.partes)); else falha(new Error('o robô não entregou o arquivo para leitura')); }
        }, err => { clearTimeout(fim); falha(err); });
      });
      const ps = await Promise.all(Array.from({ length: partes }, (_, i) => getDoc(doc(ref, 'partes', String(i)))));
      const bin = atob(ps.map(x => String((x.data() || {}).dados || '')).join(''));
      const bytes = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
      return bytes;
    },
    enviar(arquivo, destino, aoMudar) {
      const q = quem();
      let parar = () => {};
      let vivo = true;
      const avisar = (a: e.AndamentoDoEnvio) => { if (vivo) aoMudar(a); };
      if (!q) { avisar({ status: 'erro', erro: 'entre com a conta do Entregas' }); return parar; }
      const partes = e.partesDoArquivo(arquivo.bytes);
      const ref = doc(collection(db, 'enviosSecretario'));
      // sobe tudo mesmo que a tela pare de acompanhar (senão o envio fica pela metade)
      (async () => {
        await setDoc(ref, {
          status: 'enviando', nome: e.nomeParaEnviar(arquivo.nome), tamanho: arquivo.bytes.length, partes: partes.length,
          competencia: destino.competencia, cliente: destino.cliente.trim(), codigo: destino.codigo,
          criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorUid: q.uid,
          // a guia lida do PDF (DAS/DAE): o robô a leva também para a Área do Cliente
          ...(destino.guia ? { guia: destino.guia.guia, vencimento: destino.guia.vencimento, valor: destino.guia.valor } : {}),
        });
        for (let i = 0; i < partes.length; i++) {
          await setDoc(doc(ref, 'partes', String(i)), { dados: Bytes.fromUint8Array(partes[i]) });
          avisar({ status: 'enviando', enviadas: i + 1, partes: partes.length });
        }
        await updateDoc(ref, { status: 'pendente' });
        if (!vivo) return;
        parar = onSnapshot(ref, s => avisar(e.andamentoDoEnvio(s.data())), err => avisar({ status: 'erro', erro: err.message }));
      })().catch((err: Error) => avisar({ status: 'erro', erro: err.message }));
      return () => { vivo = false; parar(); };
    },
    enviarArquivo(arquivo, destino, aoMudar) {
      let vivo = true;
      let parar = () => {};
      const avisar = (a: e.AndamentoDoEnvio) => { if (vivo) aoMudar(a); };
      const encerrar = () => { vivo = false; parar(); };
      /** o caminho antigo, pelo banco: quando o robô pede ou o envio direto não vai (rede da empresa, robô fora do ar) */
      const ref = doc(collection(db, 'enviosSecretario'));
      let pedido = false;
      const pelobanco = async (motivo: string) => {
        parar();
        const grande = arquivo.size > e.MAX_ENVIO_SECRETARIO;
        // o pedido não fica no ar: o que falhou aparece em Meus envios; o que vai pelo outro caminho sai do banco
        if (pedido) void updateDoc(ref, grande ? { status: 'erro', erro: motivo.slice(0, 200) } : { status: 'pelobanco' }).catch(() => {});
        if (grande) { avisar({ status: 'erro', erro: motivo }); return; }
        let bytes: Uint8Array;
        try { bytes = new Uint8Array(await arquivo.arrayBuffer()); } catch { avisar({ status: 'erro', erro: 'não consegui ler o arquivo' }); return; }
        const pararDoBanco = repo.enviar({ nome: arquivo.name, bytes }, destino, avisar);
        if (vivo) parar = pararDoBanco; else pararDoBanco();
      };
      const q = quem();
      if (!q) { avisar({ status: 'erro', erro: 'entre com a conta do Entregas' }); return encerrar; }
      if (modoDesenvolvedor()) { void pelobanco('no modo desenvolvedor nada é enviado'); return encerrar; }
      (async () => {
        avisar({ status: 'enviando', porcento: 0 });
        const recusado = await setDoc(ref, {
          status: 'pedindo', nome: e.nomeParaEnviar(arquivo.name), tamanho: arquivo.size, competencia: destino.competencia,
          cliente: destino.cliente.trim(), codigo: destino.codigo, criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorUid: q.uid, origem: window.location.origin,
        }).then(() => { pedido = true; return ''; }, (err: Error) => err.message);
        if (recusado) { await pelobanco('o banco não aceitou o pedido (' + recusado + ')'); return; }
        const resposta = await new Promise<Record<string, unknown>>(ok => {
          const fim = (r: Record<string, unknown>) => { clearTimeout(prazo); sair(); ok(r); };
          const prazo = setTimeout(() => fim({ status: 'demorou' }), 30000);
          const sair = onSnapshot(ref, s => { const d = s.data() || {}; if (d.status && d.status !== 'pedindo') fim(d); }, () => fim({ status: 'demorou' }));
        });
        if (resposta.status === 'erro') { avisar({ status: 'erro', erro: String(resposta.erro || 'erro do robô') }); return; }
        if (resposta.status !== 'subindo' || !resposta.subida) { await pelobanco('o robô não respondeu; tente de novo daqui a pouco'); return; }
        try { await subirAoDrive(String(resposta.subida), arquivo, porcento => avisar({ status: 'enviando', porcento })); }
        catch (err) { await pelobanco('o envio parou no meio (' + (err as Error).message + '); mande de novo'); return; }
        await updateDoc(ref, { status: 'conferir' });
        avisar({ status: 'gravando' });
        if (!vivo) return;
        parar = onSnapshot(ref, s => { const d = s.data(); if (d && d.status !== 'subindo') avisar(e.andamentoDoEnvio(d)); }, err => avisar({ status: 'erro', erro: err.message }));
      })().catch((err: Error) => avisar({ status: 'erro', erro: err.message }));
      return encerrar;
    },
    atualizarMapa(pastaId, aoMudar) {
      const q = quem();
      let parar = () => {};
      let vivo = true;
      if (!q) { aoMudar({ status: 'erro', erro: 'entre com a conta do Entregas' }); return parar; }
      addDoc(collection(db, 'pedidosMapaDrive'), { status: 'pendente', pastaId, criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorUid: q.uid }).then(ref => {
        if (!vivo) return;
        parar = onSnapshot(ref, s => aoMudar(e.andamentoDoMapa(s.data())), err => aoMudar({ status: 'erro', erro: err.message }));
      }, (err: Error) => aoMudar({ status: 'erro', erro: err.message }));
      return () => { vivo = false; parar(); };
    },
    meusEnvios() {
      const q = quem();
      const uid = q?.uid || '';
      if (uid !== enviosDe) {
        enviosDe = uid;
        pararEnvios();
        envios = { carregados: !uid, lista: [] };
        if (uid) {
          pararEnvios = onSnapshot(query(collection(db, 'enviosSecretario'), where('criadoPorUid', '==', uid)), s => {
            const lista = s.docs.filter(d => !e.foraDosMeusEnvios(d.data())).map(d => e.envioFeitoDoDocumento(d.id, d.data())).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)).slice(0, 100);
            envios = { carregados: true, lista };
            mudou();
          }, () => { envios = { carregados: true, lista: [] }; mudou(); });
        }
      }
      return envios;
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
  return repo;
}
