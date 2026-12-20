# Upgrade Mayhem

A touch and keyboard/mouse arena game for 2–8 ships. One computer runs the server for everyone. The download includes the dependencies and fonts.

## Host on a trusted local network

1. Install Node.js 22 or 24 on the host if needed. Extract the entire ZIP.
2. In a terminal in the folder containing server.js, run `node server.js`. Keep it running. If prompted, allow Node on private networks only.
3. Open http://localhost:3000 on the host, choose a name and color, and select **Create lobby**. You can name the lobby or leave it blank to use "<your name>'s lobby".
4. Friends on the same network open the address printed beside “Friends” in the terminal. If there are several, use the host's Wi-Fi or Ethernet IPv4 address with port 3000. Guest Wi-Fi may isolate devices. No internet or port forwarding is needed during play.
5. Friends enter a name and color, then select **Join** beside your lobby in the **Lobbies** list. Wait for them before starting. Add bots to fill open spots, or choose Play vs bot immediately when alone.

Press Ctrl+C in the terminal to stop hosting. Only run on a trusted LAN. Anyone who can reach the server can create a lobby or join an open one. Match scores reset for each rematch. If the host leaves, the next human in the lobby takes over.

### Lobbies

One server can run several games at once. Anyone can create a lobby and becomes its host, controlling the arena, upgrade mode, bots and start. The **Lobbies** list on the home screen updates live with each lobby's host, player count and arena. Leaving returns you to the list, and a lobby closes when its last human leaves. Up to 24 lobbies can be open at once.

### Watching and rejoining

Lobbies with a match in progress, or with all eight spots taken, show **Watch** instead of **Join**. Watchers see the live match and can use the lobby chat. When the match returns to the lobby or the host starts a rematch, watchers join as players while spots remain.

If you refresh or lose your connection mid-match, your ship stays in the arena for 60 seconds, marked as reconnecting. Open the game again in the same browser and you're put straight back into your ship with your upgrades and score. A lobby stays open during those 60 seconds even if everyone dropped at once, such as during a Wi-Fi outage. Leaving with the **Leave** button, or disconnecting in the lobby or on the results screen, removes you right away.

## Play

Move with WASD and aim with the mouse. Last ship standing wins a round. Rounds last 60 seconds by default. The red zone closes in during the final 15 seconds. At timeout the ship with the most remaining health wins, with ties scored as draws.

The host chooses an upgrade mode in the lobby. **Pick one of five** gives each player 12 seconds to choose before the first option is applied. **Random** assigns everyone one upgrade between rounds and displays it for three seconds. Rematches keep the selected mode.

Five mines (by default) appear in random open spaces each round in both modes. Flying over them is safe. Hit one with a projectile or laser to start a half-second countdown. The flashing red circle shows the blast radius. Anyone inside can take damage, including the shooter. The player who triggered the mine gets credit for opponent knockouts.

Permanent upgrades last for the match and never stack. In long matches, one-round bonuses fill empty slots when fewer than five permanent upgrades remain. By default, the first to three round wins takes the match.

### Match settings

The host sets these in the lobby under **Match**:

- **First to:** 2, 3 or 5 round wins.
- **Round length:** 45, 60 or 90 seconds. The red zone always closes over the last 15 seconds.
- **Mines:** none, 3, 5 or 8 per round.

### Underdog bonus

A pilot two or more round wins behind the leader gets a free one-round bonus, such as Force field or Repair kit, on top of their normal upgrade. It's announced on the upgrade screen and never takes the place of a card you could pick.

### Combat feedback

Damage numbers float up from every hit. Yellow numbers are damage you dealt and red numbers are damage you took. A kill feed in the top-right corner shows who knocked out whom and with what, including the red zone and mines. Explosions shake the screen more the closer they are, unless your system is set to reduce motion. Each weapon, hit, block, knockout and pickup has its own sound.

### Chat and loot

Use **Chat** in the top bar. Join a lobby first, then press **Enter** or tap **Chat** to write to everyone in your lobby. Other lobbies can't see your messages. Press Enter to send or Escape to close. Messages are limited to 160 characters. The game keeps running while you type. Use **Mute alerts** to hide popups. Your browser keeps the last 60 messages until you leave or disconnect. The server does not store chat history.

Fly over a green crate to pick up its labeled upgrade for the rest of the round. Two crates spawn at the start. More can appear every 15 seconds until the red zone starts closing, with at most three on the map. Checked crates hold a bonus you already have and remain available to others.

- **Repair kit** restores 15 hull immediately and on the round's ten-second healing ticks.
- **Fast bolts** increases blaster projectile speed by 35%.
- **Force field** absorbs one hit.
- **Leech** restores five hull per damaging hit.
- **Storm suit** halves red zone damage.
- **Afterburner** makes you move 25% faster.
- **Coolant** makes your blaster heat up half as fast.
- **Quick charge** recharges the laser, cannon, seeker and dash 40% faster.
- **Plating** adds 25 hull on top of your maximum.

These can also show up as upgrade cards between rounds and as underdog bonuses.

### Tablets and phones

Open the host address in a browser on the same network. Touch controls appear automatically on touch-capable devices. Landscape gives the clearest view. Keyboard and mouse also work.

