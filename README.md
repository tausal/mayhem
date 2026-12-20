# Upgrade Mayhem

A keyboard-and-mouse arena game for 2–8 ships. One computer runs the server for everyone. The download includes the dependencies and fonts.

## Host on a trusted local network

1. Install Node.js 22 or 24 on the host if needed. Extract the entire ZIP.
2. In a terminal in the folder containing server.js, run `node server.js`. Keep it running. If prompted, allow Node on private networks only.
3. Open http://localhost:3000 on the host, choose a name and color, and join first to control the lobby.
4. Friends on the same network open the address printed beside “Friends” in the terminal. If there are several, use the host's Wi-Fi or Ethernet IPv4 address with port 3000. Guest Wi-Fi may isolate devices. No internet or port forwarding is needed during play.
5. Wait for friends to join before starting. Add bots to fill open spots, or choose Play vs bot immediately when alone.

Press Ctrl+C in the terminal to stop hosting. Only run on a trusted LAN. Anyone who can reach the server can join the single shared lobby. Match scores reset for each rematch. Refreshing disconnects your ship and the next human takes over if the host leaves.

## Play

Move with WASD and aim with the mouse. Last ship standing wins a round. The danger zone closes in during the final 20 seconds. At timeout the ship with the most remaining health wins, with ties scored as draws.

Everyone picks one of five distinct upgrades between rounds. You get the first choice automatically after 12 seconds. Permanent upgrades last for the match and never stack. In long matches, one-round bonuses fill empty slots when fewer than five permanent upgrades remain. First to three wins takes the match.

### Loadout

- **1 · Blaster** is always available. Hold left click to fire. Heavy shot, Rapid fire, Ricochet, Split shot and Mega shot modify this weapon.
- **2 · Laser** unlocks a piercing shot. Click once to show a targeting line visible to everyone. Move your mouse to aim, then click again to fire through all walls and ships for 55 damage. Right click or Escape cancels aim. A shot recharges in five seconds.
- **3 · Blast cannon** fires an explosive shell per click. It bursts on contact or after 2.5 seconds, dealing more damage near the center. Reload takes 1.5 seconds.
- **4 · Barricade** previews a block at the cursor. Click when green to attach it to permanent cover. Three blocks per round, each lasting ten seconds. Blocks stop ships and projectiles. Expiration does not refund a block.
- **Q · Seeker** launches toward the cursor and turns toward the nearest opponent. It explodes on impact or after three seconds and recharges in seven seconds.
- **Space · Dash** bursts along your movement direction or aim every 2.5 seconds once unlocked.

New weapons and the builder equip automatically when chosen. Switch back to the blaster with 1 while other weapons recharge. The bar below the arena shows unlocked controls and cooldowns.

## Source

The server runs physics and scoring. The browser renders the game and sends inputs over WebSockets. If running from source without node_modules, run `npm ci` once with internet access. The included ws and Fontsource packages carry their respective licenses.

## Arenas

Join the lobby to see the map previews. The host picks the starting arena. Keep **Rotate maps each round** off for a fixed map, or turn it on to cycle through the following order after each round, including draws. Scores and upgrades carry over.

- **Overdrive** is the original arena with a clear central firing line.
- **Slipstream** has three lanes. Use the gaps to dodge incoming shots.
- **Pinball** has scattered pillars for banking shots with Ricochet.
- **Citadel** has a central courtyard and protected flanking routes.

Run `npm test` to check map rotation, collisions, standings, upgrade choices and weapons.

## Session leaderboard

Click the trophy to check standings at any time. The game continues while the board is open. The results also appear at the end of each match.

Match wins come first, followed by rounds won and then weapon knockouts. The shrinking zone awards no knockouts. Players with identical totals share a rank. Bots compete alongside human players.

Scores stay in server memory until the last human leaves or the server restarts. Players who leave with results remain marked **Left**. Rejoining in the same connected tab under the same name restores those results. Refreshing or reconnecting starts a new entry.
