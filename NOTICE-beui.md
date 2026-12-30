# beUI command palette

`apps/web/src/casca/PaletaDeComandos.tsx` and the `paleta-*` block in
`apps/web/src/App.css` are a port of the beUI `command-palette` block.

- Source: https://github.com/starc007/ui-components/blob/main/components/motion/command-palette.tsx
- Site: https://beui.dev/components/blocks/command-palette
- License: MIT

```
MIT License

Copyright (c) 2026 Saurabh Chauhan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## What was adapted

Kept: the panel (rounded 16px, 1px border, deep shadow, search icon in the
header, 8px padding list, group labels above each section, kbd hints in the
footer), the timings (panel 180ms in / 140ms out, 8px drop, 150ms highlight
and row colour), the empty state with the circled search icon, and the
`listbox`/`option` semantics with `aria-setsize`/`aria-posinset`.

Changed for this app:

- No `motion` and no `@tanstack/react-virtual`. The highlight is one element
  positioned from the active row's offset and animated with a 150ms CSS
  transform transition; the list is not virtualized because the palette here
  holds a few dozen commands. Same motion, no new dependency.
- The app's own contract stays: `Comando` (id, título, grupo, atalho, executar),
  the i18n strings under `casca.paleta.*`, `aria-activedescendant` on the field
  and focus returning to whatever opened the palette.
- No recents, no controlled `open` prop, no touch-specific 16px field: the app
  already opens the palette through its own Ctrl+K hook and runs on desktop.
