import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { evaluateRecipe, type MatchStatus } from '@/domain/recommend';
import { fmt } from '@/i18n';
import { draftStore, useApp, useData } from '@/state/AppContext';
import { Body, Button, Card, H1, H2, Icon, Notice, Row, Screen, Stepper } from '@/ui/components';
import { useTheme } from '@/ui/theme';

export default function RecipeDetail() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { repos, session, t, today, bump } = useApp();
  const [servings, setServings] = useState<number | null>(null);

  const { data } = useData(async () => {
    const [recipe, items, staples, favourites] = await Promise.all([
      repos.recipes.get(id),
      repos.inventory.listActive(session.householdId),
      repos.household.listStaples(session.householdId),
      repos.recipes.favourites(session.userId),
    ]);
    return { recipe, items, staples: staples.map((s) => s.name), favourites };
  }, [id]);

  if (!data) return null;
  const recipe = data.recipe;
  if (!recipe) return <Screen><Body muted>—</Body></Screen>;

  const s = servings ?? recipe.servings;
  const ev = evaluateRecipe(recipe, { inventory: data.items, staples: data.staples, favourites: data.favourites, today, servings: { [recipe.id]: s } });
  const fav = data.favourites.has(recipe.id);
  const canEdit = !recipe.isDemo && recipe.ownerId === session.userId;

  const statusStyle: Record<MatchStatus, { icon: string; color: string; label: string }> = {
    have: { icon: 'check-circle', color: theme.ok, label: t.recipes.have },
    staple: { icon: 'check-circle-outline', color: theme.ok, label: t.recipes.staple },
    partial: { icon: 'progress-alert', color: theme.warning, label: t.recipes.partial },
    missing: { icon: 'close-circle-outline', color: theme.danger, label: t.recipes.missing },
  };

  const copy = () => {
    const { id: _id, householdId: _h, ownerId: _o, isDemo: _d, ...draft } = recipe;
    router.push({ pathname: '/recipe/edit', params: { draft: draftStore.put({ ...draft, visibility: 'private' }) } });
  };

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: recipe.title,
          headerRight: () => (
            <Button variant="ghost" icon={fav ? 'heart' : 'heart-outline'} title={t.recipes.favourites} onPress={async () => { await repos.recipes.toggleFavourite(recipe.id, session.userId); bump(); }} />
          ),
        }}
      />
      <H1>{recipe.title}</H1>
      {recipe.description && <Body muted>{recipe.description}</Body>}
      <Body muted style={{ fontSize: 13 }}>
        {[
          t.recipes.categories[recipe.category],
          recipe.prepMinutes !== null ? `${t.recipes.prep} ${fmt(t.common.minutes, { n: recipe.prepMinutes })}` : null,
          recipe.cookMinutes !== null ? `${t.recipes.cook} ${fmt(t.common.minutes, { n: recipe.cookMinutes })}` : null,
          recipe.difficulty ? t.recipes.difficulties[recipe.difficulty] : null,
          recipe.isDemo ? t.recipes.demo : recipe.visibility === 'private' ? t.recipes.private : t.recipes.shared,
        ].filter(Boolean).join(' · ')}
      </Body>
      {recipe.allergens.length > 0 && <Body muted style={{ fontSize: 13 }}>{`${t.recipes.allergens}: ${recipe.allergens.map((a) => t.settings.allergenNames[a]).join(', ')}`}</Body>}

      <Card style={{ gap: 8 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>{t.recipes.servingsLabel}</Text>
          <Stepper label={t.recipes.servingsLabel} value={s} min={1} onChange={(v) => setServings(Math.max(1, v))} />
        </Row>
        <Body muted>{fmt(t.cook.available, { p: ev.percent })}</Body>
      </Card>

      <H2>{t.recipes.ingredients}</H2>
      {ev.matches.map((m, i) => {
        const st = statusStyle[m.status];
        return (
          <Row key={i} style={{ alignItems: 'flex-start' }}>
            <Icon name={st.icon} size={20} color={st.color} />
            <View style={{ flex: 1 }}>
              <Body>
                {m.needed !== null ? `${m.needed} ${m.ingredient.unit ? t.units[m.ingredient.unit] : ''} ` : ''}
                {m.ingredient.name}
                {m.ingredient.optional ? ` (${t.common.optional})` : ''}
              </Body>
              <Text style={{ color: st.color, fontSize: 12, fontWeight: '600' }}>
                {st.label}
                {m.uses.length ? ` · ${m.uses.map((u) => u.name).join(', ')}` : ''}
                {!m.quantityKnown ? ` · ${t.recipes.quantityUnknown}` : ''}
              </Text>
            </View>
          </Row>
        );
      })}
      {ev.needsReview.length > 0 && <Notice tone="warning" icon="alert" text={fmt(t.cook.reviewBody, { list: ev.needsReview.map((i) => i.name).join(', ') })} />}

      <H2>{t.recipes.instructions}</H2>
      <Body>{recipe.instructions}</Body>
      {(recipe.source || recipe.attribution) && <Body muted style={{ fontSize: 12 }}>{[recipe.source, recipe.attribution].filter(Boolean).join(' · ')}</Body>}

      <Button variant="secondary" icon="silverware-fork-knife" title={t.recipes.cookedTitle} onPress={() => Alert.alert(t.recipes.cookedTitle, t.recipes.cookedBody)} />
      {canEdit ? (
        <Row>
          <Button style={{ flex: 1 }} variant="secondary" icon="pencil" title={t.common.edit} onPress={() => router.push({ pathname: '/recipe/edit', params: { id: recipe.id } })} />
          <Button
            style={{ flex: 1 }}
            variant="ghost"
            icon="trash-can-outline"
            title={t.common.delete}
            onPress={() =>
              Alert.alert(t.recipes.deleteConfirm, undefined, [
                { text: t.common.cancel, style: 'cancel' },
                { text: t.common.delete, style: 'destructive', onPress: async () => { await repos.recipes.remove(recipe.id); bump(); router.back(); } },
              ])
            }
          />
        </Row>
      ) : (
        <>
          {recipe.isDemo && <Body muted style={{ fontSize: 13 }}>{t.recipes.demoReadOnly}</Body>}
          <Button variant="secondary" icon="content-copy" title={t.recipes.copy} onPress={copy} />
        </>
      )}
    </Screen>
  );
}
