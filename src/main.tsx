import { createRoot } from 'react-dom/client'
import '@fontsource-variable/alegreya'
import '@fontsource-variable/lora'
import '@fontsource-variable/nunito-sans'
import './style.css'
import './ui/title.css'
import './ui/duel.css'
import { App } from './ui/App'
createRoot(document.getElementById('root')!).render(<App />)
