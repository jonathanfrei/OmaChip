import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
import {runInNewContext} from 'node:vm'
import {generate} from '../tools/generate.mjs'
import {solve} from '../tools/solve.mjs'
const dir=process.argv[2]
const {createEngine,parseLevel}=await import(pathToFileURL(`${dir}/engine.mjs`))
const game=await createEngine(readFileSync(`${dir}/engine.wasm`),readFileSync(`${dir}/levels.txt`,'utf8'))
const routes=readFileSync(new URL('./solutions.txt',import.meta.url),'utf8').trim().split('\n')
assert.equal(game.levels.length,routes.length)
assert.equal(routes.length,30)
const sounds=JSON.parse(readFileSync(`${dir}/sounds.json`))
assert.equal(sounds.tracks,routes.length)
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
const deck=runInNewContext(readFileSync(`${dir}/Challenges.js`,'utf8')+'\nChallenges')
const catalog=structuredClone(deck.catalog)
const solutions=readFileSync(new URL('./challenges.txt',import.meta.url),'utf8').trim().split('\n')
assert.equal(catalog.version,1)
assert.equal(catalog.rooms.length,256)
assert.equal(solutions.length,256)
assert.equal(new Set(catalog.rooms.map(r=>r.rows.join(''))).size,256)
assert.equal(new Set(Array.from({length:256},(_,i)=>deck.daily(20000+i))).size,256)
assert.equal(deck.fresh(()=>123,123),124)
assert.equal(deck.fresh(()=>123,123),125)
for(const bad of ['OC2-1','OC2-0-1','OC2-6-1','OC2-2-0','OC2-4-ZZZZZZZ','OC1-0','OC1-257','OC1-1:','OC1-1:x','OC1-2:99999999','OC1-2:u0'])
  assert.equal(deck.parse(bad),null)
for(const commands of ['R..U........D.L.','LRU.....DDU.','...R...'])
  assert.equal(deck.parse(deck.code(34,commands)).replay,commands)
const daily=deck.start('daily',deck.stats(),null,21000)
daily.commands='RR..U'
const records=deck.finish(daily,deck.stats())
assert.equal(records.scores[0].moves,3)
assert.equal(records.scores[0].ticks,2)
assert.equal(deck.finish(deck.start('endless',records,{seed:1000,difficulty:2}),records).stage,2)
assert.equal(deck.finish(deck.start('practice',records,{seed:1}),records),records)
assert.equal(deck.finish(deck.start('daily',records,null,21001),records).scores.length,1)
for(const [i,entry] of catalog.rooms.entries()) {
  const {seed,band,track,par,seconds,rows}=entry
  assert.equal(seed,i+1)
  assert.equal(band,seed<=32?0:seed<=96?1:2)
  assert(track>=0 && track<sounds.tracks)
  const room={...parseLevel(['Challenge','Hint',...rows]),seconds}
  const route=solutions[i]
  assert.equal(par,route.length)
  const replay=deck.parse(deck.code(seed,route.split('').map(d=>d==='.'?'.':d+'.').join('')))
  game.load(0,room)
  while(replay.replay) deck.frame(replay,d=>{
    assert(game.step(d)<sounds.offsets.length)
    return game.registers[8]
  })
  assert.equal(game.registers[8],1,`Seed ${seed}`)
  const generated=generate(game,seed,band)
  assert.deepEqual(generated.room,entry)
  assert.equal(generated.route,route)
}
const locked=generate(game,1,0,'KB').room
assert(!/[X~q]/.test(locked.rows.join('')))
const impossible={...parseLevel(['Locked','Hint',...locked.rows]),seconds:60}
impossible.tiles=impossible.tiles.replace('k','.')
assert.equal(solve(game,impossible),null)
assert.throws(()=>parseLevel(['Invalid','Hint',...locked.rows.map(row=>row.replace('k','q'))]))
console.log(`Regenerated and replayed ${solutions.length} challenges`)

const endless=runInNewContext(readFileSync(`${dir}/Endless.js`,'utf8')+'\nEndless')
const maps=new Set()
game.load(0)
game.step(2)
const before=game.state.slice()
for(let difficulty=1;difficulty<=5;difficulty++) {
  for(let i=0;i<200;i++) {
    const seed=i===0?0xffffffff:i*21474835
    const entry=endless.build(seed,difficulty)
    const room={...parseLevel(['Endless','Hint',...entry.rows]),seconds:entry.seconds}
    assert.equal(room.tiles.split('*').length-1,difficulty+1)
    assert.equal(room.tiles.split(/[KBX~%]/).length-1,difficulty)
    assert(game.verify(room,entry.route))
    assert(!game.verify(room,entry.route.slice(0,-1)))
    assert.deepEqual(game.state,before)
    const shared=deck.parse(deck.code(seed,'U..R.D',difficulty))
    assert.equal(shared.replay,'U..R.D')
    assert.equal(shared.seed,seed)
    assert.equal(shared.difficulty,difficulty)
    assert.deepEqual(endless.build(shared.seed,shared.difficulty),entry)
    maps.add(room.tiles)
  }
}
assert.equal(maps.size,1000)
const expert=endless.build(0xffffffff,5)
assert.equal(expert.track,21)
assert.equal(expert.par,116)
console.log(`Verified ${maps.size} on-demand levels across 5 difficulties`)
