// Shared by Qt Quick and Safari. OC1 identifies this immutable deck, its
// soundtrack choices and replay rules. Day numbers always refer to UTC.
var Challenges = (function() {
    function day() { return Math.floor(Date.now()/86400000) }
    function daily(date) { return 1+(date*73+41)%256 }
    const issued=new Set()
    function fresh(random,previous) {
        let seed=random() || 1
        while(issued.has(seed) || seed===previous) seed=seed===0xffffffff?1:seed+1
        issued.add(seed)
        return seed
    }
    function stats(saved) {
        return {stage:Number.isSafeInteger(saved?.stage) && saved.stage>0 ? saved.stage : 1,
                difficulty:[1,2,3,4,5].includes(saved?.difficulty)?saved.difficulty:2,
                lastSeed:saved?.lastSeed,
                date:saved?.date,scores:Array.isArray(saved?.scores)?saved.scores:[]}
    }
    function code(seed,commands,difficulty) {
        const packed=(commands||'').replace(/[URDL]\./g,p=>p[0].toLowerCase())
                                  .replace(/\.{2,}/g,p=>String(p.length))
        const id=difficulty?'OC2-'+difficulty+'-'+seed.toString(36).toUpperCase():'OC1-'+seed
        return id+(packed?':'+packed:'')
    }
    function parse(text) {
        if(text.length>4096) return null
        const match=/^(?:OC1-([1-9]\d{0,2})|OC2-([1-5])-([1-9A-Z][0-9A-Z]{0,6}))(?::([URDLurdl.0-9]+))?$/.exec(text.trim())
        if(!match) return null
        const difficulty=Number(match[2]||0)
        const seed=difficulty?parseInt(match[3],36):Number(match[1])
        if(seed>(difficulty?0xffffffff:256)) return null
        let replay=''
        for(const token of (match[4]||'').match(/\d+|./g)||[]) {
            if(/^\d/.test(token)) {
                if(token.length>3 || token[0]==='0') return null
                replay+='.'.repeat(Number(token))
            } else replay+=token===token.toUpperCase()?token:token.toUpperCase()+'.'
            if(replay.length>4000) return null
        }
        return {seed,difficulty,replay}
    }
    function start(mode,records,shared,date=day()) {
        const seed=mode==='daily'?daily(date):shared.seed
        const replay=shared?.replay||''
        return {seed,mode,date,difficulty:shared?.difficulty||0,stage:records.stage,replay,watching:!!replay,commands:''}
    }
    function title(run) {
        if(run.watching) return 'Replay'
        if(run.mode==='daily') return 'Daily'
        if(run.mode==='endless') return 'Endless '+run.stage
        return 'Practice'
    }
    function hint(tiles) {
        if(tiles.includes('F')) return 'Hourglasses open bars for six seconds.'
        if(tiles.includes('j')) return 'One ladder kit bridges one water tile.'
        if(tiles.includes('|')) return 'Push the crate onto the cross.'
        if(tiles.includes('%')) return 'Clear the far side before tiles collapse.'
        if(tiles.includes('q')) return 'Diamonds link. Re-enter to return.'
        if(tiles.includes('X')) return 'Carry coolant into the flame.'
        return 'Match key shapes and collect every chip.'
    }
    function record(run,command) {
        if(!run.watching) run.commands+='.URDL'[command]
    }
    // Play one recorded tick, including zero or more input events before it.
    function frame(run,step) {
        let n=run.replay.indexOf('.')+1 || run.replay.length
        n=Math.min(n,32)
        const batch=run.replay.slice(0,n)
        run.replay=run.replay.slice(n)
        for(const key of batch) if(step('.URDL'.indexOf(key))) break
    }
    function score(run) {
        const moves=run.commands.replace(/\./g,'').length
        return {moves,ticks:run.commands.length-moves}
    }
    function finish(run,records) {
        if(run.watching || run.mode==='practice') return records
        if(run.mode==='endless') return Object.assign({},records,{stage:Math.max(records.stage,run.stage+1)})
        const scores=records.date===run.date?records.scores.slice():[]
        scores.push(score(run))
        scores.sort((a,b)=>a.moves-b.moves || a.ticks-b.ticks)
        return Object.assign({},records,{date:run.date,scores:scores.slice(0,3)})
    }
    function result(s) { return s.moves+' moves · '+(s.ticks/8).toFixed(1)+'s' }
    return {day,daily,fresh,stats,code,parse,start,title,hint,record,frame,score,finish,result}
})()
