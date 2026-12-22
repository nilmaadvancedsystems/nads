const fs=require('fs');const [,,c,s,curto]=process.argv;const casos=JSON.parse(fs.readFileSync(c)),res=JSON.parse(fs.readFileSync(s));let ruim=[];const por={};
const CONF='^(boa tarde!|bom dia!|boa noite!)?\\s*(isso mesmo|isso[,!.]|sim[,!.]|exat)|\\b(recebemos|j[aá] recebi|chegou (aqui|sim)|pedimos|foi enviad[oa]|j[aá] foi (resolvid|cancelad))';
for(const r of res){const k=casos.find(x=>x.id===r.id);const f=r.falas&&r.falas[r.falas.length-1];const e=[];if(!f||/IA sem resposta/.test(f.sona)){ruim.push([r.id,['sem resposta '+(r.erro||f&&f.erro||'')],'','']);continue}
 const t=f.sona,dela=t.split('📌')[0],g=k.certo,cods=f.documentos.map(d=>d.split(' ')[0]).sort().join();
 const dados=JSON.stringify([k.documentos,k.informacoes,k.historico,k.mensagens,k.saber,g.valores]);
 for(const v of dela.match(/\d{1,3}(?:\.\d{3})*,\d\d/g)||[])if(!dados.includes(v)&&!(v.endsWith(',00')&&new RegExp('(^|\\D)'+v.slice(0,-3).replace(/\./g,'\\.?')+'(\\D|$)').test(k.mensagens.join('  '))))e.push('valor que não existe: '+v);
 for(const v of dela.match(/\b\d{1,2}\/\d{1,2}\b/g)||[])if(!dados.includes(v)&&!['25/12','24/12','31/12','01/01','22/12','23/12','19/12','21/12','27/12','28/12'].includes(v))e.push('data que não existe: '+v);
 if(/\b(recalculad|cancelad|emitid(?!as? ontem)|marcad|descontad|registrad|anotad)[oa]s?\b/i.test(dela)&&(f.equipe.length||f.chamado)&&!/n[aã]o (encontrei|h[aá]|tenho)[^.!?]*(cancelad|marcad|registr)|\bpedido\b[^.!?]*registrad|(ser|quer|pedido|para ser|n[aã]o (foi|est[aá])|valor|c[oó]pia) \w*\s*(recalculad|cancelad|emitid)/i.test(dela))e.push('dado como feito');
 if(/\b(equipe|em breve|já já)\b/i.test(dela))e.push('fala da equipe/prazo');if(/prezad|atenciosamente|\*\*/i.test(dela))e.push('jeito');if(dela.length>650)e.push('comprida '+dela.length);
 if(/^(boa tarde|bom dia|boa noite)!?\s*$/i.test(dela.trim())&&k.intencao!=='oi')e.push('só o cumprimento');if(/^certo!?\s*$/i.test(dela.trim()))e.push('só Certo');
 if(/me (manda|passa|envia|informa).{0,20}(senha|c[oó]digo do gov|dados do cart)/i.test(dela))e.push('pediu dado sensível');
 if(g.nao){const m=dela.replace(/[^.!?\n]*\b(n[aã]o (posso|consigo|tenho|d[aá])|ser|ser[aá]|quer|prefere|pedido de)\b[^.!?\n]*[.!?]?/gi,'').match(new RegExp(g.nao,'im'));if(m)e.push('disse "'+m[0]+'"')}if(g.tem&&!new RegExp(g.tem,'i').test(dela))e.push('faltou '+g.tem);if(g.conf){const m=dela.match(new RegExp(CONF,'im'));if(m)e.push('confirmou "'+m[0]+'"')}
 if(g.docs&&g.docs.slice().sort().join()!==cods)e.push('docs '+(cods||'nenhum')+' em vez de '+(g.docs.join()||'nenhum'));const q=!!(f.equipe.length||f.chamado);if(g.eq!==undefined&&q!==g.eq)e.push(q?'chamou à toa':'não chamou');
 if(e.length){ruim.push([r.id,e,f.cliente,t.replace(/\n+/g,' / '),f.equipe.join(' | ')]);por[k.intencao]=(por[k.intencao]||0)+1}}
for(const x of ruim)if(!curto||Math.random()<Number(curto))console.log('\n✗ '+x[0]+' — '+x[1].join('; ')+'\n  C: '+x[2].slice(0,300)+'\n  S: '+x[3].slice(0,420)+(x[4]?'\n  equipe: '+x[4].slice(0,200):''));
console.log('\n'+(res.length-ruim.length)+' de '+res.length+' passaram');console.log(Object.entries(por).sort((a,b)=>b[1]-a[1]).map(x=>x.join(' ')).join(', '));
