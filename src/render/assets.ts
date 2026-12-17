// Sprite registry: replace files under public/assets/original without altering game rules.
declare global { interface Window { __RAMEN_ASSET_DATA__?: Record<string,string> } }
export const assetUrl=(id:string)=>window.__RAMEN_ASSET_DATA__?.[id]??(import.meta.env.BASE_URL+'assets/original/'+id+'.png')
const assets=new Map<string,HTMLImageElement>()
export const sprite=(id:string)=>{
 if(!assets.has(id)){const i=new Image();i.src=assetUrl(id);assets.set(id,i)}
 return assets.get(id)!
}
export function preloadAssets(ids:string[]){for(const id of ids)sprite(id)}
