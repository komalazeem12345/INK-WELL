import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import TopicForm from '../components/TopicForm';
import { createTopic, getTopic, updateTopic } from '../api/topics';
import { getErrorMessage } from '../api/client';
import { useToast } from '../components/Toast';

export default function TopicEditor() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [initialValues, setInitialValues] = useState(null);
  const [loadingTopic, setLoadingTopic] = useState(isEditing);
  const [notFound, setNotFound] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isEditing) return;

    let cancelled = false;
    setLoadingTopic(true);
    getTopic(id)
      .then((topic) => {
        if (!cancelled) {
          setInitialValues({
            title: topic.title,
            content: topic.content,
            tags: topic.tags || [],
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setNotFound(true);
          showToast(getErrorMessage(err, 'Topic not found.'), 'error');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingTopic(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, isEditing, showToast]);

  const handleSubmit = async (values) => {
    setSubmitting(true);
    try {
      if (isEditing) {
        const updated = await updateTopic(id, values);
        showToast('Changes saved!', 'success');
        navigate(`/topics/${updated.id || updated._id}`);
      } else {
        const created = await createTopic(values);
        showToast('Topic created! Ready to generate a quiz.', 'success');
        navigate(`/topics/${created.id || created._id}`);
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not save topic.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingTopic) {
    return (
      <div className="page-loader" role="status">
        <div className="spinner" aria-hidden="true" />
        <p>Loading topic editor…</p>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="empty-state">
        <h1 className="empty-state__title">Topic not found</h1>
        <p className="empty-state__text">
          This topic may have been deleted or belongs to another account.
        </p>
        <Link to="/dashboard" className="btn btn--primary">
          ← Back to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="editor-page">
      <div className="breadcrumb-row">
        <Link
          to={isEditing ? `/topics/${id}` : '/dashboard'}
          className="breadcrumb-link"
        >
          ← {isEditing ? 'Back to Topic' : 'Back to Topics'}
        </Link>
      </div>

      <header className="editor-page__header">
        <span className="eyebrow">{isEditing ? 'Edit Study Sheet' : 'New Study Sheet'}</span>
        <h1 className="page-title">
          {isEditing ? 'Refine your notes' : 'Capture a new topic'}
        </h1>
      </header>

      <div className="surface-card">
        <TopicForm
          initialValues={initialValues || { title: '', content: '', tags: [] }}
          onSubmit={handleSubmit}
          onCancel={() => navigate(isEditing ? `/topics/${id}` : '/dashboard')}
          submitLabel={isEditing ? 'Save Changes' : 'Create Topic'}
          submitting={submitting}
        />
      </div>
    </div>
  );
}
