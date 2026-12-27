import {Sim,ARENA,BALL_R} from '../src/sim.js';
for (const mode of ['attack','standard']) for (const goal of ['easy','std']) for (const ai of [0,1,2]) {
  let tot=[0,0],w=[0,0,0],ev={},maxv=0,bad=0,N=6,secs=0;
  for(let n=0;n<N;n++){ const s=new Sim({mode,goal,ai,minutes:3,sets:n==0&&mode=='standard'?3:1}); s.start(); let i=0;
    while(s.phase!=='end'&&i<60*1200){ s.step(); i++; for(const e of s.events) ev[e.k]=(ev[e.k]||0)+1; s.events.length=0;
      for(const d of s.drones){ if(!isFinite(d.x+d.y+d.z+d.yaw))bad++; maxv=Math.max(maxv,Math.hypot(d.vx,d.vz)); if(Math.abs(d.x)>ARENA.hx-BALL_R||Math.abs(d.z)>ARENA.hz-BALL_R||d.y<BALL_R||d.y>ARENA.h-BALL_R)bad++; } }
    if(s.phase!=='end')bad+=1e6; secs+=i/60; tot[0]+=s.score[0];tot[1]+=s.score[1]; w[s.winner+1]++; }
  if(bad)process.exitCode=1;
  console.log(mode,goal,'ai'+ai,'avg',(tot[0]/N).toFixed(1),(tot[1]/N).toFixed(1),'draw/R/B',w.join('/'),'vmax',maxv.toFixed(1),'bad',bad,'sec',(secs/N)|0,JSON.stringify(ev));
}