- Drag the left stick a little to creep or all the way to move at full speed. Release it to brake.
- Drag the right stick to aim and fire the blaster, or hold a target on the arena. Both sticks work together.
- Use the buttons below the arena for unlocked gear, Dash and Seeker. The missile launches in your aim direction and homes in on an opponent.
- With Laser selected, drag the right stick to line up a shot. Lift, then touch and release it again to fire. You can also tap the arena twice or use Cancel aim.
- With Cannon selected, drag the right stick and release to shoot, or tap a target directly. While your shell is flying, tap **Burst** to break it into shrapnel.

### Loadout

- **1 · Blaster** is always available. Hold left click to fire. Heavy shot, Rapid fire, Ricochet, Split shot and Mega shot modify this weapon.
  - **Heat:** every shot heats the blaster, shown as an orange bar under your ship. Holding the trigger overheats it after roughly 2–3 seconds (about ten volleys), and it locks for about a second while it cools. Short bursts never overheat.
  - **Ricochet** bolts bounce once. After the bounce they deal half damage and fade within two thirds of a second.
  - **Ricochet and Split shot** can't be held together. Once you have one, the other is no longer offered.
- **2 · Laser** unlocks a piercing shot. Click once to show a targeting line visible to everyone. Move your mouse to aim, then click again to fire through all walls and ships for 55 damage. Right click or Escape cancels aim. A shot recharges in 15 seconds.
- **3 · Blast cannon** fires an explosive shell per click. It bursts on contact or after 2.5 seconds, dealing more damage near the center. Reload takes 1.5 seconds. Press **E** while the shell is flying to burst it early. A shell you burst, or one that times out, also throws ten pieces of shrapnel in every direction, 9 damage each. Shrapnel never hurts you, and a shell that hits something directly explodes without shrapnel.
- **Q · Seeker** launches toward the cursor and turns toward the nearest opponent. It steers around walls. It explodes on impact or after three seconds, deals up to 52 damage and recharges in eight seconds. Opponents can shoot it down: a blaster bolt, cannon shell, laser beam or their own seeker destroys it on contact without an explosion. Your own shots pass through your seeker.
- **Space · Dash** bursts along your movement direction or aim every 2.5 seconds once unlocked.

New weapons equip automatically when chosen. Switch back to the blaster with 1 while other weapons recharge. The bar below the arena shows unlocked controls and cooldowns.

## Source

The server runs physics and scoring. The browser renders the game and sends inputs over WebSockets. If running from source without node_modules, run `npm ci` once with internet access. The included ws and Fontsource packages carry their respective licenses.

## Arenas

Join or create a lobby to see the map previews. Each lobby's host picks the starting arena, or **Random** for a surprise arena each match (a different one every round with rotation on). Keep **Rotate maps each round** off for a fixed map, or turn it on to cycle through the following order after each round, including draws. Scores and upgrades carry over.

- **Overdrive** is the original arena with a clear central firing line.
- **Slipstream** has three lanes. Use the gaps to dodge incoming shots.
- **Pinball** has scattered pillars for banking shots with Ricochet.
- **Citadel** has a central courtyard and protected flanking routes.
- **Crossroads** splits the arena into four quarters around an open junction. Best for 3–6 players.
- **Hive** packs staggered pillars everywhere for close-range brawls. Best for 4–8 players.
- **Halo** surrounds the center with a broken ring to hold as the zone closes. Best for 3–6 players.

**Large arenas** are 1300 by 780 instead of 1000 by 600, so there's about 70% more ground. They're drawn scaled down to fit the same screen, so ships look a little smaller and everyone still sees the whole arena. They're built for three players. Three ships start at bottom-center, top-left and top-right, and each layout mirrors left to right so the two top corners are equal.

- **Bastion** gives each start a bunker of cover around an open hub with three posts. Best for 3–4 players.
- **Trident** splits the arena into three walled lanes that meet in a central hub. Best for 3 players.
- **Badlands** is wide open ground with scattered rocks, for long-range fights. Best for 3–5 players.
- **Labyrinth** (large) is a mirrored maze with 110-unit corridors. Most dead ends are opened into loops, so it's built for ambushes around corners rather than getting lost. Best for 2–4 players.
- **Void** (standard size) has no walls at all. It's pure aim and dodging, and mines are the only cover. Best for 2–8 players.

Each preview shows the player count the arena suits best. Starting positions depend on how many ships are playing, so they always start as far apart as possible. Two ships face each other from the left and right, three start in a wide triangle, and four start in the corners. Everyone moves to a different starting position each round, so nobody keeps the most exposed spot.

Run `npm test` to check map rotation, collisions, standings, upgrade choices and weapons.

## Session leaderboard

Click the trophy to check standings at any time. The game continues while the board is open. The results also appear at the end of each match.

Match wins come first, followed by rounds won and then weapon knockouts. The shrinking zone awards no knockouts. Players with identical totals share a rank. Bots compete alongside human players.

The board covers every lobby on the server. Scores stay in memory for as long as the server runs, even when lobbies close. Players with results remain marked **Left** while offline. Return with the same pilot name in the same browser profile at the same server address to resume your totals. This uses a random ID in local storage. A different browser or clearing site data starts a separate entry. Bots keep their totals by name.

The host can select **Rematch** on the results screen to immediately start a fresh match with the current players, bots and arena settings. Match points, upgrades and cooldowns reset. The leaderboard carries over. Use **Back to lobby** to change maps or players.
