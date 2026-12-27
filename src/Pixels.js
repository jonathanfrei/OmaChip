// One drawing unit is a pixel in a 16 × 16 tile.
function draw(ctx, game, palette) {
    const bg = palette.background, fg = palette.foreground
    const ice = palette.cyan, gold = palette.yellow, red = palette.bright_red || palette.red
    const blue = palette.blue, green = palette.green, accent = palette.accent
    function box(x,y,w,h,c,a=1) {
        ctx.fillStyle = c
        ctx.globalAlpha = a
        ctx.fillRect(x,y,w,h)
    }
    function sprite(rows, inks, x, y) {
        rows.forEach((row,j) => {
            for (let i=0;i<row.length;i++)
                if (row[i] !== '.') box(i+x,j+y,1,1,inks[row[i]])
        })
    }
    const powered = game.tiles.includes('=')
    const width=game.width, height=game.tiles.length/width
    const left=Math.max(0,Math.min(width-13,game.hero%width-6))
    const top=Math.max(0,Math.min(height-9,Math.floor(game.hero/width)-4))
    for (let cell=0;cell<117;cell++) {
        const i=(top+Math.floor(cell/13))*width+left+cell%13
        ctx.save()
        ctx.translate(cell%13*16,Math.floor(cell/13)*16)
        const t = game.tiles[i]
        box(0,0,16,16,bg)
        box(0,0,15,15,fg,(i%2) ? .064 : .085)
        box(7,7,1,1,fg,.14)
        switch(t) {
        case '#':
            box(0,0,15,15,accent,.38)
            box(0,0,15,1,ice,.65)
            box(0,1,1,12,ice,.32)
            box(0,13,15,2,bg,.48)
            box(2,2,11,10,bg,.23)
            box(3,3,9,8,accent,.31)
            box(3,3,2,1,fg,.36)
            box(10,10,2,1,bg,.5)
            break
        case '*':
            for(let n=4;n<=10;n+=3) {
                box(n,2,1,11,fg)
                box(2,n,11,1,fg)
            }
            box(3,3,9,9,gold)
            box(4,4,7,7,bg)
            box(5,5,5,5,gold)
            box(5,5,3,1,fg)
            box(8,8,2,2,bg,.35)
            break
        case 'E': {
            const ink = game.remaining ? fg : green
            box(2,1,12,13,ink,.38)
            box(3,2,10,12,bg)
            box(1,13,14,2,ink)
            box(5,1,6,1,game.remaining ? red : green)
            sprite(["...xx..","...xxx.","xxxxxxx","...xxx.","...xx.."],{x:ink},5,5)
            break
        }
        case 'K': case 'B': case 'k': case 'b': {
            const round = t.toLowerCase()==='k'
            const ink = round ? gold : ice
            if (t===t.toUpperCase()) {
                // Match the key bow with the shackle, leaving the keyhole open.
                sprite(round ? ["..xxxxx..",".xxxxxxx.","xxx...xxx","xx.....xx","xx.....xx"] :
                               ["xxxxxxxxx","xxxxxxxxx","xx.....xx","xx.....xx","xx.....xx"],
                       {x:ink},3,1)
                box(1,6,13,9,ink)
                box(2,6,11,1,fg,.5)
                sprite([".xxx.","xxxxx","xxxxx",".xxx.","..x..",".xxx.",".xxx."],{x:bg},5,7)
            } else {
                sprite(round ? [".xxx.","xxxxx","xx.xx","xxxxx",".xxx."] :
                               ["xxxxx","x...x","x...x","x...x","xxxxx"],{x:ink},2,5)
                box(7,7,7,1,ink)
                box(10,8,1,2,ink)
                box(13,8,1,2,ink)
            }
            break
        }
        case 'O': case '=':
            box(1,1,13,13,t==='=' ? green : palette.orange)
            box(3,3,9,9,bg,.7)
            for(let n=0;n<9;n++) {
                box(3+n,3+n,1,1,fg)
                box(11-n,3+n,1,1,fg)
            }
            if(t==='=') box(5,5,5,5,green)
            break
        case '+':
            box(2,2,11,11,green,.24)
            box(6,3,3,9,green)
            box(3,6,9,3,green)
            break
        case '|':
            box(1,1,13,2,green)
            box(1,12,13,2,green)
            if(!powered) for(let n=3;n<14;n+=4) box(n,3,1,9,red)
            break
        case '~':
            box(0,0,16,16,blue,.67)
            for(let n=0;n<4;n++) {
                box(n%2*4,2+n*4,4,1,ice)
                box(n%2*4+4,3+n*4,4,1,ice)
                box(n%2*4+8,2+n*4,4,1,ice)
            }
            break
        case 'i':
            box(0,0,15,15,ice,.65)
            for(let n=0;n<9;n++) box(3+n,10-n,2,1,fg,.85)
            for(let n=0;n<5;n++) box(7+n,11-n,1,1,fg)
            break
        case '>': case 'v':
            if(t==='v') { ctx.translate(16,0); ctx.rotate(Math.PI/2) }
            sprite(["xx..xx..",".xx..xx.","..xx..xx","...xx..xx","..xx..xx",".xx..xx.","xx..xx.."],{x:ice},3,4)
            break
        case 'c':
            sprite(["..wwww..","..bbbb..",".bwwwwb.","bw....wb","b.ww...b","b......b",
                    "b.aaaa.b","baaaaaab","baawaaab","baaaaaab",".bbbbbb."],
                   {w:fg,b:ice,a:blue},4,2)
            break
        case 'X':
            box(0,0,15,15,red,.23)
            sprite([".....r.....",".....rr....","..r..rr....","..rrrrrr.r.",".rrrrrrrrr.",
                    ".rrryyrrrr.","rrryyyyrrrr","rryywyyyrrr","rrywwwyyrrr",".ryywwyyrr.","..rrrrrrr.."],
                   {r:red,y:gold,w:fg},2,2)
            break
        case '%':
            box(1,1,13,13,palette.orange,.75)
            sprite(["...dd......","....dd.....",".....dd..dd","d...dd.dd..",".dd.ddd....",
                    "...ddd.....","....dd.....","...dd.dd...","..dd....dd.","...dd.....d","....dd....."],{d:bg},2,2)
            break
        case 's':
            box(1,1,13,13,ice,.4)
            box(2,2,11,11,bg)
            sprite(["....xxx","...xxx.","..xxx..",".xxx...","xxxxxxx","...xxx.","..xxx..",".xxx...","xxx...."],{x:gold},4,3)
            break
        case 'A': case 'a':
            if(t==='A') {
                box(1,1,13,13,ice)
                for(let y=2;y<13;y++) for(let x=2;x<13;x++)
                    if((x+y)%6<3) box(x,y,1,1,bg)
            } else {
                for(let n=1;n<=13;n+=3) {
                    box(n,1,1,1,ice); box(n,13,1,1,ice)
                    box(1,n,1,1,ice); box(13,n,1,1,ice)
                }
            }
            break
        case 'p':
            sprite(["..aaaaaaa..",".a.......a.","a..wwwww..a","a.w.....w.a","a.w.aaa.w.a",
                    "a.w.a.a.w.a","a.w...a.w.a","a..aaa..w.a",".a.....w..a","..wwwww..a.",".......aa.."],
                   {a:ice,w:fg},2,2)
            break
        case 'q':
            sprite([".....a.....","....aaa....","...aa.aa...","..aa.w.aa..",".aa.www.aa.",
                    "aa.wwwww.aa",".aa.www.aa.","..aa.w.aa..","...aa.aa...","....aaa....",".....a....."],
                   {a:gold,w:fg},2,2)
            break
        case 'j':
            box(2,2,3,12,gold)
            box(10,2,3,12,gold)
            for(let y=3;y<=11;y+=4) box(5,y,5,2,fg)
            break
        case 'f':
            sprite(["wwwwwwwww","w.......w",".waaaaaw.",".w.aaa.w.","..w.a.w..","...w.w...",
                    "..w.a.w..",".w..a..w.",".w.aaa.w.","waaaaaaaw","wwwwwwwww"],
                   {w:fg,a:gold},3,2)
            break
        case 'F':
            for(let x=2;x<=12;x+=10) box(x,1,2,13,gold)
            if(!game.fuse) for(let y=3;y<=11;y+=4) box(4,y,8,2,red)
            else box(1,1,Math.ceil(13*game.fuse/48),2,gold)
            break
        case 'u':
            for(let n=2;n<10;n+=6) {
                box(n,4,4,8,green)
                box(n,9,6,3,green)
                box(n,4,4,2,fg)
            }
        }
        ctx.restore()
    }
    function actor(pos, rows, color) {
        const x=pos%width-left,y=Math.floor(pos/width)-top
        if(x<0 || x>=13 || y<0 || y>=9) return
        sprite(rows,{a:color,w:fg,d:bg,y:gold,b:blue},x*16+1,y*16+1)
    }
    if(game.drone) actor(game.drone,[
        "......a......",".....aaa.....","....aaaaa....","..aa.....aa..",
        ".aadddddddaa.","aaddwwwwwddaa","aaddwaaawddaa","aaddwwwwwddaa",
        ".aadddddddaa.","..aa.....aa..","....aaaaa....",".....aaa.....","......a......"
    ],red)
    if(game.bot) actor(game.bot,[
        "..a.......a..","...a.....a...","..aaaaaaaaa..",".aaadddddaaa.",
        ".addadddadda.","aadddadddddaa","aadddddddadaa",".aaaaaaaaaaa.",
        "...ddddddd...","..aa.aaa.aa..",".aa..aaa..aa.","aa.........aa"
    ],red)
    actor(game.hero,[
        "......yy.....","......dd.....","..aaaaaaaaa..",".aawwwwwwwaa.",
        ".addddddddda.","baddyyddyyddab","baddyyddyyddab",
        ".addddddddda.",".aaaaaaaaaaa.","...bbbbbbb...","aa.bbyyybb.aa",
        "aa.bbbbbbb.aa","...dd...dd...","..www...www.."
    ],ice)
    // Thin edge ticks show where the board continues beyond the camera.
    for(let n=0;n<3;n++) {
        if(left>0) box(n,71-n,1,1+2*n,gold)
        if(left+13<width) box(207-n,71-n,1,1+2*n,gold)
        if(top>0) box(103-n,n,1+2*n,1,gold)
        if(top+9<height) box(103-n,143-n,1+2*n,1,gold)
    }
    ctx.globalAlpha=1
}
