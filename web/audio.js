// Safari requires the audio context to be resumed directly from a user gesture.
let ctx, fx, meta, song, player, requested, offset=0, playing=false
let effects=true, music=true
const active=new Set()
const files=Promise.all([
  fetch('sounds.json').then(r=>r.json()),
  fetch('effects.pcm').then(r=>r.arrayBuffer())
]).catch(()=>null)

export function unlock() {
  if(!ctx) {
    ctx=new AudioContext()
    files.then(data=>{
      if(!data) return
      meta=data[0]
      const samples=new Int16Array(data[1])
      fx=ctx.createBuffer(1,samples.length,48000)
      const channel=fx.getChannelData(0)
      for(let i=0;i<samples.length;++i) channel[i]=samples[i]/32768
      sync()
    })
  }
  if(ctx.state!=='running') ctx.resume().catch(console.warn)
}

export function cue(id) {
  if(!fx || !effects || !id) return
  const source=ctx.createBufferSource()
  source.buffer=fx
  source.connect(ctx.destination)
  const start=meta.offsets[id-1]
  active.add(source)
  source.onended=()=>active.delete(source)
  source.start(0,start/48000,(meta.offsets[id]-start)/48000)
}

function sync() {
  if(!meta) return
  const track=requested%meta.tracks
  const enabled=music && playing
  if(player && (!enabled || song.track!==track)) {
    offset=(ctx.currentTime-player.started)%player.buffer.duration
    player.stop()
    player=null
  }
  if(!enabled || player) return
  if(song?.track!==track) {
    const pending=song={track}
    offset=0
    fetch(`${track}.mp3`).then(r=>r.arrayBuffer()).then(raw=>ctx.decodeAudioData(raw))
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
  if(!effects || document.hidden) for(const source of active) source.stop()
  sync()
}
