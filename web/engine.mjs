export async function createEngine(binary, text) {
  const {instance:{exports:wasm}}=await WebAssembly.instantiate(binary)
  wasm.__wasm_call_ctors()
  const ptr=wasm.blood_alloc(270,16)
  const state=new Uint8Array(wasm.memory.buffer,ptr,270)
  const levels=text.replaceAll('\r','').trim().split('\n\n').map(entry=>{
    const [name,hint,...rows]=entry.split('\n')
    const tiles=rows.join('')
    const width=rows[0]?.length, height=rows.length
    if(!name || !hint || height<9 || width<13 || width*height>255
      || rows.some(r=>r.length!==width || !r.startsWith('#') || !r.endsWith('#'))
      || rows[0]!=='#'.repeat(width) || rows[height-1]!==rows[0]
      || tiles.split('@').length!==2 || tiles.split('E').length!==2
      || tiles.split('!').length>2 || tiles.split('^').length>2
      || ![1,3].includes(tiles.split('p').length) || /[^#.@!*EkKbBuO~=+|iv>cXsAa%p^]/.test(tiles))
      throw Error(`Invalid level: ${name}`)
    return {name,hint,tiles,width,height}
  })
  function load(index) {
    state.fill(0)
    state.set(new TextEncoder().encode(levels[index].tiles))
    wasm.chip_start(ptr,state.length,wasm.chip_seconds(index),levels[index].width)
  }
  function step(command) { return wasm.chip_step(ptr,state.length,command) }
  const registers=state.subarray(255)
  return {state,registers,levels,load,step}
}
