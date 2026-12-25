import { loadFeatures } from './features/registry.js';
import { renderHistory, setupHistory } from './history.js';
import { gameForUrl, gamePages } from './features/games.js';

const dialog = document.querySelector('#history-dialog');
const trigger = document.querySelector('#history-trigger');
setupHistory(
  dialog,
  trigger,
  document.querySelector('#history-close'),
);

let snapshot = '';
let refreshing = false;
async function refreshHistory() {
  if (refreshing || document.hidden) return;
  refreshing = true;
  try {
    const features = await loadFeatures();
    const next = JSON.stringify(features);
    if (next !== snapshot) {
      renderHistory(features, document.querySelector('#history-entries'),
        document.querySelector('#feature-count'), document.querySelector('#history-progress'),
        document.querySelector('#version-label'));
      snapshot = next;
    }
  } catch {
    // Retain the last good history during an outage, then retry automatically.
  } finally {
    refreshing = false;
  }
}

refreshHistory();
setInterval(refreshHistory, 15000);
trigger.addEventListener('click', refreshHistory);
document.addEventListener('visibilitychange', refreshHistory);
window.addEventListener('focus', refreshHistory);

const game = gameForUrl(location);
const page = gamePages[game];
// Opt in per game: unrelated body:has() rules otherwise run on every transfer.
// Older games still use the full cascade, including cross-game styles.
const gameStyle = document.head.querySelector('link[data-game-style="' + game + '"]');
if (gameStyle) {
  for (const link of document.head.querySelectorAll('link[rel="stylesheet"]:not([data-shared])')) {
    if (link !== gameStyle) link.disabled = true;
  }
}
const games = document.querySelector('#games-menu');
const section = document.querySelector(page.section);
section.hidden = false;
const button = section.querySelector('.games-button');
if (button) {
  games.querySelector('[data-game="' + game + '"]').setAttribute('aria-current', 'page');
  function positionMenu() {
    const { left, bottom } = button.getBoundingClientRect();
    games.style.left = Math.max(0, Math.min(left, innerWidth - games.offsetWidth - 8)) + 'px';
    games.style.top = bottom + 6 + 'px';
  }
  button.addEventListener('click', () => {
    games.showModal();
    positionMenu();
    button.setAttribute('aria-expanded', 'true');
  });
  games.addEventListener('close', () => button.setAttribute('aria-expanded', 'false'));
  games.addEventListener('click', event => {
    if (event.target === games || event.target.closest('[aria-current]')) {
      event.preventDefault();
      games.close();
    }
  });
  window.addEventListener('resize', () => {
    if (games.open) positionMenu();
  });
  window.addEventListener('hashchange', () => {
    if (gameForUrl(location) === 'irl-spaces') location.reload();
  });
}
try {
  document.title = page.title + ' · FeatureCreep';
  document.querySelector('link[rel="icon"]').href = new URL(
    page.icon ? './features/' + page.icon : '../favicon.svg', import.meta.url).href;
  if (game === 'subak-one-river-forty-farms') {
    const { mountSubak } = await import('./features/subak/index.js');
    await mountSubak(section);
  } else if (game === 'please-wait') {
    const { mountCanyon } = await import('./features/canyon/index.js');
    await mountCanyon(section);
  } else if (game === 'overdue-moons') {
    const { mountOrrery } = await import('./features/overdue/index.js');
    await mountOrrery(section);
  } else if (game === 'ketchup-physics') {
    const { mountDiner } = await import('./features/ketchup/index.js');
    await mountDiner(section);
  } else if (game === 'wonky-cart') {
    const { mountMarket } = await import('./features/wonky/index.js');
    await mountMarket(section);
  } else if (game === 'static-cling') {
    const { mountCling } = await import('./features/cling/index.js');
    await mountCling(section);
  } else if (game === 'homework-transfer') {
    const { mountHomework } = await import('./features/homework/index.js');
    await mountHomework(section);
  } else if (game === 'snow-globe-mayor') {
    const { mountFlurry } = await import('./features/flurry/index.js');
    await mountFlurry(section);
  } else if (game === 'batik-flood') {
    const { mountBatik } = await import('./features/batik/index.js');
    mountBatik(section);
  } else if (game === 'shifting-shards') {
    const { mountShards } = await import('./features/shards/index.js');
    await mountShards(section);
  } else if (game === 'counting-sheep') {
    const { mountSheep } = await import('./features/sheep/index.js');
    await mountSheep(section);
  } else if (game === 'geometry-affinity') {
    const { mountAffinity } = await import('./features/affinity/index.js');
    await mountAffinity(section);
  } else if (game === 'fridge-magnet-shuffle') {
    const { mountFridge } = await import('./features/fridge/index.js');
    await mountFridge(section);
  } else if (game === 'mist-mirror-lake') {
    const { mountLake } = await import('./features/mist/index.js');
    await mountLake(section);
  } else if (game === 'highlighter-maze') {
    const { mountHighlighter } = await import('./features/highlighter/index.js');
    await mountHighlighter(section);
  } else if (game === 'ramen-rescue') {
    const { mountRamen } = await import('./features/ramen/index.js');
    await mountRamen(section);
  } else if (game === 'spiral-stairlift') {
    const { mountSpiral } = await import('./features/spiral/index.js');
    await mountSpiral(section);
  } else if (game === 'windshield-ferry') {
    const { mountWindshield } = await import('./features/windshield/index.js');
    await mountWindshield(section);
  } else if (game === 'sound-thief') {
    const { mountSoundThief } = await import('./features/sound-thief/index.js');
    await mountSoundThief(section);
  } else if (game === 'wayang-be-the-shadow') {
    const { mountWayang } = await import('./features/wayang/index.js');
    await mountWayang(section);
  } else if (game === 'last-coin-teddy') {
    const { mountTeddy } = await import('./features/teddy/index.js');
    await mountTeddy(section);
  } else if (game === 'panorama-dachshund') {
    const { mountPanorama } = await import('./features/panorama/index.js');
    await mountPanorama(section);
  } else if (game === 'orbital-relay') {
    const { mountRelay } = await import('./features/relay/index.js');
    await mountRelay(section);
  } else if (game === 'shadow-barber') {
    const { mountBarber } = await import('./features/barber/index.js');
    await mountBarber(section);
  } else if (game === 'growing-cursor') {
    const { mountGrowingCursor } = await import('./features/cursor/index.js');
    await mountGrowingCursor(section);
  } else if (game === 'silver-sponsor') {
    const { mountSilver } = await import('./features/silver/index.js');
    await mountSilver(section);
  } else if (game === 'terrible-glue') {
    const { mountGlue } = await import('./features/glue/index.js');
    mountGlue(section);
  } else if (game === 'slice') {
    const { mountSlice } = await import('./features/slice/index.js');
    await mountSlice(section);
  } else if (game === 'butter-eight') {
    const { mountButter } = await import('./features/butter/index.js');
    await mountButter(section);
  } else if (game === 'teaspoon-regatta') {
    const { mountRegatta } = await import('./features/regatta/index.js');
    await mountRegatta(section);
  } else if (game === 'one-stamp') {
    const { mountStamp } = await import('./features/stamp/index.js');
    await mountStamp(section);
  } else if (game === 'the-masked-oracle') {
    const { mountOracle } = await import('./features/oracle/index.js');
    mountOracle(section);
  } else if (game === 'three-minutes-to-noon') {
    const { mountNoon } = await import('./features/noon/index.js');
    await mountNoon(section);
  } else if (game === 'four-lanterns') {
    const { mountLanterns } = await import('./features/lanterns/index.js');
    await mountLanterns(section);
  } else if (game === 'five-fries') {
    const { mountFries } = await import('./features/fries/index.js');
    await mountFries(section);
  } else if (game === 'shade-courier') {
    const { mountShade } = await import('./features/shade/index.js');
    await mountShade(section);
  } else if (game === 'recoil-rescue') {
    const { mountRescue } = await import('./features/recoil/index.js');
    await mountRescue(section);
  } else if (game === 'music-box-moon') {
    const { mountMusicBox } = await import('./features/musicbox/index.js');
    await mountMusicBox(section);
  } else if (game === 'left-hand-line-manager') {
    const { mountManager } = await import('./features/manager/index.js');
    await mountManager(section);
  } else if (game === 'orange-on-tiptoe') {
    const { mountTiptoe } = await import('./features/tiptoe/index.js');
    await mountTiptoe(section);
  } else if (game === 'woodpecker-pinball') {
    const { mountWoodpecker } = await import('./features/woodpecker/index.js');
    await mountWoodpecker(section);
  } else if (game === 'ice-cream-atlas') {
    const { mountAtlas } = await import('./features/atlas/index.js');
    await mountAtlas(section);
  } else if (game === 'crow-shift') {
    const { mountCrow } = await import('./features/crow/index.js');
    await mountCrow(section);
  } else if (game === 'the-last-elevator-button') {
    const { mountElevator } = await import('./features/elevator/index.js');
    await mountElevator(section);
  } else if (game === 'north-is-a-teaspoon') {
    const { mountTeaspoon } = await import('./features/teaspoon/index.js');
    await mountTeaspoon(section);
  } else if (game === 'the-pin-that-holds-tuesday') {
    const { mountExpress } = await import('./features/express/index.js');
    await mountExpress(section);
  } else if (game === 'ghost-for-sale') {
    const { mountGhost } = await import('./features/ghost/index.js');
    await mountGhost(section);
  } else if (game === 'one-musical-rest') {
    const { mountParade } = await import('./features/parade/index.js');
    await mountParade(section);
  } else if (game === 'birthday-candle-escape') {
    const { mountCandle } = await import('./features/candle/index.js');
    await mountCandle(section);
  } else if (game === 'hiccup-museum') {
    const { mountHiccup } = await import('./features/hiccup/index.js');
    await mountHiccup(section);
  } else if (game === 'knitted-road') {
    const { mountKnit } = await import('./features/knit/index.js');
    await mountKnit(section);
  } else if (game === 'museum-of-borrowed-colors') {
    const { mountMuseum } = await import('./features/museum/index.js');
    await mountMuseum(section);
  } else if (game === 'table-seven') {
    const { mountSeven } = await import('./features/seven/index.js');
    await mountSeven(section);
  } else if (game === 'the-goat-is-mayor') {
    const { mountMayor } = await import('./features/mayor/index.js');
    await mountMayor(section);
  } else if (game === 'snow-globe-school-buses') {
    const { mountSnow } = await import('./features/snow/index.js');
    await mountSnow(section);
  } else if (game === 'exit-signs') {
    const { mountExit } = await import('./features/exit/index.js');
    await mountExit(section);
  } else if (game === 'dewdrop-navigation') {
    const { mountDewdrop } = await import('./features/dew/index.js');
    await mountDewdrop(section);
  } else if (game === 'pelican-lost-and-found') {
    const { mountPelican } = await import('./features/pelican/index.js');
    await mountPelican(section);
  } else if (game === 'signature-river') {
    const { mountRiver } = await import('./features/river/index.js');
    await mountRiver(section);
  } else if (game === 'shared-tuesday') {
    const { mountTuesday } = await import('./features/tuesday/index.js');
    await mountTuesday(section);
  } else if (game === 'moon-counterweight') {
    const { mountRecital } = await import('./features/recital/index.js');
    await mountRecital(section);
  } else if (game === 'two-cuts-one-tilt') {
    const { mountParty } = await import('./features/party/index.js');
    await mountParty(section);
  } else if (game === 'dead-heat') {
    const { mountHeat } = await import('./features/heat/index.js');
    await mountHeat(section);
  } else if (game === 'typo-crane') {
    const { mountCrane } = await import('./features/crane/index.js');
    await mountCrane(section);
  } else if (game === 'postage-planet') {
    const { mountPostage } = await import('./features/postage/index.js');
    await mountPostage(section);
  } else if (game === 'sandcastle-forecast') {
    const { mountBeach } = await import('./features/sandcastle/index.js');
    await mountBeach(section);
  } else if (game === 'elevator-treaty') {
    const { mountTreaty } = await import('./features/treaty/index.js');
    await mountTreaty(section);
  } else if (game === 'three-sips') {
    const { mountSips } = await import('./features/sips/index.js');
    await mountSips(section);
  } else if (game === 'octopus-mail') {
    const { mountMail } = await import('./features/mail/index.js');
    await mountMail(section);
  } else if (game === 'accordion-penalties') {
    const { mountPenalties } = await import('./features/accordion/index.js');
    await mountPenalties(section);
  } else if (game === 'fox-on-the-keys') {
    const { mountFox } = await import('./features/fox/index.js');
    await mountFox(section);
  } else if (game === 'punctured-moon') {
    const { mountPuncture } = await import('./features/puncture/index.js');
    await mountPuncture(section);
  } else if (game === 'one-battery') {
    const { mountBattery } = await import('./features/battery/index.js');
    await mountBattery(section);
  } else if (game === 'teapot-lighthouse') {
    const { mountTeapot } = await import('./features/teapot/index.js');
    await mountTeapot(section);
  } else if (game === 'one-spool') {
    const { mountSpool } = await import('./features/spool/index.js');
    await mountSpool(section);
  } else if (game === 'eclipse-smuggler') {
    const { mountEclipse } = await import('./features/eclipse/index.js');
    await mountEclipse(section);
  } else if (game === 'strawberry-clock') {
    const { mountClock } = await import('./features/strawberry/index.js');
    await mountClock(section);
  } else if (game === 'three-shushes') {
    const { mountShush } = await import('./features/shush/index.js');
    await mountShush(section);
  } else if (game === 'record-skater') {
    const { mountSkater } = await import('./features/skater/index.js');
    await mountSkater(section);
  } else if (game === 'two-splashes') {
    const { mountSplashes } = await import('./features/splashes/index.js');
    await mountSplashes(section);
  } else if (game === 'unzip-the-moon') {
    const { mountUnzip } = await import('./features/unzip/index.js');
    await mountUnzip(section);
  } else if (game === 'car-window-parkour') {
    const { mountParkour } = await import('./features/parkour/index.js');
    await mountParkour(section);
  } else if (game === 'last-second-swap') {
    const { mountSwap } = await import('./features/swap/index.js');
    await mountSwap(section);
  } else if (game === 'piano-lily-pads') {
    const { mountLily } = await import('./features/lily/index.js');
    await mountLily(section);
  } else if (game === 'antipode-rescue') {
    const { mountAntipode } = await import('./features/antipode/index.js');
    await mountAntipode(section);
  } else if (game === 're-entry-burrito') {
    const { mountBurrito } = await import('./features/burrito/index.js');
    await mountBurrito(section);
  } else if (game === 'orbital-railway') {
    const { mountOrbital } = await import('./features/orbital/index.js');
    await mountOrbital(section);
  } else if (game === 'dual-window-wormhole') {
    const { mountWormhole } = await import('./features/wormhole/index.js');
    await mountWormhole(section);
  } else if (game === 'peekaboo-planet') {
    const play = section.querySelector('#pp-begin');
    const request = () => {
      play.setAttribute('aria-busy', 'true');
      play.querySelector('span').textContent = 'Focusing…';
    };
    const key = event => {
      if (event.target === document.body && ['Space', 'Enter'].includes(event.code)) {
        event.preventDefault();
        request();
      }
    };
    play.addEventListener('click', request);
    window.addEventListener('keydown', key);
    try {
      const { mountPeekaboo } = await import('./features/peekaboo/index.js');
      await mountPeekaboo(section);
    } finally {
      play.removeEventListener('click', request);
      window.removeEventListener('keydown', key);
    }
  } else if (game === 'breadcrumb-trail') {
    const play = section.querySelector('#bt-begin');
    play.onclick = () => {
      play.setAttribute('aria-busy', 'true');
      play.querySelector('span').textContent = 'Packing…';
    };
    const earlyStart = event => {
      if (event.target === document.body && ['Space', 'Enter'].includes(event.code)) {
        event.preventDefault();
        play.click();
      }
    };
    window.addEventListener('keydown', earlyStart);
    try {
      const { mountTrail } = await import('./features/trail/index.js');
      mountTrail(section, play.hasAttribute('aria-busy'));
    } finally {
      window.removeEventListener('keydown', earlyStart);
    }
  } else if (game === 'last-pixel') {
    // The title is interactive while the game module and its dependencies load.
    const play = section.querySelector('#px-play');
    let requested = false;
    play.onclick = () => {
      requested = true;
      play.querySelector('span').textContent = 'Powering up…';
    };
    if (document.activeElement === document.body) play.focus({ preventScroll: true });
    const { mountPixel } = await import('./features/pixel/index.js');
    await mountPixel(section, requested);
  } else if (game === 'the-604') {
    const { mountRail } = await import('./features/rail/index.js');
    await mountRail(section);
  } else if (game === 'moon-reflection') {
    const { mountReflection } = await import('./features/reflection/index.js');
    await mountReflection(section);
  } else if (game === 'physics-market') {
    const { mountMarket } = await import('./features/market/index.js');
    await mountMarket(section);
  } else if (game === 'tow-a-sunrise') {
    const { mountSunrise } = await import('./features/sunrise/index.js');
    await mountSunrise(section);
  } else if (game === 'stitch-the-planet') {
    const { mountStitch } = await import('./features/stitch/index.js');
    await mountStitch(section);
  } else if (game === 'the-cat-outside-the-universe') {
    const { mountCat } = await import('./features/cat/index.js');
    await mountCat(section);
  } else if (game === 'the-universe-has-one-outlet') {
    const { mountOutlet } = await import('./features/outlet/index.js');
    await mountOutlet(section);
  } else if (game === 'sinking-stash') {
    const { mountStash } = await import('./features/stash/index.js');
    await mountStash(section);
  } else if (game === 'bottled-sounds') {
    const { mountBottled } = await import('./features/bottled/index.js');
    await mountBottled(section);
  } else if (game === 'bureaucracy-boss') {
    const { mountBureau } = await import('./features/bureau/index.js');
    await mountBureau(section);
  } else if (game === 'ocean-moon-rescue') {
    const { mountOcean } = await import('./features/ocean/index.js');
    await mountOcean(section);
  } else if (game === 'ufo-driving-test') {
    const { mountUfo } = await import('./features/ufo/index.js');
    await mountUfo(section);
  } else if (game === 'the-floor-has-a-return-policy') {
    const { mountReturns } = await import('./features/returns/index.js');
    await mountReturns(section);
  } else if (game === 'reel-in-devin') {
    const { mountReel } = await import('./features/reel/index.js');
    await mountReel(section);
  } else if (game === 'asteroid-fetch') {
    const { mountFetch } = await import('./features/fetch/index.js');
    await mountFetch(section);
  } else if (game === 'time-loop-junkyard') {
    const { mountJunkyard } = await import('./features/junkyard/index.js');
    await mountJunkyard(section);
  } else if (game === '99-percent-runway') {
    const { mountRunway } = await import('./features/runway/index.js');
    mountRunway(section);
  } else if (game === 'intergalactic-movers') {
    const { mountMovers } = await import('./features/movers/index.js');
    mountMovers(section);
  } else if (game === 'five-seconds-behind') {
    const { mountBehind } = await import('./features/behind/index.js');
    await mountBehind(section);
  } else if (game === 'outrun-the-light') {
    const { mountOutrun } = await import('./features/outrun/index.js');
    await mountOutrun(section);
  } else if (game === 'dont-wake-the-moon') {
    const { mountMoon } = await import('./features/moon/index.js');
    await mountMoon(section);
  } else if (game === 'salvage-planet') {
    const { mountSalvage } = await import('./features/salvage/index.js');
    await mountSalvage(section);
  } else if (game === 'vampire-beach-wedding') {
    const { mountWedding } = await import('./features/wedding/index.js');
    await mountWedding(section);
  } else if (game === 'fragile-mars-delivery') {
    const { mountDelivery } = await import('./features/delivery/index.js');
    await mountDelivery(section);
  } else if (game === 'rewind-the-room') {
    const { mountRewind } = await import('./features/rewind/index.js');
    await mountRewind(section);
  } else if (game === 'gravity-day-job') {
    const { mountGravity } = await import('./features/gravity/index.js');
    await mountGravity();
  } else if (game === 'night-shift') {
    const { mountWarehouse } = await import('./features/warehouse/index.js');
    mountWarehouse();
  } else {
    const { mountGalaxy } = await import('./features/galaxy/index.js');
    mountGalaxy(game === 'irl-spaces');
  }
} catch (error) {
  document.querySelector(page.fallback).hidden = false;
  if (game === 'peekaboo-planet') {
    section.querySelector('#pp-begin').hidden = true;
  }
  if (game === 'breadcrumb-trail') {
    const play = section.querySelector('#bt-begin');
    play.disabled = true;
    play.querySelector('span').textContent = 'Unavailable';
  }
  if (game === 'last-pixel') {
    const play = section.querySelector('#px-play');
    play.disabled = true;
    play.querySelector('span').textContent = 'Unavailable';
    play.querySelector('kbd').hidden = true;
  }
  if (page.section === '#main') document.querySelector('#launch-label').textContent = 'WebGL unavailable';
  console.error('Game initialization failed', error);
}
