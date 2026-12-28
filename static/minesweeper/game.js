// Edit these defaults for every forest. Times are seconds, probabilities are 0–1.
// Each row overrides only the settings listed, starting at its "from" level.
const levels=[
  {
    from:1, // First level using these settings. Keep rows in ascending order.

    // Both arrays use this order: trail, trail edge, hard trail, deep forest.
    mineRates:[.12,.15,.20,.25], // Chance of a mine per eligible tile in each terrain.
    pickupRates:[0,.03,.09,.15], // Target pickup chance per tile. Mines and pickups cannot share a tile.
    jitter:true, // Randomly shift selected trail coordinates by up to one tile.
    mirrorChance:.5, // Chance to flip the map, rolled separately for horizontal and vertical flips.
    alternateObjectiveChance:.5, // Chance to use the alternate location, rolled separately for the key and gate.
    shortcutChance:1, // Chance to add one of two extra hard trails.

    seconds:300, // Starting time at this row's first level. Setting it again restarts the countdown scaling.
    secondsLostPerLevel:20, // Seconds removed for each level since the last row that set seconds.
    minSeconds:90, // Lowest starting time after level adjustments.
    kits:2, // Defuse kits available at the start.
    scans:1, // Scans available at the start.

    spawnPoints:0, // Number of portals on the map. Set to 0 to remove them.
    huntersPerPoint:1, // Total hunters each portal can produce, including hunters that die.
    firstSpawn:5, // Seconds from revealing a portal until its first hunter appears while play is active.
    spawnInterval:48, // Base seconds between later hunters from the same portal.
    intervalReduction:3, // Subtract this many seconds times the level number, including level 1.
    minInterval:22, // Shortest allowed interval between hunters in seconds.

    hunterStep:2.8, // Base seconds between moves after the first step. Lower values mean faster hunters.
    stepReduction:.15, // Subtract this many seconds times the level number, including level 1.
    minStep:1, // Shortest allowed delay between moves in seconds.
    smartFromLevel:4 // From this level all hunters avoid mines when more than three tiles away from you. Earlier, every second hunter does.
  },
  {
    from: 2,
    kits:1,
    scans:0,
    spawnPoints:1
  },
  {
    from: 3,
    huntersPerPoint:2
  },
  {
    from: 4,
    spawnPoints:2
  },
  {
    from: 9,
    mineRates:[.14,.17,.22,.27], // Chance of a mine per eligible tile in each terrain.
  }
]
function settingsFor(level){
  const config={}
  for(const row of levels){
    if(level<row.from)continue
    if(row.seconds!==undefined)config.timerStart=row.from
    Object.assign(config,row)
  }
  return config
}

