const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const source=require('node:fs').readFileSync(require.resolve('./ui'),'utf8')

function board(coarse,saved){
  const actions=[],cell={open:false},map={}
  let timer
  const window={matchMedia:()=>({matches:coarse})}
  const context=vm.createContext({
    window,map,cell,document:{querySelectorAll:()=>[]},$:()=>({}),
    localStorage:{getItem:()=>saved},performance,setInterval(){},
    setTimeout(fn){timer=fn},clearTimeout(){timer=null},
    record:tool=>actions.push(tool)
  })
  vm.runInContext(source+`
    function start(){}
    function resize(){}
    function updateFace(){}
    function draw(){}
    function target(){return cell}
    function act(c,tool){record(tool)}
  `,context)
  function tap(){
    const e={pointerType:coarse?'touch':'mouse',pointerId:1,isPrimary:true,
      clientX:10,clientY:10,button:0,buttons:1,preventDefault(){}}
    map.onpointerdown(e)
    window.onpointerup(e)
    // Some browsers also deliver a compatibility click sequence.
    map.onmousedown(e)
    window.onmouseup(e)
  }
  return {tap,cell,actions,flush:()=>timer?.()}
}

test('single taps only toggle flags, even with compatibility mouse events',()=>{
  const b=board(true)
  b.tap()
  assert.deepEqual(b.actions,[])
  b.flush()
  b.tap()
  b.flush()
  b.cell.open=true
  b.tap()
  b.flush()
  assert.deepEqual(b.actions,['Flag','Flag'])
})

test('double taps reveal, activate and chord once each',()=>{
  const b=board(true)
  for(const state of [{},{tool:'Defuse'},{open:true,tool:null}]){
    Object.assign(b.cell,state)
    b.tap()
    b.tap()
    b.flush()
  }
  assert.deepEqual(b.actions,['Move','Defuse','Chord'])
})

test('desktop defaults to mouse and saved controls override pointer type',()=>{
  for(const [coarse,saved,expected] of [[false,undefined,'Move'],[false,'touch','Flag'],[true,'mouse','Move']]){
    const b=board(coarse,saved)
    b.tap()
    b.flush()
    assert.deepEqual(b.actions,[expected])
  }
})
