const $=s=>document.querySelector(s)
const ctx=c=>c.getContext('2d')
const map=$('#map'),S=32
// Render at least two physical pixels per CSS pixel so thin strokes stay
// smooth even on a standard-density display.
const resolution=()=>Math.max(2,Math.ceil(window.devicePixelRatio||1))
// Rotate cell positions clockwise, leaving each tile's artwork upright.
const boardView={
  portrait:false,
  get cols(){return this.portrait?game.height:game.width},
  get rows(){return this.portrait?game.width:game.height},
  column(c){return this.portrait?game.height-1-c.y:c.x},
  row(c){return this.portrait?c.x:c.y},
  cell(f,col,row){return this.portrait?f.at(row,f.height-1-col):f.at(col,row)}
}
let iconAspect=1
function sizeMap(tile,height=tile){
  const pixels=Math.ceil(tile*resolution())
  const vertical=Math.ceil(height*resolution())
  iconAspect=tile/height
  map.width=pixels*boardView.cols
  map.height=vertical*boardView.rows
  map.style.width=tile*boardView.cols+'px'
  map.style.height=height*boardView.rows+'px'
  ctx(map).setTransform(pixels/S,0,0,vertical/S,0,0)
}
function rect(g,color,x,y,w,h){
  g.fillStyle=color
  g.fillRect(x,y,w,h)
}
// All icons share a 24-unit view box.
function sprite(g,name,x,y,size,mood){
  g.save()
  g.translate(x,y)
  if(g.canvas===map)g.scale(1,iconAspect)
  g.translate(-size/2,-size/2)
  g.scale(size/24,size/24)
  g.lineCap='round'
  g.lineJoin='round'
  const ink='#171820'
  function paint(shape,fill,stroke,width=1.6){
    if(fill){g.fillStyle=fill;g.fill(shape)}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke(shape)}
  }
  const path=(d,...style)=>paint(new Path2D(d),...style)
  function circle(cx,cy,r,...style){
    const shape=new Path2D()
    shape.arc(cx,cy,r,0,Math.PI*2)
    paint(shape,...style)
  }
  switch(name){
    case 'smile':
      circle(12,12,11,'#ffed18','#101010',1.4)
      if(mood==='won'){
        path('M3 8H21L19 12Q16 15 13 11L12 10L11 11Q8 15 5 12Z',ink)
      }else if(mood==='lost'){
        path('M6 7L10 11M6 11L10 7M14 7L18 11M14 11L18 7',null,ink,1.8)
      }else{
        path('M8.1 7.3V10M15.9 7.3V10',null,ink,2.3)
      }
      if(mood==='pressed')circle(12,16,3.4,ink)
      else if(mood==='lost')path('M6.5 18.5Q12 10 17.5 18.5',null,ink,2)
      else path('M5.9 14.1C8.3 20.4 15.7 20.4 18.1 14.1',null,ink,1.7)
      break
    case 'pine':
      rect(g,'#9f572f',10,18,4,5)
      path('M12 1L5 10H8L3 15H7L1 20H23L17 15H21L16 10H19Z','#35ad57',ink,1.2)
      path('M12 2L6.5 9H10L5 14H9L4 19H12Z','#9ee655')
      break
    case 'sound':case 'mute':
      path('M1 8H6L12 3V21L6 16H1Z',ink)
      path(name==='sound'?'M15 8Q19 12 15 16M18 4Q26 12 18 20':'M16 9L22 15M16 15L22 9',null,ink,2.4)
      break
    case 'pause':
      rect(g,ink,5,3,5,18)
      rect(g,ink,14,3,5,18)
      break
    case 'key':
      path('M10 10A6.4 6.4 0 1 1 14 14L11 17H8V20H5V22H1.5V18.5Z','#ffcf16','#563600',1.7)
      circle(17,7,2.2,'#fff7b0','#684700',1.5)
      path('M4 18L11 11',null,'#fff6a8',1.3)
      break
    case 'move':
      path('M4 1L20 15H13L17 22L13 23L9 16L4 21Z','white',ink,1.6)
      break
    case 'flag':
      path('M6 3V20M3 21H15M5 19H12',null,ink,2.2)
      path('M6 2Q10 0 14 3T22 3L20 13Q16 15 12 12T6 12Z','#f12528',ink,1.4)
      break
    case 'kit':
      path('M8 7V5Q8 2 11 2H13Q16 2 16 5V7',null,ink,2)
      path('M5 6H19L23 18Q23 22 19 22H5Q1 22 1 18Z','#169747',ink,1.6)
      path('M5 6H19L21 12L12 15L3 12Z','#55d879',ink,1.3)
      path('M10 12H14V17H10Z','#ffe170',ink,1.2)
      break
    case 'hourglass':
      path('M5 4H19Q19 9 14 12Q19 15 19 20H5Q5 15 10 12Q5 9 5 4Z','#e0fbff',ink)
      path('M8 7H16L12 12ZM7 19L12 15L17 19Z','#f19a00')
      path('M12 12V16',null,'#f19a00',1)
      path('M4 2H20V4H4ZM4 20H20V22H4Z','#eeac53',ink)
      break
    case 'scan':
      circle(12,12,10.5,'#07386a',ink)
      circle(12,12,8.7,null,'#45edff',1.6)
      circle(12,12,5,null,'#34bcff',1)
      path('M12 2V22M2 12H22',null,'#61eaff',1.3)
      path('M12 12L18 6',null,'white',2)
      circle(12,12,1.7,'white')
      break
    case 'gate':
      path('M2 22V11A10 10 0 0 1 22 11V22Z','#ffca26','#583000',1.8)
      path('M6 22V11A6 6 0 0 1 18 11V22Z','#7a3917','#412300')
      path('M12 6V21M7 13H17',null,'#442000',1.4)
      circle(12,14,2.6,'#ffe451')
      rect(g,'#ffe451',10.5,15,3,4)
      break
    case 'spawn':
      circle(12,12,10.5,'#541684',ink)
      path('M20 12A8 8 0 1 1 12 4C18 4 20 12 15 15S6 12 10 9Q13 7 14 11',null,'#ecacff',2.3)
      break
    case 'hunter':
      path('M2 3L7 7Q12 3 17 7L22 3L21 16L18 21L14 18L12 21L10 18L6 21L3 16Z','#901723',ink,1.8)
      path('M4 9L10 11V14H6ZM20 9L14 11V14H18Z','white')
      break
    case 'mine':
      path('M12 1V23M1 12H23M4 4L20 20M4 20L20 4',null,'black',2)
      circle(12,12,7.6,'black')
      circle(9,9,2,'white')
      break
  }
  g.restore()
}
function icon(c,name,mood){
  const size=48*resolution()
  c.width=c.height=size
  sprite(ctx(c),name,size/2,size/2,size,mood)
}
function counter(canvas,value,title,places=3,color='#ff160d'){
  if(canvas.dataset.value===String(value))return
  canvas.dataset.value=value
  canvas.setAttribute('aria-label',title+' '+value)
  const scale=2*resolution()
  canvas.width=(14*places+2)*scale
  canvas.height=25*scale
  const g=ctx(canvas)
  g.scale(scale,scale)
  const digits=value<0?'-'+String(-value).padStart(places-1,'0'):String(value).padStart(places,'0')
  const masks=[63,6,91,79,102,109,125,7,127,111]
  const segments=[[2,0,8,3],[9,2,3,8],[9,12,3,8],[2,19,8,3],[0,12,3,8],[0,2,3,8],[2,9,8,3]]
  for(let i=0;i<places;i++){
    const mask=masks[digits[i]]??64
    segments.forEach(([x,y,w,h],j)=>{
      rect(g,mask&(1<<j)?color:color+'33',2+i*14+x,1+y,w,h)
    })
  }
}
const clueColors=['','#0000ef','#007a00','#e40000','#000080','#800000','#008080','#000','#666']
function frame(g,c,color,width=2.7){
  g.strokeStyle=color
  g.lineWidth=width
  g.strokeRect(boardView.column(c)*S+width/2,boardView.row(c)*S+width/2,S-width,S-width)
}
function tile(g,c,x,y,pressed){
  if(c.open||pressed){
    rect(g,'#858585',x,y,S,S)
    rect(g,'#c0c0c0',x+1.2,y+1.2,S-1.2,S-1.2)
  }else{
    rect(g,'#808080',x,y,S,S)
    g.beginPath()
    g.moveTo(x,y)
    g.lineTo(x+S,y)
    g.lineTo(x,y+S)
    g.fillStyle='#fff'
    g.fill()
    rect(g,'#c0c0c0',x+3.4,y+3.4,S-6.8,S-6.8)
  }
  if(c.blast){
    rect(g,'#ff2424',x+1,y+1,S-1,S-1)
    sprite(g,'mine',x+16,y+16,25)
  }else if(c.flag)sprite(g,'flag',x+16,y+16,23)
  else if(c.tool)sprite(g,c.tool==='Defuse'?'kit':'scan',x+16,y+16,23)
  else if(c.open){
    const n=c.near.filter(t=>t.mine).length
    if(n){
      g.font='bold 27px Arial, sans-serif'
      g.textAlign='center'
      g.fillStyle=clueColors[n]
      g.fillText(String(n),x+16,y+25.5)
    }
    if(c.item){
      if(c.item!=='spawn')frame(g,c,c.item==='gate'||c.item==='key'?'#f3b300':'#00963b')
      if(n)sprite(g,c.item,x+24,y+24,14)
      else sprite(g,c.item,x+16,y+16,23)
    }
  }
}
function draw(f,hover,pressed){
  const g=ctx(map)
  for(const c of f.cells.values()){
    const preview=pressed&&hover?.open&&hover.near.includes(c)&&!c.open&&!c.flag
    tile(g,c,boardView.column(c)*S,boardView.row(c)*S,preview)
  }
  if(hover)frame(g,hover,'#555',1)
  const pulse=(1+Math.cos(performance.now()/180))/2
  const red='rgb('+Math.round(165+90*pulse)+', 8, 20)'
  for(const p of f.portals)if(f.portalActive(p))frame(g,p.cell,red,2.3+1.6*pulse)
  for(const e of f.enemies){
    const overClue=e.cell.open&&f.count(e.cell)>0
    const size=overClue?16:23
    const x=(overClue?9:16)+S*boardView.column(e.cell),y=(overClue?10:16)+S*boardView.row(e.cell)
    sprite(g,'hunter',x,y,size)
    if(e.smart)rect(g,'#ffd440',x-5,y-size*.42,10,3)
    frame(g,e.cell,red,2.3+1.6*pulse)
  }
  const shared=f.portals.some(p=>f.portalActive(p)&&p.cell===f.player)||f.enemies.some(e=>e.cell===f.player)
  frame(g,f.player,'#0055e5',shared?1.4:2.7)
}
