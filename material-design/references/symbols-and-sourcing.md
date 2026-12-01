# Symbols and sourcing

## Where the glyphs come from

Material Symbols are published by Google under Apache-2.0: browse at <https://fonts.google.com/icons>, source at <https://github.com/google/material-design-icons>. The same CDN that powers the Google Fonts icon page serves each glyph as SVG and as an Android vector drawable:

```text
https://fonts.gstatic.com/s/i/short-term/release/materialsymbols{style}/{name}/{variant}/24px.{ext}
  style:   rounded | outlined | sharp
  variant: default (outline) | fill1 (filled)
  ext:     svg (web) | xml (Android vector drawable)
```

All glyphs use `viewBox="0 -960 960 960"` (weight 400, grade 0, 24px optical size). Other weights and optical sizes are available from the Google Fonts icon page; keep one setting per product.

Android drawables from the CDN carry `android:tint="?attr/colorControlNormal"`. Remove it so Compose and Views tint the icon from the surrounding content color. Keep `android:autoMirrored="true"` where present (chevrons, queues) so RTL layouts mirror them.

Vendor the files and their license into the repository. Builds and CI must not download icons. Use `scripts/fetch_material_symbols.py` with a `symbols.txt` list (one name per line; add `fill` to also vendor the filled variant) and commit the output.

Loading the Material Symbols web font is an alternative for web-only projects, but it adds a network dependency and a flash of ligature text; inline SVG paths avoid both.

## Starter map from other icon sets

| Concept | Lucide / Feather | Material Symbol |
| --- | --- | --- |
| Play / Pause | `Play` / `Pause` | `play_arrow` / `pause` (filled for primary transport) |
| Previous / Next | `SkipBack` / `SkipForward` | `skip_previous` / `skip_next` |
| Seek back / forward | `Rewind` / `FastForward` | `replay_10` / `forward_10` (also 5 and 30) |
| Shuffle / Repeat | `Shuffle` / `Repeat` / `Repeat1` | `shuffle`, `shuffle_on` / `repeat`, `repeat_on`, `repeat_one_on` |
| Voice | `Mic` | `mic` |
| Search | `Search` | `search` |
| Close / Add / Edit / Delete | `X` / `Plus` / `Pencil`, `Settings2` / `Trash2` | `close` / `add` / `edit` / `delete` |
| Download / Upload / Copy | `Download` / `Upload` / `Copy` | `download` / `upload` / `content_copy` |
| External link | `ExternalLink` | `open_in_new` |
| Move up / down | `ArrowUp` / `ArrowDown` | `arrow_upward` / `arrow_downward` |
| Expand / Back | `ChevronDown` / `ChevronLeft` | `expand_more` / `chevron_left` |
| Warning / Loading | `AlertTriangle` / `LoaderCircle` | `warning` / `progress_activity` |
| Songs / Albums / Collections | `Music2` / `Disc3` / `Layers3` | `music_note` / `album` / `library_music` |
| Queue / Playlists / History | `ListMusic` / `ListPlus` / `History` | `queue_music` / `playlist_play`, `playlist_add` / `history` |
| Queue next / Add to library | — | `queue_play_next` / `library_add` |
| Live radio / Random | `Radio` / `Dices` | `radio` / `casino` |
| Home / Discover / Now playing | `Home` / `Compass` / `PlayCircle` | `home` / `explore` / `play_circle` |

When no symbol expresses a concept clearly, keep a text label rather than forcing a metaphor.
