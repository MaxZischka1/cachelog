import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { NativeTabs } from 'expo-router/native-tabs';
import { Platform, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePlanterRadio } from '../../../ui/crewRadio';
import { useRadioBarShown } from '../../../ui/RadioStatus';
import { useColors } from '../../../ui/appearance';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const icon = (on: IconName, off: IconName) =>
  function TabIcon({ focused, color }: { focused: boolean; color: ColorValue }) {
    return <Ionicons name={focused ? on : off} size={26} color={color as string} />;
  };

/** The planter's three places: log trees, see the block, read the boss's plan. */
export default function PlanterTabs() {
  const colors = useColors();
  const radio = usePlanterRadio();
  const insets = useSafeAreaInsets();
  // The radio bar sits under the tabs and takes the home-indicator inset whenever it is drawn.
  const barBelow = useRadioBarShown();
  // iOS 26 supplies Liquid Glass here. Leave the controls over the map opaque.
  if (Platform.OS === 'ios') {
    return (
      <NativeTabs tintColor={colors.primaryInk} backgroundColor={colors.bg} disableTransparentOnScrollEdge>
        <NativeTabs.Trigger name="index" disableAutomaticContentInsets>
          <NativeTabs.Trigger.Icon sf={{ default: 'plus.circle', selected: 'plus.circle.fill' }} />
          <NativeTabs.Trigger.Label>Bag-up</NativeTabs.Trigger.Label>
          {radio?.canReviewIncoming ? <NativeTabs.Trigger.Badge>!</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="map" disableAutomaticContentInsets>
          <NativeTabs.Trigger.Icon sf={{ default: 'map', selected: 'map.fill' }} />
          <NativeTabs.Trigger.Label>Map</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="plan" disableAutomaticContentInsets>
          <NativeTabs.Trigger.Icon sf={{ default: 'doc.text', selected: 'doc.text.fill' }} />
          <NativeTabs.Trigger.Label>Plan</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    );
  }
  return (
    <Tabs
      safeAreaInsets={barBelow ? { bottom: 0 } : undefined}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primaryInk,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.borderLight, height: 62 + (barBelow ? 0 : insets.bottom), paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '700' },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{
        title: 'Bag-up',
        tabBarIcon: icon('add-circle', 'add-circle-outline'),
        tabBarBadge: radio?.canReviewIncoming ? '!' : undefined,
        tabBarAccessibilityLabel: radio?.canReviewIncoming ? 'Bag-up, new assignment to review' : 'Bag-up',
      }} />
      <Tabs.Screen name="map" options={{ title: 'Map', tabBarIcon: icon('map', 'map-outline') }} />
      <Tabs.Screen name="plan" options={{ title: 'Plan', tabBarIcon: icon('document-text', 'document-text-outline') }} />
    </Tabs>
  );
}
