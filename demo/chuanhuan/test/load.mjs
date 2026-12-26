import W from 'ws'; import {spawn} from 'child_process';
const P=8131,sv=spawn('node',['dist/server.mjs'],{env:{...process.env,PORT:P},stdio:'ignore'}); await new Promise(r=>setTimeout(r,900));
const cs=[];let bytes=0,gaps=[],n=0; const wait=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<30;i++){const w=new W('ws://127.0.0.1:'+P);const c={w,i,seq:0,last:0};w.on('message',d=>{bytes+=d.length;const m=JSON.parse(d);if(m.t==='rooms')c.rooms=m.l;if(m.t==='room')c.room=m;if(m.t==='s'){n++;const t=performance.now();if(c.last)gaps.push(t-c.last);c.last=t;c.a=m.a;c.p=m.p}});await new Promise(r=>w.on('open',r));w.send(JSON.stringify({t:'hello',name:'生'+i,tok:'k'+i}));cs.push(c)}
for(let r=0;r<5;r++){cs[r*6].w.send(JSON.stringify({t:'create',opt:{mode:r%2?'standard':'attack',minutes:1}}))} await wait(500);
for(const c of cs)if(c.i%6)c.w.send(JSON.stringify({t:'join',id:cs[(c.i/6|0)*6].room.r.id})); await wait(500);
console.log('rooms filled',cs[0].room.r.slots.filter(Boolean).length,cs.filter(c=>c.room.me>=0).length);
for(let r=0;r<5;r++)cs[r*6].w.send(JSON.stringify({t:'start'})); // garbage too
cs[3].w.send('{bad');cs[4].w.send('null');cs[5].w.send(JSON.stringify({t:'i',q:1,i:{t:'x',y:1e99,p:null}}));cs[7].w.send(JSON.stringify({t:'startall'}));cs[8].w.send(JSON.stringify({t:'opt',opt:{mode:'__proto__'}}));
bytes=0;const t0=performance.now();const iv=setInterval(()=>{for(const c of cs){c.seq++;c.w.send(JSON.stringify({t:'i',q:c.seq,i:{t:Math.sin(c.seq/40+c.i),y:.3,p:.6,r:0,b:c.seq%200<3,g:1}}))}},16.6);
await wait(12000);clearInterval(iv);const s=(performance.now()-t0)/1000;gaps.sort((a,b)=>a-b);
console.log('KB/s total',(bytes/s/1024)|0,'gap median',gaps[gaps.length>>1].toFixed(1),'p99',gaps[gaps.length*.99|0].toFixed(1),'ack lag',Math.max(...cs.map(c=>c.seq-c.a)),'phase',cs[0].p);
sv.kill();process.exit();
