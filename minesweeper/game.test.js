const test=require('node:test')
const assert=require('node:assert/strict')
const Forest=require('./game')

test('1,000 forests provide a safe walk to the key and then the exit',()=>{
  for(let i=0;i<1000;i++){
    const f=new Forest(1+i%25,i)
    assert.equal(f.count(f.player),0)
    const onTrail=c=>c.risk===.12||f.key.near.includes(c)||f.gate.near.includes(c)
    for(const objective of [f.key,f.gate]){
      assert.equal(objective.risk,.12)
      assert.ok(objective.near.every(n=>n.risk===.15))
    }
    assert.ok(f.path(f.player,f.key,onTrail))
    assert.ok(f.path(f.key,f.gate,onTrail))
    for(const end of [f.key,f.gate]){
      const route=f.path(f.player,end,n=>!n.mine&&(n!==f.gate||f.hasKey))
      for(const c of route)f.act(c,'Move')
    }
    assert.equal(f.end,'Escaped')
  }
})

test('mine and pickup rates match each difficulty band',()=>{
  const bands=new Map([[.12,0],[.15,.05],[.20,.10],[.25,.20]].map(
    ([risk,rate])=>[risk,{rate,total:0,mines:0,items:0}]))
  for(let seed=0;seed<500;seed++){
    const f=new Forest(1+seed%25,seed)
    for(const c of f.cells.values()){
      assert.ok(!(c.mine&&c.item))
      if([f.key,f.gate,f.spawn,f.player,...f.player.near].includes(c))continue
      const band=bands.get(c.risk)
      band.total++
      if(c.mine)band.mines++
      if(c.item){
        assert.ok(['kit','scan','hourglass'].includes(c.item))
        band.items++
      }
    }
  }
  for(const [risk,{rate,mines,items,total}] of bands){
    assert.ok(Math.abs(mines/total-risk)<.015)
    assert.ok(Math.abs(items/total-rate)<.015)
  }
})

test('unreachable targets reject marks and tools without moving or spending charges',()=>{
  const f=new Forest(),start=f.player
  for(const action of ['Cycle','Flag','Defuse','Scan','Move']){
    f.act(f.key,action)
    assert.equal(f.player,start)
    assert.ok(!f.key.open&&!f.key.flag&&!f.key.tool)
  }
  assert.equal(f.scans,1)
  assert.equal(f.kits,2)
  assert.ok(!f.started)
})

test('cycling walks to an exposed neighbor and previews tools without using them',()=>{
  const f=new Forest(),c=f.at(5,6)
  const opened=()=>[...f.cells.values()].filter(n=>n.open).length
  const before=opened()
  assert.ok(!c.near.includes(f.player))
  for(const mark of ['Flag','Defuse','Scan',null]){
    f.act(c,'Cycle')
    assert.equal(c.flag?'Flag':c.tool,mark)
    assert.ok(c.near.includes(f.player)&&f.player.open)
    assert.equal(opened(),before)
    assert.equal(f.kits,2)
    assert.equal(f.scans,1)
  }
})

test('left click activates a placed tool and clears the preview',()=>{
  for(const mode of ['Defuse','Scan']){
    const f=new Forest(),c=f.at(5,6)
    f.act(c,'Cycle')
    f.act(c,'Cycle')
    if(mode==='Scan')f.act(c,'Cycle')
    assert.equal(c.tool,mode)
    f.act(c,'Move')
    assert.ok(!c.tool&&c.near.includes(f.player))
    if(mode==='Scan'){
      assert.ok(c.flag&&c.near.every(n=>n.mine?n.flag:n.open))
      assert.equal(f.scans,0)
      assert.equal(f.kits,2)
    }else{
      assert.ok(c.open&&!c.mine)
      assert.equal(f.kits,1)
      assert.equal(f.scans,1)
    }
  }
})

test('a tool cannot cross a gap to a disconnected revealed island',()=>{
  const f=new Forest(),start=f.player
  f.key.near[0].open=true
  f.act(f.key,'Scan')
  assert.equal(f.player,start)
  assert.equal(f.scans,1)
  assert.ok(!f.key.open)
})

