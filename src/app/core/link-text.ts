export interface TextPiece {
  readonly text: string;
  /** Set when the piece is a web address. */
  readonly link?: string;
}

// After an address these belong to the sentence, not to the address.
const TRAILING_PUNCTUATION = /[.,;:!?)\]}'"]+$/;

/** Cuts a message into plain text and web addresses. The pieces joined give exactly the message. */
export class LinkText {
  public static split(text: string): TextPiece[] {
    const pieces: TextPiece[] = [];
    const addPlain = (plain: string): void => {
      const last = pieces.at(-1);
      if (last !== undefined && last.link === undefined) pieces[pieces.length - 1] = { text: last.text + plain };
      else if (plain !== '') pieces.push({ text: plain });
    };
    // The white space is captured, so it stays in the result.
    for (const word of text.split(/(\s+)/)) {
      const trailing = TRAILING_PUNCTUATION.exec(word)?.[0] ?? '';
      const address = word.slice(0, word.length - trailing.length);
      const link = LinkText.linkOf(address);
      if (link === undefined) {
        addPlain(word);
      } else {
        pieces.push({ text: address, link });
        addPlain(trailing);
      }
    }
    return pieces;
  }

  private static linkOf(word: string): string | undefined {
    if (!word.startsWith('https://') && !word.startsWith('http://')) return undefined;
    return URL.canParse(word) ? new URL(word).href : undefined;
  }
}
