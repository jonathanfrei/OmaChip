const {webkit,chromium}=require('playwright')
const assert=require('node:assert/strict')
const engine=process.env.CHROME ? chromium : webkit
const url=process.argv[2]||'http://127.0.0.1:18472/'

async function launch(storageState,failDownload=false) {
  const browser=await engine.launch({executablePath:process.env.CHROME || process.env.WEBKIT})
  try {
    const page=await browser.newPage({isMobile:true,hasTouch:true,storageState})
    const errors=[]
    page.setDefaultTimeout(8000)
    page.on('pageerror',error=>errors.push(error.message))
    await page.addInitScript(()=>{
      window.clips={music:0,effects:0}
      const start=AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start=function(...args) {
        const result=start.apply(this,args)
        if(this.buffer.length>1) {
          window.audio=this.context
          const key=this.loop?'music':'effects'
          window.clips[key]++
          if(this.loop) {
            window.meter=this.context.createAnalyser()
            this.connect(window.meter)
          }
        }
        return result
      }
    })
    let failed=false
    if(failDownload) {
      await page.route('**/sounds.json',route=>{
        if(failed) return route.continue()
        failed=true
        return route.abort()
      })
    }
    await page.goto(url)
    await page.waitForFunction(name=>document.querySelector('#name').textContent===name,
      storageState?'Downlink':'Cold Boot')
    if(!storageState) {
      await page.evaluate(()=>localStorage.setItem('omachip',JSON.stringify({cleared:5,music:true,effects:true})))
      await page.tap('[data-dir="2"]')
      await page.waitForFunction(()=>window.clips.music && window.clips.effects)
      return await page.context().storageState()
    }
    const tap=()=>page.tap('[data-dir="3"]')
    const playing=()=>page.waitForFunction(()=>{
      if(window.audio?.state!=='running' || !window.meter || !window.clips.effects) return false
      const data=new Float32Array(window.meter.fftSize)
      window.meter.getFloatTimeDomainData(data)
      return data.some(n=>Math.abs(n)>.001)
    })
    await tap()
    await playing()
    if(failDownload) assert(failed)
    await page.evaluate(()=>window.audio.suspend())
    await tap()
    await playing()
    await page.evaluate(()=>window.audio.close())
    await tap()
    await playing()
    await page.tap('#pause')
    await page.getByText('Settings',{exact:true}).tap()
    await page.getByText('Restart audio').tap()
    await page.waitForFunction(()=>window.clips.music>=3)
    await playing()
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.omachip).cleared),5)
    assert.deepEqual(errors,[])
    console.log('Passed: fresh process, restored level, audio signal, suspend, close and manual restart',
      failDownload?'with failed initial download':'')
  } finally { await browser.close() }
}

launch().then(async state=>{
  await launch(state)
  await launch(state,true)
}).catch(error=>{console.error(error);process.exitCode=1})
