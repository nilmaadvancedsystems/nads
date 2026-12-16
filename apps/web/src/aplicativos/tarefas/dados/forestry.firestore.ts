// As compras Forestry no banco do Entregas (08/12/2026). forestryCompras/notas_{AAAA-MM} e base_{AAAA}: o que o robô tira do
// backup do Alterdata, lido uma vez por mês aberto. forestryDestinos/{AAAA-MM}_planilha e {AAAA-MM}_decisoes: a planilha do Aegro
// (só as compras) e o que foi conferido, ao vivo. Lê e grava o Contábil e o admin (regras do banco).
import { deleteField, doc, getDoc, onSnapshot, setDoc as setDocBruto } from 'firebase/firestore';
import type { forestry as f } from '@nads/core';
import { guardar } from '../../../comum/modoDesenvolvedor';
import { bancoDoEntregas } from './entregas.firestore';
import { MES_VAZIO, mesesAnteriores, type MesDoForestry, type RepoForestry } from './forestry';

const setDoc = guardar(setDocBruto) as typeof setDocBruto;
const texto = (v: unknown) => (typeof v === 'string' ? v : '');
/** o limite do documento do Firestore é 1 MB */
const MAX_JSON = 900000;

export function criarForestryFirestore(quem: () => string): RepoForestry {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const meses = new Map<string, MesDoForestry>();
  const trocar = (c: string, x: Partial<MesDoForestry>) => { meses.set(c, { ...(meses.get(c) || MES_VAZIO), ...x }); ver++; for (const o of ouvintes) o(); };
  const ler = async <T>(id: string, vazio: T): Promise<T> => {
    const j = texto((await getDoc(doc(db, 'forestryCompras', id))).data()?.json);
    return j ? JSON.parse(j) as T : vazio;
  };
  const destino = (c: string, parte: 'planilha' | 'decisoes') => doc(db, 'forestryDestinos', c + '_' + parte);

  function abrir(c: string) {
    const falhou = () => trocar(c, { carregada: true, falhou: true });
    // a tela só abre com as quatro partes: sem as decisões, uma nota já enviada apareceria como nova
    const partes = { robo: false, planilha: false, decisoes: false };
    const chegou = (p: keyof typeof partes, x: Partial<MesDoForestry>) => { partes[p] = true; trocar(c, { ...x, carregada: partes.robo && partes.planilha && partes.decisoes }); };
    void Promise.all([ler<f.NotaDoAlterdata[]>('notas_' + c, []), ler<f.BaseDoAlterdata | null>('base_' + c.slice(0, 4), null),
      Promise.all(mesesAnteriores(c).map(m => ler<f.NotaDoAlterdata[]>('notas_' + m, [])))])
      .then(([notas, base, antes]) => chegou('robo', { notas, base, anteriores: antes.flat() })).catch(falhou);
    onSnapshot(destino(c, 'planilha'), s => {
      const d = s.data();
      chegou('planilha', { planilha: d ? { linhas: JSON.parse(texto(d.json) || '[]') as f.LinhaDoAegro[], arquivo: texto(d.arquivo), lidaEm: texto(d.lidaEm), lidaPor: texto(d.lidaPor) } : null });
    }, falhou);
    onSnapshot(destino(c, 'decisoes'), s => chegou('decisoes', { decisoes: (s.data()?.notas || {}) as Record<string, f.DecisaoDaNota> }), falhou);
  }

  return {
    exemplos: false,
    doMes(c) {
      if (!meses.has(c)) { meses.set(c, MES_VAZIO); abrir(c); }
      return meses.get(c) as MesDoForestry;
    },
    async guardarPlanilha(c, arquivo, linhas) {
      const json = JSON.stringify(linhas);
      if (json.length > MAX_JSON) throw new Error('A planilha tem compras demais para guardar num mês só.');
      await setDoc(destino(c, 'planilha'), { competencia: c, arquivo: arquivo.slice(0, 200), json, lidaEm: new Date().toISOString(), lidaPor: quem().slice(0, 100) });
    },
    async decidir(c, ms) {
      const carimbo = { por: quem().slice(0, 60), em: new Date().toISOString() };
      const notas = Object.fromEntries(Object.entries(ms).map(([id, m]) => [id, { ...Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined).map(([k, v]) => [k, v === null ? deleteField() : v])), ...carimbo }]));
      await setDoc(destino(c, 'decisoes'), { competencia: c, notas }, { merge: true });
    },
    assinar(o) { ouvintes.add(o); return () => { ouvintes.delete(o); }; },
    versao: () => ver,
  };
}
