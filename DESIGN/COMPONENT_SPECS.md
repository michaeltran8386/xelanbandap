# Component Specs

## App shell

- Sticky white header with product identity, period selector, persona switcher, server clock, and notifications.
- Main navigation adapts by role.
- Student tabs: `Đơn & Lịch của tôi`, `Tìm vị trí`.

## Overview banner

- Dark ink surface.
- Shows active OJT period, student identity, and period status.
- Status copy explains the current stage instead of relying on a badge alone.

## Action reminder

- White card on the main canvas.
- Sky background marks calm attention; coral border/label marks a deadline.
- Includes event type, exact date/time, consequence-relevant action, and visible button label.

## Application summary

- Heading: `Đơn & Lịch của tôi`.
- Lists NV1/NV2, company, and current status.
- Uses text status plus tinted pill. Never uses color alone.

## Position card

- Native button wrapper so the entire card is keyboard reachable.
- Company label, position title, short description, location, work mode, capacity.
- Chevron signals discoverability without adding a separate “details” button.

## Position detail modal

- Bottom sheet on mobile; centered dialog on larger screens.
- Includes description, requirements, benefits, location, and capacity.
- Two clear actions: `Chọn NV2` (secondary) and `Chọn NV1` (primary).
- Close button has an accessible label and visible focus.

## Loading skeleton

- Preserve the page rhythm with one banner block and two content blocks.
- Use low-contrast sky-tinted blocks and `aria-busy="true"`.

## Error retry banner

- Coral-tinted surface with direct recovery text.
- Primary recovery action: `Thử lại`.
- `role="alert"` announces failure to assistive technology.
