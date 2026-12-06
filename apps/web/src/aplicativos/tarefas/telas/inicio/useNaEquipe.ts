// A pessoa na equipe (Usuários) pela conta, o e-mail (nunca pelo nome): o sexo dela, para o "um"/"uma" da carta do Feliz NADStal
// (02/12/2026: saiu do DadosDeTesteDoInicio.tsx, a View não fala com o repositório)
import { useAcesso } from '../../dados/repo';

export function useNaEquipe(email: string | null | undefined) {
  const equipe = useAcesso().equipe().lista;
  const meuEmail = (email || '').trim().toLowerCase();
  return meuEmail ? equipe.find(u => u.email.trim().toLowerCase() === meuEmail) : undefined;
}
