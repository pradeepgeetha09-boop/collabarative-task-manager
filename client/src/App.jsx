import { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Check, CheckCheck, ChevronDown, CircleHelp, ClipboardList, Clock3, Command, Menu, Moon, MoreHorizontal, Plus, Search, Settings2, ShieldCheck, Sparkles, Sun, Users, X } from 'lucide-react';
import { api, useAuth } from './state.jsx';

const STATUSES = ['Todo', 'In progress', 'Completed'];
const initials = (name = '') => name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase();
const dueLabel = (date) => {
  if (!date) return 'No due date';
  const due = new Date(date);
  const today = new Date();
  const days = Math.ceil((new Date(due.getFullYear(), due.getMonth(), due.getDate()) - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
  if (days < 0) return 'Overdue';
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return due.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export default function App() {
  const { user, loading, signOut } = useAuth();
  const [dark, setDark] = useState(() => localStorage.getItem('commonplace-theme') === 'dark');
  const [tasks, setTasks] = useState([]);
  const [activity, setActivity] = useState([]);
  const [people, setPeople] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('All tasks');
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState('');
  const [mobileNav, setMobileNav] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('commonplace-theme', dark ? 'dark' : 'light');
  }, [dark]);

  async function refresh() {
    setBusy(true);
    setError('');
    try {
      const { tasks: taskList } = await api('/tasks');
      setTasks(taskList);
      if (user?.role === 'manager') {
        const [activityResult, usersResult] = await Promise.all([api('/activity'), api('/users')]);
        setActivity(activityResult.activity);
        setPeople(usersResult.users.filter((person) => person.role === 'user'));
      }
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  useEffect(() => { if (user) refresh(); }, [user?.id]);

  const counts = useMemo(() => ({
    all: tasks.length,
    active: tasks.filter((task) => task.status !== 'Completed').length,
    completed: tasks.filter((task) => task.status === 'Completed').length,
    inProgress: tasks.filter((task) => task.status === 'In progress').length
  }), [tasks]);

  const visibleTasks = useMemo(() => tasks.filter((task) => {
    const matchesFilter = filter === 'All tasks' || task.status === filter;
    const text = `${task.title} ${task.description} ${task.assignee?.name || ''}`.toLowerCase();
    return matchesFilter && text.includes(query.toLowerCase());
  }), [tasks, filter, query]);

  async function saveTask(values) {
    const editing = modal?.task;
    await api(editing ? `/tasks/${editing._id}` : '/tasks', {
      method: editing ? 'PATCH' : 'POST', body: JSON.stringify(values)
    });
    setModal(null);
    setNotice(editing ? 'Task updated' : 'Task created');
    await refresh();
  }

  async function updateStatus(task, status) {
    const previous = tasks;
    setTasks((list) => list.map((item) => item._id === task._id ? { ...item, status } : item));
    try { await api(`/tasks/${task._id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); }
    catch (requestError) { setTasks(previous); setError(requestError.message); }
  }

  async function deleteTask(task) {
    if (!window.confirm(`Delete “${task.title}”? This cannot be undone.`)) return;
    try {
      await api(`/tasks/${task._id}`, { method: 'DELETE' });
      setModal(null);
      setNotice('Task deleted');
      await refresh();
    } catch (requestError) { setError(requestError.message); }
  }

  useEffect(() => {
    if (!notice) return undefined;
    const timeout = window.setTimeout(() => setNotice(''), 2600);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  if (loading) return <div className="boot-screen"><span className="brand-mark"><Command size={17} /></span><span>Opening your workspace</span></div>;
  if (!user) return <AuthScreen />;

  const manager = user.role === 'manager';
  const firstName = user.name.split(' ')[0];

  return <div className={`app-shell ${manager ? 'manager' : ''}`}>
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <a className="brand" href="#home" aria-label="Commonplace home"><span className="brand-mark"><Command size={17} /></span><span>commonplace<span className="brand-period">.</span></span></a>
      <div className="workspace-switch"><div className="workspace-icon">{manager ? 'N' : initials(user.name)}</div><div className="workspace-copy"><b>{manager ? 'Northstar Studio' : 'Your workspace'}</b><span>{manager ? 'Product team' : 'Member space'}</span></div><ChevronDown size={15} /></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav className="side-nav" aria-label="Workspace navigation">
        <button className="nav-link active"><ClipboardList size={17} /><span>{manager ? 'My tasks' : 'My work'}</span><span className="nav-count">{counts.active}</span></button>
        {manager && <button className="nav-link" onClick={() => document.getElementById('activity')?.scrollIntoView({ behavior: 'smooth' })}><Activity size={17} /><span>Activity</span></button>}
        <button className="nav-link" onClick={() => setNotice('You’re all caught up')}><Users size={17} /><span>People</span></button>
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-note"><Sparkles size={15} /><span>Small steps,<br />meaningful progress.</span><ArrowUpRight size={14} /></div>
        <button className="nav-link" onClick={() => setNotice('Workspace settings are coming soon')}><Settings2 size={17} /><span>Settings</span></button>
        <button className="nav-link" onClick={() => setNotice('Help is just around the corner')}><CircleHelp size={17} /><span>Help center</span></button>
        <div className="profile-row"><div className="avatar avatar-current">{initials(user.name)}</div><div className="profile-copy"><b>{user.name}</b><span>{manager ? 'Workspace manager' : 'Team member'}</span></div><button className="icon-button profile-menu" title="Sign out" onClick={signOut}><MoreHorizontal size={19} /></button></div>
      </div>
    </aside>
    {mobileNav && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}

    <main className="main-area">
      <header className="topbar"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileNav(true)}><Menu size={19} /></button><div className="breadcrumbs">Workspace <span>/</span> <b>{manager ? 'My tasks' : 'My work'}</b></div><div className="top-actions"><div className="search-box" onClick={(event) => event.currentTarget.querySelector('input')?.focus()}><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tasks" aria-label="Search tasks" /><kbd>/</kbd></div><span className="top-divider" /><button className="icon-button theme-toggle" title={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setDark(!dark)}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button><div className="avatar avatar-current top-avatar" title={user.name}>{initials(user.name)}</div></div></header>

      <section className="content-wrap">
        <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot" /> {manager ? 'TEAM OVERVIEW' : 'YOUR WORKSPACE'}</div><h1>{manager ? `Good morning, ${firstName}.` : `Your work, ${firstName}.`}</h1><p>{manager ? 'Here’s what’s moving across your team today.' : 'A clear view of what needs your attention.'}</p></div>{manager && <button className="primary-button" onClick={() => setModal({ task: null })}><Plus size={17} /> New task</button>}</div>

        <section className="metrics" aria-label="Task summary">
          <div className="metric-card"><div className="metric-label">TOTAL TASKS <ClipboardList size={15} /></div><div className="metric-value">{counts.all.toString().padStart(2, '0')}<span className="metric-foot">in your workspace</span></div><div className="metric-rule"><span style={{ width: `${counts.all ? Math.max(12, counts.completed / counts.all * 100) : 0}%` }} /></div></div>
          <div className="metric-card"><div className="metric-label">IN PROGRESS <Clock3 size={15} /></div><div className="metric-value">{counts.inProgress.toString().padStart(2, '0')}<span className="metric-foot">currently moving</span></div><div className="metric-annotation"><span className="annotation-dot orange" /> Steady momentum</div></div>
          <div className="metric-card"><div className="metric-label">COMPLETED <CheckCheck size={15} /></div><div className="metric-value">{counts.completed.toString().padStart(2, '0')}<span className="metric-foot">work well done</span></div><div className="metric-annotation"><span className="annotation-dot green" /> {counts.all ? Math.round(counts.completed / counts.all * 100) : 0}% of all tasks</div></div>
        </section>

        <section className="tasks-section">
          <div className="section-heading"><div><div className="section-title-row"><h2>{manager ? 'Team tasks' : 'Assigned to me'}</h2><span className="task-total">{visibleTasks.length}</span></div><p>{manager ? 'Tasks you’ve created, across the team.' : 'Your current priorities, all in one place.'}</p></div><button className="subtle-button" onClick={refresh} disabled={busy}><ArrowDown size={15} className={busy ? 'spin' : ''} /> Refresh</button></div>
          <div className="task-toolbar"><div className="filter-tabs" role="tablist" aria-label="Filter tasks">{['All tasks', ...STATUSES].map((item) => <button key={item} role="tab" aria-selected={filter === item} className={filter === item ? 'filter-tab selected' : 'filter-tab'} onClick={() => setFilter(item)}>{item}<span>{item === 'All tasks' ? counts.all : tasks.filter((task) => task.status === item).length}</span></button>)}</div><button className="icon-button filter-button" title="Task filters" onClick={() => setFilter('All tasks')}><Settings2 size={17} /></button></div>

          {error && <div className="error-banner" role="alert"><span>{error}</span><button className="icon-button" onClick={() => setError('')} aria-label="Dismiss error"><X size={15} /></button></div>}
          {busy && tasks.length === 0 ? <div className="loading-state"><span className="loader" /> Loading your tasks…</div> : visibleTasks.length ? <div className="task-list">
            <div className="task-list-head"><span>TASK</span><span>ASSIGNEE</span><span>DUE DATE</span><span>STATUS</span>{manager && <span />}</div>
            {visibleTasks.map((task, index) => <article className="task-row" key={task._id} style={{ '--row-index': index }}>
              <div className="task-main"><span className={`task-check ${task.status === 'Completed' ? 'is-done' : ''}`}>{task.status === 'Completed' && <Check size={13} />}</span><div className="task-copy"><b>{task.title}</b><span>{task.description || 'No description added'}</span></div></div>
              <div className="assignee-cell"><div className={`avatar avatar-${(task.assignee?.name || 'a').charCodeAt(0) % 4}`}>{initials(task.assignee?.name)}</div><span>{task.assignee?.name || 'Unassigned'}</span></div>
              <div className={`due-cell ${dueLabel(task.dueDate) === 'Overdue' ? 'is-overdue' : ''}`}><span className="due-dot" />{dueLabel(task.dueDate)}</div>
              <div className="status-cell"><select className={`status-select status-${task.status.toLowerCase().replace(' ', '-')}`} value={task.status} onChange={(event) => updateStatus(task, event.target.value)} aria-label={`Update status for ${task.title}`} disabled={manager}><option>Todo</option><option>In progress</option><option>Completed</option></select></div>
              {manager && <button className="icon-button row-menu" title={`Edit ${task.title}`} onClick={() => setModal({ task })}><MoreHorizontal size={18} /></button>}
            </article>)}
          </div> : <div className="empty-state"><span className="empty-icon"><CheckCheck size={21} /></span><h3>{query ? 'No matching tasks' : filter === 'All tasks' ? 'A little room to begin' : `No ${filter.toLowerCase()} tasks`}</h3><p>{query ? 'Try another search, or clear the search field.' : manager ? 'Create a task to give your team a clear next step.' : 'Your manager will add work here when it’s ready.'}</p>{manager && !query && <button className="text-action" onClick={() => setModal({ task: null })}>Create your first task <ArrowRight size={15} /></button>}</div>}
        </section>

        {manager && <section className="activity-section" id="activity"><div className="section-heading activity-heading"><div><div className="section-title-row"><h2>Recent activity</h2><span className="live-dot" /></div><p>A running record of the work in your workspace.</p></div><span className="activity-period">LATEST UPDATES</span></div>{activity.length ? <div className="activity-list">{activity.slice(0, 5).map((item) => <div className="activity-item" key={item._id}><div className="activity-icon">{item.action === 'status' ? <CheckCheck size={15} /> : item.action === 'assigned' ? <Users size={15} /> : <Plus size={15} />}</div><div className="activity-text"><b>{item.actor?.name || 'A teammate'}</b> {item.detail.toLowerCase()} <span className="activity-task">{item.task?.title}</span></div><time>{new Date(item.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</time></div>)}</div> : <div className="activity-empty">Activity will appear here as your team makes progress.</div>}</section>}
        <footer className="page-footer"><span>GOOD WORK, DONE TOGETHER.</span><span>COMMONPLACE <span className="brand-period">/</span> 2026</span></footer>
      </section>
    </main>
    {modal && <TaskModal task={modal.task} people={people} onClose={() => setModal(null)} onSave={saveTask} onDelete={deleteTask} />}
    {notice && <div className="toast" role="status"><Check size={15} /> {notice}</div>}
  </div>;
}

function AuthScreen() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('user');
  const [form, setForm] = useState({ name: '', email: '', password: '', managerCode: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isSignup = mode === 'signup';

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try { await (isSignup ? register({ ...form, role }) : login({ email: form.email, password: form.password })); }
    catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  return <main className="auth-page"><section className="auth-story"><a className="brand auth-brand" href="#home"><span className="brand-mark"><Command size={17} /></span><span>commonplace<span className="brand-period">.</span></span></a><div className="story-copy"><div className="eyebrow"><span className="eyebrow-dot" /> A BETTER WAY TO WORK TOGETHER</div><h1>Make good<br />work <em>happen.</em></h1><p>Bring your team’s moving pieces into one thoughtful, shared space.</p><div className="story-art" aria-hidden="true"><div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" /><div className="art-sun" /><div className="art-line line-one" /><div className="art-line line-two" /><div className="art-line line-three" /><div className="art-tag">IN GOOD COMPANY <ArrowUpRight size={12} /></div><div className="art-coordinate">37° 46' 49.3" N<br />122° 25' 09.6" W</div></div></div><div className="story-foot"><span>FOCUS ON THE WORK THAT MATTERS.</span><span>EST. FOR TEAMS, EVERYWHERE.</span></div></section>
    <section className="auth-panel"><div className="auth-form-wrap"><div className="mobile-auth-mark"><span className="brand-mark"><Command size={17} /></span> commonplace<span className="brand-period">.</span></div><div className="auth-eyebrow">{isSignup ? 'YOUR TEAM STARTS HERE' : 'WELCOME BACK'}</div><h2>{isSignup ? 'Create your account' : 'Sign in to your space'}</h2><p className="auth-lead">{isSignup ? 'A little more clarity for the work ahead.' : 'Pick up right where your team left off.'}</p>
      <div className="auth-switch"><button className={mode === 'login' ? 'auth-tab active' : 'auth-tab'} onClick={() => { setMode('login'); setError(''); }}>Sign in</button><button className={mode === 'signup' ? 'auth-tab active' : 'auth-tab'} onClick={() => { setMode('signup'); setError(''); }}>Create account</button></div>
      <form className="auth-form" onSubmit={submit}>
        {isSignup && <><label>Your name<input autoComplete="name" required maxLength="80" placeholder="How should we call you?" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label><label>Account type<select value={role} onChange={(event) => setRole(event.target.value)}><option value="user">Team member</option><option value="manager">Manager</option></select></label>{role === 'manager' && <label>Manager invite code<input required value={form.managerCode} onChange={(event) => setForm({ ...form, managerCode: event.target.value })} placeholder="Enter your invite code" /></label>}</>}
        <label>Email address<input type="email" autoComplete="email" required placeholder="you@company.com" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label><label>Password<input type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} minLength={isSignup ? 8 : undefined} required placeholder={isSignup ? 'At least 8 characters' : 'Enter your password'} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label>
        {error && <div className="auth-error" role="alert">{error}</div>}<button className="auth-submit" disabled={busy}>{busy ? 'Just a moment…' : isSignup ? 'Create account' : 'Sign in'}<ArrowRight size={17} /></button>
      </form><div className="auth-security"><ShieldCheck size={15} /><span>Your workspace is private and secure.</span></div><div className="demo-login"><span>DEMO ACCESS</span><div><button type="button" onClick={() => { setMode('login'); setForm({ ...form, email: 'manager@demo.com', password: 'Manager123!' }); }}>Manager <ArrowUpRight size={12} /></button><button type="button" onClick={() => { setMode('login'); setForm({ ...form, email: 'alex@demo.com', password: 'User12345!' }); }}>Team member <ArrowUpRight size={12} /></button></div></div></div><div className="auth-bottom">COMMONPLACE <span className="brand-period">/</span> SIMPLE WORK, SHARED WELL</div></section></main>;
}

function TaskModal({ task, people, onClose, onSave, onDelete }) {
  const [values, setValues] = useState({ title: task?.title || '', description: task?.description || '', assignee: task?.assignee?._id || '', dueDate: task?.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : '', status: task?.status || 'Todo' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try { await onSave(values); }
    catch (requestError) { setError(requestError.message); }
    finally { setSaving(false); }
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="task-modal" role="dialog" aria-modal="true" aria-labelledby="task-modal-title"><div className="modal-topline"><span>{task ? 'TASK DETAILS' : 'A NEW PIECE OF WORK'}</span><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={18} /></button></div><div className="modal-heading"><span className="modal-symbol"><ClipboardList size={19} /></span><div><h2 id="task-modal-title">{task ? 'Edit task' : 'Create a task'}</h2><p>{task ? 'Keep the details up to date.' : 'Give your team a clear next step.'}</p></div></div><form onSubmit={submit} className="task-form"><label>Task title<input autoFocus required maxLength="120" placeholder="e.g. Prepare the launch checklist" value={values.title} onChange={(event) => setValues({ ...values, title: event.target.value })} /></label><label>Description <span className="optional">OPTIONAL</span><textarea rows="3" maxLength="2000" placeholder="What does done look like?" value={values.description} onChange={(event) => setValues({ ...values, description: event.target.value })} /></label><div className="form-three-col"><label>Assign to<select required value={values.assignee} onChange={(event) => setValues({ ...values, assignee: event.target.value })}><option value="">Choose a teammate</option>{people.map((person) => <option value={person.id} key={person.id}>{person.name} · {person.email}</option>)}</select></label><label>Due date <span className="optional">OPTIONAL</span><input type="date" value={values.dueDate} onChange={(event) => setValues({ ...values, dueDate: event.target.value })} /></label><label>Status<select value={values.status} onChange={(event) => setValues({ ...values, status: event.target.value })}><option>Todo</option><option>In progress</option><option>Completed</option></select></label></div>{error && <div className="auth-error" role="alert">{error}</div>}<div className="modal-actions">{task && <button type="button" className="delete-button" onClick={() => onDelete(task)}>Delete task</button>}<span className="modal-spacer" /><button type="button" className="cancel-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={saving}>{saving ? 'Saving…' : task ? 'Save changes' : 'Create task'}<ArrowRight size={15} /></button></div></form></section></div>;
}