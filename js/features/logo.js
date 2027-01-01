// The app's mark, drawn in place so it follows the chosen theme: an outlined page on
// light screens, a plain white page with pale rings on dark ones (see .logo in base.css).
export function logo(size) {
  const s = document.createElement("span");
  s.className = "logo"; s.style.cssText = `width:${size}px;height:${size}px`; s.setAttribute("aria-hidden", "true");
  s.innerHTML = '<svg width="100%" height="100%" viewBox="11 10 74 74"><rect x="17" y="20" width="62" height="62" rx="5" class="p"/><path d="M17 36V25a5 5 0 0 1 5-5h16v16z" fill="#3c7f8b"/><path d="M38 20h20v16H38z" fill="#d99a00"/><path d="M58 20h16a5 5 0 0 1 5 5v11H58z" fill="#b23b34"/><rect x="17" y="20" width="62" height="62" rx="5" fill="none" stroke-width="3" class="e"/><rect x="30.5" y="11.5" width="8" height="16" rx="4" class="r"/><rect x="57.5" y="11.5" width="8" height="16" rx="4" class="r"/><path d="M33 59l11 11 20-22" fill="none" stroke-width="9" stroke-linecap="square" class="t"/></svg>';
  return s;
}