test('flags prevent walking, defusing updates clues without damage',()=>{
  const f=new Forest()
  const edge=[...f.cells.values()].find(c=>c.open&&c.near.some(n=>n.mine))
  f.act(edge,'Move')
  const mine=edge.near.find(c=>c.mine),count=f.count(edge)
  f.act(mine,'Flag')
  f.act(mine,'Move')
  assert.equal(f.player,edge)
  f.act(mine,'Defuse')
  assert.equal(f.kits,1)
  assert.ok(!f.end)
  assert.equal(f.count(edge),count-1)
  assert.ok(mine.open&&!mine.flag&&!mine.mine)
})

test('one mine ends a run and freezes subsequent input',()=>{
  const f=new Forest()
  const edge=[...f.cells.values()].find(c=>c.open&&c.near.some(n=>n.mine))
  const mine=edge.near.find(c=>c.mine)
  f.act(mine,'Move')
  f.act(edge,'Move')
  f.act(mine,'Move')
  assert.equal(f.end,'Mine hit')
  assert.equal(f.player,mine)
  f.tick(301)
  assert.equal(f.end,'Mine hit')
})

test('time running out ends a run',()=>{
  const f=new Forest()
  f.started=true
  f.tick(301)
  assert.equal(f.end,'Time ran out')
})

test('reckless hunters detonate mines while smart ones take a detour',()=>{
  for(const smart of [true,false]){
    const f=new Forest()
    f.started=true
    const next=f.path(f.spawn,f.player,()=>true)[0]
    next.mine=true
    f.enemies.push({cell:f.spawn,delay:0,smart})
    f.tick(.1)
    assert.equal(next.mine,true)
    assert.equal(f.enemies.length,Number(smart))
    if(smart)assert.notEqual(f.enemies[0].cell,next)
    else assert.ok(next.open&&next.blast&&next.mine)
  }
})

test('chording a reachable clue moves there and opens all unflagged neighbors',()=>{
  const f=new Forest(),clue=f.at(4,6),mine=f.at(5,6)
  assert.ok(mine.mine&&clue.open)
  const old=f.player
  f.act(clue,'Chord')
  assert.equal(f.player,old)
  assert.ok(!f.at(5,5).open)
  f.act(mine,'Flag')
  f.act(clue,'Chord')
  assert.equal(f.player,clue)
  assert.ok(clue.near.every(n=>n.flag||n.open))
  assert.ok(mine.flag&&!mine.open&&mine.mine)
  assert.ok(!f.end)
})

test('a misplaced flag leaves a persistent explosion without changing neighboring clues',()=>{
  const f=new Forest(),clue=f.at(4,6),mine=f.at(5,6)
  f.act(f.at(5,5),'Flag')
  f.act(clue,'Chord')
  assert.equal(f.end,'Mine hit')
  assert.ok(mine.open&&mine.blast&&mine.mine)
  assert.equal(f.count(clue),1)
  f.act(mine,'Move')
  assert.ok(mine.blast)
  assert.equal(f.end,'Mine hit')
})

test('dense ground can be flagged, defused, entered and chorded',()=>{
  const f=new Forest(),tile=f.at(5,8)
  assert.ok(tile.mine&&tile.risk===.25)
  f.act(f.at(4,8),'Move')
  f.act(tile,'Flag')
  assert.ok(tile.flag)
  f.act(tile,'Defuse')
  assert.ok(tile.open&&!tile.mine)
  for(const n of tile.near)if(n.mine)f.act(n,'Flag')
  assert.ok(tile.near.some(n=>!n.open&&!n.flag))
  f.act(tile,'Chord')
  assert.equal(f.player,tile)
  assert.ok(tile.near.every(n=>n.open||n.flag))
  assert.ok(!f.end)
})

test('ordinary movement can cross covered dense ground or detonate a mine there',()=>{
  for(const mined of [true,false]){
    const f=new Forest()
    const tile=[...f.cells.values()].find(c=>c.risk===.25&&!c.open&&c.mine===mined&&c.near.some(n=>n.open))
    f.act(tile,'Move')
    assert.equal(f.player,tile)
    assert.ok(tile.open)
    assert.equal(f.end,mined?'Mine hit':undefined)
  }
})

test('spawn clock only runs after the portal opens',()=>{
  const f=new Forest()
  f.act(f.at(3,8),'Move')
  f.tick(100)
  assert.equal(f.enemies.length,0)
  assert.equal(f.spawnIn,5)
  f.reveal(f.spawn)
  f.tick(4)
  assert.equal(f.enemies.length,0)
  assert.equal(f.tick(1),'Enemy sighted. Stay away.')
  assert.equal(f.enemies[0].cell,f.spawn)
})

