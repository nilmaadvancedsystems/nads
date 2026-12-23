// ViewModel do status da equipe (23/12/2026): o status de uma pessoa, o que está marcado para depois e como mudar. O da própria
// pessoa fica no popup da foto; o dos outros, na janela de Usuários (só quem administra). A regra é a do core (usuarios/status).
import { usuarios } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { useAcesso } from '../../dados/repo';

export function useStatus(uid: string, ligado = true) {
  const repo = useAcesso();
  const { toast } = useRetorno();
  useEffect(() => (ligado ? repo.ouvirStatus() : undefined), [repo, ligado]);
  // o de agora vence sozinho na hora marcada, sem o documento mudar
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => { if (!ligado) return; const r = setInterval(() => setAgora(Date.now()), 30000); return () => clearInterval(r); }, [ligado]);
  const [salvando, setSalvando] = useState(false);
  const doc = repo.status()[uid];
  const lido = usuarios.lerStatus(doc);
  // o marcado ou, das 11h às 13h, o Almoço que entra sozinho
  const vale = usuarios.deAgora(doc, agora);
  const pessoa = repo.equipe().lista.find(p => p.uid === uid);

  async function gravar(novo: usuarios.DocStatus, ok: string): Promise<boolean> {
    if (!uid || salvando) return false;
    setSalvando(true);
    try { await repo.gravarStatus(uid, novo); setAgora(Date.now()); toast(ok); return true; }
    catch (e) { toast('Não consegui salvar o status: ' + (e as Error).message); return false; }
    finally { setSalvando(false); }
  }

  const emVigor = usuarios.ausenciaDe(doc, agora);
  const marcada = usuarios.ausenciaMarcada(doc, agora);
  const outros = repo.equipe().lista.filter(p => p.ativo && p.uid !== uid).sort((a, b) => a.nome.localeCompare(b.nome));
  return {
    uid, salvando, emVigor, marcada,
    status: usuarios.statusDaPessoa(doc, agora),
    /** a hora em que o de agora acaba ('HH:MM' deste computador), para o campo */
    ate: vale ? new Date(vale.ate).toTimeString().slice(0, 5) : '',
    colegas: outros.filter(p => !!pessoa?.departamento && p.departamento === pessoa.departamento),
    demais: outros.filter(p => !pessoa?.departamento || p.departamento !== pessoa.departamento),
    nomeDe: (u: string) => repo.equipe().lista.find(p => p.uid === u)?.nome || '',
    disponivel: () => gravar(usuarios.disponivelDeNovo(doc, Date.now()), 'Status: Disponível.'),
    comecar: (tipo: usuarios.StatusDeAgora) => gravar({ agora: { tipo, ate: (tipo === 'almoco' && usuarios.fimDoAlmoco(Date.now())) || new Date(Date.now() + usuarios.DURACAO_PADRAO_MS).toISOString() }, ausencia: marcada }, 'Status: ' + usuarios.ROTULO_DO_STATUS[tipo] + '.'),
    mudarHora(hhmm: string) {
      if (!vale || !/^\d\d:\d\d$/.test(hhmm)) return;
      const d = new Date();
      d.setHours(Number(hhmm.slice(0, 2)), Number(hhmm.slice(3)), 0, 0);
      if (d.getTime() <= Date.now()) { toast('Escolha uma hora depois de agora.'); return; }
      void gravar({ agora: { ...vale, ate: d.toISOString() }, ausencia: marcada }, 'Volta às ' + hhmm + '.');
    },
    marcarAusencia: (a: usuarios.Ausencia) => gravar({ agora: lido.agora, ausencia: a }, 'Status salvo: ' + usuarios.ROTULO_DO_STATUS[a.tipo] + '.'),
    tirarAusencia: () => gravar({ agora: lido.agora, ausencia: null }, 'Ausência retirada.'),
  };
}
export type VmStatus = ReturnType<typeof useStatus>;

/** O da pessoa logada (uid '' enquanto a equipe não carregou, ou sem login). */
export function useMeuStatus(ligado: boolean): VmStatus {
  return useStatus(useAcesso().meuUid(), ligado);
}
