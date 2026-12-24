// O link da empresa que não abre (23/12/2026, na moldura das telas de entrar): foi trocado ou não existe, ou o banco não
// respondeu agora. Quem tem senha entra por ela; as empresas já abertas neste aparelho ficam a um toque (13/11/2026).
import { EmpresasDaEntrada, MolduraDaEntrada } from '../partes/MolduraDaEntrada';

export function LinkQueNaoAbre({ erro, empresas, abrir, entrar }: {
  /** o que o banco respondeu, quando o problema não é o link */ erro?: string;
  empresas: readonly { token: string; nome: string; documento?: string; logo?: string }[]; abrir: (token: string) => void;
  /** leva à tela de entrar; null onde ela não existe (o app do Android) */ entrar: (() => void) | null;
}) {
  return (
    <MolduraDaEntrada titulo={erro ? 'Não deu para' : 'Este link'} destaque={erro ? 'abrir agora' : 'não vale mais'}>
      <p className="porta-texto">{erro || (entrar ? 'Ele foi trocado ou não existe. Entre com o seu e-mail e a sua senha, ou peça um link novo ao escritório.' : 'Ele foi trocado ou não existe. Peça um novo ao escritório.')}</p>
      {!erro && entrar && <button type="button" className="porta-bt" onClick={() => entrar()}>Entrar com e-mail e senha</button>}
      {empresas.length > 0 && (
        <>
          <p className="porta-texto">Ou abra uma empresa já usada neste aparelho:</p>
          <EmpresasDaEntrada empresas={empresas} abrir={abrir} />
        </>
      )}
    </MolduraDaEntrada>
  );
}
