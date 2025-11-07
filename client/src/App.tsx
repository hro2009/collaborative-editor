import Editor from './components/Editor'
import './App.css'

function App() {
  return (
    <div className="app">
      <header className="app-header">
        <h1>Collaborative Editor</h1>
        <p className="subtitle">Write and collaborate in real-time</p>
      </header>
      <main className="app-main">
        <Editor />
      </main>
    </div>
  )
}

export default App
