// node tools/shot.mjs out.png url [w h]
import {chromium} from '@playwright/test';
const [,,out,url,w=1280,h=720]=process.argv;const b=await chromium.launch({executablePath:process.env.CH||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:+w,height:+h}});p.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.text().slice(0,1200))});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,800)));
await p.goto(url);await p.waitForFunction('window.ready===true',null,{timeout:90000}).catch(e=>console.log(e.message));await p.screenshot({path:out,timeout:90000});await b.close();
