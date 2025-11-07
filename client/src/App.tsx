import { useState } from 'react'
import './App.css'

function App() {
  const [text, setText] = useState('')

  return (
    <div className="app">
      <header className="app-header">
        <h1>Collaborative Editor</h1>
        <p className="subtitle">Project foundation in place</p>
      </header>
      <main className="app-main">
        <textarea
          value={text}
          onChange={event => setText(event.target.value)}
          placeholder="Start typing to test the editor shell..."
        />
      </main>
    </div>
  )
}

export default App
