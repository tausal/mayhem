# Upgrade Mayhem

A keyboard-and-mouse arena game for 2–8 ships. One computer runs the server for everyone. The download includes the dependencies and fonts.

## Host on a trusted local network

1. Install Node.js 22 or 24 on the host if needed. Extract the entire ZIP.
2. In a terminal in the folder containing server.js, run `node server.js`. Keep it running. If prompted, allow Node on private networks only.
3. Open http://localhost:3000 on the host, choose a name and color, and join first to control the lobby.
4. Friends on the same network open the address printed beside “Friends” in the terminal. If there are several, use the host's Wi-Fi or Ethernet IPv4 address with port 3000. Guest Wi-Fi may isolate devices. No internet or port forwarding is needed during play.
5. Wait for friends to join before starting. Add bots to fill open spots, or choose Play vs bot immediately when alone.

Press Ctrl+C in the terminal to stop hosting. Only run on a trusted LAN. Anyone who can reach the server can join the single shared lobby. Scores last for one match. Refreshing disconnects your ship and the next human takes over if the host leaves.

## Play

Move with WASD, aim with the mouse, hold left click to shoot and press Space to dash. A dash follows movement or, when stationary, your aim. Cover blocks shots. The danger zone closes in during the final 20 seconds. At timeout the ship with the most remaining health wins, with ties scored as draws.

All players pick one of three upgrades between rounds. The first option is chosen automatically after 12 seconds. Upgrades stack until someone wins three rounds. The lobby host can then return everyone to the lobby.

## Source

The server runs physics and scoring. The browser renders the game and sends inputs over WebSockets. If running from source without node_modules, run `npm ci` once with internet access. The included ws and Fontsource packages carry their respective licenses.

## Arenas

Join the lobby to see the map previews. The host picks the starting arena. Keep **Rotate maps each round** off for a fixed map, or turn it on to cycle through the following order after each round, including draws. Scores and upgrades carry over.

- **Overdrive** is the original arena with a clear central firing line.
- **Slipstream** has three lanes. Use the gaps to dodge incoming shots.
- **Pinball** has scattered pillars for banking shots with Ricochet.
- **Citadel** has a central courtyard and protected flanking routes.

Run `npm test` to check map rotation, wall collisions and ship access to the final safe zone.
