import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']})
const host=process.env.FOCUS_URL || 'http://127.0.0.1:8018/pages/focus/'
const sceneNames=['雨夜','绿谷深处','椰影暮海','针叶林里的秋金','雾落山林']
const selector='header nav .tool:not([hidden]), .focus-brand, footer .cycle, #scenery'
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
    if(expected==='mixed') assert.ok(css[0][0]>180&&css[4][0]<100,JSON.stringify(css))
    else assert.ok(css.every(x=>expected==='dark'?x[0]<100:x[0]>180),JSON.stringify(css))
    console.log('PASS customize',name,JSON.stringify(css))
   }
   // A small dark detail can occupy <6% of the toolbar but sit under an
   // entire icon. Check the rendered glyph and keyboard focus at 390px.
   const glyph=p.locator('#today-button svg')
   const rect=await glyph.boundingBox()
   const patch=await p.evaluate(({x,y,width,height})=>{
    const c=document.createElement('canvas');c.width=innerWidth;c.height=innerHeight
    const g=c.getContext('2d')
    g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height)
    g.fillStyle='#000';g.fillRect(x+2,y+2,width-4,height-4)
    return c.toDataURL('image/png').split(',')[1]
   },rect)
   const old=await p.locator('#landscape').getAttribute('src')
   await p.locator('#scenery').click()
   await p.locator('#photo-file').setInputFiles({name:'Local dark detail.png',mimeType:'image/png',buffer:Buffer.from(patch,'base64')})
   await p.waitForFunction(old=>{const img=document.querySelector('#landscape');return img.src!==old&&img.complete&&img.src.startsWith('blob:')&&!document.querySelector('#panel').open},old)
   await p.mouse.move(100,100)
   await p.locator('.focus-brand').focus()
   await p.keyboard.press('Tab')
   assert.equal(await p.evaluate(()=>document.activeElement.id),'today-button')
   assert.ok(await p.locator('#today-button').evaluate(el=>el.matches(':focus-visible')))
   const shot=async()=> (await glyph.screenshot()).toString('base64')
   const ink=await glyph.evaluate(el=>getComputedStyle(el).stroke)
   const withInk=await shot()
   await glyph.evaluate(el=>el.style.opacity='0')
   const background=await shot()
   await glyph.evaluate(el=>el.style.removeProperty('opacity'))
   const contrast=await p.evaluate(async({withInk,background,ink})=>{
    const c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true})
    async function pixels(data){
     const image=new Image();image.src='data:image/png;base64,'+data;await image.decode()
     c.width=image.width;c.height=image.height;g.drawImage(image,0,0)
     return g.getImageData(0,0,c.width,c.height).data
    }
    function lum(rgb){return [.2126,.7152,.0722].reduce((sum,weight,i)=>{
     const v=rgb[i]/255;return sum+weight*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
    },0)}
    function ratio(a,b){return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)}
    const fore=await pixels(withInk),back=await pixels(background)
    const stroke=lum(ink.match(/\d+/g).slice(0,3).map(Number)), ratios=[]
    for(let i=0;i<fore.length;i+=4){
     const fg=lum(fore.subarray(i,i+3)),bg=lum(back.subarray(i,i+3))
     if(ratio(fg,bg)>=3) ratios.push(ratio(stroke,bg))
    }
    return {visiblePixels:ratios.length, inkRatio:Math.min(...ratios)}
   },{withInk,background,ink})
   assert.ok(contrast.visiblePixels>=12&&contrast.inkRatio>=4.5,JSON.stringify(contrast))
   assert.equal(await p.locator('header nav').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)')
   console.log('PASS local toolbar detail',JSON.stringify(contrast))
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
