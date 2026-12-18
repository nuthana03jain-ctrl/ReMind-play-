import {Worker} from 'node:worker_threads'
import {availableParallelism} from 'node:os'

const error=status=>Object.assign(Error('Verification failed'),{status})
export function scoring(server){
  const workers=new Set(),queue=[]
  const capacity=Math.max(1,Math.min(2,availableParallelism()-1))
  let closed=false
  function dispatch(){
    while(queue.length&&!closed){
      let worker=[...workers].find(w=>!w.job)
      if(!worker){
        if(workers.size>=capacity)return
        worker=new Worker(new URL('./verify.js',import.meta.url),{execArgv:[]})
        workers.add(worker)
        worker.on('message',points=>{
          const job=worker.job
          worker.job=null
          if(Number.isInteger(points)&&points>=0&&points<=100)job.resolve(points)
          else job.reject(error(422))
          dispatch()
        })
        worker.on('error',()=>worker.terminate())
        worker.on('exit',()=>{
          workers.delete(worker)
          worker.job?.reject(error(503))
          dispatch()
        })
      }
      worker.job=queue.shift()
      worker.postMessage(worker.job.payload)
    }
  }
  server.once('close',()=>{
    closed=true
    for(const job of queue.splice(0))job.reject(error(503))
    for(const worker of workers)worker.terminate()
  })
  return (attempt,moves)=>new Promise((resolve,reject)=>{
    if(closed||queue.length>=100)return reject(error(503))
    queue.push({payload:{attempt,moves},resolve,reject})
    dispatch()
  })
}
