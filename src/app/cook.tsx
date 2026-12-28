import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';

import { recommend, type RecipeSuggestion } from '@/domain/recommend';
import { fmt } from '@/i18n';
import { useApp, useData } from '@/state/AppContext';
import { Body, Card, H2, Notice, Screen } from '@/ui/components';
import { useTheme } from '@/ui/theme';

export default function Cook() {
  const theme = useTheme();
  const { repos, session, t, today, allergies } = useApp();

  const { data } = useData(async () => {
    const [items, recipes, favourites, staples] = await Promise.all([
      repos.inventory.listActive(session.householdId),
      repos.recipes.list(session.householdId, session.userId),
      repos.recipes.favourites(session.userId),
      repos.household.listStaples(session.householdId),
    ]);
    return recommend({ recipes, inventory: items, staples: staples.map((s) => s.name), favourites, today, excludeAllergens: allergies });
  }, [today, allergies]);

  if (!data) return null;

  const review = [...new Map(data.all.flatMap((s) => s.needsReview).map((i) => [i.id, i])).values()];
  const sections: [string, RecipeSuggestion[]][] = [
    [t.cook.useSoon, data.useSoon],
    [t.cook.haveEverything, data.haveEverything],
    [t.cook.missingFew, data.missingFew],
    [t.cook.quick, data.quick],
    [t.cook.favourites, data.favourites],
  ];
  const any = sections.some(([, l]) => l.length);

  return (
    <Screen>
      {review.length > 0 && <Notice tone="warning" icon="alert" text={`${t.cook.reviewTitle}: ${fmt(t.cook.reviewBody, { list: review.map((i) => i.name).join(', ') })}`} />}
      {!any && <Body muted>{t.cook.nothing}</Body>}
      {sections.filter(([, l]) => l.length).map(([title, list]) => (
        <View key={title} style={{ gap: 8 }}>
          <H2>{title}</H2>
          {list.slice(0, 5).map((s) => (
            <Card key={s.recipe.id} onPress={() => router.push(`/recipe/${s.recipe.id}`)} style={{ gap: 4 }} accessibilityLabel={s.recipe.title}>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>{s.recipe.title}</Text>
              <Text style={{ color: s.percent === 100 ? theme.ok : theme.muted, fontWeight: '600' }}>
                {fmt(t.cook.available, { p: s.percent })}
                {s.totalMinutes !== null ? ` · ${fmt(t.common.minutes, { n: s.totalMinutes })}` : ''} · {fmt(t.common.servings, { n: s.servings })}
              </Text>
              {s.available.length > 0 && <Body muted style={{ fontSize: 13 }}>{fmt(t.cook.have, { list: s.available.join(', ') })}</Body>}
              {s.missing.length > 0 && <Body style={{ fontSize: 13, color: theme.danger }}>{fmt(t.cook.missing, { list: s.missing.join(', ') })}</Body>}
              {s.expiringUsed.length > 0 && <Body style={{ fontSize: 13, color: theme.warning }}>{fmt(t.cook.expiring, { list: [...new Set(s.expiringUsed.map((u) => u.name))].join(', ') })}</Body>}
            </Card>
          ))}
        </View>
      ))}
    </Screen>
  );
}
