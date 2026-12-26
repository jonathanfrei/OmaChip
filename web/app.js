import {createEngine} from './engine.mjs'
import {cue,listen,unlock,restartAudio} from './audio.js'

const $=id=>document.getElementById(id)
const dialog=document.querySelector('dialog'), canvas=document.querySelector('canvas')
const context=canvas.getContext('2d'), pad=document.querySelector('.pad')
const palette={background:'#0b0401',foreground:'#edddc3',accent:'#537cbb',cyan:'#67afdf',
  yellow:'#f9e68a',blue:'#537cbb',bright_red:'#d79545',green:'#efcf84',orange:'#b88654'}

async function run() {
  const {state,registers:s,levels,load,step}=await createEngine(...await Promise.all([
    fetch('engine.wasm').then(r=>r.arrayBuffer()),fetch('levels.txt').then(r=>r.text())
  ]))
  const prefs={cleared:0,music:true,effects:true}
  try { Object.assign(prefs,JSON.parse(localStorage.getItem('omachip'))) } catch {}
  prefs.cleared=Math.max(0,Math.min(levels.length,prefs.cleared|0))
  function save() {
    try { localStorage.setItem('omachip',JSON.stringify(prefs)) }
    catch { $('hint').textContent='Storage unavailable. Changes last for this session.' }
  }
  let index,total,started=false,panel='',held,repeat,swipe
  const pad2=n=>String(n).padStart(2,'0')
  const last=()=>index===levels.length-1
  function audio() {
    listen(index,!document.hidden && (panel==='settings' || (!panel && !s[8])),prefs)
  }
  function paint() {
    window.draw(context,{tiles:String.fromCharCode(...state.subarray(0,levels[index].tiles.length)),
      hero:s[0],bot:s[1],remaining:s[3],width:s[10],drone:s[12]},palette)
    $('chips').textContent=`${total-s[3]}/${total}`
    $('gold').textContent=`○ ${s[4]}`
    $('blue').textContent=`□ ${s[5]}`
    $('boots').classList.toggle('on',!!s[6])
    $('coolant').hidden=!levels[index].tiles.includes('c')
    $('coolant').textContent=`COOL ${s[11]}`
    $('clock').textContent=`${Math.floor(s[9]/60)}:${pad2(s[9]%60)}`
    $('clock').classList.toggle('low',s[9]<=15)
  }
  function reset(n) {
    stop()
    index=n
    load(n)
    total=s[3]
    started=false
    $('name').textContent=levels[n].name
    $('hint').textContent=levels[n].hint
    $('number').textContent=pad2(n+1)
    paint()
    close()
  }
  function advance(dir) {
    if(panel || s[8] || document.hidden) return
    if(dir) started=true
    if(!started) return
    const oldTime=s[9],bot=s[1],drone=s[12]
    const event=step(dir)
    cue(event)
    if(event || oldTime!==s[9] || bot!==s[1] || drone!==s[12]) paint()
    if(s[8]) {
      if(s[8]===1) {
        prefs.cleared=Math.max(prefs.cleared,index+1)
        save()
      }
      show('result')
    }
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
  function show(mode) {
    stop()
    const previous=panel
    panel=mode
    const results=['',last()?'Campaign complete':'Circuit complete','Patrol collision','Lost in water','Time expired','Overheated']
    $('heading').textContent={pause:'Paused',levels:'Select level',settings:'Settings',result:results[s[8]]}[mode]
    $('options').replaceChildren()
    const back=$('back')
    back.textContent=previous==='pause'?'Back':'Resume'
    back.onclick=previous==='pause' && mode!=='pause' ? ()=>show('pause') : close
    if(mode==='levels') {
      levels.forEach(({name},i)=>option(`${pad2(i+1)}  ${name}`,()=>reset(i),
        i>prefs.cleared?'Locked':i===index?'Here':i<prefs.cleared?'Clear':'Open',i>prefs.cleared))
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
      const help=document.createElement('p')
      help.textContent='Swipe the board or hold a direction to move. Collect all the chips, then enter the arrow door.'
      $('options').append(help)
      option('Levels',()=>show('levels'))
      option('Settings',()=>show('settings'))
      option('Restart level',()=>reset(index))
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
  $('retry').onclick=()=>reset(index)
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
      if(key===' ' && !e.repeat) { e.preventDefault(); $('back').click() }
      return
    }
    if(keys[key]) { e.preventDefault(); advance(keys[key]) }
    else if(!e.repeat) {
      if(key===' ' || key==='escape') { e.preventDefault(); show('pause') }
      if(key==='l') show('levels')
      if(key==='r') reset(index)
      if(key===',' || key==='f2') show('settings')
    }
  }
  function background() {
    stop()
    if(started && !panel) show('pause')
    audio()
  }
  document.onvisibilitychange=()=>document.hidden ? background() : audio()
  window.addEventListener('pagehide',()=>{background();listen(index,false,prefs)})
  window.addEventListener('pageshow',audio)
  reset(Math.min(levels.length-1,prefs.cleared))
  setInterval(()=>advance(0),125)
}
run().catch(error=>{
  console.error(error)
  $('name').textContent='Unable to load'
  $('hint').textContent='Check your connection and reload the game.'
})
