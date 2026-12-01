# OJT Placement Portal — Design Direction

## Product surface

OJT Placement Portal is an operational dashboard for students, receiving units, and school administrators. This document records the current frontend direction for issues #11–#13.

## Direction contract

### Thesis

Calm first, decisive when needed. The student workspace answers “what must I do now?” before showing discovery content.

### Own world

A school-trust visual language: ink navy `#002941`, pale blue `#B6DFED`, cool surface `#F4F8FA`, white working surfaces, and coral `#FD6E6E` only for deadlines and decisions. Controls use quiet borders, compact radii, and restrained shadows.

### Story

A student opens the portal, reads their OJT state, handles urgent interview or invitation tasks, reviews applications, then searches positions when eligible. A student who has submitted cannot be nudged toward another submission.

### First viewport

Header and period context sit above a dark navy overview banner. For submitted students, the order is: action reminders, application and schedule summary, then position discovery. For unsubmitted students, position discovery moves directly below the banner.

### Form

Student-first adaptive workspace with two tabs: `Đơn & Lịch của tôi` and `Tìm vị trí`. Position cards open a focused detail modal with NV1/NV2 actions. Loading skeleton and retry banner are first-class states.

### Finish

The UI must remain understandable at mobile width, preserve keyboard focus, expose action labels beyond color, and keep API contracts unchanged.

## Scope

Included: shell hierarchy, student tab model, reminder cards, application summary, position discovery, position detail modal, loading state, retry error state, palette, responsive behavior, accessibility affordances.

Excluded: new backend endpoints, new persistence rules, invitation/interview mutations, company/admin workflow redesign beyond existing extension points.
