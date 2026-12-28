import { Alert } from 'react-native';

import type { Strings } from '@/i18n';
import { speech } from '@/services/speech';

/**
 * Entry point for every microphone button. Until the Phase 2 speech module exists this explains,
 * honestly, that dictation is unavailable. It never fabricates a transcript.
 */
export async function startDictation(t: Strings, lang: 'it' | 'en', onText: (text: string) => void) {
  if (!(await speech.isAvailable())) {
    Alert.alert(t.voice.unavailableTitle, t.voice.unavailableBody);
    return;
  }
  try {
    onText(await speech.listen(lang));
  } catch {
    Alert.alert(t.voice.unavailableTitle, t.voice.unavailableBody);
  }
}
