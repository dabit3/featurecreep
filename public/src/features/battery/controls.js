import { bodyHeight, rigs, socket } from './yard.js';

const actions = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  arrowup: 'jump', w: 'jump', ' ': 'throw', q: 'target', e: 'target',
  r: 'retry', p: 'pause', escape: 'pause', m: 'sound',
};

export function keyAction(event) {
  if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
  const key = event.key.toLowerCase();
  if (Object.hasOwn(actions, key)) return actions[key];
}

export function keyId(event) {
  return event.code && event.code !== 'Unidentified' ? event.code : event.key.toLowerCase();
}

export function onChassis(bot, aim, padding = .08) {
  return Math.abs(aim.x - bot.x) <= rigs[bot.kind].width / 2 + padding &&
    aim.y >= bot.y - padding && aim.y <= bot.y + bodyHeight(bot) + padding;
}

export function pointerPlan(yard, aim) {
  if (!yard.actor) return null;
  if (onChassis(yard.actor, aim)) {
    // A walking robot may be directly in front of a shield's socket.
    const overlap = yard.targets.find(bot => {
      const p = socket(bot);
      return Math.hypot(aim.x - p.x, aim.y - p.y) < .23;
    });
    return overlap ? yard.plan(overlap) : null;
  }
  return yard.plan(null, aim);
}

export function instructions(yard, state, touch) {
  const { index, actor, bay, result, latched, flight, devin, crawler, shield, loader } = yard;
  const { charging, preview } = state;
  if (result === 'clear') return ['Bay clear', 'Entering the next bay…'];
  if (result === 'lost') return ['Power lost', ''];
  if (result === 'won') return ['Self-catch!', 'The whole yard is behind you.'];
  if (flight?.self) return ['Catch yourself', 'One cell. One empty shell.'];
  if (flight) return ['Cell in flight', ''];
  if (latched) {
    if (preview?.locked) return ['Release now', 'Your shell will meet the cell at the gate.'];
    if (charging || preview) return ['Line up the catch', 'Release when the arc locks onto your shell.'];
    return ['Throw into yourself', touch ? 'Hold Throw until cyan, or tap the far socket.'
      : 'Hold Space until cyan, or drag to the far socket.'];
  }
  if (bay.spring) return ['Step on the spring', 'Your empty shell will launch after the cell.'];
  if (preview && !preview.locked) return ['Aim at a socket', 'Release over your own bot to cancel.'];
  if (preview?.target && preview.target !== yard.suggested) {
    const name = rigs[preview.target.kind].name;
    const tip = preview.target === crawler && crawler.bridge
      ? 'Powering the Crawler retracts the bridge.'
      : touch ? 'Release to transfer the cell.' : 'Release the drag or press Space to throw.';
    return ['Power the ' + name, tip];
  }
  if (actor !== devin) {
    if (!yard.targets.includes(devin)) return ['Out of range', 'Move back toward Devin before you throw.'];
    if (yard.docked(actor)) {
      const action = actor === loader ? 'Fold the Loader into a step.'
        : actor === crawler ? 'Extend the Crawler’s bridge.' : 'Keep the cutter off your path.';
      return ['Throw back to Devin', action];
    }
    if (actor === loader) return ['Drive the Loader right', 'Park on the stripes below the high ledge.'];
    if (actor === crawler) return ['Drive to the edge', 'Line up the Crawler with the stripes.'];
    return ['Block the cutter', 'Drive the Bulwark into the beam.'];
  }
  const offer = touch ? 'Tap its socket, or drag the cell to it.' : 'Drag to its socket or press Space.';
  if (loader) {
    if (!yard.docked(loader)) return ['Power the Loader', offer];
    if (devin.y < bay.decks[2].top - .02) {
      if (devin.x > loader.x && devin.y < rigs.loader.folded - .04) {
        return ['Jump back onto the Loader', 'Jump left first, then right to the gate.'];
      }
      return devin.y < rigs.loader.folded - .04
        ? ['Climb the empty Loader', 'Run right and jump onto the yellow roof.']
        : ['Jump to the gate', 'Jump right again from the Loader.'];
    }
  }
  if (crawler) {
    if (!crawler.bridge) return ['Power the Crawler', offer];
    if (devin.x < crawler.x + .3 && devin.y < .7) return ['Jump onto the Crawler', 'Run right and jump onto its tracks.'];
    if (devin.x < bay.decks[1].left && (!shield || (!yard.suggested && !yard.covered))) {
      return ['Cross the bridge', shield ? 'Move closer to the Bulwark.' : 'Follow the truss to the other side.'];
    }
  }
  if (shield) {
    if (!yard.covered) return ['Power the Bulwark', offer];
    if (devin.x < bay.beam + .5) return ['Walk under the shield', 'Stay on the ground until you pass the beam.'];
    if (devin.y < .92) return ['Jump up to the gate', 'Keep moving right as you jump.'];
  }
  return ['Reach the gate', index ? 'Move right through the yellow frame.' : 'Walk through the striped gate.'];
}
