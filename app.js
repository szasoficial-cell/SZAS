/* ==========================================================================
   APP.JS — LÓGICA DEL SITIO. No necesitas tocar este archivo para
   agregar/quitar productos: eso se hace en config.js.
   ========================================================================== */
"use strict";

const $ = (id) => document.getElementById(id);
const money = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);

/* ---- Validación defensiva de config.js (evita errores futuros silenciosos) ---- */
function validateConfig() {
  if (typeof PRODUCTS === "undefined" || typeof CATEGORIES === "undefined" || !Array.isArray(PRODUCTS) || !Array.isArray(CATEGORIES)) {
    throw new Error("La configuración del catálogo no se pudo cargar. Revisa config.js.");
  }
  const ids = new Set();
  PRODUCTS.forEach((p) => {
    if (!p || !p.id || !p.name) {
      console.warn("[SZAS] Se omitió un producto sin ID o nombre.");
      return;
    }
    if (!Array.isArray(p.images)) p.images = [];
    if (!Array.isArray(p.colors)) p.colors = [];
    if (!p.category) p.category = "TOPS";
    if (ids.has(p.id)) console.warn(`[SZAS] ID de producto duplicado: ${p.id}`);
    ids.add(p.id);
    if (!p.bundle && !CATEGORIES.includes(p.category)) {
      console.warn(`[SZAS] Categoría inválida "${p.category}" en producto "${p.id}". Usa una de: ${CATEGORIES.join(", ")}`);
    }
    if (p.bundle) {
      p.components.forEach((c) => {
        if (!PRODUCTS.find((x) => x.id === c.id)) {
          console.warn(`[SZAS] El conjunto "${p.id}" referencia un componente inexistente: ${c.id}`);
        }
      });
    }
  });
}

/* ---- Estado ---- */
let cart = [];
try {
  cart = JSON.parse(localStorage.getItem("szasCart") || "[]");
  if (!Array.isArray(cart)) cart = [];
  cart = cart.filter((item) => item && typeof item === "object" && item.id && Number(item.qty) > 0);
} catch (e) {
  console.warn("[SZAS] Carrito guardado dañado, se reinicia.", e);
  cart = [];
}
let currentProduct = null;
let qty = 1;
let bundleSelection = "full"; // "full" | id de un componente
let category = "TODO";
let selectedColor = null; // nombre del color elegido, si el producto tiene "colors"

function product(id) {
  return PRODUCTS.find((p) => p.id === id);
}

function productImages(p) {
  if (!p) return [];
  const color = Array.isArray(p.colors) ? p.colors.find((c) => c.name === selectedColor) : null;
  const images = color && Array.isArray(color.images) && color.images.length
    ? color.images
    : p.images;
  return Array.isArray(images) ? images.filter(Boolean) : [];
}

function firstImage(p) {
  if (!p) return "";
  const firstColor = Array.isArray(p.colors) ? p.colors.find((c) => Array.isArray(c.images) && c.images.length) : null;
  return (Array.isArray(p.images) && p.images[0]) || (firstColor && firstColor.images[0]) || p.image_url || "";
}

function componentProduct(bundleProduct, componentId) {
  return product(componentId);
}

