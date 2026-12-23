export async function createEngine(binary, text) {
  const {instance:{exports:wasm}}=await WebAssembly.instantiate(binary)
  wasm.__wasm_call_ctors()
  const ptr=wasm.blood_alloc(128,16)
  const state=new Uint8Array(wasm.memory.buffer,ptr,128)
  const levels=text.replaceAll('\r','').trim().split('\n\n').map(entry=>{
    const [name,hint,...rows]=entry.split('\n')
    const tiles=rows.join('')
    if(!name || !hint || rows.length!==9 || rows.some(r=>!/^#.{11}#$/.test(r))
      || rows[0]!=='#############' || rows[8]!==rows[0]
      || tiles.split('@').length!==2 || tiles.split('E').length!==2
      || tiles.split('!').length>2 || /[^#.@!*EkKbBuO~=+|iv>]/.test(tiles))
      throw Error(`Invalid level: ${name}`)
    return {name,hint,tiles}
  })
  function load(index) {
    state.set(new TextEncoder().encode(levels[index].tiles))
    wasm.chip_start(ptr,128,wasm.chip_seconds(index))
  }
  function step(command) { return wasm.chip_step(ptr,128,command) }
  return {state,levels,load,step}
}
