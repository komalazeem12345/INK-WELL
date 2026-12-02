import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { deleteTopic, getTopic } from '../api/topics';
import { getErrorMessage } from '../api/client';
import QuizPanel from '../components/QuizPanel';
import { useToast } from '../components/Toast';

export default function TopicView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [topic, setTopic] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);

    getTopic(id)
      .then((data) => {
        if (!cancelled) setTopic(data);
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteTopic(id);
      showToast('Topic deleted.', 'info');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to delete topic.'), 'error');
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (loading) {
    return (
      <div className="page-loader" role="status">
        <div className="spinner" aria-hidden="true" />
        <p>Opening study sheet…</p>
      </div>
    );
  }

  if (notFound || !topic) {
    return (
      <div className="empty-state">
        <h1 className="empty-state__title">Topic not found</h1>
        <p className="empty-state__text">
          We couldn’t find that study topic in your notebook.
        </p>
        <Link to="/dashboard" className="btn btn--primary">
          ← Back to Dashboard
        </Link>
      </div>
    );
  }

  const formattedDate = topic.updatedAt
    ? new Intl.DateTimeFormat('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date(topic.updatedAt))
    : '';

  return (
    <div className="topic-view">
      <div className="breadcrumb-row">
        <Link to="/dashboard" className="breadcrumb-link">
          ← All Study Topics
        </Link>

        <div className="topic-view__actions">
          <Link to={`/topics/${id}/edit`} className="btn btn--secondary btn--sm">
            ✎ Edit Notes
          </Link>

          {!confirmDelete ? (
            <button
              type="button"
              className="btn btn--danger-ghost btn--sm"
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </button>
          ) : (
            <div className="inline-confirm">
              <button
                type="button"
                className="btn btn--danger btn--sm"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? 'Deleting…' : 'Confirm Delete'}
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      <article className="study-sheet">
        <header className="study-sheet__header">
          {formattedDate && (
            <p className="study-sheet__date">Last updated {formattedDate}</p>
          )}
          <h1 className="study-sheet__title">{topic.title}</h1>

          {Array.isArray(topic.tags) && topic.tags.length > 0 && (
            <div className="tag-list">
              {topic.tags.map((tag) => (
                <Link
                  key={tag}
                  to={`/dashboard?tag=${encodeURIComponent(tag)}`}
                  className="tag-pill"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}
        </header>

        <div className="prose study-sheet__content">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{topic.content}</ReactMarkdown>
        </div>
      </article>

      <QuizPanel
        topicId={id}
        initialQuiz={topic.quiz}
        onQuizGenerated={(quiz) => setTopic((prev) => ({ ...prev, quiz }))}
      />
    </div>
  );
}