/* ---- Imagen con respaldo visual si no existe el archivo ---- */
function imageTag(src, alt) {
  if (!src) return '<div class="placeholder">IMAGEN NO DISPONIBLE</div>';
  return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async" data-fallback-src="${escapeHtml(src)}">`;
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
// Delegación de errores de imagen: evita el uso de onerror inline (frágil con comillas)
document.addEventListener(
  "error",
  (e) => {
    const img = e.target;
    if (img.tagName === "IMG" && img.dataset.fallbackSrc && !img.dataset.fallbackHandled) {
      img.dataset.fallbackHandled = "1";
      const wrap = img.parentElement;
      wrap.innerHTML = `<div class="placeholder">COLOCA TU FOTO<br><br>${escapeHtml(img.dataset.fallbackSrc)}</div>`;
    }
  },
  true
);

/* ---- Filtros / catálogo ---- */
/* ---- Filtros / catálogo ---- */
function filteredProducts() {
  const visibleProducts = PRODUCTS.filter((p) => !p.hidden);

  return category === "TODO"
    ? visibleProducts
    : visibleProducts.filter((p) => p.category === category);
}

function renderFilters() {
  $("filters").innerHTML = CATEGORIES.map(
    (c) => `<button class="filter${c === category ? " active" : ""}" data-cat="${c}" type="button">${c}</button>`
  ).join("");
}

function displayPrice(p) {
  return p.bundle ? p.bundlePrice : p.price;
}

function renderProducts() {
  const list = filteredProducts();
  $("products").innerHTML = list
    .map(
      (p, i) => `
    <article class="product" data-id="${escapeHtml(p.id)}" style="animation-delay:${i * 50}ms">
      <div class="product-img">${firstImage(p) ? imageTag(firstImage(p), p.name) : '<div class="placeholder">SZAS</div>'}</div>
      <div class="product-info">
        <h3>${escapeHtml(p.name)}</h3>
        <div class="product-cat">${p.category}</div>
        <div class="price">${money(displayPrice(p))}</div>
        <button class="product-cta" data-open-product="${escapeHtml(p.id)}" type="button">VER PRODUCTO</button>
      </div>
    </article>`
    )
    .join("");
  $("productCount").textContent = `${list.length} PRODUCTO${list.length === 1 ? "" : "S"}`;
  $("emptyState").hidden = list.length > 0;
}

function setCategory(c) {
  if (!CATEGORIES.includes(c)) return;
  category = c;
  document.querySelectorAll(".filter").forEach((b) => b.classList.toggle("active", b.dataset.cat === c));
  renderProducts();
  $("productos").scrollIntoView({ behavior: "smooth" });
}

/* ---- Modal de producto ---- */
function sizeOptionsHtml(item = currentProduct) {
  const raw = item && item.sizes;
  const sizes = Array.isArray(raw) ? raw : (typeof raw === "string" ? raw.split(",").map((x) => x.trim()).filter(Boolean) : SIZES);
  const safeSizes = sizes.length ? sizes : SIZES;
  return safeSizes.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");
}

/* Devuelve las fotos a mostrar: las del color elegido si el producto tiene "colors",
   o las fotos normales del producto si no tiene variantes de color. */
function currentImages() {
  const p = currentProduct;
  return productImages(p).length ? productImages(p) : (Array.isArray(p.images) ? p.images : []);
}

function renderColorOptions() {
  const p = currentProduct;
  if (!p.colors || !p.colors.length) return;
  $("colorGrid").innerHTML = p.colors
    .map((c) => `<button type="button" class="color-option${c.name === selectedColor ? " active" : ""}" data-color="${escapeHtml(c.name)}">${escapeHtml(c.name)}</button>`)
    .join("");
  $("colorGrid").querySelectorAll("[data-color]").forEach((b) => {
    b.onclick = () => {
      selectedColor = b.dataset.color;
      renderColorOptions();
      drawGallery();
    };
  });
}

function openProduct(id) {
  currentProduct = product(id);
  if (!currentProduct) return;
  qty = 1;
  bundleSelection = "full";
  selectedColor = currentProduct.colors && currentProduct.colors.length ? currentProduct.colors[0].name : null;
  $("detailCategory").textContent = currentProduct.category;
  $("detailName").textContent = currentProduct.name;
  $("detailDescription").textContent = currentProduct.description || "";
  $("qty").textContent = "1";

  $("colorOptions").hidden = !(Array.isArray(currentProduct.colors) && currentProduct.colors.length);
  if (Array.isArray(currentProduct.colors) && currentProduct.colors.length) renderColorOptions();

  drawGallery();

  if (currentProduct.bundle) {
    $("singleSizeField").hidden = true;
    $("bundleOptions").hidden = false;
    $("detailPrice").textContent = money(currentProduct.bundlePrice);
    setupBundleUI();
  } else {
    $("singleSizeField").hidden = false;
    $("bundleOptions").hidden = true;
    $("detailPrice").textContent = money(currentProduct.price);
    $("detailSize").innerHTML = sizeOptionsHtml(currentProduct);
    $("openGuide").hidden = !currentProduct.sizeGuide;
  }

  $("productModal").classList.add("open");
  $("productModal").setAttribute("aria-hidden", "false");
  $("modalBackdrop").classList.add("open");
  document.body.classList.add("no-scroll");
}

function drawGallery() {
  const p = currentProduct;
  const images = currentImages();
  if (!images.length) {
    $("mainPhoto").innerHTML = '<div class="placeholder">IMAGEN NO DISPONIBLE</div>';
    $("thumbs").innerHTML = '';
    return;
  }
  $("mainPhoto").innerHTML = imageTag(images[0], p.name);
  $("thumbs").innerHTML = images
    .map((img, i) => `<button type="button" class="${i === 0 ? "active" : ""}" data-thumb="${i}">${imageTag(img, p.name)}</button>`)
    .join("");
  document.querySelectorAll("[data-thumb]").forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll("[data-thumb]").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      $("mainPhoto").innerHTML = imageTag(images[+b.dataset.thumb], p.name);
    };
  });
}

