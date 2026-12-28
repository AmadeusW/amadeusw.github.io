const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const source=require('node:fs').readFileSync(require.resolve('./ui'),'utf8')

function board(coarse,saved,forest,cell={open:false}){
  const actions=[],map={getBoundingClientRect:()=>({top:0,height:240})}
  const window={matchMedia:()=>({matches:coarse})}
  const context=vm.createContext({
    window,map,cell,document:{querySelectorAll:()=>[]},$:()=>({}),
    localStorage:{getItem:()=>saved},performance,setInterval(){},
    boardView:{rows:12,row:()=>0},
    record:tool=>{actions.push(tool);forest?.act(cell,tool)}
  })
  vm.runInContext(source+`
    function start(){}
    function resize(){}
    function updateFace(){}
    function draw(){}
    function target(){return cell}
    function act(c,tool){record(tool)}
  `,context)
  function tap(pointerType=coarse?'touch':'mouse',dy=0,dx=0){
    const e={pointerType,pointerId:1,isPrimary:true,
      clientX:10,clientY:10,button:0,buttons:1,preventDefault(){}}
    map.onpointerdown(e)
    window.onpointerup({...e,clientY:10+dy,clientX:10+dx})
    // Some browsers also deliver a compatibility click sequence.
    map.onmousedown(e)
    window.onmouseup(e)
  }
  return {tap,cell,actions}
}

test('each tap advances one marker even with compatibility mouse events',()=>{
  const Forest=require('./game')
  const forest=new Forest(1,6673)
  const cell=forest.player.near[0]
  cell.open=false
  const b=board(true,undefined,forest,cell)
  for(const marker of ['Flag','Defuse','Scan',null]){
    b.tap()
    assert.equal(cell.flag?'Flag':cell.tool,marker)
  }
  assert.equal(b.actions.length,4)
})

test('downward swipes reveal, activate and chord once each',()=>{
  const b=board(true)
  for(const state of [{},{tool:'Defuse'},{open:true,tool:null}]){
    Object.assign(b.cell,state)
    b.tap('touch',11)
  }
  assert.deepEqual(b.actions,['Move','Defuse','Chord'])
})

test('desktop defaults to mouse and saved controls override pointer type',()=>{
  for(const [coarse,saved,expected] of [[false,undefined,'Move'],[false,'touch','Cycle'],[true,'mouse','Move']]){
    const b=board(coarse,saved)
    b.tap()
    assert.deepEqual(b.actions,[expected])
  }
})

test('one tap or click walks to a revealed clue and collects its kit',()=>{
  const Forest=require('./game')
  for(const [coarse,saved,pointer] of [[true,undefined,'touch'],[false,undefined,'mouse'],[false,'touch','mouse']]){
    const forest=new Forest(1,6673)
    const cell=forest.player.near.find(n=>n!==forest.gate)
    Object.assign(cell,{open:true,mine:false,item:'kit'})
    const kits=forest.kits
    const b=board(coarse,saved,forest,cell)
    b.tap(pointer)
    assert.deepEqual(b.actions,['Move'])
    assert.equal(forest.player,cell)
    assert.equal(cell.item,null)
    assert.equal(forest.kits,kits+1)
    assert.ok(forest.events.has('pickup'))
  }
})

test('a swipe must cross the starting tile bottom and go mostly down',()=>{
  const b=board(true)
  b.tap('touch',9)
  b.tap('touch',12,25)
  assert.deepEqual(b.actions,[])
  b.tap('touch',10)
  assert.deepEqual(b.actions,['Move'])
})

test('only successful power-up uses trigger the use sound',()=>{
  const Forest=require('./game')
  for(const tool of ['Scan','Defuse']){
    const forest=new Forest(1,12)
    const cell=forest.player.near[0]
    cell.open=false
    forest.act(cell,tool)
    assert.ok(forest.events.has('use'))
    forest.events.clear()
    forest.act(cell,tool)
    assert.equal(forest.events.size,0)
  }
})

test('hunter spawn, movement and explosion have distinct cues',()=>{
  const Forest=require('./game')
  const forest=new Forest(2,12)
  forest.started=true
  const portal=forest.portals[0]
  portal.cell.open=true
  forest.tick(portal.remaining)
  assert.deepEqual([...forest.events],['spawn'])
  forest.events.clear()
  const {x,y}=forest.player
  const dx=x<12?1:-1
  forest.enemies[0].cell=forest.at(x+3*dx,y)
  forest.at(x+2*dx,y).mine=false
  forest.at(x+dx,y).mine=true
  forest.tick(2)
  assert.deepEqual([...forest.events],['step'])
  forest.events.clear()
  forest.tick(3)
  assert.deepEqual([...forest.events],['bang'])
})

