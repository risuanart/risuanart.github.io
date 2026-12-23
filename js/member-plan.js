(function () {
  const account = window.RisuanAccount;
  if (!account) return;
  let sequence = 0;
  function line(root, tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    root.append(node);
    return node;
  }
  function paint(plan) {
    document.getElementById("my-course-plan")?.remove();
    window.dispatchEvent(new CustomEvent("risuan:plan", {detail:plan}));
    const panel = document.querySelector(".account-page__panel");
    if (!plan || !panel) return;
    const card = document.createElement("section");
    card.id = "my-course-plan";
    card.style.cssText = "padding:1.25rem;margin:0 0 1.5rem;background:#f1f4ed;border-radius:14px;color:#314838;line-height:1.85;overflow-wrap:anywhere";
    line(card,"h2","我的多堂課程").style.fontSize="1.2rem";
    line(card,"strong","尚可預約 "+plan.remaining+" 堂").style.fontSize="1.45rem";
    line(card,"p","共 "+plan.total+" 堂　已使用 "+plan.used+" 堂　已保留 "+plan.held+" 堂");
    for (const term of plan.terms) {
      line(card,"p",term.purchasedDate+" 購買 "+term.sessions+" 堂 · "+(term.validUntil?"有效至 "+term.validUntil:"不限期"));
    }
    const details = document.createElement("details");
    card.append(details);
    line(details,"summary","查看課程使用紀錄（"+plan.history.length+"）").style.cursor="pointer";
    for (const item of plan.history) {
      const row=line(details,"p",[item.date,item.time,item.courses.join("、")||"自由創作",item.status].filter(Boolean).join(" · "));
      row.style.cssText="border-top:1px solid #d6dfd0;padding:.55rem 0";
    }
    if (!plan.remaining) line(card,"p","目前沒有可用堂數，新預約請依一般流程支付預約金。");
    const link=line(card,"a",plan.remaining?"預約下一堂 →":"一般預約 →");
    link.href=plan.remaining?"/booking/?course=custom-photo-oil":"/booking/";
    link.style.cssText="display:inline-block;margin-top:.9rem;padding:.5rem 1rem;background:#3c5746;color:white;border-radius:24px";
    panel.prepend(card);
  }
  async function refresh() {
    const id=++sequence, token=account.getToken();
    paint(null);
    if (!token) return;
    try {
      const response=await fetch(account.API_BASE+"/api/course-booking?action=my-plan",{headers:{Authorization:"Bearer "+token},cache:"no-store"});
      if (!response.ok) throw Error();
      const data=await response.json();
      if (sequence===id && token===account.getToken()) paint(data.plan);
    } catch {
      if(sequence===id && document.querySelector(".account-page__panel")) {
        const el=document.createElement("p");
        el.id="my-course-plan";
        el.textContent="部分會員資料暫時無法載入，請重新整理後再確認。";
        document.querySelector(".account-page__panel").prepend(el);
      }
    }
  }
  window.addEventListener("risuan:account-changed",refresh);
  window.addEventListener("risuan:plan-refresh",refresh);
  window.addEventListener("pageshow",event=>{if(event.persisted) refresh();});
  refresh();
})();
