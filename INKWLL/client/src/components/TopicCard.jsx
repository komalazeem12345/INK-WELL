import { useState } from 'react';
import { Link } from 'react-router-dom';

function stripMarkdownPreview(md = '') {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[.*?\]\(.*?\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^[#>*+-]+\s+/gm, '')
    .replace(/[*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export default function TopicCard({ topic, onDelete, onSelectTag, activeTag }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const excerpt = stripMarkdownPreview(topic.content).slice(0, 170);
  const hasQuiz = Array.isArray(topic.quiz) && topic.quiz.length === 3;

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(topic.id || topic._id);
    } finally {
      setDeleting(false);
      setConfirming(false);
    }
  };

  const topicId = topic.id || topic._id;

  return (
    <article className="topic-card">
      <div className="topic-card__top">
        <div className="topic-card__meta">
          <time dateTime={topic.updatedAt}>{formatDate(topic.updatedAt)}</time>
          {hasQuiz && <span className="badge badge--quiz">Quiz saved</span>}
        </div>

        <Link to={`/topics/${topicId}`} className="topic-card__title-link">
          <h2 className="topic-card__title">{topic.title}</h2>
        </Link>

        <p className="topic-card__excerpt">
          {excerpt}
          {excerpt.length >= 170 ? '…' : ''}
        </p>
      </div>

      <div className="topic-card__bottom">
        {Array.isArray(topic.tags) && topic.tags.length > 0 && (
          <div className="tag-list" aria-label="Topic tags">
            {topic.tags.map((tag) => (
              <button
                key={tag}
                type="button"
                className={`tag-pill ${activeTag === tag ? 'tag-pill--active' : ''}`}
                onClick={() => onSelectTag?.(activeTag === tag ? '' : tag)}
                title={`Filter by #${tag}`}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}

        <div className="topic-card__actions">
          <Link to={`/topics/${topicId}`} className="btn btn--secondary btn--sm">
            Study
          </Link>
          <Link to={`/topics/${topicId}/edit`} className="btn btn--ghost btn--sm">
            Edit
          </Link>

          {!confirming ? (
            <button
              type="button"
              className="btn btn--danger-ghost btn--sm"
              onClick={() => setConfirming(true)}
            >
              Delete
            </button>
          ) : (
            <div className="inline-confirm">
              <button
                type="button"
                className="btn btn--danger btn--sm"
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                {deleting ? '…' : 'Confirm'}
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setConfirming(false)}
                disabled={deleting}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
