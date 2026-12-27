// Run via bin/generate. Nothing here is linked into either game.
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {parseLevel} from '../web/engine.mjs'
import {neighbours,solve,verifier} from './solve.mjs'

const bands=[
  {width:13,height:9,chips:3,seconds:65,target:42,allowed:'KB~Xq'},
  {width:15,height:11,chips:4,seconds:80,target:73,allowed:'KB~Xq|%'},
  {width:17,height:13,chips:5,seconds:90,target:108,allowed:'KB~Xqp|%F!'}
]
const tools={K:'k',B:'b','~':'j',X:'c'}

function random(seed) {
  let x=seed
  return n=>{
    x^=x<<13
    x^=x>>>17
    x^=x<<5
    return Math.floor((x>>>0)*n/4294967296)
  }
}

// Four connected mazes, joined in a clockwise or anticlockwise chain.
// Every link is a cut: a key vault, bridge, cooling duct, plate bay,
// cracked crossing, pad detour, sentry lane or fuse with two reset buttons.
function construct(rand,band,allowed) {
  const {width:w,height:h,chips}=bands[band]
  const map=Array(w*h).fill('#')
  const pick=list=>list[rand(list.length)]
  const mx=2*Math.floor(w/4),my=2*Math.floor(h/4)
  const rooms=[[],[],[],[]]
  for(let y=1;y<h;y+=2) for(let x=1;x<w;x+=2)
    rooms[y<my?(x<mx?0:1):(x<mx?3:2)].push(y*w+x)
  for(const cells of rooms) {
    function carve(i) {
      map[i]='.'
      for(;;) {
        const next=neighbours(i,w).map(j=>2*j-i).filter(j=>cells.includes(j)&&map[j]==='#')
        if(!next.length) break
        const j=pick(next)
        map[(i+j)/2]='.'
        carve(j)
      }
    }
    carve(pick(cells))
  }
  if(rand(2)) rooms.reverse()
  rooms.push(...rooms.splice(0,rand(4)))
  function place(cells,symbol) {
    const free=cells.filter(i=>map[i]==='.')
    if(!free.length) return false
    map[pick(free)]=symbol
    return true
  }
  const options=[...new Set(allowed)]
  const gates=[]
  for(let n=0;n<3;n++) {
    const from=rooms[n],to=rooms[n+1]
    const gate=n===2 && band===0 ? '.' : options.splice(rand(options.length),1)[0]
    if(!gate) return
    if(gate!=='.') gates.push(gate)
    if(gate==='q'||gate==='p') {
      if(!place(from,gate)||!place(to,gate)) return
      continue
    }
    const seams=[]
    for(const i of from) for(const j of neighbours(i,w)) if(to.includes(2*j-i)) seams.push([i,j,2*j-i])
    const [a,door,b]=pick(seams)
    map[door]=gate
    if(gate==='!') {
      // A three-cell patrol across the seam. Keep its ends clear of the
      // perimeter and the central junction, with a safe approach on both sides.
      const stride=Math.abs(a-door)===1?w:1
      const center=stride===1?door%w:Math.floor(door/w)
      if(center<3 || center>(stride===1?w:h)-4 || Math.abs(center-(stride===1?mx:my))<3) return
      map[door-stride]=map[door+stride]='.'
      map[door]=stride===1?'!':'^'
    } else if(gate==='F') {
      if(map[a]!=='.'||map[b]!=='.') return
      // Leave room for a dash. The cell behind each bank must lead to it.
      for(const i of [a,b]) {
        const choices=neighbours(i,w).filter(j=>map[j]==='.' && j!==door)
        if(!place(choices,'f')) return
      }
    } else if(gate==='|') {
      // A straight three-square siding: approach, crate, pressure plate.
      const bays=[]
      for(const i of from) for(const j of neighbours(i,w))
        if(from.includes(2*j-i) && [i,j,2*j-i].every(k=>map[k]==='.')) bays.push([j,2*j-i])
      if(!bays.length) return
      const [crate,plate]=pick(bays)
      map[crate]='O'
      map[plate]='+'
    } else if(tools[gate]) {
      // Hard rooms sometimes need supplies carried over several boundaries.
      const source=band===2 ? rooms[rand(n+1)] : from
      if(!place(source,tools[gate])) return
    }
  }
  if(!place(rooms[0],'@') || !place(rooms[3],'E')) return
  for(let i=0;i<chips;i++) if(!place(rooms[i%4],'*')) return
  const rows=Array.from({length:h},(_,y)=>map.slice(y*w,y*w+w).join(''))
  return {rows,gates}
}

