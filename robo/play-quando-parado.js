// O play automático (22/12/2026, o Vitor: "se você pedir para dar play e eu ficar inativo no PC por 60s, pode dar play automático"):
// só depois de um pedido de play (o comando "retomar" com o rótulo PLAY_PARADO, em robosComandos), o robô pausado espera 60 s sem
// ninguém mexer no mouse nem no teclado e volta sozinho. Sem pedido, a pausa dele nunca é tirada. Um Pausar novo desfaz o pedido, e
// o pedido vale 8 horas.
const PLAY_PARADO = 'com 60 s sem mexer';
const PARADO_MS = 60 * 1000;
const VALE_MS = 8 * 60 * 60 * 1000;

function criarPlayQuandoParado({ msSemGente, estaPausado, continuar, log = () => {}, agora = Date.now }) {
  let desde = 0, olhando = false;
  return {
    pedir() { desde = agora(); },
    desfazer() { desde = 0; },
    pedido: () => desde > 0,
    /** Chamado a cada poucos segundos; devolve true quando deu o play. */
    async olhar() {
      if (!desde || olhando) return false;
      if (!estaPausado() || agora() - desde > VALE_MS) { desde = 0; return false; }
      if (agora() - desde < PARADO_MS) return false;
      olhando = true;
      const meu = desde;
      try {
        if (await msSemGente() < PARADO_MS) return false;
        if (desde !== meu || !estaPausado()) return false;   // pausou de novo ou já deu play enquanto eu olhava
        desde = 0;
        log('Alterdata: pediram o play e o PC ficou 60 s sem ninguém mexer; sigo');
        continuar();
        return true;
      } finally { olhando = false; }
    },
  };
}

module.exports = { criarPlayQuandoParado, PLAY_PARADO, PARADO_MS, VALE_MS };
