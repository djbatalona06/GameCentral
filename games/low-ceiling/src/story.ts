// All the words the player reads, apart from the short hints and letters that live in the maps.
export interface Mission { name: string; place: string; brief: string[]; start: string; on: Record<string, string>; exit: string; after: string }

export const MISSIONS: Record<string, Mission> = {
  m0: {
    name: "First Rain", place: "Ferry Street",
    brief: ["Wren Okafor-Lind carries parcels across the roofs of Sound City, where half the streets are under water and the ferries are full.", "Moss, an old ferry pilot, has one more job tonight. A parcel is waiting at the bus shelter. Nobody has said why Tidewright guards are looking for it."],
    start: "Easy one tonight. Follow the arrow and stay off the main road.",
    on: { parcel: "Got it? Good. That parcel is heavier than paper should be. Bring it to me." },
    exit: "The pipe by the corner gets you to my roof.",
    after: "Inside the parcel is a page of numbers: water levels, street by street, for floods that have not happened yet.",
  },
  m1: {
    name: "Dry Goods", place: "Depot 4",
    brief: ["Tidewright runs the pumps that keep Sound City dry. The page Wren carried shows floods with dates next to them. Next week's dates.", "The full ledger is in Depot 4. If the page is real, somebody is choosing which streets go under."],
    start: "Front gate is watched. You have never needed a front gate.",
    on: { ledger: "Read me the last line. Harbor Flats, Thursday. That is four thousand people, Wren." },
    exit: "Out the way you came, or any way that works.",
    after: "The ledger is real. Every flood lands on a street where people refused to sell their homes.",
  },
  m2: {
    name: "Overhead Lines", place: "Line 7 yard",
    brief: ["One ledger will be called a fake. The Understory, the city's courier network, needs Tidewright's own voice saying it.", "Three relays carry the company's radio through the old monorail yard. Tap all three and we hear everything."],
    start: "Three taps, any order. Watch the roofs. They have started posting spotters.",
    on: { tapA: "Line 7 is singing.", tapB: "That one is the guards' own channel. They are bored. Good.", tapC: "Yard relay is ours." },
    exit: "All three are live. Come home before somebody counts the wires.",
    after: "The first clear voice on the line is Director Vane's: \"Open the Harbor Flats gate on Thursday. Nobody blames a storm.\"",
  },
  m3: {
    name: "Glass Garden", place: "The Arboretum",
    brief: ["Harbor Flats feeds itself from seeds bred to grow in salt water. Tidewright bought the only copy and locked it on a roof, so the Flats would have to leave.", "Take the seed drive, then load it into the public Seed Library, where it can't be bought back."],
    start: "Drones tonight. They do not care which roof you are on. Move when the light moves.",
    on: { seeds: "That little drive feeds nine streets. Do not drop it in a puddle.", plant: "It is copying to every library on the coast. They can't un-plant that." },
    exit: "Beautiful. Now walk away like it was nothing.",
    after: "By morning the seeds are in forty libraries. By noon, Tidewright has put its auditors on the street.",
  },
  m4: {
    name: "Spillway", place: "Pump Station 9",
    brief: ["It is Wednesday. If the three basins at Pump Station 9 are open, tomorrow's water has somewhere to go that isn't Harbor Flats.", "Open the valves, then copy the flood schedule from the control room. It has Vane's name on every page."],
    start: "It will pour all night. That is their plan, but it hides you too.",
    on: { valveA: "First basin is filling. Listen to that.", valveB: "Second one. The river is moving off the Flats.", valveC: "All that water, going where nobody lives.", log: "Signed, every page. Vane, Vane, Vane." },
    exit: "Basins are open and we have the schedule. Go.",
    after: "Thursday comes and Harbor Flats stays dry. Vane goes on the news and calls it luck.",
  },
  m5: {
    name: "Low Ceiling", place: "Tidewright Tower",
    brief: ["Vane is moving the schedule up. The only thing that stops it is the whole city hearing it at once.", "His pass unlocks the mast on the tower roof. Put him to sleep, take it, and climb into the cloud."],
    start: "Last one. When the cloud comes down on those roofs, nobody up there can see past their own hands. You can.",
    on: { vane: "He will wake up with a headache and a lot of questions. The mast, Wren. Up.", mast: "I can hear it. It's coming out of every window on the street. It's his own voice." },
    exit: "Come down now. There is a ferry with your name on it.",
    after: "Every radio in Sound City plays the schedule, dates and all. By morning there are ten thousand people outside the tower, and it has stopped raining.",
  },
};

/** Shown the first time each thing happens in a fight. {HIT} and {GUARD} become the right button names. */
export const TEACH = {
  windup: "A ring is closing on you. Tap {GUARD} just before it shuts.",
  heavy: "A spiky ring can't be blocked. Push the stick any way and tap {GUARD} to dodge.",
  open: "They're off balance! Tap {HIT} to finish it.",
  chain: "Quick, tap {HIT} again: the next guard is wide open.",
  trap: "Something hard, high or wet is right behind them. Tap {USE} to shove.",
  block: "Auditors shield themselves from jabs. Keep {HIT} held for a sweep, or block their blow first.",
  read: "They've seen that move. Mix it up: hold {HIT}, or tap it while running.",
  hang: "Hanging on. Push toward the wall to climb up, away to drop, or tap {GUARD} to leap.",
};

export const CITY = {
  start: "The whole city is yours. A gold ring starts the next story. Three dots mean trouble worth a look.",
  wanted: "That's done it, they're all looking. Get out of sight and stay there.",
  clear: "They've stopped looking. Walk like you live here.",
  busker: "The busker strikes up and a crowd gathers. Stand in it.",
  dockhand: "The docker steps in. Finish it!",
  runner: "The kid's off, and they're chasing the wrong coat.",
  locked: "That one comes later. Follow the gold arrow first.",
};
export const JOB: Record<string, string> = {
  listen: "Listen in: between the rings", watch: "Look through the telescope", read: "Pick it up", question: "Question the auditor",
  brawl: "Help out", follow: "Follow them, not too close", dash: "Step into the ring to race",
};

export const SAID = {
  huh: ["Somebody heard that. Stay still.", "Careful. They're curious."],
  alert: ["They've seen you! Break the line, get high, get gone.", "Run! Corners are your friend."],
  lost: ["Lost them. Breathe.", "They've given up. Nicely done."],
  downpour: "Here it comes. Cloud's down on the high roofs, and rain covers your steps.",
  drizzle: "It's easing off. They can hear you again.",
};
