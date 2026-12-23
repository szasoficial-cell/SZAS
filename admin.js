
(function(){
 const $=id=>document.getElementById(id);
 const client=window.supabase.createClient(
   window.SZAS_SUPABASE_URL,
   window.SZAS_SUPABASE_PUBLISHABLE_KEY
 );

 let currentUser=null;
 let cached=[];
 let productColors=[];
 let galleryItems=[];

 const slugify=s=>s.normalize('NFD')
   .replace(/[\u0300-\u036f]/g,'')
   .toLowerCase()
   .replace(/[^a-z0-9]+/g,'-')
   .replace(/^-|-$/g,'');

 function msg(id,text,type=''){
   const el=$(id);
   el.textContent=text;
   el.className='message '+type;
 }

 function esc(s){
   return String(s??'').replace(/[&<>"']/g,c=>({
     '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
   }[c]));
 }

 function moveItem(arr,index,delta){
   const next=index+delta;
   if(next<0||next>=arr.length)return;
   [arr[index],arr[next]]=[arr[next],arr[index]];
 }
 function renderGallery(){
   const wrap=$('additionalImagesPreview');
   if(!wrap)return;
   wrap.innerHTML=galleryItems.length?`<p class="editor-label">ORDEN DE LA GALERÍA · La primera foto será la principal</p>`+galleryItems.map((item,i)=>`
     <div class="gallery-tile" draggable="true" data-drag-gallery="${i}"><img src="${esc(item.url||item.preview)}" alt="Foto ${i+1}"><div><strong>Foto ${i+1}</strong><div class="tile-actions"><button type="button" data-gallery-up="${i}" ${i===0?'disabled':''}>↑</button><button type="button" data-gallery-down="${i}" ${i===galleryItems.length-1?'disabled':''}>↓</button><button type="button" data-gallery-remove="${i}" class="danger">Quitar</button></div></div></div>`).join(''):'<p class="muted">Aún no hay fotos en la galería.</p>';
   wrap.querySelectorAll('[data-drag-gallery]').forEach(tile=>{tile.ondragstart=e=>{e.dataTransfer.setData('text/plain',tile.dataset.dragGallery);tile.classList.add('dragging')};tile.ondragend=()=>tile.classList.remove('dragging');tile.ondragover=e=>e.preventDefault();tile.ondrop=e=>{e.preventDefault();const from=+e.dataTransfer.getData('text/plain'),to=+tile.dataset.dragGallery;if(from!==to){const [item]=galleryItems.splice(from,1);galleryItems.splice(to,0,item);renderGallery()}}});
   wrap.querySelectorAll('[data-gallery-up]').forEach(b=>b.onclick=()=>{moveItem(galleryItems,+b.dataset.galleryUp,-1);renderGallery()});
   wrap.querySelectorAll('[data-gallery-down]').forEach(b=>b.onclick=()=>{moveItem(galleryItems,+b.dataset.galleryDown,1);renderGallery()});
   wrap.querySelectorAll('[data-gallery-remove]').forEach(b=>b.onclick=()=>{galleryItems.splice(+b.dataset.galleryRemove,1);renderGallery()});
 }
 function renderColors(){
   const list=$('colorList'); if(!list)return;
   list.innerHTML=productColors.map((color,index)=>`
     <section class="color-editor"><header class="color-editor-head"><span class="swatch" style="background:${/^#[0-9a-f]{6}$/i.test(color.hex)?color.hex:'#ccc'}"></span><strong>${esc(color.name)}</strong><small>${esc(color.hex||'')}</small><button type="button" class="danger" data-remove-color="${index}">Eliminar color</button></header>
     <label class="color-upload">Fotos de ${esc(color.name)}<input type="file" accept="image/*" multiple data-color-upload="${index}"></label>
     <div class="color-photo-grid">${(color.images||[]).map((url,i)=>`<div class="color-photo" draggable="true" data-drag-color="${index}:${i}"><img src="${esc(url)}" alt="${esc(color.name)} ${i+1}"><div class="tile-actions"><button type="button" data-color-up="${index}:${i}" ${i===0?'disabled':''}>↑</button><button type="button" data-color-down="${index}:${i}" ${i===(color.images.length-1)?'disabled':''}>↓</button><button type="button" class="danger" data-color-remove="${index}:${i}">×</button></div></div>`).join('')||'<p class="muted">Sube las fotos correspondientes a este color.</p>'}</div></section>
   `).join('');
   list.querySelectorAll('[data-drag-color]').forEach(tile=>{tile.ondragstart=e=>{e.dataTransfer.setData('text/plain',tile.dataset.dragColor);tile.classList.add('dragging')};tile.ondragend=()=>tile.classList.remove('dragging');tile.ondragover=e=>e.preventDefault();tile.ondrop=e=>{e.preventDefault();const [fromColor,fromIndex]=e.dataTransfer.getData('text/plain').split(':').map(Number);const [toColor,toIndex]=tile.dataset.dragColor.split(':').map(Number);if(fromColor===toColor&&fromIndex!==toIndex){const [item]=productColors[toColor].images.splice(fromIndex,1);productColors[toColor].images.splice(toIndex,0,item);renderColors()}}});
   list.querySelectorAll('[data-remove-color]').forEach(b=>b.onclick=()=>{productColors.splice(+b.dataset.removeColor,1);renderColors()});
   list.querySelectorAll('[data-color-upload]').forEach(input=>input.onchange=async()=>{const i=+input.dataset.colorUpload;try{msg('formMessage','Subiendo fotos del color…');const urls=await uploadAdditionalPhotos(Array.from(input.files||[]),slugify($('productName').value||'producto'));productColors[i].images=[...(productColors[i].images||[]),...urls];renderColors();msg('formMessage','Fotos del color cargadas. Guarda el producto para conservar los cambios.','ok')}catch(e){msg('formMessage','No se pudieron subir las fotos: '+e.message,'error')}});
   list.querySelectorAll('[data-color-up]').forEach(b=>b.onclick=()=>{const [c,i]=b.dataset.colorUp.split(':').map(Number);moveItem(productColors[c].images,i,-1);renderColors()});
   list.querySelectorAll('[data-color-down]').forEach(b=>b.onclick=()=>{const [c,i]=b.dataset.colorDown.split(':').map(Number);moveItem(productColors[c].images,i,1);renderColors()});
   list.querySelectorAll('[data-color-remove]').forEach(b=>b.onclick=()=>{const [c,i]=b.dataset.colorRemove.split(':').map(Number);productColors[c].images.splice(i,1);renderColors()});
 }

 $('additionalImages').addEventListener('change',()=>{
   const files=Array.from($('additionalImages').files||[]);
   files.forEach(file=>galleryItems.push({file,preview:URL.createObjectURL(file)}));
   $('additionalImages').value=''; renderGallery();
 });
 $('productImage').addEventListener('change',()=>{
   const file=$('productImage').files[0]; if(!file)return;
   galleryItems=galleryItems.filter(x=>x.url!==cached.find(p=>p.slug===$('editingSlug').value)?.image_url);
   galleryItems.unshift({file,preview:URL.createObjectURL(file)}); renderGallery();
 });

 $('addColor').addEventListener('click',()=>{
   const name=$('colorName').value.trim();
   const hex=$('colorHex').value;

   if(!name){
     alert('Escribe el nombre del color.');
     return;
   }

   productColors.push({name,hex,images:[]});
   $('colorName').value='';
   renderColors();
 });

 function showAdmin(user){
   currentUser=user;
   $('loginPanel').hidden=true;
   $('adminPanel').hidden=false;
   loadProducts();
 }

 async function checkSession(){
   const {data}=await client.auth.getSession();
   if(data.session)showAdmin(data.session.user);
 }

 $('loginForm').addEventListener('submit',async e=>{
   e.preventDefault();
   msg('loginMessage','Verificando…');

   const {data,error}=await client.auth.signInWithPassword({
     email:$('email').value.trim(),
     password:$('password').value
   });

   if(error){
     msg('loginMessage','No se pudo iniciar sesión: '+error.message,'error');
     return;
   }

   showAdmin(data.user);
 });

 $('logout').onclick=async()=>{
   await client.auth.signOut();
   location.reload();
 };

 async function loadProducts(){
   $('productList').innerHTML='<p class="muted">Cargando…</p>';

   const {data,error}=await client.from('productos')
     .select('slug,name,price,category,image_url,active,available,description,sizes,details')
     .order('created_at',{ascending:false});

   if(error){
     $('productList').textContent='Error al cargar: '+error.message;
     return;
   }

   cached=data||[];
   renderList();
 }

 function renderList(){
   if(!cached.length){
     $('productList').innerHTML=`
       <p class="muted">Todavía no hay productos guardados. Puedes agregar uno desde el formulario o importar el catálogo original.</p>
       <button id="importCatalog" type="button">IMPORTAR PRODUCTOS ORIGINALES</button>
     `;
     const b=$('importCatalog');
     if(b)b.onclick=importCatalog;
     return;
   }

   $('productList').innerHTML=cached.map(p=>`
     <article class="productItem">
       <img src="${esc(p.image_url||'')}" alt="">
       <div class="info">
         <strong>${esc(p.name)}</strong>
         <small>${esc(p.category||'')} · $${Number(p.price||0).toLocaleString('es-CO')} · ${p.active?'Visible':'Oculto'}</small>
       </div>
       <div class="itemActions">
         <button type="button" data-edit="${esc(p.slug)}" class="secondary">EDITAR</button>
         <button type="button" data-delete="${esc(p.slug)}">BORRAR</button>
       </div>
     </article>
   `).join('');

   document.querySelectorAll('[data-edit]').forEach(b=>{
     b.onclick=()=>editProduct(b.dataset.edit);
   });

   document.querySelectorAll('[data-delete]').forEach(b=>{
     b.onclick=()=>deleteProduct(b.dataset.delete);
   });
 }

 function resetForm(){
   $('productForm').reset();
   $('editingSlug').value='';
   $('productActive').checked=true;
   $('productSizes').value='S, M, L, XL, XXL';
   $('formTitle').textContent='Agregar producto';
   $('saveProduct').textContent='GUARDAR PRODUCTO';
   $('cancelEdit').hidden=true;
   $('productImage').value='';
   $('additionalImages').value='';
   $('productDetails').value='';
   galleryItems=[]; renderGallery();

   productColors=[];
   renderColors();

   $('colorName').value='';
 }

 async function uploadPhoto(file,slug){
   if(!file)return null;

   const ext=(file.name.split('.').pop()||'jpg')
     .toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';

   const path=`${slug}/${Date.now()}.${ext}`;

   const {error}=await client.storage.from('imagenes-productos')
     .upload(path,file,{
       upsert:true,
       contentType:file.type||'image/jpeg'
     });

   if(error)throw error;

   return client.storage.from('imagenes-productos')
     .getPublicUrl(path).data.publicUrl;
 }

 async function uploadAdditionalPhotos(files,slug){
   const urls=[];
   for(const file of files){if(!file.type.startsWith('image/'))throw new Error('Solo puedes subir archivos de imagen.');if(file.size>12*1024*1024)throw new Error('Cada imagen debe pesar máximo 12 MB.');}

   for(const file of files){
     const ext=(file.name.split('.').pop()||'jpg')
       .toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';

     const path=`${slug}/gallery/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

     const {error}=await client.storage.from('imagenes-productos')
       .upload(path,file,{
         upsert:false,
         contentType:file.type||'image/jpeg'
       });

     if(error)throw error;

     urls.push(
       client.storage.from('imagenes-productos')
         .getPublicUrl(path).data.publicUrl
     );
   }

   return urls;
 }

 $('productForm').addEventListener('submit',async e=>{
   e.preventDefault();
   $('saveProduct').disabled=true;
   msg('formMessage','Guardando producto…');

   try{
     const name=$('productName').value.trim();
     const slug=$('editingSlug').value||slugify(name);

     if(!slug)throw new Error('Escribe un nombre válido.');

     let details={};
     const raw=$('productDetails').value.trim();

     if(raw){
       try{
         details=JSON.parse(raw);
       }catch{
         throw new Error('Los datos adicionales no son JSON válido.');
       }

       if(!details||Array.isArray(details)||typeof details!=='object'){
         throw new Error('Los datos adicionales deben ser un objeto JSON.');
       }
     }

     const old=cached.find(p=>p.slug===slug);
     let imageUrl=old?.image_url||null;

     const file=$('productImage').files[0];
     if(file)imageUrl=await uploadPhoto(file,slug);

     const additionalFiles=Array.from($('additionalImages').files||[]);
     const uploadedAdditional=await uploadAdditionalPhotos(additionalFiles,slug);
     const orderedUrls=[];
     for(const item of galleryItems){
       if(item.file){ const uploaded=await uploadAdditionalPhotos([item.file],slug); orderedUrls.push(uploaded[0]); }
       else if(item.url) orderedUrls.push(item.url);
     }
     if(!galleryItems.length){
       if(imageUrl)orderedUrls.push(imageUrl);
       orderedUrls.push(...(Array.isArray(old?.details?.images)?old.details.images.filter(x=>x!==imageUrl):[]),...uploadedAdditional);
     }
     details.images=[...new Set(orderedUrls)];
     imageUrl=details.images[0]||imageUrl;

     // Guardar los colores del producto
     details.colors=productColors;

     details.id=details.id||slug;

     const sizes=$('productSizes').value.split(',')
       .map(x=>x.trim()).filter(Boolean).join(', ');

     const row={
       slug,
       name,
       price:Number($('productPrice').value),
       description:$('productDescription').value.trim(),
       category:$('productCategory').value,
       image_url:imageUrl,
       sizes,
       available:true,
       active:$('productActive').checked,
       details
     };

     const {error}=await client.from('productos')
       .upsert(row,{onConflict:'slug'});

     if(error)throw error;

     msg('formMessage','Producto guardado correctamente.','ok');
     resetForm();
     await loadProducts();

   }catch(err){
     msg('formMessage',err.message||'Ocurrió un error.','error');
   }finally{
     $('saveProduct').disabled=false;
   }
 });

 function editProduct(slug){
   const p=cached.find(x=>x.slug===slug);
   if(!p)return;

   $('editingSlug').value=p.slug;
   $('productName').value=p.name||'';
   $('productPrice').value=p.price||0;
   $('productCategory').value=p.category||'TOPS';
   $('productDescription').value=p.description||'';
   $('productSizes').value=p.sizes||'S, M, L, XL, XXL';
   $('productActive').checked=!!p.active;
   const safeDetails={...(p.details||{})}; delete safeDetails.images; delete safeDetails.colors;
   $('productDetails').value=JSON.stringify(safeDetails,null,2);
   galleryItems=(Array.isArray(p.details?.images)&&p.details.images.length?p.details.images:(p.image_url?[p.image_url]:[])).map(url=>({url})); renderGallery();

   // Recuperar los colores guardados
   productColors=Array.isArray(p.details?.colors)
     ?p.details.colors.map(c=>({...c,images:Array.isArray(c.images)?c.images:[]}))
     :[];

   renderColors();

   $('formTitle').textContent='Editar producto';
   $('saveProduct').textContent='GUARDAR CAMBIOS';
   $('cancelEdit').hidden=false;

   window.scrollTo({top:0,behavior:'smooth'});
 }

 async function deleteProduct(slug){
   if(!confirm('¿Seguro que quieres borrar este producto?'))return;

   const {error}=await client.from('productos').delete().eq('slug',slug);

   if(error){
     alert('No se pudo borrar: '+error.message);
     return;
   }

   await loadProducts();
 }

 async function importCatalog(){
   if(!Array.isArray(PRODUCTS)||!PRODUCTS.length)return;

   const b=$('importCatalog');
   b.disabled=true;
   b.textContent='IMPORTANDO…';

   try{
     for(const p of PRODUCTS){
       const images=Array.isArray(p.images)?p.images:[];
       const details={...p};

       delete details.name;
       delete details.price;
       delete details.category;
       delete details.description;
       delete details.images;

       const row={
         slug:p.id,
         name:p.name,
         price:Number(p.bundle?p.bundlePrice:p.price||0),
         description:p.description||'',
         category:p.category||'TOPS',
         image_url:images[0]||null,
         sizes:Array.isArray(window.SIZES)?window.SIZES.join(', '):'S, M, L, XL, XXL',
         available:true,
         active:true,
         details:{...details,id:p.id,images}
       };

       const {error}=await client.from('productos')
         .upsert(row,{onConflict:'slug'});

       if(error)throw error;
     }

     msg('formMessage','Catálogo original importado correctamente.','ok');
     await loadProducts();

   }catch(err){
     alert('Error al importar: '+err.message);
   }finally{
     b.disabled=false;
     b.textContent='IMPORTAR PRODUCTOS ORIGINALES';
   }
 }

 $('cancelEdit').onclick=resetForm;
 $('refresh').onclick=loadProducts;

 checkSession();
})();
