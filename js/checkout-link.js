(function () {
  const MAX_QTY = 20;
  const cart = window.RisuanCart;
  const msg = document.getElementById("checkout-link-msg");

  function go(url) {
    window.location.replace(url);
  }

  function parseProducts(search) {
    const raw = new URLSearchParams(search).get("products") || "";
    return raw
      .split(/[,;|]/)
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [key, qtyText] = part.split(":");
        const qty = Math.min(MAX_QTY, Math.max(1, parseInt(qtyText, 10) || 1));
        return { key: key.trim(), qty };
      });
  }

  if (!cart || !cart.PRODUCTS) {
    go("../cart/");
    return;
  }

  const requested = parseProducts(window.location.search);
  const importable = [];
  let firstVariantUrl = null;

  requested.forEach(({ key, qty }) => {
    const product = cart.PRODUCTS[key];
    if (!product) return;
    const needsVariant = product.hasVariant || (cart.VARIANT_OPTIONS && cart.VARIANT_OPTIONS[key]);
    if (needsVariant) {
      if (!firstVariantUrl) firstVariantUrl = cart.PRODUCT_URLS && cart.PRODUCT_URLS[key];
      return;
    }
    importable.push({ key, qty });
  });

  if (importable.length > 0) {
    const importAndContinue = () => {
      cart.importMetaItems(importable);
      go("../cart/");
    };
    if (navigator.locks) {
      navigator.locks.request("risuan-meta-cart-import", importAndContinue);
    } else {
      importAndContinue();
    }
  } else if (firstVariantUrl) {
    if (msg) msg.textContent = "這個商品需要選擇款式，正在帶你前往商品頁⋯⋯";
    go(firstVariantUrl);
  } else {
    go("../");
  }
})();
