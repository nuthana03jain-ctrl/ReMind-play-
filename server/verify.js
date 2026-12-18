import {parentPort} from 'node:worker_threads'
import {parseHTML} from 'linkedom'
import {readFile} from 'node:fs/promises'
import {mount} from '../remind/play/app.js'

const html=await readFile(new URL('../remind/play/index.html',import.meta.url),'utf8')
parentPort.on('message',({attempt,moves})=>{
  try{
    const {document}=parseHTML(html)
    parentPort.postMessage(mount(document,{attempt,moves}))
  }catch{
    parentPort.postMessage(null)
  }
})
