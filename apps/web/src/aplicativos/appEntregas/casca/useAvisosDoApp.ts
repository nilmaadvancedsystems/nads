// Os avisos do Android no app do Entregas (01/12/2026): depois do login, liga os avisos deste celular e guarda o código dele
// na conta (o robô de avisos manda "parada nova na rota" e "tarefa nova" para lá). Com o app aberto, o aviso aparece no topo
// da tela. Se a pessoa negou os avisos, a rota mostra como ligar (o app não pergunta de novo: o Android não deixa).
import { useRetorno } from '@nads/ui';
import { createContext, useContext, useEffect, useState } from 'react';
import { ligadoAoBanco, modoDesenvolvedor } from '../../../comum/modoDesenvolvedor';
import { useSessao } from '../../tarefas/dados/sessao';
import { ehApp, ligarAvisos, type PermissaoDosAvisos } from '../dados/aparelho';
import { guardarCodigoDoAparelho } from '../dados/avisosDoAparelho.firestore';

export interface AvisosDoApp { permissao: PermissaoDosAvisos | null }

export const AvisosDoAppCtx = createContext<AvisosDoApp>({ permissao: null });
export const useEstadoDosAvisos = () => useContext(AvisosDoAppCtx);

export function useAvisosDoApp(ligado: boolean): AvisosDoApp {
  const uid = useSessao()?.usuario?.uid || '';
  const { aviso } = useRetorno();
  const [permissao, setPermissao] = useState<PermissaoDosAvisos | null>(null);
  useEffect(() => {
    if (!ligado || !uid) return;
    let vivo = true;
    let desligar = () => undefined as void;
    const guardar = (token: string) => {
      // nos exemplos e no modo desenvolvedor, o celular não entra na lista de quem recebe
      if (!ligadoAoBanco() || modoDesenvolvedor()) return;
      void guardarCodigoDoAparelho(token).catch(() => undefined);
    };
    ligarAvisos(guardar, a => aviso({ tom: 'info', icone: 'sino', titulo: a.titulo, texto: a.texto }))
      .then(l => { if (vivo) { setPermissao(l.permissao); desligar = l.desligar; } else l.desligar(); })
      .catch(() => { if (vivo) setPermissao('nao'); });
    return () => { vivo = false; desligar(); };
  }, [ligado, uid, aviso]);
  // no navegador (o site do app aberto no PC) não há avisos do Android
  return { permissao: ehApp() ? permissao : 'fora-do-app' };
}
