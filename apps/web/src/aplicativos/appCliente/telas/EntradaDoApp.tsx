// A entrada do app da Área do Cliente (02/12/2026): o N da Nilma, "Sua área na Nilma", colar o link (ou ler o QR) e Entrar; e
// as empresas já abertas neste celular. Com empresa já aberta, o app nem mostra esta tela: abre a última usada.
import { Icone, MarcaN } from '@nads/ui';
import { useEffect, useRef } from 'react';
import { Navigate } from 'react-router';
import { useEntradaDoApp } from './useEntradaDoApp';
import './entradaDoApp.css';

export function EntradaDoApp() {
  const vm = useEntradaDoApp();
  const campo = useRef<HTMLTextAreaElement>(null);
  if (vm.abrirDireto) return <Navigate to={vm.abrirDireto} replace />;
  return (
    <div className="appc-entrada">
      <div className="appc-marca">
        <span className="appc-n" aria-hidden="true"><MarcaN /></span>
        <h1>{vm.pondoOutra ? 'Abrir outra empresa' : 'Sua área na Nilma'}</h1>
        <p>Guias, documentos e o que você precisa da contabilidade, no celular.</p>
      </div>

      {vm.lendoQr ? <LeitorDeQr leu={vm.leuQr} falhou={vm.semCamera} fechar={vm.fecharQr} /> : (
        <form className="appc-caixa" onSubmit={e => { e.preventDefault(); vm.entrarCom(campo.current?.value || ''); }}>
          <button type="button" className="appc-botao" onClick={() => void vm.colarDoCelular()}><Icone nome="copiar" />Colar o link copiado</button>
          <label htmlFor="appc-link">Ou cole aqui</label>
          <textarea ref={campo} id="appc-link" rows={3} value={vm.link} onChange={e => vm.setLink(e.target.value)} onPaste={e => vm.colou(e.clipboardData.getData('text'))}
            placeholder="O link que o escritório mandou no WhatsApp" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          {vm.erro && <p className="appc-erro" role="alert"><Icone nome="alert" />{vm.erro}</p>}
          <button type="submit" className="appc-botao claro">Entrar</button>
          {vm.podeLerQr && <button type="button" className="appc-botao claro" onClick={vm.abrirQr}><Icone nome="qrCode" />Ler o QR do link</button>}
          <p className="appc-dica">Dica: no WhatsApp, é só tocar no link que o escritório mandou — o app abre sozinho na sua empresa.</p>
        </form>
      )}

      {vm.perfis.length > 0 && (
        <section className="appc-empresas">
          <h2>Empresas neste celular</h2>
          <ul>
            {vm.perfis.map(p => (
              <li key={p.token}><button type="button" onClick={p.abrir}>
                <span className="appc-avatar">{p.logo ? <img src={p.logo} alt="" /> : p.iniciais}</span>
                <span className="appc-empresa-txt"><b>{p.nome}</b>{p.documento && <small>{p.documento}</small>}</span>
                <Icone nome="chevronRight" />
              </button></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** O QR do link pela câmera (o BarcodeDetector do Android): achou, entrega o texto; sem câmera, avisa. */
function LeitorDeQr({ leu, falhou, fechar }: { leu: (texto: string) => void; falhou: () => void; fechar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  // as funções mudam a cada desenho: a câmera abre uma vez e chama a mais nova
  const avisar = useRef({ leu, falhou });
  useEffect(() => { avisar.current = { leu, falhou }; });
  useEffect(() => {
    let vivo = true;
    let fluxo: MediaStream | null = null;
    let tempo = 0;
    type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
    const Classe = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    if (!Classe) { avisar.current.falhou(); return; }
    const detector = new Classe({ formats: ['qr_code'] });
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(s => {
      if (!vivo) { s.getTracks().forEach(t => t.stop()); return; }
      fluxo = s;
      const v = video.current;
      if (!v) return;
      v.srcObject = s;
      void v.play();
      const procurar = () => {
        if (!vivo || !video.current) return;
        detector.detect(video.current).then(r => { if (vivo && r[0]?.rawValue) avisar.current.leu(r[0].rawValue); else tempo = window.setTimeout(procurar, 300); })
          .catch(() => { tempo = window.setTimeout(procurar, 500); });
      };
      procurar();
    }).catch(() => { if (vivo) avisar.current.falhou(); });
    return () => { vivo = false; clearTimeout(tempo); fluxo?.getTracks().forEach(t => t.stop()); };
  }, []);
  return (
    <div className="appc-caixa appc-leitor">
      <div className="appc-video"><video ref={video} playsInline muted /><span className="appc-mira" aria-hidden="true" /></div>
      <p className="appc-dica">Aponte para o QR do link que o escritório mandou.</p>
      <button type="button" className="appc-botao claro" onClick={fechar}>Colar o link em vez disso</button>
    </div>
  );
}
