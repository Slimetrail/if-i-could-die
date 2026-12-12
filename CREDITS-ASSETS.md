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
