// O Lançatudo no banco: o MESMO Firestore do Extrator e do Creditor (projeto conferencia-nilma, regras abertas; nenhuma
// regra foi mudada), debaixo da empresa no Extrator:
//   extrator/{slug(nome)}/lancatudo/config     → { regras, lembradas } (vale em todo mês)
//   extrator/{slug(nome)}/lancatudo/{aaaa-mm}  → { competencia, decisoes, exportacoes }
// Carrega só a empresa e o mês abertos (dois documentos ouvidos); grava o documento inteiro, com quem e quando. A tela já
// mostra a mudança na hora (o estado local vai antes da resposta do banco). No modo desenvolvedor, a gravação é fingida.
import { formatos, lancatudo } from '@nads/core';
import { doc, onSnapshot, setDoc as setDocBruto } from 'firebase/firestore';
import { guardar } from '../../../comum/modoDesenvolvedor';
import { bancoDaConferencia } from './extrator.firestore';
import type { ConfigNoBanco, MesNoBanco, RepoLancatudo, ResumoDoBanco, ResumosNoBanco } from './lancatudo';

const setDoc = guardar(setDocBruto) as typeof setDocBruto;

const erroDe = (e: Error) => 'Não deu para salvar no banco: ' + e.message;

export function criarLancatudoFirestore(quem: () => string): RepoLancatudo {
  const db = bancoDaConferencia();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  const configs = new Map<string, ConfigNoBanco>();
  const meses = new Map<string, MesNoBanco>();
  const ref = (empresa: string, id: string) => doc(db, 'extrator', formatos.slug(empresa), 'lancatudo', id);
  // o resumo do mês de todas as empresas (o painel, 17/12/2026): um documento por mês, no mesmo caminho dos outros
  const resumos = new Map<string, ResumosNoBanco>();
  const refDoResumo = (competencia: string) => doc(db, 'extrator', '_resumo', 'lancatudo', competencia);
  const doDocumento = (d: Record<string, unknown> | undefined): Map<number, Record<string, ResumoDoBanco>> => {
    const r = new Map<number, Record<string, ResumoDoBanco>>();
    for (const [cod, bancos] of Object.entries(d || {})) {
      const n = Number(cod);
      if (!Number.isFinite(n) || !bancos || typeof bancos !== 'object') continue;
      const doCod: Record<string, ResumoDoBanco> = {};
      for (const [banco, v] of Object.entries(bancos as Record<string, Partial<ResumoDoBanco>>)) {
        if (!v || typeof v !== 'object' || typeof v.linhas !== 'number') continue;
        doCod[banco] = { linhas: v.linhas, pendentes: Number(v.pendentes) || 0, prontas: Number(v.prontas) || 0, em: String(v.em || ''),
          ...(v.exportadoEm ? { exportadoEm: String(v.exportadoEm), exportadoPor: String(v.exportadoPor || '') } : {}) };
      }
      r.set(n, doCod);
    }
    return r;
  };
  return {
    exemplos: false,
    config(empresa) {
      const ja = configs.get(empresa);
      if (ja) return ja;
      const c: ConfigNoBanco = { carregada: false, config: lancatudo.configVazia(), erro: '' };
      configs.set(empresa, c);
      onSnapshot(ref(empresa, 'config'), s => { configs.set(empresa, { carregada: true, config: lancatudo.configDoDocumento(s.data()), erro: '' }); mudou(); },
        e => { configs.set(empresa, { ...configs.get(empresa)!, carregada: true, erro: e.message }); mudou(); });
      return c;
    },
    async salvarConfig(empresa, c) {
      const antes = configs.get(empresa);
      if (!antes?.carregada) throw new Error('as regras da empresa ainda não chegaram do banco');
      configs.set(empresa, { ...antes, config: c });
      mudou();
      try {
        await setDoc(ref(empresa, 'config'), { ...lancatudo.documentoDaConfig(c), atualizadoEm: new Date().toISOString(), atualizadoPor: quem().slice(0, 100) });
      } catch (e) {
        configs.set(empresa, antes);
        mudou();
        throw new Error(erroDe(e as Error), { cause: e });
      }
    },
    mes(empresa, competencia) {
      const k = empresa + '|' + competencia;
      const ja = meses.get(k);
      if (ja) return ja;
      const m: MesNoBanco = { carregado: false, mes: lancatudo.mesVazio(competencia), erro: '' };
      meses.set(k, m);
      onSnapshot(ref(empresa, competencia), s => { meses.set(k, { carregado: true, mes: lancatudo.mesDoDocumento(s.data(), competencia), erro: '' }); mudou(); },
        e => { meses.set(k, { ...meses.get(k)!, carregado: true, erro: e.message }); mudou(); });
      return m;
    },
    async salvarMes(empresa, m) {
      const k = empresa + '|' + m.competencia;
      const antes = meses.get(k);
      if (!antes?.carregado) throw new Error('o mês ainda não chegou do banco');
      meses.set(k, { ...antes, mes: m });
      mudou();
      try {
        await setDoc(ref(empresa, m.competencia), { ...lancatudo.documentoDoMes(m), atualizadoEm: new Date().toISOString(), atualizadoPor: quem().slice(0, 100) });
      } catch (e) {
        meses.set(k, antes);
        mudou();
        throw new Error(erroDe(e as Error), { cause: e });
      }
    },
    resumos(competencia) {
      const ja = resumos.get(competencia);
      if (ja) return ja;
      const r: ResumosNoBanco = { carregado: false, porEmpresa: new Map() };
      resumos.set(competencia, r);
      onSnapshot(refDoResumo(competencia), s => { resumos.set(competencia, { carregado: true, porEmpresa: doDocumento(s.data()) }); mudou(); },
        () => { resumos.set(competencia, { carregado: true, porEmpresa: new Map() }); mudou(); });
      return r;
    },
    async salvarResumo(competencia, codigo, banco, r) {
      await setDoc(refDoResumo(competencia), { [String(codigo)]: { [banco]: JSON.parse(JSON.stringify(r)) } }, { merge: true });
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