/* ---- Conjuntos (bundles) con tallas independientes por prenda ---- */
function setupBundleUI() {
  const p = currentProduct;
  const grid = $("bundleGrid");
  const components = Array.isArray(p.components) ? p.components.filter((c) => product(c.id)) : [];
  if (!components.length) {
    grid.innerHTML = '<p class="placeholder">Este conjunto no tiene componentes configurados.</p>';
    $("bundleFullSizes").innerHTML = "";
    return;
  }
  const options = [{ id: "full", label: "CONJUNTO COMPLETO", price: p.bundlePrice }].concat(
    components.map((c) => ({ id: c.id, label: `SOLO ${c.label}`, price: product(c.id).price }))
  );
  grid.innerHTML = options
    .map(
      (o) =>
        `<button type="button" class="bundle-option${o.id === bundleSelection ? " active" : ""}" data-bundle="${o.id}"><strong>${o.label}</strong><span>${money(o.price)}</span></button>`
    )
    .join("");
  grid.querySelectorAll("[data-bundle]").forEach((b) => {
    b.onclick = () => {
      bundleSelection = b.dataset.bundle;
      $("detailPrice").textContent = money(bundleSelection === "full" ? p.bundlePrice : product(bundleSelection).price);
      setupBundleUI();
    };
  });

  const sizesWrap = $("bundleFullSizes");
  if (bundleSelection === "full") {
    sizesWrap.style.display = "grid";
    sizesWrap.innerHTML = components
      .map(
        (c) =>
          `<div class="bundle-size-item"><label>${escapeHtml(c.label)}</label><select data-component-size="${escapeHtml(c.id)}">${sizeOptionsHtml(product(c.id))}</select></div>`
      )
      .join("");
  } else {
    // El cliente eligió comprar solo una prenda del conjunto: pedir su talla
    const comp = options.find((o) => o.id === bundleSelection);
    sizesWrap.style.display = "grid";
    sizesWrap.innerHTML = `<div class="bundle-size-item"><label>TALLA — ${escapeHtml(comp.label)}</label><select data-component-size="${escapeHtml(bundleSelection)}">${sizeOptionsHtml(product(bundleSelection))}</select></div>`;
  }
}

function closeProduct() {
  $("productModal").classList.remove("open");
  $("productModal").setAttribute("aria-hidden", "true");
  $("modalBackdrop").classList.remove("open");
  document.body.classList.remove("no-scroll");
}

/* ---- Carrito ---- */
function persistCart() {
  try { localStorage.setItem("szasCart", JSON.stringify(cart)); }
  catch (err) { console.warn("[SZAS] No se pudo guardar el carrito localmente.", err); }
  renderCart();
}

function cartCount() {
  return cart.reduce((sum, i) => sum + i.qty, 0);
}

function addToCart(id, size, quantity, meta = {}) {
  const key = [id, size || "", meta.bundleMode || "", JSON.stringify(meta.componentSizes || {}), meta.color || ""].join("|");
  const existing = cart.find((i) => i.key === key);
  if (existing) existing.qty += quantity;
  else cart.push({ key, id, size: size || null, qty: quantity, ...meta });
  persistCart();
}

