import Constants from 'expo-constants';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Share, Switch } from 'react-native';

import { BRAND } from '@/config/branding';
import { sampleItems } from '@/data/sampleInventory';
import { ALLERGENS, type LocationKind } from '@/domain/types';
import { fmt, type LangSetting } from '@/i18n';
import type { NotificationPrefs } from '@/repositories/settings';
import { useApp } from '@/state/AppContext';
import { Body, Button, Card, Chip, ChipRow, H2, Label, Notice, Row, Screen, Stepper } from '@/ui/components';

const LANGS: LangSetting[] = ['system', 'it', 'en'];
const KINDS: Exclude<LocationKind, 'custom'>[] = ['fridge', 'freezer', 'pantry'];

export default function Settings() {
  const { repos, session, t, lang, langSetting, setLangSetting, allergies, setAllergies, locationByKind, today, bump, resetAll } = useApp();
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);

  useEffect(() => {
    repos.settings.notificationPrefs(session.userId).then(setPrefs);
  }, [repos, session.userId]);

  const updatePrefs = async (patch: Partial<NotificationPrefs>) => {
    if (!prefs) return;
    const next = { ...prefs, ...patch };
    setPrefs(next);
    await repos.settings.setNotificationPrefs(session.userId, next);
  };

  const loadSample = async () => {
    for (const s of sampleItems(lang, today)) {
      const loc = locationByKind(s.location);
      if (!loc) continue;
      await repos.inventory.add({ householdId: session.householdId, ...s, locationId: loc.id }, session.userId);
    }
    bump();
    Alert.alert(t.settings.sampleDone);
  };

  const exportData = async () => {
    const data = await repos.exportHousehold(session.householdId);
    await Share.share({ message: JSON.stringify(data, null, 2), title: `${BRAND.appName} export` });
  };

  const wipe = () =>
    Alert.alert(t.settings.wipe, t.settings.wipeConfirm, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.common.delete,
        style: 'destructive',
        onPress: async () => {
          await resetAll();
          router.dismissAll();
        },
      },
    ]);

  return (
    <Screen>
      <H2>{t.settings.language}</H2>
      <ChipRow options={LANGS} value={langSetting} onChange={setLangSetting} labels={(l) => (l === 'system' ? t.settings.system : l === 'it' ? 'Italiano' : 'English')} />

      <H2>{t.settings.notifications}</H2>
      <Notice text={t.settings.notificationsNote} icon="bell-outline" />
      {prefs && (
        <Card style={{ gap: 12 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Label>{t.settings.enabled}</Label>
            <Switch value={prefs.enabled} onValueChange={(v) => updatePrefs({ enabled: v })} accessibilityLabel={t.settings.enabled} />
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <Label>{t.settings.daysBefore}</Label>
            <Stepper label={t.settings.daysBefore} value={prefs.daysBefore} min={0} onChange={(v) => updatePrefs({ daysBefore: Math.min(7, v) })} />
          </Row>
          <Label>{t.settings.time}</Label>
          <ChipRow scroll options={['08:00', '12:00', '18:00', '20:00'] as const} value={prefs.time as '08:00'} onChange={(v) => updatePrefs({ time: v })} labels={(v) => v} />
          <Label>{t.settings.mode}</Label>
          <ChipRow options={['daily', 'individual'] as const} value={prefs.mode} onChange={(v) => updatePrefs({ mode: v })} labels={(v) => (v === 'daily' ? t.settings.daily : t.settings.individual)} />
          <Label>{t.settings.includeLocations}</Label>
          <Row style={{ flexWrap: 'wrap', gap: 8 }}>
            {KINDS.map((k) => (
              <Chip key={k} label={t.locations[k]} active={prefs.locationKinds.includes(k)} onPress={() => updatePrefs({ locationKinds: prefs.locationKinds.includes(k) ? prefs.locationKinds.filter((x) => x !== k) : [...prefs.locationKinds, k] })} />
            ))}
          </Row>
        </Card>
      )}

      <H2>{t.settings.allergies}</H2>
      <Body muted>{t.settings.allergiesHelp}</Body>
      <Row style={{ flexWrap: 'wrap', gap: 8 }}>
        {ALLERGENS.map((a) => (
          <Chip key={a} label={t.settings.allergenNames[a]} active={allergies.includes(a)} onPress={() => setAllergies(allergies.includes(a) ? allergies.filter((x) => x !== a) : [...allergies, a])} />
        ))}
      </Row>

      <H2>{t.settings.data}</H2>
      <Button variant="secondary" icon="flask-outline" title={t.settings.sample} onPress={loadSample} />
      <Button variant="secondary" icon="export-variant" title={t.settings.export} onPress={exportData} />
      <Button variant="danger" icon="delete-forever" title={t.settings.wipe} onPress={wipe} />

      <H2>{t.settings.about}</H2>
      <Body muted>{fmt(t.settings.aboutBody, { app: BRAND.appName, org: BRAND.organisation, version: Constants.expoConfig?.version ?? '' })}</Body>
      <Notice icon="shield-check-outline" text={t.settings.safety} />
    </Screen>
  );
}
