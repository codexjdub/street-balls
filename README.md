# Street Hoops

Streetball in the browser: one on one, three on three, or a street run through all nine players. Break ankles, dunk on people, first to 11.

![The nine players of Street Hoops](docs/dunk.jpg)

## Play

Download the project and open `index.html`. There is nothing to install or build. It needs a browser with WebGL, which every current one has.

| | Arrow keys | WASD keys | Gamepad | Touch |
|---|---|---|---|---|
| Move | Arrows | WASD | Left stick | Drag on the left |
| Turbo | Shift | Shift | Right trigger | Drag further |
| Shoot, dunk, jump | X or Space | J or Space | X (□) | Shoot, or Block on defence |
| Pass, switch player (3 on 3) | C | L | A (✕) | Pass, or Switch on defence |
| Trick, steal | Z | K or E | B (○), or flick the right stick | Trick, or Steal on defence |
| Gamebreaker | C, or V in 3 on 3 | L, or Q in 3 on 3 | Y (△) | Break |
| Pause | P or Esc | P or Esc | Start (Options) | Pause |

A controller works in the menus too: A picks, B goes back and Start plays. Flick the right stick and the trick goes that way. If the controller turns off, the game waits for it. Dunks, blocks and steals shake it in browsers that can do that, with a switch in the pause menu.

- **Shooting:** hold, then let go at the top of the jump.
- **Dunks:** turbo at the hoop and press shoot. Tap trick in the air for your player's own special dunk, or twice for a 360: worth more style, but easier to miss. Moose has a tomahawk, Breeze throws it off the glass to herself, Tempo a reverse, Dime a cradle, Sky goes between the legs, Rain has the windmill, Ghost a split, Wonder the Statue of Liberty, and Echo hangs from the rim by her elbow.
- **Eurostep:** close to the hoop without turbo, push sideways and press shoot to step around a defender in your way.
- **Fadeaway:** push away from the hoop and shoot. It is harder to block and a little harder to make.
- **Tricks:** the way you push picks the move. Sideways is a crossover (tap twice quickly for a double), forward a spin, back a step back. Push nothing up close to bounce the ball off the defender's head. Mix them up to break ankles.
- **Scoring:** 1 point inside the arc, 2 outside. After a steal or a defensive rebound, take the ball back past the arc.
- **Clutch:** once somebody is within 3 points of winning, more of Breeze's jump shots go in.
- **Sharp eyes:** right after somebody shows a trick, Echo's steals work more often.
- **Gamebreaker:** style fills the meter, and Wonder's tricks, steals and dunks fill it faster. Use it when it is full, and your next basket is worth one more and takes one from them.

- **3 on 3:** you play whoever has the ball. Blue rings mark your side, the biggest one your player. Push towards a teammate and pass; the white ring shows who gets it, and you become them. On defence the same button takes over the player nearest the ball.
- **Alley-oop:** hold the pass button instead of tapping it when a teammate near the rim says so. Press shoot just as they catch it for perfect timing, or trick on the way up for a 360.
- **No-look:** pass while on turbo. It costs some turbo, fools the defence and earns style.
- **Put-back:** hold shoot under the rim while your side's shot is up, and slam the miss.

One on one, press Play and pick any two of the nine: tap a face for yourself, then one for your opponent, or let Random find you one. To change either, tap them on the court and then a new face. The game remembers the pair. Three on three works the same way: tap three for yourself, then three for them. Tap somebody you just picked to take them back. Blue is always you and red is always them. On the menu, choose one of three levels, and a game to 11 or 21.

**Courts:** play on the block at noon or at night, at the beach, on a rooftop at sunset or between painted tower blocks. Pick one in the menu. A street run moves from court to court, from noon to night.

**Street run:** pick who you are, then beat five players one on one, first to 7. They get harder on the way, and everybody you beat joins your crew. For the final, pick two of them and play the last three, first to 11. Lose and you try that game again. The run is saved in your browser, so you can stop and go on later. Win it all for a gold ball to play with and a crown on the menu.

