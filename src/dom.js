// The only way this app puts text on the page. Text is never treated as HTML,
// so a file with code hidden in a name cannot run it.
/** Keeps a year such as 2019-20 on one line. */
function keepYears(child) {
  if (typeof child !== 'string' || !/\d{4}-\d{2}/.test(child)) return [child];
  return child.split(/(\b\d{4}-\d{2}\b)/).filter(Boolean).map((part) => {
    if (!/^\d{4}-\d{2}$/.test(part)) return part;
    const span = document.createElement('span');
    span.className = 'keep';
    span.textContent = part;
    return span;
  });
}

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'style') for (const [k, v] of Object.entries(value)) node.style.setProperty(k, v);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter((c) => c != null && c !== false && c !== '').flatMap(keepYears));
  return node;
}
