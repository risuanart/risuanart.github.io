(function () {
  function validFullName(value) {
    if (typeof value !== "string" || /[\p{Cc}\p{Cf}]/u.test(value)) return false;
    const name = value.normalize("NFKC").trim();
    if (!/^\p{L}[\p{L}\p{M} .’'·・‧‐‑-]*$/u.test(name)) return false;
    const letters = name.match(/\p{L}/gu) || [];
    if (/^[.·・‧’'‐‑-]|[·・‧’'‐‑-]$|[.·・‧’'‐‑-]{2}/u.test(name)) return false;
    if (letters.length < 2 || name.length > 100) return false;
    const compact = letters.join("");
    if (/(小姐|先生|女士|太太|媽媽|爸爸|老師|同學|阿姨|小姐姐|小姊|姊姊|妹妹|哥哥|弟弟|媽咪|爹地|夫人)$/.test(compact)) return false;
    if (/^(?:mr|mrs|ms|miss|dr)(?:[. ]|$)/i.test(name)) return false;
    return !/^(?:匿名|訪客|不具名|無名氏|姓名|未填寫|unknown|null|undefined)$/i.test(compact);
  }
  function repeated(name) {
    return /^(\p{Script=Han})\1/u.test(String(name || "").normalize("NFKC").replace(/[\s·・‧-]/gu, ""));
  }
  function lengthIssue(name, method) {
    if (method !== "cvs") return "";
    let size = 0;
    for (const c of String(name || "").trim()) size += /[\p{Script=Han}\u3000-\u30ff\uff01-\uff60\uac00-\ud7af]/u.test(c) ? 2 : 1;
    return size >= 4 && size <= 10 ? "" : "7-ELEVEN 取貨姓名長度不符（中文 2～5 字、半形英文 4～10 字）。請勿自行縮寫，請改用符合證件的姓名或選擇宅配。";
  }
  function issue(name, method, confirmedName) {
    if (!validFullName(name)) return "姓名待確認，請填寫完整姓名";
    return lengthIssue(name, method) || (repeated(name) && confirmedName !== name ? "姓名前兩字相同，請確認是否重複填姓" : "");
  }
  function confirmName(name) {
    return !repeated(name) || window.confirm("您填寫的「" + name + "」前兩字相同。若重複填了姓氏，請按取消修改。確定與證件上的完整姓名一致嗎？");
  }
  const nameRules = {validFullName, repeated, lengthIssue, issue, confirmName};
  if (typeof module !== "undefined" && module.exports) module.exports = nameRules;
  else Object.assign(window, {validFullName, nameRules});
})();
