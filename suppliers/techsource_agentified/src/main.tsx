import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './styles/base.css'
import './styles/assistant.css'

const root = document.getElementById('root')
if (!root) throw new Error('TechSource mount point missing')
createRoot(root).render(<StrictMode><App /></StrictMode>)
