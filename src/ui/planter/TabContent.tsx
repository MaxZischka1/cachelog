import React from 'react';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-screens/experimental';
import { useColors } from '../appearance';

/** The fixed pad and map controls need the actual native bar inset, even with no scroll view. */
export function TabContent({ children }: React.PropsWithChildren) {
  const colors = useColors();
  if (Platform.OS !== 'ios') return <>{children}</>;
  return (
    <SafeAreaView edges={{ bottom: true }} style={{ flex: 1, backgroundColor: colors.bg }}>
      {children}
    </SafeAreaView>
  );
}
