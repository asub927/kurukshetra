// node tools/play.mjs "<query>" script.json-ish : runs steps in one browser. step = [action,...]
import {chromium} from '@playwright/test';import fs from 'fs';
const [,,q,file,w=1280,h=720]=process.argv;const b=await chromium.launch({executablePath:process.env.CH||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage({viewport:{width:+w,height:+h}});const seen=new Set();p.on('console',m=>{if(['error','warning'].includes(m.type())&&!seen.has(m.text())){seen.add(m.text());console.log('LOG',m.text().slice(0,900))}});p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,900)));
const base=process.env.BASE||'http://127.0.0.1:5199/';await p.goto(base+'?hold&'+q);await p.waitForFunction('window.ready===true',null,{timeout:180000}).catch(e=>console.log(e.message));
for(const s of JSON.parse(fs.readFileSync(file))){const [a,...r]=s;
 if(a==='adv')await p.evaluate(([m,x])=>window.advanceTime(m,x),[r[0],false]);if(a==='shot'){await p.evaluate(()=>window.advanceTime(16));await p.screenshot({path:`/tmp/${r[0]}.jpg`,type:'jpeg',quality:88,timeout:120000})}
 if(a==='until')console.log(r[0],await p.evaluate(([x,n])=>{for(let i=0;i<n;i++){window.advanceTime(16,false);if(new Function('g','s','return '+x)(window.__g(),JSON.parse(window.render_game_to_text())))return i}return -1},[r[0],r[1]||4000]));if(a==='down')await p.keyboard.down(r[0]);if(a==='up')await p.keyboard.up(r[0]);if(a==='press')await p.keyboard.press(r[0]);if(a==='text')console.log(await p.evaluate(()=>window.render_game_to_text()));if(a==='eval')console.log(JSON.stringify(await p.evaluate(r[0])));}
await b.close();
