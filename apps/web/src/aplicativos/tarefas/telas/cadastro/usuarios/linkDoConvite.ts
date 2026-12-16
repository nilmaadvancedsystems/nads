// O link do convite que vai para a pessoa (cadastro e nova senha). Gerado no nads que roda no computador do Vitor
// (localhost), ele só abriria ali: nesse caso vai o endereço da Tarefas publicada (08/12/2026, a senha do Matheus).
import { BASE } from '../../../casca/navegacao';

const SITE = 'https://nilma-nads.web.app';

export function linkDoConvite(codigo: string): string {
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  return (local ? SITE : location.origin) + BASE + '/convite/' + codigo;
}
