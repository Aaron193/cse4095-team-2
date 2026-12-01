// Task P3-D4: delete the account. The player opens the form, types their password and their
// username to confirm, and the account and all its runs are deleted (DELETE /api/me). They
// are then logged out and sent to /register.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router';
import type { User } from '@daily-delve/shared';
import { useAuth } from '../../auth/AuthContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { PasswordField } from '../../components/ui/PasswordField.tsx';
import { TextField } from '../../components/ui/TextField.tsx';
import { ROUTES } from '../../routes.ts';
import { describeAccountError } from './accountErrors.ts';
import type { AccountErrorText } from './accountErrors.ts';

const NONE: AccountErrorText = { fields: {}, form: null };

export function DeleteAccount({ user }: { user: User }) {
  const { deleteAccount } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [typed, setTyped] = useState('');
  const [errors, setErrors] = useState<AccountErrorText>(NONE);
  const [deleting, setDeleting] = useState(false);
  const confirmed = typed.trim().toLowerCase() === user.username.toLowerCase();

  const close = () => {
    setOpen(false);
    setPassword('');
    setTyped('');
    setErrors(NONE);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password === '') {
      setErrors({ fields: { password: 'Enter your password.' }, form: null });
      return;
    }
    if (!confirmed) return;
    setErrors(NONE);
    setDeleting(true);
    try {
      await deleteAccount(password, () => {
        void navigate(ROUTES.register, { replace: true, state: { accountDeleted: true } });
      });
    } catch (error) {
      setErrors(describeAccountError(error, 'password'));
      setDeleting(false);
    }
  };

  return (
    <section className="profile__danger" aria-labelledby="profile-delete-title">
      <h3 id="profile-delete-title">Delete account</h3>
      <p>
        This deletes your account and every run you have played, including official runs on the
        leaderboard. It cannot be undone.
      </p>
      {open ? (
        <form
          className="profile__form"
          aria-label="Delete your account"
          onSubmit={submit}
          noValidate
        >
          <PasswordField
            label="Password"
            autoComplete="current-password"
            value={password}
            error={errors.fields.password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <TextField
            label={`Type your username (${user.username}) to confirm`}
            value={typed}
            autoComplete="off"
            onChange={(event) => setTyped(event.target.value)}
          />
          {errors.form ? (
            <p className="profile__form-error" role="alert">
              {errors.form}
            </p>
          ) : null}
          <div className="profile__form-actions">
            <Button type="submit" variant="primary" loading={deleting} disabled={!confirmed}>
              Delete my account
            </Button>
            <Button variant="ghost" onClick={close} disabled={deleting}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button onClick={() => setOpen(true)}>Delete account…</Button>
      )}
    </section>
  );
}
