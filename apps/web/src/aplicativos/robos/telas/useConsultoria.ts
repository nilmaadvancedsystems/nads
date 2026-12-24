// ViewModel do bloco Consultoria pelo chat, na aba WhatsApp dos Ajustes da Central (23/12/2026): a oferta que a Sona vende
// (config/whatsapp › consultoria), lida quando a aba abre e gravada depois da confirmação com o "de → para", como as chaves.
// Só o admin lê e grava aqui (a aba é dele, e a regra de config só deixa ele gravar). Os textos vão como a pessoa digitou.
import { useEffect, useState } from 'react';
import { CAMPOS_DA_CONSULTORIA, MAX_DA_CONSULTORIA, lerConsultoria, mudancasDaConsultoria, type CampoDaConsultoria, type ConsultoriaSalva, type OfertaDeConsultoria } from '../dados/consultoria';
import { conversasDoWhatsapp } from '../dados/repo';

const mensagemDe = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** onde o texto entra na fala da Sona, para ele escrever do jeito que encaixa */
const ENCAIXE: Record<CampoDaConsultoria, string> = { valor: 'O investimento é de…', duracao: 'A conversa dura…', formato: 'A conversa é…', pagamento: 'O pagamento é…' };

export function useConsultoriaPeloChat(por: string, pode: boolean) {
  const repo = conversasDoWhatsapp();
  const [salva, setSalva] = useState<ConsultoriaSalva | null>(null);
  const [rascunho, setRascunho] = useState<OfertaDeConsultoria | null>(null);
  const [erro, setErro] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const [gravando, setGravando] = useState(false);
  useEffect(() => {
    if (!pode) return undefined;
    let vivo = true;
    repo.consultoria().then(c => { if (vivo) { setSalva(c); setRascunho(lerConsultoria(c)); } }, e => { if (vivo) setErro('Não li a consultoria: ' + mensagemDe(e)); });
    return () => { vivo = false; };
  }, [repo, pode]);
  const mudancas = salva && rascunho ? mudancasDaConsultoria(salva, rascunho) : [];
  async function gravar() {
    if (!pode || !rascunho || gravando) return;
    setGravando(true);
    setErro('');
    try {
      await repo.gravarConsultoria(rascunho, por);
      // relê para mostrar quem gravou e o que o banco guardou de fato
      const gravada = await repo.consultoria().catch(() => ({ ...lerConsultoria(rascunho), atualizadoEm: '', atualizadoPor: '' }));
      setSalva(gravada);
      setRascunho(lerConsultoria(gravada));
      setConfirmar(false);
    } catch (e) {
      const m = mensagemDe(e);
      setErro(/permission|insufficient/i.test(m) ? 'O banco não deixou: só o administrador salva a consultoria.' : m);
    } finally {
      setGravando(false);
    }
  }
  return {
    carregada: !!rascunho,
    erro,
    ativa: !!rascunho?.ativa,
    trocar: () => setRascunho(c => (c ? { ...c, ativa: !c.ativa } : c)),
    campos: CAMPOS_DA_CONSULTORIA.map(({ campo, rotulo }) => ({ campo, rotulo, valor: rascunho?.[campo] ?? '', max: MAX_DA_CONSULTORIA[campo], encaixe: ENCAIXE[campo] })),
    escrever: (campo: CampoDaConsultoria, v: string) => setRascunho(c => (c ? { ...c, [campo]: v.slice(0, MAX_DA_CONSULTORIA[campo]) } : c)),
    /** sem o valor, a Sona não diz preço: fala que a Nilma passa antes de marcar */
    semValor: !!rascunho && !rascunho.valor.trim(),
    gravadoPor: salva?.atualizadoPor ? salva.atualizadoPor + (salva.atualizadoEm ? ' em ' + new Date(salva.atualizadoEm).toLocaleString('pt-BR') : '') : '',
    mudancas,
    /** a oferta vai ligar: a Sona passa a oferecer aos clientes */
    ligando: !!rascunho?.ativa && !salva?.ativa,
    pode: pode && mudancas.length > 0 && !gravando,
    desfazer: () => { if (salva) setRascunho(lerConsultoria(salva)); setErro(''); },
    pedirGravar: () => setConfirmar(true),
    confirmar,
    cancelar: () => { setConfirmar(false); setErro(''); },
    gravar: () => { void gravar(); },
    gravando,
  };
}
