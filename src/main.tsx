import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { engine } from './audio/engine'
import { applyTheme, loadTheme, loadVolume } from './lib/persist'
import './styles/theme.css'
import './styles/layout.css'
import './styles/components.css'
import './styles/phase2.css'
import './styles/phase4.css'
import './styles/phase6.css'
import './styles/phase7.css'

// 首帧就应用持久化主题，避免浅色主题下闪一下深色
applyTheme(loadTheme())
engine.setVolume(loadVolume())

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
