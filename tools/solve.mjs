// Offline only. All legal moves, forced motion, hazards and clocks run in Blood.
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {createEngine} from '../web/engine.mjs'

export async function verifier() {
  return createEngine(readFileSync(new URL('../build/verify.wasm',import.meta.url)),
                      readFileSync(new URL('../src/levels.txt',import.meta.url),'utf8'))
}

export function neighbours(i,w) { return [i-w,i+1,i+w,i-1] }

// Reverse distances with every barrier unlocked and both pad pairs active.
// A winning walk must visit each remaining chip on its way to the exit.
// Take the maximum of these lower bounds; adding them would double-count.
function estimate({tiles,width}) {
  if(tiles.length===117 || /[iv>]/.test(tiles)) return ()=>0 // BFS
  const incoming=Array.from(tiles,()=>[])
  const chips=[]
  for(let i=0;i<tiles.length;i++) {
    if(tiles[i]==='#') continue
    if(tiles[i]==='*') chips.push(i)
    for(let j of neighbours(i,width)) {
      const t=tiles[j]
      if(t==='#') continue
      if(t==='p'||t==='q') j=tiles.indexOf(t)===j?tiles.lastIndexOf(t):tiles.indexOf(t)
      incoming[j].push(i)
    }
  }
  function distances(target) {
    const dist=Array(tiles.length).fill(Infinity),queue=[target]
    dist[target]=0
    for(const j of queue) for(const i of incoming[j]) if(dist[i]===Infinity) {
      dist[i]=dist[j]+1
      queue.push(i)
    }
    return dist
  }
  const exit=distances(tiles.indexOf('E')),toChip=chips.map(distances)
  return state=>{
    const pos=state[255]
    let bound=Math.max(exit[pos],state[258]+1)
    for(let k=0;k<chips.length;k++) if(state[chips[k]]===42)
      bound=Math.max(bound,toChip[k][pos]+exit[chips[k]])
    return bound
  }
}

export function solve(game,room,limit=100000) {
  game.load(0,room)
  const {state,registers:r,step}=game
  const patrol=!!(r[1] || r[12])
  const horizon=r[9]*8
  const heuristic=estimate(room)
  const queues=Array.from({length:horizon+1},()=>[])
  const seen=new Map()
  function enqueue(route) {
    const cost=route.length
    const rank=cost+(r[8]===1 ? 0 : heuristic(state))
    if(rank>horizon) return
    // Earlier arrival dominates at the same actor positions and patrol phase.
    // Keep the real clock in the queued state for timeouts.
    const copy=Buffer.from(state)
    copy[264]=0
    copy[269]=patrol?r[14]%4:0
    const key=copy.toString('latin1')
    if(seen.get(key)<=cost) return
    seen.set(key,cost)
    copy[264]=r[9]
    copy[269]=r[14]
    queues[rank].push({copy,route})
  }
  enqueue('')
  for(const queue of queues) for(let i=0;i<queue.length;i++) {
    const {copy,route}=queue[i]
    if(copy[263]===1) return route
    if(seen.size>limit) return null
    // Waiting cannot help a static room (fuses only get shorter).
    for(let d=patrol||copy[262]?0:1;d<=(copy[262]?0:4);d++) {
      state.set(copy)
      if(d && step(d)===2) continue
      step(0)
      if(r[8]<=1) enqueue(route+'.URDL'[d])
    }
    queue[i]=null
  }
  return null
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const game=await verifier()
  for(const arg of process.argv.slice(2)) {
    const room=game.levels[Number(arg)-1]
    game.load(Number(arg)-1)
    const route=solve(game,{...room,seconds:game.registers[9]},400000)
    console.log(room.name,route?.length,route)
  }
}
