// Cinder Coast Circuit — configuration: the three circuits, the three cars,
// and the numbers that tune the race. Everything here is original work.
// World units are pixels on a 2600 x 1700 map; the camera follows the player.

export const WORLD = { width: 2600, height: 1700 };

// A circuit is a closed loop of control points. The track builder smooths
// them into a dense centreline, so each circuit has a shape you can remember:
// an oval with a kink, a harbour loop with two hairpins, a dune run of S-bends.
export const TRACKS = [
  {
    id: 'ember-oval',
    name: 'Ember Oval',
    tagline: 'Fast, wide, one nasty kink',
    width: 150,
    laps: 3,
    // Rounded rectangle with a kink on the back straight: easy to learn,
    // hard to take flat out.
    points: [
      [420, 380], [900, 300], [1500, 300], [2050, 340], [2280, 520],
      [2300, 900], [2180, 1180], [1980, 1300], [1500, 1420], [1300, 1330],
      [1080, 1400], [700, 1380], [380, 1180], [330, 800], [350, 560],
    ],
  },
  {
    id: 'harbour-hairpins',
    name: 'Harbour Hairpins',
    tagline: 'Brake early or kiss the wall',
    width: 138,
    laps: 3,
    points: [
      [500, 420], [1100, 330], [1700, 380], [2150, 480], [2280, 700],
      [2100, 900], [1750, 820], [1500, 980], [1650, 1250], [1300, 1420],
      [900, 1320], [760, 1080], [480, 1150], [330, 900], [360, 620],
    ],
  },
  {
    id: 'dune-switchbacks',
    name: 'Dune Switchbacks',
    tagline: 'S-curves all the way home',
    width: 142,
    laps: 3,
    points: [
      [450, 500], [850, 340], [1250, 480], [1600, 330], [2050, 420],
      [2290, 640], [2050, 900], [2250, 1150], [1900, 1400], [1450, 1280],
      [1150, 1450], [750, 1350], [500, 1150], [700, 900], [380, 760],
    ],
  },
];

// The three cars play differently on purpose: top speed, launch and grip
// are traded against each other, so no car wins on every circuit.
export const CARS = [
  {
    id: 'comet',
    name: 'Comet',
    paint: '#ffcf3d',
    trim: '#1c2733',
    shape: 'coupe',
    topSpeed: 560,
    accel: 330,
    brake: 620,
    grip: 3.4,
    steer: 2.55,
    blurb: 'Balanced all-rounder',
  },
  {
    id: 'falcon',
    name: 'Falcon GT',
    paint: '#e5484d',
    trim: '#f5f0e6',
    shape: 'wedge',
    topSpeed: 640,
    accel: 285,
    brake: 580,
    grip: 2.9,
    steer: 2.35,
    blurb: 'Fastest on the straights, loose in corners',
  },
  {
    id: 'badger',
    name: 'Badger',
    paint: '#3fa66a',
    trim: '#12291c',
    shape: 'hatch',
    topSpeed: 500,
    accel: 410,
    brake: 700,
    grip: 4.1,
    steer: 2.85,
    blurb: 'Grips and launches, tops out early',
  },
];

// The rival field: three drivers with their own cars and temperaments.
export const RIVALS = [
  { name: 'Mira', car: 1, skill: 0.97, nerve: 0.92, paint: '#e5484d' },
  { name: 'Kito', car: 2, skill: 0.94, nerve: 0.98, paint: '#3fa66a' },
  { name: 'Sable', car: 0, skill: 0.90, nerve: 0.85, paint: '#7a5cff' },
];

export const RACE = {
  laps: 3,
  countdownSeconds: 3,
  // Display scale: world pixels per second -> shown km/h.
  kmhPerPps: 0.62,
  // How far off the centreline a car may stray before the wall pushes back.
  wallMargin: 16,
  // Off-track drag: grass and gravel bleed speed fast.
  offTrackDrag: 1.9,
  onTrackDrag: 0.22,
  // Rubber-band window, in metres of track progress, that keeps the pack close.
  rubberBand: 420,
};

export const COLOURS = {
  grassLight: '#5d8a4a',
  grassDark: '#547e43',
  sand: '#c9a86a',
  asphalt: '#3a3f46',
  asphaltEdge: '#2c3036',
  kerbRed: '#d8443c',
  kerbWhite: '#f2ede2',
  lineWhite: '#e8e6df',
  lineYellow: '#e8c33c',
  water: '#3d7ea6',
  hudPanel: 'rgba(12, 16, 22, 0.72)',
  hudText: '#f5f2e8',
  hudAccent: '#ffcf3d',
};
