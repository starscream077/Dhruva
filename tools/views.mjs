// What the test pictures show: for each place, a camera (x, y, z, looking at x, y, z) and, if it matters, the moment.
// The moments are explained at `pretend` in each place's file.
export const VIEWS = {
  camp: {
    arrive: [-.1, 1.65, 13.2, -.2, 1.4, -4],
    stream: [2.6, 1.6, -1.6, -3.5, .1, -8],
    deer: [.7, .85, -3.4, -.5, .7, -11.2, 'deer'],
    fire: [-1.9, 1.5, 5.6, 1.5, .7, .6, 'dusk'],
    night: [-3.6, 1.6, 3.4, 3.5, .8, 2.2, 'night'],
    hut: [2.0, 1.55, 1.2, 5.3, 1.0, 2.5, 'night'],
  },
  temple: {
    arrive: [.3, 1.7, 16.6, 0, 3, 0],
    steps: [-1.4, 1.7, 8.2, .4, 2.7, 0],
    lamp: [.95, 2.8, 1.7, -.1, 2.35, -.6],
    floor: [.6, 1.7, 12.2, .1, 0, 9.5],
  },
};
