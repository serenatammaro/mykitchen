import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { formatDate } from '@/domain/dates';
import { useApp, useData } from '@/state/AppContext';
import { Body, Button, Card, Chip, Field, H2, Icon, Notice, Row, Screen } from '@/ui/components';
import { useTheme } from '@/ui/theme';

export default function Household() {
  const theme = useTheme();
  const { repos, session, t, locale, bump, reloadSession } = useApp();
  const [householdName, setHouseholdName] = useState(session.householdName);
  const [userName, setUserName] = useState(session.userName);
  const [staple, setStaple] = useState('');

  const [prevSession, setPrevSession] = useState(session);
  if (prevSession !== session) {
    setPrevSession(session);
    setHouseholdName(session.householdName);
    setUserName(session.userName);
  }

  const { data } = useData(async () => {
    const [members, staples, activity] = await Promise.all([
      repos.household.members(session.householdId),
      repos.household.listStaples(session.householdId),
      repos.household.activity(session.householdId, 15),
    ]);
    return { members, staples, activity };
  });

  const saveNames = async () => {
    if (householdName.trim() && householdName !== session.householdName) await repos.household.renameHousehold(session.householdId, householdName.trim());
    if (userName.trim() && userName !== session.userName) await repos.household.renameUser(session.userId, userName.trim());
    await reloadSession();
    bump();
  };

  return (
    <Screen>
      <Card style={{ gap: 10 }}>
        <Field label={t.household.name} value={householdName} onChangeText={setHouseholdName} onEndEditing={saveNames} />
        <Field label={t.household.you} value={userName} onChangeText={setUserName} onEndEditing={saveNames} />
      </Card>

      <H2>{t.household.members}</H2>
      {data?.members.map((m) => (
        <Row key={m.userId}>
          <Icon name="account-circle-outline" color={theme.primary} />
          <Body>{m.displayName}</Body>
          <Body muted>{m.role === 'owner' ? t.household.owner : t.household.member}</Body>
        </Row>
      ))}
      <Notice icon="cloud-off-outline" text={`${t.household.sharingTitle}: ${t.household.sharingBody}`} />
      <Button variant="secondary" icon="account-plus-outline" title={`${t.household.invite} · ${t.common.comingPhase.replace('{n}', '3')}`} disabled onPress={() => undefined} />

      <H2>{t.household.staples}</H2>
      <Body muted>{t.household.staplesHelp}</Body>
      <Row style={{ flexWrap: 'wrap', gap: 8 }}>
        {data?.staples.map((s) => (
          <Chip key={s.id} label={`${s.name}  ✕`} onPress={async () => { await repos.household.removeStaple(s.id); bump(); }} />
        ))}
      </Row>
      <Row style={{ alignItems: 'flex-end' }}>
        <Field label={t.household.addStaple} value={staple} onChangeText={setStaple} style={{ minWidth: 200 }} />
        <Button icon="plus" title={t.common.add} disabled={!staple.trim()} onPress={async () => { await repos.household.addStaple(session.householdId, staple); setStaple(''); bump(); }} />
      </Row>

      <H2>{t.household.activity}</H2>
      {data?.activity.length === 0 && <Body muted>{t.household.noActivity}</Body>}
      {data?.activity.map((a) => (
        <Pressable key={a.id} onPress={() => a.itemId && router.push(`/item/${a.itemId}`)}>
          <Text style={{ color: theme.muted, fontSize: 13 }}>
            {`${formatDate(a.createdAt.slice(0, 10), locale)} · ${a.userId === session.userId ? t.common.you : a.userName ?? '?'} ${t.item.tx[a.type as keyof typeof t.item.tx] ?? a.type} ${a.summary ?? ''}`}
          </Text>
        </Pressable>
      ))}

      <Button variant="secondary" icon="cog-outline" title={t.household.settings} onPress={() => router.push('/settings')} />
    </Screen>
  );
}
