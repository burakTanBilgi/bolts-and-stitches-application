/* The concept pictures that slide on a screen at station 1 (Tan, 28 Dec: the concept art made so far, much of it, with
   three tags). They are the game's own concept drawings (art/concepts in the game's repository), each whole, fitted to
   the screen on its dark ground, nothing added (tools/concepts.py, the same list in the same order).
     used     the game holds this picture, or was built from it, and still looks like it
     changed  "used but changed later" (Tan's tag): the game was built from it, then that part was redrawn or recoloured
     no       not used
   Each tag was checked against the game's own pictures and their history, not remembered. */
export type Tag = 'used' | 'changed' | 'no';
export const tagWords: Record<Tag, string> = { used: 'used', changed: 'used but changed later', no: 'not used' };

const list: [Tag, string][] = [
  ['no', 'Painted orange robot lying on a stretcher, chest hatch open, gears and wires inside.'],                    // patients-v1/robot-belly.png
  ['used', 'Four hand tools: flat screwdriver, cross screwdriver, hacksaw and a green cutter.'],                     // tools-v2/sheet_a_hf.png
  ['changed', "The first loading picture: the game's name on a red and cream ribbon. Today a drain grate loads."],   // old_boot_splash_v024.png
  ['no', 'Style test: the rat and the bin as clay stop-motion puppets.'],                                            // styles-v1/clay-puppets.png
  ['used', 'Style test in flat angular shapes: the rat with goggles beside the green bin.'],                         // styles-v2/lineless.png
  ['changed', "The rat's first colours: orange ears and a lime scarf. Both were recoloured later."],                 // rat_original/rat_idle.png
  ['no', 'Print-style toy robot showing a battery, pump, tape reels and fan inside.'],                               // patients-v2/robot-print.png
  ['used', "Menu office from above: title banner, red toolbox, the rat's stall, desk with clipboard."],              // office-v2/tall_2.png
  ['changed', 'The first menu: an office desk with a notebook of patients, a bell, a mug and a red toolbox.'],        // menu-v1/sketch3.png
  ['no', 'Early rat character in a trench coat, selling bolts and nuts from its lining.'],                           // characters-v1/rat-coat.png
  ['used', "Shop page: the rat's stall in a sewer, an item card, tools, bottle caps."],                              // shop/shop_c.png
  ['changed', 'The operating lamp in its first colours, tan with orange joints. It was recoloured to the room.'],     // lamp-v1/a.png
  ['no', 'Steel operating table seen from above, with pipe rails and a hazard stripe.'],                             // table-v1/c.png
  ['used', 'The green bin in four poses: shut, tongue out, chewing, lifted by hand.'],                               // styles-v4/bin-poses.png
  ['changed', 'Battery models in yellow housings: potatoes, bananas, a wind-up timer. Parts lost their housings later.'],   // components-v5/battery-models-2.png
  ['no', 'Painted green alien patient with its belly unzipped, bright organs inside.'],                              // patients-v1/alien-belly.png
  ['used', 'The renewer: a purple machine with a green light, four slots and a yellow slider.'],                     // room-v1/renewer_hf.png
  ['no', 'Style test: the rat and the bin scribbled in neon zine colours.'],                                         // styles-v1/zine.png
  ['used', "The rat's hole, gnawed through the table top, sewer bricks below."],                                     // table-hole/table_hole_B_gnawed.png
  ['no', 'Early bin character on wheels, with knife, fork and a checked napkin.'],                                   // characters-v1/bin-diner.png
  ['used', 'Coffee mug seen from above, stirred with a bolt.'],                                                      // menu-v1/mug_hf.png
  ['no', 'Style test: the rat and the bin as pixel art.'],                                                           // styles-v2/pixel.png
  ['used', 'The paper after a patient: "Discharged!" in green, "Malpractice!" in black, a Polaroid, stamps.'],       // done-v1/examples3.png
  ['no', 'Realistic rusty robot lying open, wires and pipes inside.'],                                               // patients-v3/robot-layers.png
  ['used', "Empty comic bursts in yellow, blue, green, red and steel, for the game's comic words."],                 // comic-words/b_1.png
  ['no', 'Style test: the rat and the bin as 1930s rubber-hose cartoons.'],                                          // styles-v1/rubber-hose.png
  ['used', 'The service sheet as a blueprint, two examples: Toaster Dave and Old Clanky.'],                          // sheet-v1/examples.png
  ['no', 'Early rat character with a colander for a helmet, climbing out of a wall.'],                               // characters-v2/rat-colander.png
  ['used', 'Buttons: a red Done button with a tick, a bolted settings plate, a slot, two lamps.'],                   // buttons-v1/sheet_hf.png
  ['no', 'Ink sketch of the kung fu rat with a red headband, one of six tries.'],                                    // clinic-sketches/kungfu_C_paper.png
  ['used', 'The kung fu rat as a red brush seal in a circle, the one picked for the clinic page.'],                  // clinic-sketches/kungfu_E_paper.png
  ['no', 'Style test: the rat and the bin as cut paper.'],                                                           // styles-v2/paper.png
  ['used', 'Logbook page mock-up: gold title on leather, career accuracy 78%, past emergency rooms.'],               // logbook-r3/A_page.png
  ['no', 'Robot eyes as realistic glass lenses, bulbs and gauges. They were redrawn flat.'],                         // face-kit-v1/eyes.png
  ['used', 'Robot mouths in grey steel: grilles, vents, a slot, teeth, a handle.'],                                  // face-kit-v1/mouths.png
  ['no', 'Robot parts drawn as organs: a brain, a heart, lungs, guts of gears.'],                                    // components-v2/parts-organs.png
  ['used', 'The belt button: three tools hanging from a belt, on stitched leather.'],                                // belt-button/belt_button_E.png
  ['no', 'The first menu sketch: a doctor\'s desk, with "Second Opinion" on its name plate.'],                       // menu-v1/sketch.png
  ['used', 'Bottle caps from every side: the money of the game.'],                                                   // caps/both.png
  ['used', 'Three shop tools: the fast driver, the pop driver and a can of DW-04 spray.'],                           // shop-tools/hf_b.png
];

export const concepts: { src: string; alt: string; tag: Tag }[] = list.map(([tag, words], i) => (
  { src: `/img/concept_${String(i + 1).padStart(2, '0')}.webp`, tag, alt: `${words} (${tagWords[tag]})` }
));
