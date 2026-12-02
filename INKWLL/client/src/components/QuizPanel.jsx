import { useEffect, useState } from 'react';
import { generateTopicQuiz } from '../api/topics';
import { getErrorMessage } from '../api/client';
import { useToast } from './Toast';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export default function QuizPanel({ topicId, initialQuiz = [], onQuizGenerated }) {
  const { showToast } = useToast();
  const [questions, setQuestions] = useState(() =>
    Array.isArray(initialQuiz) && initialQuiz.length === 3 ? initialQuiz : []
  );
  const [selected, setSelected] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (Array.isArray(initialQuiz) && initialQuiz.length === 3) {
      setQuestions(initialQuiz);
      setSelected({});
      setSubmitted(false);
    }
  }, [initialQuiz]);

  const handleGenerate = async (regenerate = false) => {
    setLoading(true);
    setError('');
    try {
      const data = await generateTopicQuiz(topicId, { regenerate });
      setQuestions(data.quiz || []);
      setSelected({});
      setSubmitted(false);
      onQuizGenerated?.(data.quiz || []);
      showToast(
        data.cached
          ? 'Loaded saved quiz for this topic.'
          : 'Generated 3 fresh quiz questions!',
        'success'
      );
    } catch (err) {
      const msg = getErrorMessage(
        err,
        'Could not generate quiz right now. Please try again.'
      );
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectOption = (qIdx, optIdx) => {
    if (submitted) return;
    setSelected((prev) => ({ ...prev, [qIdx]: optIdx }));
  };

  const answeredCount = Object.keys(selected).length;
  const allAnswered = questions.length === 3 && answeredCount === 3;

  const score = submitted
    ? questions.reduce(
        (acc, q, idx) => (selected[idx] === q.answerIndex ? acc + 1 : acc),
        0
      )
    : 0;

  const handleRetake = () => {
    setSelected({});
    setSubmitted(false);
  };

  return (
    <section className="quiz-panel" aria-labelledby="quiz-heading">
      <div className="quiz-panel__header">
        <div>
          <span className="eyebrow">Active Recall</span>
          <h2 id="quiz-heading" className="quiz-panel__title">
            AI Practice Quiz
          </h2>
        </div>

        {questions.length === 3 && !loading && (
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => handleGenerate(true)}
          >
            ↻ New Questions
          </button>
        )}
      </div>

      {error && (
        <div className="alert alert--error" role="alert">
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="quiz-loading" role="status" aria-live="polite">
          <div className="spinner" aria-hidden="true" />
          <p className="quiz-loading__title">Crafting 3 multiple-choice questions…</p>
          <p className="quiz-loading__hint">
            Gemini is analyzing your study notes for key concepts and definitions.
          </p>
        </div>
      ) : questions.length === 0 ? (
        <div className="quiz-cta">
          <p className="quiz-cta__text">
            Test your retention right away. InkWell will generate 3 multiple-choice
            questions tailored to your notes above.
          </p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => handleGenerate(false)}
          >
            ✦ Generate Quiz
          </button>
        </div>
      ) : (
        <div className="quiz-body">
          {submitted && (
            <div
              className={`score-banner ${
                score === 3
                  ? 'score-banner--perfect'
                  : score >= 2
                  ? 'score-banner--good'
                  : 'score-banner--retry'
              }`}
              role="status"
            >
              <div>
                <strong>
                  Score: {score} / {questions.length}
                </strong>
                <span className="score-banner__note">
                  {score === 3
                    ? ' — Spot on! You nailed every question.'
                    : score === 2
                    ? ' — Great job! Review the highlighted question below.'
                    : ' — Good practice! Re-read your notes and try again.'}
                </span>
              </div>
              <button type="button" className="btn btn--secondary btn--sm" onClick={handleRetake}>
                Retake Quiz
              </button>
            </div>
          )}

          <ol className="quiz-list">
            {questions.map((q, qIdx) => {
              const userChoice = selected[qIdx];
              return (
                <li key={qIdx} className="quiz-question-card">
                  <p className="quiz-question-card__prompt">
                    <span className="quiz-question-card__num">Q{qIdx + 1}.</span>{' '}
                    {q.question}
                  </p>

                  <div className="quiz-options" role="radiogroup" aria-label={`Question ${qIdx + 1}`}>
                    {q.options.map((optionText, optIdx) => {
                      const isChosen = userChoice === optIdx;
                      const isCorrect = q.answerIndex === optIdx;

                      let stateClass = '';
                      if (submitted) {
                        if (isCorrect) stateClass = 'quiz-option--correct';
                        else if (isChosen && !isCorrect) stateClass = 'quiz-option--wrong';
                      } else if (isChosen) {
                        stateClass = 'quiz-option--selected';
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          role="radio"
                          aria-checked={isChosen}
                          disabled={submitted}
                          onClick={() => handleSelectOption(qIdx, optIdx)}
                          className={`quiz-option ${stateClass}`}
                        >
                          <span className="quiz-option__letter">
                            {OPTION_LETTERS[optIdx]}
                          </span>
                          <span className="quiz-option__text">{optionText}</span>
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ol>

          {!submitted && (
            <div className="quiz-footer">
              <span className="field__hint">
                {answeredCount} of {questions.length} answered
              </span>
              <button
                type="button"
                className="btn btn--primary"
                disabled={!allAnswered}
                onClick={() => setSubmitted(true)}
              >
                Check Answers
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
