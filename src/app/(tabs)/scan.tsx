import { CameraView, useCameraPermissions, type BarcodeType } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, Text, View } from 'react-native';

import { analyseBarcode } from '@/domain/barcode';
import { looksLikeGs1, parseGs1 } from '@/domain/gs1';
import { fmt } from '@/i18n';
import { lookupBarcode } from '@/services/openFoodFacts';
import { useApp } from '@/state/AppContext';
import { Body, Button, Card, Field, H2, Notice, Row, Screen } from '@/ui/components';
import { useTheme } from '@/ui/theme';
import { startDictation } from '@/ui/voice';

const TYPES: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'upc_e', 'datamatrix', 'qr', 'code128'];

type State =
  | { kind: 'camera' }
  | { kind: 'looking'; code: string }
  | { kind: 'not_found'; code: string; extra: Record<string, string> }
  | { kind: 'offline'; code: string; extra: Record<string, string> }
  | { kind: 'invalid'; code: string };

export default function Scan() {
  const theme = useTheme();
  const { repos, t, lang, today } = useApp();
  const [permission, requestPermission] = useCameraPermissions();
  const [focused, setFocused] = useState(false);
  const [state, setState] = useState<State>({ kind: 'camera' });
  const [continuous, setContinuous] = useState(false);
  const [typed, setTyped] = useState('');
  const busy = useRef(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      setState({ kind: 'camera' });
      busy.current = false;
      return () => setFocused(false);
    }, []),
  );

  useEffect(() => {
    repos.settings.get('continuousScan').then((v) => setContinuous(v === '1'));
  }, [repos]);

  const toggleContinuous = async (v: boolean) => {
    setContinuous(v);
    await repos.settings.set('continuousScan', v ? '1' : '0');
  };

  const openForm = (params: Record<string, string>) => {
    router.push({ pathname: '/item/new', params: { ...params, ...(continuous ? { continuous: '1' } : {}) } });
  };

  const handle = async (data: string, type?: string) => {
    if (busy.current) return;
    busy.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);

    // GS1 2D codes may carry the expiry date (AI 17 / AI 15) and batch (AI 10).
    const extra: Record<string, string> = {};
    let raw = data.trim();
    if (looksLikeGs1(raw)) {
      const g = parseGs1(raw, today);
      if (g.isGs1 && g.gtin) {
        raw = g.gtin;
        if (g.expiryDate) Object.assign(extra, { expiryDate: g.expiryDate, dateType: 'use_by', gs1: '1' });
        else if (g.bestBeforeDate) Object.assign(extra, { expiryDate: g.bestBeforeDate, dateType: 'best_before', gs1: '1' });
        if (g.batch) extra.batch = g.batch;
      }
    }
    const info = analyseBarcode(raw, type);
    if (!info.valid || !info.lookupCode) {
      setState({ kind: 'invalid', code: raw });
      return;
    }
    const code = info.lookupCode;
    const cached = (await repos.products.findByBarcode(code)) ?? (info.raw !== code ? await repos.products.findByBarcode(info.raw) : null);
    if (cached) {
      openForm({ productId: cached.id, ...extra, ...(cached.source === 'off' ? { fromOff: '1' } : {}) });
      return;
    }
    setState({ kind: 'looking', code });
    let res = await lookupBarcode(code, lang);
    // UPC-A codes are sometimes stored without the leading zero.
    if (res.status === 'not_found' && code.length === 13 && code.startsWith('0')) res = await lookupBarcode(code.slice(1), lang);
    if (res.status === 'found') {
      const p = await repos.products.upsert({ ...res.product, barcode: code });
      openForm({ productId: p.id, fromOff: '1', ...extra });
    } else if (res.status === 'not_found') {
      setState({ kind: 'not_found', code, extra });
    } else {
      setState({ kind: 'offline', code, extra });
    }
  };

  const reset = () => {
    busy.current = false;
    setState({ kind: 'camera' });
  };

  const fallbackButtons = (code: string, extra: Record<string, string>) => (
    <View style={{ gap: 10 }}>
      <Row>
        <Button style={{ flex: 1 }} icon="keyboard-outline" title={t.scan.typeManually} onPress={() => openForm({ barcode: code, ...extra })} />
        <Button style={{ flex: 1 }} variant="secondary" icon="microphone-outline" title={t.scan.dictate} onPress={() => startDictation(t, lang, (text) => router.push({ pathname: '/item/quick', params: { text } }))} />
      </Row>
      <Button variant="ghost" icon="barcode-scan" title={t.scan.scanAgain} onPress={reset} />
    </View>
  );

  return (
    <Screen>
      {state.kind === 'camera' && (
        <>
          {!permission ? null : !permission.granted ? (
            <Card style={{ gap: 10 }}>
              <H2>{t.scan.permissionTitle}</H2>
              <Body muted>{permission.canAskAgain ? t.scan.permissionBody : t.scan.permissionDenied}</Body>
              {permission.canAskAgain && <Button icon="camera" title={t.scan.permissionButton} onPress={requestPermission} />}
            </Card>
          ) : (
            <View style={{ height: 320, borderRadius: 16, overflow: 'hidden', backgroundColor: '#000' }}>
              {focused && (
                <CameraView
                  style={StyleSheet.absoluteFill}
                  facing="back"
                  barcodeScannerSettings={{ barcodeTypes: TYPES }}
                  onBarcodeScanned={(r) => handle(r.data, r.type)}
                />
              )}
              <View pointerEvents="none" style={{ position: 'absolute', left: 40, right: 40, top: 110, height: 100, borderWidth: 3, borderColor: theme.accent, borderRadius: 12 }} />
              <Text style={{ position: 'absolute', bottom: 12, alignSelf: 'center', color: '#fff', fontWeight: '700', fontSize: 16 }}>{t.scan.aim}</Text>
            </View>
          )}

          <Card style={{ gap: 6 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16, flex: 1 }}>{t.scan.continuous}</Text>
              <Switch value={continuous} onValueChange={toggleContinuous} accessibilityLabel={t.scan.continuous} />
            </Row>
            <Body muted>{t.scan.continuousHint}</Body>
          </Card>

          <Row>
            <Button style={{ flex: 1 }} variant="secondary" icon="text-box-plus-outline" title={t.scan.noBarcode} onPress={() => router.push('/item/quick')} />
            <Button style={{ flex: 1 }} variant="secondary" icon="microphone-outline" title={t.scan.sayIt} onPress={() => startDictation(t, lang, (text) => router.push({ pathname: '/item/quick', params: { text } }))} />
          </Row>

          <Card style={{ gap: 10 }}>
            <Field label={t.scan.typeBarcode} placeholder={t.scan.barcodePlaceholder} keyboardType="number-pad" value={typed} onChangeText={setTyped} onSubmitEditing={() => typed && handle(typed)} />
            <Button variant="ghost" icon="magnify" title={t.scan.lookup} disabled={!typed.trim()} onPress={() => handle(typed)} />
          </Card>
        </>
      )}

      {state.kind === 'looking' && (
        <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 32 }}>
          <ActivityIndicator color={theme.primary} />
          <Body>{t.scan.looking}</Body>
          <Body muted>{state.code}</Body>
        </Card>
      )}

      {state.kind === 'invalid' && (
        <Card style={{ gap: 12 }}>
          <Notice tone="warning" icon="alert" text={fmt(t.scan.invalid, { code: state.code })} />
          <Button icon="barcode-scan" title={t.scan.scanAgain} onPress={reset} />
        </Card>
      )}

      {state.kind === 'not_found' && (
        <Card style={{ gap: 12 }}>
          <H2>{t.scan.notFoundTitle}</H2>
          <Body muted>{fmt(t.scan.notFoundBody, { code: state.code })}</Body>
          {fallbackButtons(state.code, state.extra)}
        </Card>
      )}

      {state.kind === 'offline' && (
        <Card style={{ gap: 12 }}>
          <Notice tone="warning" icon="wifi-off" text={t.scan.offline} />
          {fallbackButtons(state.code, state.extra)}
        </Card>
      )}
    </Screen>
  );
}
