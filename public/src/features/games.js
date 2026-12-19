export function gameForUrl({ hash, search }) {
  if (/^#space=[\w-]+$/.test(hash)) return 'irl-spaces';
  const game = new URLSearchParams(search).get('game');
  return game === 'marsbound' || game === 'irl-spaces' ? game : 'night-shift';
}
