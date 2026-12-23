const shortcuts = {
  ' ': 'confirm', enter: 'confirm', c: 'claim', m: 'unveil',
  r: 'retry', p: 'pause', h: 'hint', '?': 'help',
};

export function shortcut(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  const key = event.key.toLowerCase();
  if (Object.hasOwn(shortcuts, key)) return shortcuts[key];
  if (/^[1-5]$/.test(key)) return Number(key);
  // The unshifted number row can be punctuation on AZERTY.
  if (/^Digit[1-5]$/.test(event.code) && !/^[a-z0-9]$/.test(key)) return Number(event.code.at(-1));
}
