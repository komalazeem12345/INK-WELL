import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { deleteTopic, getTopics } from '../api/topics';
import { getErrorMessage } from '../api/client';
import TopicCard from '../components/TopicCard';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';

export default function Dashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTag = searchParams.get('tag') || '';
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activeTag, setActiveTag] = useState(initialTag);
  const [page, setPage] = useState(1);

  const [topics, setTopics] = useState([]);
  const [allTags, setAllTags] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 9,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 260);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadTopics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getTopics({
        search: debouncedSearch,
        tag: activeTag,
        page,
        limit: 9,
      });
      setTopics(data.topics || []);
      setAllTags(data.allTags || []);
      setPagination(data.pagination || { page: 1, limit: 9, total: 0, totalPages: 1 });
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to load your study topics.');
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, activeTag, page, showToast]);

  useEffect(() => {
    loadTopics();
  }, [loadTopics]);

  const handleSelectTag = (tag) => {
    setActiveTag(tag);
    setPage(1);
    if (tag) {
      setSearchParams({ tag });
    } else {
      setSearchParams({});
    }
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    handleSelectTag('');
  };

  const handleDeleteTopic = async (id) => {
    try {
      await deleteTopic(id);
      showToast('Topic deleted.', 'info');
      if (topics.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        loadTopics();
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not delete topic.'), 'error');
    }
  };

  const isFiltered = Boolean(debouncedSearch.trim() || activeTag);

  return (
    <div className="dashboard">
      <div className="dashboard__hero">
        <div>
          <span className="eyebrow">Study Workspace</span>
          <h1 className="page-title">
            {user?.name ? `${user.name.split(' ')[0]}’s Notebook` : 'My Study Topics'}
          </h1>
          <p className="page-subtitle">
            Capture crisp Markdown notes, filter by subject tag, and quiz yourself anytime.
          </p>
        </div>

        <Link to="/topics/new" className="btn btn--primary">
          + New Study Topic
        </Link>
      </div>

      <div className="filter-bar">
        <div className="search-box">
          <span className="search-box__icon" aria-hidden="true">
            ⌕
          </span>
          <input
            type="search"
            placeholder="Search titles, notes, or tags…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="Search study topics"
            className="search-box__input"
          />
          {searchInput && (
            <button
              type="button"
              className="search-box__clear"
              onClick={() => setSearchInput('')}
              aria-label="Clear search"
            >
              ×
            </button>
          )}
        </div>

        {allTags.length > 0 && (
          <div className="tag-filter-row" role="group" aria-label="Filter by tag">
            <button
              type="button"
              className={`tag-pill ${!activeTag ? 'tag-pill--active' : ''}`}
              onClick={() => handleSelectTag('')}
            >
              All ({activeTag || debouncedSearch ? 'reset' : pagination.total})
            </button>
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                className={`tag-pill ${activeTag === tag ? 'tag-pill--active' : ''}`}
                onClick={() => handleSelectTag(activeTag === tag ? '' : tag)}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="alert alert--error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn--ghost btn--sm" onClick={loadTopics}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="topic-grid" aria-busy="true">
          {[1, 2, 3].map((n) => (
            <div key={n} className="skeleton-card" />
          ))}
        </div>
      ) : topics.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__icon" aria-hidden="true">
            {isFiltered ? '⌕' : '✒'}
          </div>
          <h2 className="empty-state__title">
            {isFiltered ? 'No matching topics found' : 'Your InkWell notebook is empty'}
          </h2>
          <p className="empty-state__text">
            {isFiltered
              ? 'Try adjusting your search keywords or clearing your active tag filter.'
              : 'Create your first study topic with Markdown notes, then generate a 3-question AI quiz to test yourself.'}
          </p>
          {isFiltered ? (
            <button
              type="button"
              className="btn btn--secondary"
              onClick={handleClearFilters}
            >
              Clear filters
            </button>
          ) : (
            <Link to="/topics/new" className="btn btn--primary">
              + Create First Topic
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="topic-grid">
            {topics.map((topic) => (
              <TopicCard
                key={topic.id || topic._id}
                topic={topic}
                onDelete={handleDeleteTopic}
                onSelectTag={handleSelectTag}
                activeTag={activeTag}
              />
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <nav className="pagination" aria-label="Topics pagination">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Previous
              </button>
              <span className="pagination__info">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              >
                Next →
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
