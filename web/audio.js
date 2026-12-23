let ctx, fx, meta, song, player, requested, offset=0, playing=false
let effects=true, music=true, pendingCue=0, prime=true
let checkpoint, loadingMeta, loadingEffects
const active=new Set()

async function download(path) {
  const response=await fetch(path)
  if(!response.ok) throw Error(`${path}: HTTP ${response.status}`)
  return response
}

// A launch can race the network returning. Leave failed assets retryable on
// the next interaction; the effects download must not block the soundtrack.
function prepare() {
  if(!meta && !loadingMeta) {
    loadingMeta=download('sounds.json').then(r=>r.json()).then(data=>{
      meta=data
      sync()
    }).catch(console.warn).finally(()=>{loadingMeta=null})
  }
  if(!fx && !loadingEffects && effects) {
    loadingEffects=download('effects.pcm').then(r=>r.arrayBuffer()).then(raw=>{
      const samples=new Int16Array(raw)
      const buffer=new AudioBuffer({numberOfChannels:1,length:samples.length,sampleRate:48000})
      const channel=buffer.getChannelData(0)
      for(let i=0;i<samples.length;++i) channel[i]=samples[i]/32768
      fx=buffer
      sync()
    }).catch(console.warn).finally(()=>{loadingEffects=null})
  }
}
prepare()

function stopMusic() {
  if(!player) return
  offset=(ctx.currentTime-player.started)%player.buffer.duration
  player.stop()
  player=null
}

function dispose() {
  if(!ctx) return
  ctx.onstatechange=null
  stopMusic()
  for(const source of active) source.stop()
  active.clear()
  if(!song?.buffer) song=null
  if(ctx.state!=='closed') ctx.close().catch(console.warn)
  ctx=null
  checkpoint=null
  prime=true
}

// Run synchronously inside a trusted gesture, including touchend on iOS.
// WebKit can report "running" even though its clock stopped after interruption.
export function unlock() {
  if(document.hidden || (!music && !effects)) return
  const now=performance.now()
  if(ctx && (ctx.state==='closed' || ctx.state==='interrupted' ||
    (checkpoint && now-checkpoint.at>600 && ctx.currentTime===checkpoint.time))) dispose()
  if(!ctx) {
    ctx=new AudioContext()
    ctx.onstatechange=()=>{
      if(ctx?.state==='running') sync()
      else prime=true
    }
  }
  if(!checkpoint || checkpoint.time!==ctx.currentTime) checkpoint={time:ctx.currentTime,at:now}
  if(prime || ctx.state!=='running') {
    prime=false
    ctx.resume().then(sync).catch(console.warn)
    // Start a source during the gesture itself, before any fetch or decode.
    const pulse=ctx.createBufferSource()
    pulse.buffer=ctx.createBuffer(1,1,ctx.sampleRate)
    pulse.connect(ctx.destination)
    pulse.start()
  }
  prepare()
  sync()
}

export function restartAudio() {
  dispose()
  offset=0
  unlock()
  cue(3)
}

export function cue(id) {
  if(!effects || !id || document.hidden) return
  if(!fx || !meta || ctx?.state!=='running') {
    pendingCue=id
    return
  }
  pendingCue=0
  const source=ctx.createBufferSource()
  source.buffer=fx
  source.connect(ctx.destination)
  const start=meta.offsets[id-1]
  active.add(source)
  source.onended=()=>active.delete(source)
  source.start(0,start/48000,(meta.offsets[id]-start)/48000)
}

function sync() {
  if(!meta || !ctx) return
  const track=requested%meta.tracks
  const enabled=music && playing && !document.hidden
  if(player && (!enabled || song.track!==track)) stopMusic()
  if(ctx.state!=='running') return
  if(pendingCue && fx) cue(pendingCue)
  if(!enabled || player) return
  if(song?.track!==track) {
    const pending=song={track}
    const owner=ctx
    offset=0
    download(`${track}.mp3`).then(r=>r.arrayBuffer()).then(raw=>owner.decodeAudioData(raw))
      .then(buffer=>{ if(pending===song) { song.buffer=buffer; sync() } })
      .catch(error=>{ if(song===pending) song=null; console.warn(error) })
  } else if(song.buffer) {
    player=ctx.createBufferSource()
    player.loop=true
    player.buffer=song.buffer
    player.connect(ctx.destination)
    player.started=ctx.currentTime-offset
    player.start(0,offset)
  }
}

export function listen(index,enabled,prefs) {
  requested=index
  playing=enabled
  effects=prefs.effects
  music=prefs.music
  if(!effects || document.hidden) {
    pendingCue=0
    for(const source of active) source.stop()
  }
  if(document.hidden) prime=true
  sync()
}