function randomStream(seed) {
  return () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
const distance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
const goodies=['kit','scan','hourglass']
const markerCycle=[null,'Flag','Defuse','Scan']
const liveMine=c=>c.mine&&!c.blast
class Forest {
  constructor(level=1,seed=crypto.getRandomValues(new Uint32Array(1))[0],spawnLimit,config=settingsFor(level)) {
    this.config=config
    const {mineRates,pickupRates,spawnPoints}=config
    for(const rates of [mineRates,pickupRates]){
      if(rates.length!==4||!rates.every(n=>Number.isFinite(n)&&n>=0&&n<=1))
        throw new RangeError('Expected four probabilities between 0 and 1')
    }
    if(!Number.isInteger(spawnPoints)||spawnPoints<0)throw new RangeError('Invalid spawnPoints')
    this.level=level
    this.seed=seed
    this.kits=config.kits
    this.scans=config.scans
    this.seconds=Math.max(config.minSeconds,config.seconds-config.secondsLostPerLevel*(level-config.timerStart))
    this.spawnLimit=spawnLimit??config.huntersPerPoint
    this.events=new Set()
    this.enemies=[]
    this.cells=new Map()
    const rand=randomStream(seed)
    const vary=n=>!config.jitter?n:n+Math.floor(rand()*3)-1
    // Winding trails join at clearings. Their edges grade into dense thickets.
    const start=[2,8],key=[vary(8),1],gate=[22,3],spawn=[vary(16),10]
    const junction=[vary(6),vary(5)],fork=[vary(13),vary(4)]
    const south=[vary(9),9],east=[20,vary(8)]
    const west=[6,2],ridge=[11,vary(2)]
    const lowerKey=config.alternateObjectiveChance>0&&rand()<config.alternateObjectiveChance,lowerGate=config.alternateObjectiveChance>0&&rand()<config.alternateObjectiveChance
    const flipX=config.mirrorChance>0&&rand()<config.mirrorChance,flipY=config.mirrorChance>0&&rand()<config.mirrorChance
    const width=this.width=config.portrait?22:25
    const height=this.height=config.portrait?14:12
    // Scale trail landmarks from the original 25 by 12 layout before mirroring.
    const transform=([x,y])=>{
      x=Math.round(x*(width-1)/24)
      y=Math.round(y*(height-1)/11)
      return [flipX?width-1-x:x,flipY?height-1-y:y]
    }
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const id=y*width+x
      this.cells.set(id,{id,x,y,band:3})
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
            c.band=Math.min(c.band,hard||d===2 ? 2 : d===1 ? 1 : 0)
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
    if(config.shortcutChance>0&&rand()<config.shortcutChance)trail(rand()<.5?[[2,6],[2,2],key]:[start,[4,10],south],true)
    const place=(point,item)=>{
      const c=this.at(...transform(point))
      c.item=item
      return c
    }
    this.player=place(start)
    this.key=place(lowerKey?south:key,'key')
    this.gate=place(lowerGate?east:gate,'gate')
    this.portals=[]
    const addPortal=cell=>{
      cell.item='spawn'
      this.portals.push({cell,spawned:0,remaining:config.firstSpawn})
    }
    if(spawnPoints)addPortal(this.at(...transform(spawn)))
    if(spawnPoints>1){
      const free=[...this.cells.values()].filter(c=>!c.item&&distance(c,this.player)>1)
      if(spawnPoints>free.length+1)throw new RangeError('Too many spawn points for the board')
      while(this.portals.length<spawnPoints)addPortal(free.splice(Math.floor(rand()*free.length),1)[0])
    }
    for(const c of this.cells.values()){
      c.near=[]
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        const n=this.at(c.x+i,c.y+j)
        if(n&&n!==c)c.near.push(n)
      }
    }
    // The objectives sit on the easy centerline inside an intermediate ring.
    for(const objective of [this.key,this.gate]){
      for(const n of objective.near)n.band=1
    }
    for(const c of this.cells.values())c.risk=mineRates[c.band]
    // Reject layouts that require taking damage or spending a tool.
    for(let attempt=0;;attempt++){
      for(const c of this.cells.values())
        c.mine=!c.item&&distance(c,this.player)>1&&rand()<c.risk
      if(this.path(this.player,this.key,c=>!c.mine&&c!==this.gate)&&
         this.path(this.key,this.gate,c=>!c.mine))break
      // Very dense configurations may never roll a safe path.
      if(attempt===31){
        for(const c of this.path(this.player,this.key,c=>c!==this.gate))c.mine=false
        for(const c of this.path(this.key,this.gate,()=>true))c.mine=false
        break
      }
    }
    // A single tile cannot contain both a mine and a pickup. Adjust for the
    // safe fraction so each band has the requested overall pickup probability.
    for(const c of this.cells.values()){
      if(c.mine||c.item||c===this.player)continue
      const safeChance=distance(c,this.player)<=1?1:1-c.risk
      if(rand()<pickupRates[c.band]/safeChance)
        c.item=goodies[Math.floor(rand()*goodies.length)]
    }
    this.reveal(this.player)
  }
  at(x,y){return x>=0&&x<this.width?this.cells.get(y*this.width+x):undefined}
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
    if(!hit)this.events.add('chord')
    return hit?this.lose('Mine hit'):message
  }
  lose(reason){
    this.end=reason
    return reason
  }
  portalActive(portal){
    return portal.cell.open&&portal.spawned<this.spawnLimit&&!this.end
  }
  get spawnActive(){
    return this.portals.some(p=>this.portalActive(p))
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
        this.events.add(c.tool?'setTool':'flag')
        return pickup||(next?next+' set':'Marker cleared')
      }
      if(mode==='Flag'){
        c.flag=!c.flag
        this.events.add('flag')
        c.tool=null
        return pickup||(c.flag?'Flag set':'Flag removed')
      }
    }
    if(mode==='Scan'){
      if([c,...c.near].every(n=>n.open||n.scanned))return 'Already surveyed'
      this.events.add('use')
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
      this.events.add('use')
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
        this.events.add('locked')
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
      if(step.item==='key'){
        this.events.add('key')
        this.hasKey=true
        message='Key found!'
      }
      if(goodies.includes(step.item)){
        this.events.add('pickup')
        this.lastPickup=step.item
      }
      if(step.item==='hourglass'){this.seconds+=20}
      if(step.item==='kit'){this.kits++}
      if(step.item==='scan'){this.scans++}
      if(step.item==='gate'){
        this.events.add('escape')
        this.end='Escaped'
      }
      if(step.item!=='spawn')step.item=null
    }
    return message
  }
  tick(dt){
    if(!this.started||this.end)return
    this.seconds-=dt
    if(this.seconds<=0){this.end='Time ran out';return}
    let message
    const cfg=this.config
    for(const portal of this.portals){
      if(!this.portalActive(portal))continue
      portal.remaining-=dt
      if(portal.remaining>0)continue
      portal.remaining=Math.max(cfg.minInterval,cfg.spawnInterval-cfg.intervalReduction*this.level)
      this.events.add('spawn')
      portal.spawned++
      const smart=portal.spawned%2===0||this.level>=cfg.smartFromLevel
      this.enemies.push({cell:portal.cell,smart,delay:2+dt})
      message='Enemy sighted. Stay away.'
    }
    this.enemies=this.enemies.filter(e=>{
      e.delay-=dt
      if(e.delay>0||this.end)return true
      e.delay=Math.max(cfg.minStep,cfg.hunterStep-this.level*cfg.stepReduction)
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
        this.events.add('bang')
        message='Hunter hit a mine!'
        return false
      }
      this.events.add('step')
      if(e.cell===this.player){message=this.lose('Caught by a hunter');return false}
      return true
    })
    return message
  }
}
Forest.settingsFor=settingsFor
if(typeof module!=='undefined')module.exports=Forest
