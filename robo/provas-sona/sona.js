// Pergunta à Sona de verdade (mesmas instruções e montagem do robô), com dados inventados. Uso: node sona.js casos.json saida.json [modelo] [paralelo]
const path=require('path'),fs=require('fs'),{spawn}=require('child_process');
const W=require('../gerado/whatsapp.js');
const EXE=process.env.CLAUDE_EXE||path.join(require('os').homedir(),'.local/bin/claude'+(process.platform==='win32'?'.exe':''));
// uma fila só para todas as provas: no máximo VAGAS respostas ao mesmo tempo, e só com memória livre
const VAGAS=5,FILA=__dirname+'/fila';fs.mkdirSync(FILA,{recursive:true});
const vivo=p=>{try{process.kill(p,0);return true}catch(e){return e.code==='EPERM'}};
async function vaga(){for(;;){if(require('os').freemem()>700*1048576)for(let i=0;i<VAGAS;i++){const f=FILA+'/'+i;try{fs.writeFileSync(f,String(process.pid),{flag:'wx'});return()=>{try{fs.unlinkSync(f)}catch(e){}}}catch(e){try{const d=Number(fs.readFileSync(f,'utf8'));if(d&&!vivo(d))fs.unlinkSync(f)}catch(x){}}}await new Promise(r=>setTimeout(r,400+Math.random()*600))}}
async function claude(entrada,modelo){const solta=await vaga();try{return await claudeMesmo(entrada,modelo)}finally{solta()}}
function claudeMesmo(entrada,modelo){return new Promise(ok=>{const t0=Date.now();const p=spawn(EXE,['-p','--model',modelo,'--system-prompt',W.INSTRUCOES_DO_ESCRITOR,'--tools','','--strict-mcp-config','--permission-mode','dontAsk','--no-session-persistence','--setting-sources','project','--disable-slash-commands','--output-format','text'],{cwd:__dirname,windowsHide:true});let o='',e='';const k=setTimeout(()=>p.kill(),90000);p.stdout.on('data',d=>o+=d);p.stderr.on('data',d=>e+=d);p.on('close',c=>{clearTimeout(k);ok({saida:o.trim(),erro:c?e.slice(0,300)||'codigo '+c:'',ms:Date.now()-t0})});p.stdin.end(entrada)})}
async function caso(c,modelo){
  const agora=c.agora?Date.parse(c.agora):Date.parse('2026-12-22T18:30:00Z');
  const documentos=c.documentos||[];let historico=c.historico||[];const falas=[];let iaEm=c.iaEm?agora-60000:undefined;
  for(const recebido of c.mensagens){
    const saber=c.saber||[];
    const pergunta=W.conversaParaOClaude({empresa:c.empresa||'PADARIA MODELO LTDA',agora,documentos,historico,recebido,informacoes:c.informacoes||[],saber,cuidaDeTudo:true});
    const r=await claude(pergunta,modelo);const lido=W.respostaDoEscritor(r.saida,documentos);
    let final='(IA sem resposta valida: cai no menu)';
    if(lido){if((lido.equipe||lido.chamado)&&W.ehSoCumprimento(recebido))Object.assign(lido,{equipe:false,paraAEquipe:[],chamado:null,resposta:W.semFalarDaEquipe(lido.resposta)});
      lido.resposta=W.semCumprimentarDeNovo(lido.resposta,recebido,agora,iaEm);iaEm=agora-60000;const chama=lido.equipe||lido.chamado;const itens=lido.paraAEquipe.length?lido.paraAEquipe:lido.chamado?[lido.chamado.titulo]:[];
      final=chama?W.semFalarDaEquipe(lido.resposta,lido.chamado)+'\n\n'+W.avisoDaEquipeAoCliente(itens,agora):lido.resposta;}
    falas.push({cliente:recebido,sona:final,documentos:lido?lido.documentos.map(d=>d.codigo+' '+d.nome):[],equipe:lido?lido.paraAEquipe:[],setor:lido&&lido.setor||'',chamado:lido&&lido.chamado||null,ms:r.ms,erro:r.erro,tamanhoDaPergunta:pergunta.length});
    historico=W.historicoCom(W.historicoCom(historico,{de:'cliente',texto:recebido}),{de:'robo',texto:final});
  }
  return {id:c.id,esperado:c.esperado||'',falas};
}
module.exports={W,caso};
if(require.main===module)(async()=>{const [,,ent,sai,modelo='claude-sonnet-5-6',par='1']=process.argv;const casos=JSON.parse(fs.readFileSync(ent,'utf8'));const res=[];let i=0;
await Promise.all(Array.from({length:Number(par)},async()=>{while(i<casos.length){const k=i++;res[k]=await caso(casos[k],modelo).catch(e=>({id:casos[k].id,erro:e.message}));fs.writeFileSync(sai,JSON.stringify(res.filter(Boolean),null,1))}}));
for(const r of res){console.log('\n## '+r.id+(r.esperado?'  [esperado: '+r.esperado+']':''));if(r.erro)console.log('ERRO',r.erro);for(const f of r.falas||[])console.log('C: '+f.cliente+'\nS('+Math.round(f.ms/1000)+'s): '+f.sona+(f.documentos.length?'\n   docs: '+f.documentos.join(', '):'')+(f.equipe.length?'\n   equipe['+f.setor+']: '+f.equipe.join(' | '):'')+(f.chamado?'\n   chamado: '+JSON.stringify(f.chamado):'')+(f.erro?'\n   ERRO '+f.erro:''))}})();
