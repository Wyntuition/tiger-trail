# Studio: how the look is made

The game's models and pictures in `js/assets/` are made here, by code. Python needs `bpy` (Blender 5.3), numpy, scipy, scikit-image
and pillow. The last step of a model needs the npm package `meshoptimizer`.

1. `python3 sculpt.py`, then `skin.py`, then `rig.py`: the tiger's body, its flat map, and its bones.
2. `./coats.sh`: paints the four coats and the fur map, and packs `js/assets/tiger-mesh.js`. Then `node steps.mjs`: the same skin
   with fewer triangles, for hair, shadows and tigers that are far away.
3. `python3 cards.py`: renders the fern, palm, grass and flowers in Blender.
4. `node trees.mjs <folder with three and @dgreenheck/ez-tree>`: grows the trees. Then `node fewer.mjs`: their wood with fewer
   triangles, for trees that are far away.
5. `python3 pictures.py <x-aframe-enviropacks asset folder> <ez-tree pictures folder>`: cuts the photo textures to size.

## Sources

| What | From | Licence |
|---|---|---|
| Tiger body, coats, fur, fern, palm, grass, flowers | made here | ours |
| Ground, rock, bark, snow photos | Poly Haven (aerial_grass_rock, forrest_ground_03, mossy_rock, sandstone_cracks, bark_brown_02) and ambientCG (Snow003) | CC0 |
| Tree shapes, leaf photos, birch bark | [ez-tree](https://github.com/dgreenheck/ez-tree) 1.1.0, Daniel Greenheck | MIT, text in `EZ-TREE-LICENSE` |
