function randomStream(seed) {
  return () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
const distance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
const goodieRate=new Map([[.12,0],[.15,.05],[.20,.10],[.25,.20]])
const goodies=['kit','scan','hourglass']
const markerCycle=[null,'Flag','Defuse','Scan']
const liveMine=c=>c.mine&&!c.blast
class Forest {
  constructor(level=1,seed=6673,spawnLimit=1) {
    this.level=level
    this.seed=seed
    this.kits=2
    this.scans=1
    this.seconds=Math.max(90,300-20*(level-1))
    this.spawnLimit=spawnLimit
    this.spawned=0
    this.spawnIn=5
    this.enemies=[]
    this.cells=new Map()
    const rand=randomStream(seed)
    const vary=n=>level===1?n:n+Math.floor(rand()*3)-1
    // Winding trails join at clearings. Their edges grade into dense thickets.
    const start=[2,8],key=[vary(8),1],gate=[22,3],spawn=[vary(16),10]
    const junction=[vary(6),vary(5)],fork=[vary(13),vary(4)]
    const south=[vary(9),9],east=[20,vary(8)]
    const west=[6,2],ridge=[11,vary(2)]
    const lowerKey=level>1&&rand()<.5,lowerGate=level>1&&rand()<.5
    const flipX=level>1&&rand()<.5,flipY=level>1&&rand()<.5
    const transform=([x,y])=>[flipX?24-x:x,flipY?11-y:y]
    for(let y=0;y<12;y++)for(let x=0;x<25;x++){
      const id=y*25+x
      this.cells.set(id,{id,x,y,risk:.25})
    }
    // Trace a continuous easy route, with progressively denser shoulders.
    const trail=(points,hard=false)=>{
      for(let i=1;i<points.length;i++){
        const [x,y]=transform(points[i-1]),[u,v]=transform(points[i])
        const steps=Math.max(Math.abs(x-u),Math.abs(y-v),1)
        for(let j=0;j<=steps;j++){
          const cx=Math.round(x+(u-x)*j/steps),cy=Math.round(y+(v-y)*j/steps)
          for(let a=cx-1;a<=cx+1;a++)for(let b=cy-1;b<=cy+1;b++){
            const c=this.at(a,b)
            if(!c)continue
            const d=Math.abs(a-cx)+Math.abs(b-cy)
            c.risk=Math.min(c.risk,hard||d===2 ? .20 : d===1 ? .15 : .12)
          }
        }
      }
    }
    trail([start,[2,6],junction])
    trail([junction,west,key,ridge,fork],lowerKey)
    trail([junction,[7,8],south,[12,9],[13,7],fork],!lowerKey)
    trail([fork,[17,3],[19,2],gate])
    trail([gate,[22,7],east,[18,9],spawn])
    trail([spawn,[14,8],fork],true)
    if(level>1)trail(rand()<.5?[[2,6],[2,2],key]:[start,[4,10],south],true)
    const place=(point,item)=>{
      const c=this.at(...transform(point))
      c.item=item
      return c
    }
    this.player=place(start)
    this.key=place(lowerKey?south:key,'key')
    this.gate=place(lowerGate?east:gate,'gate')
    this.spawn=place(spawn,'spawn')
    for(const c of this.cells.values()){
      c.near=[]
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        const n=this.at(c.x+i,c.y+j)
        if(n&&n!==c)c.near.push(n)
      }
    }
    // The objectives sit on the easy centerline inside an intermediate ring.
    for(const objective of [this.key,this.gate]){
      for(const n of objective.near)n.risk=.15
    }
    // Reject layouts that require taking damage or spending a tool.
    do {
      for(const c of this.cells.values())
        c.mine=!c.item&&distance(c,this.player)>1&&rand()<c.risk
    } while(!this.path(this.player,this.key,c=>!c.mine&&c!==this.gate)||
            !this.path(this.key,this.gate,c=>!c.mine))
    // A single tile cannot contain both a mine and a pickup. Adjust for the
    // safe fraction so each band has the requested overall pickup probability.
    for(const c of this.cells.values()){
      if(c.mine||c.item||c===this.player)continue
      const safeChance=distance(c,this.player)<=1?1:1-c.risk
      if(rand()<goodieRate.get(c.risk)/safeChance)
        c.item=goodies[Math.floor(rand()*goodies.length)]
    }
    this.reveal(this.player)
  }
  at(x,y){return x>=0&&x<25?this.cells.get(y*25+x):undefined}
  path(from,to,allowed){
    return this.pathTo(from,c=>c===to,allowed)
  }
  pathTo(from,arrived,allowed){
    const queue=[from],prev=new Map([[from,null]])
    for(const c of queue){
      if(arrived(c)){
        const route=[]
        for(let n=c;n!==from;n=prev.get(n))route.unshift(n)
        return route
      }
      for(const n of c.near)if(!prev.has(n)&&allowed(n)){
        prev.set(n,c)
        queue.push(n)
      }
    }
  }
  count(c){return c.near.filter(n=>n.mine).length}
  reveal(center){
    const queue=[center],visited=new Set(queue)
    for(const c of queue){
      c.open=true
      c.tool=null
      if(this.count(c))continue
      for(const n of c.near)if(!visited.has(n)&&!n.flag){
        visited.add(n)
        queue.push(n)
      }
    }
  }
  explode(c){
    c.flag=false
    c.tool=null
    c.blast=true
    c.open=true
  }
  chord(c){
    if(!c.open||c.blast)return 'Choose a revealed tile'
    if(c.near.filter(n=>n.flag||n.blast).length!==this.count(c))return 'Match the number with flags first'
    const message=this.act(c,'Move')
    if(this.player!==c||this.end)return message
    this.started=true
    let hit=false
    for(const n of c.near){
      if(n.open||n.flag)continue
      if(n.mine){
        this.explode(n)
        hit=true
      }else this.reveal(n)
    }
    return hit?this.lose('Mine hit'):message
  }
  lose(reason){
    this.end=reason
    return reason
  }
  get spawnActive(){
    return this.spawn.open&&this.spawned<this.spawnLimit&&!this.end
  }
  act(c,mode){
    if(!c||this.end)return
    if(mode==='Chord')return this.chord(c)
    if(mode==='Move'&&c.tool)mode=c.tool
    if(['Cycle','Flag','Defuse','Scan'].includes(mode)){
      if(c.open&&mode!=='Scan')return 'Choose a covered tile'
      if(mode==='Scan'&&!this.scans)return 'No scans left'
      if(mode==='Defuse'&&!this.kits)return 'No kits left'
      // Approach via exposed ground only. Never step onto the target or
      // route through a hunter just to place a marker.
      const route=this.pathTo(this.player,n=>c.near.includes(n),
        n=>n!==c&&n.open&&n!==this.gate&&!this.enemies.some(e=>e.cell===n))
      if(!route)return 'Clear a path to a tile beside the target first'
      const pickup=this.walk(route)
      if(mode==='Cycle'){
        const current=c.flag?'Flag':c.tool
        const next=markerCycle[(markerCycle.indexOf(current??null)+1)%markerCycle.length]
        c.flag=next==='Flag'
        c.tool=c.flag?null:next
        return pickup||(next?next+' set':'Marker cleared')
      }
      if(mode==='Flag'){
        c.flag=!c.flag
        c.tool=null
        return pickup||(c.flag?'Flag set':'Flag removed')
      }
    }
    if(mode==='Scan'){
      if([c,...c.near].every(n=>n.open||n.scanned))return 'Already surveyed'
      this.scans--
      for(const n of [c,...c.near]){
        n.tool=null
        n.scanned=true
        n.flag=liveMine(n)
        if(!n.mine)n.open=true
      }
      this.started=true
      return 'Area scanned'
    }
    if(mode==='Defuse'){
      this.kits--
      this.started=true
      const mined=c.mine
      c.flag=c.mine=false
      this.reveal(c)
      return mined?'Mine defused':'Ground cleared'
    }
    if(c.flag)return 'Remove the flag first'
    const route=this.path(this.player,c,n=>!n.flag&&(n===c||n.open&&n!==this.gate))
    if(!route)return 'Clear a connected path first'
    return this.walk(route)
  }
  walk(route){
    let message
    if(route.length)this.lastPickup=null
    for(const step of route){
      this.started=true
      if(step===this.gate&&!this.hasKey){
        this.reveal(step)
        return 'Gate locked'
      }
      this.player=step
      if(liveMine(step)){
        this.explode(step)
        return this.lose('Mine hit')
      }else if(!step.open)this.reveal(step)
      const enemy=this.enemies.find(e=>e.cell===step)
      if(enemy){
        this.enemies.splice(this.enemies.indexOf(enemy),1)
        message=this.lose('Caught by a hunter')
        break
      }
      if(step.item==='key'){this.hasKey=true;message='Key found!'}
      if(goodies.includes(step.item))this.lastPickup=step.item
      if(step.item==='hourglass'){this.seconds+=20;message='+20 seconds'}
      if(step.item==='kit'){this.kits+=2;message='+2 defuse kits'}
      if(step.item==='scan'){this.scans++;message='+1 scan'}
      if(step.item==='gate')this.end='Escaped'
      if(step.item!=='spawn')step.item=null
    }
    return message
  }
  tick(dt){
    if(!this.started||this.end)return
    this.seconds-=dt
    if(this.seconds<=0){this.end='Time ran out';return}
    let message
    const canSpawn=this.spawnActive
    if(canSpawn)this.spawnIn-=dt
    if(canSpawn&&this.spawnIn<=0){
      this.spawnIn=Math.max(22,48-3*this.level)
      this.spawned++
      const smart=this.spawned%2===0||this.level>3
      this.enemies.push({cell:this.spawn,smart,delay:2+dt})
      message='Enemy sighted. Stay away.'
    }
    this.enemies=this.enemies.filter(e=>{
      e.delay-=dt
      if(e.delay>0||this.end)return true
      e.delay=Math.max(1,2.8-this.level*.15)
      if(distance(e.cell,this.player)<=3){
        // Charge directly, including diagonals, with no mine avoidance.
        const dx=Math.sign(this.player.x-e.cell.x)
        const dy=Math.sign(this.player.y-e.cell.y)
        e.cell=this.at(e.cell.x+dx,e.cell.y+dy)
      }else{
        const path=this.path(e.cell,this.player,n=>!e.smart||!liveMine(n))
        if(!path)return true
        e.cell=path[0]
      }
      if(liveMine(e.cell)){
        this.explode(e.cell)
        message='Hunter hit a mine!'
        return false
      }
      if(e.cell===this.player){message=this.lose('Caught by a hunter');return false}
      return true
    })
    return message
  }
}
if(typeof module!=='undefined')module.exports=Forest
