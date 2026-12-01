# Animation

## Motion character

Motion is quiet and functional. It confirms a state change or helps a surface enter without competing with deadlines.

## Allowed motion

- Skeleton shimmer/pulse while content loads.
- Position card hover: subtle lift and border emphasis.
- Modal: bottom-sheet rise on mobile; short fade/scale on desktop.
- Notification panel: short opacity/translate transition.

## Timing

- Fast feedback: 150ms.
- Standard surface transition: 220ms.
- Use exponential ease-out: `cubic-bezier(0.2, 0.8, 0.2, 1)`.

## Accessibility

Respect `prefers-reduced-motion: reduce`: remove transforms, shimmer, and non-essential transitions while keeping content immediately visible.

## Do not animate

- Urgent coral colors.
- Status text as a substitute for semantic feedback.
- Every card on page load with the same entrance effect.
- Background gradients, decorative blobs, or perpetual loops.
