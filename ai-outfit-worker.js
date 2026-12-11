const MODEL = "@cf/black-forest-labs/flux-2-klein-4b";
const ALLOWED_ORIGIN = "https://earpluguk-cmyk.github.io";
const cors = {"Access-Control-Allow-Origin":ALLOWED_ORIGIN,"Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization","Vary":"Origin"};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}})}
function decodeDataUrl(value){const match=typeof value==="string"?value.match(/^data:image\/(png|jpeg|webp);base64,/i):null;if(!match)throw new Error("A selected product reference image is invalid.");const raw=atob(value.slice(value.indexOf(",")+1)),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return {bytes,mime:"image/"+match[1].toLowerCase()}}
export default {
 async fetch(request,env){
  const origin=request.headers.get("Origin")||"";
  if(origin!==ALLOWED_ORIGIN)return new Response("Forbidden",{status:403});
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{...cors,"Access-Control-Max-Age":"86400"}});
  if(request.headers.get("Authorization")!=="Bearer "+env.AI_ACCESS_TOKEN)return json({error:"Access token not accepted."},401);
  const requestUrl=new URL(request.url);
  if(request.method==="GET"&&requestUrl.searchParams.has("image")){
   try{
    const source=new URL(requestUrl.searchParams.get("image"));
    if(source.protocol!=="https:"||source.username||source.password||source.hostname==="localhost"||source.hostname.endsWith(".localhost")||/^\d{1,3}(\.\d{1,3}){3}$/.test(source.hostname))return json({error:"Only public HTTPS image URLs can be processed."},400);
    const remote=await fetch(source.toString(),{headers:{"Accept":"image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8","User-Agent":"MyWardrobeImageProcessor/1.0"},redirect:"follow"});
    const finalUrl=new URL(remote.url||source.toString());
    if(!remote.ok||finalUrl.protocol!=="https:"||finalUrl.hostname==="localhost"||finalUrl.hostname.endsWith(".localhost")||/^\d{1,3}(\.\d{1,3}){3}$/.test(finalUrl.hostname))return json({error:"This retailer image could not be retrieved. Upload the photo directly instead."},422);
    const type=(remote.headers.get("content-type")||"").split(";")[0].toLowerCase();
    if(!type.startsWith("image/"))return json({error:"The retailer link did not return an image. Upload the photo directly instead."},415);
    const length=Number(remote.headers.get("content-length")||0);
    if(length>5_000_000)return json({error:"This retailer image is too large. Upload a smaller photo instead."},413);
    const bytes=await remote.arrayBuffer();
    if(bytes.byteLength>5_000_000)return json({error:"This retailer image is too large. Upload a smaller photo instead."},413);
    return new Response(bytes,{status:200,headers:{...cors,"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
   }catch(error){return json({error:"This retailer image could not be processed. Upload the photo directly instead."},422)}
  }
  if(request.method==="GET")return json({ready:true,model:MODEL});
  if(request.method!=="POST")return json({error:"Method not allowed."},405);
  try{
   const body=await request.json();
   let selectedItems=Array.isArray(body.selectedItems)?body.selectedItems.slice(0,40):[];
   let itemReferences=Array.isArray(body.itemReferences)?body.itemReferences.slice(0,4):[];
   // Keep the existing published app working during the coordinated Worker/app rollout.
   if(!selectedItems.length&&typeof body.itemsImage==="string"){
    const legacyNames=Array.isArray(body.itemNames)?body.itemNames.filter(name=>typeof name==="string").slice(0,20):[];
    selectedItems=[{id:"legacy-contact-sheet",name:legacyNames.join(", ")||"Selected wardrobe products"}];
    itemReferences=[{label:"Legacy selected-product contact sheet",itemIds:["legacy-contact-sheet"],image:body.itemsImage}];
   }
   if(!selectedItems.length)return json({error:"Select at least one wardrobe product before generating."},400);
   if(!itemReferences.length)return json({error:"No selected product photographs reached the AI service. Please try again."},400);
   const selectedIds=selectedItems.map(item=>String(item?.id||""));
   if(selectedIds.some(id=>!id)||new Set(selectedIds).size!==selectedIds.length)return json({error:"The selected product list is incomplete or contains duplicates. Reopen the outfit and try again."},400);
   const referencedIds=itemReferences.flatMap(reference=>Array.isArray(reference?.itemIds)?reference.itemIds.map(String):[]);
   if(referencedIds.length!==selectedIds.length||new Set(referencedIds).size!==referencedIds.length||selectedIds.some(id=>!referencedIds.includes(id)))return json({error:"The product photographs do not match the selected wardrobe items. Nothing was generated; please try again."},400);
   const decodedReferences=[];
   let totalBytes=0;
   for(let index=0;index<itemReferences.length;index++){
    const reference=itemReferences[index];
    const decoded=decodeDataUrl(reference.image);
    if(decoded.bytes.byteLength>2_000_000)return json({error:"A selected product photograph is too large. Try a smaller photo."},413);
    totalBytes+=decoded.bytes.byteLength;
    decodedReferences.push({...decoded,label:String(reference.label||"Selected products").slice(0,60),itemIds:reference.itemIds.map(String)});
   }
   if(totalBytes>6_000_000)return json({error:"The selected product photographs are too large to send together. Try fewer or smaller photos."},413);
   const inventory=selectedItems.map(item=>{
    const name=String(item.name||"Selected product").slice(0,100);
    const type=String(item.type||"").slice(0,40);
    const colours=Array.isArray(item.colours)?item.colours.map(value=>String(value).slice(0,30)).slice(0,5).join(", "):"";
    const brand=String(item.brand||"").slice(0,50);
    return "- "+name+(type?" ("+type+")":"")+(colours?"; colour: "+colours:"")+(brand?"; brand: "+brand:"")+" [wardrobe ID: "+String(item.id)+"]";
   }).join("\n");
   const referenceMap=decodedReferences.map((reference,index)=>"IMAGE "+index+" contains only these selected wardrobe product(s): "+reference.itemIds.map(id=>{const item=selectedItems.find(entry=>String(entry.id)===id);return item?String(item.name||"Selected product"):id}).join(", ")+".").join("\n");
   const form=new FormData();
   form.append("prompt","Create a premium, realistic luxury menswear boutique product display. The attached reference images are product evidence, not mood boards. The selected wardrobe inventory is the complete and exclusive product list:\n"+inventory+"\n\nReference image map:\n"+referenceMap+"\n\nSTRICT PRODUCT RULES: Include every selected wardrobe product represented by the reference images. Reproduce each product's actual visible colour, silhouette, material, cut, seams, logos and proportions as closely as possible. Do not omit, replace, redesign, recolour, merge or duplicate any selected product. Do not add any product that is not in the selected inventory. No extra clothing, shoes, watches, bags, jewellery, hats, belts, sunglasses, accessories, mannequins or styling props. Do not infer additional items from the outfit name. Do not use any previous generation or external template as a product source. If a reference board contains several products, preserve every separate product shown on it. The image references are the only source of product identity.\n\nPRESENTATION ONLY: Arrange the selected pieces neatly on individual hangers and display plinths in a refined luxury menswear boutique with warm champagne lighting, creamy beige stone and marble stepped shelving, a softly illuminated boutique alcove and subtle vertical wood-slat detail. Adapt the layout to the number of selected products without changing the products themselves. No human model, no extra props, no captions, no labels, and no additional product styling. ABSOLUTELY NO TEXT OR GRAPHICS anywhere in the image: no branding, logos, lettering, words, numbers, symbols, labels, tags, watermarks or writing on products, hangers, shelves or background. Keep hangers plain and unbranded. Outfit name (presentation context only): "+String(body.outfitName||"My outfit").slice(0,80)+".");
   for(let index=0;index<decodedReferences.length;index++){
    const reference=decodedReferences[index];
    form.append("input_image_"+index,new Blob([reference.bytes],{type:reference.mime}),"selected-products-"+index+"."+reference.mime.split("/")[1]);
   }
   form.append("width","1024");form.append("height","1024");form.append("guidance","4");
   const serialized=new Response(form);
   const output=await env.AI.run(MODEL,{multipart:{body:serialized.body,contentType:serialized.headers.get("content-type")}});
   const image=output?.image||output;
   if(!image)return json({error:"The image service returned no image. Please try again."},502);
   return new Response(image,{status:200,headers:{...cors,"Content-Type":"image/png","Cache-Control":"no-store"}});
  }catch(error){return json({error:error?.message||"Image generation failed."},500)}
 }
};