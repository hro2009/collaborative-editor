import React from 'react'
import './WordCounter.css'

interface WordCounterProps {
  count: number
}

const WordCounter: React.FC<WordCounterProps> = ({ count }) => {
  return (
    <div className="word-counter">
      <span className="word-count-label">Words:</span>
      <span className="word-count-value">{count}</span>
    </div>
  )
}

export default WordCounter
