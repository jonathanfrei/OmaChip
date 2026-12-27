// Run with Playwright installed, e.g. NODE_PATH=... node tests/mobile.cjs URL
const {webkit,chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const url=process.argv[2]||'http://127.0.0.1:18472/'
const engine=process.env.CHROME ? chromium : webkit
async function check() {
  const browser=await engine.launch({executablePath:process.env.CHROME || process.env.WEBKIT})
  try {
    const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:750}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(['warning','error'].includes(m.type())) console.log(m.text().slice(0,200))})
    page.on('response',r=>{if(r.status()>=400) errors.push(`${r.url()} ${r.status()}`)})
    await page.addInitScript(()=>{
      window.audioChecks={effects:0,music:0}
      const start=AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start=function(...args) {
        const result=start.apply(this,args)
        if(this.buffer?.length>1) window.audioChecks[this.loop?'music':'effects']++
        return result
      }
    })
    page.setDefaultTimeout(6000)
    await page.goto(url)
    await page.waitForFunction(()=>document.querySelector('#name').textContent==='Cold Boot')
    for (const [width,height] of [[390,750],[320,548],[844,390],[667,320],[430,830],[375,630],[768,1024]]) {
      await page.setViewportSize({width,height})
      await page.waitForTimeout(100)
      const layout=await page.evaluate(()=>{
        const rect=sel=>document.querySelector(sel).getBoundingClientRect()
        return [innerWidth,innerHeight,document.body.scrollWidth,document.body.scrollHeight,
          Math.round(rect('#hint').bottom),Math.round(rect('nav').top),Math.round(rect('nav').bottom)]
      })
      console.log(width,height,layout.join(','))
      assert(layout[2]<=width && layout[3]<=height && layout[6]<=height)
      if(width<height) assert(layout[4]<=layout[5])
      assert.deepEqual(await page.locator('header button').evaluateAll(buttons=>
        buttons.map(button=>button.id)),['retry','levels','pause'])
      const pad=await page.locator('.pad').boundingBox()
      const retry=await page.locator('#retry').boundingBox()
      assert(retry.y+retry.height<pad.y && retry.width>=44 && retry.height>=44)
      if(width<height) assert(Math.abs(pad.x+pad.width/2-width/2)<2)
      if(process.env.SHOTS) await page.screenshot({path:`${process.env.SHOTS}/${width}.png`})
    }
    await page.setViewportSize({width:390,height:750})
    for(let i=0;i<3;i++) await page.tap('[data-dir="2"]')
    assert.equal(await page.textContent('#chips'),'1/4')
    await page.waitForFunction(()=>window.audioChecks.music && window.audioChecks.effects)
    await page.tap('#pause')
    await page.getByText('Settings',{exact:true}).tap()
    await page.tap('#options button:nth-child(2)')
    await page.tap('#back')
    assert.equal(await page.textContent('#heading'),'Paused')
    await page.tap('#back')
    await page.tap('#levels')
    assert.equal(await page.textContent('#heading'),'Select level')
    await page.tap('#back')
    await page.tap('#retry')
    assert.equal(await page.textContent('#chips'),'0/4')
    for(const move of fs.readFileSync(__dirname+'/solutions.txt','utf8').split('\n')[0])
      await page.tap(`[data-dir="${'.URDL'.indexOf(move)}"]`)
    assert.equal(await page.textContent('#heading'),'Circuit complete')
    await page.tap('#back')
    await page.reload()
    await page.waitForFunction(()=>document.querySelector('#name').textContent==='Key Exchange')
    await page.tap('#pause')
    await page.getByText('Settings',{exact:true}).tap()
    assert.equal(await page.textContent('#options button:nth-child(2) b'),'OFF')
    // Restore a save from the first campaign and verify the wider camera.
    await page.evaluate(()=>localStorage.setItem('omachip',JSON.stringify({cleared:19,music:true,effects:true})))
    await page.reload()
    await page.waitForFunction(()=>document.querySelector('#name').textContent==='Final Relay')
    assert.equal(await page.locator('#coolant').isVisible(),true)
    const before=await page.evaluate(()=>document.querySelector('canvas').toDataURL())
    for(let i=0;i<6;i++) await page.tap('[data-dir="2"]')
    assert.notEqual(await page.evaluate(()=>document.querySelector('canvas').toDataURL()),before)
    await page.tap('#levels')
    assert.equal(await page.locator('#options button').count(),31)
    await page.locator('#options').getByText('Heat Sink').tap()
    await page.waitForFunction(()=>document.querySelector('#name').textContent==='Heat Sink')
    assert.equal(await page.textContent('#clock'),'1:15')
    await page.evaluate(()=>localStorage.setItem('omachip',JSON.stringify({cleared:20})))
    await page.reload()
    await page.waitForFunction(()=>document.querySelector('#name').textContent==='Foldaway')
    assert(await page.locator('#kits').isVisible())
    for(let i=0;i<3;i++) await page.tap('[data-dir="2"]')
    assert.equal(await page.textContent('#kits'),'KIT 1')
    await page.tap('#levels')
    await page.getByText('Challenges',{exact:false}).first().tap()
    await page.getByText('Endless',{exact:false}).first().tap()
    assert.equal(await page.textContent('#number'),'OC1-1')
    const route=fs.readFileSync(__dirname+'/challenges.txt','utf8').split('\n')[0]
    await page.evaluate(path=>{
      for(const key of path) window.dispatchEvent(new KeyboardEvent('keydown',{key:'Arrow'+({U:'Up',R:'Right',D:'Down',L:'Left'})[key]}))
    },route)
    assert.equal(await page.textContent('#heading'),'Challenge complete')
    await page.getByText('Challenges & sharing').tap()
    await page.getByText('Copy replay').tap()
    const code=await page.locator('dialog input').inputValue()
    assert(code.startsWith('OC1-1:'))
    await page.getByText('Play shared code').tap()
    await page.waitForFunction(()=>document.querySelector('#heading').textContent==='Replay complete')
    await page.tap('#back')
    assert.equal(await page.textContent('#name'),'Practice')
    await page.tap('#pause')
    await page.getByText('Challenges',{exact:true}).tap()
    await page.getByText('Daily challenge',{exact:false}).tap()
    const daily=await page.textContent('#number')
    await page.tap('#retry')
    assert.equal(await page.textContent('#number'),daily)
    assert.deepEqual(await page.evaluate(()=>{
      const prefs=JSON.parse(localStorage.omachip)
      return [prefs.cleared,prefs.OC1.stage]
    }),[20,2])
    await page.evaluate(()=>localStorage.setItem('omachip',JSON.stringify({cleared:22})))
    await page.reload()
    await page.waitForFunction(()=>document.querySelector('#name').textContent==='Six Seconds')
    for(let i=0;i<3;i++) await page.tap('[data-dir="2"]')
    assert.match(await page.textContent('#fuse'),/[56]\.\ds/)
    await page.tap('#pause')
    const fuse=await page.textContent('#fuse')
    await page.waitForTimeout(300)
    assert.equal(await page.textContent('#fuse'),fuse)
    assert.deepEqual(errors,[])
    console.log('Touch, campaign, persistence, challenges and replay passed')
  } finally { await browser.close() }
}
check().catch(e=>{console.error(e);process.exitCode=1})
