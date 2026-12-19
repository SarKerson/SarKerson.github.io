import {chromium} from 'playwright-core';
import a from 'node:assert/strict';
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
const host=process.env.FOCUS_URL || 'http://127.0.0.1:8008/pages/focus/';
try{
 const c=await b.newContext({viewport:{width:390,height:844}});const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(host);
 await p.waitForFunction(()=>document.querySelector('#scenery-name').textContent==='雨夜窗景');
 a.equal(await p.title(),'Focus');
 a.equal(await p.locator('#time').textContent(),'25:00');
 await p.getByRole('button',{name:'开始专注',exact:true}).click();await p.getByRole('button',{name:'暂停',exact:true}).waitFor();
 await p.getByRole('button',{name:'暂停',exact:true}).click();await p.getByRole('button',{name:'继续',exact:true}).waitFor();await p.locator('#reset').click();
 for(const title of ['绿谷深处','椰影暮海','针叶林里的秋金','雾落山林','雨夜窗景']){
   await p.locator('#scenery').click(); const pick=p.getByRole('button',{name:title,exact:true});await pick.click();
   await p.waitForFunction(label=>document.querySelector('#scenery-name').textContent===label,title);
   a.ok(await p.locator('#landscape').evaluate(img=>img.naturalWidth>0));
 }
 await p.locator('#music-button').click();a.equal(await p.evaluate(()=>document.querySelector('#audio').paused),true);await p.locator('#jazz').click();await p.getByRole('button',{name:'暂停背景音乐',exact:true}).waitFor();await p.locator('#jazz').click();await p.keyboard.press('Escape');
 await p.locator('#today-button').click();await p.locator('#today-input').fill('下一件事');await p.getByRole('button',{name:'添加',exact:true}).click();await p.getByText('下一件事',{exact:true}).waitFor();await p.keyboard.press('Escape');
 a.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await c.setOffline(true);await p.reload();await p.locator('#time').waitFor();await p.locator('#scenery').click();await p.getByRole('button',{name:'雾落山林',exact:true}).click();await p.waitForFunction(()=>document.querySelector('#scenery-name').textContent==='雾落山林');a.deepEqual(errors,[]);
 console.log('PASS mobile width, timer start/pause/reset, 5 named scenes, load and play/pause jazz, local tasks and offline gallery');
 const m=await b.newContext();const q=await m.newPage();
 await q.addInitScript(()=>{if(!localStorage.getItem('eric-focus-v1'))localStorage.setItem('eric-focus-v1',JSON.stringify({timer:{mode:0,end:Date.now()-2000,left:650},count:3,prefs:{volume:.2,audio:'https://stale-music.invalid/legacy.mp3'},tasks:[{name:'旧任务',done:true}],slotDay:new Date().toLocaleDateString('en-CA')}));});
 await q.route('https://stale-music.invalid/**',r=>r.abort());
 await q.goto(host);await q.getByRole('button',{name:'开始休息',exact:true}).waitFor();a.equal(await q.locator('#time').textContent(),'15:00');a.equal(await q.evaluate(()=>JSON.parse(localStorage.getItem('stilltime.timer.v1')).completed),4);
 const two=await m.newPage();await two.goto(host);await two.getByRole('button',{name:'开始休息',exact:true}).waitFor();a.equal(await two.evaluate(()=>JSON.parse(localStorage.getItem('stilltime.timer.v1')).completed),4);
 await q.locator('#today-button').click();a.equal(await q.getByRole('checkbox',{name:'旧任务'}).isChecked(),true);a.equal(await q.evaluate(()=>JSON.parse(localStorage.getItem('eric-focus-v1')).count),3);
 await q.keyboard.press('Escape');
 await q.locator('#music-button').click();
 await q.getByRole('button',{name:'播放原来的背景音乐',exact:true}).click();
 await q.getByText('无法播放这段音乐，计时不受影响。').waitFor();
 await q.getByRole('button',{name:'播放《Cool Vibes》',exact:true}).click();
 await q.getByRole('button',{name:'暂停背景音乐',exact:true}).waitFor();
 console.log('PASS broken legacy audio does not block bundled default');
 console.log('PASS legacy deadline, count and checked task migrated once; source preserved; second tab no double count');
} finally {await b.close();}
