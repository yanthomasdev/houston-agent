import { useEffect, useState } from "react";
import { randomBetween, randomItem } from "../random.js";

export type HoustonFacePreset = {
  eye: string;
  mouth: string;
};

type HoustonSpeech = {
  spokenMessage: string;
  face: HoustonFacePreset;
};

const HOUSTON_FACE = {
  idle: { eye: "●", mouth: "◡" },
  settled: { eye: "◠", mouth: "◡" },
  speaking: {
    eye: ["●", "●", "●", "○", "○", "•"],
    mouth: ["•", "○", "■", "▭"],
  },
} as const;

export function useHoustonSpeech(message: string): HoustonSpeech {
  const [speech, setSpeech] = useState<HoustonSpeech>({
    spokenMessage: "",
    face: HOUSTON_FACE.idle,
  });

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let eye = randomItem(HOUSTON_FACE.speaking.eye);
    const words = message.trim().split(/\s+/).filter(Boolean);

    if (words.length === 0) {
      setSpeech({
        spokenMessage: "",
        face: HOUSTON_FACE.settled,
      });
      return;
    }

    const revealWord = (wordIndex: number): void => {
      if (wordIndex >= words.length) {
        setSpeech({
          spokenMessage: message,
          face: HOUSTON_FACE.settled,
        });
        return;
      }

      // Change eyes every 3 words to keep the
      // animation smooth and natural.
      if (wordIndex % 3 === 0) {
        eye = randomItem(HOUSTON_FACE.speaking.eye);
      }

      setSpeech({
        spokenMessage: words.slice(0, wordIndex + 1).join(" "),
        face: {
          eye,
          mouth: randomItem(HOUSTON_FACE.speaking.mouth),
        },
      });

      timeout = setTimeout(
        () => {
          revealWord(wordIndex + 1);
        },
        // Random word-by-word pacing delay between 75 to 200ms.
        randomBetween(75, 200),
      );
    };

    revealWord(0);

    return () => {
      clearTimeout(timeout);
    };
  }, [message]);

  return speech;
}
