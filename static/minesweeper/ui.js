let gesture,touch,pressedPointer,pendingTap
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
  'Flag set':'Left + right click a number with matching flags to clear neighbors.',
  'Defuse set':'Left click the defuse icon to activate.',
  'Scan set':'Left click the radar icon to activate.',
  'Remove the flag first':'Press 2 and click the flagged tile to remove it.',
  'Clear a connected path first':'Reveal tiles beside the open path.',
  'Clear a path to a tile beside the target first':'Reveal a tile next to the target.',
  'Choose a revealed tile':'Click both buttons on an open number.',
  'Match the number with flags first':'Match the number of flags to the number on the tile.',
  'Choose a covered tile':'Choose a covered tile.',
  'Already surveyed':'Choose an area with unscanned tiles.',
  'No kits left':'Collect a green bag to replenish defuses.',
  'No scans left':'Collect a radar to replenish scans.',
  'Gate locked':'Find the golden key to unlock the gate.',
  'Key found!':'Head for the stone gate.',
  'Hunter hit a mine!':'Hunter hit a mine!'
}
const modal=$('dialog')
function beep(freq){
  if(muted||!window.AudioContext)return
  audio??=new AudioContext()
  const osc=audio.createOscillator(),gain=audio.createGain()
  osc.type='triangle'
  osc.frequency.value=freq
  gain.gain.value=.09
  gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.16)
  osc.connect(gain).connect(audio.destination)
  osc.start()
  osc.stop(audio.currentTime+.17)
}
const pickupTips={
  kit:'Right-click twice to set Defuse. Left-click to activate.',
  scan:'Right-click three times to set radar. Left-click to activate.'
}
const touchHints=new Map([
  [flagHint,'Tap to toggle a flag. Double-tap or swipe down to uncover.'],
  [modeHints.Flag,'Tap to toggle a flag.'],
  [modeHints.Defuse,'Double-tap a covered tile to clear it.'],
  [modeHints.Scan,'Double-tap to scan a 3 × 3 area.'],
  [eventHints['Flag set'],'Double-tap a matching number to clear neighbors.'],
  [eventHints['Defuse set'],'Double-tap the defuse icon to activate.'],
  [eventHints['Scan set'],'Double-tap the radar icon to activate.'],
  [eventHints['Remove the flag first'],'Tap the flag once to remove it.'],
  [eventHints['Choose a revealed tile'],'Double-tap an open number.'],
  [pickupTips.kit,'Select Defuse. Double-tap to activate.'],
  [pickupTips.scan,'Select Scan. Double-tap to activate.']
])
const pickupStatus={
  kit:'Defuse kit picked up. +2 defuses.',
  scan:'Radar picked up. +1 scan.',
  hourglass:'Hourglass picked up. +20 seconds.'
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
function resize(){
  const narrow=innerWidth<=610
  const mobile=narrow||window.matchMedia('(pointer: coarse)').matches
  const portrait=mobile&&innerHeight>innerWidth
  if(boardView.portrait!==portrait){
    clearTap()
    pressedPointer=gesture=touch=hover=null
    updateFace()
    boardView.portrait=portrait
  }
  const {cols,rows}=boardView
  const padding=innerWidth<=800||innerHeight<=650?32:38
  // Compact layout reserves two lines for status and a 1px board inset.
  const available=innerHeight-(mobile?106:innerHeight<=650?190:215)
  const width=innerWidth-(mobile?6:64)
  const fit=Math.min(48,Math.floor(width/cols),Math.floor(available/rows))
  const tile=Math.max(mobile?16:24,fit)
  sizeMap(tile)
  const box=$('main')
  box.style.height=(mobile?tile*rows:Math.min(tile*rows,Math.max(100,available)))+(mobile?2:8)+'px'
  $('#window').style.width=(mobile?innerWidth:Math.min(innerWidth,tile*cols+padding))+'px'
  center()
  draw(game,hover)
}
function start(level){
  clearTap()
  game=new Forest(level,undefined,hunterOverride)
  pressedPointer=gesture=touch=hover=null
  $('#level').textContent='Lv. '+String(level).padStart(2,'0')
  select('Move')
  update()
  center()
}
function show(type){
  clearTap()
  const win=game.end==='Escaped'
  $('h2').textContent=type==='help'?'How to play':type==='pause'?'Paused':game.end
  $('section').innerHTML=type==='help'?`
  <p><b>Find the key, then enter the stone gate.</b> The clock starts on your first move or tool use. A mine or a hunter ends your run.</p>
  <p><b>Move</b> with arrows, WASD or a left click. With touch controls (change in Pause), double-tap or swipe down on a covered tile to uncover it or use a selected tool. Swipe sideways to scroll. You can walk diagonally, cross exposed ground and step one tile into the unknown. Blank ground clears nearby safe tiles.</p>
  <p><b>Numbers</b> count mines in the eight surrounding tiles. Tap once to toggle a flag. With mouse controls, right-click a covered tile to cycle through flag, defuse, scan and clear. Left-click a defuse or scan icon to use it. Red exploded mines still count toward clues and act as flags. They are safe to cross.</p>
  <p><b>Press both mouse buttons</b> on a reachable open number with matching flags to move there and clear unflagged neighbors. A wrong flag can end the run. Double-tap or swipe down on a revealed tile or press Space over it for the same action.</p>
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
    b.onclick=()=>{modal.close();beep(520);fn?.()}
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
  beep(game.end&&game.end!=='Escaped'?95:game.hasKey?600:340)
  if(old!==game.player&&tool!=='Cycle')center()
  select(tool==='Scan'||tool==='Defuse'?'Move':mode,msg)
  update()
}
function target(e){
  const r=map.getBoundingClientRect()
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
    touch={cell:target(e),x:e.clientX,y:e.clientY}
  }
  pressedPointer=e.pointerId
  updateFace()
}
function releaseFace(){
  pressedPointer=null
  updateFace()
}
// Wait briefly before flagging so a double-tap never places a marker first.
function clearTap(){
  clearTimeout(pendingTap?.timer)
  pendingTap=null
}
function commitTap(){
  const cell=pendingTap?.cell
  clearTap()
  if(cell&&!cell.open)act(cell,'Flag')
}
function activateTile(cell){
  act(cell,cell.open?'Chord':cell.tool||mode)
}
window.onpointerup=e=>{
  if(e.pointerId!==pressedPointer)return
  releaseFace()
  if(!touch)return
  const {cell,x,y}=touch
  touch=null
  if(!cell)return
  const dx=Math.abs(e.clientX-x),dy=e.clientY-y
  if(Math.hypot(dx,dy)<=8){
    if(pendingTap?.cell===cell){
      clearTap()
      activateTile(cell)
    }else{
      commitTap()
      pendingTap={cell,timer:setTimeout(commitTap,300)}
    }
  }else if(dy>=16&&dy>dx){
    commitTap()
    activateTile(cell)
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
  clearTap()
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
resize()
let last=performance.now()
setInterval(()=>{
  const now=performance.now(),dt=(now-last)/1000
  last=now
  if(modal.open||!game.started||game.end)return
  const msg=game.tick(dt)
  if(msg||game.end)showStatus(msg)
  if(msg)beep(135)
  if(msg||game.end)update()
  else{
    timer()
    if(game.spawnActive||game.enemies.length)draw(game,hover,gesture?.chord)
  }
},80)
