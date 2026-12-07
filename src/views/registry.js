// Story structure: one entry per page. The navbar, page headers and prev/next links read from here.
export const ACTS = [
  { key: "context", label: "Context", blurb: "A real guessing game" },
  { key: "mechanism", label: "Mechanism", blurb: "Build the sound, carry it, bury it, reveal it" },
  { key: "evidence", label: "Evidence", blurb: "Make the call, measure it, find where it breaks" },
];

export const VIEWS = [
  { n: 1, path: "/drone-or-not", short: "Drone or not?", title: "Drone or not? Listen and guess", act: "context", badges: ["real"] },
  { n: 2, path: "/spin-to-sing", short: "Spin to sing", title: "Spin to sing: where the tone comes from", act: "mechanism", badges: ["sim"] },
  { n: 3, path: "/how-far-how-high", short: "How far, how high?", title: "How far, how high? Sound on its way to you", act: "mechanism", badges: ["sim"] },
  { n: 4, path: "/coming-and-going", short: "Coming & going", title: "Coming and going: why the pitch slides", act: "mechanism", badges: ["sim"] },
  { n: 5, path: "/noisy-world", short: "A noisy world", title: "A noisy world: burying the drone", act: "mechanism", badges: ["sim", "realbg"] },
  { n: 6, path: "/seeing-sound", short: "Seeing sound", title: "Seeing sound: the hidden stripes", act: "mechanism", badges: ["sim"] },
  { n: 7, path: "/pull-it-out", short: "Pull it out", title: "Pull it out: band-pass vs. harmonic comb", act: "mechanism", badges: ["sim"] },
  { n: 8, path: "/making-the-call", short: "Making the call", title: "Making the call: score, threshold, verdict", act: "evidence", badges: ["sim", "real"] },
  { n: 9, path: "/how-sure", short: "How sure are we?", title: "How sure are we? Error rates on real clips", act: "evidence", badges: ["real"] },
  { n: 10, path: "/where-it-breaks", short: "Where it breaks", title: "Where it breaks, and what this story does not show", act: "evidence", badges: ["sim", "real"] },
];

export const QUESTION = "How can a microphone hear a drone you can't see, and when does it fail?";

export const viewByN = (n) => VIEWS.find((v) => v.n === n);
