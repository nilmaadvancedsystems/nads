// O DP › Envios no banco do Entregas (27/10/2026), nas regras de lá:
//   - dpArquivos/{AAAA-MM} (só leitura): clientes.<código>.arquivos [{ i, n, c, s }], os documentos do DP do mês na pasta
//     do cliente, que o robô da nuvem grava a cada releitura da pasta (robo/envios-do-dp.js);
//   - solicitacoesEmail: o pedido { tipo: 'envioDp', status: 'pendente', competencia, codigo, empresa, arquivos,
//     criadoEm, criadoPor, criadoPorEmail, criadoPorUid } (só o admin e o DP criam); o robô responde no próprio pedido
//     (status enviado ou erro, para, enviados, enviadoEm);
//   - dpEnviosFora/{AAAA-MM}: o que foi tirado da lista de envios do mês, clientes.<código>: { tudo, arquivos: [ids] },
//     atualizadoEm, atualizadoPor (o DP e o admin gravam; 06/11/2026); o robô não manda o que está aqui;
//   - config/envioDp: o modelo do e-mail { assunto, texto, atualizadoEm, atualizadoPor } (o DP e o admin gravam; 28/10/2026).
import { addDoc as addDocBruto, collection, doc, onSnapshot, query, setDoc as setDocBruto, where } from 'firebase/firestore';
import type { entregas } from '@nads/core';
import { guardar, guardarPedido } from '../../../comum/modoDesenvolvedor';
import { bancoDoEntregas } from './entregas.firestore';
import { foraNovo, type ArquivoDoDp, type EnvioDoDp, type ForaDoEnvio, type ModeloDoEnvio, type RepoEnviosDp } from './enviosDp';

// a trava do modo desenvolvedor (comum/modoDesenvolvedor.ts): com o modo ligado, só ver — nada é pedido
const addDoc = guardarPedido(addDocBruto) as typeof addDocBruto;
const setDoc = guardar(setDocBruto) as typeof setDocBruto;
const texto = (v: unknown) => (v == null ? '' : String(v));
const textos = (v: unknown) => (Array.isArray(v) ? v.map(texto) : []);

function envioDoBanco(id: string, d: Record<string, unknown>): EnvioDoDp {
  return {
    id, codigo: texto(d.codigo), empresa: texto(d.empresa), competencia: texto(d.competencia), status: texto(d.status), erro: texto(d.erro),
    para: textos(d.para), enviados: textos(d.enviados), arquivos: textos(d.arquivosDoLote ?? d.arquivos),
    // o registro do lote (28/12/2026): para não contar como enviado o que não foi nele
    origem: texto(d.origem), salvosNoDrive: typeof d.salvosNoDrive === 'number' ? d.salvosNoDrive : undefined, criadoEm: texto(d.criadoEm), criadoPor: texto(d.criadoPor), enviadoEm: texto(d.enviadoEm),
  };
}

