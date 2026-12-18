


















(function () {
  if (!window.RisuanCart) return;
  const { PRODUCTS, priceDiscountHTMLPlain, earlyBirdActive, EARLY_BIRD_TAGLINE } = window.RisuanCart;

  document.querySelectorAll(".work-heading__buy-row").forEach((row) => {
    const priceEl = row.querySelector(".work-heading__price");







    const addBtn =
      row.querySelector("[data-add-to-cart]") ||
      (row.dataset.product && document.querySelector(`[data-add-to-cart][data-product="${row.dataset.product}"]`));
    if (!priceEl || !addBtn) return;
    const product = PRODUCTS[addBtn.dataset.product];
    if (!product || !product.price) return;
    priceEl.innerHTML = priceDiscountHTMLPlain(product, 1);

    if (earlyBirdActive() && !product.noEarlyBird && !priceEl.dataset.discountTaglineInjected) {
      const tagline = document.createElement("p");
      tagline.className = "work-heading__discount-tagline";
      tagline.textContent = (window.RisuanCart.secondPreorderActive() ? EARLY_BIRD_TAGLINE : product.earlyBirdTagline || EARLY_BIRD_TAGLINE);
      priceEl.insertAdjacentElement("beforebegin", tagline);
      priceEl.dataset.discountTaglineInjected = "1";

      const header = row.closest(".work__intro");
      const photoWrap = header && header.querySelector(".work__gallery-main, .work__intro-photo");
      if (photoWrap && !photoWrap.querySelector(".discount-badge-corner")) {
        const badge = document.createElement("span");
        badge.className = "discount-badge-corner discount-badge-corner--standalone";
        badge.textContent = "SALE";
        photoWrap.appendChild(badge);
      }
    }







    if (product.preorder && window.RisuanCart.PREORDER_NOTE && !priceEl.dataset.preorderInjected) {
      const note = document.createElement("p");
      note.className = "work-heading__preorder";
      note.textContent = window.RisuanCart.PREORDER_NOTE;
      priceEl.insertAdjacentElement("afterend", note);
      priceEl.dataset.preorderInjected = "1";
    }

    // 早鳥結束後商品頁沒有任何優惠提示，補一行滿額自動折扣說明（不用輸入優惠碼）。
    // 只在含材料包的商品頁顯示（加購品單獨買不適用），活動結束後自動不顯示。
    const couponActive = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" }) <= "2026-12-17";
    if (couponActive && !product.noEarlyBird && !earlyBirdActive() && !priceEl.dataset.couponInjected) {
      const coupon = document.createElement("p");
      coupon.className = "work-heading__coupon";
      coupon.textContent = "含材料包的訂單，每滿 NT$1,000 自動折 NT$100";
      // 放進數量區塊最前面（不新增網格子元素，桌機版面才不會被擠位）。
      const qtyBox = row.parentElement && row.parentElement.querySelector(".work-heading__qty");
      if (!qtyBox) return;
      qtyBox.insertAdjacentElement("afterbegin", coupon);
      // 12/25（含）前下單，購物回饋點數加倍（後端 lib/points.js earnMultiplier 同一個日期）
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" });
      if (today <= "2026-12-25") {
        const bonus = document.createElement("p");
        bonus.className = "work-heading__coupon";
        bonus.textContent = "12/25 前下單，購物回饋點數 2 倍";
        coupon.insertAdjacentElement("afterend", bonus);
      }
      priceEl.dataset.couponInjected = "1";
    }
  });
})();
