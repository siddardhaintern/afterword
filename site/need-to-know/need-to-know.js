// Need to Know: decide once which facts each recipient may have, then enforce it.
// MIT licence. No dependencies. Works in browsers and Node.

/**
 * @param {Object<string,string>} fields  Every fact you hold: {key: "Readable name"}.
 * @param {Object<string,string[]>} allow  The keys each recipient may have.
 */
export function needToKnow({ fields, allow }) {
  for (const [who, keys] of Object.entries(allow)) {
    for (const key of keys) if (!Object.hasOwn(fields, key)) throw new Error(`${who} is allowed an unknown field: ${key}`);
  }
  const learns = (who) => {
    if (!Object.hasOwn(allow, who)) throw new Error(`No disclosure rule for: ${who}`);
    return [...allow[who]];
  };
  const withheld = (who) => {
    const allowed = new Set(learns(who));
    return Object.keys(fields).filter((key) => !allowed.has(key));
  };
  /** Copy only the permitted facts. Unknown and unlisted ones are dropped. */
  const share = (who, record) => Object.fromEntries(learns(who).filter((key) => record[key]).map((key) => [key, record[key]]));
  return {
    learns,
    withheld,
    share,
    /**
     * Check finished text, such as an AI's draft, before it goes out.
     * Returns the withheld keys whose exact value appears in it. Rewording is not detected.
     */
    leaks(who, text, record) {
      const plain = (v) => String(v).toLowerCase().replace(/\s+/g, " ").trim();
      const words = ` ${plain(text).replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")} `;
      const permitted = new Set(Object.values(share(who, record)).map(plain));
      return withheld(who).filter((key) => [record[key]].flat().some((value) => {
        if (!value || permitted.has(plain(value))) return false;
        const wanted = plain(value).replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
        return wanted.length > 1 && words.includes(` ${wanted} `);
      }));
    },
  };
}
