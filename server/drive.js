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
      result.issues=new Map()
      const normal=name=>name.trim().toLowerCase().replace(/\s+/g,' ')
      await Promise.all(Array.from({length:6},async(_,i)=>{
        const week=i+1
        const matches=folders.filter(f=>normal(f.name)==='week '+week&&f.mimeType===folderType)
        const videos=matches.length===1?await children(matches[0].id):[]
        for(const n of [1,2]){
          const slot='resource-'+week+'-'+(2*n-1)
          const name='Video '+n+'.mp4'
          const found=videos.filter(f=>normal(f.name)===normal(name))
          const file=found[0]
          const issue=!matches.length?'No visible Week '+week+' folder directly inside the connected folder.':
            matches.length>1?'Multiple Week '+week+' folders found. Give each week a unique folder.':
            !file?'No visible '+name+' directly inside Week '+week+'.':
            found.length>1?'Multiple copies of '+name+' found. Rename the extra copies.':
            file.mimeType==='application/vnd.google-apps.shortcut'?'This is a shortcut. Place the actual MP4 here.':
            file.mimeType!=='video/mp4'?'Drive does not recognise this file as MP4. Check the video format.':
            !file.capabilities?.canDownload?'Drive blocks the service account from reading video data. Keep access restricted and check download permissions for this file.':null
          if(issue)result.issues.set(slot,issue)
          else result.set(slot,file.id)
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
