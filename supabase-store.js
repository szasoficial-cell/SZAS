/* Conector del catálogo público SZAS. Mantiene config.js como respaldo. */
(function () {
  const client = window.supabase && window.supabase.createClient
    ? window.supabase.createClient(window.SZAS_SUPABASE_URL, window.SZAS_SUPABASE_PUBLISHABLE_KEY)
    : null;
  window.SZAS_SUPABASE = client;
  window.SZASStore = {
    async loadPublicProducts() {
      if (!client) return;
      const { data, error } = await client.from('productos')
        .select('slug,name,price,description,category,image_url,sizes,available,active,details')
        .eq('active', true).eq('available', true).order('created_at', { ascending: true });
      if (error) throw error;
      if (!data || !data.length) return; // no sustituye el catálogo actual si la tabla está vacía
      const mapped = data.map(row => {
        const extra = row.details && typeof row.details === 'object' ? row.details : {};
        const item = { ...extra };
        item.id = extra.id || row.slug;
        item.name = row.name;
        item.price = Number(row.price || 0);
        item.description = row.description || '';
        item.category = row.category || 'TOPS';
        item.images = Array.isArray(extra.images) && extra.images.length ? extra.images : (row.image_url ? [row.image_url] : []);
        item.hidden = !!extra.hidden;
        return item;
      });
      // Incluye productos ocultos que son componentes de conjuntos, si están guardados.
      PRODUCTS = mapped;
      if (!CATEGORIES.includes('TODO')) CATEGORIES.unshift('TODO');
      const cats = [...new Set(mapped.map(p => p.category).filter(Boolean))];
      cats.forEach(c => { if (!CATEGORIES.includes(c)) CATEGORIES.push(c); });
    }
  };
})();
