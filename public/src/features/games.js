export function gameForUrl({ hash, search }) {
  if (/^#space=[\w-]+$/.test(hash)) return 'irl-spaces';
  const game = new URLSearchParams(search).get('game');
  return ['marsbound', 'irl-spaces', 'night-shift', 'gravity-day-job'].includes(game) ? game : 'rewind-the-room';
}
