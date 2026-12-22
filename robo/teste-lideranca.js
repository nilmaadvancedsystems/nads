// A vez de quem morreu nesta máquina passa na hora; a de um processo vivo ou de outra máquina, não. node robo/teste-lideranca.js
process.env.ROBO_NOME='m1'; const L=require('./lideranca'); const {spawnSync}=require('child_process');
const morto=spawnSync(process.execPath,['-e','console.log(process.pid)']).stdout.toString().trim()*1;
const db=d=>({collection:()=>({doc:()=>({})}),runTransaction:async f=>f({get:async()=>({exists:true,data:()=>d}),set:(r,n)=>{d=n}})});
let falhas = 0;
(async()=>{const ate=Date.now()+3e5;for(const [n,d,quer] of [['morto daqui',{id:'x',maquina:'m1',pid:morto,ate},true],['vivo daqui',{id:'x',maquina:'m1',pid:process.ppid,ate},false],['outra máquina',{id:'x',maquina:'m2',pid:morto,ate},false]]){let ok=false;const t=L.esperarAVez(db(d),()=>{}).then(()=>{ok=true});await new Promise(r=>setTimeout(r,50));if (ok !== quer) falhas++; console.log(n, ok === quer ? 'ok' : 'FALHOU')}process.exit(falhas ? 1 : 0)})()
