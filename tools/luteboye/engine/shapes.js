// shapes.js
export const SHAPES = [
  { name: "Steps up", moves: [1], path: [-2, -1, 0, -1], two: ["x---x---", "x---x-x-"], three: ["x---x---x---", "x---x-x-x---"] },
  { name: "Steps down", moves: [-1], path: [3, 2, 3, 2], two: ["x---x---", "x---x-x-"], three: ["x---x---x---", "x-------x-x-"] },
  { name: "Arch", moves: [1, 1, 1, -1, -1, -1], path: [-1, 0, 1, 0], two: ["x---x-x-", "x---x---"], three: ["x---x-x-x---", "x---x---x---"] },
  { name: "Valley", moves: [-1, -1, -1, 1, 1, 1], path: [3, 2, 1, 2], two: ["x---x-x-", "x---x---"], three: ["x---x-x-x---", "x---x---x---"] },
  { name: "Waves", moves: [1, 1, -1, -1], path: [0, 1, 2, 0], two: ["x-x-x-x-", "x-------"], three: ["x-x-x-x-x---", "x-----------"] },
  { name: "Echo", moves: [0, 0, 1, 0, -1], path: [0, 2, 1, 0], two: ["x-x-x---", "x---x---"], three: ["x-x-x---x---", "x---x-------"] },
  { name: "Rocking", moves: [2, -2], path: [0, 1, 0, -1], two: ["x-----x-", "x---x---"], three: ["x-------x---", "x---x---x---"] },
  { name: "Leaps", moves: [4, -1, -1, -1], path: [-1, 0, 1, 0], two: ["x-------", "x---x-x-"], three: ["x-------x---", "x---x-x-x---"] },
  { name: "Climbing pairs", moves: [2, -1], path: [-2, -1, 0, -1], two: ["x-x-x-x-", "x---x---"], three: ["x-x-x-x-x---", "x-------x---"] },
  { name: "Falling pairs", moves: [-2, 1], path: [4, 3, 4, 2], two: ["x-x-x-x-", "x---x---"], three: ["x-x-x-x-x---", "x-------x---"] },
  { name: "Low note", moves: [3, -3, 4, -4, 2, -2], path: [-1, -1, -2, -1], two: ["x-x-x-x-", "x-x-x---"], three: ["x-x-x-x-x-x-", "x-x-x-x-x---"] },
  { name: "Late", moves: [1, 1, -2, 1, -1], path: [1, 0, 2, 0], two: ["..x-x-x-", "x---x---"], three: ["....x-x-x---", "x-------x---"] },
  { name: "Long notes", moves: [2, -1, -1], path: [0, 1, 2, 1], two: ["x-------", "x-------"], three: ["x-----------", "x-------x---"] },
];

const ENDS = { two: "x-----..", three: "x-------...." };

export function shapeRhythm(shape, meter) {
  const fit = (cell) => (meter.unit === 8 ? [...cell].filter((_, i) => i % 2 === 0).join("") : cell);
  return [0, 1, 2, 3].map((bar) =>
    meter.groups.map((size, i) => {
      const kind = size === 3 ? "three" : "two";
      if (bar === 3 && i === meter.groups.length - 1) return fit(ENDS[kind]);
      return fit(shape[kind][(i + (bar === 1 ? 1 : 0)) % 2]);
    }).join(""),
  );
}
