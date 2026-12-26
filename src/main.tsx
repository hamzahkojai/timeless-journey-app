import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/montserrat';
import '@fontsource-variable/newsreader';
import '@fontsource/caveat/500.css';
import { createRoot } from 'react-dom/client';
import { speak } from './lib/lang';
import { native } from './lib/native';
import { watchWide } from './lib/wide';
import './fonts.css';
import './styles.css';

watchWide();

// The screens are loaded after the language is known: many keep their words from the moment they are loaded.
native.language().then(({ lang }) => speak(lang), () => {}).then(async () => {
  const { App } = await import('./App');
  createRoot(document.getElementById('root')!).render(<App />);
});
