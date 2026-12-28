// The runtime names its tools in the waiting line, such as "Website Get Case finished".
// These are the same moments in words a family understands.
const WORDS = [
  [/Sahyadri Bank Desk/i, "Asking Sahyadri Bank's assistant…"],
  [/Deepam Life Desk/i, "Asking Deepam Life's assistant…"],
  [/Nila Mobile Desk/i, "Asking Nila Mobile's assistant…"],
  [/Asli Ya Nakli/i, "Asking the scam checker, Asli ya Nakli…"],
  [/Money Finder|Website (Get Statement|Check Bank|Explain Statement)/i, "Checking the statement and the rules…"],
  [/Website Release Letter/i, "Waiting for your decision…"],
  [/Letter Desk|Website Open Draft|Website Who Learns/i, "Looking at the letters…"],
  [/Sequence Keeper|Website (Get Plan|Check Step|Mark Step|Record Papers)/i, "Checking the safe order…"],
  [/Website Papers/i, "Looking up the papers…"],
  [/Website (Get Case|Add Organisation|Update Organisation|Set Date)/i, "Going through your list…"],
  [/Website Get Bereavement/i, "Reading our rules…"],
  [/(finished|is working|Render Cruse).*…$/i, "Writing the answer…"],
];

export function plainStatus(text) {
  return WORDS.find(([pattern]) => pattern.test(text))?.[1] ?? text;
}

/** Keep the waiting line in plain words inside one chat. */
export function watchStatus(chat) {
  const tidy = () => {
    for (const line of chat.querySelectorAll(".ns-turn-status-text")) {
      const plain = plainStatus(line.textContent);
      if (plain !== line.textContent) line.textContent = plain;
    }
  };
  new MutationObserver(tidy).observe(chat, { childList: true, subtree: true, characterData: true });
}