test('mine loss overrides pickup, and muted events do not replay',()=>{
  const notes=[]
  const param={setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}
  class AudioContext{
    currentTime=0
    createOscillator(){
      return {frequency:{...param,setValueAtTime:f=>notes.push(f)},connect:g=>g,start(){},stop(){}}
    }
    createGain(){return {gain:param,connect(){}}}
  }
  const game={events:new Set(['pickup']),end:'Mine hit'}
  const context=vm.createContext({game,window:{AudioContext},muted:false})
  vm.runInContext('let audio;'+source.slice(source.indexOf('function beep'),source.indexOf('const pickupTips'))+'playEvents(340)',context)
  assert.deepEqual(notes,[330,220])
  game.end=null
  game.events.add('bang')
  vm.runInContext('muted=true;playEvents();muted=false;playEvents()',context)
  assert.equal(notes.length,2)
})

test('key adds a third rising tone only on collection',()=>{
  const Forest=require('./game')
  const game=new Forest(1,12)
  const start=game.player
  const [empty,key]=start.near
  empty.item=null
  key.item='key'
  const notes=[]
  const context=vm.createContext({game,beep:freq=>notes.push(freq)})
  vm.runInContext(source.slice(source.indexOf('function playEvents'),source.indexOf('const pickupTips')),context)
  for(const cell of [empty,key,start]){
    game.act(cell,'Move')
    vm.runInContext('playEvents(340)',context)
  }
  assert.deepEqual(notes,[340,660,990,1320,340])
})

test('gate chime rises on escape and turns downward when locked',()=>{
  const Forest=require('./game')
  const game=new Forest(1,12)
  game.player=game.gate.near[0]
  const notes=[]
  const context=vm.createContext({game,beep:freq=>notes.push(freq)})
  vm.runInContext(source.slice(source.indexOf('function playEvents'),source.indexOf('const pickupTips')),context)
  for(const hasKey of [false,true]){
    game.hasKey=hasKey
    game.act(game.gate,'Move')
    vm.runInContext('playEvents(340);playEvents()',context)
    assert.deepEqual(notes.splice(0),hasKey?[660,990,1320,1650]:[660,990,550,330])
  }
})

test('movement, flags and tool markers have distinct pitches',()=>{
  const Forest=require('./game')
  const game=new Forest(1,12)
  const cell=game.player.near[0]
  cell.open=false
  const notes=[]
  const context=vm.createContext({game,beep:freq=>notes.push(freq)})
  vm.runInContext(source.slice(source.indexOf('function playEvents'),source.indexOf('const pickupTips')),context)
  for(const mode of ['Cycle','Cycle','Cycle','Cycle','Flag','Flag','Move']){
    game.act(cell,mode)
    vm.runInContext('playEvents(340)',context)
  }
  assert.deepEqual(notes,[285,420,420,285,285,285,340])
})

test('a successful chord plays two movement beeps 65 ms apart',()=>{
  const Forest=require('./game')
  const game=new Forest(1,12)
  const notes=[]
  const context=vm.createContext({game,beep:(freq,delay=0)=>notes.push([freq,delay])})
  vm.runInContext(source.slice(source.indexOf('function playEvents'),source.indexOf('const pickupTips')),context)
  game.act(game.player,'Chord')
  vm.runInContext('playEvents(340)',context)
  assert.deepEqual(notes,[[340,0],[340,.065]])
})

test('portrait forests display 13 by 23 and every tile remains reachable after rotation',()=>{
  const Forest=require('./game')
  const game=new Forest(5,42,undefined,{...Forest.settingsFor(5),portrait:true})
  const art=require('node:fs').readFileSync(require.resolve('./art'),'utf8')
  const view=vm.runInNewContext(art.slice(art.indexOf('const boardView'),art.indexOf('function sizeMap'))+'boardView',{game})
  assert.equal(game.cells.size,299)
  for(const portrait of [true,false]){
    view.portrait=portrait
    assert.deepEqual([view.cols,view.rows],portrait?[13,23]:[23,13])
    for(const c of game.cells.values()){
      assert.equal(view.cell(game,view.column(c),view.row(c)),c)
    }
  }
})
