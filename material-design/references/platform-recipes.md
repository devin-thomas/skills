# Platform recipes

Each recipe keeps the glyph decorative and puts the accessible name on the control.

## React (web)

`fetch_material_symbols.py --web-out src/symbols/paths.ts` writes `SYMBOLS` and `SYMBOL_VIEW_BOX`.

```tsx
import { SYMBOLS, SYMBOL_VIEW_BOX, type SymbolName } from './paths';

export function MaterialSymbol({ name, filled = false, className }: {
  name: SymbolName; filled?: boolean; className?: string;
}) {
  const symbol: { outline: string; fill?: string } = SYMBOLS[name];
  return (
    <svg className={className ? `material-symbol ${className}` : 'material-symbol'}
      viewBox={SYMBOL_VIEW_BOX} aria-hidden="true" focusable="false">
      <path d={filled && symbol.fill ? symbol.fill : symbol.outline} />
    </svg>
  );
}

// Icon-only: the label names the action and state.
<button type="button" className="icon-button" aria-label={shuffle ? 'Shuffle on' : 'Shuffle off'}
  title="Shuffle" aria-pressed={shuffle} onClick={toggleShuffle}>
  <MaterialSymbol name={shuffle ? 'shuffle_on' : 'shuffle'} />
</button>
```

```css
.material-symbol { width: 1.25em; height: 1.25em; flex: none; fill: currentColor; }
```

## Plain HTML and TypeScript

Mark icon slots in markup and fill them at startup, so the page still exposes its labels before scripts run.

```html
<button id="play" class="icon-control" type="button" aria-label="Play live" title="Play live">
  <span data-symbol="play_arrow" data-filled></span>
</button>
```

```ts
for (const slot of document.querySelectorAll<HTMLElement>('[data-symbol]')) {
  slot.replaceChildren(materialSymbol(slot.dataset.symbol as SymbolName, slot.hasAttribute('data-filled')));
}
```

`materialSymbol` builds the same `<svg aria-hidden="true" focusable="false">` with `document.createElementNS`.

## Jetpack Compose (phone and tablet)

`fetch_material_symbols.py --android-res <module>/src/main/res` writes `drawable/ms_<name>.xml` and `ms_<name>_fill.xml`.

```kotlin
@Composable
fun SymbolButton(@DrawableRes icon: Int, contentDescription: String, onClick: () -> Unit): Unit {
    IconButton(onClick = onClick) {
        Icon(painterResource(icon), contentDescription = contentDescription)
    }
}
```

Use `FilledIconButton` or `FilledTonalIconButton` for the primary control, `NavigationBar`/`NavigationRail` items with icon plus label, and switch to the `_fill` drawable when `selected`.

## Compose for TV

Use `androidx.tv.material3` components, never the phone Material components, on TV screens.

```kotlin
IconButton(
    onClick = onClick,
    modifier = Modifier.size(56.dp),
    colors = IconButtonDefaults.colors(
        focusedContainerColor = accent,
        focusedContentColor = onAccent,
    ),
) {
    Icon(painterResource(icon), contentDescription = contentDescription, modifier = Modifier.size(28.dp))
}
```

TV targets are larger (56–80dp), focus is the primary state (make the focused container the accent), and navigation rails keep text labels beside icons because users read them from across the room. Put a label-bearing icon row in a regular `Button` with the icon's `contentDescription = null`.
