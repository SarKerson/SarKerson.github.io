import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']})
const host=process.env.FOCUS_URL || 'http://127.0.0.1:8018/pages/focus/'
const sceneNames=['雨夜','绿谷深处','椰影暮海','针叶林里的秋金','雾落山林']
const selector='header nav, .focus-brand, footer .cycle, #scenery'
try{
 for(const [width,height] of [[320,640],[390,755],[1440,900]]){
  const p=await b.newPage({viewport:{width,height},reducedMotion:'reduce'})
  await p.goto(host); await p.evaluate(()=>document.fonts.ready)
  const names=width===320?['针叶林里的秋金']:sceneNames
  for(const name of names){
   await p.locator('#scenery').click()
   await p.locator('#panel').getByRole('button',{name,exact:true}).click()
   await p.waitForFunction(({name,selector})=> document.querySelector('#landscape').complete && document.querySelector('#scenery-name').textContent===name && [...document.querySelectorAll(selector)].every(el=>el.style.getPropertyValue('--ink')), {name,selector})
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   assert.deepEqual(await p.evaluate(()=>[document.documentElement.scrollWidth===innerWidth,...['header nav','#scenery'].map(s=>getComputedStyle(document.querySelector(s)).backgroundColor)]),[true,'rgba(0, 0, 0, 0)','rgba(0, 0, 0, 0)'])
   const [title,nav]=await Promise.all([p.locator('.focus-brand').boundingBox(),p.locator('header nav').boundingBox()])
   assert.ok(title.x+title.width<nav.x, name)
   if(process.env.PREVIEW_DIR && width===390) await p.screenshot({path:process.env.PREVIEW_DIR+'/focus-'+sceneNames.indexOf(name)+'.png'})
   console.log('PASS',width,name)
  }
  if(width===390){
   for(const [name,color,expected] of [['White','#fff','dark'],['Black','#000','light'],['Split','split','mixed']]){
    const data=await p.evaluate(color=>{
     const c=document.createElement('canvas');c.width=390;c.height=755;const g=c.getContext('2d')
     if(color==='split'){g.fillStyle='#000';g.fillRect(0,0,390,755);g.fillStyle='#fff';g.fillRect(255,0,135,755)}else{g.fillStyle=color;g.fillRect(0,0,390,755)}
     return c.toDataURL('image/png').split(',')[1]
    },color)
    const old=await p.locator('#landscape').getAttribute('src')
    await p.locator('#scenery').click()
    await p.locator('#photo-file').setInputFiles({name:name+'.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')})
    await p.waitForFunction(old=>{const img=document.querySelector('#landscape');return img.src!==old&&img.complete&&img.src.startsWith('blob:')&&!document.querySelector('#panel').open},old)
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    const css=await p.locator(selector).evaluateAll(els=>els.map(el=>[parseInt(el.style.getPropertyValue('--ink').slice(1,3),16),el.style.getPropertyValue('--scrim')]))
    if(expected==='mixed') assert.ok(css.some(x=>x[0]>180)&&css.some(x=>x[0]<100)&&css.some(x=>x[1]!=='transparent'),JSON.stringify(css))
    else assert.ok(css.every(x=>expected==='dark'?x[0]<100:x[0]>180),JSON.stringify(css))
    console.log('PASS customize',name,JSON.stringify(css))
   }
   const before=await p.locator(selector).evaluateAll(els=>els.map(el=>el.style.getPropertyValue('--ink')))
   await p.locator('#scenery').click()
   await p.getByText('Clock appearance',{exact:true}).click()
   await p.locator('#color').fill('#ff7777')
   await p.waitForFunction(()=>document.querySelector('#time').style.getPropertyValue('--ink')==='#ff7777')
   assert.deepEqual(await p.locator(selector).evaluateAll(els=>els.map(el=>el.style.getPropertyValue('--ink'))),before)
  }
  await p.close()
 }
}finally{await b.close()}