function score(game,room,route,gates,target) {
  game.load(0,room)
  const {state,registers:r}=game
  let turns=0,choices=0,risk=0,switches=0,lastTool=''
  const used=new Set()
  for(let i=0;i<route.length;i++) {
    const d='.URDL'.indexOf(route[i])
    if(!d) { game.step(0); continue }
    if(i && route[i]!==route[i-1]) turns++
    const adjacent=neighbours(r[0],room.width).map(j=>String.fromCharCode(state[j]))
    if(adjacent.filter(t=>t!=='#').length>=3) {
      choices++
      if(adjacent.some(t=>'XO~%F'.includes(t))) risk++
    }
    const tile=adjacent[d-1]
    used.add(tile)
    if(tools[tile] && lastTool!==tile) { switches++; lastTool=tile }
    game.step(d)
    game.step(0)
    if('!^'.includes(room.tiles[r[0]])) used.add('!')
  }
  if(r[8]!==1 || gates.some(t=>!used.has(t))) return
  const slack=room.seconds*8-route.length
  if(slack<route.length*3 || route.length<target*.72 || turns<8) return
  return turns+choices-risk+switches*3+used.size-Math.abs(route.length-target)*2
}

export function generate(game,seed,band,allowed=bands[band]?.allowed) {
  if(!Number.isInteger(band) || !bands[band] || !Number.isInteger(seed)||seed<1 || seed>0xffffffff ||
     [...allowed].some(t=>!bands[band].allowed.includes(t))) throw Error('Invalid generator inputs')
  const rand=random(Math.imul(seed,0x9e3779b1))
  const {seconds,target}=bands[band]
  let best
  for(let i=0;i<48 && (i<10 || !best);i++) {
    const candidate=construct(rand,band,allowed)
    if(!candidate) continue
    const {rows,gates}=candidate
    const room={...parseLevel(['Candidate','Hint',...rows]),seconds}
    const count=t=>room.tiles.split(t).length-1
    if(Object.entries(tools).some(([door,item])=>count(door)>count(item))) continue
    const route=solve(game,room,12000)
    if(!route) continue
    const quality=score(game,room,route,gates,target)
    if(quality!==undefined && (!best || quality>best.quality))
      best={quality,route,room:{seed,band,seconds,track:seed%30,par:route.length,rows}}
  }
  if(!best) throw Error(`No verified candidate for seed ${seed}`)
  return best
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const game=await verifier()
  if(process.argv.length>2) {
    const [seed,band,allowed]=process.argv.slice(2)
    console.log(JSON.stringify(generate(game,Number(seed),Number(band),allowed),null,2))
  } else {
    const rooms=[],routes=[],seen=new Set()
    for(let seed=1;seed<=256;seed++) {
      const {room,route}=generate(game,seed,seed<=32?0:seed<=96?1:2)
      const key=room.rows.join('')
      if(seen.has(key)) throw Error(`Duplicate seed ${seed}`)
      seen.add(key)
      routes.push(route)
      rooms.push(JSON.stringify(room))
    }
    writeFileSync('src/challenges.json',`{"version":1,"rooms":[\n${rooms.join(',\n')}\n]}\n`)
    writeFileSync('tests/challenges.txt',routes.join('\n')+'\n')
  }
}
