import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']})
const host=process.env.FOCUS_URL || 'http://127.0.0.1:8018/pages/focus/'
try {
 for(const [width,height] of [[390,755],[1440,900]]) {
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
  await page.goto(host)
  await page.evaluate(()=>document.fonts.ready)
  for(const scene of ['雨夜','雾落山林','椰影暮海','绿谷深处','针叶林里的秋金']){
   await page.locator('#scenery').click()
   await page.locator('#panel').getByRole('button',{name:scene,exact:true}).click()
   await page.waitForFunction(name=>document.querySelector('#scenery-name').textContent===name && document.querySelector('#landscape').complete,scene)
   await page.mouse.move(0,0)
   assert.ok(await page.locator('header nav .tool:not([hidden]),.focus-brand,footer .cycle,#scenery').evaluateAll(els=>
    els.every(el=>getComputedStyle(el,'::before').backgroundImage==='none')), 'Chrome must not paint radial halos')
   for(const [trigger,id] of [['#settings','#panel'],['#music-button','#music'],['#today-button','#today-panel'],['#scenery','#panel']]){
    const clip={x:width>600?width-26:1,y:Math.round(height*.86),width:8,height:8}
    const before=await page.screenshot({clip})
    const clock=await page.locator('.session-ring').boundingBox()
    const anchor=await page.locator(trigger).boundingBox()
    await page.locator(trigger).click()
    const panel=page.locator(id)
    const rect=await panel.boundingBox()
    assert.ok(rect && rect.x>=0 && rect.y>=0 && rect.x+rect.width<=width && rect.y+rect.height<=height, JSON.stringify(rect))
    if(width>600) assert.ok(trigger==='#scenery'
      ? anchor.y-(rect.y+rect.height)>=0 && anchor.y-(rect.y+rect.height)<=20
      : rect.y-(anchor.y+anchor.height)>=0 && rect.y-(anchor.y+anchor.height)<=20,
      'Desktop panel must sit close to its trigger')
    const backdrop=await panel.evaluate(el=>{
     const style=getComputedStyle(el,'::backdrop')
     return [style.backgroundImage,style.backgroundColor]
    })
    assert.deepEqual(backdrop,['none','rgba(0, 0, 0, 0)'],'Opening a panel must not tint the photo')
    assert.deepEqual(await page.locator('.session-ring').boundingBox(),clock,'Opening a panel must not move the timer')
    // Near the right viewport edge, outside the panel and its shadow.
    assert.ok(before.equals(await page.screenshot({clip})), 'Photo pixels changed outside the panel')
    if (process.env.PREVIEW_DIR && ['雾落山林','雨夜'].includes(scene))
     await page.screenshot({path:process.env.PREVIEW_DIR+'/'+width+'-'+scene+'-'+trigger.slice(1)+'.png'})
    await page.keyboard.press('Escape')
    assert.ok(await page.locator(trigger).evaluate(el=>document.activeElement===el))
    await page.mouse.move(0,0)
   }
   console.log('PASS popovers',width,scene)
  }
  await page.close()
 }
} finally { await browser.close() }
