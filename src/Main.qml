import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material
import "Pixels.js" as Pixels
import "Challenges.js" as Deck
import "Endless.js" as Puzzles

ApplicationWindow {
    id: win
    visible: true
    width: 960; height: 620
    minimumWidth: 640; minimumHeight: 420
    title: "OmaChip"
    color: theme.background
    Material.theme: theme.light ? Material.Light : Material.Dark
    Material.background: theme.background
    Material.foreground: theme.foreground
    Material.accent: theme.accent
    property var g: backend.game
    property var pal: theme.colors
    property string panel: ""
    property bool started: false
    property int chosen: 0
    property int setting: 0
    property string previousPanel: ""
    readonly property var deck: Deck.Challenges
    property var records: deck.stats(backend.records())
    property var run: null
    property int action: 0
    property string notice: ""
    property int today: deck.day()
    property int difficulty: records.difficulty
    readonly property var generator: Puzzles.Endless
    readonly property var actions: [qsTr("Daily challenge"),qsTr("Endless · Stage %1").arg(records.stage),
                                    qsTr("Play code from clipboard"),qsTr("Campaign levels")].concat(
                                    run ? [qsTr("Copy seed")] : [], run && !run.watching && g.status===1 ? [qsTr("Copy replay")] : [])
    function challenges() {
        today=deck.day()
        notice=""
        action=0
        panel=panel==="generated"?"":"generated"
    }
    function play(next) {
        if(next.difficulty) {
            const room=generator.build(next.seed,next.difficulty)
            if(!backend.generated(next.seed,room)) {
                panel="generated"
                notice=qsTr("Room verification failed. Try a new seed.")
                return false
            }
        } else backend.challenge(next.seed)
        run=next
        started=next.watching
        panel=""
        return true
    }
    function generateRoom(value) {
        const seed=deck.fresh(()=>backend.randomSeed(),records.lastSeed)
        if(play(deck.start("endless",records,{seed:seed,difficulty:value}))) {
            records=Object.assign({},records,{difficulty:value,lastSeed:seed})
            backend.saveRecords(records)
        }
    }
    function choose(i) {
        action=i
        if(i===0) play(deck.start("daily",records))
        else if(i===1) {
            difficulty=records.difficulty
            panel="endless"
        } else if(i===2) {
            const shared=deck.parse(backend.clipboard())
            if(shared) play(deck.start("practice",records,shared))
            else notice=qsTr("Copy a valid seed or replay first.")
        } else if(i===3) selectLevel()
        else {
            backend.copyCode(deck.code(run.seed,i===5?run.commands:"",run.difficulty))
            notice=qsTr("Copied to clipboard.")
        }
    }
    function retry() {
        if(!run) reset(g.level)
        else play(Object.assign({},run,{watching:false,replay:"",commands:""}))
    }
    function advance(d) {
        if(run) deck.record(run,d)
        backend.step(d)
        if(run && g.status===1 && !run.watching) {
            records=deck.finish(run,records)
            backend.saveRecords(records)
        }
        return g.status
    }
    function tick() {
        if(run && run.watching) {
            deck.frame(run,advance)
            if(!run.replay && !g.status) {
                retry()
                challenges()
                notice=qsTr("Replay ended before the exit.")
            }
        } else advance(0)
    }
    readonly property bool listening: active && (panel==="settings" || (!panel && !g.status))
    onListeningChanged: backend.setListening(listening)
    Component.onCompleted: backend.setListening(listening)
    function settings() {
        if(panel==="settings") panel=previousPanel
        else {
            previousPanel=panel
            setting=0
            panel="settings"
        }
    }
    function toggleSetting(row) {
        setting=row
        if(row===0) backend.toggleEffects()
        else backend.toggleMusic()
    }
    property color bright: pal.bright_cyan || pal.cyan
    property color line: Qt.tint(theme.background,Qt.alpha(theme.foreground,0.22))
    readonly property bool lastLevel: !run && g.level===g.names.length-1
    property string outcome: [ "",run ? (run.watching ? qsTr("Replay complete") : qsTr("Challenge complete")) :
                               lastLevel ? qsTr("Campaign complete") : qsTr("Circuit complete"),
                               qsTr("Patrol collision"),qsTr("Lost in water"),qsTr("Time expired"),qsTr("Overheated") ][g.status]
    onGChanged: board.requestPaint()
    onPalChanged: board.requestPaint()
    onActiveChanged: if (!active && started && !panel && !g.status) panel="pause"
    function reset(n) {
        run=null
        started=false
        panel=""
        backend.load(n)
    }
    function move(d) {
        if(panel==="endless") {
            difficulty=Math.max(1,Math.min(generator.levels.length,difficulty+(d===1 || d===2 ? 1 : -1)))
        } else if(panel==="generated") {
            action=Math.max(0, Math.min(actions.length-1,action+(d===1 || d===4 ? -1 : 1)))
        } else if(panel==="settings") {
            if(d===2 || d===4) toggleSetting(setting)
            else setting=1-setting
        } else if(panel==="levels") {
            chosen=Math.max(0, Math.min(g.names.length-1,g.cleared,chosen+(d===1 || d===4 ? -1 : 1)))
        } else if(!panel && !g.status && !(run && run.watching)) {
            started=true
            advance(d)
        }
    }
    function selectLevel() {
        chosen=g.level
        panel=panel==="levels" ? "" : "levels"
    }
    function confirm() {
        if(panel==="endless") generateRoom(difficulty)
        else if(panel==="generated") choose(action)
        else if(panel==="settings") toggleSetting(setting)
        else if(panel==="levels") reset(chosen)
        else if(panel) panel=""
        else if(run && g.status) {
            if(g.status!==1 || run.watching) retry()
            else if(run.mode==="endless") generateRoom(run.difficulty)
            else challenges()
        } else if(g.status===1 && lastLevel) selectLevel()
        else if(g.status) reset(g.level+(g.status===1 ? 1 : 0))
        else panel="pause"
    }
    Timer {
        interval: 125; repeat: true
        running: win.started && !win.panel && !win.g.status && win.active
        onTriggered: win.tick()
    }
    Shortcut { sequences: ["Up","W"]; onActivated: win.move(1) }
    Shortcut { sequences: ["Right","D"]; onActivated: win.move(2) }
    Shortcut { sequences: ["Down","S"]; onActivated: win.move(3) }
    Shortcut { sequences: ["Left","A"]; onActivated: win.move(4) }
    Shortcut { sequences: ["Space","Return","Enter"]; autoRepeat: false; onActivated: win.confirm() }
    Shortcut { sequence: "Escape"; onActivated: {
        if(win.panel==="settings") win.settings()
        else if(win.panel==="endless") win.panel="generated"
        else win.panel=win.panel || win.g.status ? "" : "pause"
    } }
    Shortcut { sequences: ["F2",","]; autoRepeat: false; onActivated: win.settings() }
    Shortcut { sequence: "L"; onActivated: win.selectLevel() }
    Shortcut { sequences: ["?","F1"]; onActivated: win.panel=win.panel==="help" ? "" : "help" }
    Shortcut { sequence: "R"; onActivated: win.retry() }
    Shortcut { sequence: "G"; onActivated: win.challenges() }
    Shortcut { sequence: "Q"; onActivated: win.close() }
    component Mono: Text {
        font.family: "monospace"
        font.pixelSize: 16
        color: theme.foreground
        textFormat: Text.PlainText
    }
    component Tag: Mono {
        font.pixelSize: 14
        font.letterSpacing: 1.5
        font.bold: true
        color: win.bright
    }
    component Rule: Rectangle { height: 1; width: 218; color: win.line }
    Item {
        width: 960; height: 620
        anchors.centerIn: parent
        scale: Math.min(win.width/width,win.height/height)
        Image { x: 34; y: 29; source: "qrc:/omachip.svg"; width: 40; height: 40; smooth: false }
        Mono { x: 86; y: 27; text: "OmaChip"; font.pixelSize: 34; font.bold: true; font.letterSpacing: -1 }
        Tag { x: 305; y: 41; text: win.run ? win.deck.title(win.run) : qsTr("LEVEL  %1 / %2").arg(String(win.g.level+1).padStart(2,"0")).arg(win.g.names.length) }
        Mono { x: 478; y: 36; text: win.run ? win.deck.code(win.run.seed,"",win.run.difficulty) : win.g.names[win.g.level]; font.pixelSize: 22; font.bold: true }
        Tag { x: 705; y: 41; text: win.panel ? qsTr("PAUSED") : win.g.status ? qsTr("STOPPED") : win.started ? qsTr("RUNNING") : qsTr("READY"); color: win.pal.green }
        Row {
            x: 819; y: 44; spacing: 4
            visible: !win.run
            Repeater {
                model: Math.min(10,win.g.names.length)
                Rectangle {
                    required property int index
                    width: 7; height: 12
                    readonly property int number: Math.floor(win.g.level/10)*10+index
                    color: number<win.g.cleared ? win.pal.green : number===win.g.level ? win.bright : win.line
                    opacity: number<win.g.names.length ? 1 : 0
                }
            }
        }
        Tag { x: 819; y: 41; visible: !!win.run; text: qsTr("PAR %1").arg(win.g.par) }
        Rule { x: 34; y: 88; width: 892 }
        Canvas {
            id: board
            x: 34; y: 111; width: 624; height: 432
            smooth: false
            onPaint: {
                const ctx=getContext("2d")
                ctx.reset()
                ctx.scale(3,3)
                Pixels.draw(ctx,win.g,win.pal)
            }
        }
        Column {
            x: 706; y: 112; width: 220; spacing: 11
            Tag { text: qsTr("TIME LEFT") }
            Mono {
                text: Math.floor(win.g.time/60)+":"+String(win.g.time%60).padStart(2,"0")
                font.pixelSize: 42; font.bold: true
                color: win.g.time<=15 ? win.pal.red : theme.foreground
            }
            Rule {}
            Tag { text: qsTr("CHIPS") }
            Row {
                spacing: 15
                Mono { text: (win.g.total-win.g.remaining)+" / "+win.g.total; font.pixelSize: 24; font.bold: true }
                Row {
                    spacing: 6; y: 6
                    Repeater {
                        model: win.g.total
                        Rectangle {
                            required property int index
                            width: 16; height: 16
                            color: index<win.g.total-win.g.remaining ? win.pal.yellow : "transparent"
                            border.width: 2; border.color: win.pal.yellow
                        }
                    }
                }
            }
            Rule {}
            Tag { text: qsTr("INVENTORY") }
            Mono { text: qsTr("○ Key  %1").arg(win.g.gold); color: win.pal.yellow }
            Mono { text: qsTr("□ Key  %1").arg(win.g.blue); color: win.bright }
            Row {
                spacing: 18
                Mono { text: win.g.boots ? qsTr("Boots  ON") : qsTr("Boots  —") }
                Mono { visible: win.g.terrain.includes("c"); text: qsTr("Cool  %1").arg(win.g.coolant); color: win.bright }
            }
            Row {
                spacing: 18
                Mono { visible: win.g.terrain.includes("j"); text: qsTr("Kit  %1").arg(win.g.kits); color: win.pal.yellow }
                Mono { visible: win.g.terrain.includes("F"); text: qsTr("Fuse %1s").arg((win.g.fuse/8).toFixed(1)); color: win.bright }
            }
            Rule {}
            Mono {
                width: 220; wrapMode: Text.WordWrap; lineHeight: 1.12
                text: win.g.saveError ? qsTr("Could not save progress.") : win.run ? win.deck.hint(win.g.terrain) : win.g.hint
            }
        }
        Rule { x: 34; y: 561; width: 892 }
        Mono {
            x: 34; y: 580; font.pixelSize: 15
            text: qsTr("↑ ↓ ← → Move   Space Pause   R Retry   L Levels   ? Help")
        }
        Tag {
            x: 590; y: 580
            text: qsTr("G Challenges")
            TapHandler { onTapped: win.challenges() }
            HoverHandler { cursorShape: Qt.PointingHandCursor }
        }
        Tag {
            x: 790; y: 580
            text: qsTr("F2 Settings")
            TapHandler { onTapped: win.settings() }
            HoverHandler { cursorShape: Qt.PointingHandCursor }
        }
        Rectangle {
            visible: !!win.panel || !!win.g.status
            x: 34; y: 111; width: 624; height: 432
            color: Qt.alpha(theme.background,0.96)
            border.color: theme.accent; border.width: 2; radius: theme.radius
            Column {
                anchors.centerIn: parent; width: 506; spacing: 18
                Mono {
                    font.pixelSize: 28; font.bold: true
                    text: win.panel==="endless" ? qsTr("Endless") : win.panel==="generated" ? qsTr("Challenges") : win.panel==="settings" ? qsTr("Settings") : win.panel==="levels" ? qsTr("Circuit %1").arg(1+Math.floor(win.chosen/10)) : win.panel==="help" ? qsTr("Controls") :
                          win.panel==="pause" ? qsTr("Paused") : win.outcome
                }
                Column {
                    visible: win.panel==="endless"
                    spacing: 12
                    Tag { text: qsTr("DIFFICULTY  %1 / %2").arg(win.difficulty).arg(win.generator.levels.length) }
                    Mono {
                        font.pixelSize: 24; font.bold: true
                        text: win.generator.levels[win.difficulty-1].name
                    }
                    Slider {
                        objectName: "difficultySlider"
                        width: 506
                        from: 1; to: win.generator.levels.length; stepSize: 1
                        snapMode: Slider.SnapAlways
                        focusPolicy: Qt.NoFocus
                        value: win.difficulty
                        onMoved: win.difficulty=Math.round(value)
                        Accessible.name: qsTr("Difficulty")
                    }
                    Mono { text: win.generator.describe(win.difficulty) }
                    Button {
                        width: 506; height: 60
                        highlighted: true
                        focusPolicy: Qt.NoFocus
                        text: qsTr("Generate new level")
                        onClicked: win.generateRoom(win.difficulty)
                    }
                }
                Column {
                    visible: win.panel==="generated"
                    spacing: 5
                    Repeater {
                        model: win.actions
                        Rectangle {
                            id: menuItem
                            required property int index
                            required property string modelData
                            width: 506; height: 33
                            color: index===win.action ? theme.accent : win.line
                            Accessible.role: Accessible.Button
                            Accessible.name: modelData
                            Accessible.onPressAction: win.choose(index)
                            Mono {
                                x: 10; anchors.verticalCenter: parent.verticalCenter
                                color: menuItem.index===win.action ? theme.accentForeground : theme.foreground
                                text: menuItem.modelData
                            }
                            TapHandler { onTapped: win.choose(menuItem.index) }
                            HoverHandler { cursorShape: Qt.PointingHandCursor }
                        }
                    }
                    Mono {
                        width: 506; wrapMode: Text.WordWrap; font.pixelSize: 14
                        text: win.notice || (win.records.date===win.today ?
                              qsTr("Daily best: %1").arg(win.records.scores.map(win.deck.result).join(" / ")) :
                              qsTr("Daily resets at 00:00 UTC. Shared runs are practice."))
                    }
                }
                Mono {
                    visible: !!win.run && !win.panel && win.g.status===1 && !win.run.watching
                    text: visible ? win.deck.result(win.deck.score(win.run)) + "\n" + qsTr("G  Share seed or replay") : ""
                }
                Column {
                    visible: win.panel==="settings"
                    spacing: 12
                    Repeater {
                        model: [qsTr("Sound effects"),qsTr("Music")]
                        Rectangle {
                            id: choice
                            required property int index
                            required property string modelData
                            readonly property bool selected: win.setting===index
                            readonly property bool checked: index===0 ? backend.effects : backend.music
                            width: 506; height: 56
                            radius: theme.radius
                            color: selected ? theme.accent : win.line
                            Mono {
                                x: 18; anchors.verticalCenter: parent.verticalCenter
                                color: choice.selected ? theme.accentForeground : theme.foreground
                                text: choice.modelData
                            }
                            Mono {
                                x: 409; anchors.verticalCenter: parent.verticalCenter
                                color: choice.selected ? theme.accentForeground : theme.foreground
                                text: choice.checked ? qsTr("[ ON  ]") : qsTr("[ OFF ]")
                                font.bold: true
                            }
                            TapHandler { onTapped: win.toggleSetting(choice.index) }
                            HoverHandler { cursorShape: Qt.PointingHandCursor }
                        }
                    }
                    Mono { visible: !!backend.audioError; text: backend.audioError; color: win.pal.red }
                }
                ListView {
                    visible: win.panel==="levels"
                    width: 506; height: 270; clip: true
                    model: win.g.names
                    currentIndex: win.chosen
                    highlightMoveDuration: 0
                    delegate: Rectangle {
                            required property int index
                            required property string modelData
                            width: 506; height: 27
                            color: index===win.chosen ? theme.accent : "transparent"
                            Mono {
                                anchors.verticalCenter: parent.verticalCenter
                                text: " "+String(index+1).padStart(2,"0")+"   "+parent.modelData
                                color: parent.index===win.chosen ? theme.accentForeground : theme.foreground
                                opacity: parent.index>win.g.cleared ? 0.45 : 1
                            }
                            Mono {
                                x: 405; y: 3
                                color: parent.index===win.chosen ? theme.accentForeground : theme.foreground
                                text: parent.index<win.g.cleared ? qsTr("CLEAR") : parent.index>win.g.cleared ? qsTr("LOCKED") : ""
                            }
                            TapHandler { enabled: parent.index<=win.g.cleared; onTapped: win.reset(parent.index) }
                    }
                }
                Mono {
                    visible: win.panel==="help"
                    text: qsTr("Arrows / WASD    Move\nSpace / Enter    Pause, resume or confirm\nR                Restart this level\nL                Select level\nF2 / Comma       Audio settings\n? / F1           Toggle help\nEsc              Back or pause\nQ                Quit\n\nCollect every chip, then enter the arrow door.\nThe clock starts on your first move.")
                    lineHeight: 1.25
                }
                Tag {
                    text: win.panel==="settings" ? qsTr("↑ ↓  Choose    Space  Toggle    Esc  Back") :
                          win.panel==="endless" ? qsTr("← →  Difficulty    Enter  Generate    Esc  Back") :
                          win.panel==="levels" || win.panel==="generated" ? qsTr("↑ ↓  Choose    Enter  Play    Esc  Back") :
                          win.panel ? qsTr("Space  Resume") : win.g.status!==1 || (win.run && win.run.watching) ? qsTr("Space  Retry") :
                          win.run && win.run.mode!=="endless" ? qsTr("Space  Challenges") :
                          win.lastLevel ? qsTr("Space  Level select") : qsTr("Space  Next level")
                }
            }
        }
    }
}
