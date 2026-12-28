import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, Text, View } from 'react-native';

import { normaliseText } from '@/domain/ingredients';
import { RECIPE_CATEGORIES, type RecipeCategory } from '@/domain/types';
import { fmt } from '@/i18n';
import { useApp, useData } from '@/state/AppContext';
import { Body, Button, Card, Chip, Field, Icon, Row } from '@/ui/components';
import { useTheme } from '@/ui/theme';

export default function Recipes() {
  const theme = useTheme();
  const { repos, session, t } = useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<RecipeCategory | null>(null);
  const [favOnly, setFavOnly] = useState(false);

  const { data } = useData(async () => {
    const [recipes, favourites] = await Promise.all([repos.recipes.list(session.householdId, session.userId), repos.recipes.favourites(session.userId)]);
    return { recipes, favourites };
  });

  const list = useMemo(() => {
    const q = normaliseText(query);
    return (data?.recipes ?? []).filter(
      (r) =>
        (!category || r.category === category || (category === 'quick' && (r.prepMinutes ?? 0) + (r.cookMinutes ?? 0) <= 30) || (category === 'vegetarian' && r.dietaryTags.includes('vegetarian')) || (category === 'vegan' && r.dietaryTags.includes('vegan'))) &&
        (!favOnly || data?.favourites.has(r.id)) &&
        (!q || normaliseText(`${r.title} ${r.description ?? ''} ${r.ingredients.map((i) => i.name).join(' ')}`).includes(q)),
    );
  }, [data, query, category, favOnly]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={{ padding: 16, gap: 10 }}>
        <Field label={t.common.search} placeholder={t.recipes.search} value={query} onChangeText={setQuery} />
        <Row style={{ flexWrap: 'wrap', gap: 8 }}>
          <Chip icon="heart" label={t.recipes.favourites} active={favOnly} onPress={() => setFavOnly((v) => !v)} />
          {RECIPE_CATEGORIES.map((c) => (
            <Chip key={c} label={t.recipes.categories[c]} active={category === c} onPress={() => setCategory(category === c ? null : c)} />
          ))}
        </Row>
        <Row>
          <Button style={{ flex: 1 }} icon="plus" title={t.recipes.new} onPress={() => router.push('/recipe/edit')} />
          <Button style={{ flex: 1 }} variant="secondary" icon="file-import-outline" title={t.recipes.import} onPress={() => router.push('/recipe/import')} />
        </Row>
      </View>
      <FlatList
        data={list}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, gap: 8 }}
        ListEmptyComponent={data ? <Body muted>{t.recipes.empty}</Body> : undefined}
        renderItem={({ item: r }) => (
          <Card onPress={() => router.push(`/recipe/${r.id}`)} style={{ gap: 4 }} accessibilityLabel={r.title}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16, flex: 1 }}>{r.title}</Text>
              {data?.favourites.has(r.id) && <Icon name="heart" size={18} color={theme.danger} />}
            </Row>
            <Body muted numberOfLines={2}>{r.description ?? ''}</Body>
            <Body muted style={{ fontSize: 13 }}>
              {[t.recipes.categories[r.category], fmt(t.common.minutes, { n: (r.prepMinutes ?? 0) + (r.cookMinutes ?? 0) }), fmt(t.common.servings, { n: r.servings }), r.isDemo ? t.recipes.demo : r.visibility === 'private' ? t.recipes.private : t.recipes.shared].join(' · ')}
            </Body>
          </Card>
        )}
      />
    </View>
  );
}
