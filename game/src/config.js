// Static data for Cinder Coast Circuit: the circuits, the cars and the
// rivals. No logic lives here, only numbers and names.

/** The world the tracks are drawn in (pixels). */
export const WORLD = { width: 2400, height: 1600 };

/** Laps in every race. */
export const LAPS = 3;

/** Default asphalt width; each circuit may narrow it. */
export const TRACK_WIDTH = 150;

/**
 * The three circuits. `points` are the control points of a closed loop; the
 * track module smooths them into a centreline. Each shape is meant to be
 * recognisable at a glance: an oval with a kink, a loop with two hairpins,
 * and a serpentine of S-curves.
 */
export const CIRCUITS = [
  {
    id: 'ember',
    name: 'Ember Oval',
    blurb: 'Fast oval with one nasty kink',
    width: 150,
    points: [
      [500, 350], [1200, 300], [1900, 350], [2100, 800], [1950, 1250],
      [1400, 1300], [1000, 1150], [700, 1300], [350, 1250], [250, 800],
    ],
  },
  {
    id: 'harbour',
    name: 'Harbour Hairpins',
    blurb: 'Brake early or kiss the wall',
    width: 140,
    points: [
      [400, 500], [1000, 350], [1700, 400], [2050, 700], [1900, 1000],
      [1400, 1050], [1300, 1300], [900, 1250], [600, 1000], [650, 700],
      [350, 750],
    ],
  },
  {
    id: 'dune',
    name: 'Dune Switchbacks',
    blurb: 'S-curves all the way home',
    width: 140,
    points: [
      [400, 400], [900, 350], [1400, 450], [1900, 400], [2100, 800],
      [1800, 1100], [1300, 1000], [900, 1200], [500, 1100], [300, 800],
    ],
  },
];

/**
 * The three cars. topSpeed is world units per second, accel is units per
 * second squared, grip scales how fast sideways slide is killed, launch
 * scales acceleration off the line.
 */
export const CARS = [
  {
    id: 'comet', name: 'Comet', color: '#e8483f',
    topSpeed: 560, accel: 430, grip: 1.0, launch: 1.0,
    blurb: 'Balanced all-rounder',
  },
  {
    id: 'falcon', name: 'Falcon GT', color: '#2f7fe0',
    topSpeed: 625, accel: 400, grip: 0.86, launch: 0.95,
    blurb: 'Fast in a straight line, loose in corners',
  },
  {
    id: 'badger', name: 'Badger', color: '#e8a13a',
    topSpeed: 515, accel: 490, grip: 1.16, launch: 1.18,
    blurb: 'Grippy, launches like a rocket',
  },
];

/** The three rivals: which car they drive, how fast they are, how late they brake. */
export const RIVALS = [
  { name: 'Mira', car: 'comet', skill: 0.93, nerve: 0.75, offset: 26 },
  { name: 'Kito', car: 'falcon', skill: 0.89, nerve: 0.9, offset: -30 },
  { name: 'Sable', car: 'badger', skill: 0.96, nerve: 0.6, offset: 8 },
];
