# Snow in Park Street

**[Play it](https://itsjayz.github.io/Snow-in-Park-street/)**

It has never snowed on Park Street, Kolkata. In this small browser game, one Christmas night, it does.

Walk a shortened Park Street from the metro to St Xavier's, under the festival lights, among taxis, queues outside the restaurants and people out for the evening. Choose who you are and what you wear, then:

- throw snowballs, and get them thrown back
- build and dress a snowman
- sing with the choir in Allen Park
- hang bulbs, stars and bells on the trees
- lie down in the snow and wave your arms
- take a postcard photo
- open the map and ask the way

It works on a computer and on a phone. On a phone, turn it sideways.

## Controls

| Computer | Phone | |
|---|---|---|
| W A S D, Shift | Left thumb | Walk, hurry |
| Mouse, scroll | Right thumb, pinch | Look, zoom |
| F | Snowball | Pick up and throw |
| B | Snowman | Build one where there is room |
| X | Lie down | Then hold E, or the button, to wave |
| Space | Excuse me | Ask people to step aside |
| E, T, P, Q | Buttons that appear | Sing, decorate, photo, leave |
| M, C, N | Map, Outfit, speaker | Map, clothes, sound |

## Run it

Needs [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run dev
```

`npm run build` puts the finished game in `dist`. `bash publish.sh` puts what is on `main` online.

## Made with

[Three.js](https://threejs.org), TypeScript and Vite. The carols are traditional tunes, synthesised by `audio/make-music.py`; "The Night It Snowed" is an original song written for the game.

The order of the streets follows [OpenStreetMap](https://www.openstreetmap.org/copyright) (© OpenStreetMap contributors); distances are shortened. Business names are invented.