test('a hunter blast counts for chording and is safe to cross',()=>{
  const f=new Forest(),mine=f.at(5,6),clue=f.at(4,6)
  const counts=mine.near.map(c=>f.count(c))
  f.explode(mine)
  assert.deepEqual(mine.near.map(c=>f.count(c)),counts)
  f.act(clue,'Chord')
  assert.ok(clue.near.every(c=>c.open))
  f.act(mine,'Scan')
  assert.ok(!mine.flag)
  f.act(mine,'Move')
  assert.ok(!f.end)
})

test('contact with a hunter ends the run in either direction',()=>{
  for(const moving of [true,false]){
    const f=new Forest()
    f.started=true
    f.enemies.push({cell:f.at(3,8),delay:0})
    if(moving)f.act(f.at(3,8),'Move')
    else f.tick(.1)
    assert.equal(f.end,'Caught by a hunter')
  }
})

test('portal activity stops at the spawn limit',()=>{
  const f=new Forest()
  assert.ok(!f.spawnActive)
  f.started=true
  f.reveal(f.spawn)
  assert.ok(f.spawnActive)
  f.tick(5)
  assert.ok(!f.spawnActive)
  assert.equal(f.enemies.length,1)
})

test('distant objectives cannot be marked or identified by clicking',()=>{
  const f=new Forest()
  for(const c of [f.key,f.gate,f.spawn]){
    assert.ok(!c.open)
    f.act(c,'Flag')
    assert.ok(!c.flag)
    assert.equal(f.act(c,'Move'),'Clear a connected path first')
  }
})

test('within three tiles all hunters charge straight into mines, even diagonally',()=>{
  for(const smart of [false,true])for(const dy of [0,3]){
    const f=new Forest()
    f.started=true
    const mine=f.at(4,8+dy-Math.sign(dy))
    mine.mine=true
    f.enemies.push({cell:f.at(5,8+dy),smart,delay:0})
    f.tick(.1)
    assert.ok(mine.blast)
    assert.equal(f.enemies.length,0)
    assert.ok(!f.end)
  }
})

test('a smart hunter four tiles away still avoids a mine',()=>{
  const f=new Forest()
  f.started=true
  const mine=f.at(5,8)
  mine.mine=true
  f.enemies.push({cell:f.at(6,8),smart:true,delay:0})
  f.tick(.1)
  assert.equal(f.enemies.length,1)
  assert.notEqual(f.enemies[0].cell,mine)
  assert.ok(!mine.blast)
})

test('portal limit counts all spawns even after a hunter dies',()=>{
  for(const limit of [undefined,0,2]){
    const f=new Forest(1,6673,limit)
    f.started=true
    f.reveal(f.spawn)
    let total=0
    for(let i=0;i<4;i++){
      f.tick(50)
      total+=f.enemies.length
      f.enemies=[]
    }
    assert.equal(total,limit??1)
  }
})

test('hourglasses add twenty seconds only once',()=>{
  const f=new Forest()
  const start=f.player,cell=start.near[0]
  cell.item='hourglass'
  f.seconds=12.5
  f.act(cell,'Move')
  assert.equal(f.seconds,32.5)
  assert.equal(cell.item,null)
  f.act(start,'Move')
  f.act(cell,'Move')
  assert.equal(f.seconds,32.5)
})

test('tool pickup lasts until the next walk, including when collected en route',()=>{
  for(const item of ['kit','scan']){
    const f=new Forest()
    const start=f.player,cell=f.at(3,8),end=f.at(4,8)
    for(const n of start.near)n.open=n===cell
    cell.item=item
    end.mine=false
    end.item=null
    f.act(end,'Move')
    assert.equal(f.lastPickup,item)
    f.tick(3)
    f.act(end,'Move')
    assert.equal(f.lastPickup,item)
    f.act(start,'Move')
    assert.equal(f.lastPickup,null)
  }
})

test('cycling a marker reports each change for the status bar',()=>{
  const f=new Forest()
  const target=[...f.cells.values()].find(c=>!c.open&&c.near.some(n=>n.open))
  for(const message of ['Flag set','Defuse set','Scan set','Marker cleared'])
    assert.equal(f.act(target,'Cycle'),message)
})
