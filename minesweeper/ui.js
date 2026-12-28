let gesture,touch,pressedPointer
let touchInput=window.matchMedia('(pointer: coarse)').matches
try{
  const saved=localStorage.getItem('boardControls')
  if(saved==='touch'||saved==='mouse')touchInput=saved==='touch'
}catch{} // Storage may be disabled.
let game,hunterOverride,mode='Move',hover,muted=false,audio
const modes=['Move','Flag','Defuse','Scan']
const flagHint='Right click a covered tile to set a flag.'
const modeHints={
  Move:flagHint,
  Flag:'Click a covered tile to set or remove a flag.',
  Defuse:'Click a covered tile to clear it.',
  Scan:'Click a tile to scan a 3 × 3 area.'
}
const eventHints={
  'Flag set':'Left + right click a number to clear unflagged neighbors.',
  'Defuse set':'Left click the defuser to activate.',
  'Scan set':'Left click the radar to activate.',
  'Remove the flag first':'Press 2 and click the flagged tile to remove it.',
  'Clear a connected path first':'Reveal tiles beside the open path.',
  'Clear a path to a tile beside the target first':'Reveal a tile next to the target.',
  'Choose a revealed tile':'Click both buttons on an open number.',
  'Match the number with flags first':'Match the number of neighboring flags to this number.',
  'Choose a covered tile':'Choose a covered tile.',
  'Already surveyed':'Choose an area with unscanned tiles.',
  'No kits left':'Collect a green bag to replenish defuses.',
  'No scans left':'Collect a radar to replenish scans.',
  'Gate locked':'Find the golden key to unlock the gate.',
  'Key found!':'Head for the stone gate.',
  'Hunter hit a mine!':'Hunter hit a mine!'
}
const modal=$('dialog')
function beep(freq,delay=0,duration=.16,end=freq,type='triangle',volume=.09){
  if(muted||!window.AudioContext)return
  audio??=new window.AudioContext()
  const osc=audio.createOscillator(),gain=audio.createGain()
  const start=audio.currentTime+delay,stop=start+duration
  osc.type=type
  osc.frequency.setValueAtTime(freq,start)
  osc.frequency.exponentialRampToValueAtTime(end,stop)
  gain.gain.setValueAtTime(0,start)
  gain.gain.linearRampToValueAtTime(volume,start+.006)
  gain.gain.exponentialRampToValueAtTime(.001,stop)
  osc.connect(gain).connect(audio.destination)
  osc.start(start)
  osc.stop(stop)
}
function playEvents(fallback){
  // Group simultaneous footsteps and pickups so they don't stack in volume.
  const events=game.events
  if(game.end==='Mine hit'){
    beep(330,0,.23,220)
    beep(220,.15,.55,75,'triangle',.15)
  }else if(game.end==='Caught by a hunter'){
    beep(135,0,.45,45,'sawtooth',.08)
  }else{
    const escape=events.has('escape')
    const key=escape||events.has('key')
    if(events.has('locked')){
      beep(660,0,.13,740)
      beep(990,.08,.16)
      beep(550,.17,.19)
      beep(330,.27,.32)
    }else if(key||events.has('pickup')){
      beep(660,0,.13,740)
      beep(990,.08,.25)
      if(key)beep(1320,.16,.32)
      if(escape)beep(1650,.24,.45)
    }
    if(events.has('use')){
      const delay=key ? .29 : events.has('pickup') ? .21 : 0
      beep(440,delay,.18,880)
      beep(1320,delay+.1,.16,1100,'sine')
    }
    if(events.has('spawn')){
      beep(180,0,.7,52,'sawtooth',.06)
      beep(187,0,.7,57,'triangle',.1)
    }
    if(events.has('step')){
      beep(145,0,.17,48,'triangle',.14)
      beep(95,.07,.12,56,'sawtooth',.025)
    }
    if(events.has('bang')){
      beep(320,0,.24,35,'sawtooth',.13)
      beep(130,0,.32,40,'sine',.2)
      beep(780,.09,.17)
      beep(1170,.17,.28)
    }
    if(events.has('chord')){
      beep(340)
      beep(340,.065)
    }
    if(events.has('flag'))beep(285,0,.12)
    if(events.has('setTool'))beep(420,0,.14)
    if(events.has('start')&&events.size===1)startChime()
    if(!events.size&&fallback)beep(fallback)
  }
  events.clear()
}
const pickupTips={
  kit:'Right-click twice to set Defuse. Left-click to activate.',
  scan:'Right-click three times to set radar. Left-click to activate.'
}
const touchHints=new Map([
  [flagHint,'Tap to flag. Swipe to uncover.'],
  [modeHints.Flag,'Tap to cycle markers.'],
  [modeHints.Defuse,'Swipe down on a covered tile to clear it.'],
  [modeHints.Scan,'Swipe down to scan a 3 × 3 area.'],
  [eventHints['Flag set'],'Tap again to defuse or scan.'],
  [eventHints['Defuse set'],'Swipe down on the defuse icon to activate.'],
  [eventHints['Scan set'],'Swipe down on the radar icon to activate.'],
  [eventHints['Remove the flag first'],'Tap the flag to cycle markers.'],
  [eventHints['Choose a revealed tile'],'Swipe down on an open number.'],
  [pickupTips.kit,'Select Defuse. Swipe down to activate.'],
  [pickupTips.scan,'Select Scan. Swipe down to activate.']
])
const pickupStatus={
  kit:'Defuse kit picked up.',
  scan:'Radar picked up.',
  hourglass:'+20 seconds.'
}
const spawnWarning='Enemy spawn location found. Stay vigilant.'
const enemyWarning='Enemy sighted. Stay away.'
function showStatus(message){
  const win=game.end==='Escaped'
  const objective=game.hasKey?'Key collected. Reach the gate.':'Find the key and reach the gate.'
  let left=pickupStatus[game.lastPickup]||objective
  const warning=game.enemies.length?enemyWarning:game.spawnActive?spawnWarning:null
  let tip=eventHints[message]||pickupTips[game.lastPickup]||warning||modeHints[mode]
  if(touchInput)tip=touchHints.get(tip)||tip
  if(message===spawnWarning||message===enemyWarning)tip=message
  if(game.end){
    left=win?'Forest escaped!':game.end
    tip=win?'Select the smiley to continue.':'Select the smiley for a new forest.'
  }
  const status=$('#hint')
  if(status.textContent!==left){
    status.textContent=left
    for(const animation of status.getAnimations())animation.cancel()
    status.animate([{color:'blue'},{color:'black'}],1000)
  }
  if($('#tip').textContent!==tip)$('#tip').textContent=tip
}
function canvasIcon(name){
  const c=document.createElement('canvas')
  icon(c,name)
  return c
}
function select(m,msg){
  mode=m
  const buttons=modes.slice(2).map((name,i)=>{
    const b=document.createElement('button')
    const defuse=name==='Defuse'
    const count=defuse?game.kits:game.scans
    const display=document.createElement('canvas')
    display.className='digits'
    counter(display,count,name+' remaining',2,defuse?'#42f579':'#409fff')
    b.append(canvasIcon(defuse?'kit':'scan'),display)
    b.title=name+' ('+(i+3)+')'
    b.setAttribute('aria-label',name+', '+count+' remaining')
    b.onclick=()=>{select(mode===name?'Move':name);beep(430)}
    b.classList.toggle('selected',m===name)
    b.setAttribute('aria-pressed',m===name)
    return b
  })
  $('#inventory').replaceChildren(...buttons)
  showStatus(msg)
}
function timer(){
  const s=Math.max(0,Math.ceil(game.seconds))
  counter($('#time'),s,'Seconds remaining')
}
function updateFace(){
  const mood=game.end==='Escaped'?'won':game.end?'lost':pressedPointer!=null?'pressed':''
  const reset=$('#reset')
  reset.title=mood==='won'?'Continue to next level':'New forest'
  reset.setAttribute('aria-label',reset.title)
  icon($('#reset canvas'),'smile',mood)
}
function needsResultDialog(){
  return game.end==='Caught by a hunter'
}
function update(){
  timer()
  let remaining=0
  for(const c of game.cells.values())remaining+=Number(c.mine)-Number(!!c.flag)
  counter($('#mines'),remaining,'Mines minus flags')
  counter($('#keys .digits'),game.hasKey?0:1,'Keys remaining',1,'#ffdf24')
  updateFace()
  draw(game,hover,gesture?.chord)
  if(needsResultDialog()&&!modal.open)show('result')
}
function center(){
  const box=$('main')
  box.scrollLeft=map.offsetLeft+map.clientWidth*(boardView.column(game.player)+.5)/boardView.cols-box.clientWidth/2
  box.scrollTop=map.offsetTop+map.clientHeight*(boardView.row(game.player)+.5)/boardView.rows-box.clientHeight/2
}
function mobileLayout(){
  return innerWidth<=610||window.matchMedia('(pointer: coarse)').matches
}
function resize(){
  const mobile=mobileLayout()
  const portrait=mobile&&innerHeight>innerWidth
  if(boardView.portrait!==portrait){
    pressedPointer=gesture=touch=hover=null
    updateFace()
    boardView.portrait=portrait
  }
  const {cols,rows}=boardView
  const padding=innerWidth<=800||innerHeight<=650?32:38
  const box=$('main'),panel=$('#window')
  if(mobile)panel.style.width=innerWidth+'px'
  // Measure the controls and margins separately from the resizable board.
  const overhead=panel.getBoundingClientRect().height-box.getBoundingClientRect().height
  const available=innerHeight-(mobile?Math.ceil(overhead)+2:innerHeight<=650?190:215)
  const fit=Math.min(48,(innerWidth-64)/cols,available/rows)
  const tile=mobile?Math.max(16,Math.min((box.clientWidth-2)/cols,available/rows)):Math.max(24,Math.floor(fit))
  const height=portrait?Math.max(tile,Math.min(available/rows,tile*1.35)):tile
  sizeMap(tile,height)
  box.style.height=(mobile?height*rows:Math.min(tile*rows,Math.max(100,available)))+(mobile?2:8)+'px'
  if(!mobile)panel.style.width=Math.min(innerWidth,tile*cols+padding)+'px'
  center()
  draw(game,hover)
}
function startChime(){
  beep(440,0,.16)
  beep(554,.09,.16)
  beep(660,.18,.18)
  beep(880,.32,.38)
}
function start(level){
  const firstLoad=!game
  const portrait=mobileLayout()&&innerHeight>innerWidth
  game=new Forest(level,undefined,hunterOverride,{...settingsFor(level),portrait})
  pressedPointer=gesture=touch=hover=null
  $('#level').textContent='Lv. '+String(level).padStart(2,'0')
  select('Move')
  update()
  resize()
  // Browsers may block sound until the first user gesture.
  if(firstLoad)game.events.add('start')
  else startChime()
}
function show(type){
  const win=game.end==='Escaped'
  $('h2').textContent=type==='help'?'How to play':type==='pause'?'Paused':game.end
  $('section').innerHTML=type==='help'?`
  <p><b>Find the key, then enter the stone gate.</b> The clock starts on your first move or tool use. A mine or a hunter ends your run.</p>
  <p><b>Move</b> with arrows, WASD or a left click. With touch controls (change in Pause), swipe down past the bottom edge of a covered tile to uncover it or use a selected tool. Swipe sideways to scroll. You can walk diagonally, cross exposed ground and step one tile into the unknown. Blank ground clears nearby safe tiles.</p>
  <p><b>Numbers</b> count mines in the eight surrounding tiles. Tap once on open ground to walk and collect items, or tap a covered tile to cycle through flag, defuse, radar and clear. Swipe down on a defuse or radar icon to activate it. With mouse controls, right-click a covered tile to cycle through flag, defuse, scan and clear. Left-click a defuse or scan icon to use it. Red exploded mines still count toward clues and act as flags. They are safe to cross.</p>
  <p><b>Press both mouse buttons</b> on a reachable open number with matching flags to move there and clear unflagged neighbors. A wrong flag can end the run. Swipe down on a revealed tile or press Space over it for the same action.</p>
  <p><b>Follow the clues.</b> Mine risks by terrain are ${game.config.mineRates.map(n=>Math.round(n*100)+"%").join(", ")}. The hidden key and gate lie on easy trails surrounded by intermediate tiles. The blue outline marks your position.</p>
  <p><b>Defuse</b> clears an adjacent tile. <b>Scan</b> surveys a 3 × 3 area. You automatically walk to a reachable safe neighbor before marking or using tools. Green frames mark pickups. Hourglasses add 20 seconds. Gold marks the key and gate. Pulsing red warns of a hunter or an active portal.</p>
  <p><b>Hunters</b> appear ${game.config.firstSpawn} seconds after you reveal a portal. Gold-marked hunters avoid mines at a distance. Within three tiles, every hunter charges directly at you. Change the number per portal in Pause.</p>
  <p>Use 1 for Move, 2 for Flag, 3 for Defuse and 4 for Scan, H for help and Esc to pause.</p>`:type==='pause'?'The forest and clock are frozen.':'Try a different route through the forest.'
  if(type==='pause'){
    const controls=document.createElement('label')
    const picker=document.createElement('select')
    picker.append(new Option('Mouse','mouse'),new Option('Touch','touch'))
    picker.value=touchInput?'touch':'mouse'
    picker.onchange=()=>{
      cancelPress()
      touchInput=picker.value==='touch'
      try{localStorage.setItem('boardControls',picker.value)}catch{}
      showStatus()
    }
    controls.append('Controls ',picker)
    $('section').append(document.createElement('hr'),controls)
    const label=document.createElement('label')
    const input=document.createElement('input')
    input.type='number'
    input.min=0
    input.value=game.spawnLimit
    input.style.width='5em'
    input.oninput=()=>{
      if(Number.isSafeInteger(input.valueAsNumber)&&input.valueAsNumber>=0)
        hunterOverride=game.spawnLimit=input.valueAsNumber
    }
    input.onchange=()=>{input.value=game.spawnLimit}
    label.append('Hunters per portal ',input)
    const info=document.createElement('p')
    info.textContent='Per portal, including previous spawns. Changes apply until reload. Set to 0 to stop new spawns.'
    $('section').append(document.createElement('hr'),label,info)
  }
  const actions=$('#actions')
  actions.replaceChildren()
  function add(title,fn){
    const b=document.createElement('button')
    b.textContent=title
    b.onclick=()=>{modal.close();if(fn)fn();else beep(520)}
    actions.append(b)
  }
  if(type==='help')add('Got it')
  else{
    if(!game.end)add('Resume')
    if(win)add('Close')
    add('New forest',()=>start(game.level))
  }
  modal.showModal()
}
function act(cell,tool=mode){
  if(modal.open||game.end||!cell)return
  const old=game.player
  const active=game.portals.filter(p=>game.portalActive(p)).length
  let msg=game.act(cell,tool)
  if(game.portals.filter(p=>game.portalActive(p)).length>active)msg=spawnWarning
  playEvents(340)
  if(old!==game.player&&tool!=='Cycle')center()
  select(tool==='Scan'||tool==='Defuse'?'Move':mode,msg)
  update()
}
function target(e,r=map.getBoundingClientRect()){
  const col=Math.floor((e.clientX-r.left)*boardView.cols/r.width)
  const row=Math.floor((e.clientY-r.top)*boardView.rows/r.height)
  return boardView.cell(game,col,row)
}
// A single button is not committed until release. Either button may lead
// a chord, and the second release must not turn into a separate action.
map.oncontextmenu=e=>e.preventDefault()
// Pointer up fires when the last button is released, including a chord.
map.onpointerdown=e=>{
  if(touchInput){
    // Suppress compatibility mouse events so a tap acts only once.
    e.preventDefault()
    if(!e.isPrimary){cancelPress();return}
    const rect=map.getBoundingClientRect()
    const cell=target(e,rect)
    if(!cell)return
    const bottom=rect.top+(boardView.row(cell)+1)*rect.height/boardView.rows
    touch={cell,x:e.clientX,y:e.clientY,bottom}
  }
  pressedPointer=e.pointerId
  updateFace()
}
function releaseFace(){
  pressedPointer=null
  updateFace()
}
window.onpointerup=e=>{
  if(e.pointerId!==pressedPointer)return
  releaseFace()
  if(!touch)return
  const {cell,x,y,bottom}=touch
  touch=null
  const dx=Math.abs(e.clientX-x),dy=e.clientY-y
  // Ignore small finger movements near the edge of a tile.
  if(e.clientY>=bottom&&dy>=5&&dy>dx){
    act(cell,cell.open?'Chord':cell.tool||mode)
  }else if(Math.hypot(dx,dy)<=8){
    act(cell,cell.open?'Move':'Cycle')
  }
}
map.onmousedown=e=>{
  if(touchInput)return // Ignore compatibility mouse events after taps.
  if(e.button!==0&&e.button!==2)return
  e.preventDefault()
  const cell=target(e)
  if(!cell)return
  gesture={cell,chord:(e.buttons&3)===3,button:e.button}
  hover=cell
  draw(game,hover,gesture.chord)
}
window.onmouseup=e=>{
  if(touchInput)return
  if(!gesture||e.button!==0&&e.button!==2)return
  const {cell,chord,button}=gesture
  gesture=null
  if(target(e)!==cell){draw(game,hover);return}
  act(cell,chord?'Chord':button===2?'Cycle':cell.tool||mode)
}
function cancelPress(){
  touch=null
  gesture=null
  releaseFace()
  draw(game)
}
window.onpointercancel=e=>{
  if(e.pointerId===pressedPointer)cancelPress()
}
window.onblur=cancelPress
map.onpointermove=e=>{
  const n=target(e)
  if(n!==hover&&e.pointerType==='mouse'){hover=n;draw(game,hover,gesture?.chord)}
}
map.onpointerleave=()=>{hover=null;draw(game)}
$('#reset').onclick=()=>start(game.end==='Escaped'?game.level+1:game.level)
$('#help').onclick=()=>show('help')
$('#pause').onclick=()=>show('pause')
$('#sound').onclick=()=>{
  muted=!muted
  icon($('#sound canvas'),muted?'mute':'sound')
  $('#sound').setAttribute('aria-label',muted?'Enable sound':'Mute sound')
  beep(550)
}
modal.onclose=()=>draw(game,hover)
modal.oncancel=e=>{if(needsResultDialog())e.preventDefault()}
window.onkeydown=e=>{
  if(modal.open)return
  const k=e.key.toLowerCase()
  if(k==='escape'||k==='p'){e.preventDefault();show('pause')}
  if(k===' '&&hover){e.preventDefault();act(hover,'Chord')}
  if(k==='h')show('help')
  if(modes[k-1])select(modes[k-1])
  const dir={w:[0,-1],arrowup:[0,-1],s:[0,1],arrowdown:[0,1],a:[-1,0],arrowleft:[-1,0],d:[1,0],arrowright:[1,0]}[k]
  if(dir){
    e.preventDefault()
    const [dx,dy]=boardView.portrait?[dir[1],-dir[0]]:dir
    act(game.at(game.player.x+dx,game.player.y+dy))
  }
}
document.onvisibilitychange=()=>{if(document.hidden&&game.started&&!game.end&&!modal.open)show('pause')}
window.onresize=resize
document.querySelectorAll('[data-icon]').forEach(c=>icon(c,c.dataset.icon))
start(1)
let last=performance.now()
setInterval(()=>{
  const now=performance.now(),dt=(now-last)/1000
  last=now
  if(modal.open||!game.started||game.end)return
  const msg=game.tick(dt)
  if(msg||game.end)showStatus(msg)
  playEvents()
  if(msg||game.end)update()
  else{
    timer()
    if(game.spawnActive||game.enemies.length)draw(game,hover,gesture?.chord)
  }
},80)
