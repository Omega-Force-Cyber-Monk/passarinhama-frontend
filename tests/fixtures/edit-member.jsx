// Never imported by the production entry point. All fetches terminate in memory.
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal as portal } from 'react-dom';
import { Provider } from 'react-redux';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { I18nProvider, useI18n } from '../../src/i18n';
import { AppToastProvider } from '../../src/components/ui/AppToastProvider';
import MemberDirectory from '../../src/pages/MemberDirectory';
import AdminPanel from '../../src/pages/AdminPanel';
import { store } from '../../src/redux/store';
import { setCredentials, sessionResolved } from '../../src/redux/features/auth/authSlice';
import { membersApi } from '../../src/redux/features/members/membersApi';
import '../../src/index.css';

if (!['127.0.0.1', 'localhost'].includes(location.hostname)) throw new Error('Local fixture only');
const permissions = ['user'].map(feature => ({ feature, can_view: true, can_edit: true, can_create: true, can_delete: true }));
let actor = { id: 'fixture-admin', first_name: 'Test', last_name: 'Admin', role: 'fixture', status: 'active', is_deleted: false, is_superuser: true, permissions, user_permissions: [] };
const roles = [{ id: 'role-member', name: 'Member', slug: 'membre' }, { id: 'role-other', name: 'Other', slug: 'other' }];
const members = Object.fromEntries(['a', 'b'].map((letter, index) => [`fixture-${letter}`, {
  id: `fixture-${letter}`, first_name: `Fixture ${letter.toUpperCase()}`, last_name: 'Disposable', email: `${letter}@example.test`, role: 'membre', role_id: roles[index].id,
  role_details: roles[index], status: 'active', is_deleted: false, is_payment_validated: !!index, is_superuser: !!index,
  phone: '123', mobile: '456', city: 'Paris', society: 'Test Society', department: 'Test', address: 'Test address', avatar_url: null,
  permissions, user_permissions: [], created_at: '2026-12-12T00:00:00Z',
}]));
const writes = [], errors = [], reads = [];
let hold = false, failNext = false, failReads = false, staleList = false, revision = 0, releases = [], notify = () => {};
const originalError = console.error;
console.error = (...args) => { errors.push(args.map(String).join(' ').slice(0, 200)); originalError(...args); };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
window.fetch = async input => {
  const request = input instanceof Request ? input : new Request(input);
  const url = new URL(request.url), path = url.pathname.replace(/^\/fixture-api/, '');
  if (path === '/user/users/me') return json(actor);
  if (request.method !== 'GET') {
    const id = path.split('/').at(-1);
    if (request.method !== 'PATCH' || !members[id]) throw new Error(`Unexpected fixture write: ${path}`);
    const body = Object.fromEntries(await request.formData());
    writes.push({ method: request.method, path, body, rejected: failNext });
    notify();
    if (failNext) { failNext = false; return json({ detail: 'Disposable test save failure' }, 500); }
    if (!actor.is_superuser || actor.status !== 'active') return json({ detail: 'Forbidden' }, 403);
    Object.assign(members[id], body);
    if ('payment_validated' in body) members[id].is_payment_validated = body.payment_validated === 'true';
    if ('is_superuser' in body) members[id].is_superuser = body.is_superuser === 'true';
    if ('role_id' in body) members[id].role_details = roles.find(role => role.id === body.role_id);
    return json(members[id]);
  }
  reads.push(path); notify();
  if (hold && path.startsWith('/user/') && path !== '/user/users/me') await new Promise(resolve => releases.push(resolve));
  if (failReads && path.startsWith('/user/users/')) return json({ detail: 'Disposable background read failure' }, 500);
  if (path === '/user/roles') return json(roles);
  if (path === '/user/users') return json({ results: Object.values(members).map(member => ({ ...member,
    ...(staleList ? { is_payment_validated: !member.is_payment_validated, is_superuser: !member.is_superuser } : {}),
  })), total: 2, total_pages: 1, page_size: 21, counts: { all: 2, active: 2, suspended: 0 }, revision });
  if (members[path.split('/').at(-1)]) return json({ ...members[path.split('/').at(-1)], revision });
  if (path === '/settings/admin/logs') return json({ lines: [], size_bytes: 0 });
  if (path === '/events/events/calendar-stats') return json({ events_this_year: 0 });
  return json({ results: [], total: 0, total_pages: 1, page_size: 20 });
};
localStorage.setItem('archicopro-language', 'en');
store.dispatch(setCredentials({ access_token: 'disposable-fixture-token' }));
store.dispatch(sessionResolved({ user: actor, sessionVersion: store.getState().auth.sessionVersion }));
const invalidate = () => { revision++; store.dispatch(membersApi.util.invalidateTags([{ type: 'User', id: 'LIST' }, { type: 'User', id: 'fixture-a' }, { type: 'User', id: 'fixture-b' }, { type: 'UserRole', id: 'LIST' }])); };

