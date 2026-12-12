# Build 3 asset credits

Every third-party asset shipped in this build is listed here. All Poly Haven and ambientCG items are CC0 (public domain). Source files live in assets-src/ (not shipped).

## Poly Haven (CC0, https://polyhaven.com)
HDRI: qwantani_sunset_puresky (4k), used as the menu sky and lighting.
Models: modular_fort_01 (castle walls, towers, gate arches), large_castle_door, boulder_01, rock_face_01 (cliffs), shrub_02, shrub_04, wild_rooibos_bush, fir_tree_01 and pine_tree_01 (baked into tex3/fir_atlas.png impostors).
Textures (converted to KTX2 in tex3/): aerial_grass_rock, rocky_terrain_02, forrest_ground_01, grey_roof_tiles, clay_roof_tiles_02, plastered_stone_wall, castle_brick_07, cobblestone_floor_01, rough_linen, brown_leather, metal_plate, metal_plate_02, poly_wool_herringbone, quatrefoil_jacquard_fabric, rock_face.

## MakeHuman / MPFB 2.0.18 (CC0 assets, https://static.makehumancommunity.org)
Base human meshes, default 163-bone rig, high-poly eyes, eyebrows, eyelashes, hair, teeth, tongue and skin materials used for every race in models/chars/. Race extras (horns, tails, tusks, crests) and all armour layers were modelled in Blender by SlimeTrail.

## Made in-house
tex3/smoke-atlas.png, tex3/fort_wall displacement, the procedural cloud, water and colour-grade shaders.

## Code and fonts
three.js r170 (MIT), including KTX2Loader, the Basis transcoder (Apache-2.0) and meshoptimizer decoder (MIT).
Cinzel and Atkinson Hyperlegible (SIL Open Font License 1.1).

## Main menu scene (branch b3-menu)
All CC0 from Poly Haven (polyhaven.com, CC0 1.0, commercial use and editing allowed):
- Textures: cliff_side, dry_ground_rocks, medieval_blocks_05 (shipped as KTX2 in tex3/); rock_wall_10, red_slate_roof_tiles_01 (source only).
- Models: namaqualand_boulder_02, boulder_01, rock_face_01, grass_medium_02, dry_branches_medium_01, shrub_04 (in models/menu5.glb). Source only, used by the unfinished Cycles layer pipeline: coastal_cliff_02, coastal_cliff_04, namaqualand_cliff_02, namaqualand_stones_01, modular_fort_01, fir_tree_01.
- HDRI: qwantani_sunset_puresky (already credited).
Generated (source only, not shipped yet): keep, house_a, house_b, house_c were made with TRELLIS.2 (microsoft/TRELLIS.2 Space, MIT) from AI-generated input images in assets-src/trellis/.
Castle, houses, aqueduct, terrain in menu5.glb: procedural, built by tools/blender/build_menu5.py.

## Character creation (b3-chars)
- Hero model models/hero/human_m.glb: Meshy-generated warrior base (source /workspace/hf-trial/meshy-hero/agent_warrior/warrior_remesh.glb, 97,579 triangles), made on SlimeTrail's own Meshy account. Licence: Meshy terms of service for the account's plan (commercial-use terms not independently checked by this seat). Only re-encoded here (KTX2 textures, meshopt); not edited.
- Vista layers vista/vista_{sky,far,mid,near}.webp: rendered offline in Blender 4.2 Cycles by blender4/render_vista.py. Assets used are Poly Haven CC0: namaqualand_cliff_01, namaqualand_cliff_02, coastal_cliff_01, island_tree_01, island_tree_02, jacaranda_tree, shrub_01, shrub_02, shrub_04, grass_medium_01, grass_medium_02, fern_02, rock_moss_set_01, gothic_statue, boulder_01 and moss_01, with the textures aerial_grass_rock, forrest_ground_01, castle_brick_07 and plastered_stone_wall. The sky is Blender's built-in Nishita sky. The ruined gate is simple in-house geometry.
- HDRI hdri/kloofendal_48d_partly_cloudy_puresky_2k.hdr: Poly Haven, CC0. Used for image-based lighting on the character.
- Made in-house: tex3/engraved_steel_* (metal_plate_02 recoloured, with procedural engraving), tex3/strands.png (beard strands), the carved dais engraving, the procedural skin pore normal map, the night sky, the light shafts and the filigree frame SVGs in create.css.
- MPFB 2 (CC0): hair proxies short01, short02, short04, long01, ponytail01, bob01, bob02, braid01 and afro01, used on the procedural MPFB characters.
- Voice preview: the device's own speech synthesis (Web Speech API). No voice files are shipped and no voices are cloned. Security has not reviewed this.