function addCurrentToCart(openCartAfter = true) {
  const p = currentProduct;
  if (p.bundle) {
    if (bundleSelection === "full") {
      const componentSizes = {};
      let missing = false;
      p.components.forEach((c) => {
        const sel = document.querySelector(`[data-component-size="${c.id}"]`);
        componentSizes[c.id] = sel ? sel.value : SIZES[0];
        if (!sel) missing = true;
      });
      addToCart(p.id, null, qty, { bundleMode: "full", componentSizes });
    } else {
      const comp = product(bundleSelection);
      const sel = document.querySelector(`[data-component-size="${bundleSelection}"]`);
      addToCart(comp.id, sel ? sel.value : SIZES[0], qty, { bundleMode: bundleSelection });
    }
  } else {
    addToCart(p.id, $("detailSize").value, qty, selectedColor ? { color: selectedColor } : {});
  }
  closeProduct();
  if (openCartAfter) openCart();
}

function cartLineLabel(item) {
  const p = product(item.id);
  if (item.bundleMode === "full") {
    const parts = Object.entries(item.componentSizes || {}).map(([cid, size]) => {
      const cp = product(cid);
      const label = (PRODUCTS.find((x) => x.bundle)?.components || []).find((c) => c.id === cid)?.label || cp.name;
      return `<p>${escapeHtml(label)} — ${escapeHtml(size)}</p>`;
    });
    return parts.join("");
  }
  const colorLine = item.color ? `<p>Color: ${escapeHtml(item.color)}</p>` : "";
  return `${colorLine}<p>Talla: ${escapeHtml(item.size || "—")}</p>`;
}

function cartLinePrice(item) {
  if (item.bundleMode === "full") {
    const bundleP = PRODUCTS.find((p) => p.bundle);
    return bundleP.bundlePrice;
  }
  return Number((product(item.id) || {}).price || 0);
}

function cartLineName(item) {
  if (item.bundleMode === "full") {
    const bundleP = PRODUCTS.find((p) => p.bundle);
    return bundleP ? bundleP.name : "Conjunto SZAS";
  }
  return (product(item.id) || {}).name || "Producto SZAS";
}

function cartLineImage(item) {
  if (item.bundleMode === "full") {
    const bundleP = PRODUCTS.find((p) => p.bundle);
    return firstImage(bundleP);
  }
  const p = product(item.id);
  const color = p && Array.isArray(p.colors) ? p.colors.find((c) => c.name === item.color) : null;
  return (color && Array.isArray(color.images) && color.images[0]) || firstImage(p);
}

function renderCart() {
  $("cartCount").textContent = cartCount();
  const box = $("cartItems");
  if (!cart.length) {
    box.innerHTML = '<div class="cart-empty">TU CARRITO ESTÁ VACÍO.</div>';
    $("cartTotal").textContent = money(0);
    return;
  }
  let total = 0;
  box.innerHTML = cart
    .map((item, index) => {
      const lineTotal = cartLinePrice(item) * item.qty;
      total += lineTotal;
      return `
      <div class="cart-row">
        <div class="cart-row-img">${imageTag(cartLineImage(item), cartLineName(item))}</div>
        <div>
          <h4>${escapeHtml(cartLineName(item))}</h4>
          ${cartLineLabel(item)}
          <div class="cart-qty">
            <button type="button" data-qty-minus="${index}">−</button>
            <span>${item.qty}</span>
            <button type="button" data-qty-plus="${index}">+</button>
          </div>
          <p>${money(lineTotal)}</p>
        </div>
        <button class="remove" data-remove="${index}" type="button">ELIMINAR</button>
      </div>`;
    })
    .join("");
  $("cartTotal").textContent = money(total);

  document.querySelectorAll("[data-remove]").forEach((b) => (b.onclick = () => { cart.splice(+b.dataset.remove, 1); persistCart(); }));
  document.querySelectorAll("[data-qty-plus]").forEach((b) => (b.onclick = () => { cart[+b.dataset.qtyPlus].qty++; persistCart(); }));
  document.querySelectorAll("[data-qty-minus]").forEach((b) => (b.onclick = () => {
    const i = +b.dataset.qtyMinus;
    cart[i].qty--;
    if (cart[i].qty <= 0) cart.splice(i, 1);
    persistCart();
  }));
}