function Fixture() {
  const [, render] = useState(0), [target, setTarget] = useState(null), [inspection, setInspection] = useState('');
  const { language, setLanguage } = useI18n();
  notify = () => render(value => value + 1);
  useEffect(() => {
    const update = () => setTarget(document.querySelector('[role="dialog"] .shared-modal-body'));
    const observer = new MutationObserver(update); observer.observe(document.body, { childList: true, subtree: true }); update();
    return () => observer.disconnect();
  }, []);
  const inspect = () => {
    const form = document.querySelector('#admin-entity-form, #directory-member-form');
    setInspection(JSON.stringify({ fields: form ? [...form.querySelectorAll('input:not([type="file"]),select,textarea')].map(input => ({
      label: input.labels?.[0]?.textContent.trim(), type: input.type, value: input.type === 'checkbox' ? input.checked : input.value, disabled: input.matches(':disabled'),
    })) : [], writes, saved: Object.values(members).map(({ id, is_payment_validated, is_superuser, role_id, phone }) => ({ id, is_payment_validated, is_superuser, role_id, phone })), reads: reads.length, pending: releases.length, errors }, null, 2));
  };
  const controls = <aside style={{ background: '#fffbe6', padding: 8, border: '2px solid #222', fontSize: 12 }}>
    <b>LOCAL TEST API ONLY</b><div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
      <Link to="/directory">Directory fixture</Link><Link to="/admin">Admin fixture</Link>
      <button type="button" onClick={() => render(value => value + 1)}>Parent rerender</button>
      <button type="button" onClick={() => { hold = true; invalidate(); }}>Hold refetch</button>
      <button type="button" onClick={() => { hold = false; releases.splice(0).forEach(resolve => resolve()); }}>Release refetch</button>
      <button type="button" onClick={() => { failReads = !failReads; invalidate(); }}>Toggle read failure</button>
      <button type="button" onClick={() => { failNext = true; }}>Fail next save</button>
      <button type="button" onClick={() => { staleList = !staleList; invalidate(); }}>Toggle stale list</button>
      <button type="button" onClick={() => setLanguage(language === 'en' ? 'fr' : 'en')}>EN / FR</button>
      <button type="button" onClick={() => { actor = { ...actor, is_superuser: !actor.is_superuser }; store.dispatch(sessionResolved({ user: actor, sessionVersion: store.getState().auth.sessionVersion })); }}>Toggle authorized actor</button>
      <button type="button" onClick={inspect}>Inspect DOM and payloads</button>
    </div><pre style={{ maxHeight: 170, overflow: 'auto', whiteSpace: 'pre-wrap' }} aria-label="DOM and network inspection">{inspection || `Reads: ${reads.length}; writes: ${writes.length}`}</pre>
  </aside>;
  return <>{target ? portal(controls, target) : controls}<Routes><Route path="/directory" element={<MemberDirectory />} /><Route path="/admin" element={<AdminPanel />} /><Route path="*" element={<p>Administrator access denied</p>} /></Routes></>;
}
createRoot(document.getElementById('root')).render(<Provider store={store}><I18nProvider><AppToastProvider><BrowserRouter><Fixture /></BrowserRouter></AppToastProvider></I18nProvider></Provider>);
