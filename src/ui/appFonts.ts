import { useFonts } from 'expo-font';
import { fonts } from './theme';

/**
 * The website's two typefaces. Dev and store builds embed these files with the expo-font config
 * plugin (app.json), so on a phone they are there from the first frame. Web and Expo Go can't embed,
 * so this loads them at runtime; text shows in the system font until they arrive and then redraws.
 * Licences: assets/fonts/OFL-*.txt (SIL Open Font License 1.1).
 */
export function useAppFonts(): boolean {
  const [loaded] = useFonts([
    {
      fontFamily: fonts.body,
      fontDefinitions: [
        { path: require('../../assets/fonts/Barlow-Regular.ttf'), weight: 400 },
        { path: require('../../assets/fonts/Barlow-Medium.ttf'), weight: 500 },
        { path: require('../../assets/fonts/Barlow-SemiBold.ttf'), weight: 600 },
        { path: require('../../assets/fonts/Barlow-Bold.ttf'), weight: 700 },
      ],
    },
    {
      fontFamily: fonts.display,
      fontDefinitions: [
        { path: require('../../assets/fonts/BigShouldersDisplay-Bold.ttf'), weight: 700 },
        { path: require('../../assets/fonts/BigShouldersDisplay-ExtraBold.ttf'), weight: 800 },
      ],
    },
  ]);
  return loaded;
}
