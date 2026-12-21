import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']})
const host=process.env.FOCUS_URL || 'http://127.0.0.1:8008/pages/focus/'
try {
 for (const [width,height] of [[320,640],[390,755],[430,320],[1440,900]]) {
  const page=await browser.newPage({viewport:{width,height}})
  const errors=[]; page.on('pageerror', e=>errors.push(e.message))
  await page.goto(host); await page.evaluate(()=>document.fonts.ready)
  await page.locator('#scenery').click()
  await page.getByRole('button',{name:'雾落山林',exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('#scenery-name').textContent==='雾落山林')
  await page.waitForFunction(()=>document.querySelector('#landscape').complete)
  const layout=await page.evaluate(()=>{
   const ring=document.querySelector('.session-ring').getBoundingClientRect()
   const d=document.querySelector('#time').getBoundingClientRect()
   const clock=document.querySelector('.clock').getBoundingClientRect()
   const header=document.querySelector('header').getBoundingClientRect()
   const footer=document.querySelector('footer').getBoundingClientRect()
   return {ratio:d.width/ring.width, headerGap:clock.top-header.bottom,footerGap:footer.top-clock.bottom,noScroll:document.documentElement.scrollWidth===innerWidth}
  })
  assert.ok(layout.ratio<.8 && layout.headerGap>=0 && layout.footerGap>=0 && layout.noScroll,JSON.stringify(layout))
  if(process.env.PREVIEW_DIR && width===390) await page.screenshot({path:process.env.PREVIEW_DIR+'/Focus-手机-计时.png'})
  await page.locator('#today-button').click()
  await page.getByText('还没有待办',{exact:true}).waitFor()
  assert.deepEqual(await page.locator('#today-panel').evaluate(el=>{
    const style=getComputedStyle(el), backdrop=getComputedStyle(el,'::backdrop');
    return [style.backgroundColor !== 'rgba(0, 0, 0, 0)', style.borderTopWidth, backdrop.backgroundColor, backdrop.backgroundImage]
  }),[true,'1px','rgba(0, 0, 0, 0)','none'])
  const geometry=await page.locator('#today-form').evaluate(el=>{const [a,b]=el.children;const r=a.getBoundingClientRect(),s=b.getBoundingClientRect();return [r.y===s.y,s.width>=44,s.height>=43.9,getComputedStyle(b).whiteSpace]})
  assert.deepEqual(geometry,[true,true,true,'nowrap'])
  const input=page.locator('#today-input'); await input.fill('读十页书')
  await page.getByRole('button',{name:'添加',exact:true}).click()
  await input.fill('整理今天的笔记')
  await page.getByRole('button',{name:'添加',exact:true}).click()
  await page.getByRole('checkbox',{name:'读十页书'}).check()
  if(process.env.PREVIEW_DIR && width===390) await page.screenshot({path:process.env.PREVIEW_DIR+'/Focus-手机-待办.png'})
  await page.keyboard.press('Escape')
  await page.reload(); await page.locator('#today-button').click()
  assert.equal(await page.getByRole('checkbox',{name:'读十页书'}).isChecked(),true)
  await page.getByRole('button',{name:'删除 读十页书'}).click()
  assert.equal(await page.getByRole('checkbox',{name:'读十页书'}).count(),0)
  if(width===390){
   await page.keyboard.press('Escape')
   const white=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=64;let g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,64,64);return c.toDataURL('image/png').split(',')[1]})
   await page.locator('#scenery').click()
   await page.locator('#photo-file').setInputFiles({name:'White.png',mimeType:'image/png',buffer:Buffer.from(white,'base64')})
   await page.waitForFunction(()=>document.querySelector('#landscape').src.startsWith('blob:')&&document.querySelector('#landscape').complete)
   const ink=()=>page.locator('#time').evaluate(el=>getComputedStyle(el).getPropertyValue('--ink').trim())
   await page.waitForFunction(()=>parseInt(getComputedStyle(document.querySelector('#time')).getPropertyValue('--ink').trim().slice(1,3),16)<90)
   if(!(await page.locator('#panel').isVisible()))await page.locator('#scenery').click()
   await page.getByText('Clock appearance',{exact:true}).click()
   await page.locator('#color').fill('#ffffff')
   await page.waitForFunction(()=>getComputedStyle(document.querySelector('#time')).getPropertyValue('--ink').trim()==='#ffffff')
   assert.notEqual(await page.locator('#time').evaluate(el=>getComputedStyle(el).getPropertyValue('--scrim').trim()),'transparent',await ink())
  }
  if(width===390||width===1440) {
   if(await page.locator('dialog[open]').count()) await page.keyboard.press('Escape')
   const clockBg=await page.locator('.clock').evaluate(el=>getComputedStyle(el).backgroundColor)
   assert.equal(clockBg,'rgba(0, 0, 0, 0)')
   await page.locator('#music-button').click()
   assert.equal(await page.locator('#new-list').getAttribute('open'),null)
   await page.locator('#new-list summary').click()
   await page.getByRole('button',{name:'导入本地音乐',exact:true}).waitFor()
   await page.locator('#new-list summary').click()
   await page.mouse.click(8,8)
   assert.equal(await page.locator('#music').isVisible(),false)
   assert.equal(await page.evaluate(()=>document.activeElement?.id),'music-button')
   await page.locator('#settings').click()
   await page.locator('#preferences input[name=focus]').fill('30')
   await page.getByRole('button',{name:'保存',exact:true}).click()
   await page.waitForFunction(()=>document.querySelector('#time').textContent==='30:00')
   const sound=page.locator('#sound')
   const before=await sound.getAttribute('aria-pressed'); await sound.click()
   assert.notEqual(await sound.getAttribute('aria-pressed'),before)
   await page.locator("#expand").click();
   await page.waitForFunction(()=>document.querySelector("#expand").getAttribute("aria-label")==="Exit fullscreen");
   await page.locator("#expand").click();
   await page.waitForFunction(()=>document.querySelector("#expand").getAttribute("aria-label")==="Enter fullscreen");
   await page.locator('#today-button').click()
   assert.equal(await page.evaluate(()=>document.activeElement?.id),'today-close')
   await page.mouse.click(8,8)
   assert.equal(await page.locator('#today-panel').isVisible(),false)
  }
  assert.deepEqual(errors,[])
  console.log('PASS',width,height,layout)
  await page.close()
 }
} finally { await browser.close() }