## Work on it

| Path | What it does |
|---|---|
| `js/config.js` | Every number that tunes the feel of the game |
| `js/game.js` | The rules. No graphics, so it also runs in Node |
| `js/ai.js`, `js/team.js` | The computer opponent, and computer team mates and team defence |
| `js/run.js` | The street run: who you meet, how hard, and who joins you |
| `js/rig.js`, `js/characters.js` | Skeleton and drawing of the players and fans |
| `js/motion.js`, `js/animate.js` | Picks the recorded movement that fits the moment and fits it to the ball, the court and the other player |
| `js/party.js` | Each player's own celebration and losing reaction, and how teammates cheer |
| `js/moves.js` | Street-style dribbling and tricks, each player's own jump shot, and the lay-up |
| `js/world.js`, `js/courts.js` | The five courts, and the tools they are made with |
| `js/stage.js` | Cameras, slow motion and effects |
| `js/hud.js`, `js/audio.js`, `js/input.js`, `js/main.js` | Scoreboard, sound, controls, menus |
| `js/screen.js` | Keeps the whole game in view when a phone or tablet browser zooms the page |
| `tools/people/` | Dresses people from the Rocketbox library and fits them to the game's skeleton |
| `tools/motion.js`, `tools/motion-clips.js` | The converter for the recorded movement |
| `tools/faces.js` | Takes the players' faces for the screen where you pick who plays |
| `assets/models/`, `assets/motion.js`, `assets/sounds.js`, `assets/faces.jpg` | What the tools write. Do not edit by hand. Phones load the lighter `assets/models/lite/` |

Run the tests of the rules and the movement (Node 20 or newer):

```bash
node --test
```

The menu and the pause screen show the version. Raise it in `index.html` with every release, both where it is shown and in each `?v=` (the one for the character files too): a new number makes browsers fetch the new files instead of using saved ones. The tests check that they all match.

Rebuild the players and fans after changing who they are (`tools/people/cast.mjs`) or their colours (`tools/people/paint.py`). The people themselves are not in this repository: get them from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (a large download; only the folders named in `cast.mjs` are needed). It also takes Python 3 with Pillow and NumPy, and three.js from npm:

```bash
npm install --no-save three@0.159
```

Then point the tool at the library. It takes about a minute; add a name such as `tempo` or `crowd` to do just one:

```bash
node tools/people/bake.mjs path/to/Microsoft-Rocketbox
```

Then take their faces again for the screen where you pick who plays (needs Playwright with Chromium):

```bash
node tools/faces.js
```

Rebuild the movement after changing `tools/motion-clips.js`, which lists the recordings used. The recordings themselves are not in this repository: get them as `.bvh` files, for example from [cmu-mocap](https://github.com/una-dinosauria/cmu-mocap), and point the tool at their folder:

```bash
node tools/motion.js path/to/cmu-mocap/data
```

Rebuild the recorded sounds after changing the list in `tools/sounds.js`. It needs ffmpeg and a folder with the recordings:

```bash
node tools/sounds.js path/to/recordings
```

Handy while testing: `index.html?play&auto=legend` lets the computer play your side, and `&seed=5` repeats the same game. `index.html?play=3` starts a three on three.

## Credits

The players and fans are made from the [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) avatars, copyright (c) 2020 Microsoft (MIT), with their clothes cut and coloured for this game. Court and art are original and made in code. So are the music and most of the sounds. The people, chains, slaps and footsteps you hear are free recordings (CC0), listed in [assets/sounds.CREDITS.txt](assets/sounds.CREDITS.txt). Most of the players' movement comes from recordings of real people: the data used in this project was obtained from [mocap.cs.cmu.edu](http://mocap.cs.cmu.edu). The database was created with funding from NSF EIA-0196217.

Graphics use [three.js](https://threejs.org) (MIT). Fonts are Sedgwick Ave Display, Bowlby One and Barlow Condensed (SIL Open Font License). Licence texts sit next to each file.
