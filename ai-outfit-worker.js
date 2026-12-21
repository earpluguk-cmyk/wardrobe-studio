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
   if(body.mode==="latestAddition"&&selectedItems.length!==1)return json({error:"A latest-addition display requires exactly one wardrobe item."},400);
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
   const exactCount=selectedItems.length;
   const countByType=selectedItems.reduce((counts,item)=>{const type=String(item.type||"Other").trim()||"Other";counts[type]=(counts[type]||0)+1;return counts}, {});
   const countSummary=Object.entries(countByType).map(([type,count])=>count+" "+type).join(", ");
   const prompt=body.mode==="latestAddition"?"Create a refined luxury fashion product photograph showing ONE AND ONLY ONE item: the exact single wardrobe item in the attached reference photo. This is a single-item product portrait, not an outfit, not a styled look and not a lifestyle scene. The item must remain faithful to the reference: preserve its exact shape, proportions, colour, fabric or material, texture, stitching, seams, hardware, logos and every visible design detail. Do not redesign, recolour, embellish, simplify, replace, duplicate, crop off or invent any part of it. ABSOLUTELY NO PEOPLE: no models, faces, bodies, hands, arms, legs or human silhouettes. NO OTHER PRODUCTS OR OBJECTS: no additional clothes, shoes, bags, watches, jewellery, accessories, plants, furniture, books, bottles, flowers, decor, props, packaging or display clutter. The entire composition must contain only the one reference item and a beautiful architectural background. Create a quiet-luxury boutique display inspired by warm cream and beige travertine, pale natural stone, subtle vertical architectural detailing and a softly illuminated recessed wall. Use one or two elegant focused spotlights from above to illuminate the item, with gentle falloff, realistic soft shadows and restrained warm ambient lighting. Keep the background clean, calm, minimal and uncluttered; no shelves full of things, no extra garments, no busy scene. Centre the item as the unmistakable hero, large in frame, fully visible, sharply focused and naturally presented. For a garment, show that single garment alone, neatly displayed on one simple discreet hanger against the architectural backdrop, with no mannequin or person. For footwear, show only the exact footwear item/pair present in the reference, with no other products. For a watch or accessory, show only that exact item on a clean, integrated surface, with no additional props. Do not add a plinth, cube, box or stand unless it is an integral part of the original product. Use a sophisticated neutral palette that complements the actual item; do not recolour the product to match the background. Photorealistic, premium designer campaign quality, understated, polished and expensive — not a collage, not an ecommerce grid, not a fashion editorial with a model. No text, captions, logos added to the scene, labels, graphics, watermarks or borders. The reference photo is the sole authority for product identity. The result should look like one beautiful item displayed in a luxury boutique alcove, and absolutely nothing else.":"Create a premium, realistic luxury menswear boutique product display. The attached reference images are product evidence, not mood boards. The selected wardrobe inventory is the complete and exclusive product list:\n"+inventory+"\n\nEXACT PRODUCT COUNT — NON-NEGOTIABLE: The finished image must show EXACTLY "+exactCount+" separate products in total: "+countSummary+". There must be one visible product for every unique wardrobe ID below, with no exceptions. Treat each wardrobe ID as one product. Do not count a reference board, tile, hanger or display plinth as a product. If there are "+exactCount+" selected IDs, show "+exactCount+" products — not "+(exactCount+1)+", not "+Math.max(0,exactCount-1)+".\n\nReference image map:\n"+referenceMap+"\n\nCOMPLETE INVENTORY (one product per ID):\n"+selectedItems.map((item,index)=>String(index+1)+". "+String(item.name||"Selected product")+"; type: "+String(item.type||"unspecified")+"; colour: "+(Array.isArray(item.colours)?item.colours.join(", "):"unspecified")+"; brand: "+String(item.brand||"unspecified")+"; ID: "+String(item.id)).join("\n")+"\n\nSTRICT PRODUCT RULES: Include every listed ID exactly once. Never add any product that is not listed. Never omit, replace, redesign, recolour, merge, split or duplicate a selected product. Preserve the actual visible colour, silhouette, material, cut, seams, logos and proportions of each reference. Each selected item must remain a distinct, separately recognisable product. Do not infer additional items from the outfit name. No extra clothing, shoes, watches, bags, jewellery, hats, belts, sunglasses, accessories, mannequins or styling props. The references are the only source of product identity.\n\nPRESENTATION ONLY: Show exactly "+exactCount+" selected products, each separated clearly with empty space around it, in a refined luxury menswear boutique. Absolutely no hangers, hooks, rails, mannequin parts, garment racks or stray clothing fragments. Do not hang one item behind another. Clothing should be neatly folded or laid flat on its own separate clean cream display surface; shoes should be shown as the selected pair only, together in one clearly defined space; watches and small accessories should be shown alone on a small plain display plinth. Keep every product fully visible, unobstructed and distinct, with no overlap or items hidden behind other items. Use warm champagne lighting, creamy beige stone and marble stepped shelving, a softly illuminated boutique alcove and subtle vertical wood-slat detail. The background must remain empty and minimal. No human model, no extra props, no captions, no labels, and no additional product styling. ABSOLUTELY NO TEXT OR GRAPHICS anywhere in the image: no branding, lettering, words, numbers, symbols, labels, tags, watermarks or writing on products, shelves or background. Preserve any logo or markings that are genuinely visible on the selected product itself; do not invent or alter them. For any selected watch, reproduce the exact watch shown in its own reference image: same case shape and size, dial colour and layout, bezel, hands, indices, date window, bracelet/strap links, clasp and visible markings. Do not substitute a generic watch, invent a different dial, change the bracelet, or add a second watch. If the reference does not clearly show a detail, keep it subtle rather than inventing a new design. Outfit name (presentation context only): "+String(body.outfitName||"My outfit").slice(0,80)+".";
   form.append("prompt",prompt);
   for(let index=0;index<decodedReferences.length;index++){
    const reference=decodedReferences[index];
    form.append("input_image_"+index,new Blob([reference.bytes],{type:reference.mime}),"selected-products-"+index+"."+reference.mime.split("/")[1]);
   }
   form.append("width","1024");form.append("height","1024");form.append("guidance","4");
   const serialized=new Response(form);
   const output=await env.AI.run(MODEL,{multipart:{body:serialized.body,contentType:serialized.headers.get("content-type")}});
   let image=output?.image||output;
   if(!image)return json({error:"The image service returned no image. Please try again."},502);
   // Workers AI image models commonly return base64 text in output.image.
   // Sending that text as an image/png body creates a corrupt PNG that the app cannot open.
   if(typeof image==="string"){
    const encoded=image.startsWith("data:image/")?image.slice(image.indexOf(",")+1):image;
    try{
     const binary=atob(encoded.replace(/\s/g,""));
     const bytes=new Uint8Array(binary.length);
     for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
     image=bytes;
    }catch(error){
     return json({error:"The image service returned an invalid image encoding. Please try again."},502);
    }
   }else if(image instanceof ArrayBuffer){
    image=new Uint8Array(image);
   }else if(ArrayBuffer.isView(image)){
    image=new Uint8Array(image.buffer,image.byteOffset,image.byteLength);
   }
   if(!(image instanceof Uint8Array)||!image.byteLength)return json({error:"The image service returned an unreadable image. Please try again."},502);
   // FLUX.2 Klein 4B returns JPEG image bytes (not PNG). Detect the actual
   // file signature and send the matching MIME type so the app can decode it.
   const isPng=image.length>=8&&image[0]===137&&image[1]===80&&image[2]===78&&image[3]===71&&image[4]===13&&image[5]===10&&image[6]===26&&image[7]===10;
   const isJpeg=image.length>=3&&image[0]===255&&image[1]===216&&image[2]===255;
   const isWebp=image.length>=12&&image[0]===82&&image[1]===73&&image[2]===70&&image[3]===70&&image[8]===87&&image[9]===69&&image[10]===66&&image[11]===80;
   const imageType=isPng?"image/png":isJpeg?"image/jpeg":isWebp?"image/webp":null;
   if(!imageType)return json({error:"The image service returned an unsupported image format. Please try again."},502);
   return new Response(image,{status:200,headers:{...cors,"Content-Type":imageType,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
  }catch(error){return json({error:error?.message||"Image generation failed."},500)}
 }
};