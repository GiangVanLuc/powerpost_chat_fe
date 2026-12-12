import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Avatar, Button, Icon, TextField } from '../design-system/index.js';
import { useApp } from '../store/AppStore.jsx';

const BIO_MAX = 160;

export default function EditProfilePage() {
  const app = useApp();
  const nav = useNavigate();
  const [f, setF] = useState({ displayName: app.user.displayName, bio: app.user.bio || '' });
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileInput = useRef(null);
  const nameErr = !f.displayName.trim() ? 'Display name can’t be empty.' : null;

  // The photo is saved as soon as it is picked (its own request), separately from the form below.
  const pickPhoto = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = ''; // picking the same file again should still fire onChange
    if (!file) return;
    setPhotoBusy(true);
    try { await app.actions.uploadAvatar(file); }
    catch (err) { app.actions.toast('error', "Couldn't upload the photo", err.message); }
    finally { setPhotoBusy(false); }
  };
  const removePhoto = async () => {
    setPhotoBusy(true);
    try { await app.actions.removeAvatar(); }
    catch (err) { app.actions.toast('error', "Couldn't remove the photo", err.message); }
    finally { setPhotoBusy(false); }
  };

  const save = async (e) => {
    e.preventDefault();
    if (nameErr) return;
    setSaving(true);
    try { await app.actions.updateProfile({ displayName: f.displayName.trim(), bio: f.bio.trim() }); nav('/profile'); }
    catch (err) { app.actions.toast('error', "Couldn't save your profile", err.message); setSaving(false); }
  };

  return (
    <div className="pp-page">
      <header className="pp-page-head">
        <Link to="/profile" className="pp-icon-link" aria-label="Back to profile"><Icon name="back" /></Link>
        <h1 className="pp-title">Edit profile</h1>
      </header>
      <div className="pp-page-body pp-scroll">
        <form className="pp-card pp-form" onSubmit={save} noValidate>
          <div className="pp-row-gap pp-avatar-edit">
            <Avatar name={f.displayName || app.user.displayName} id={app.user.username} src={app.user.avatarUrl || undefined} size={80} />
            <div className="pp-avatar-edit-actions">
              <input ref={fileInput} type="file" accept="image/*" hidden onChange={pickPhoto} />
              <div className="pp-row-gap">
                <Button type="button" variant="secondary" icon="upload" loading={photoBusy} onClick={() => fileInput.current && fileInput.current.click()}>
                  {app.user.avatarUrl ? 'Change photo' : 'Upload photo'}
                </Button>
                {app.user.avatarUrl && <Button type="button" variant="ghost" disabled={photoBusy} onClick={removePhoto}>Remove</Button>}
              </div>
              <span className="pp-help">JPEG, PNG or WebP. It is cropped to a square.</span>
            </div>
          </div>
          <TextField label="Display name" value={f.displayName} error={nameErr || undefined} onChange={(e) => setF({ ...f, displayName: e.target.value })} />
          <TextField label="Username" value={app.user.username} disabled help="Your username can’t be changed." />
          <div className="pp-textarea-field">
            <label htmlFor="bio">Bio</label>
            <textarea id="bio" maxLength={BIO_MAX} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} />
            <span>{f.bio.length}/{BIO_MAX}</span>
          </div>
          <div className="pp-form-actions">
            <Link to="/profile" className="pp-btn-link pp-btn-link-ghost">Cancel</Link>
            <Button type="submit" loading={saving}>Save changes</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
