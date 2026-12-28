/**
 * Voice input (Phase 2).
 *
 * The real implementation will use `expo-speech-recognition` (Android SpeechRecognizer /
 * iOS SFSpeechRecognizer, on-device when available) inside a development build, and feed the
 * transcript to `parseQuickAdd` — the same parser the typed field uses today.
 *
 * Until then this reports "unavailable". It never returns a fake transcript.
 */
export interface SpeechService {
  isAvailable(): Promise<boolean>;
  /** Resolves with the final transcript, or rejects if recognition failed / was denied. */
  listen(lang: 'it' | 'en'): Promise<string>;
}

export const speech: SpeechService = {
  isAvailable: async () => false,
  listen: async () => {
    throw new Error('Speech recognition is not available in this build');
  },
};