function openCart() {
  $("cart").classList.add("open");
  $("overlay").classList.add("open");
  renderCart();
}
function closeCart() {
  $("cart").classList.remove("open");
  $("overlay").classList.remove("open");
}
function clearCart() {
  if (!cart.length) return;
  if (confirm("¿Vaciar todo el carrito?")) {
    cart = [];
    persistCart();
  }
}

/* ---- Guía de tallas: solo la(s) relevante(s) al producto abierto ---- */
function relevantGuides() {
  const p = currentProduct;
  if (!p) return [];
  if (p.bundle) {
    return p.components
      .map((c) => product(c.id).sizeGuide)
      .filter(Boolean)
      .filter((g, i, arr) => arr.indexOf(g) === i);
  }
  return p.sizeGuide ? [p.sizeGuide] : [];
}

function openGuide(preferred) {
  const guides = relevantGuides();
  if (!guides.length) return;
  const type = preferred && guides.includes(preferred) ? preferred : guides[0];
  const g = SIZE_GUIDES[type];
  if (!g) return;
  $("guideTitle").textContent = g.title;
  $("guideTabs").innerHTML =
    guides.length > 1
      ? guides.map((k) => `<button type="button" class="guide-tab ${k === type ? "active" : ""}" data-guide="${k}">${SIZE_GUIDES[k].title.replace("GUÍA DE TALLAS — ", "")}</button>`).join("")
      : "";
  $("guideContent").innerHTML = `<table class="guide-table"><thead><tr>${g.headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${g.rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  document.querySelectorAll("[data-guide]").forEach((b) => (b.onclick = () => openGuide(b.dataset.guide)));
  $("guideModal").classList.add("open");
  $("guideModal").setAttribute("aria-hidden", "false");
  $("modalBackdrop").classList.add("open");
  document.body.classList.add("no-scroll");
}
function closeGuide() {
  $("guideModal").classList.remove("open");
  $("guideModal").setAttribute("aria-hidden", "true");
  $("modalBackdrop").classList.remove("open");
  document.body.classList.remove("no-scroll");
}

/* ---- Checkout / WhatsApp ---- */
function cartTotalValue() {
  return cart.reduce((s, i) => s + cartLinePrice(i) * i.qty, 0);
}

function openCheckout() {
  if (!cart.length) return;
  $("checkoutSummary").innerHTML =
    cart
      .map((i) => {
        const detail = i.bundleMode === "full"
          ? Object.entries(i.componentSizes || {})
              .map(([cid, size]) => `${escapeHtml(product(cid).name)} — ${escapeHtml(size)}`)
              .join(" / ")
          : `${i.color ? `Color: ${escapeHtml(i.color)} · ` : ""}Talla: ${escapeHtml(i.size || "—")}`;
        return `<div class="checkout-line">
          <strong>${escapeHtml(cartLineName(i))}</strong>
          <span>${detail}</span>
          <span>x${i.qty} · ${money(cartLinePrice(i) * i.qty)}</span>
        </div>`;
      })
      .join("") + `<div class="checkout-total"><strong>TOTAL</strong><strong>${money(cartTotalValue())}</strong></div>`;
  $("checkoutModal").classList.add("open");
  $("checkoutModal").setAttribute("aria-hidden", "false");
  $("modalBackdrop").classList.add("open");
  document.body.classList.add("no-scroll");
}
function closeCheckout() {
  $("checkoutModal").classList.remove("open");
  $("checkoutModal").setAttribute("aria-hidden", "true");
  $("modalBackdrop").classList.remove("open");
  document.body.classList.remove("no-scroll");
}

function submitOrder(e) {
  e.preventDefault();
  const name = $("customerName").value.trim();
  const phone = $("customerPhone").value.trim();
  const city = $("customerCity").value.trim();
  const neighborhood = $("customerNeighborhood").value.trim();
  const address = $("customerAddress").value.trim();
  const notes = $("customerNotes").value.trim();

  const lines = cart.map((i) => {
    const sizeText = i.bundleMode === "full"
      ? Object.entries(i.componentSizes || {}).map(([cid, size]) => `${product(cid).name} ${size}`).join(" / ")
      : `${i.color ? i.color + " — " : ""}Talla ${i.size}`;
    return `• ${cartLineName(i)} — ${sizeText} — x${i.qty} — ${money(cartLinePrice(i) * i.qty)}`;
  }).join("\n");

  const text = `Hola SZAS, quiero realizar este pedido:\n\n${lines}\n\nTOTAL: ${money(cartTotalValue())}\n\nDATOS DEL CLIENTE\nNombre: ${name}\nWhatsApp: ${phone}\nCiudad: ${city}\nBarrio: ${neighborhood}\nDirección: ${address}` + (notes ? `\nIndicaciones: ${notes}` : "");
  window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

/* ---- Menú móvil ---- */
function toggleMobileNav() {
  const nav = $("navLinks");
  const opened = nav.classList.toggle("open");
  $("mobileMenuBtn").setAttribute("aria-expanded", String(opened));
}

/* ---- Eventos globales ---- */
function bindEvents() {
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeProduct(); closeGuide(); closeCheckout(); closeCart(); }
  });
  document.addEventListener("click", (e) => {
    const openBtn = e.target.closest("[data-open-product]");
    if (openBtn) openProduct(openBtn.dataset.openProduct);
    const filterBtn = e.target.closest("[data-cat]");
    if (filterBtn) setCategory(filterBtn.dataset.cat);
  });

  $("openCart").onclick = openCart;
  $("closeCart").onclick = closeCart;
  $("overlay").onclick = closeCart;
  $("clearCart").onclick = clearCart;

  $("modalBackdrop").onclick = () => { closeProduct(); closeGuide(); closeCheckout(); };
  $("closeProduct").onclick = closeProduct;
  $("closeGuide").onclick = closeGuide;
  $("closeCheckout").onclick = closeCheckout;

  $("openGuide").onclick = () => openGuide();
  $("addDetail").onclick = () => addCurrentToCart(true);
  $("buyNow").onclick = () => {
    addCurrentToCart(false);
    openCheckout();
  };

  $("minus").onclick = () => { if (qty > 1) { qty--; $("qty").textContent = qty; } };
  $("plus").onclick = () => { qty++; $("qty").textContent = qty; };

  $("checkout").onclick = openCheckout;
  $("checkoutForm").onsubmit = submitOrder;

  $("mobileMenuBtn").onclick = toggleMobileNav;
}

/* ---- Redes sociales ---- */
function setupSocialLinks() {
  if (typeof SOCIAL_LINKS === "undefined") return;
  [
    ["instagramLink", SOCIAL_LINKS.instagram],
    ["tiktokLink", SOCIAL_LINKS.tiktok],
    ["whatsappLink", SOCIAL_LINKS.whatsapp],
    ["footerInstagram", SOCIAL_LINKS.instagram],
    ["footerTikTok", SOCIAL_LINKS.tiktok],
    ["footerWhatsApp", SOCIAL_LINKS.whatsapp]
  ].forEach(([id, url]) => {
    const el = $(id);
    if (el && url) el.href = url;
  });
}

/* ---- Init ---- */
async function init() {
  if (window.SZASStore && typeof window.SZASStore.loadPublicProducts === "function") {
    try { await window.SZASStore.loadPublicProducts(); } catch (err) { console.warn("[SZAS] Se usa el catálogo local de respaldo.", err); }
  }
  try { validateConfig(); }
  catch (err) {
    console.error("[SZAS] Error de configuración:", err);
    $("products").innerHTML = '<p class="empty-state">NO SE PUDO CARGAR EL CATÁLOGO. INTENTA ACTUALIZAR LA PÁGINA.</p>';
    return;
  }
  renderFilters();
  renderProducts();
  renderCart();
  setupSocialLinks();
  bindEvents();
}
document.addEventListener("DOMContentLoaded", init);
