import {createEngine,parseLevel} from './engine.mjs'
import {cue,listen,unlock,restartAudio} from './audio.js'

const $=id=>document.getElementById(id)
const dialog=document.querySelector('dialog'), canvas=document.querySelector('canvas')
const context=canvas.getContext('2d'), pad=document.querySelector('.pad')
const palette={background:'#0b0401',foreground:'#edddc3',accent:'#537cbb',cyan:'#67afdf',
  yellow:'#f9e68a',blue:'#537cbb',bright_red:'#d79545',green:'#efcf84',orange:'#b88654'}

async function run() {
  const deck=window.Challenges
  const generator=window.Endless
  const {rooms}=deck.catalog
  const {state,registers:s,levels,load,step,verify}=await createEngine(...await Promise.all([
    fetch('engine.wasm').then(r=>r.arrayBuffer()),fetch('levels.txt').then(r=>r.text())
  ]))
  const prefs={cleared:0,music:true,effects:true}
  try { Object.assign(prefs,JSON.parse(localStorage.getItem('omachip'))) } catch {}
  prefs.cleared=Math.max(0,Math.min(levels.length,prefs.cleared|0))
  prefs.OC1=deck.stats(prefs.OC1)
  function save() {
    try { localStorage.setItem('omachip',JSON.stringify(prefs)) }
    catch { $('hint').textContent='Storage unavailable. Changes last for this session.' }
  }
  let index,total,room,run,started=false,panel='',held,repeat,swipe
  const pad2=n=>String(n).padStart(2,'0')
  const last=()=>!run && index===levels.length-1
  function audio() {
    listen(room.track??index,!document.hidden && (panel==='settings' || (!panel && !s[8])),prefs)
  }
  function paint() {
    window.draw(context,{tiles:String.fromCharCode(...state.subarray(0,room.tiles.length)),
      hero:s[0],bot:s[1],remaining:s[3],width:s[10],drone:s[12],fuse:s[16]},palette)
    $('chips').textContent=`${total-s[3]}/${total}`
    $('gold').textContent=`○ ${s[4]}`
    $('blue').textContent=`□ ${s[5]}`
    $('boots').classList.toggle('on',!!s[6])
    $('boots').hidden=/[jF]/.test(room.tiles) && !room.tiles.includes('u')
    $('coolant').hidden=!room.tiles.includes('c')
    $('coolant').textContent=`COOL ${s[11]}`
    $('kits').hidden=!room.tiles.includes('j')
    $('kits').textContent=`KIT ${s[15]}`
    $('fuse').hidden=!room.tiles.includes('F')
    $('fuse').textContent=`⧖ ${(s[16]/8).toFixed(1)}s`
    $('fuse').setAttribute('aria-label',`Fuse ${(s[16]/8).toFixed(1)} seconds`)
    $('clock').textContent=`${Math.floor(s[9]/60)}:${pad2(s[9]%60)}`
    $('clock').classList.toggle('low',s[9]<=15)
  }
  function reset(n,next=null) {
    stop()
    let candidate=levels[n]
    if(next) {
      const entry=next.difficulty?generator.build(next.seed,next.difficulty):rooms[next.seed-1]
      const hint=deck.hint(entry.rows.join(''))
      candidate={...entry,...parseLevel([deck.title(next),hint,...entry.rows])}
      if(next.difficulty && !verify(candidate,entry.route)) {
        show('generated')
        note('Room verification failed. Try a new seed.')
        return false
      }
    }
    index=n
    run=next
    room=candidate
    load(n,room)
    total=s[3]
    started=!!run?.watching
    $('name').textContent=room.name
    $('hint').textContent=run?`Par ${room.par} · ${room.hint}`:room.hint
    $('number').textContent=run?deck.code(run.seed,'',run.difficulty):pad2(n+1)
    paint()
    close()
    return true
  }
  function retry() {
    reset(index,run?{...run,watching:false,replay:'',commands:''}:null)
  }
  function play(mode,shared) {
    return reset(index,deck.start(mode,prefs.OC1,shared))
  }
  function generateRoom(difficulty) {
    const seed=deck.fresh(()=>crypto.getRandomValues(new Uint32Array(1))[0],prefs.OC1.lastSeed)
    if(play('endless',{seed,difficulty})) {
      Object.assign(prefs.OC1,{difficulty,lastSeed:seed})
      save()
    }
  }
  function advance(dir) {
    if(panel || s[8] || document.hidden) return
    if(run?.watching) {
      if(dir) return
      deck.frame(run,command)
      if(!run.replay && !s[8]) {
        retry()
        $('hint').textContent='Replay ended before the exit. Try the room yourself.'
      }
      return
    }
    if(dir) started=true
    if(started) command(dir)
  }
  function command(dir) {
    const oldTime=s[9],bot=s[1],drone=s[12],fuse=s[16]
    if(run) deck.record(run,dir)
    const event=step(dir)
    cue(event)
    if(event || oldTime!==s[9] || bot!==s[1] || drone!==s[12] || fuse!==s[16]) paint()
    if(s[8]) {
      if(s[8]===1) {
        if(run) prefs.OC1=deck.finish(run,prefs.OC1)
        else prefs.cleared=Math.max(prefs.cleared,index+1)
        save()
      }
      show('result')
    }
    return s[8]
  }
  function close() {
    panel=''
    dialog.close()
    audio()
  }
  function option(label,action,detail='',disabled=false) {
    const button=document.createElement('button')
    button.textContent=label
    button.disabled=disabled
    button.onclick=action
    const value=document.createElement('b')
    value.textContent=detail
    button.append(value)
    $('options').append(button)
    return value
  }
  function note(text) {
    const p=document.createElement('p')
    p.textContent=text
    $('options').append(p)
    return p
  }
  function challenges() {
    const today=deck.day()
    option('Daily challenge',()=>play('daily'),deck.code(deck.daily(today)))
    note(prefs.OC1.date===today?'Today’s best: '+prefs.OC1.scores.map(deck.result).join(' / '):
      'A new room at 00:00 UTC. Fewest moves wins; time breaks ties.')
    option('Endless',()=>show('endless'),`Stage ${prefs.OC1.stage}`)
    const field=document.createElement('input')
    field.placeholder='Seed or replay code'
    field.setAttribute('aria-label',field.placeholder)
    field.maxLength=4096
    field.autocapitalize='off'
    field.spellcheck=false
    $('options').append(field)
    const message=option('Play shared code',()=>{
      const shared=deck.parse(field.value)
      if(shared) play('practice',shared)
      else message.textContent='Invalid code'
    },'Practice')
    if(run) {
      function share(label,commands) {
        const code=deck.code(run.seed,commands,run.difficulty)
        const status=option(label,async()=>{
          field.value=code
          field.select()
          try { await navigator.clipboard.writeText(code); status.textContent='Copied' }
          catch { status.textContent='Select & copy' }
        })
      }
      share('Copy seed')
      if(s[8]===1 && !run.watching) share('Copy replay',run.commands)
    }
    option('Campaign levels',()=>show('levels'))
  }
  function endless() {
    const label=document.createElement('label')
    label.htmlFor='difficulty'
    label.textContent='Difficulty'
    const name=document.createElement('b')
    label.append(name)
    const slider=document.createElement('input')
    slider.id='difficulty'
    slider.type='range'
    slider.min=1
    slider.max=generator.levels.length
    slider.step=1
    slider.value=prefs.OC1.difficulty
    $('options').append(label,slider)
    const summary=note('')
    slider.oninput=()=>{
      const difficulty=Number(slider.value)
      name.textContent=generator.levels[difficulty-1].name
      summary.textContent=generator.describe(difficulty)
      slider.setAttribute('aria-valuetext',name.textContent)
    }
    slider.oninput()
    option('Generate new level',()=>generateRoom(Number(slider.value)))
    $('back').textContent='Back'
    $('back').onclick=()=>show('generated')
    slider.focus()
  }
  function show(mode) {
    stop()
    const previous=panel
    panel=mode
    const win=run?(run.watching?'Replay complete':'Challenge complete'):last()?'Campaign complete':'Circuit complete'
    const results=['',win,'Patrol collision','Lost in water','Time expired','Overheated']
    $('heading').textContent={pause:'Paused',levels:'Select level',generated:'Challenges',endless:'Endless',settings:'Settings',result:results[s[8]]}[mode]
    $('options').replaceChildren()
    const back=$('back')
    back.textContent=previous==='pause'||s[8]?'Back':'Resume'
    back.onclick=s[8]?()=>show('result'):previous==='pause' && mode!=='pause' ? ()=>show('pause') : close
    if(mode==='generated') challenges()
    else if(mode==='endless') endless()
    else if(mode==='levels') {
      option('Challenges',()=>show('generated'),'Daily / Endless')
      levels.forEach(({name},i)=>{
        if(i%10===0) note(`Circuit ${1+i/10}`)
        option(`${pad2(i+1)}  ${name}`,()=>reset(i),
          i>prefs.cleared?'Locked':!run && i===index?'Here':i<prefs.cleared?'Clear':'Open',i>prefs.cleared)
      })
    } else if(mode==='settings') {
      for(const [key,label] of [['effects','Sound effects'],['music','Music']]) {
        const value=option(label,()=>{
          prefs[key]=!prefs[key]
          value.textContent=prefs[key]?'ON':'OFF'
          save()
          audio()
          if(prefs[key]) unlock()
          if(key==='effects') cue(3)
        },prefs[key]?'ON':'OFF')
      }
      option('Restart audio',restartAudio)
    } else if(mode==='pause') {
      note('Swipe the board or hold a direction to move. Collect all the chips, then enter the arrow door.')
      option('Levels',()=>show('levels'))
      option('Challenges',()=>show('generated'))
      option('Settings',()=>show('settings'))
      option('Restart level',retry)
    } else if(run) {
      const won=s[8]===1
      if(won && !run.watching) note(deck.result(deck.score(run))+` · Par ${room.par}`)
      const next=won && run.mode==='endless'
      option('Challenges & sharing',()=>show('generated'))
      back.textContent=next?'Next stage':run.watching?'Play yourself':'Retry'
      back.onclick=next?()=>generateRoom(run.difficulty):retry
    } else {
      const won=s[8]===1
      back.textContent=won ? last()?'Choose level':'Next level' : 'Retry'
      back.onclick=()=>{
        if(won && last()) { reset(index); show('levels') }
        else reset(index+(won?1:0))
      }
    }
    if(!dialog.open) dialog.showModal()
    dialog.scrollTop=0
    audio()
  }
  dialog.oncancel=e=>{e.preventDefault(); if(panel!=='result') $('back').click()}
  $('title').onclick=$('levels').onclick=()=>show('levels')
  $('pause').onclick=()=>show('pause')
  $('retry').onclick=retry
  function stop() {
    clearTimeout(repeat)
    held?.classList.remove('pressed')
    held=swipe=null
  }
  function press(button) {
    stop()
    held=button
    button.classList.add('pressed')
    const move=()=>{
      if(held!==button) return
      advance(+button.dataset.dir)
      if(held) repeat=setTimeout(move,135)
    }
    advance(+button.dataset.dir)
    if(held) repeat=setTimeout(move,290)
  }
  pad.onpointerdown=e=>{
    if(!e.isPrimary || !e.target.dataset.dir) return
    e.preventDefault()
    pad.setPointerCapture(e.pointerId)
    press(e.target)
  }
  pad.onpointermove=e=>{
    if(!held || !pad.hasPointerCapture(e.pointerId)) return
    const next=document.elementFromPoint(e.clientX,e.clientY)
    if(next?.dataset.dir && next!==held) press(next)
  }
  pad.onclick=e=>{if(!e.detail && e.target.dataset.dir) advance(+e.target.dataset.dir)}
  canvas.onpointerdown=e=>{
    if(!e.isPrimary) return
    stop()
    canvas.setPointerCapture(e.pointerId)
    swipe=[e.clientX,e.clientY]
  }
  canvas.onpointermove=e=>{
    if(!swipe || !canvas.hasPointerCapture(e.pointerId)) return
    const dx=e.clientX-swipe[0],dy=e.clientY-swipe[1]
    if(Math.max(Math.abs(dx),Math.abs(dy))<18) return
    const dir=Math.abs(dx)>Math.abs(dy)?(dx>0?2:4):(dy>0?3:1)
    press(pad.querySelector(`[data-dir="${dir}"]`))
    if(held) swipe=[e.clientX,e.clientY]
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture']) window.addEventListener(event,stop)
  for(const event of ['pointerdown','pointerup','touchend','keydown','click']) {
    document.addEventListener(event,e=>{
      if(e.type==='pointerdown' && e.pointerType==='touch') return
      if(window.AudioContext) unlock()
    },{capture:true,passive:true})
  }
  const keys={arrowup:1,w:1,arrowright:2,d:2,arrowdown:3,s:3,arrowleft:4,a:4}
  window.onkeydown=e=>{
    if(e.metaKey || e.ctrlKey || e.altKey) return
    const key=e.key.toLowerCase()
    if(panel) {
      if(panel==='endless' && e.target.id==='difficulty' && key==='enter') {
        e.preventDefault()
        if(!e.repeat) generateRoom(Number(e.target.value))
      }
      if(e.target.tagName==='INPUT') return
      if(key===' ' && !e.repeat) { e.preventDefault(); $('back').click() }
      return
    }
    if(keys[key]) { e.preventDefault(); advance(keys[key]) }
    else if(!e.repeat) {
      if(key===' ' || key==='escape') { e.preventDefault(); show('pause') }
      if(key==='l') show('levels')
      if(key==='r') retry()
      if(key==='g') show('generated')
      if(key===',' || key==='f2') show('settings')
    }
  }
  function background() {
    stop()
    if(started && !panel) show('pause')
    audio()
  }
  document.onvisibilitychange=()=>document.hidden ? background() : audio()
  window.addEventListener('pagehide',()=>{background();listen(room.track??index,false,prefs)})
  window.addEventListener('pageshow',audio)
  reset(Math.min(levels.length-1,prefs.cleared))
  setInterval(()=>advance(0),125)
}
run().catch(error=>{
  console.error(error)
  $('name').textContent='Unable to load'
  $('hint').textContent='Check your connection and reload the game.'
})
