
(function(){
 const $=id=>document.getElementById(id);
 const client=window.supabase && window.supabase.createClient && window.SZAS_SUPABASE_URL && window.SZAS_SUPABASE_PUBLISHABLE_KEY
   ? window.supabase.createClient(window.SZAS_SUPABASE_URL, window.SZAS_SUPABASE_PUBLISHABLE_KEY)
   : null;
 if (!client) {
   const panel = $("loginMessage");
   if (panel) { panel.textContent = "No se pudo iniciar Supabase. Revisa supabase-config.js y la conexión a internet."; panel.className = "message error"; }
   return;
 }

 let currentUser=null;
 let cached=[];
 let productColors=[];
 let colorsTouched=false;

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

 function renderColors(){
   const list=$('colorList');
   if(!list)return;

   list.innerHTML=productColors.map((color,index)=>`
     <div class="colorItem" style="display:flex;align-items:center;gap:10px;margin:10px 0">
       <span style="width:28px;height:28px;border-radius:50%;background:${/^#[0-9a-f]{6}$/i.test(color.hex)?color.hex:'#cccccc'};border:1px solid #ccc"></span>
       <strong>${esc(color.name)}</strong>
       <small>${esc(color.hex)} · ${(Array.isArray(color.images)?color.images.length:0)} foto(s)</small>
       <label class="color-photo-label">Fotos de ${esc(color.name)}<input type="file" accept="image/*" multiple data-color-files="${index}"></label>
       <button type="button" data-remove-color="${index}">ELIMINAR</button>
     </div>
   `).join('');

   list.querySelectorAll('[data-remove-color]').forEach(button=>{
     button.onclick=()=>{
       productColors.splice(Number(button.dataset.removeColor),1);
       colorsTouched=true;
       renderColors();
     };
   });
 }

 $('addColor').addEventListener('click',()=>{
   const name=$('colorName').value.trim();
   const hex=$('colorHex').value;

   if(!name){
     alert('Escribe el nombre del color.');
     return;
   }

   if(productColors.some(color=>String(color.name).toLowerCase()===name.toLowerCase())){
     alert('Ese color ya está agregado.');
     return;
   }
   productColors.push({name,hex,images:[]});
   colorsTouched=true;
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
   const {data,error}=await client.auth.getSession();
   if(error) msg('loginMessage','No se pudo comprobar la sesión: '+error.message,'error');
   if(data?.session) showAdmin(data.session.user);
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

   productColors=[];
   colorsTouched=false;
   renderColors();

   $('colorName').value='';
 }

 async function uploadPhoto(file,slug){
   if(!file)return null;
   validateImage(file);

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

 function validateImage(file){
   if(!file.type || !file.type.startsWith('image/')) throw new Error(`El archivo ${file.name} no es una imagen válida.`);
   if(file.size > 10 * 1024 * 1024) throw new Error(`La imagen ${file.name} supera el límite de 10 MB.`);
 }

 async function uploadAdditionalPhotos(files,slug){
   const urls=[];

   for(const file of files){
     validateImage(file);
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

     const previousImages=Array.isArray(old?.details?.images)
       ?old.details.images
       :[];

     const extraImages=[...previousImages,...uploadedAdditional];

     details.images=[
       ...(imageUrl?[imageUrl]:[]),
       ...extraImages.filter(url=>url!==imageUrl)
     ];

     // Guardar galerías independientes por color sin perder fotos anteriores.
     const colorsWithImages = [];
     for (let index = 0; index < productColors.length; index++) {
       const color = productColors[index];
       const input = document.querySelector(`[data-color-files="${index}"]`);
       const selectedFiles = Array.from(input?.files || []);
       const newColorImages = await uploadAdditionalPhotos(selectedFiles, `${slug}/colores/${slugify(color.name)}`);
       colorsWithImages.push({
         ...color,
         images: [...(Array.isArray(color.images) ? color.images : []), ...newColorImages]
       });
     }
     details.colors = (colorsTouched || colorsWithImages.length)
       ? colorsWithImages
       : (Array.isArray(details.colors) ? details.colors : []);

     details.id=details.id||slug;

     const sizes=$('productSizes').value.split(',')
       .map(x=>x.trim()).filter(Boolean).join(', ');

     const numericPrice = Number($('productPrice').value);
     if (!Number.isFinite(numericPrice) || numericPrice < 0) throw new Error('Escribe un precio válido.');
     if (!name) throw new Error('Escribe el nombre del producto.');
     const row={
       slug,
       name,
       price:numericPrice,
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
   $('productDetails').value=JSON.stringify(p.details||{},null,2);
   $('productImage').value='';
   $('additionalImages').value='';

   // Recuperar los colores guardados
   productColors=Array.isArray(p.details?.colors)
     ?p.details.colors
     :[];
   colorsTouched=false;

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
