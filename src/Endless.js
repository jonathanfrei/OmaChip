// OC2: deterministic, constructive generation for Qt Quick and the browser.
// Keep this version stable: a shared code contains only difficulty and seed.
var Endless = (function() {
    const levels=[
        {name:'Easy',   width:13,height:9, seconds:75, gates:'KB'},
        {name:'Normal', width:13,height:11,seconds:80, gates:'KB~X'},
        {name:'Tricky', width:15,height:11,seconds:85, gates:'KB~X'},
        {name:'Hard',   width:17,height:13,seconds:90, gates:'KB~X'},
        {name:'Expert', width:17,height:15,seconds:90, gates:'KB~X%'}
    ]
    const pickups={K:'k',B:'b','~':'j',X:'c'}

    function build(seed,difficulty) {
        const level=levels[difficulty-1]
        if(!level || !Number.isInteger(seed) || seed<1 || seed>0xffffffff)
            throw Error('Invalid Endless seed or difficulty')
        let x=Math.imul(seed,0x9e3779b1)
        function rand(n) {
            x^=x<<13
            x^=x>>>17
            x^=x<<5
            return Math.floor((x>>>0)*n/4294967296)
        }
        function take(list) { return list.splice(rand(list.length),1)[0] }
        const w=level.width,h=level.height
        const tiles=Array(w*h).fill('#')
        const directions=[-w,1,w,-1]
        const nodes=[]
        for(let y=1;y<h;y+=2) for(let col=1;col<w;col+=2) nodes.push(y*w+col)

        // Grow a spanning tree. Each odd-coordinate junction is a node;
        // the intervening tile is a corridor or a gate. No gate has a bypass.
        const edges=tiles.map(()=>[])
        const frontier=[]
        function add(i) {
            tiles[i]='.'
            for(const d of directions) {
                const j=i+2*d
                if(nodes.includes(j) && tiles[j]==='#') frontier.push([i,j])
            }
        }
        add(nodes[rand(nodes.length)])
        while(frontier.length) {
            const pair=take(frontier),i=pair[0],j=pair[1]
            if(tiles[j]!=='#') continue
            edges[i].push(j)
            edges[j].push(i)
            tiles[(i+j)/2]='.'
            add(j)
        }

        // Two breadth-first walks find the longest path through the tree.
        function farthest(root) {
            const queue=[root],parent=[]
            for(let k=0;k<queue.length;k++) {
                const i=queue[k]
                for(const j of edges[i]) if(j!==parent[i]) {
                    parent[j]=i
                    queue.push(j)
                }
            }
            const path=[]
            for(let i=queue[queue.length-1];i!==undefined;i=parent[i]) path.push(i)
            return path
        }
        const path=farthest(farthest(nodes[rand(nodes.length)])[0])
        const start=path[0],exit=path[path.length-1]
        tiles[start]='@'
        tiles[exit]='E'

        // Partition the path at regularly spaced doors. Each supply is in
        // an earlier section. Prefer side branches so it takes a detour.
        const sections=[],depth=[],children=tiles.map(()=>[])
        function branch(i,previous,d,section) {
            section.push(i)
            depth[i]=d
            for(const j of edges[i]) if(j!==previous && !path.includes(j)) {
                children[i].push(j)
                branch(j,i,d+1,section)
            }
        }
        const doors=[]
        for(let i=0;i<path.length;i++) {
            const part=Math.floor(i*(difficulty+1)/path.length)
            if(!sections[part]) {
                sections.push([])
                if(i) doors.push((path[i-1]+path[i])/2)
            }
            branch(path[i],-1,0,sections[part])
        }
        function place(cells,tile) {
            let chosen=-1,best=-1
            for(const i of cells) if(tiles[i]==='.') {
                const value=depth[i]+rand(4)
                if(value>best) { chosen=i; best=value }
            }
            if(chosen<0) throw Error('No space for required item')
            tiles[chosen]=tile
        }
        const gates=level.gates.split(''),available=[]
        for(let i=0;i<doors.length;i++) {
            for(const cell of sections[i]) available.push(cell)
            const gate=take(gates)
            tiles[doors[i]]=gate
            if(pickups[gate]) {
                const local=sections[i].filter(j=>tiles[j]==='.')
                place(local.length && (difficulty<4 || rand(2))?local:available,pickups[gate])
            }
        }
        for(const section of sections) {
            const free=section.filter(i=>tiles[i]==='.')
            place(free.length?free:nodes,'*')
        }

        // Prune empty branches and visit every required branch before
        // crossing the next door. A cracked crossing is traversed only once.
        function needed(i) {
            children[i]=children[i].filter(needed)
            return tiles[i]!=='.' || children[i].length>0
        }
        let route='',position=start
        function walk(i) {
            const d=directions.indexOf((i-position)/2)
            route+='URDL'[d].repeat(2)
            position=i
        }
        function visit(i) {
            for(const j of children[i]) {
                walk(j)
                visit(j)
                walk(i)
            }
        }
        for(const i of path) {
            if(i!==start) walk(i)
            needed(i)
            visit(i)
        }
        const rows=[]
        for(let y=0;y<h;y++) rows.push(tiles.slice(y*w,(y+1)*w).join(''))
        return {rows,route,difficulty,par:route.length,seconds:level.seconds,track:rand(30)}
    }
    function describe(difficulty) {
        const level=levels[difficulty-1]
        return level.width+' × '+level.height+'  ·  '+(difficulty+1)+' chips  ·  '+level.seconds+'s'
    }
    return {levels,build,describe}
})()
