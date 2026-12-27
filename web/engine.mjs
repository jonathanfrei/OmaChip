export async function createEngine(binary, text) {
  const {instance:{exports:wasm}}=await WebAssembly.instantiate(binary)
  wasm.__wasm_call_ctors()
  const ptr=wasm.blood_alloc(272,16)
  const state=new Uint8Array(wasm.memory.buffer,ptr,272)
  const levels=text.replaceAll('\r','').trim().split('\n\n').map(entry=>parseLevel(entry.split('\n')))
  function load(index,room=levels[index]) {
    state.fill(0)
    state.set(new TextEncoder().encode(room.tiles))
    wasm.chip_start(ptr,state.length,room.seconds ?? wasm.chip_seconds(index),room.width)
  }
  function step(command) { return wasm.chip_step(ptr,state.length,command) }
  const registers=state.subarray(255)
  // A proof must win on the final move under the real clock. Preserve the
  // paused game even if a candidate fails verification.
  function verify(room,route) {
    const saved=state.slice()
    try {
      load(0,room)
      for(const key of route) {
        const dir='.URDL'.indexOf(key)
        if(dir<1 || registers[8]) return false
        step(dir)
        step(0)
      }
      return registers[8]===1
    } finally { state.set(saved) }
  }
  return {state,registers,levels,load,step,verify}
}

export function parseLevel([name,hint,...rows]) {
  const tiles=rows.join('')
  const width=rows[0]?.length, height=rows.length
  if(!name || !hint || height<9 || width<13 || height>15 || width>17
    || rows.some(r=>r.length!==width || !r.startsWith('#') || !r.endsWith('#'))
    || rows[0]!=='#'.repeat(width) || rows[height-1]!==rows[0]
    || tiles.split('@').length!==2 || tiles.split('E').length!==2
    || tiles.split('!').length>2 || tiles.split('^').length>2
    || ['p','q'].some(p=>![1,3].includes(tiles.split(p).length))
    || /[^#.@!*EkKbBuO~=+|iv>cXsAa%p^qjfF]/.test(tiles))
    throw Error(`Invalid level: ${name}`)
  return {name,hint,tiles,width,height}
}
