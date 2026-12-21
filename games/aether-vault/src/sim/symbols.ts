// Every symbol that can sit on a reel. "Family" is what has to match to make a line,
// so a Greatsword lines up with ordinary Swords.

export type Family = "sword" | "shield" | "mana" | "skull" | "star" | "coin" | "heart";
export type Sym = "sword" | "greatsword" | "shield" | "tower" | "mana" | "prism" | "skull" | "hex" | "star" | "coin" | "heart";

/** `value` is what one symbol gives just for being visible when you strike. */
export const SYMBOLS: Record<Sym, { name: string; family: Family; value: number; about: string }> = {
  sword: { name: "Sword", family: "sword", value: 2, about: "2 damage" },
  greatsword: { name: "Greatsword", family: "sword", value: 5, about: "5 damage, lines up with Swords" },
  shield: { name: "Shield", family: "shield", value: 2, about: "2 block" },
  tower: { name: "Tower shield", family: "shield", value: 5, about: "5 block, lines up with Shields" },
  mana: { name: "Mana", family: "mana", value: 1, about: "1 mana" },
  prism: { name: "Prism", family: "mana", value: 3, about: "3 mana, lines up with Mana" },
  skull: { name: "Skull", family: "skull", value: 2, about: "Hurts you for 2" },
  hex: { name: "Hex", family: "skull", value: 2, about: "A Skull that leaves after this fight" },
  star: { name: "Aether star", family: "star", value: 1, about: "Completes any line except Skulls. Three stars is the jackpot" },
  coin: { name: "Coin", family: "coin", value: 2, about: "2 gold into the prize" },
  heart: { name: "Heart", family: "heart", value: 1, about: "Heals 1" },
};

/** What a line of three adds. With several lines at once, every line is multiplied by the line count. */
export const LINE_BONUS: Record<Family, number> = { sword: 8, shield: 8, mana: 5, skull: 6, star: 40, coin: 12, heart: 8 };
export const JACKPOT_HEAL = 10;

export const START_STRIPS: Sym[][] = [
  ["sword", "shield", "mana", "sword", "skull", "shield", "star", "sword", "mana", "shield"],
  ["shield", "sword", "mana", "shield", "sword", "star", "shield", "mana", "sword", "skull"],
  ["mana", "sword", "shield", "star", "sword", "shield", "skull", "mana", "shield", "sword"],
];

export const DRAFTABLE: Sym[] = ["greatsword", "tower", "prism", "star", "coin", "heart"];
