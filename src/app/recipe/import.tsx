import { router } from 'expo-router';
import React, { useState } from 'react';
import { Text } from 'react-native';

import { parseRecipeImport } from '@/domain/recipeImport';
import type { RecipeDraft } from '@/domain/types';
import { fmt } from '@/i18n';
import { draftStore, useApp } from '@/state/AppContext';
import { Body, Button, Card, Field, Notice, Screen } from '@/ui/components';
import { useTheme } from '@/ui/theme';

export default function ImportRecipes() {
  const theme = useTheme();
  const { t } = useApp();
  const [text, setText] = useState('');
  const [drafts, setDrafts] = useState<RecipeDraft[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [opened, setOpened] = useState<Set<number>>(new Set());

  const parse = () => {
    const r = parseRecipeImport(text);
    setDrafts(r.drafts);
    setErrors(r.errors);
    setOpened(new Set());
  };

  return (
    <Screen>
      <Body muted>{t.import.body}</Body>
      <Notice text={t.import.copyright} icon="copyright" />
      <Field label={t.import.title} placeholder={t.import.placeholder} value={text} onChangeText={setText} multiline style={{ minHeight: 180 }} autoCapitalize="none" />
      <Button icon="text-search" title={t.import.parse} disabled={!text.trim()} onPress={parse} />
      <Body muted style={{ fontSize: 12 }}>{t.import.laterFormats}</Body>
      {errors.map((e, i) => <Notice key={i} tone="warning" icon="alert" text={e} />)}
      {drafts.length > 0 && <Text style={{ color: theme.text, fontWeight: '700', fontSize: 18 }}>{fmt(t.import.found, { n: drafts.length })}</Text>}
      {drafts.map((d, i) => (
        <Card key={i} style={{ gap: 6 }}>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>{d.title}</Text>
          <Body muted numberOfLines={2}>{d.ingredients.map((x) => x.name).join(', ')}</Body>
          <Button
            variant={opened.has(i) ? 'secondary' : 'primary'}
            icon={opened.has(i) ? 'check' : 'pencil'}
            title={t.import.review}
            onPress={() => {
              setOpened((s) => new Set(s).add(i));
              router.push({ pathname: '/recipe/edit', params: { draft: draftStore.put(d), importKey: String(i) } });
            }}
          />
        </Card>
      ))}
    </Screen>
  );
}