export function criarEnviosDpFirestore(quem: () => entregas.Quem | null): RepoEnviosDp {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  const listas = new Map<string, { carregados: boolean; porCodigo: ReadonlyMap<string, readonly ArquivoDoDp[]> }>();
  const doMes = new Map<string, { carregados: boolean; porCodigo: ReadonlyMap<string, EnvioDoDp>; todosPorCodigo: ReadonlyMap<string, readonly EnvioDoDp[]> }>();
  const foras = new Map<string, { carregados: boolean; porCodigo: ReadonlyMap<string, ForaDoEnvio> }>();
  let modelo: { carregado: boolean } & ModeloDoEnvio = { carregado: false, assunto: '', texto: '' };
  let ouvindoModelo = false;
  let whatsapp = { carregado: false, ligado: false };
  let ouvindoWhatsapp = false;

  return {
    exemplos: false,
    modelo() {
      if (!ouvindoModelo) {
        ouvindoModelo = true;
        onSnapshot(doc(db, 'config', 'envioDp'), s => {
          const d = s.data() || {};
          modelo = { carregado: true, assunto: texto(d.assunto), texto: texto(d.texto) };
          mudou();
        }, () => { modelo = { carregado: true, assunto: '', texto: '' }; mudou(); });
      }
      return modelo;
    },
    whatsappDoDp() {
      if (!ouvindoWhatsapp) {
        ouvindoWhatsapp = true;
        onSnapshot(doc(db, 'config', 'whatsapp'), s => { whatsapp = { carregado: true, ligado: (s.data() || {}).documentosDp === true }; mudou(); },
          () => { whatsapp = { carregado: true, ligado: false }; mudou(); });
      }
      return whatsapp;
    },
    async ligarWhatsappDoDp(ligado) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      // só este campo (merge): as outras chaves do WhatsApp ficam como estão
      await setDoc(doc(db, 'config', 'whatsapp'), { documentosDp: ligado, atualizadoEm: new Date().toISOString(), atualizadoPor: q.nome }, { merge: true });
    },
    async gravarModelo(m) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      await setDoc(doc(db, 'config', 'envioDp'), { assunto: m.assunto.trim().slice(0, 200), texto: m.texto.trim().slice(0, 5000), atualizadoEm: new Date().toISOString(), atualizadoPor: q.nome });
    },
    arquivos(competencia) {
      if (!listas.has(competencia)) {
        listas.set(competencia, { carregados: false, porCodigo: new Map() });
        onSnapshot(doc(db, 'dpArquivos', competencia), s => {
          const clientes = (s.data()?.clientes || {}) as Record<string, { arquivos?: Record<string, unknown>[] }>;
          const porCodigo = new Map(Object.entries(clientes).map(([cod, c]) => [cod, (c?.arquivos || []).map(a => ({
            id: texto(a.i), nome: texto(a.n), pasta: texto(a.c), tamanho: Number(a.s) || 0,
          }))]));
          listas.set(competencia, { carregados: true, porCodigo });
          mudou();
        }, () => { listas.set(competencia, { carregados: true, porCodigo: new Map() }); mudou(); });
      }
      return listas.get(competencia)!;
    },
    fora(competencia) {
      if (!foras.has(competencia)) {
        foras.set(competencia, { carregados: false, porCodigo: new Map() });
        onSnapshot(doc(db, 'dpEnviosFora', competencia), s => {
          const clientes = (s.data()?.clientes || {}) as Record<string, { tudo?: unknown; arquivos?: unknown }>;
          const porCodigo = new Map(Object.entries(clientes).map(([cod, c]) => [cod, { tudo: c?.tudo === true, arquivos: textos(c?.arquivos) }]));
          foras.set(competencia, { carregados: true, porCodigo });
          mudou();
        }, () => { foras.set(competencia, { carregados: true, porCodigo: new Map() }); mudou(); });
      }
      return foras.get(competencia)!;
    },
    async tirar({ competencia, codigo, arquivo, tirar }) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      const cod = String(codigo);
      const novo = foraNovo(foras.get(competencia)?.porCodigo.get(cod), arquivo, tirar);
      await setDoc(doc(db, 'dpEnviosFora', competencia), {
        clientes: { [cod]: { tudo: novo.tudo, arquivos: [...novo.arquivos] } }, atualizadoEm: new Date().toISOString(), atualizadoPor: q.nome,
      }, { merge: true });
    },
    envios(competencia) {
      if (!doMes.has(competencia)) {
        doMes.set(competencia, { carregados: false, porCodigo: new Map(), todosPorCodigo: new Map() });
        // só igualdade (sem orderBy, que pediria um índice): o mais novo de cada cliente escolhido aqui
        onSnapshot(query(collection(db, 'solicitacoesEmail'), where('tipo', '==', 'envioDp'), where('competencia', '==', competencia)), s => {
          const todos = s.docs.map(x => envioDoBanco(x.id, x.data())).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
          const porCodigo = new Map<string, EnvioDoDp>();
          const todosPorCodigo = new Map<string, EnvioDoDp[]>();
          for (const e of todos) { porCodigo.set(e.codigo, e); todosPorCodigo.set(e.codigo, [...(todosPorCodigo.get(e.codigo) || []), e]); }
          doMes.set(competencia, { carregados: true, porCodigo, todosPorCodigo });
          mudou();
        }, () => { doMes.set(competencia, { carregados: true, porCodigo: new Map(), todosPorCodigo: new Map() }); mudou(); });
      }
      return doMes.get(competencia)!;
    },
    historico(codigo, chegou) {
      // só igualdade (sem orderBy, que pediria um índice): a ordem é feita aqui
      return onSnapshot(query(collection(db, 'solicitacoesEmail'), where('tipo', '==', 'envioDp'), where('codigo', '==', String(codigo))), s => {
        chegou(s.docs.map(x => envioDoBanco(x.id, x.data())).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)));
      }, () => chegou([]));
    },
    async enviar({ codigo, empresa, competencia, arquivos }) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      await addDoc(collection(db, 'solicitacoesEmail'), {
        tipo: 'envioDp', status: 'pendente', competencia, codigo: String(codigo), empresa, arquivos: [...arquivos],
        criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorEmail: q.email, criadoPorUid: q.uid,
      });
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
