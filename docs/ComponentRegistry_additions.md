# Component Registry additions (design update)

Paste each line into the matching component's **Properties & Constraints** list in `docs/ComponentRegistry.md`.
All new props are optional, so existing code keeps working unchanged.

**8. Dropzone**
- `variant?: 'default' | 'prominent'` (Optional) — `'prominent'` is the large Figma upload box (share icon, big bold prompt, thin dotted border). Used on the Upload page.

**9. Modal**
- `tone?: 'default' | 'danger'` (Optional) — `'danger'` adds the red warning triangle from the Figma delete dialog. Use it for confirmations that can't be undone.

**7. SearchBar**
- `size?: 'default' | 'large'` (Optional) — `'large'` is the tall, filled Figma search box. Used on the Upload page.

**6. DropdownMenu**
- `size?: 'default' | 'large'` (Optional) — `'large'` matches the big Figma dropdown. Used on the Chat page.

**13. TaskQueue**
- `variant?: 'panel' | 'plain'` (Optional) — `'plain'` removes the boxed header so rows sit straight on the page, as in the Figma design. Used on the Upload page.

**14. TaskRow**
- `progress?: number` (Optional) — When set (0–100), shows the Figma-style row: a navy fill grows behind the title, and the text colour stays fixed so it is readable at every fill level.
- `size?: 'md' | 'lg'` (Optional) — Height of the progress row: `'md'` for the Upload queue, `'lg'` for the Monitor page.

**23. ResizableSplitter**
- Keyboard: the divider can be focused with Tab and moved with the Left and Right arrow keys.

**24. ShieldLogo & SpinningShieldLogo**
- Replace the UX Alignment line with: Draws the Figma four-part shield (green-to-blue gradient) as a crisp vector. The gaps are cut out of the shape, so it looks right on light and dark backgrounds. The spinning variant turns while hovered and eases back to face forward, and stays still when the user has "reduce motion" turned on.
