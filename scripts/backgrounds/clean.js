// Run in a hero's page before its picture is taken: everything that is page and not picture
// goes (texts, buttons, rulers, progress lines), so only the scene is left. The scene is what
// is drawn or photographed; a scene of list.mjs names the rest of its set with `keep`.
((keep) => {
  const css = document.createElement('style');
  css.textContent = `header, nav, footer, button, a, input, form, label, [role="button"], [role="dialog"], [class*="cursor"], [class*="loader"]
    { visibility: hidden !important; opacity: 0 !important; }`;
  document.head.append(css);
  const scene = ['canvas', 'video', 'img', 'picture', ...(keep ? [keep, `${keep} *`] : [])].join(',');
  const hide = (e) => e.style?.setProperty('visibility', 'hidden', 'important');
  for (const e of document.body.querySelectorAll('*')) {
    if (/^(SCRIPT|STYLE|LINK)$/.test(e.tagName) || e.matches(scene)) continue;
    if (!e.querySelector(scene)) hide(e);
    else if ([...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) e.style.setProperty('color', 'transparent', 'important');
  }
})(window.__keep)
