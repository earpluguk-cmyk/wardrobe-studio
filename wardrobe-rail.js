
/* Uses the existing local IndexedDB records; photos never leave the device. */
(function(){
  const filters=['All','Jackets','Tops','Bottoms','Shoes','Accessories'];
  let active='All';
  const escRail=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  function bucket(item){
    const type=String(item.type||'').toLowerCase();
    if(/jacket|coat|outerwear|blazer|gilet|overshirt/.test(type))return 'Jackets';
    if(/shoe|trainer|sneaker|boot|loafer|footwear/.test(type))return 'Shoes';
    if(/trouser|jean|short|bottom|jogger|track/.test(type))return 'Bottoms';
    if(/hat|cap|belt|bag|watch|accessor/.test(type))return 'Accessories';
    return 'Tops';
  }
  window.renderWardrobeRail=function(source){
    const root=document.getElementById('wardrobeRail');
    if(!root)return;
    const items=(Array.isArray(source)?source:[])
      .filter(x=>x&&x.kind==='item'&&!x.archived&&x.status==='Owned')
      .sort((a,b)=>(b.created||b.updated||0)-(a.created||a.updated||0));
    const visible=active==='All'?items:items.filter(x=>bucket(x)===active);
    const filterHtml=filters.map(f=>'<button type="button" class="wardrobe-rail-filter '+(active===f?'active':'')+'" data-rail-filter="'+f+'">'+f+'</button>').join('');
    const pieces=visible.slice(0,24).map(item=>{
      const label=escRail(item.name||'Clothing item');
      const image=item.photo?'<div class="wardrobe-rail-image-wrap"><img class="wardrobe-rail-image" src="'+escRail(item.photo)+'" alt="'+label+'" loading="lazy"></div>':'<div class="wardrobe-rail-no-photo">?</div>';
      return '<button type="button" class="wardrobe-rail-piece" data-rail-item="'+escRail(item.id)+'" aria-label="View '+label+'"><span class="wardrobe-rail-hanger" aria-hidden="true"><i class="wardrobe-rail-hook"></i><i class="wardrobe-rail-shoulder"></i></span>'+image+'<span class="wardrobe-rail-name">'+label+'</span><span class="wardrobe-rail-meta">'+escRail(item.type||'Clothing')+'</span></button>';
    }).join('');
    root.innerHTML='<div class="wardrobe-rail-head"><div><div class="wardrobe-rail-kicker">YOUR PERSONAL COLLECTION</div><h2 class="wardrobe-rail-title">On the rail</h2></div><span class="wardrobe-rail-count">'+items.length+' owned pieces</span></div><div class="wardrobe-rail-filters" aria-label="Filter clothing">'+filterHtml+'</div><div class="wardrobe-rail-stage"><div class="wardrobe-rail-bar" aria-hidden="true"></div>'+(pieces?'<div class="wardrobe-rail-track">'+pieces+'</div>':'<div class="wardrobe-rail-empty"><strong>'+ (items.length?'Nothing in this section yet':'Your rail is waiting') +'</strong>'+(items.length?'Try another category.':'Add photos of your owned clothing and they will appear here automatically.')+'</div>')+'</div><div class="wardrobe-rail-foot"><span>Swipe to explore your collection</span><button type="button" class="wardrobe-rail-view" data-rail-view>View all clothing →</button></div>';
    root.querySelectorAll('[data-rail-filter]').forEach(button=>button.addEventListener('click',()=>{active=button.dataset.railFilter;window.renderWardrobeRail(source)}));
    root.querySelectorAll('[data-rail-item]').forEach(button=>button.addEventListener('click',()=>{if(typeof window.details==='function')window.details(button.dataset.railItem)}));
    const view=root.querySelector('[data-rail-view]');
    if(view)view.addEventListener('click',()=>{if(typeof window.go==='function')window.go('clothing')});
  };
})();
