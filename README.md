# If I Could Die I Would: first playable shell (build 1)

Installable offline web app (PWA), portrait phone first. Flow: SlimeTrail intro, main menu, kingdom count and start realm, race, class, 8 creation questions, stats, appearance, Begin. It stops before gameplay.

Designed and created by SlimeTrail Productions. No ads, no ad code.

## Intro
slimesplash/ is copied unchanged from Slimetrail/shark-attack (build 63). SHA-256 of the logo and sound match the sealed files in /workspace/slimetrail-logo:
- logo3-neon-chosen-v1.jpg 66abe8d042db9d5883496066644a786306f60cde3032edd33e322178bcc482b3
- logo-sound-3-neon-glow.mp3 50bec7765a5bb2206b9c6e9820e124b423fc89c1bf4153a1c138ec5dafc6877f
The shared splash waits for a tap. app.js sends it one click event on load so it starts by itself. Phone browsers only allow sound without a tap in some cases (for example an installed app), otherwise the intro plays silently.

## Data
data.js is generated from the design specs by tools/gen-data.js (40 questions, answer stat changes, appearance lists, kingdom blurbs). engine.js is the stat mechanism from creation-questions-stats.md sections 5, 7 and 10.

## Placeholders
See the build report: Dragon stat profile (zero modifiers), Dragon as Mage (allowed), trade language (not shown), orc terrain (label says pending), kingdom names, which races rule (simple seeded roll), appearance preview art (drawn shapes, not the 3D models), name generator, backgrounds step (not built), Settings (stub), app icon (the SlimeTrail logo).

## Run
Any static server, for example: python3 -m http.server 8123
