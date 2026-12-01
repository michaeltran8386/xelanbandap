# Design System

## Intent

An operational school portal: quiet, legible, and dependable. Visual emphasis belongs to a deadline or an irreversible decision, not decoration.

## Color roles

- Ink: `#002941` — headings, primary actions, hero/banner surface.
- Sky: `#B6DFED` — reminder background, calm emphasis, selected support surfaces.
- Coral: `#FD6E6E` — urgent deadline, retry/error emphasis, decision attention.
- Canvas: `#F4F8FA` — page background.
- Surface: `#FFFFFF` — cards, panels, modal.
- Muted ink: `#5B8797` — secondary labels and metadata.
- Body ink: `#334E5C` — readable supporting copy.

## Shape and depth

- Compact radius: 8px for controls and icon buttons.
- Standard radius: 12px for cards and action panels.
- Large radius: 16px for hero and modal surfaces.
- Border: 1px solid tinted neutral; borders carry grouping without heavy decoration.
- Shadow: small, soft elevation only for interactive cards and modal.

## Layout

- Page max width: 1280px.
- Mobile page padding: 16px.
- Desktop page padding: 24px.
- Section rhythm: 20px between major blocks.
- Card internal padding: 16px.
- Grid: one column on mobile, two columns from medium viewport.

## Interaction

- Every action uses a native button or form control.
- Focus ring uses coral with 3px offset.
- Hover raises emphasis through border/shadow, not color inversion.
- Loading uses skeleton blocks; avoid spinner-only content states.
- Error states name the failure and provide `Thử lại`.

## Accessibility

- Text contrast targets WCAG AA.
- Color never carries status alone; labels accompany status.
- Dialogs use `role="dialog"`, `aria-modal`, and labelled headings.
- Icon-only controls expose `aria-label`.
- Keyboard focus remains visible.
