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
    for (let i=0;i<117;i++) {
        ctx.save()
        ctx.translate(i%13*16,Math.floor(i/13)*16)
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
        sprite(rows,{a:color,w:fg,d:bg,y:gold,b:blue},pos%13*16+1,Math.floor(pos/13)*16+1)
    }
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
    ctx.globalAlpha=1
}
