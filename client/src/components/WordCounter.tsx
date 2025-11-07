import './WordCounter.css'

type Props = {
  count: number
}

const WordCounter = ({ count }: Props) => {
  return <div className="word-counter">{count} words</div>
}

export default WordCounter