## Class props (b4-chars)
- models/props/wooden_axe_02.glb, hatchet.glb: Poly Haven (polyhaven.com), CC0. Re-encoded KTX2 + meshopt.
- Class bow and mage staff: built in code in charstage.js (in-house).

## Meshy heroes (b4-chars)
- models/hero/human_f.glb: generated on SlimeTrail's Meshy account via API, task 01a26ca2-6924-72ae-b1d4-86517d0f4a8b (meshy-7.5, remeshed ~100k tris), re-encoded KTX2 + meshopt. License: Meshy terms of service (not independently checked).
- models/hero/orc_m.glb: generated on SlimeTrail's Meshy account via API, task 01a26ca2-c0d4-7017-aee6-78a271b96626 (meshy-7.5, remeshed ~100k tris), re-encoded KTX2 + meshopt. License: Meshy terms of service (not independently checked).
- models/hero/orc_f.glb: generated on SlimeTrail's Meshy account via API, task 01a26ca2-d215-75bd-8b8f-9100560500f1 (meshy-7.5, remeshed ~100k tris), re-encoded KTX2 + meshopt. License: Meshy terms of service (not independently checked).
- models/hero/dragon_f.glb: generated on SlimeTrail's Meshy account via API, task 01a26ca3-1748-71a0-9e2f-983e1a0aebad (meshy-7.5, remeshed ~100k tris), re-encoded KTX2 + meshopt. License: Meshy terms of service (not independently checked).
- models/hero/dwarf_m.glb: generated on SlimeTrail's Meshy account via API, task 01a26ca2-7a0f-7403-ab62-f2d9b2c73687 (meshy-7.5, remeshed ~100k tris), re-encoded KTX2 + meshopt. License: Meshy terms of service (not independently checked).
- models/hero/dwarf_f.glb: generated on SlimeTrail's Meshy account via API, task 01a26ca2-8aad-7585-8bd3-210f916331e7 (meshy-7.5, remeshed ~100k tris), re-encoded KTX2 + meshopt. License: Meshy terms of service (not independently checked).
- models/hero/elf_m.glb: generated on SlimeTrail's Meshy account via API, task 01a26ca2-9c8f-75e5-8605-ebe69a50c960 (meshy-7.5, remeshed ~100k tris), re-encoded KTX2 + meshopt. License: Meshy terms of service (not independently checked).
- models/hero/elf_f.glb: generated on SlimeTrail's Meshy account via API, task 01a26ca2-aef8-73a4-91f7-334c9d04a450 (meshy-7.5, remeshed ~100k tris), re-encoded KTX2 + meshopt. License: Meshy terms of service (not independently checked).
- models/hero/tiefling_m.glb: generated on SlimeTrail's Meshy account via API, task 01a26ca2-e655-7117-931b-26bb4e410f7d (meshy-7.5, remeshed ~100k tris), re-encoded KTX2 + meshopt. License: Meshy terms of service (not independently checked).
- models/hero/tiefling_f.glb: generated on SlimeTrail's Meshy account via API, task 01a26ca2-f737-7411-9f69-1d0a2f90776c (meshy-7.5, remeshed ~100k tris), re-encoded KTX2 + meshopt. License: Meshy terms of service (not independently checked).
- models/hero/dragon_m.glb: generated on SlimeTrail's Meshy account via API, task 01a26ca3-06f6-7129-881b-d200e66b338c (meshy-7.5, remeshed ~100k tris), re-encoded KTX2 + meshopt. License: Meshy terms of service (not independently checked).
