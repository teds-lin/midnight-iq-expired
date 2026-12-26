// 畫面出現以前先套用字級和深淺色，避免閃一下
try {
  const d = document.documentElement, t = localStorage.getItem('mi-theme'), s = localStorage.getItem('mi-size');
  if (t === 'dark' || t === 'light') d.dataset.theme = t;
  if (/^[0-3]$/.test(s)) d.dataset.size = s;
} catch {}
document.documentElement.classList.add('js');
// 首頁：等翻頁書的時候先不露出目錄，免得看到一半被換掉；等太久就露出來
if (document.currentScript?.dataset.book !== undefined) {
  const c = document.documentElement.classList;
  c.add('booting');
  setTimeout(() => c.remove('booting'), 8000);
}
