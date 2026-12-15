# Rune Price Checker for Scalpel

A [Scalpel](https://github.com/scalpelpoe/scalpel) plugin for Path of Exile 2 that shows a poe.ninja price next to each reward on the **Runeshape Combinations** screen, like Exile UI's [Rune-Ninja](https://github.com/Lailloken/Exile-UI/wiki/Rune%E2%80%90Ninja).

Press the hotkey while the list is open:

![Example](docs/example.v3.png)

<sub>In game, with Conquerors of Wraeclast prices.</sub>

- Each label is the **total** for the row: the stack size ("6x") times the price of one item. The smaller number after it is the price of one item.
- The league the prices are for (the league selected in Scalpel) is written above the first label: if it is not the league you play, change it in Scalpel.
- The most valuable reward is **green**. A reward poe.ninja does not track, or one the plugin could not read, shows **???** in orange.

Press the hotkey again, Esc, or click anywhere in the game to hide the prices.

## Settings

Everything is in the plugin's **Runes** tab in Scalpel:

- **Hotkey:** click the field and press a key to bind the overlay (the same binding as **Toggle Rune Price Checker** in Settings → Macros).
- **Currency:** Exalted Orb, Chaos Orb, Divine Orb, or **Auto** (the default): each reward in the currency it trades in most on poe.ninja's exchange (highest volume). The amount is poe.ninja's value converted to that currency, not the pair's own rate, which a few trades can skew. If the volume data cannot be loaded, Auto shows divines for rewards worth a divine or more and exalted orbs for the rest.
- **Show the price of one item** and **Highlight the most valuable reward** can be turned off.
- **Close overlay when clicking in game** (on by default): turn it off to keep the prices up while you click in the game. Scalpel takes this setting when it starts, so restart Scalpel after changing it.
- **Last reading** (developer mode only): what the last overlay run read and matched, for troubleshooting.

Other changes apply the next time you open the overlay.

## Install

Until it is listed in Scalpel's registry, sideload it:

1. Download `plugin.js` and `manifest.json` from [Releases](https://github.com/portlek/scalpel-expedition/releases).
2. In Scalpel: Settings → Developer → Developer mode → **Load unpacked plugin...**, and pick the folder with both files.
3. Open the **Runes** tab and set a hotkey.

Needs Scalpel 1.0.7 or newer on Windows. The game must run windowed or windowed fullscreen.

## How it works

The game window is captured and the reward rows are found by colour: light parchment plates on the darker page, which works at any window size or UI scale, and with HDR on (the capture then shows the colours brighter and clipped at white: the plugin finds how much brighter and reads them back). [tesseract.js](https://github.com/naptha/tesseract.js) reads each row's text ("6x Blacksmith's Whetstone"); names are matched to poe.ninja's list with a small tolerance for OCR slips (item levels must match exactly). Prices come from the poe.ninja snapshot Scalpel already keeps for Price Check, for the league selected in Scalpel. The labels are drawn on Scalpel's click-through annotation overlay.

The first run downloads the OCR engine and English data (a few MB) from jsDelivr; they are cached after that. Screenshots never leave your machine.

## Development

```bash
npm install
npm test                 # logic tests + end-to-end OCR on testdata/ screenshots
npm run install:scalpel  # build and copy into Scalpel's plugins folder, then restart Scalpel
```

`npm test` writes the screenshots with the labels drawn on them, and a log per image, to `test-output/`. `testdata/prices.json` is a saved poe.ninja snapshot in Scalpel's price format.

## License

MIT
