# Plugin Browser for LUNA
Plugin Browser is a faster way to work with plugins in LUNA. Organize them into your own categories, keep favorites and recent plugins close, search by name, and drag one or several plugins onto one or many tracks.

![Plugin Browser](screenshot.png)

## Features
- Your own categories, in your own order
- Favorites and the 10 most recent plugins
- Browse by manufacturer, or search by name
- Drag and drop onto one track or many
- Select several plugins at once
- Show or hide VST and AU formats

## Requirements and installation
LUNA 3.1.2 or later. Developed and used on macOS; not yet tested on Windows.

1. Download `plugin-browser.lunaaddon` and open it.
2. Open a session in LUNA.
3. Choose **Add Ons → Windows → Plugin Browser**.

To remove it, open **Settings → Add Ons**.

## The window
| Area | What it does |
|---|---|
| Top | Name of the selected track, search field, **VST** and **AU** buttons |
| Left | **Quick access**, **Categories**, **Manufacturers** |
| Center | Plugins, each with its format |
| Right | **Tracks**, aux buses and the main output |
| Bottom | Hints for whatever is under the pointer, and results of your actions |

Click a blue heading to fold or unfold that section.

## Getting started
1. Press **+** next to **Categories**, type a name (for example *Vocal*) and press **Enter**.
2. Pick a manufacturer or search for a plugin.
3. Drag the plugin onto your category.
4. Select the category and drag a plugin onto a track.

## Categories
- **Add a plugin:** drag it onto the category, or right-click it and pick the category.
- **Remove a plugin:** right-click it and click the checked category.
- **Reorder:** drag a category up or down.
- **Rename or delete:** right-click the category. Deleting is immediate and cannot be undone; your plugins stay installed.

A plugin can be in several categories.

## Favorites and Recent
Right-click a plugin and choose **Add to favorites**, or drag it onto **Favorites**. Favorites marked in LUNA appear too. Changes made here are not written back to LUNA.

## Adding plugins to tracks
- Drag a plugin onto a track in the **Tracks** column, or
- select a track, right-click the plugin and choose **Add to selected track**.

The plugin goes into the first free slot. Clicking a plugin only selects it. While you drag, the manufacturer list is hidden so categories and Favorites are within reach.

## Working with several items
**Cmd+click** (Mac) or **Ctrl+click** (Windows) selects several plugins or several tracks. Drag the selected plugins together, or drop onto any selected track to fill them all.

## Instruments
Instruments go on instrument tracks only, one per track. You are asked before an existing instrument is replaced.

## Search and keys
Search looks at plugin names first, so `pro q4` finds Pro-Q 4. Manufacturer names are used when no plugin name matches.

| Key | Action |
|---|---|
| **Enter** in search | Insert the first match on the selected track |
| **Esc** | Close a menu; in the search field, also clear it |

## Formats
**VST** (includes VST3) and **AU** are on when highlighted. UAD and UADx plugins are always shown.

## Good to know
- Categories and favorites are stored on this computer and kept through updates. There is no export yet.
- If LUNA does not report a plugin’s format, it is guessed from the plugin ID, so some labels may differ.
- A plugin that does not support a track’s mono or stereo format is reported at the bottom and not added.
- Newly installed plugins may appear only after the window is reopened.

## Development
The source uses [LUNA Builder SDK](https://github.com/uaudio-labs/luna-builder-sdk). `package.json` expects a copy of it in `../luna-builder-sdk`: clone it there, run `npm ci` in it, then in this folder:

```sh
npm install
npm test
npx ua-builder pack
```

## License
MIT, see [LICENSE](LICENSE). The bundled SDK in `vendor/` keeps its own license.
