import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { parseIngredientLine } from '@/domain/recipeImport';
import { ALLERGENS, RECIPE_CATEGORIES, type Allergen, type Difficulty, type RecipeCategory, type RecipeDraft, type RecipeIngredient } from '@/domain/types';
import { draftStore, useApp } from '@/state/AppContext';
import { Button, Chip, ChipRow, Field, Label, Row, Screen } from '@/ui/components';

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

function ingredientsToText(ings: RecipeIngredient[]): string {
  return ings
    .map((i) => `${i.quantity !== null ? `${i.quantity} ${i.unit && i.unit !== 'pcs' ? `${i.unit} ` : ''}` : ''}${i.name}${i.optional ? ' (optional)' : ''}`)
    .join('\n');
}

/** Create / edit a recipe. Also used to review imported or copied drafts before saving. */
export default function RecipeEdit() {
  const params = useLocalSearchParams<{ id?: string; draft?: string; importKey?: string }>();
  const { repos, session, t, bump } = useApp();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<RecipeCategory>('dinner');
  const [servings, setServings] = useState('2');
  const [prep, setPrep] = useState('');
  const [cook, setCook] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [ingredients, setIngredients] = useState('');
  const [instructions, setInstructions] = useState('');
  const [tags, setTags] = useState('');
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [source, setSource] = useState('');
  const [attribution, setAttribution] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'household'>('private');

  const fill = (d: RecipeDraft) => {
    setTitle(d.title);
    setDescription(d.description ?? '');
    setCategory(d.category);
    setServings(String(d.servings));
    setPrep(d.prepMinutes !== null ? String(d.prepMinutes) : '');
    setCook(d.cookMinutes !== null ? String(d.cookMinutes) : '');
    setDifficulty(d.difficulty);
    setIngredients(ingredientsToText(d.ingredients));
    setInstructions(d.instructions);
    setTags(d.dietaryTags.join(', '));
    setAllergens(d.allergens);
    setSource(d.source ?? '');
    setAttribution(d.attribution ?? '');
    setVisibility(d.visibility);
  };

  useEffect(() => {
    if (params.id) repos.recipes.get(params.id).then((r) => r && fill(r));
    else {
      const d = draftStore.take<RecipeDraft>(params.draft);
      // One-time hydration of the form from an imported / copied draft.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (d) fill(d);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    const num = (s: string) => (s.trim() ? Number(s) : null);
    const draft: RecipeDraft = {
      title: title.trim(),
      description: description.trim() || null,
      imageUrl: null,
      instructions: instructions.trim(),
      prepMinutes: num(prep),
      cookMinutes: num(cook),
      servings: Math.max(1, Number(servings) || 1),
      difficulty,
      category,
      dietaryTags: tags.split(',').map((s) => s.trim()).filter(Boolean),
      allergens,
      source: source.trim() || null,
      attribution: attribution.trim() || null,
      visibility,
      ingredients: ingredients.split('\n').map(parseIngredientLine).filter((i): i is RecipeIngredient => i !== null),
    };
    if (!draft.title) return Alert.alert(t.recipes.titleLabel);
    try {
      const saved = params.id ? await repos.recipes.update(params.id, draft) : await repos.recipes.create(draft, session.householdId, session.userId);
      bump();
      // Imported drafts go back to the import list so the next one can be reviewed.
      if (params.importKey) router.back();
      else router.replace(`/recipe/${saved.id}`);
    } catch (e) {
      Alert.alert(t.common.error, (e as Error).message);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: params.id ? t.common.edit : t.recipes.new }} />
      <Field label={t.recipes.titleLabel} value={title} onChangeText={setTitle} />
      <Field label={t.recipes.description} value={description} onChangeText={setDescription} multiline />
      <Label>{t.item.category}</Label>
      <ChipRow options={RECIPE_CATEGORIES} value={category} onChange={setCategory} labels={(c) => t.recipes.categories[c]} />
      <Row>
        <View style={{ flex: 1 }}><Field label={t.recipes.servingsLabel} keyboardType="number-pad" value={servings} onChangeText={setServings} /></View>
        <View style={{ flex: 1 }}><Field label={`${t.recipes.prep} (min)`} keyboardType="number-pad" value={prep} onChangeText={setPrep} /></View>
        <View style={{ flex: 1 }}><Field label={`${t.recipes.cook} (min)`} keyboardType="number-pad" value={cook} onChangeText={setCook} /></View>
      </Row>
      <Label>{t.recipes.difficulty}</Label>
      <ChipRow options={DIFFICULTIES} value={difficulty} onChange={(d) => setDifficulty(d === difficulty ? null : d)} labels={(d) => t.recipes.difficulties[d]} />
      <Field label={t.recipes.ingredients} hint={t.recipes.ingredientsHelp} value={ingredients} onChangeText={setIngredients} multiline />
      <Field label={t.recipes.instructions} hint={t.recipes.instructionsHelp} value={instructions} onChangeText={setInstructions} multiline />
      <Field label={t.recipes.dietaryTags} placeholder={t.recipes.dietaryTagsPlaceholder} value={tags} onChangeText={setTags} />
      <Label>{t.recipes.allergens}</Label>
      <Row style={{ flexWrap: 'wrap', gap: 8 }}>
        {ALLERGENS.map((a) => (
          <Chip key={a} label={t.settings.allergenNames[a]} active={allergens.includes(a)} onPress={() => setAllergens((x) => (x.includes(a) ? x.filter((y) => y !== a) : [...x, a]))} />
        ))}
      </Row>
      <Field label={t.recipes.source} value={source} onChangeText={setSource} />
      <Field label={t.recipes.attribution} value={attribution} onChangeText={setAttribution} />
      <Label>{t.recipes.visibility}</Label>
      <ChipRow options={['private', 'household'] as const} value={visibility} onChange={setVisibility} labels={(v) => (v === 'private' ? t.recipes.private : t.recipes.shared)} />
      <Button big icon="check" title={t.common.save} onPress={save} />
    </Screen>
  );
}
