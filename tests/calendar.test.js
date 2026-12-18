import {test} from 'node:test'
import assert from 'node:assert/strict'
import {score100,games,perfectScore} from '../remind/play/catalogue.js'
import {schedule,normaliseReport,standings} from '../server/rules.js'
test('Equal game weight across levels and legacy conversions',()=>{
  for(const level of [0,1,2]){
    assert.equal(games.reduce((n,g)=>n+score100(g.id,level,perfectScore(g.id,level)),0),1200)
  }
  const report=normaliseReport({members:[{name:'A',id:1}],cohorts:[{}],assignments:[],
    attempts:[['memory-flip',32],['number-rush',296],['memory-flip',32]].map(([game,points],i)=>({
      member:1,game,level:0,status:'completed',finished:'2026-12-18T10:20Z',points,ms:1000+i
    }))})
  assert.deepEqual(standings([{player:'A'}],report).map(x=>x.points),[70,93])
})
test('Starts are allowed from the opening date onward in India',()=>{
  const start=Date.parse('2027-01-01T18:30Z')
  const r=normaliseReport({members:[{name:'A',active:true,cohort:1}],attempts:[],assignments:[
    {cohort:1,game:'x',enabled:true,release_at:new Date(start).toISOString()},
    {cohort:1,game:'y',enabled:true,release_at:'2027-01-02T00:00Z'}]})
  const open=n=>schedule({name:'A',available:['x','y']},r,start+n).available
  assert.deepEqual(open(-1),[])
  assert.deepEqual(open(0),['x'])
  assert.deepEqual(open(86399999),['x'])
  assert.deepEqual(open(86400000),['x'])
})
