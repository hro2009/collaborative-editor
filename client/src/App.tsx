import './App.css'
import Editor from './components/Editor'

function App() {
  return (
    <div className="app">
      <header className="app-header">
        <h1>Collaborative Editor</h1>
        <p className="subtitle">Now featuring a rich text editing surface</p>
      </header>
      <main className="app-main">
        <Editor />
      </main>
    </div>
  )
}

export default App
