from pathlib import Path
import re
import tempfile
import unittest

from scripts.build import build


class BuildTests(unittest.TestCase):
    def test_versions_assets_on_every_page_and_preserves_navigation(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source, output = root / "public", root / "dist"
            source.mkdir()
            (source / "guide").mkdir()
            (source / "index.html").write_text(
                '<a href="/rules">Rules</a><a href="/rules.html">Local rules</a>'
            )
            page = '<link href="/styles.css" rel="stylesheet"><a href="/">Home</a>'
            (source / "rules.html").write_text(page)
            (source / "guide" / "index.html").write_text(page)
            (source / "styles.css").write_text("body { color: white; }")

            prefix = build(source, output)
            for relative in ("rules.html", "guide/index.html"):
                with self.subTest(page=relative):
                    html = (output / relative).read_text()
                    self.assertIn(f'href="{prefix}/styles.css"', html)
                    self.assertIn('<a href="/">Home</a>', html)
                    self.assertEqual((source / relative).read_text(), page)
            self.assertIn('href="/rules"', (output / "index.html").read_text())
            self.assertIn('href="/rules.html"', (output / "index.html").read_text())

    def test_versions_full_module_graph_and_invalidates_on_nested_changes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source, output = root / "public", root / "dist"
            (source / "src" / "lazy").mkdir(parents=True)
            (source / "index.html").write_text(
                '<a href="/">Home</a><link href="/styles.css" rel="stylesheet">'
                '<script type="module" src="/src/main.js"></script>'
            )
            (source / "styles.css").write_text("body { color: white; }")
            main = "import './history.js'; import('./lazy/index.js');"
            (source / "src" / "main.js").write_text(main)
            (source / "src" / "history.js").write_text("export const history = [];")
            lazy = source / "src" / "lazy" / "index.js"
            lazy.write_text("import '../history.js'; export const version = 1;")

            first = build(source, output)
            html = (output / "index.html").read_text()
            self.assertIn(f'href="{first}/styles.css"', html)
            self.assertIn(f'src="{first}/src/main.js"', html)
            self.assertIn('<a href="/">', html)
            for relative in ("src/main.js", "src/history.js", "src/lazy/index.js"):
                self.assertEqual(
                    (output / first.lstrip("/") / relative).read_bytes(),
                    (source / relative).read_bytes(),
                )
            self.assertEqual(first, build(source, output))
            self.assertNotIn("/assets/", (source / "index.html").read_text())

            # A nested dynamic module alone must also bust cached entry/CSS URLs.
            lazy.write_text("export const version = 2;")
            second = build(source, output)
            self.assertNotEqual(first, second)
            self.assertIn(f'src="{second}/src/main.js"', (output / "index.html").read_text())
            self.assertFalse((output / first.lstrip("/")).exists())
            self.assertEqual((output / second.lstrip("/") / "src/main.js").read_text(), main)

    def test_real_site_uses_versioned_assets_and_resolvable_imports(self):
        source = Path(__file__).resolve().parent.parent / "public"
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "dist"
            prefix = build(source, output)
            html = (output / "index.html").read_text()
            self.assertIn('<meta name="theme-color" content="#103e36"', html)
            ids = re.findall(r'\sid="([^"]+)"', html)
            self.assertEqual(len(set(ids)), len(ids), "Game controls need unique ids across routes")
            self.assertIn(f'href="{prefix}/sunrise.css"', html)
            self.assertIn(f'href="{prefix}/market.css"', html)
            self.assertIn(f'href="{prefix}/reflection.css"', html)
            self.assertIn(f'href="{prefix}/rail.css"', html)
            self.assertIn(f'href="{prefix}/pixel.css"', html)
            self.assertIn(f'href="{prefix}/trail.css"', html)
            self.assertIn(f'href="{prefix}/peekaboo.css"', html)
            self.assertIn(f'href="{prefix}/wormhole.css"', html)
            self.assertIn(f'href="{prefix}/orbital.css"', html)
            self.assertIn(f'href="{prefix}/burrito.css"', html)
            self.assertRegex(html, r'<button id="rb-sound"[^>]*aria-pressed="false"')
            self.assertIn(f'href="{prefix}/antipode.css"', html)
            self.assertIn(f'src="{prefix}/src/features/antipode/art/strata.svg"', html)
            self.assertIn(f'href="{prefix}/lily.css"', html)
            self.assertIn(f'src="{prefix}/src/features/lily/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/swap.css"', html)
            self.assertIn(f'src="{prefix}/src/features/swap/art/mask.webp"', html)
            self.assertIn(f'src="{prefix}/src/features/swap/art/title.webp"', html)
            self.assertIn(f'href="{prefix}/parkour.css"', html)
            self.assertTrue((output / prefix.lstrip("/") / "src/features/parkour/art/window.svg").is_file())
            self.assertIn(f'src="{prefix}/src/features/parkour/art/title.webp"', html)
            self.assertIn(f'href="{prefix}/unzip.css"', html)
            self.assertIn(f'src="{prefix}/src/features/unzip/art/tide.svg"', html)
            self.assertIn(f'href="{prefix}/splashes.css"', html)
            self.assertIn(f'src="{prefix}/src/features/splashes/art/fluke.svg"', html)
            self.assertIn(f'href="{prefix}/skater.css"', html)
            self.assertIn(f'src="{prefix}/src/features/skater/art/gramophone.svg"', html)
            self.assertIn(f'href="{prefix}/shush.css"', html)
            self.assertIn(f'src="{prefix}/src/features/shush/art/projector.svg"', html)
            self.assertIn(f'href="{prefix}/strawberry.css"', html)
            self.assertIn(f'src="{prefix}/src/features/strawberry/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/eclipse.css"', html)
            self.assertIn(f'src="{prefix}/src/features/eclipse/art/eclipse.svg"', html)
            self.assertIn(f'href="{prefix}/spool.css"', html)
            self.assertTrue((output / prefix.lstrip("/") / "src/features/spool/art/beacon.svg").is_file())
            self.assertIn(f'href="{prefix}/teapot.css"', html)
            self.assertTrue((output / prefix.lstrip("/") / "src/features/teapot/art/kettle.svg").is_file())
            self.assertIn(f'src="{prefix}/src/features/teapot/art/letters.webp"', html)
            teapot = output / prefix.lstrip("/") / "src/features/teapot"
            for image in ["headland", "phone", "letters", "trademark", "handle", "sound", "tower", "spout",
                          "gold", "aqua", "coral", "basalt", "skerry", "customs", "vapour", "sugar", "fog", "pier"]:
                self.assertTrue((teapot / "art" / f"{image}.webp").is_file())
            for name in ["swell", "boil", "oak", "seal", "toll"]:
                self.assertTrue((teapot / "audio" / f"{name}.mp3").is_file())
            self.assertIn(f'src="{prefix}/src/features/spool/art/lettering.webp"', html)
            spool = output / prefix.lstrip("/") / "src/features/spool/art"
            for image in ["town", "wall", "loft", "garden", "pier", "bay", "hero", "vertical"]:
                self.assertTrue((spool / f"{image}.webp").is_file())
            eclipse = output / prefix.lstrip("/") / "src/features/eclipse/art"
            for image in ["key", "sky", "ship", "cold", "earth", "mars", "moon", "rock", "phobos", "deimos"]:
                self.assertTrue((eclipse / f"{image}.webp").is_file())
            clock_art = output / prefix.lstrip("/") / "src/features/strawberry/art"
            for image in ["shop", "name", "bee", "dial", "basket", "berry1", "berry2", "berry3"]:
                self.assertTrue((clock_art / f"{image}.webp").is_file())
            shush = output / prefix.lstrip("/") / "src/features/shush"
            for image in ["hall", "gallery", "title", "row0", "row1", "tiers0", "tiers1", "patron", "glare",
                          "shush", "sealed", "open", "reach", "chip", "clock", "chase", "whisper", "storm", "stare", "blast"]:
                self.assertTrue((shush / "art" / f"{image}.webp").is_file())
            for sound in ["audience", "boom", "crunch", "engine", "foil", "gulp", "rip", "shh", "thunder", "whisper"]:
                self.assertTrue((shush / "audio" / f"{sound}.mp3").is_file())
            self.assertIn(f'src="{prefix}/src/features/skater/art/lettering.webp"', html)
            art = output / prefix.lstrip("/") / "src/features/skater/art"
            for image in ["hall", "vinyl", "arm", "pivot", "glide", "dip", "leap", "swan", "moon", "lyre", "swallow"]:
                self.assertTrue((art / f"{image}.webp").is_file())
            for sound in ["cough", "throat", "sneeze", "chair"]:
                self.assertTrue((art / f"{sound}.mp3").is_file())
            self.assertIn(f'src="{prefix}/src/features/splashes/art/title.webp"', html)
            for image in ["ascent", "daybreak", "brush", "mother", "calf", "breach", "grain", "sheaf", "breaker", "foam",
                          "coast", "haven", "shoal", "mill", "sails", "wall", "barn", "fence", "hedge", "silo", "rocks", "scarecrow"]:
                self.assertTrue((output / prefix.lstrip("/") / f"src/features/splashes/art/{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/unzip/art/title.webp"', html)
            for image in ["brand", "tug", "crown", "keel", "slider", "pull", "sea", "surf", "sky",
                          "selene", "cinder", "rime", "sloop", "schooner", "clipper"]:
                self.assertTrue((output / prefix.lstrip("/") / f"src/features/unzip/art/{image}.webp").is_file())
            for image in ["brand", "cabin", "concrete", "grass", "day", "sea", "lake", "pole", "stride",
                          "house-1", "house-2", "house-3", "house-4", "house-4-night"]:
                self.assertTrue((output / prefix.lstrip("/") / f"src/features/parkour/art/{image}.webp").is_file())
            ids = re.findall(r'\sid="([^"]+)"', html)
            self.assertEqual(len(ids), len(set(ids)))
            for image in ["title", "stone", "pad", "bloom", "frog", "leap", "back", "blink", "bow",
                          "star", "pond", "pool", "light", "koi", "wood"]:
                self.assertTrue((output / prefix.lstrip("/") / f"src/features/lily/art/{image}.webp").is_file())
            self.assertTrue((output / prefix.lstrip("/") / "src/features/burrito/art/comet.svg").is_file())
            for image in ["vault", "ice", "forge", "pod", "rover", "shard", "stairs", "bridge", "ramp", "wall"]:
                self.assertTrue((output / prefix.lstrip("/") / f"src/features/antipode/art/{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/burrito/art/badge.webp"', html)
            for image in ["ship", "ice", "toast", "char", "shock", "tempest", "sky", "dawn", "frost", "golden", "burnt"]:
                self.assertTrue((output / prefix.lstrip("/") / f"src/features/burrito/art/{image}.webp").is_file())
            self.assertTrue((output / prefix.lstrip("/") / "src/features/orbital/art/insignia.svg").is_file())
            self.assertIn(f'src="{prefix}/src/features/orbital/art/title.webp"', html)
            self.assertTrue((output / prefix.lstrip("/") / "src/features/wormhole/art/fold.svg").is_file())
            for image in ["engine", "coach", "wheel", "vapor", "beam", "bot", "terminal", "frost", "ember", "poster", "space"]:
                self.assertTrue((output / prefix.lstrip("/") / f"src/features/orbital/art/{image}.webp").is_file())
            self.assertTrue((output / prefix.lstrip("/") / "src/features/peekaboo/art/iris.svg").is_file())
            for image in ["dart", "crystal", "cobalt", "vault", "wake", "dock", "lens", "ion", "flux"]:
                self.assertTrue((output / prefix.lstrip("/") / f"src/features/wormhole/art/{image}.webp").is_file())
            self.assertTrue((output / prefix.lstrip("/") / "src/features/trail/art/loaf.svg").is_file())
            self.assertTrue((output / prefix.lstrip("/") / "src/features/pixel/art/signal.svg").is_file())
            self.assertTrue((output / prefix.lstrip("/") / "src/features/rail/art/express.svg").is_file())
            self.assertTrue((output / prefix.lstrip("/") / "src/features/reflection/art/crane.svg").is_file())
            self.assertTrue((output / prefix.lstrip("/") / "src/features/market/art/mint.svg").is_file())
            self.assertIn('<title>Subak: One River, Forty Farms · FeatureCreep</title>', html)
            self.assertIn(f'<link rel="icon" href="{prefix}/src/features/subak/art/emblem.webp"', html)
            self.assertIn(f'href="{prefix}/subak.css" data-game-style="subak-one-river-forty-farms"', html)
            subak = output / prefix.lstrip("/") / "src/features/subak/art"
            for image in ["valley", "valley-jade", "valley-gold", "ravine", "ravine-jade", "ravine-gold",
                          "gate", "duck", "emblem", "banner", "buttons", "title", "rice", "sun", "flower", "drop"]:
                self.assertTrue((subak / f"{image}.webp").is_file(), image)
            self.assertIn(f'href="{prefix}/canyon.css" data-game-style="please-wait"', html)
            canyon = output / prefix.lstrip("/") / "src/features/canyon/art"
            self.assertTrue((canyon / "flash.svg").is_file())
            for image in ["horizon", "tower", "west", "east", "bridge", "courier", "leap", "socket"]:
                self.assertTrue((canyon / f"{image}.webp").is_file(), image)
            self.assertIn(f'src="{prefix}/src/features/overdue/art/crest.webp"', html)
            self.assertIn(f'href="{prefix}/overdue.css" data-game-style="overdue-moons"', html)
            overdue = output / prefix.lstrip("/") / "src/features/overdue/art"
            for image in ["crest", "title", "firmament", "library", "umbra", "tug", "sun", "compass",
                          "saturn", "crescent", "walnut", "warden"]:
                self.assertTrue((overdue / f"{image}.webp").is_file(), image)
            self.assertIn(f'src="{prefix}/src/features/ketchup/art/tomato.webp"', html)
            self.assertIn(f'href="{prefix}/ketchup.css" data-game-style="ketchup-physics"', html)
            ketchup = output / prefix.lstrip("/") / "src/features/ketchup/art"
            for image in ["tomato", "sign", "dog", "bottle", "diner", "booth", "mess", "spill", "wave"]:
                self.assertTrue((ketchup / f"{image}.webp").is_file(), image)
            self.assertIn(f'src="{prefix}/src/features/wonky/art/market.svg"', html)
            self.assertIn(f'href="{prefix}/wonky.css" data-game-style="wonky-cart"', html)
            wonky = output / prefix.lstrip("/") / "src/features/wonky/art"
            for image in ["title", "clock", "clip", "tile", "produce", "dairy", "drinks", "flakes",
                          "bakes", "sacks", "milk", "melon", "flour", "cereal", "bread", "checkout",
                          "cart", "rim", "caster", "stack", "rolling", "can", "till", "belt", "grain"]:
                self.assertTrue((wonky / f"{image}.webp").is_file(), image)
            self.assertIn(f'src="{prefix}/src/features/cling/art/spin.svg"', html)
            self.assertIn(f'href="{prefix}/cling.css" data-game-style="static-cling"', html)
            cling = output / prefix.lstrip("/") / "src/features/cling/art"
            for image in ["drum", "porthole", "title", "enamel", "hinge", "screw", "timer", "control",
                          "start", "shake", "sock", "sock-joy", "sock-pressed", "hoodie", "jeans",
                          "towel", "tee", "scarf", "mint", "pink"]:
                self.assertTrue((cling / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/homework/art/eraser.svg"', html)
            for shared in ("styles", "galaxy", "gravity"):
                self.assertIn(f'href="{prefix}/{shared}.css" data-shared', html)
            self.assertIn(f'href="{prefix}/homework.css" data-game-style="homework-transfer"', html)
            self.assertRegex(html, r'<button id="hw-sound"[^>]*aria-pressed="false"')
            homework = output / prefix.lstrip("/") / "src/features/homework/art"
            for image in ["classroom", "sheet", "lettering", "teacher", "eraser", "red", "green",
                          "navy", "saturn", "rocket", "whale", "shell", "sunflower", "sprout"]:
                self.assertTrue((homework / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/flurry/art/crest.svg"', html)
            self.assertIn(f'href="{prefix}/flurry.css"', html)
            self.assertRegex(html, r'<button id="sgmy-sound"[^>]*aria-pressed="false"')
            flurry = output / prefix.lstrip("/") / "src/features/flurry/art"
            for image in ["title", "mantel", "globe", "shovel", "letter", "wreath",
                          "cottage", "bakery", "bell", "inspector", "writing", "happy"]:
                self.assertTrue((flurry / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/batik/art/bloom.svg"', html)
            self.assertIn(f'href="{prefix}/batik.css"', html)
            batik = output / prefix.lstrip("/") / "src/features/batik/art"
            for asset in ["bloom.svg", "title.webp", "frame.webp", "cotton.webp", "table.webp",
                          "saffron.webp", "soga.webp", "indigo.webp", "canting.webp"]:
                self.assertTrue((batik / asset).is_file())
            self.assertIn(f'src="{prefix}/src/features/shards/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/shards.css"', html)
            shards = output / prefix.lstrip("/") / "src/features/shards/art"
            for asset in ["mark.svg", "title.svg", "slate.webp", "plinth.webp", "crystals.webp"]:
                self.assertTrue((shards / asset).is_file())
            self.assertIn(f'href="{prefix}/sheep.css"', html)
            sheep = output / prefix.lstrip("/") / "src/features/sheep/art"
            for asset in ["moon", "title", "snap", "button", "lamb", "fence", "bell", "meadow",
                          "meadow-tall", "meadow-square", "awake", "asleep", "awake-tall", "asleep-tall"]:
                self.assertTrue((sheep / f"{asset}.webp").is_file())
            self.assertTrue((sheep / "count.mp3").is_file())
            self.assertIn(f'src="{prefix}/src/features/affinity/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/affinity.css"', html)
            affinity = output / prefix.lstrip("/") / "src/features/affinity/art"
            for asset in ["forms", "plaza", "harbor", "sunset"]:
                self.assertTrue((affinity / f"{asset}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/fridge/art/mark.webp"', html)
            self.assertIn(f'href="{prefix}/fridge.css"', html)
            fridge = output / prefix.lstrip("/") / "src/features/fridge/art"
            for asset in ["title", "alphabet", "mark", "paper", "clip", "pin", "morning", "dinner", "holiday",
                          "morning-tall", "dinner-tall", "holiday-tall", "market", "table", "cookies",
                          "tomato", "cookie", "counter", "cat-marmalade"]:
                self.assertTrue((fridge / f"{asset}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/mist/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/mist.css"', html)
            self.assertIn(f'src="{prefix}/src/features/mist/art/title.webp"', html)
            mist = output / prefix.lstrip("/") / "src/features/mist/art"
            for basin in ["moonwake", "veil", "starfall"]:
                for suffix in ["", "-tall", "-view"]:
                    self.assertTrue((mist / f"{basin}{suffix}.webp").is_file())
            for asset in ["title", "fog", "lily", "log", "stone", "bloom", "reeds"]:
                self.assertTrue((mist / f"{asset}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/highlighter/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/highlighter.css"', html)
            self.assertIn(f'src="{prefix}/src/features/highlighter/art/title.webp"', html)
            highlighter = output / prefix.lstrip("/") / "src/features/highlighter/art"
            for asset in ["desk", "cover", "title", "worm", "cheer", "botany", "ocean", "cosmos",
                          "watch", "clip", "soft", "bright", "hand", "sprig"]:
                self.assertTrue((highlighter / f"{asset}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/ramen/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/ramen.css"', html)
            ramen = output / prefix.lstrip("/") / "src/features/ramen/art"
            for asset in ["shoyu", "miso", "tonkotsu", "title", "counter", "spoon", "scallion",
                          "steam", "egg", "shiitake", "nori", "fishcake", "saucer", "chopsticks",
                          "dumpling-0", "dumpling-1", "dumpling-2", "dumpling-3"]:
                self.assertTrue((ramen / f"{asset}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/spiral/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/spiral.css"', html)
            spiral = output / prefix.lstrip("/") / "src/features/spiral"
            for asset in ["cover", "title", "gallery", "roof", "doors", "landing", "giant", "wobble",
                          "plop", "free", "groceries", "umbrella", "cat", "music", "flowers", "books"]:
                self.assertTrue((spiral / "art" / f"{asset}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/windshield/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/windshield.css"', html)
            glass = output / prefix.lstrip("/") / "src/features/windshield/art"
            for image in ["title", "beads", "drizzle", "downpour", "monsoon", "rubber", "mirror",
                          "exit", "ladybug", "suburbs"]:
                self.assertTrue((glass / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/sound-thief/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/sound-thief.css"', html)
            museum = output / prefix.lstrip("/") / "src/features/sound-thief/art"
            for image in ["heist", "mobile", "title", "hall", "gallery", "rotunda", "thief",
                          "thief-walk", "thief-step", "thief-reach", "guard", "guard-walk", "guard-step",
                          "guard-frisk", "guard-pat", "guard-happy", "boot", "statue", "cat", "alarm", "gramophone",
                          "clock", "rope", "vitrine", "empty"]:
                self.assertTrue((museum / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/wayang/art/kayon.svg"', html)
            self.assertIn(f'href="{prefix}/wayang.css"', html)
            wayang = output / prefix.lstrip("/") / "src/features/wayang/art"
            for image in ["title", "kelir", "tall", "gate", "thief", "blencong", "batik", "trim", "moon"]:
                self.assertTrue((wayang / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/teddy/art/signature.webp"', html)
            self.assertIn(f'href="{prefix}/teddy.css"', html)
            self.assertRegex(html, r'<button id="lt-sound"[^>]*aria-pressed="false"')
            teddy = output / prefix.lstrip("/") / "src/features/teddy/art"
            for image in ["signature", "marquee", "diner", "watch", "pier", "mall", "pile", "honey",
                          "surprise", "hang", "soar", "caught", "ride", "backseat"]:
                self.assertTrue((teddy / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/panorama/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/panorama.css"', html)
            self.assertRegex(html, r'<button id="pd-sound"[^>]*aria-pressed="false"')
            camera = output / prefix.lstrip("/") / "src/features/panorama/art"
            for image in ["mark.svg", "title.webp", "grip.webp", "trot.webp", "park.webp",
                          "pier.webp", "bay.webp"]:
                self.assertTrue((camera / image).is_file())
            self.assertIn(f'src="{prefix}/src/features/relay/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/relay.css"', html)
            self.assertRegex(html, r'<button id="rl-sound"[^>]*aria-pressed="false"')
            orbit = output / prefix.lstrip("/") / "src/features/relay/art"
            for image in ["mark.svg", "title.svg", "moon.webp", "sky.webp", "earth.webp",
                          "beacon.webp", "lander.webp"]:
                self.assertTrue((orbit / image).is_file())
            self.assertIn(f'src="{prefix}/src/features/barber/art/crest.svg"', html)
            self.assertIn(f'href="{prefix}/barber.css"', html)
            self.assertRegex(html, r'<button id="sb-sound"[^>]*aria-pressed="false"')
            garden = output / prefix.lstrip("/") / "src/features/barber/art"
            for image in ["crest.svg", "shears.svg", "wordmark.webp", "garden.webp", "portrait.webp",
                          "fox.webp", "swan.webp", "elephant.webp", "buxus.webp", "branch.webp"]:
                self.assertTrue((garden / image).is_file())
            self.assertIn(f'src="{prefix}/src/features/cursor/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/cursor.css"', html)
            self.assertRegex(html, r'<button id="gc-sound"[^>]*aria-pressed="false"')
            bench = output / prefix.lstrip("/") / "src/features/cursor/art"
            for image in ["mark.svg", "growing.svg", "cursor.svg", "mine.svg", "star.svg", "slate.webp", "grip.webp"]:
                self.assertTrue((bench / image).is_file())
            self.assertIn(f'src="{prefix}/src/features/silver/art/crest.svg"', html)
            self.assertIn(f'href="{prefix}/silver.css"', html)
            self.assertRegex(html, r'<button id="slv-sound"[^>]*aria-pressed="false"')
            stadium = output / prefix.lstrip("/") / "src/features/silver/art"
            for image in ["crest.svg", "title.svg", "medal.svg", "stadium.webp", "sponsor.webp",
                          "fired.webp", "sand.webp", "mondo.webp", "athletes.webp"]:
                self.assertTrue((stadium / image).is_file())
            self.assertIn(f'src="{prefix}/src/features/glue/art/badge.svg"', html)
            self.assertIn(f'href="{prefix}/glue.css"', html)
            self.assertRegex(html, r'<button id="tg-sound"[^>]*aria-pressed="false"')
            bay = output / prefix.lstrip("/") / "src/features/glue/art"
            for image in ["orbit", "title", "case", "frame", "key", "peel", "socket", "robot", "pod",
                          "plate", "vent", "chute"]:
                self.assertTrue((bay / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/slice/art/citrus.svg"', html)
            self.assertIn(f'href="{prefix}/slice.css"', html)
            self.assertRegex(html, r'<button id="sl-sound"[^>]*aria-pressed="false"')
            studio = output / prefix.lstrip("/") / "src/features/slice/art"
            for image in ["linen", "walnut", "blade", "plate", "mint", "berries", "avocado-empty"]:
                self.assertTrue((studio / f"{image}.webp").is_file())
            for item in ["kiwi", "orange", "avocado", "melon", "soap", "candle", "rainbow", "mystery"]:
                self.assertTrue((studio / f"{item}.webp").is_file())
                self.assertTrue((studio / f"{item}-cut.webp").is_file())
            self.assertIn(f'href="{prefix}/butter.css"', html)
            self.assertRegex(html, r'<button id="be-sound"[^>]*aria-pressed="false"')
            butter = output / prefix.lstrip("/") / "src/features/butter/art"
            for image in ["counter", "dish", "mark", "mouse", "plate", "title", "toast", "toaster", "vellum"]:
                self.assertTrue((butter / f"{image}.webp").is_file())
            self.assertIn(f'href="{prefix}/regatta.css"', html)
            self.assertRegex(html, r'<button id="rg-sound"[^>]*aria-pressed="false"')
            regatta = output / prefix.lstrip("/") / "src/features/regatta/art"
            for image in ["bath", "upright", "caustics", "hull", "thumb", "spoon", "foam", "jet", "duck", "buoy", "title", "crest"]:
                self.assertTrue((regatta / f"{image}.webp").is_file())
            self.assertIn(f'href="{prefix}/stamp.css"', html)
            self.assertRegex(html, r'<button data-stamp="audio"[^>]*aria-pressed="false"')
            stamp = output / prefix.lstrip("/") / "src/features/stamp/art"
            for image in ["harbor", "alpine", "night", "snail", "engraving", "title", "table", "paper", "drops",
                          "brand", "pool-0", "pool-1", "pool-2", "pool-3"]:
                self.assertTrue((stamp / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/oracle/sigil.svg"', html)
            self.assertIn(f'href="{prefix}/oracle.css"', html)
            self.assertRegex(html, r'<button data-or="audio"[^>]*aria-pressed="false"')
            oracle = output / prefix.lstrip("/") / "src/features/oracle"
            for image in ["atrium", "hall", "sanctum", "travertine", "flame", "title", "white", "black",
                          "crown", "urn-1", "urn-2", "urn-3", "urn-4", "urn-5"]:
                self.assertTrue((oracle / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/noon/emblem.webp"', html)
            self.assertIn(f'href="{prefix}/noon.css"', html)
            self.assertRegex(html, r'<button data-noon="sound"[^>]*aria-pressed="false"')
            noon = output / prefix.lstrip("/") / "src/features/noon"
            for image in ["station", "belfry", "observatory", "emblem", "title", "dial", "hour", "minute", "second",
                          "movement", "courier"]:
                self.assertTrue((noon / f"{image}.webp").is_file())
            self.assertTrue((output / prefix.lstrip("/") / "src/features/lanterns/art/insignia.webp").is_file())
            self.assertIn(f'href="{prefix}/lanterns.css"', html)
            self.assertRegex(html, r'<button data-fl="sound"[^>]*aria-pressed="false"')
            lanterns = output / prefix.lstrip("/") / "src/features/lanterns/art"
            for image in ["cedar", "bridge", "gate", "cedar-portrait", "bridge-portrait", "gate-portrait",
                          "insignia", "lettering", "brush", "hand", "blossom", "crane", "maple", "wisteria"]:
                self.assertTrue((lanterns / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/fries/art/badge.webp"', html)
            self.assertIn(f'href="{prefix}/fries.css"', html)
            self.assertRegex(html, r'<button data-ff="sound"[^>]*aria-pressed="false"')
            fries = output / prefix.lstrip("/") / "src/features/fries/art"
            for image in ["room", "class", "desk", "book", "badge", "title", "sleeve", "rim", "trophy",
                          "teacher-write", "teacher-turn", "teacher-watch", "teacher-ask", "teacher-smile",
                          "hungry", "chew", "gulp", "caught", "smug", "proud", "note", "pencil", "plane", "eraser"]:
                self.assertTrue((fries / f"{image}.webp").is_file())
            for sprite, count in [("fry", 3), ("mate", 8), ("hand", 5)]:
                for i in range(1, count + 1):
                    self.assertTrue((fries / f"{sprite}-{i}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/shade/art/mark.webp"', html)
            self.assertIn(f'href="{prefix}/shade.css"', html)
            self.assertRegex(html, r'<button data-sc="sound"[^>]*aria-pressed="false"')
            shade = output / prefix.lstrip("/") / "src/features/shade/art"
            for image in ["plaza", "market", "fountain", "fontana", "mark", "word", "frame",
                          "soleil", "frosty", "velo", "dial", "courier", "paper"]:
                self.assertTrue((shade / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/recoil/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/recoil.css"', html)
            self.assertRegex(html, r'<button data-rr="sound"[^>]*aria-pressed="false"')
            recoil = output / prefix.lstrip("/") / "src/features/recoil/art"
            for image in ["poster", "horizon", "walker", "dock", "module", "array", "truss", "relay", "foil",
                          "boot", "wrench", "tank", "radio", "light", "bolt"]:
                self.assertTrue((recoil / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/musicbox/art/mark.webp"', html)
            self.assertIn(f'href="{prefix}/musicbox.css"', html)
            self.assertRegex(html, r'<button data-mb="sound"[^>]*aria-pressed="false"')
            box = output / prefix.lstrip("/") / "src/features/musicbox/art"
            for image in ["mark", "logo", "moon", "ship", "beacon", "sand", "bridge", "desk",
                          "frame", "walnut", "hinge", "key", "jetty", "dial", "comb", "drum", "shore1", "shore2", "shore3"]:
                self.assertTrue((box / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/manager/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/manager.css"', html)
            self.assertRegex(html, r'<button data-lm="sound"[^>]*aria-pressed="false"')
            manager = output / prefix.lstrip("/") / "src/features/manager/art"
            for image in ["poster", "office", "hands", "stamp", "nameplate", "tray",
                          "band-emerald", "band-ruby", "band-sapphire", "cheddar", "bread"]:
                self.assertTrue((manager / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/tiptoe/art/mark.webp"', html)
            self.assertIn(f'href="{prefix}/tiptoe.css"', html)
            self.assertIn(f'src="{prefix}/src/features/tiptoe/art/title.webp"', html)
            self.assertRegex(html, r'<button data-ot="sound"[^>]*aria-pressed="false"')
            tiptoe = output / prefix.lstrip("/") / "src/features/tiptoe/art"
            for image in ["table", "spread", "feast", "portrait", "title", "mark", "plaque", "valencia",
                          "portrait-spread", "portrait-feast", "ring-front", "ring-back", "clove",
                          "saucer", "crumb", "glazed", "runner"]:
                self.assertTrue((tiptoe / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/woodpecker/art/mark.webp"', html)
            self.assertIn(f'href="{prefix}/woodpecker.css"', html)
            self.assertIn(f'src="{prefix}/src/features/woodpecker/art/title.webp"', html)
            self.assertRegex(html, r'<button id="wp-audio"[^>]*aria-pressed="false"')
            woodpecker = output / prefix.lstrip("/") / "src/features/woodpecker/art"
            for image in ["cabinet", "mark", "title", "woodland", "feather", "panel", "button", "badge",
                          "fly", "bird", "peck", "acorn", "nest", "hole", "bumper", "plunger", "kicker",
                          "rail", "flipper", "garland"]:
                self.assertTrue((woodpecker / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/atlas/art/mark.webp"', html)
            self.assertIn(f'href="{prefix}/atlas.css"', html)
            self.assertIn(f'src="{prefix}/src/features/atlas/art/title.webp"', html)
            self.assertRegex(html, r'<button id="ia-audio"[^>]*aria-pressed="false"')
            atlas = output / prefix.lstrip("/") / "src/features/atlas/art"
            for image in ["table", "dish", "mark", "title", "card", "biscuit", "cypress", "pistachio", "vanilla", "cherry",
                          "strawberry", "blueberry", "espresso", "orange", "mint", "spoon", "tunnel",
                          "streetlamp", "traveler", "step", "party", *("village" + str(i) for i in range(1, 7))]:
                self.assertTrue((atlas / f"{image}.webp").is_file())
            self.assertIn(f'href="{prefix}/crow.css"', html)
            self.assertIn(f'src="{prefix}/src/features/crow/art/title.webp"', html)
            self.assertRegex(html, r'<button id="cs-audio"[^>]*aria-pressed="false"')
            crow = output / prefix.lstrip("/") / "src/features/crow/art"
            for image in ["mark", "title", "field", "orchard", "furrows", "straw", "crow", "turn",
                          "swoop", "wing", "post", "hat", "walk", "stride", "still", "stalk", "ear",
                          "basket", "truck", "gate", "dash", "enamel", "wood", "ticket"]:
                self.assertTrue((crow / f"{image}.webp").is_file())
            self.assertIn(f'href="{prefix}/elevator.css"', html)
            self.assertRegex(html, r'<button id="lb-sound"[^>]*aria-pressed="false"')
            tower = output / prefix.lstrip("/") / "src/features/elevator/art"
            for image in ["mark", "title", "sky", "void", "roof", "rooms", "palace", "spire", "cab", "stairs",
                          "shaft", "arch", "puddle", "keyring",
                          "window", "wood", "bell", "button", "dial", "porter", "guest-1", "guest-2", "guest-3", "guest-4"]:
                self.assertEqual((tower / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'src="{prefix}/src/features/teaspoon/art/mark.webp"', html)
            self.assertIn(f'href="{prefix}/teaspoon.css"', html)
            self.assertRegex(html, r'<button id="nt-sound"[^>]*aria-pressed="false"')
            setting = output / prefix.lstrip("/") / "src/features/teaspoon/art"
            for image in ["mark", "title", "linen", "bowl", "berry", "compass", "spoon", "ladle", "knife",
                          "fork", "toast", "coffee", "jam", "butter", "napkin", "spill", "brand", "mint",
                          "orange", "croissant", "sprig"]:
                self.assertEqual((setting / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'href="{prefix}/express.css"', html)
            self.assertRegex(html, r'<button id="xp-sound"[^>]*aria-pressed="false"')
            art = output / prefix.lstrip("/") / "src/features/express/art"
            for image in ["mark", "title", "station", "walnut", "commuter", "train", "timber", "pages",
                          "engravings", "pins", "bridge", "trestle", "crane"]:
                self.assertEqual((art / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'src="{prefix}/src/features/ghost/art/mark.webp"', html)
            self.assertIn(f'href="{prefix}/ghost.css"', html)
            self.assertRegex(html, r'<button id="gfs-sound"[^>]*aria-pressed="false"')
            ghost = output / prefix.lstrip("/") / "src/features/ghost/art"
            for image in ["mark", "lettering", "title", "house", "night", "roof", "dial", "hide", "scare",
                          "chair", "mirror", "sideboard", "clock", "armoire", "wisp", "boo",
                          "buyer1", "buyer2", "buyer3", "agent", "mover", "photographer"]:
                self.assertEqual((ghost / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'src="{prefix}/src/features/parade/art/mark.webp"', html)
            self.assertIn(f'href="{prefix}/parade.css"', html)
            self.assertRegex(html, r'<button id="omr-sound"[^>]*aria-pressed="false"')
            parade = output / prefix.lstrip("/") / "src/features/parade/art"
            for image in ["mark", "title", "bend", "market", "clocktower", "rest", "paper", "bass",
                          "treble", "bakery", "florist", "clocks", "china", "tuba", "trombone",
                          "trumpet", "clarinet", "stone", "tuba-badge", "trombone-badge",
                          "trumpet-badge", "clarinet-badge"]:
                self.assertEqual((parade / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'src="{prefix}/src/features/candle/art/mark.webp"', html)
            self.assertRegex(html, r'<button id="ce-sound"[^>]*aria-pressed="false"')
            self.assertIn(f'href="{prefix}/candle.css"', html)
            candle = output / prefix.lstrip("/") / "src/features/candle/art"
            for image in ["mark", "title", "ballroom", "room", "wick", "step", "base", "middle",
                          "top", "cup", "sugar", "macaron", "saucer", "stand", "window"]:
                self.assertEqual((candle / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'src="{prefix}/src/features/hiccup/art/mark.webp"', html)
            self.assertRegex(html, r'<button id="hm-sound"[^>]*aria-pressed="false"')
            self.assertIn(f'href="{prefix}/hiccup.css"', html)
            hiccup = output / prefix.lstrip("/") / "src/features/hiccup/art"
            for image in ["sign", "mark", "atrium", "rotunda", "glass", "freedom", "amphora", "porcelain",
                          "crystal", "plinth", "bowl", "pippin", "torso", "chew", "hick", "blink", "front"]:
                self.assertEqual((hiccup / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'src="{prefix}/src/features/knit/art/mark.webp"', html)
            self.assertRegex(html, r'<button id="kr-sound"[^>]*aria-pressed="false"')
            self.assertIn(f'href="{prefix}/knit.css"', html)
            knit = output / prefix.lstrip("/") / "src/features/knit/art"
            for image in ["title", "mark", "brand", "car", "grandma", "hand-left", "hand-right", "grip", "ice",
                          "meadow", "cable", "cathedral", "sleeve", "arch", "chapel", "garden", "ball", "frost", "horn"]:
                self.assertEqual((knit / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'src="{prefix}/src/features/museum/art/mark.webp"', html)
            self.assertRegex(html, r'<button id="mb-sound"[^>]*aria-pressed="false"')
            self.assertIn(f'href="{prefix}/museum.css"', html)
            museum = output / prefix.lstrip("/") / "src/features/museum/art"
            for image in ["title", "mark", "brand", "leather", "chameleon", "watchman", "hall", "hall-dawn",
                          "panorama", "panorama-dawn", "rotunda", "rotunda-dawn"]:
                self.assertEqual((museum / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'src="{prefix}/src/features/seven/art/brand.webp"', html)
            self.assertRegex(html, r'<button id="s7-sound"[^>]*aria-pressed="false"')
            self.assertIn(f'href="{prefix}/seven.css"', html)
            seven = output / prefix.lstrip("/") / "src/features/seven/art"
            for image in ["title", "brand", "mark", "salmon", "booths", "exit", "outside", "freedom", "noren", "rail", "slats",
                          "nigiri", "slate", "counter", "hand", "waiter", "leg", "shoe", "oxford", "cobalt", "vermilion",
                          "celadon", "ochre", "stoneware", "speckle"]:
                self.assertTrue((seven / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/mayor/art/mark.svg"', html)
            self.assertRegex(html, r'<button id="gm-sound"[^>]*aria-pressed="false"')
            self.assertIn(f'src="{prefix}/src/features/snow/art/badge.webp"', html)
            self.assertIn(f'href="{prefix}/mayor.css"', html)
            mayor = output / prefix.lstrip("/") / "src/features/mayor/art"
            for image in ["square", "gale", "dusk", "bell", "goat", "crier", "crowd", "paper", "ribbon", "weather"]:
                self.assertTrue((mayor / f"{image}.webp").is_file())
            for image in ["grip", "mark"]:
                self.assertTrue((mayor / f"{image}.svg").is_file())
            self.assertIn(f'href="{prefix}/snow.css"', html)
            self.assertRegex(html, r'<button id="sg-sound"[^>]*aria-pressed="false"')
            globe = output / prefix.lstrip("/") / "src/features/snow/art"
            for image in ["alpine", "badge", "blade", "buttress", "cabin", "crystal", "dawn", "drift", "driftline",
                          "firs", "flip", "horn", "house", "mantel", "markers", "market", "path", "pedestal", "pine",
                          "plow", "ridge", "school-bus", "scoop", "shelf", "shelter", "spruce", "title", "trestle"]:
                self.assertEqual((globe / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'src="{prefix}/src/features/exit/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/exit.css"', html)
            self.assertRegex(html, r'<button id="ex-sound"[^>]*aria-pressed="false"')
            gallery = output / prefix.lstrip("/") / "src/features/exit/art"
            for floor in ["hall", "atrium", "wing"]:
                for shape in ["", "-tall"]:
                    self.assertEqual((gallery / f"{floor}{shape}.webp").read_bytes()[8:12], b"WEBP")
            self.assertIn(f'src="{prefix}/src/features/dew/art/mark.webp"', html)
            self.assertIn(f'href="{prefix}/dew.css"', html)
            self.assertRegex(html, r'<button id="dew-sound"[^>]*aria-pressed="false"')
            meadow = output / prefix.lstrip("/") / "src/features/dew/art"
            for image in ["boat", "sail", "leaf", "lens", "daisy", "thorn", "reef", "butterfly", "butterfly-body",
                          "garden", "clover", "canopy", "title", "mark", "name", "bell", "shelf"]:
                self.assertEqual((meadow / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'src="{prefix}/src/features/pelican/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/pelican.css"', html)
            self.assertRegex(html, r'<button id="pl-sound"[^>]*aria-pressed="false"')
            booth = output / prefix.lstrip("/") / "src/features/pelican/art"
            for image in ["bay", "board", "counter", "photos", "pier", "rope", "title", "tray",
                          "pelican", "pupil", "lid", "laugh", "glove", "glove-press", "keys", "glasses",
                          "shell", "watch", "sandal", "camera", "tin", "crab", "duck"]:
                self.assertEqual((booth / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'src="{prefix}/src/features/river/art/mark.svg"', html)
            self.assertIn(f'href="{prefix}/river.css"', html)
            self.assertRegex(html, r'<button id="sr-sound"[^>]*aria-pressed="false"')
            river = output / prefix.lstrip("/") / "src/features/river/art"
            for image in ["desk", "chart", "portrait", "title", "pin", "rose", "wax", "shoal", "galleon",
                          "lighthouse", "grove", "ink", "pen", "landing", "rabbit", "rabbit-wet"]:
                self.assertEqual((river / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'src="{prefix}/src/features/tuesday/art/mark.webp"', html)
            self.assertIn(f'href="{prefix}/tuesday.css"', html)
            self.assertRegex(html, r'<button id="st-sound"[^>]*aria-pressed="false"')
            studio = output / prefix.lstrip("/") / "src/features/tuesday/art"
            for image in ["name", "brand", "noon", "studio", "window", "vows", "wedding", "leaves",
                          "flowers", "cakes", "paper", "mark"]:
                self.assertEqual((studio / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'src="{prefix}/src/features/recital/art/mark.webp"', html)
            self.assertIn(f'href="{prefix}/recital.css"', html)
            self.assertRegex(html, r'<button id="mc-sound"[^>]*aria-pressed="false"')
            self.assertIn(f'src="{prefix}/src/features/recital/art/lettering.webp"', html)
            recital = output / prefix.lstrip("/") / "src/features/recital/art"
            for image in ["hall", "tall", "luna", "wheel", "grand", "soloist", "leap", "bench",
                          "squirrel", "squirrel-tail", "squirrel-happy", "squirrel-tense"]:
                self.assertTrue((recital / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/party/art/mark.webp"', html)
            self.assertIn(f'href="{prefix}/party.css"', html)
            self.assertIn(f'src="{prefix}/src/features/party/art/title.webp"', html)
            party = output / prefix.lstrip("/") / "src/features/party/art"
            for image in ["knife", "cake", "lemon", "lilac", "cocoa", "stand", "foot", "rosette",
                          "strawberry", "raspberry", "blueberry", "sponge", "plate"]:
                self.assertTrue((party / f"{image}.webp").is_file())
            for child in ["icing", "berries", "size"]:
                for face in range(4):
                    self.assertTrue((party / f"{child}-{face}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/heat/art/speed.svg"', html)
            self.assertIn(f'href="{prefix}/heat.css"', html)
            self.assertIn(f'src="{prefix}/src/features/heat/art/title.svg"', html)
            heat = output / prefix.lstrip("/") / "src/features/heat/art"
            for image in ["playa", "paddock", "winch", "plume", "spray",
                          "racer-1", "racer-2", "racer-3", "racer-4"]:
                self.assertEqual((heat / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'src="{prefix}/src/features/crane/art/grip.svg"', html)
            self.assertIn(f'href="{prefix}/crane.css"', html)
            self.assertIn(f'src="{prefix}/src/features/crane/art/title.webp"', html)
            crane = output / prefix.lstrip("/") / "src/features/crane/art"
            for image in ["title", "lagoon", "market", "midnight", "tall", "bridge", "pier", "oat",
                          "lamp", "boat", "walker", "cart", "amp", "lane", "plane", "ram", "tram",
                          "goat", "ramp", "token"]:
                self.assertEqual((crane / f"{image}.webp").read_bytes()[8:12], b"WEBP", image)
            self.assertIn(f'src="{prefix}/src/features/postage/art/airmail.svg"', html)
            self.assertIn(f'href="{prefix}/postage.css"', html)
            self.assertIn(f'src="{prefix}/src/features/postage/art/title.webp"', html)
            self.assertRegex(html, r'<button id="pg-sound"[^>]*aria-pressed="false"')
            postal = output / prefix.lstrip("/") / "src/features/postage/art"
            for image in ["title", "carrier", "postbox", "stamp1", "stamp2", "stamp3", "desk", "cotton",
                          "coast", "hill", "alps", "winter", "dusk", "plane", "cloud", "light", "boat",
                          "trees", "beacon", "village", "forest", "summit", "office", "canal", "cards", "press", "pen"]:
                self.assertTrue((postal / f"{image}.webp").is_file(), image)
            self.assertIn(f'src="{prefix}/src/features/sandcastle/art/breaker.svg"', html)
            self.assertIn(f'href="{prefix}/sandcastle.css"', html)
            beach = output / prefix.lstrip("/") / "src/features/sandcastle/art"
            for image in ["letters", "cove", "vertical", "cloud", "light", "keep", "keep-wet",
                          "tower", "tower-wet", "idle", "run", "step", "lead", "pat"]:
                self.assertTrue((beach / f"{image}.webp").is_file())
            self.assertTrue((output / prefix.lstrip("/") / "src/features/treaty/art/crest.svg").is_file())
            self.assertIn(f'href="{prefix}/treaty.css"', html)
            hotel = output / prefix.lstrip("/") / "src/features/treaty/art"
            for image in ["lobby", "portrait", "title", "bank", "cab", "gate", "seal",
                          "envoy-a", "envoy-b", "page", "clerk", "porter"]:
                self.assertTrue((hotel / f"{image}.webp").is_file())
            self.assertTrue((output / prefix.lstrip("/") / "src/features/sips/art/lemon.svg").is_file())
            self.assertIn(f'href="{prefix}/sips.css"', html)
            drink = output / prefix.lstrip("/") / "src/features/sips/art"
            for image in ["cafe", "straw", "ice", "label"]:
                self.assertTrue((drink / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/mail/art/wings.webp"', html)
            self.assertIn(f'href="{prefix}/mail.css"', html)
            self.assertIn(f'src="{prefix}/src/features/mail/art/title.webp"', html)
            harbor = output / prefix.lstrip("/") / "src/features/mail/art"
            for image in ["cover", "portrait", "harbor", "deep", "sky", "head", "wink", "worry",
                          "bag", "skin", "boat", "letter", "mailbox", "light", "pier", "quill", "brand", "button"]:
                self.assertTrue((harbor / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/accordion/art/shield.svg"', html)
            self.assertIn(f'href="{prefix}/accordion.css"', html)
            self.assertIn(f'src="{prefix}/src/features/accordion/art/title.svg"', html)
            pitch = output / prefix.lstrip("/") / "src/features/accordion/art"
            for image in ["kickoff", "grandstand", "north-end", "pitch", "football", "instrument",
                          "keeper-home", "keeper-away", "striker-home", "striker-away"]:
                self.assertTrue((pitch / f"{image}.webp").is_file())
            self.assertTrue((output / prefix.lstrip("/") / "src/features/fox/art/clef.svg").is_file())
            self.assertIn(f'href="{prefix}/fox.css"', html)
            self.assertIn(f'src="{prefix}/src/features/fox/art/lettering.webp"', html)
            salon = output / prefix.lstrip("/") / "src/features/fox/art"
            for image in ["salon", "upright", "stand", "lettering", "vixen", "hound"]:
                self.assertTrue((salon / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/puncture/art/wheel.svg"', html)
            self.assertIn(f'href="{prefix}/puncture.css"', html)
            self.assertIn(f'src="{prefix}/src/features/puncture/art/lettering.webp"', html)
            art = output / prefix.lstrip("/") / "src/features/puncture/art"
            for image in ["moon", "wide", "tall", "road", "shop", "skyline", "houses", "lamp",
                          "pont", "iron", "grip", "pump", "chimney", "bollard", "gauge"]:
                self.assertTrue((art / f"{image}.webp").is_file())
            self.assertIn(f'src="{prefix}/src/features/battery/art/cell.svg"', html)
            self.assertIn(f'href="{prefix}/battery.css"', html)
            self.assertIn(f'src="{prefix}/src/features/battery/art/title.webp"', html)
            yard = output / prefix.lstrip("/") / "src/features/battery/art"
            for image in ["hero", "brand", "breaking", "kiln", "ferry", "deck", "gate", "span", "spring",
                          "heap", "wreck", "cutter", "devin", "loader", "crawler", "shield"]:
                self.assertTrue((yard / f"{image}.webp").is_file())
            menu = re.findall('data-game="([^"]+)"', html.partition('</nav>')[0])
            self.assertEqual(menu.pop(0), "subak-one-river-forty-farms")
            self.assertNotIn("subak-one-river-forty-farms", menu)
            self.assertEqual(menu.pop(0), "please-wait")
            self.assertNotIn("please-wait", menu)
            self.assertEqual(menu.pop(0), "overdue-moons")
            self.assertNotIn("overdue-moons", menu)
            self.assertEqual(menu.pop(0), "ketchup-physics")
            self.assertNotIn("ketchup-physics", menu)
            self.assertEqual(menu.pop(0), "wonky-cart")
            self.assertNotIn("wonky-cart", menu)
            self.assertEqual(menu.pop(0), "static-cling")
            self.assertNotIn("static-cling", menu)
            self.assertEqual(menu.pop(0), "homework-transfer")
            self.assertNotIn("homework-transfer", menu)
            self.assertEqual(menu.pop(0), "snow-globe-mayor")
            self.assertNotIn("snow-globe-mayor", menu)
            self.assertEqual(menu.pop(0), "batik-flood")
            self.assertNotIn("batik-flood", menu)
            self.assertEqual(menu.pop(0), "shifting-shards")
            self.assertNotIn("shifting-shards", menu)
            self.assertEqual(menu.pop(0), "counting-sheep")
            self.assertNotIn("counting-sheep", menu)
            self.assertEqual(menu.pop(0), "geometry-affinity")
            self.assertNotIn("geometry-affinity", menu)
            self.assertEqual(menu.pop(0), "fridge-magnet-shuffle")
            self.assertNotIn("fridge-magnet-shuffle", menu)
            self.assertEqual(menu.pop(0), "mist-mirror-lake")
            self.assertNotIn("mist-mirror-lake", menu)
            self.assertEqual(menu.pop(0), "highlighter-maze")
            self.assertNotIn("highlighter-maze", menu)
            self.assertEqual(menu.pop(0), "ramen-rescue")
            self.assertNotIn("ramen-rescue", menu)
            self.assertEqual(menu.pop(0), "spiral-stairlift")
            self.assertNotIn("spiral-stairlift", menu)
            self.assertEqual(menu.pop(0), "windshield-ferry")
            self.assertNotIn("windshield-ferry", menu)
            self.assertEqual(menu.pop(0), "sound-thief")
            self.assertNotIn("sound-thief", menu)
            self.assertEqual(menu.pop(0), "wayang-be-the-shadow")
            self.assertNotIn("wayang-be-the-shadow", menu)
            self.assertEqual(menu.pop(0), "last-coin-teddy")
            self.assertNotIn("last-coin-teddy", menu)
            self.assertEqual(menu.pop(0), "panorama-dachshund")
            self.assertNotIn("panorama-dachshund", menu)
            self.assertEqual(menu.pop(0), "orbital-relay")
            self.assertNotIn("orbital-relay", menu)
            self.assertEqual(menu.pop(0), "shadow-barber")
            self.assertNotIn("shadow-barber", menu)
            self.assertEqual(menu.pop(0), "growing-cursor")
            self.assertNotIn("growing-cursor", menu)
            self.assertEqual(menu.pop(0), "silver-sponsor")
            self.assertNotIn("silver-sponsor", menu)
            self.assertEqual(menu.pop(0), "terrible-glue")
            self.assertNotIn("terrible-glue", menu)
            self.assertEqual(menu.pop(0), "slice")
            self.assertNotIn("slice", menu)
            self.assertEqual(menu.pop(0), "butter-eight")
            self.assertNotIn("butter-eight", menu)
            self.assertEqual(menu.pop(0), "teaspoon-regatta")
            self.assertNotIn("teaspoon-regatta", menu)
            self.assertEqual(menu.pop(0), "one-stamp")
            self.assertNotIn("one-stamp", menu)
            self.assertEqual(menu.pop(0), "the-masked-oracle")
            self.assertNotIn("the-masked-oracle", menu)
            self.assertEqual(menu.pop(0), "three-minutes-to-noon")
            self.assertNotIn("three-minutes-to-noon", menu)
            self.assertEqual(menu.pop(0), "four-lanterns")
            self.assertNotIn("four-lanterns", menu)
            self.assertEqual(menu.pop(0), "five-fries")
            self.assertNotIn("five-fries", menu)
            self.assertEqual(menu.pop(0), "shade-courier")
            self.assertNotIn("shade-courier", menu)
            self.assertEqual(menu.pop(0), "recoil-rescue")
            self.assertNotIn("recoil-rescue", menu)
            self.assertEqual(menu.pop(0), "music-box-moon")
            self.assertNotIn("music-box-moon", menu)
            self.assertEqual(menu.pop(0), "left-hand-line-manager")
            self.assertNotIn("left-hand-line-manager", menu)
            self.assertEqual(menu.pop(0), "orange-on-tiptoe")
            self.assertNotIn("orange-on-tiptoe", menu)
            self.assertEqual(menu.pop(0), "woodpecker-pinball")
            self.assertNotIn("woodpecker-pinball", menu)
            self.assertEqual(menu.pop(0), "ice-cream-atlas")
            self.assertNotIn("ice-cream-atlas", menu)
            self.assertEqual(menu.pop(0), "crow-shift")
            self.assertNotIn("crow-shift", menu)
            self.assertEqual(menu.pop(0), "the-last-elevator-button")
            self.assertNotIn("the-last-elevator-button", menu)
            self.assertEqual(menu.pop(0), "north-is-a-teaspoon")
            self.assertNotIn("north-is-a-teaspoon", menu)
            self.assertEqual(menu.pop(0), "the-pin-that-holds-tuesday")
            self.assertNotIn("the-pin-that-holds-tuesday", menu)
            self.assertEqual(menu.pop(0), "ghost-for-sale")
            self.assertNotIn("ghost-for-sale", menu)
            self.assertEqual(menu.pop(0), "one-musical-rest")
            self.assertNotIn("one-musical-rest", menu)
            self.assertEqual(menu.pop(0), "birthday-candle-escape")
            self.assertNotIn("birthday-candle-escape", menu)
            self.assertEqual(menu.pop(0), "hiccup-museum")
            self.assertNotIn("hiccup-museum", menu)
            self.assertEqual(menu.pop(0), "knitted-road")
            self.assertNotIn("knitted-road", menu)
            self.assertEqual(menu.pop(0), "museum-of-borrowed-colors")
            self.assertNotIn("museum-of-borrowed-colors", menu)
            self.assertEqual(menu.pop(0), "table-seven")
            self.assertNotIn("table-seven", menu)
            self.assertEqual(menu.pop(0), "the-goat-is-mayor")
            self.assertNotIn("the-goat-is-mayor", menu)
            self.assertEqual(menu.pop(0), "snow-globe-school-buses")
            self.assertNotIn("snow-globe-school-buses", menu)
            self.assertEqual(menu.pop(0), "exit-signs")
            self.assertNotIn("exit-signs", menu)
            self.assertEqual(menu.pop(0), "dewdrop-navigation")
            self.assertNotIn("dewdrop-navigation", menu)
            self.assertEqual(menu.pop(0), "pelican-lost-and-found")
            self.assertNotIn("pelican-lost-and-found", menu)
            self.assertEqual(menu.pop(0), "signature-river")
            self.assertNotIn("signature-river", menu)
            self.assertEqual(menu[:35], ["shared-tuesday", "moon-counterweight", "two-cuts-one-tilt", "dead-heat", "typo-crane", "postage-planet", "sandcastle-forecast", "elevator-treaty", "three-sips", "octopus-mail", "accordion-penalties", "fox-on-the-keys", "punctured-moon", "one-battery", "teapot-lighthouse", "one-spool", "eclipse-smuggler", "strawberry-clock", "three-shushes", "record-skater", "two-splashes", "unzip-the-moon", "car-window-parkour", "last-second-swap", "piano-lily-pads", "antipode-rescue", "re-entry-burrito", "orbital-railway", "dual-window-wormhole", "peekaboo-planet", "breadcrumb-trail", "last-pixel", "the-604", "moon-reflection", "physics-market"])
            self.assertEqual(len(menu), 59)
            self.assertEqual(len(set(menu)), 59)
            self.assertNotIn("irl-spaces", menu)
            self.assertNotIn("marsbound", menu)
            self.assertIn(f'href="{prefix}/styles.css"', html)
            self.assertIn(f'src="{prefix}/src/main.js"', html)
            rules = (output / "rules.html").read_text()
            self.assertIn(f'href="{prefix}/styles.css"', rules)
            self.assertIn(f'href="{prefix}/favicon.svg"', rules)
            entry, _, scoring = rules.partition("<h2>How we score ideas</h2>")
            self.assertNotIn("game idea or feature", entry)
            self.assertIn("Only brand-new standalone games qualify", entry)
            self.assertIn("its own goal and distinct player decisions", entry)
            self.assertIn("exclude feature requests, extensions, updates, add-ons and reskins before scoring", entry)
            self.assertIn("Earlier picks keep their queue order", entry)
            self.assertIn("(likes + 1) × creativity<sup>3</sup>", scoring)
            for page_html in (html, rules):
                bootstrap = page_html.index("window.va = window.va || function")
                loader = '<script defer src="/_vercel/insights/script.js"></script>'
                self.assertEqual(page_html.count(loader), 1)
                self.assertLess(bootstrap, page_html.index(loader))
            # Resolve every relative static/dynamic import from the built entry.
            pending = [output / prefix.lstrip("/") / "src/main.js"]
            visited = set()
            while pending:
                path = pending.pop().resolve()
                if path in visited:
                    continue
                visited.add(path)
                self.assertTrue(path.is_relative_to(output.resolve() / prefix.lstrip("/")))
                self.assertTrue(path.is_file(), path)
                imports = re.findall(r'''(?:from\s*|import\s*\(?\s*)['"](\.[^'"]+)['"]''', path.read_text())
                pending.extend(path.parent / dependency for dependency in imports)


if __name__ == "__main__":
    unittest.main()
