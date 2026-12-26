import {Train,LEVELS,local,FIELD} from '../src/train.js'; import {steer,emptyInput} from '../src/sim.js';
const cl=(v,a)=>Math.max(-a,Math.min(a,v));
for(const mode of ['atk','def'])for(let lv=0;lv<5;lv++)for(const v of [1.4,3]){let T=0,ok=0,miss=0,bad=0,st=[],idle=0;for(let n=0;n<6;n++){const s=new Train({mode,lv});s.start();let i=0;
 while(s.phase!=='end'&&i<60*600){const d=s.drones[0],g=s.cfg.rings.find(r=>!r.down);let I=emptyInput();
  if(g){if(mode==='atk'){const q=local(d,g),f=Math.abs(q.n)<.4&&q.o<g.inner?-Math.sign(d.vx*Math.sin(g.yaw)+d.vz*Math.cos(g.yaw))||1:q.n>=0?1:-1,ns=Math.sin(g.yaw),nc=Math.cos(g.yaw);const lined=q.o<g.inner*.45;const a=lined&&Math.abs(q.n)<2.6?-1.2:1.6;const tx=g.x+ns*f*a,tz=g.z+nc*f*a;I=steer(d,cl((tx-d.x)*2,v),cl((g.y-d.y)*2,v),cl((tz-d.z)*2,v),d.yaw)}
   else{const e=s.drones.filter(q=>q.id>2&&!q.bench&&!s.ai[q.id]?.done).sort((a,b)=>b.z-a.z)[0];let tx=0,ty=3,tz=9.6;if(e){const k=.35;tx=e.x*k;ty=3+(e.y-3)*k;if(e.z>7.2){tx=e.x;ty=e.y;tz=e.z+.1}}I=steer(d,cl((tx-d.x)*3,v),cl((ty-d.y)*3,v),cl((tz-d.z)*3,v),d.yaw)}}
  s.inputs[0]=I;s.step();i++;s.events.length=0;for(const q of s.drones)if(!q.bench&&(!isFinite(q.x+q.y+q.z)||Math.abs(q.x)>FIELD.hx||Math.abs(q.z)>FIELD.hz))bad++}
 if(s.phase!=='end')bad+=1e6;T+=s.time;ok+=s.ok;miss+=s.miss;st.push(s.stars)}
 const s=new Train({mode,lv});s.start();for(let i=0;i<60*200&&s.phase!=='end';i++){s.step();s.events.length=0}
 console.log(mode,lv+1,'speed',v,'time',(T/6).toFixed(0),'ok',(ok/6).toFixed(1),'miss',(miss/6).toFixed(1),'stars',st.join(''),'bad',bad,mode==='def'?'| idle player saves '+s.ok+'/'+LEVELS.def[lv].n:'')}
