import {JWT} from 'google-auth-library'

const files='https://www.googleapis.com/drive/v3/files'
const folderType='application/vnd.google-apps.folder'

// Resolve only named slots in the configured folder. Never accept Drive IDs from participants.
export function driveLibrary(env,request=fetch,authorize){
  const root=env.REMIND_DRIVE_FOLDER_ID?.trim()
  if(!root||!env.REMIND_DRIVE_CREDENTIALS)return null
  let client
  authorize??=headers
  async function headers(){
    if(!client){
      const {client_email,private_key}=JSON.parse(env.REMIND_DRIVE_CREDENTIALS)
      if(!client_email||!private_key||!/^[-\w]+$/.test(root))throw Error('Invalid Drive configuration')
      client=new JWT({email:client_email,key:private_key,scopes:['https://www.googleapis.com/auth/drive.readonly']})
    }
    const {token}=await client.getAccessToken()
    return {Authorization:'Bearer '+token}
  }
  return {
    async index(){
      const signal=AbortSignal.timeout(5000)
      const auth=await authorize()
      async function children(id){
        const params=new URLSearchParams({q:"'"+id+"' in parents and trashed=false",
          supportsAllDrives:'true',includeItemsFromAllDrives:'true',pageSize:'1000',
          fields:'nextPageToken,incompleteSearch,files(id,name,mimeType,capabilities(canDownload))'})
        const response=await request(files+'?'+params,{headers:auth,signal})
        if(!response.ok)throw Error('Cannot list Drive folder')
        const data=await response.json()
        if(data.nextPageToken||data.incompleteSearch)throw Error('Incomplete Drive listing')
        return data.files
      }
      // Listing children alone can return an empty list for an inaccessible folder.
      const info=await request(files+'/'+root+'?supportsAllDrives=true&fields=mimeType,trashed,capabilities(canListChildren)',{headers:auth,signal})
      if(!info.ok)throw Error('Drive folder unavailable')
      const folder=await info.json()
      if(folder.trashed||folder.mimeType!==folderType||!folder.capabilities?.canListChildren)
        throw Error('Cannot read Drive folder')
      const folders=await children(root)
      const result=new Map()
      await Promise.all(Array.from({length:6},async(_,i)=>{
        const week=i+1
        const matches=folders.filter(f=>f.name==='Week '+week&&f.mimeType===folderType)
        if(matches.length!==1)return
        const videos=await children(matches[0].id)
        for(const n of [1,2]){
          const found=videos.filter(f=>f.name==='Video '+n+'.mp4')
          if(found.length===1&&found[0].mimeType==='video/mp4'&&found[0].capabilities?.canDownload)
            result.set('resource-'+week+'-'+(2*n-1),found[0].id)
        }
      }))
      return result
    },
    async stream(id,range){
      return request(files+'/'+encodeURIComponent(id)+'?alt=media&supportsAllDrives=true',{
        headers:{...await authorize(),...(range?{Range:range}:{})}
      })
    }
  }
}
