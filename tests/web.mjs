import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
const dir=process.argv[2]
const {createEngine}=await import(pathToFileURL(`${dir}/engine.mjs`))
const game=await createEngine(readFileSync(`${dir}/engine.wasm`),readFileSync(`${dir}/levels.txt`,'utf8'))
const routes=readFileSync(new URL('./solutions.txt',import.meta.url),'utf8').trim().split('\n')
assert.equal(game.levels.length,routes.length)
const sounds=JSON.parse(readFileSync(`${dir}/sounds.json`))
assert.equal(sounds.offsets.at(-1)*2,readFileSync(`${dir}/effects.pcm`).length)
for(let i=0;i<sounds.tracks;++i) assert(readFileSync(`${dir}/${i}.mp3`).length>10000)
for(const [index,path] of routes.entries()) {
  game.load(index)
  for(const key of path) {
    const dir='.URDL'.indexOf(key)
    assert(dir>=0)
    if(dir) assert(game.step(dir)<sounds.offsets.length)
    assert(game.step(0)<sounds.offsets.length)
  }
  assert.equal(game.registers[8],1,game.levels[index].name)
}
console.log(`WebAssembly: ${routes.length} levels solved`)
